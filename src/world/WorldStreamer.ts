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
  texture,
  uniform,
  vec2,
  vec3
} from 'three/tsl'
import { tslFbm3, tslRidgedFbm2, tslTriplanarFbm } from '../core/tslNoise'
import { getProceduralTextureLibrary } from '../core/proceduralPbr'
import { disposeObject3D } from '../core/disposeUtils'
import {
  WorldSpline,
  getSegmentLevelCrossingS,
  sampleCorridorTerrainHeight,
  type SplineSample
} from './WorldSpline'
import {
  STATION_SPACING_M,
  sampleBiomeAt
} from './BiomeRegistry'
import { FoliageLibrary, type TreeSpeciesId } from './FoliageLibrary'
import {
  buildBiomeLandmark,
  buildLevelCrossing,
  buildMountainTunnelSegment,
  buildSnowShedSegment,
  buildSteelTrussBridge,
  createStructureMaterials,
  type AnimatedBeacon,
  type AnimatedCrossing,
  type StructureSharedMaterials
} from './WorldStructures'

export const CHUNK_LENGTH_M = 60
export const CHUNK_BACK_COUNT = 7
export const CHUNK_AHEAD_COUNT = 16
export const RAIL_GAUGE_M = 1.435
export const HALF_GAUGE_M = RAIL_GAUGE_M * 0.5

const LATERAL_OFFSETS: readonly number[] = [
  -280, -225, -175, -130, -92, -62, -40, -24, -14, -8.5, -4.5, 0,
  4.5, 8.5, 14, 24, 40, 62, 92, 130, 175, 225, 280
]

interface StreamedChunk {
  index: number
  sStart: number
  sEnd: number
  group: THREE.Group
  crossings: AnimatedCrossing[]
  beacons: AnimatedBeacon[]
  masts: THREE.Group[]
}

function hash2D(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123
  return n - Math.floor(n)
}

function buildBoulderGeometry(): THREE.BufferGeometry {
  const geom = new THREE.DodecahedronGeometry(1.0, 1)
  const pos = geom.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const warp = 0.80 + 0.30 * Math.sin(x * 3.1 + y * 2.7) * Math.cos(z * 2.9)
    pos.setXYZ(i, x * warp * 1.18, y * warp * 0.72, z * warp * 1.05)
  }
  geom.computeVertexNormals()
  return geom
}

export class WorldStreamer {
  public readonly group = new THREE.Group()
  private readonly chunksGroup = new THREE.Group()
  private readonly spline: WorldSpline
  private readonly chunks = new Map<number, StreamedChunk>()
  public readonly foliage: FoliageLibrary

  // Shared PBR + TSL materials
  private readonly terrainMat: THREE.MeshStandardNodeMaterial
  private readonly ballastMat: THREE.MeshStandardNodeMaterial
  private readonly railMat: THREE.MeshStandardNodeMaterial
  private readonly sleeperMat: THREE.MeshStandardNodeMaterial
  private readonly viaductStoneMat: THREE.MeshStandardNodeMaterial
  private readonly catenarySteelMat: THREE.MeshStandardNodeMaterial
  private readonly wireMat: THREE.MeshBasicNodeMaterial
  private readonly boulderMat: THREE.MeshStandardNodeMaterial
  private readonly fenceWoodMat: THREE.MeshStandardNodeMaterial
  private readonly warmLampMat: THREE.MeshStandardNodeMaterial
  private readonly structureMats: StructureSharedMaterials

  private readonly sleeperGeom: THREE.BoxGeometry
  private readonly mastPoleGeom: THREE.BoxGeometry
  private readonly mastArmGeom: THREE.BoxGeometry
  private readonly boulderGeom: THREE.BufferGeometry

  // Beer-Lambert Fjord, River & Frozen Mirror Lake Water
  private readonly waterMesh: THREE.Mesh
  private readonly uWaterTime = uniform(0.0)
  private readonly uSunDir = uniform(new THREE.Vector3(0.5, 0.4, 0.6))
  private readonly uSkyHorizon = uniform(new THREE.Color('#c2dcf0'))
  private readonly uSkyZenith = uniform(new THREE.Color('#1f59a4'))
  private readonly uSunColor = uniform(new THREE.Color('#fff2cf'))
  private readonly uDaylight = uniform(0.85)
  private readonly uGlobalSnowBoost = uniform(0.85)
  private readonly uFrozenLake = uniform(0.0)

  private lastCenterChunk = Number.NaN

