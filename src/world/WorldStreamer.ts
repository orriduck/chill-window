import * as THREE from 'three/webgpu'
import {
  attribute,
  cameraPosition,
  color,
  exp,
  float,
  mix,
  normalWorld,
  positionWorld,
  pow,
  sin,
  smoothstep,
  uniform,
  vec2,
  vec3
} from 'three/tsl'
import { tslFbm3, tslRidgedFbm2, tslTriplanarFbm } from '../core/tslNoise'
import { disposeObject3D } from '../core/disposeUtils'
import {
  WorldSpline,
  sampleCorridorTerrainHeight,
  type SplineSample
} from './WorldSpline'
import { sampleBiomeAt } from './BiomeRegistry'

export const CHUNK_LENGTH_M = 60
export const CHUNK_BACK_COUNT = 7 // -420m behind train
export const CHUNK_AHEAD_COUNT = 16 // +960m ahead of train
export const RAIL_GAUGE_M = 1.435
export const HALF_GAUGE_M = RAIL_GAUGE_M * 0.5

// Non-uniform lateral offsets (±280m): dense near track & station terrace, sweeping outward to mountain ridges
const LATERAL_OFFSETS: readonly number[] = [
  -280, -225, -175, -130, -92, -62, -40, -24, -14, -8.5, -4.5, 0,
  4.5, 8.5, 14, 24, 40, 62, 92, 130, 175, 225, 280
]

interface StreamedChunk {
  index: number
  sStart: number
  sEnd: number
  group: THREE.Group
}

function hash2D(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123
  return n - Math.floor(n)
}

/**
 * Build a sculpted multi-tier Nordic spruce/pine BufferGeometry with baked vertex colors
 * (dark timber trunk + 4 overlapping ruffled conical foliage tiers) for crisp single-draw instancing.
 */
function buildNordicConiferGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const pushPart = (geom: THREE.BufferGeometry, hex: string, yOffset: number) => {
    geom.translate(0, yOffset, 0)
    const count = geom.attributes.position.count
    const col = new THREE.Color(hex)
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      colors[i * 3 + 0] = col.r
      colors[i * 3 + 1] = col.g
      colors[i * 3 + 2] = col.b
    }
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    parts.push(geom.toNonIndexed())
  }

  // Grounded trunk (extends -0.6m into ground so steep slopes never expose root gaps!)
  pushPart(new THREE.CylinderGeometry(0.16, 0.26, 2.8, 6), '#463326', 0.8)

  // 4 layered Nordic spruce bough tiers
  pushPart(new THREE.ConeGeometry(2.15, 3.2, 7), '#1e3a2f', 3.1)
  pushPart(new THREE.ConeGeometry(1.75, 3.0, 7), '#234236', 5.0)
  pushPart(new THREE.ConeGeometry(1.30, 2.7, 7), '#274a3d', 6.8)
  pushPart(new THREE.ConeGeometry(0.82, 2.2, 6), '#2d5345', 8.4)

  // Merge non-indexed geometries cleanly
  let totalVerts = 0
  for (const p of parts) totalVerts += p.attributes.position.count
  const positions = new Float32Array(totalVerts * 3)
  const normals = new Float32Array(totalVerts * 3)
  const colors = new Float32Array(totalVerts * 3)

  let offset = 0
  for (const p of parts) {
    const pos = p.attributes.position as THREE.BufferAttribute
    const nrm = p.attributes.normal as THREE.BufferAttribute
    const col = p.attributes.color as THREE.BufferAttribute
    positions.set(pos.array as Float32Array, offset * 3)
    normals.set(nrm.array as Float32Array, offset * 3)
    colors.set(col.array as Float32Array, offset * 3)
    offset += pos.count
    p.dispose()
  }

  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  merged.computeBoundingSphere()
  return merged
}

function buildBoulderGeometry(): THREE.BufferGeometry {
  const geom = new THREE.DodecahedronGeometry(1.0, 1)
  const pos = geom.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const warp = 0.82 + 0.28 * Math.sin(x * 3.1 + y * 2.7) * Math.cos(z * 2.9)
    pos.setXYZ(i, x * warp * 1.15, y * warp * 0.72, z * warp * 1.05)
  }
  geom.computeVertexNormals()
  return geom
}

export class WorldStreamer {
  public readonly group = new THREE.Group()
  private readonly chunksGroup = new THREE.Group()
  private readonly spline: WorldSpline
  private readonly chunks = new Map<number, StreamedChunk>()

  // Shared materials & geometries (zero duplication across chunks)
  private readonly terrainMat: THREE.MeshStandardNodeMaterial
  private readonly ballastMat: THREE.MeshStandardNodeMaterial
  private readonly railMat: THREE.MeshStandardNodeMaterial
  private readonly sleeperMat: THREE.MeshStandardNodeMaterial
  private readonly viaductStoneMat: THREE.MeshStandardNodeMaterial
  private readonly catenarySteelMat: THREE.MeshStandardNodeMaterial
  private readonly wireMat: THREE.MeshBasicNodeMaterial
  private readonly coniferMat: THREE.MeshStandardNodeMaterial
  private readonly boulderMat: THREE.MeshStandardNodeMaterial
  private readonly fenceWoodMat: THREE.MeshStandardNodeMaterial

  private readonly sleeperGeom: THREE.BoxGeometry
  private readonly mastPoleGeom: THREE.BoxGeometry
  private readonly mastArmGeom: THREE.BoxGeometry
  private readonly coniferGeom: THREE.BufferGeometry
  private readonly boulderGeom: THREE.BufferGeometry

  // Beer-Lambert Fjord water plane
  private readonly waterMesh: THREE.Mesh
  private readonly uWaterTime = uniform(0.0)
  private readonly uSunDir = uniform(new THREE.Vector3(0.5, 0.4, 0.6))
  private readonly uSkyHorizon = uniform(new THREE.Color('#c2dcf0'))
  private readonly uSkyZenith = uniform(new THREE.Color('#1f59a4'))
  private readonly uSunColor = uniform(new THREE.Color('#fff2cf'))
  private readonly uDaylight = uniform(0.85)
  private readonly uGlobalSnowBoost = uniform(0.85)

  private lastCenterChunk = Number.NaN

  constructor(spline: WorldSpline) {
    this.spline = spline
    this.group.name = 'WorldStreamer'
    this.chunksGroup.name = 'StreamedChunks'
    this.group.add(this.chunksGroup)

    // 1. Pure TSL Tri-Biome Terrain Material (snowfields, alpine granite, boreal moss, fjord rock)
    this.terrainMat = this.createTerrainMaterial()

    // 2. Track & Viaduct materials
    this.ballastMat = new THREE.MeshStandardNodeMaterial({
      color: '#5a5f66',
      roughness: 0.94,
      metalness: 0.04
    })
    const ballastNoise = tslFbm3(positionWorld.xz.mul(0.85))
    this.ballastMat.colorNode = mix(color('#494e55'), color('#717780'), ballastNoise)

    this.railMat = new THREE.MeshStandardNodeMaterial({
      color: '#aeb7c2',
      roughness: 0.24,
      metalness: 0.88
    })

    this.sleeperMat = new THREE.MeshStandardNodeMaterial({
      color: '#3f3127',
      roughness: 0.88,
      metalness: 0.05
    })

    this.viaductStoneMat = new THREE.MeshStandardNodeMaterial({
      color: '#80878f',
      roughness: 0.86,
      metalness: 0.05
    })
    const stoneGrain = tslTriplanarFbm(positionWorld, normalWorld, 0.22)
    const stoneSnowTop = smoothstep(float(0.68), float(0.92), normalWorld.y).mul(this.uGlobalSnowBoost).mul(0.75)
    this.viaductStoneMat.colorNode = mix(
      mix(color('#5e646d'), color('#939aa3'), stoneGrain),
      color('#dde6ef'),
      stoneSnowTop
    )

    this.catenarySteelMat = new THREE.MeshStandardNodeMaterial({
      color: '#434d58',
      roughness: 0.45,
      metalness: 0.72
    })

    this.wireMat = new THREE.MeshBasicNodeMaterial({
      color: '#252c34'
    })

    this.fenceWoodMat = new THREE.MeshStandardNodeMaterial({
      color: '#6b5340',
      roughness: 0.88,
      metalness: 0.04
    })

    // 3. Conifer TSL Material (vertex colors + snow-dusted upper bough facets!)
    this.coniferMat = new THREE.MeshStandardNodeMaterial({
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.02
    })
    const treeVertexCol = attribute('color', 'vec3')
    const boughSnowNoise = tslFbm3(positionWorld.xz.mul(0.28))
    const upSnowMask = smoothstep(float(0.32), float(0.72), normalWorld.y)
      .mul(smoothstep(float(0.18), float(0.62), boughSnowNoise.add(0.22)))
      .mul(this.uGlobalSnowBoost)
      .mul(0.84)
    this.coniferMat.colorNode = mix(treeVertexCol, color('#e4edf6'), upSnowMask)

    // 4. Boulder Material (granite with snow cap)
    this.boulderMat = new THREE.MeshStandardNodeMaterial({
      color: '#67717c',
      roughness: 0.88,
      metalness: 0.06
    })
    const rockPattern = tslTriplanarFbm(positionWorld, normalWorld, 0.35)
    const rockSnow = smoothstep(float(0.54), float(0.84), normalWorld.y).mul(this.uGlobalSnowBoost).mul(0.82)
    this.boulderMat.colorNode = mix(
      mix(color('#4e5762'), color('#7f8994'), rockPattern),
      color('#e2ebf4'),
      rockSnow
    )

    // Shared geometries
    this.sleeperGeom = new THREE.BoxGeometry(2.45, 0.14, 0.24)
    this.mastPoleGeom = new THREE.BoxGeometry(0.18, 7.2, 0.18)
    this.mastArmGeom = new THREE.BoxGeometry(3.6, 0.11, 0.11)
    this.coniferGeom = buildNordicConiferGeometry()
    this.boulderGeom = buildBoulderGeometry()

    // 5. Beer-Lambert Fjord Water Plane (y = 0)
    this.waterMesh = this.createFjordWaterMesh()
    this.group.add(this.waterMesh)
  }