  constructor(spline: WorldSpline) {
    this.spline = spline
    this.group.name = 'WorldStreamer'
    this.chunksGroup.name = 'StreamedChunks'
    this.group.add(this.chunksGroup)

    const pbr = getProceduralTextureLibrary()
    this.foliage = new FoliageLibrary()

    // 1. Upgraded PBR + TSL Multi-Biome Terrain Material
    this.terrainMat = this.createTerrainMaterial(pbr)

    // 2. Crushed Granite Ballast, Brushed Steel Rails & Timber Sleepers
    this.ballastMat = new THREE.MeshStandardNodeMaterial({
      color: '#5a5f66',
      roughness: 0.94,
      metalness: 0.04
    })
    const ballastNoise = tslFbm3(positionWorld.xz.mul(0.95))
    this.ballastMat.colorNode = mix(color('#444a52'), color('#727982'), ballastNoise)

    this.railMat = new THREE.MeshStandardNodeMaterial({
      color: '#b4bec9',
      roughness: 0.22,
      metalness: 0.90
    })

    this.sleeperMat = new THREE.MeshStandardNodeMaterial({
      color: '#3f3025',
      roughness: 0.88,
      metalness: 0.05
    })

    // 3. Weathered Ashlar Stone Masonry Viaduct PBR + TSL Snow Coping
    this.viaductStoneMat = new THREE.MeshStandardNodeMaterial({
      color: '#889099',
      normalMap: pbr?.ashlarStone.normal ?? null,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: pbr?.ashlarStone.roughness ?? null,
      roughness: 0.86,
      metalness: 0.05
    })
    const stoneUv = vec2(positionWorld.x.add(positionWorld.z).mul(0.14), positionWorld.y.mul(0.16))
    const stoneGrain = tslTriplanarFbm(positionWorld, normalWorld, 0.22)
    const stoneBase = pbr
      ? texture(pbr.ashlarStone.albedo, stoneUv).rgb.mul(mix(float(0.84), float(1.12), stoneGrain))
      : mix(color('#5e646d'), color('#939aa3'), stoneGrain)
    const stoneSnowTop = smoothstep(float(0.68), float(0.92), normalWorld.y)
      .mul(this.uGlobalSnowBoost)
      .mul(0.82)
    this.viaductStoneMat.colorNode = mix(stoneBase, color('#e6eef6'), stoneSnowTop)

    this.catenarySteelMat = new THREE.MeshStandardNodeMaterial({
      color: '#434d58',
      roughness: 0.45,
      metalness: 0.72
    })
    this.wireMat = new THREE.MeshBasicNodeMaterial({ color: '#252c34' })
    this.fenceWoodMat = new THREE.MeshStandardNodeMaterial({
      color: '#6b5340',
      roughness: 0.88,
      metalness: 0.04
    })
    this.warmLampMat = new THREE.MeshStandardNodeMaterial({
      color: '#fff1d0',
      emissive: '#ffc464',
      emissiveIntensity: 3.2,
      roughness: 0.2
    })

    // 4. Stratified Granite Boulder Material
    this.boulderMat = new THREE.MeshStandardNodeMaterial({
      color: '#67717c',
      normalMap: pbr?.ashlarStone.normal ?? null,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.86,
      metalness: 0.06
    })
    const rockPattern = tslTriplanarFbm(positionWorld, normalWorld, 0.38)
    const rockSnow = smoothstep(float(0.54), float(0.84), normalWorld.y)
      .mul(this.uGlobalSnowBoost)
      .mul(0.84)
    this.boulderMat.colorNode = mix(
      mix(color('#46505b'), color('#848f9c'), rockPattern),
      color('#e6eff7'),
      rockSnow
    )

    this.structureMats = createStructureMaterials(pbr, this.viaductStoneMat, this.warmLampMat)

    this.sleeperGeom = new THREE.BoxGeometry(2.45, 0.14, 0.24)
    this.mastPoleGeom = new THREE.BoxGeometry(0.18, 7.2, 0.18)
    this.mastArmGeom = new THREE.BoxGeometry(3.6, 0.11, 0.11)
    this.boulderGeom = buildBoulderGeometry()

    // 5. Beer-Lambert Fjord / River / Frozen Mirror Lake Surface
    this.waterMesh = this.createWaterMesh()
    this.group.add(this.waterMesh)
  }