  private createTerrainMaterial(): THREE.MeshStandardNodeMaterial {
    const mat = new THREE.MeshStandardNodeMaterial({
      roughness: 0.88,
      metalness: 0.03
    })

    const biomeAttr = attribute('aBiomeData', 'vec3') // x=snowCover, y=fjordWeight, z=embankment
    const snowCover = biomeAttr.x
    const fjordWeight = biomeAttr.y

    const worldY = positionWorld.y
    const slope = float(1.0).sub(normalWorld.y.clamp(0.0, 1.0))
    const cliffMask = smoothstep(float(0.24), float(0.56), slope)

    const macroNoise = tslFbm3(positionWorld.xz.mul(0.014))
    const detailNoise = tslFbm3(positionWorld.xz.mul(0.085))
    const rockRidges = tslRidgedFbm2(positionWorld.xz.mul(0.045))
    const triRock = tslTriplanarFbm(positionWorld, normalWorld, 0.06)

    // Alpine snowfield vs exposed slate-granite ridges
    const snowWarm = mix(color('#dbe5f0'), color('#f3f7fb'), macroNoise.mul(0.65).add(detailNoise.mul(0.35)))
    const alpineGranite = mix(color('#4b5563'), color('#7c8795'), triRock.mul(0.7).add(rockRidges.mul(0.3)))

    // Fjord mossy pine meadow & wet coastal shoreline rock
    const fjordMoss = mix(color('#2d4739'), color('#4e6550'), macroNoise.mul(0.6).add(detailNoise.mul(0.4)))
    const wetShoreRock = mix(color('#2d3740'), color('#535f6a'), triRock)
    const shorelineMask = float(1.0).sub(smoothstep(float(0.5), float(5.5), worldY)).mul(fjordWeight)

    // Combine biome base ground
    const snowElevBoost = smoothstep(float(18.0), float(46.0), worldY).mul(0.55)
    const effectiveSnow = snowCover
      .add(snowElevBoost)
      .sub(slope.mul(0.95))
      .add(macroNoise.mul(0.18).sub(0.09))
      .clamp(0.0, 1.0)
    const snowMask = smoothstep(float(0.34), float(0.66), effectiveSnow)

    let groundCol = mix(fjordMoss, snowWarm, snowMask)
    groundCol = mix(groundCol, alpineGranite, cliffMask.mul(0.92))
    groundCol = mix(groundCol, wetShoreRock, shorelineMask.mul(0.85))

    mat.colorNode = groundCol
    mat.roughnessNode = mix(
      mix(float(0.90), float(0.76), snowMask),
      float(0.34),
      shorelineMask.mul(0.85)
    )
    return mat
  }

  private createFjordWaterMesh(): THREE.Mesh {
    const geom = new THREE.PlaneGeometry(1800, 1800, 1, 1)
    geom.rotateX(-Math.PI / 2)

    const mat = new THREE.MeshBasicNodeMaterial({
      transparent: false,
      depthWrite: true,
      fog: true
    })

    const wPos = positionWorld
    const t = this.uWaterTime
    const uv1 = wPos.xz.mul(0.045).add(vec2(t.mul(0.08), t.mul(0.05)))
    const uv2 = wPos.xz.mul(0.11).add(vec2(t.mul(-0.06), t.mul(0.09)))
    const w1 = tslFbm3(uv1)
    const w2 = tslFbm3(uv2)
    const waveMix = w1.mul(0.6).add(w2.mul(0.4))

    // Perturbed wave normal for Fresnel & crisp sun glints
    const nx = w1.sub(0.5).mul(0.18).add(sin(wPos.x.mul(0.25).add(t.mul(1.8))).mul(0.025))
    const nz = w2.sub(0.5).mul(0.18).add(sin(wPos.z.mul(0.22).sub(t.mul(1.5))).mul(0.025))
    const waterNormal = vec3(nx, float(1.0), nz).normalize()

    const viewDir = cameraPosition.sub(wPos).normalize()
    const ndotv = waterNormal.dot(viewDir).clamp(0.0, 1.0)
    const fresnel = pow(float(1.0).sub(ndotv), float(4.2)).mul(0.88).add(0.06)

    // Beer-Lambert deep fjord emerald -> Nordic slate-indigo body
    const shallowTeal = color('#1d5e64')
    const deepFjord = color('#0c273a')
    const depthFactor = exp(float(-0.45).sub(waveMix.mul(1.2))).clamp(0.0, 1.0)
    const waterBody = mix(deepFjord, shallowTeal, depthFactor).mul(
      mix(float(0.24), float(1.0), this.uDaylight)
    )

    const skyReflect = mix(this.uSkyHorizon, this.uSkyZenith, ndotv.mul(0.55))

    // Crisp solar specular sparkle across fjord ripples
    const halfVec = this.uSunDir.add(viewDir).normalize()
    const specAngle = waterNormal.dot(halfVec).clamp(0.0, 1.0)
    const sunSpec = pow(specAngle, float(140.0)).mul(1.8).add(pow(specAngle, float(24.0)).mul(0.22))
    const specCol = this.uSunColor.mul(sunSpec).mul(mix(float(0.15), float(1.0), this.uDaylight))

    mat.colorNode = mix(waterBody, skyReflect, fresnel).add(specCol)

    const mesh = new THREE.Mesh(geom, mat)
    mesh.name = 'FjordWaterPlane'
    mesh.position.y = 0.0
    mesh.frustumCulled = false
    mesh.receiveShadow = false
    mesh.castShadow = false
    return mesh
  }