  private createTerrainMaterial(
    pbr: ReturnType<typeof getProceduralTextureLibrary>
  ): THREE.MeshStandardNodeMaterial {
    const mat = new THREE.MeshStandardNodeMaterial({
      roughness: 0.86,
      metalness: 0.03
    })

    if (pbr) {
      mat.normalMap = pbr.snowMicro.normal
      mat.normalScale = new THREE.Vector2(0.36, 0.36)
    }

    // aBiomeData: x=snowCover, y=fjordWeight, z=autumnWeight
    const biomeAttr = attribute('aBiomeData', 'vec3')
    const snowCover = biomeAttr.x
    const fjordWeight = biomeAttr.y
    const autumnWeight = biomeAttr.z

    const worldY = positionWorld.y
    const slope = float(1.0).sub(normalWorld.y.clamp(0.0, 1.0))

    // Domain-warped multi-octave fBM & ridged granite strata — eliminates flat matte clay & straight snow stripes!
    const warpOffset = vec2(
      tslFbm3(positionWorld.xz.mul(0.011)).mul(22.0),
      tslFbm3(positionWorld.xz.mul(0.011).add(vec2(13.7, 7.2))).mul(22.0)
    )
    const warpedXZ = positionWorld.xz.add(warpOffset)
    const macroNoise = tslFbm3(warpedXZ.mul(0.018))
    const detailNoise = tslFbm3(positionWorld.xz.mul(0.11))
    const rockRidges = tslRidgedFbm2(warpedXZ.mul(0.042))
    const triRock = tslTriplanarFbm(positionWorld, normalWorld, 0.075)

    // Steep craggy stratified granite cliff faces (organic horizontal strata + dark crevices)
    const strataBand = sin(worldY.mul(0.65).add(macroNoise.mul(5.5))).mul(0.5).add(0.5)
    const graniteCliff = mix(
      mix(color('#3d4652'), color('#7b8594'), triRock.mul(0.62).add(rockRidges.mul(0.38))),
      color('#5e646e'),
      strataBand.mul(0.32)
    )
    const cliffMask = smoothstep(
      float(0.18),
      float(0.48),
      slope.add(rockRidges.mul(0.14).sub(0.06))
    )

    // Wind-rippled snowfield with subtle blue-shadow troughs & micro-sparkle roughness
    const snowSample = pbr ? texture(pbr.snowMicro.albedo, positionWorld.xz.mul(0.09)).rgb : color('#edf3f9')
    const snowField = mix(color('#d4e0ec'), color('#f5f9fc'), macroNoise.mul(0.55).add(detailNoise.mul(0.45)))
      .mul(mix(vec3(0.92, 0.94, 0.98), snowSample, float(0.45)))

    // Coastal moss & pine needles meadow
    const coastalMeadow = mix(
      color('#274133'),
      color('#52684c'),
      macroNoise.mul(0.58).add(detailNoise.mul(0.42))
    )

    // Autumn golden-russet fern & fallen leaf carpet for Karelia Valley
    const autumnFloor = mix(
      mix(color('#5e4326'), color('#9a5d29'), macroNoise),
      color('#3d4e34'),
      smoothstep(float(0.52), float(0.84), detailNoise)
    )

    const groundVegetated = mix(coastalMeadow, autumnFloor, autumnWeight)

    // Organic noise-warped snow line (NO straight horizontal stripe!)
    const organicSnowLine = smoothstep(
      float(16.0),
      float(58.0),
      worldY.add(macroNoise.mul(26.0).sub(13.0)).add(rockRidges.mul(10.0))
    ).mul(0.75)

    const effectiveSnow = snowCover
      .add(organicSnowLine.mul(float(1.0).sub(autumnWeight.mul(0.85))))
      .sub(slope.mul(1.05))
      .add(macroNoise.mul(0.28).sub(0.14))
      .clamp(0.0, 1.0)
    const snowMask = smoothstep(float(0.32), float(0.66), effectiveSnow)

    // Wet darkened tidal / river shoreline band (y <= 3.2m in fjord/river biomes)
    const wetShoreMask = float(1.0)
      .sub(smoothstep(float(0.2), float(3.4), worldY.add(detailNoise.mul(1.2))))
      .mul(fjordWeight)
    const wetShoreRock = mix(color('#232d35'), color('#45515c'), triRock)

    let col = mix(groundVegetated, snowField, snowMask)
    col = mix(col, graniteCliff, cliffMask.mul(0.92))
    col = mix(col, wetShoreRock, wetShoreMask.mul(0.88))

    mat.colorNode = col

    // Snow sparkle micro-roughness vs wet glistening shoreline vs dry mossy terrain
    const snowSparkleRough = pbr
      ? texture(pbr.snowMicro.roughness, positionWorld.xz.mul(0.16)).r
      : float(0.74)
    const baseRough = mix(float(0.88), snowSparkleRough, snowMask)
    const rockRough = mix(baseRough, float(0.84), cliffMask)
    mat.roughnessNode = mix(rockRough, float(0.24), wetShoreMask.mul(0.90))

    return mat
  }