  public applyOriginShift(delta: THREE.Vector3): void {
    for (const chunk of this.chunks.values()) {
      chunk.group.position.sub(delta)
    }
    this.waterMesh.position.x -= delta.x
    this.waterMesh.position.z -= delta.z
  }

  public update(
    trainS: number,
    elapsed: number,
    atmosphereInfo: {
      sunDir: THREE.Vector3
      skyHorizon: THREE.Color
      skyZenith: THREE.Color
      sunColor: THREE.Color
      daylightFactor: number
      focusPos: THREE.Vector3
    }
  ): void {
    this.uWaterTime.value = elapsed
    this.uSunDir.value.copy(atmosphereInfo.sunDir)
    this.uSkyHorizon.value.copy(atmosphereInfo.skyHorizon)
    this.uSkyZenith.value.copy(atmosphereInfo.skyZenith)
    this.uSunColor.value.copy(atmosphereInfo.sunColor)
    this.uDaylight.value = atmosphereInfo.daylightFactor

    const biomeNow = sampleBiomeAt(trainS)
    this.uGlobalSnowBoost.value = biomeNow.snowCover

    // Keep fjord water centered around focus position and visible whenever fjord water exists nearby
    this.waterMesh.position.set(atmosphereInfo.focusPos.x, 0.0, atmosphereInfo.focusPos.z)
    const sampleAhead = sampleBiomeAt(trainS + 320)
    const sampleBehind = sampleBiomeAt(Math.max(0, trainS - 200))
    const maxFjord = Math.max(biomeNow.fjordWeight, sampleAhead.fjordWeight, sampleBehind.fjordWeight)
    this.waterMesh.visible = maxFjord > 0.01

    const centerChunk = Math.floor(trainS / CHUNK_LENGTH_M)
    if (centerChunk === this.lastCenterChunk) return
    this.lastCenterChunk = centerChunk

    const minChunk = centerChunk - CHUNK_BACK_COUNT
    const maxChunk = centerChunk + CHUNK_AHEAD_COUNT

    // Dispose out-of-range chunks
    for (const [idx, chunk] of this.chunks.entries()) {
      if (idx < minChunk || idx > maxChunk) {
        this.chunksGroup.remove(chunk.group)
        this.disposeChunkUniqueGeometry(chunk.group)
        this.chunks.delete(idx)
      }
    }

    // Build newly entered chunks
    for (let idx = minChunk; idx <= maxChunk; idx++) {
      if (!this.chunks.has(idx)) {
        const chunk = this.buildChunk(idx)
        this.chunks.set(idx, chunk)
        this.chunksGroup.add(chunk.group)
      }
    }
  }

  /**
   * Clear and rebuild all chunks cleanly after an instant jump / origin reset.
   */
  public rebuildAround(trainS: number): void {
    for (const chunk of this.chunks.values()) {
      this.chunksGroup.remove(chunk.group)
      this.disposeChunkUniqueGeometry(chunk.group)
    }
    this.chunks.clear()
    this.lastCenterChunk = Number.NaN
    const centerChunk = Math.floor(trainS / CHUNK_LENGTH_M)
    this.lastCenterChunk = centerChunk
    for (let idx = centerChunk - CHUNK_BACK_COUNT; idx <= centerChunk + CHUNK_AHEAD_COUNT; idx++) {
      const chunk = this.buildChunk(idx)
      this.chunks.set(idx, chunk)
      this.chunksGroup.add(chunk.group)
    }
  }

  public getActiveChunkCount(): number {
    return this.chunks.size
  }