  private createWaterMesh(): THREE.Mesh {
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
    const uv2 = wPos.xz.mul(0.115).add(vec2(t.mul(-0.06), t.mul(0.095)))
    const w1 = tslFbm3(uv1)
    const w2 = tslFbm3(uv2)
    const waveMix = w1.mul(0.58).add(w2.mul(0.42))

    // Calm glassy normal on Frozen Mirror Lake vs dual-wave ripples on Fjord & River!
    const rippleAmp = mix(float(0.19), float(0.03), this.uFrozenLake)
    const nx = w1.sub(0.5).mul(rippleAmp).add(sin(wPos.x.mul(0.24).add(t.mul(1.8))).mul(0.022).mul(float(1.0).sub(this.uFrozenLake)))
    const nz = w2.sub(0.5).mul(rippleAmp).add(sin(wPos.z.mul(0.21).sub(t.mul(1.5))).mul(0.022).mul(float(1.0).sub(this.uFrozenLake)))
    const waterNormal = vec3(nx, float(1.0), nz).normalize()

    const viewDir = cameraPosition.sub(wPos).normalize()
    const ndotv = waterNormal.dot(viewDir).clamp(0.0, 1.0)
    const fresnel = pow(float(1.0).sub(ndotv), float(4.2)).mul(0.86).add(0.08)

    // Spectral Beer-Lambert coastal absorption exp(-sigma * depth)
    const estDepth = float(1.4).add(waveMix.mul(4.5))
    const transR = exp(estDepth.mul(-0.62))
    const transG = exp(estDepth.mul(-0.24))
    const transB = exp(estDepth.mul(-0.15))
    const shallowBed = color('#586b66')
    const deepVol = color('#0c283b')
    const fjordWater = vec3(
      mix(deepVol.r, shallowBed.r, transR),
      mix(deepVol.g, shallowBed.g, transG),
      mix(deepVol.b, shallowBed.b, transB)
    ).mul(mix(float(0.22), float(1.08), this.uDaylight))

    // Frozen Arctic Mirror Lake ice sheet with subtle crystalline fracture noise
    const iceCrack = tslRidgedFbm2(wPos.xz.mul(0.055))
    const frozenIce = mix(color('#6b88a4'), color('#cfe2f2'), smoothstep(float(0.52), float(0.86), iceCrack))
      .mul(mix(float(0.32), float(1.0), this.uDaylight))

    const waterBody = mix(fjordWater, frozenIce, this.uFrozenLake)
    const skyReflect = mix(this.uSkyHorizon, this.uSkyZenith, ndotv.mul(0.52))

    const halfVec = this.uSunDir.add(viewDir).normalize()
    const specAngle = waterNormal.dot(halfVec).clamp(0.0, 1.0)
    const sunSpec = pow(specAngle, float(160.0)).mul(1.9).add(pow(specAngle, float(26.0)).mul(0.22))
    const specCol = this.uSunColor.mul(sunSpec).mul(mix(float(0.16), float(1.0), this.uDaylight))

    const reflWeight = mix(fresnel, fresnel.mul(0.75).add(0.22), this.uFrozenLake)
    mat.colorNode = mix(waterBody, skyReflect, reflWeight).add(specCol)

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
      cameraMode?: string
      cameraPos?: THREE.Vector3
      carriagePos?: THREE.Vector3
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
    this.uFrozenLake.value = biomeNow.frozenLake
    this.foliage.update(elapsed, biomeNow.snowCover)

    this.waterMesh.position.set(atmosphereInfo.focusPos.x, 0.0, atmosphereInfo.focusPos.z)
    const sampleAhead = sampleBiomeAt(trainS + 340)
    const sampleBehind = sampleBiomeAt(Math.max(0, trainS - 220))
    const maxWater = Math.max(biomeNow.fjordWeight, sampleAhead.fjordWeight, sampleBehind.fjordWeight)
    this.waterMesh.visible = maxWater > 0.01

    // Animate railway level crossing barriers & flashing twin red lights + lighthouse beams + cabin cutaway pole anti-occlusion!
    const flashA = Math.sin(elapsed * 7.5) > 0
    const hideOccludingMasts =
      atmosphereInfo.cameraMode === 'cabin' &&
      Boolean(atmosphereInfo.cameraPos) &&
      Boolean(atmosphereInfo.carriagePos)
    const camP = atmosphereInfo.cameraPos
    const carP = atmosphereInfo.carriagePos
    const mastWorld = new THREE.Vector3()

    for (const chunk of this.chunks.values()) {
      for (const cr of chunk.crossings) {
        const dist = Math.abs(trainS - cr.s)
        const active = dist < 175
        const targetAngle = active ? 0 : Math.PI * 0.44
        cr.gateL.rotation.x = THREE.MathUtils.lerp(cr.gateL.rotation.x, -targetAngle, 0.08)
        cr.gateR.rotation.x = THREE.MathUtils.lerp(cr.gateR.rotation.x, targetAngle, 0.08)
        cr.lampA.emissiveIntensity = active && flashA ? 4.2 : 0.08
        cr.lampB.emissiveIntensity = active && !flashA ? 4.2 : 0.08
      }
      for (const b of chunk.beacons) {
        b.rotor.rotation.y = elapsed * 0.42
      }
      for (const mast of chunk.masts) {
        if (!hideOccludingMasts || !camP || !carP) {
          mast.visible = true
          continue
        }
        // Hide any catenary pole sweeping through the narrow camera-to-carriage cutaway occlusion corridor!
        mastWorld.copy(mast.position).add(chunk.group.position)
        const segX = carP.x - camP.x
        const segZ = carP.z - camP.z
        const segLenSq = Math.max(1e-4, segX * segX + segZ * segZ)
        const t = ((mastWorld.x - camP.x) * segX + (mastWorld.z - camP.z) * segZ) / segLenSq
        const closestX = camP.x + segX * Math.max(0, Math.min(1, t))
        const closestZ = camP.z + segZ * Math.max(0, Math.min(1, t))
        const perpDist = Math.hypot(mastWorld.x - closestX, mastWorld.z - closestZ)
        mast.visible = !(t > -0.15 && t < 1.15 && perpDist < 6.5)
      }
    }

    const centerChunk = Math.floor(trainS / CHUNK_LENGTH_M)
    if (centerChunk === this.lastCenterChunk) return
    this.lastCenterChunk = centerChunk

    const minChunk = centerChunk - CHUNK_BACK_COUNT
    const maxChunk = centerChunk + CHUNK_AHEAD_COUNT

    for (const [idx, chunk] of this.chunks.entries()) {
      if (idx < minChunk || idx > maxChunk) {
        this.chunksGroup.remove(chunk.group)
        this.disposeChunkUniqueGeometry(chunk.group)
        this.chunks.delete(idx)
      }
    }

    for (let idx = minChunk; idx <= maxChunk; idx++) {
      if (!this.chunks.has(idx)) {
        const chunk = this.buildChunk(idx)
        this.chunks.set(idx, chunk)
        this.chunksGroup.add(chunk.group)
      }
    }
  }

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
      this.boulderGeom
    ])
    for (const arch of Object.values(this.foliage.archetypes)) {
      sharedGeoms.add(arch.trunkGeom)
      sharedGeoms.add(arch.canopyGeom)
    }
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
    const crossings: AnimatedCrossing[] = []
    const beacons: AnimatedBeacon[] = []
    const masts: THREE.Group[] = []

    const longSteps = 12
    const samples: SplineSample[] = []
    for (let i = 0; i <= longSteps; i++) {
      const s = sStart + (i / longSteps) * CHUNK_LENGTH_M
      samples.push(this.spline.sampleLocal(s))
    }

    const midSample = samples[Math.floor(longSteps / 2)]

    // 1. Symmetric 360° PBR+TSL Terrain Mesh (±280m lateral)
    group.add(this.buildTerrainMesh(samples))

    // 2. Trackbed (Masonry Stone-Arch Viaduct, Steel Warren Truss Bridge, OR Crushed Ballast)
    const isBridge = midSample.viaductFactor > 0.35
    if (isBridge) {
      if (midSample.bridgeVariant === 'steel-truss') {
        group.add(buildSteelTrussBridge(samples, this.structureMats))
      } else {
        group.add(this.buildViaductAssembly(samples))
      }
    } else {
      group.add(this.buildBallastMesh(samples))
    }

    // 3. Carved Granite Mountain Tunnels & Timber Snow-Sheds!
    const hasTunnel = samples.some((sp) => sp.tunnelFactor > 0.32)
    if (hasTunnel) {
      group.add(buildMountainTunnelSegment(samples, this.structureMats))
    }
    const hasSnowShed = samples.some((sp) => sp.snowShedFactor > 0.35)
    if (hasSnowShed) {
      group.add(buildSnowShedSegment(samples, this.structureMats))
    }

    // 4. Twin Continuous Steel Rails & Sleepers
    group.add(this.buildTwinRailsMesh(samples))
    group.add(this.buildSleepersInstanced(sStart, sEnd))

    // 5. Overhead Catenary (omitted cleanly inside tunnels & steel truss bridges)
    if (!hasTunnel && !(isBridge && midSample.bridgeVariant === 'steel-truss')) {
      group.add(this.buildCatenaryAssembly(sStart, sEnd, samples, masts))
    }

    // 6. Animated Railway Level Crossing if this chunk contains one!
    const segIdx = Math.floor(Math.max(0, midSample.s) / STATION_SPACING_M)
    const crossingS = getSegmentLevelCrossingS(segIdx)
    if (crossingS !== null && crossingS >= sStart && crossingS < sEnd) {
      const crSmp = this.spline.sampleLocal(crossingS)
      const built = buildLevelCrossing(crSmp, this.structureMats)
      group.add(built.group)
      crossings.push(built.animated)
    }

    // 7. Iconic Regional Biome Landmarks (Lighthouse, Boathouses, Farmhouses, Observatory)
    const localS = ((midSample.s % STATION_SPACING_M) + STATION_SPACING_M) % STATION_SPACING_M
    if (midSample.biomeId === 'fjord-coast') {
      // Iconic Red-and-White Headland Lighthouse on rocky headland right behind the Fjord viaduct!
      if (localS >= 900 && localS < 960) {
        const lm = buildBiomeLandmark('lighthouse', midSample, 52, this.structureMats)
        group.add(lm.group)
        if (lm.beacon) beacons.push(lm.beacon)
      }
      if (localS >= 600 && localS < 660) {
        const bh = buildBiomeLandmark('boathouse', midSample, -42, this.structureMats)
        group.add(bh.group)
      }
    } else if (midSample.biomeId === 'autumn-valley') {
      if (localS >= 1020 && localS < 1080) {
        const fh = buildBiomeLandmark('farmhouse', midSample, 44, this.structureMats)
        group.add(fh.group)
      }
    } else if (midSample.biomeId === 'lantern-towns') {
      // Glowing terraced hillside mountain village beside the snow-shed and flashing level crossing
      if (localS >= 1860 && localS < 1920) {
        const hamlet = buildBiomeLandmark('lantern-hamlet', midSample, 28, this.structureMats)
        group.add(hamlet.group)
      }
      if (localS >= 1080 && localS < 1140) {
        const hamlet = buildBiomeLandmark('lantern-hamlet', midSample, -34, this.structureMats)
        group.add(hamlet.group)
      }
    } else if (midSample.biomeId === 'aurora-tundra') {
      if (localS >= 940 && localS < 1000) {
        const obs = buildBiomeLandmark('observatory', midSample, 56, this.structureMats)
        group.add(obs.group)
      }
    }

    // 8. Organic Multi-Species Instanced Forests & Granite Boulders
    const floraObjs = this.buildChunkFloraAndRocks(chunkIndex, sStart, sEnd)
    for (const obj of floraObjs) group.add(obj)

    // 9. Alpine timber snow fences on open snowy embankments
    if (!isBridge && !hasTunnel && midSample.stationFactor < 0.2 && midSample.snowCover > 0.55) {
      const fence = this.buildSnowFence(samples)
      if (fence) group.add(fence)
    }

    return { index: chunkIndex, sStart, sEnd, group, crossings, beacons, masts }
  }

  private buildTerrainMesh(samples: SplineSample[]): THREE.Mesh {
    const rows = samples.length
    const cols = LATERAL_OFFSETS.length
    const vertCount = rows * cols
    const positions = new Float32Array(vertCount * 3)
    const uvs = new Float32Array(vertCount * 2)
    const biomeData = new Float32Array(vertCount * 3)
    const indices: number[] = []

    let pIdx = 0
    let uvIdx = 0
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
          smp.fjordWeight,
          smp.tunnelFactor,
          smp.frozenLake
        )
        positions[pIdx++] = px
        positions[pIdx++] = py
        positions[pIdx++] = pz

        uvs[uvIdx++] = lat * 0.24
        uvs[uvIdx++] = smp.s * 0.24

        biomeData[bIdx++] = smp.snowCover
        biomeData[bIdx++] = smp.fjordWeight
        biomeData[bIdx++] = smp.autumnWeight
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
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geom.setAttribute('aBiomeData', new THREE.BufferAttribute(biomeData, 3))
    geom.setIndex(indices)
    geom.computeVertexNormals()

    const mesh = new THREE.Mesh(geom, this.terrainMat)
    mesh.receiveShadow = true
    mesh.castShadow = false
    return mesh
  }

  private buildBallastMesh(samples: SplineSample[]): THREE.Mesh {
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

    // 1. Stone bridge deck + parapet walls + overhanging stone coping stones
    const deckProfile: [number, number][] = [
      [-2.85, -1.65],
      [-2.85, 0.68],
      [-2.98, 0.78],
      [-2.35, 0.78],
      [-2.42, 0.68],
      [-2.42, -0.16],
      [2.42, -0.16],
      [2.42, 0.68],
      [2.35, 0.78],
      [2.98, 0.78],
      [2.85, 0.68],
      [2.85, -1.65]
    ]
    const rows = samples.length
    const cols = deckProfile.length
    const positions = new Float32Array(rows * cols * 3)
    const uvs = new Float32Array(rows * cols * 2)
    const indices: number[] = []
    let pIdx = 0
    let uvIdx = 0
    for (let r = 0; r < rows; r++) {
      const smp = samples[r]
      for (let c = 0; c < cols; c++) {
        const [lat, dy] = deckProfile[c]
        positions[pIdx++] = smp.pos.x + smp.flatRight.x * lat
        positions[pIdx++] = smp.pos.y + dy
        positions[pIdx++] = smp.pos.z + smp.flatRight.z * lat
        uvs[uvIdx++] = smp.s * 0.16
        uvs[uvIdx++] = (lat + dy) * 0.18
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
    deckGeom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    deckGeom.setIndex(indices)
    deckGeom.computeVertexNormals()
    const deckMesh = new THREE.Mesh(deckGeom, this.viaductStoneMat)
    deckMesh.castShadow = true
    deckMesh.receiveShadow = true
    g.add(deckMesh)

    // 2. Massive battered stone piers with projecting footings + true semicircular masonry arches every 15m
    const spanCount = 4
    const stepIdx = Math.floor((rows - 1) / spanCount)
    const pierGeom = new THREE.BoxGeometry(5.6, 28, 2.7)
    const pierCapGeom = new THREE.BoxGeometry(6.1, 0.72, 3.2)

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
    const tmpLeft = new THREE.Vector3()

    for (let i = 0; i < spanCount; i++) {
      const smp = samples[i * stepIdx]
      const smpMid = samples[Math.min(rows - 1, i * stepIdx + Math.floor(stepIdx / 2))]

      const pier = new THREE.Mesh(pierGeom, this.viaductStoneMat)
      tmpFwd.set(smp.tangent.x, 0, smp.tangent.z).normalize()
      tmpLeft.crossVectors(up, tmpFwd).normalize()
      mat4.makeBasis(tmpLeft, up, tmpFwd)
      pier.quaternion.setFromRotationMatrix(mat4)
      pier.position.set(smp.pos.x, smp.pos.y - 15.2, smp.pos.z)
      pier.castShadow = true
      pier.receiveShadow = true
      g.add(pier)

      const pierCap = new THREE.Mesh(pierCapGeom, this.viaductStoneMat)
      pierCap.quaternion.copy(pier.quaternion)
      pierCap.position.set(smp.pos.x, smp.pos.y - 8.4, smp.pos.z)
      g.add(pierCap)

      const spandrel = new THREE.Mesh(archWallGeom, this.viaductStoneMat)
      tmpFwd.set(smpMid.tangent.x, 0, smpMid.tangent.z).normalize()
      tmpLeft.crossVectors(up, tmpFwd).normalize()
      mat4.makeBasis(tmpLeft, up, tmpFwd)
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
    samples: SplineSample[],
    mastsOut: THREE.Group[]
  ): THREE.Group {
    const g = new THREE.Group()
    g.name = 'Catenary'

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

      const arm = new THREE.Mesh(this.mastArmGeom, this.catenarySteelMat)
      arm.position.set(-1.85, 5.75, 0)
      mastGroup.add(arm)

      const brace = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.07, 0.07), this.catenarySteelMat)
      brace.position.set(-1.05, 6.28, 0)
      brace.rotation.z = 0.36
      mastGroup.add(brace)

      mastsOut.push(mastGroup)
      g.add(mastGroup)
    }

    const wirePts: number[] = []
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i]
      const b = samples[i + 1]
      wirePts.push(a.pos.x, a.pos.y + 5.65, a.pos.z, b.pos.x, b.pos.y + 5.65, b.pos.z)
    }
    const wireGeom = new THREE.BufferGeometry()
    wireGeom.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3))
    g.add(new THREE.LineSegments(wireGeom, this.wireMat))
    return g
  }

  private buildSnowFence(samples: SplineSample[]): THREE.Group | null {
    const g = new THREE.Group()
    const postGeom = new THREE.BoxGeometry(0.12, 1.35, 0.12)
    const railGeom = new THREE.BoxGeometry(0.06, 0.14, 5.1)
    const up = new THREE.Vector3(0, 1, 0)
    const basis = new THREE.Matrix4()

    for (let i = 1; i < samples.length - 1; i += 2) {
      const smp = samples[i]
      const lat = -8.4
      const py = sampleCorridorTerrainHeight(
        smp.s,
        lat,
        smp.elevation,
        smp.viaductFactor,
        smp.stationFactor,
        smp.fjordWeight,
        smp.tunnelFactor,
        smp.frozenLake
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
  ): THREE.Object3D[] {
    const out: THREE.Object3D[] = []
    const speciesBuckets = new Map<TreeSpeciesId, THREE.Matrix4[]>()
    const rockMatrices: THREE.Matrix4[] = []

    const dummyPos = new THREE.Vector3()
    const dummyQuat = new THREE.Quaternion()
    const dummyScale = new THREE.Vector3()
    const yAxis = new THREE.Vector3(0, 1, 0)

    const biomeMid = sampleBiomeAt((sStart + sEnd) * 0.5)
    const candidateTrees = Math.round(52 * biomeMid.primary.treeDensity)

    for (let i = 0; i < candidateTrees; i++) {
      const r1 = hash2D(chunkIndex * 3.1 + i * 0.73, 1.9)
      const r2 = hash2D(chunkIndex * 5.7 + i * 1.13, 4.3)
      const r3 = hash2D(chunkIndex * 2.3 + i * 1.91, 8.7)
      const r4 = hash2D(chunkIndex * 7.1 + i * 0.41, 13.1)
      const rSpecies = hash2D(chunkIndex * 11.3 + i * 2.17, 5.1)

      const s = sStart + r1 * (sEnd - sStart)
      const side = r2 < 0.5 ? -1 : 1
      const distNorm = Math.pow(r3, 1.32)
      const lateral = side * (11.5 + distNorm * 192)

      const smp = this.spline.sampleLocal(s)
      if (smp.viaductFactor > 0.2 && Math.abs(lateral) < 42) continue
      if (smp.tunnelFactor > 0.15 && Math.abs(lateral) < 18) continue
      if (smp.snowShedFactor > 0.15 && Math.abs(lateral) < 16) continue
      if (smp.stationFactor > 0.15 && lateral > -16 && lateral < 76) continue
      // Keep railway level crossings, approach roads & lantern hamlet sightlines clear of foreground trees
      const segIdxTree = Math.floor(Math.max(0, s) / STATION_SPACING_M)
      const crS = getSegmentLevelCrossingS(segIdxTree)
      if (crS !== null && Math.abs(s - crS) < 48 && Math.abs(lateral) < 48) continue

      const y = sampleCorridorTerrainHeight(
        s,
        lateral,
        smp.elevation,
        smp.viaductFactor,
        smp.stationFactor,
        smp.fjordWeight,
        smp.tunnelFactor,
        smp.frozenLake
      )
      if (smp.fjordWeight > 0.25 && y < 1.8) continue
      if (y - smp.elevation > 52) continue

      // Pick biome-appropriate organic tree species
      const biome = sampleBiomeAt(s).primary
      let chosen: TreeSpeciesId = biome.treeSpecies[0][0]
      let acc = 0
      for (const [sp, weight] of biome.treeSpecies) {
        acc += weight
        if (rSpecies <= acc) {
          chosen = sp
          break
        }
      }

      dummyPos.set(
        smp.pos.x + smp.flatRight.x * lateral,
        y - 0.12,
        smp.pos.z + smp.flatRight.z * lateral
      )
      const scale = 0.76 + r4 * 0.72
      dummyQuat.setFromAxisAngle(yAxis, r2 * Math.PI * 2)
      dummyScale.set(scale * (0.92 + r1 * 0.18), scale * (0.90 + r3 * 0.24), scale * (0.92 + r1 * 0.18))
      const m = new THREE.Matrix4().compose(dummyPos, dummyQuat, dummyScale)

      let list = speciesBuckets.get(chosen)
      if (!list) {
        list = []
        speciesBuckets.set(chosen, list)
      }
      list.push(m)
    }

    // Emit crisp instanced trunks + organic cupped-frond canopies per species present in this chunk
    for (const [species, matrices] of speciesBuckets.entries()) {
      if (matrices.length === 0) continue
      const arch = this.foliage.archetypes[species]
      const trunkInst = new THREE.InstancedMesh(arch.trunkGeom, arch.trunkMat, matrices.length)
      const canopyInst = new THREE.InstancedMesh(arch.canopyGeom, arch.canopyMat, matrices.length)
      for (let i = 0; i < matrices.length; i++) {
        trunkInst.setMatrixAt(i, matrices[i])
        canopyInst.setMatrixAt(i, matrices[i])
      }
      trunkInst.instanceMatrix.needsUpdate = true
      canopyInst.instanceMatrix.needsUpdate = true
      trunkInst.castShadow = true
      trunkInst.receiveShadow = true
      canopyInst.castShadow = true
      canopyInst.receiveShadow = true
      out.push(trunkInst, canopyInst)
    }

    // Grounded alpine granite boulders
    const candidateRocks = 14
    for (let i = 0; i < candidateRocks; i++) {
      const r1 = hash2D(chunkIndex * 9.3 + i * 1.37, 21.1)
      const r2 = hash2D(chunkIndex * 4.1 + i * 2.29, 33.7)
      const r3 = hash2D(chunkIndex * 6.9 + i * 0.87, 47.3)

      const s = sStart + r1 * (sEnd - sStart)
      const side = r2 < 0.5 ? -1 : 1
      const lateral = side * (9.5 + Math.pow(r3, 1.5) * 95)

      const smp = this.spline.sampleLocal(s)
      if (smp.stationFactor > 0.15 && lateral > -14 && lateral < 72) continue
      const y = sampleCorridorTerrainHeight(
        s,
        lateral,
        smp.elevation,
        smp.viaductFactor,
        smp.stationFactor,
        smp.fjordWeight,
        smp.tunnelFactor,
        smp.frozenLake
      )
      if (smp.fjordWeight > 0.25 && y < -0.4) continue

      dummyPos.set(
        smp.pos.x + smp.flatRight.x * lateral,
        y - 0.25,
        smp.pos.z + smp.flatRight.z * lateral
      )
      const sc = 0.78 + r3 * 2.1
      dummyQuat.setFromAxisAngle(yAxis, r2 * Math.PI * 2)
      dummyScale.set(sc * 1.15, sc * 0.78, sc)
      rockMatrices.push(new THREE.Matrix4().compose(dummyPos, dummyQuat, dummyScale))
    }

    if (rockMatrices.length > 0) {
      const boulders = new THREE.InstancedMesh(this.boulderGeom, this.boulderMat, rockMatrices.length)
      for (let i = 0; i < rockMatrices.length; i++) boulders.setMatrixAt(i, rockMatrices[i])
      boulders.instanceMatrix.needsUpdate = true
      boulders.castShadow = false
      boulders.receiveShadow = true
      out.push(boulders)
    }

    return out
  }

  public dispose(): void {
    for (const chunk of this.chunks.values()) {
      this.disposeChunkUniqueGeometry(chunk.group)
    }
    this.chunks.clear()
    this.foliage.dispose()
    this.sleeperGeom.dispose()
    this.mastPoleGeom.dispose()
    this.mastArmGeom.dispose()
    this.boulderGeom.dispose()
    disposeObject3D(this.group)
  }
}