  private disposeChunkUniqueGeometry(group: THREE.Group): void {
    const sharedGeoms = new Set<THREE.BufferGeometry>([
      this.sleeperGeom,
      this.mastPoleGeom,
      this.mastArmGeom,
      this.coniferGeom,
      this.boulderGeom
    ])
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry && !sharedGeoms.has(obj.geometry)) {
        obj.geometry.dispose()
      }
    })
  }

  private buildChunk(chunkIndex: number): StreamedChunk {
    const sStart = chunkIndex * CHUNK_LENGTH_M
    const sEnd = sStart + CHUNK_LENGTH_M
    const group = new THREE.Group()
    group.name = `WorldChunk_${chunkIndex}`

    const longSteps = 12 // 5m longitudinal resolution
    const samples: SplineSample[] = []
    for (let i = 0; i <= longSteps; i++) {
      const s = sStart + (i / longSteps) * CHUNK_LENGTH_M
      samples.push(this.spline.sampleLocal(s))
    }

    // 1. Symmetric 360° Terrain Mesh (±280m lateral on BOTH sides)
    const terrainMesh = this.buildTerrainMesh(samples)
    group.add(terrainMesh)

    // 2. Trackbed (Ballast prism OR Stone-Arch Viaduct Bridge)
    const midSample = samples[Math.floor(longSteps / 2)]
    const isViaduct = midSample.viaductFactor > 0.35
    if (isViaduct) {
      group.add(this.buildViaductAssembly(samples))
    } else {
      group.add(this.buildBallastMesh(samples))
    }

    // 3. Twin Continuous Steel Rails & Instanced Sleepers
    group.add(this.buildTwinRailsMesh(samples))
    group.add(this.buildSleepersInstanced(sStart, sEnd))

    // 4. Overhead Catenary Masts & Contact Wire
    group.add(this.buildCatenaryAssembly(sStart, sEnd, samples))

    // 5. Grounded Instanced Conifers & Alpine Boulders (both sides!)
    const { conifers, boulders } = this.buildChunkFloraAndRocks(chunkIndex, sStart, sEnd)
    if (conifers) group.add(conifers)
    if (boulders) group.add(boulders)

    // 6. Trackside wooden snow fences on open alpine stretches
    if (!isViaduct && midSample.stationFactor < 0.2 && midSample.snowCover > 0.5) {
      const fence = this.buildSnowFence(samples)
      if (fence) group.add(fence)
    }

    return { index: chunkIndex, sStart, sEnd, group }
  }

  private buildTerrainMesh(samples: SplineSample[]): THREE.Mesh {
    const rows = samples.length
    const cols = LATERAL_OFFSETS.length
    const vertCount = rows * cols
    const positions = new Float32Array(vertCount * 3)
    const biomeData = new Float32Array(vertCount * 3)
    const indices: number[] = []

    let pIdx = 0
    let bIdx = 0
    for (let r = 0; r < rows; r++) {
      const smp = samples[r]
      for (let c = 0; c < cols; c++) {
        const lat = LATERAL_OFFSETS[c]
        const px = smp.pos.x + smp.flatRight.x * lat
        const pz = smp.pos.z + smp.flatRight.z * lat
        const py = sampleCorridorTerrainHeight(
          smp.s,
          lat,
          smp.elevation,
          smp.viaductFactor,
          smp.stationFactor,
          smp.fjordWeight
        )
        positions[pIdx++] = px
        positions[pIdx++] = py
        positions[pIdx++] = pz

        biomeData[bIdx++] = smp.snowCover
        biomeData[bIdx++] = smp.fjordWeight
        biomeData[bIdx++] = Math.abs(lat) < 9 ? 1.0 : 0.0
      }
    }

    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const i0 = r * cols + c
        const i1 = i0 + 1
        const i2 = i0 + cols
        const i3 = i2 + 1
        // Winding facing upward (+Y)
        indices.push(i0, i1, i2, i1, i3, i2)
      }
    }

    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geom.setAttribute('aBiomeData', new THREE.BufferAttribute(biomeData, 3))
    geom.setIndex(indices)
    geom.computeVertexNormals()

    const mesh = new THREE.Mesh(geom, this.terrainMat)
    mesh.receiveShadow = true
    mesh.castShadow = false
    return mesh
  }

  private buildBallastMesh(samples: SplineSample[]): THREE.Mesh {
    // Cross-section profile: outer-left shoulder -> top-left -> top-right -> outer-right shoulder
    const profile: [number, number][] = [
      [-3.4, -0.58],
      [-2.15, -0.15],
      [2.15, -0.15],
      [3.4, -0.58]
    ]
    const rows = samples.length
    const cols = profile.length
    const positions = new Float32Array(rows * cols * 3)
    const indices: number[] = []

    let idx = 0
    for (let r = 0; r < rows; r++) {
      const smp = samples[r]
      for (let c = 0; c < cols; c++) {
        const [lat, dy] = profile[c]
        positions[idx++] = smp.pos.x + smp.right.x * lat + smp.up.x * dy
        positions[idx++] = smp.pos.y + smp.right.y * lat + smp.up.y * dy
        positions[idx++] = smp.pos.z + smp.right.z * lat + smp.up.z * dy
      }
    }

    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const i0 = r * cols + c
        const i1 = i0 + 1
        const i2 = i0 + cols
        const i3 = i2 + 1
        indices.push(i0, i1, i2, i1, i3, i2)
      }
    }

    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geom.setIndex(indices)
    geom.computeVertexNormals()

    const mesh = new THREE.Mesh(geom, this.ballastMat)
    mesh.receiveShadow = true
    mesh.castShadow = false
    return mesh
  }

  private buildTwinRailsMesh(samples: SplineSample[]): THREE.Mesh {
    // Extrude two rectangular steel rail bars (left at -HALF_GAUGE_M, right at +HALF_GAUGE_M)
    // Top of rail sits at exact y = 0.0 in track-local frame; base at -0.16m
    const railOffsets = [-HALF_GAUGE_M, HALF_GAUGE_M]
    const hw = 0.045
    const railProfile: [number, number][] = [
      [-hw, -0.16],
      [-hw, 0.0],
      [hw, 0.0],
      [hw, -0.16]
    ]
    const rows = samples.length
    const cols = railProfile.length
    const positions = new Float32Array(railOffsets.length * rows * cols * 3)
    const indices: number[] = []

    let pIdx = 0
    for (let railIdx = 0; railIdx < railOffsets.length; railIdx++) {
      const rOff = railOffsets[railIdx]
      const baseVert = railIdx * rows * cols
      for (let r = 0; r < rows; r++) {
        const smp = samples[r]
        for (let c = 0; c < cols; c++) {
          const [dx, dy] = railProfile[c]
          const lat = rOff + dx
          positions[pIdx++] = smp.pos.x + smp.right.x * lat + smp.up.x * dy
          positions[pIdx++] = smp.pos.y + smp.right.y * lat + smp.up.y * dy
          positions[pIdx++] = smp.pos.z + smp.right.z * lat + smp.up.z * dy
        }
      }
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const i0 = baseVert + r * cols + c
          const i1 = i0 + 1
          const i2 = i0 + cols
          const i3 = i2 + 1
          indices.push(i0, i1, i2, i1, i3, i2)
        }
      }
    }

    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geom.setIndex(indices)
    geom.computeVertexNormals()

    const mesh = new THREE.Mesh(geom, this.railMat)
    mesh.receiveShadow = true
    mesh.castShadow = false
    return mesh
  }

  private buildSleepersInstanced(sStart: number, sEnd: number): THREE.InstancedMesh {
    const spacing = 0.75
    const count = Math.floor((sEnd - sStart) / spacing)
    const inst = new THREE.InstancedMesh(this.sleeperGeom, this.sleeperMat, count)
    inst.receiveShadow = true
    inst.castShadow = false

    const mat = new THREE.Matrix4()
    const basis = new THREE.Matrix4()
    const pos = new THREE.Vector3()

    for (let i = 0; i < count; i++) {
      const s = sStart + (i + 0.5) * spacing
      const smp = this.spline.sampleLocal(s)
      pos.copy(smp.pos).addScaledVector(smp.up, -0.17)
      basis.makeBasis(smp.left, smp.up, smp.tangent)
      mat.copy(basis).setPosition(pos)
      inst.setMatrixAt(i, mat)
    }
    inst.instanceMatrix.needsUpdate = true
    return inst
  }

  private buildViaductAssembly(samples: SplineSample[]): THREE.Group {
    const g = new THREE.Group()
    g.name = 'StoneArchViaduct'

    // 1. Stone bridge deck + twin parapet walls extruded along samples
    const deckProfile: [number, number][] = [
      [-2.85, -1.65],
      [-2.85, 0.72],
      [-2.42, 0.72],
      [-2.42, -0.16],
      [2.42, -0.16],
      [2.42, 0.72],
      [2.85, 0.72],
      [2.85, -1.65]
    ]
    const rows = samples.length
    const cols = deckProfile.length
    const positions = new Float32Array(rows * cols * 3)
    const indices: number[] = []
    let pIdx = 0
    for (let r = 0; r < rows; r++) {
      const smp = samples[r]
      for (let c = 0; c < cols; c++) {
        const [lat, dy] = deckProfile[c]
        positions[pIdx++] = smp.pos.x + smp.flatRight.x * lat
        positions[pIdx++] = smp.pos.y + dy
        positions[pIdx++] = smp.pos.z + smp.flatRight.z * lat
      }
    }
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const i0 = r * cols + c
        const i1 = i0 + 1
        const i2 = i0 + cols
        const i3 = i2 + 1
        indices.push(i0, i1, i2, i1, i3, i2)
      }
    }
    const deckGeom = new THREE.BufferGeometry()
    deckGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    deckGeom.setIndex(indices)
    deckGeom.computeVertexNormals()
    const deckMesh = new THREE.Mesh(deckGeom, this.viaductStoneMat)
    deckMesh.castShadow = true
    deckMesh.receiveShadow = true
    g.add(deckMesh)

    // 2. Massive battered stone piers + true sculpted semicircular stone arches every 15m (4 spans per 60m chunk)
    const spanCount = 4
    const stepIdx = Math.floor((rows - 1) / spanCount)
    const pierGeom = new THREE.BoxGeometry(5.6, 28, 2.6)

    // True arched stone spandrel wall via ExtrudeGeometry (12.8m clear span, 5.4m arch radius!)
    const archSpanHalf = 6.4
    const archWallH = 7.2
    const archRadius = 5.4
    const spandrelShape = new THREE.Shape()
    spandrelShape.moveTo(-archSpanHalf, 0)
    spandrelShape.lineTo(archSpanHalf, 0)
    spandrelShape.lineTo(archSpanHalf, -archWallH)
    spandrelShape.lineTo(archRadius, -archWallH)
    spandrelShape.absarc(0, -archWallH, archRadius, 0, Math.PI, false)
    spandrelShape.lineTo(-archSpanHalf, -archWallH)
    spandrelShape.closePath()
    const archWallGeom = new THREE.ExtrudeGeometry(spandrelShape, {
      depth: 5.2,
      bevelEnabled: false,
      curveSegments: 16
    })
    archWallGeom.translate(0, 0, -2.6)
    archWallGeom.rotateY(Math.PI / 2)

    const mat4 = new THREE.Matrix4()
    const up = new THREE.Vector3(0, 1, 0)
    const tmpFwd = new THREE.Vector3()
    const tmpRight = new THREE.Vector3()

    for (let i = 0; i < spanCount; i++) {
      const smp = samples[i * stepIdx]
      const smpMid = samples[Math.min(rows - 1, i * stepIdx + Math.floor(stepIdx / 2))]

      // Tall stone pier plunging deeply below gorge/waterline
      const pier = new THREE.Mesh(pierGeom, this.viaductStoneMat)
      tmpFwd.set(smp.tangent.x, 0, smp.tangent.z).normalize()
      tmpRight.crossVectors(up, tmpFwd).normalize()
      mat4.makeBasis(tmpRight, up, tmpFwd)
      pier.quaternion.setFromRotationMatrix(mat4)
      pier.position.set(smp.pos.x, smp.pos.y - 15.2, smp.pos.z)
      pier.castShadow = true
      pier.receiveShadow = true
      g.add(pier)

      // Sculpted semicircular stone-arch spandrel spanning cleanly between piers
      const spandrel = new THREE.Mesh(archWallGeom, this.viaductStoneMat)
      tmpFwd.set(smpMid.tangent.x, 0, smpMid.tangent.z).normalize()
      tmpRight.crossVectors(up, tmpFwd).normalize()
      mat4.makeBasis(tmpRight, up, tmpFwd)
      spandrel.quaternion.setFromRotationMatrix(mat4)
      spandrel.position.set(smpMid.pos.x, smpMid.pos.y - 1.4, smpMid.pos.z)
      spandrel.castShadow = true
      spandrel.receiveShadow = true
      g.add(spandrel)
    }

    return g
  }

  private buildCatenaryAssembly(
    sStart: number,
    sEnd: number,
    samples: SplineSample[]
  ): THREE.Group {
    const g = new THREE.Group()
    g.name = 'Catenary'

    // 2 masts per 60m chunk (at +15m and +45m), mounted on the LEFT side (-3.3m) so right-side station platforms stay 100% clear!
    const mastPositions = [sStart + 15, sStart + 45]
    const up = new THREE.Vector3(0, 1, 0)
    const basis = new THREE.Matrix4()

    for (const ms of mastPositions) {
      if (ms > sEnd) continue
      const smp = this.spline.sampleLocal(ms)
      const mastGroup = new THREE.Group()
      mastGroup.position.set(
        smp.pos.x - smp.flatRight.x * 3.35,
        smp.pos.y - 0.3,
        smp.pos.z - smp.flatRight.z * 3.35
      )
      const fwdFlat = new THREE.Vector3(smp.tangent.x, 0, smp.tangent.z).normalize()
      const leftFlat = new THREE.Vector3().crossVectors(up, fwdFlat).normalize()
      basis.makeBasis(leftFlat, up, fwdFlat)
      mastGroup.quaternion.setFromRotationMatrix(basis)

      const pole = new THREE.Mesh(this.mastPoleGeom, this.catenarySteelMat)
      pole.position.y = 3.55
      pole.castShadow = true
      mastGroup.add(pole)

      // Mast sits on left (+X in local frame), so cantilever arm extends toward track (-X)
      const arm = new THREE.Mesh(this.mastArmGeom, this.catenarySteelMat)
      arm.position.set(-1.85, 5.75, 0)
      mastGroup.add(arm)

      const brace = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.07, 0.07), this.catenarySteelMat)
      brace.position.set(-1.05, 6.28, 0)
      brace.rotation.z = 0.36
      mastGroup.add(brace)

      g.add(mastGroup)
    }

    // Continuous overhead contact wire (5.65m above rail crown)
    const wirePts: number[] = []
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i]
      const b = samples[i + 1]
      wirePts.push(a.pos.x, a.pos.y + 5.65, a.pos.z, b.pos.x, b.pos.y + 5.65, b.pos.z)
    }
    const wireGeom = new THREE.BufferGeometry()
    wireGeom.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3))
    const wireLine = new THREE.LineSegments(wireGeom, this.wireMat)
    g.add(wireLine)

    return g
  }

  private buildSnowFence(samples: SplineSample[]): THREE.Group | null {
    const g = new THREE.Group()
    const postGeom = new THREE.BoxGeometry(0.12, 1.35, 0.12)
    const railGeom = new THREE.BoxGeometry(0.06, 0.14, 5.1)
    const up = new THREE.Vector3(0, 1, 0)
    const basis = new THREE.Matrix4()

    // Place gentle Nordic timber snow-fence segments along the left embankment (-7.8m)
    for (let i = 1; i < samples.length - 1; i += 2) {
      const smp = samples[i]
      const lat = -8.4
      const py = sampleCorridorTerrainHeight(
        smp.s,
        lat,
        smp.elevation,
        smp.viaductFactor,
        smp.stationFactor,
        smp.fjordWeight
      )
      const seg = new THREE.Group()
      seg.position.set(smp.pos.x + smp.flatRight.x * lat, py, smp.pos.z + smp.flatRight.z * lat)
      const fwdFlat = new THREE.Vector3(smp.tangent.x, 0, smp.tangent.z).normalize()
      const leftFlat = new THREE.Vector3().crossVectors(up, fwdFlat).normalize()
      basis.makeBasis(leftFlat, up, fwdFlat)
      seg.quaternion.setFromRotationMatrix(basis)

      const post = new THREE.Mesh(postGeom, this.fenceWoodMat)
      post.position.y = 0.62
      seg.add(post)

      const r1 = new THREE.Mesh(railGeom, this.fenceWoodMat)
      r1.position.set(0.06, 0.96, 2.5)
      const r2 = new THREE.Mesh(railGeom, this.fenceWoodMat)
      r2.position.set(0.06, 0.56, 2.5)
      seg.add(r1, r2)

      g.add(seg)
    }
    return g
  }

  private buildChunkFloraAndRocks(
    chunkIndex: number,
    sStart: number,
    sEnd: number
  ): { conifers: THREE.InstancedMesh | null; boulders: THREE.InstancedMesh | null } {
    const treeMatrices: THREE.Matrix4[] = []
    const rockMatrices: THREE.Matrix4[] = []

    const dummyPos = new THREE.Vector3()
    const dummyQuat = new THREE.Quaternion()
    const dummyScale = new THREE.Vector3()
    const yAxis = new THREE.Vector3(0, 1, 0)

    // Populate symmetric Nordic conifers on BOTH sides (±11.5m .. ±210m)
    const candidateTrees = 54
    for (let i = 0; i < candidateTrees; i++) {
      const r1 = hash2D(chunkIndex * 3.1 + i * 0.73, 1.9)
      const r2 = hash2D(chunkIndex * 5.7 + i * 1.13, 4.3)
      const r3 = hash2D(chunkIndex * 2.3 + i * 1.91, 8.7)
      const r4 = hash2D(chunkIndex * 7.1 + i * 0.41, 13.1)

      const s = sStart + r1 * (sEnd - sStart)
      const side = r2 < 0.5 ? -1 : 1
      const distNorm = Math.pow(r3, 1.35)
      const lateral = side * (11.5 + distNorm * 190)

      const smp = this.spline.sampleLocal(s)
      if (smp.viaductFactor > 0.22 && Math.abs(lateral) < 42) continue
      // Keep station platform & village clearing unobstructed
      if (smp.stationFactor > 0.15 && lateral > -15 && lateral < 72) continue

      const y = sampleCorridorTerrainHeight(
        s,
        lateral,
        smp.elevation,
        smp.viaductFactor,
        smp.stationFactor,
        smp.fjordWeight
      )
      // Keep trees above fjord water level & below high sheer alpine snow peaks
      if (smp.fjordWeight > 0.25 && y < 1.6) continue
      if (y - smp.elevation > 48) continue

      dummyPos.set(
        smp.pos.x + smp.flatRight.x * lateral,
        y - 0.15,
        smp.pos.z + smp.flatRight.z * lateral
      )
      const scale = 0.78 + r4 * 0.78
      dummyQuat.setFromAxisAngle(yAxis, r2 * Math.PI * 2)
      dummyScale.set(scale * (0.9 + r1 * 0.2), scale * (0.92 + r3 * 0.26), scale * (0.9 + r1 * 0.2))
      const m = new THREE.Matrix4().compose(dummyPos, dummyQuat, dummyScale)
      treeMatrices.push(m)
    }

    // Populate grounded granite boulders along embankments & fjord shores
    const candidateRocks = 14
    for (let i = 0; i < candidateRocks; i++) {
      const r1 = hash2D(chunkIndex * 9.3 + i * 1.37, 21.1)
      const r2 = hash2D(chunkIndex * 4.1 + i * 2.29, 33.7)
      const r3 = hash2D(chunkIndex * 6.9 + i * 0.87, 47.3)

      const s = sStart + r1 * (sEnd - sStart)
      const side = r2 < 0.5 ? -1 : 1
      const lateral = side * (9.5 + Math.pow(r3, 1.5) * 95)

      const smp = this.spline.sampleLocal(s)
      if (smp.stationFactor > 0.15 && lateral > -14 && lateral < 70) continue
      const y = sampleCorridorTerrainHeight(
        s,
        lateral,
        smp.elevation,
        smp.viaductFactor,
        smp.stationFactor,
        smp.fjordWeight
      )
      if (smp.fjordWeight > 0.25 && y < -0.4) continue

      dummyPos.set(
        smp.pos.x + smp.flatRight.x * lateral,
        y - 0.25,
        smp.pos.z + smp.flatRight.z * lateral
      )
      const sc = 0.75 + r3 * 1.95
      dummyQuat.setFromAxisAngle(yAxis, r2 * Math.PI * 2)
      dummyScale.set(sc * 1.15, sc * 0.78, sc)
      rockMatrices.push(new THREE.Matrix4().compose(dummyPos, dummyQuat, dummyScale))
    }

    let conifers: THREE.InstancedMesh | null = null
    if (treeMatrices.length > 0) {
      conifers = new THREE.InstancedMesh(this.coniferGeom, this.coniferMat, treeMatrices.length)
      for (let i = 0; i < treeMatrices.length; i++) {
        conifers.setMatrixAt(i, treeMatrices[i])
      }
      conifers.instanceMatrix.needsUpdate = true
      conifers.castShadow = true
      conifers.receiveShadow = true
    }

    let boulders: THREE.InstancedMesh | null = null
    if (rockMatrices.length > 0) {
      boulders = new THREE.InstancedMesh(this.boulderGeom, this.boulderMat, rockMatrices.length)
      for (let i = 0; i < rockMatrices.length; i++) {
        boulders.setMatrixAt(i, rockMatrices[i])
      }
      boulders.instanceMatrix.needsUpdate = true
      boulders.castShadow = false
      boulders.receiveShadow = true
    }

    return { conifers, boulders }
  }

  public dispose(): void {
    for (const chunk of this.chunks.values()) {
      this.disposeChunkUniqueGeometry(chunk.group)
    }
    this.chunks.clear()
    this.sleeperGeom.dispose()
    this.mastPoleGeom.dispose()
    this.mastArmGeom.dispose()
    this.coniferGeom.dispose()
    this.boulderGeom.dispose()
    disposeObject3D(this.group)
  }
}
