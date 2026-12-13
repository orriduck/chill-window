import * as THREE from 'three/webgpu'
import {
  attribute,
  cameraPosition,
  cameraViewMatrix,
  color,
  cos,
  float,
  mix,
  normalViewGeometry,
  positionGeometry,
  positionLocal,
  positionWorld,
  pow,
  sin,
  smoothstep,
  transformNormalByViewMatrix,
  uniform,
  vec3
} from 'three/tsl'
import { tslNoise2D } from '../core/tslNoise'
import { consolidateUntexturedStaticMeshes, mergeStaticMeshesByMaterial, type AssetRegistry } from '../core/Assets'
import { disposeObject3D } from '../core/disposeUtils'
import { STATION_SPACING_M } from './BiomeRegistry'
import { sampleLandformWeights, sampleSettlementDensity } from './TerrainPatchField'
import {
  WorldSpline,
  getSegmentLevelCrossingS,
  sampleTerrainMeshSurfaceHeight
} from './WorldSpline'

function seededRand(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function hash2D(a: number, b: number): number {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123
  return n - Math.floor(n)
}

/**
 * Organic multi-blade arched alpine sedge / heather / autumn fern tuft geometry.
 * Slender gracefully drooping blades with asymmetrical natural silhouette (ZERO uniform spiky V-fans!).
 */
export function buildGrassTuftGeometry(bladeCount = 9, segments = 3): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  const rand = seededRand(bladeCount * 977 + segments * 131 + 17)
  const goldenAngle = 2.399963229728653
  let vOff = 0

  for (let b = 0; b < bladeCount; b++) {
    const isInner = b < Math.ceil(bladeCount * 0.35)
    const ang = b * goldenAngle + (rand() - 0.5) * 0.62
    const rOff = isInner ? 0.015 + rand() * 0.055 : 0.06 + rand() * 0.17
    const h = isInner ? 0.28 + rand() * 0.20 : 0.16 + rand() * 0.18
    const lean = isInner ? 0.14 + rand() * 0.14 : 0.24 + rand() * 0.22
    const droop = isInner ? 0.05 + rand() * 0.05 : 0.09 + rand() * 0.08
    const baseW = 0.036 + rand() * 0.018
    const rootEmbed = -0.045

    const dx = Math.cos(ang)
    const dz = Math.sin(ang)
    const sx = -dz
    const sz = dx
    const ox = dx * rOff
    const oz = dz * rOff
    const nLen = Math.hypot(dx * 0.22, 0.97, dz * 0.22)
    const bnx = (dx * 0.22) / nLen
    const bny = 0.97 / nLen
    const bnz = (dz * 0.22) / nLen

    for (let s = 0; s < segments; s++) {
      const t = s / segments
      const arch = lean * Math.pow(t, 1.55)
      const y = rootEmbed + (h - rootEmbed) * t - droop * t * t * t
      const hw = baseW * (1.0 - t * 0.78) * 0.5
      const cx = ox + dx * arch
      const cz = oz + dz * arch

      positions.push(cx - sx * hw, y, cz - sz * hw, cx + sx * hw, y, cz + sz * hw)
      const nMix = t * 0.62
      normals.push(
        bnx * nMix,
        1.0 - nMix + bny * nMix,
        bnz * nMix,
        bnx * nMix,
        1.0 - nMix + bny * nMix,
        bnz * nMix
      )
    }

    positions.push(ox + dx * lean, h - droop * 1.15, oz + dz * lean)
    normals.push(bnx, bny, bnz)

    for (let s = 0; s < segments - 1; s++) {
      const r0 = vOff + s * 2
      const r1 = r0 + 2
      indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1)
    }
    indices.push(vOff + (segments - 1) * 2, vOff + (segments - 1) * 2 + 1, vOff + segments * 2)
    vOff += segments * 2 + 1
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setIndex(indices)
  return g
}

/**
 * Organic alpine heather / coastal juniper / autumn bracken shrub cluster
 * built from 16 slender arched woody sprigs & feathery sprays (ZERO cup-petal blobs!).
 */
export function buildShrubClumpGeometry(): THREE.BufferGeometry {
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  const rand = seededRand(8123)
  const golden = 2.399963229728653
  let vOff = 0

  for (let i = 0; i < 16; i++) {
    const isCore = i < 6
    const a = i * golden + (rand() - 0.5) * 0.45
    const dx = Math.cos(a)
    const dz = Math.sin(a)
    const sx = -dz
    const sz = dx
    const rOff = isCore ? 0.03 + rand() * 0.09 : 0.11 + rand() * 0.18
    const ox = dx * rOff
    const oz = dz * rOff
    const len = isCore ? 0.16 + rand() * 0.14 : 0.28 + rand() * 0.24
    const h = isCore ? 0.48 + rand() * 0.24 : 0.30 + rand() * 0.22
    const hw = 0.042 + rand() * 0.024

    // 3-segment gracefully arched slender sprig
    const segs = 3
    for (let s = 0; s < segs; s++) {
      const t = s / segs
      const arch = len * t * t
      const y = -0.05 + (h + 0.05) * t
      const w = hw * (1.0 - t * 0.65)
      const cx = ox + dx * arch
      const cz = oz + dz * arch
      positions.push(cx - sx * w, y, cz - sz * w, cx + sx * w, y, cz + sz * w)
      normals.push(dx * 0.35, 0.92, dz * 0.35, dx * 0.35, 0.92, dz * 0.35)
    }
    positions.push(ox + dx * len, h * 0.95, oz + dz * len)
    normals.push(dx * 0.35, 0.92, dz * 0.35)

    for (let s = 0; s < segs - 1; s++) {
      const r0 = vOff + s * 2
      const r1 = r0 + 2
      indices.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1)
    }
    indices.push(vOff + (segs - 1) * 2, vOff + (segs - 1) * 2 + 1, vOff + segs * 2)
    vOff += segs * 2 + 1
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  g.setIndex(indices)
  return g
}

const MAX_GRASS_INSTANCES = 2600
const MAX_SHRUB_INSTANCES = 640
const MAX_REED_INSTANCES = 420
const RING_STEP_M = 12

/**
 * Overland-Grade Streaming Near-Field Ground Cover Ring (`GroundCoverRing`):
 * Populates lush alpine grass tufts, coastal heather, autumn ferns, frost-tipped snow sedge,
 * trackside shrubbery, AND sculpted Blender wetland marsh reeds & cattails (`marsh-reeds.glb`)
 * within +/-68m longitudinal × +/-52m lateral of the moving train.
 * Strictly 2 draw calls outside wetlands, +1 draw call inside marshes/river-forests, ZERO shadows!
 */
export class GroundCoverRing {
  public readonly group = new THREE.Group()

  private readonly spline: WorldSpline
  private readonly grassGeom: THREE.BufferGeometry
  private readonly shrubGeom: THREE.BufferGeometry
  private readonly reedGeom: THREE.BufferGeometry | null = null
  private readonly grassMat: THREE.MeshStandardNodeMaterial
  private readonly shrubMat: THREE.MeshStandardNodeMaterial
  private readonly reedMat: THREE.MeshStandardNodeMaterial | null = null
  private readonly grassMesh: THREE.InstancedMesh
  private readonly shrubMesh: THREE.InstancedMesh
  private readonly reedMesh: THREE.InstancedMesh | null = null

  private readonly uWindTime = uniform(0.0)
  private readonly uFocusPos = uniform(new THREE.Vector3())
  private readonly uSnowCover = uniform(0.85)
  private readonly uAutumnWeight = uniform(0.0)
  private readonly uMarshReed = uniform(0.0)
  private readonly uSteppeGold = uniform(0.0)

  private lastRingStep = Number.NaN
  private activeCount = 0

  constructor(spline: WorldSpline, assets?: AssetRegistry | null) {
    this.spline = spline
    this.group.name = 'GroundCoverRing'

    this.grassGeom = buildGrassTuftGeometry(10, 3)
    this.shrubGeom = buildShrubClumpGeometry()

    this.grassMat = this.createGroundCoverMaterial(0.55, false)
    this.shrubMat = this.createGroundCoverMaterial(0.72, true)

    this.grassMesh = new THREE.InstancedMesh(this.grassGeom, this.grassMat, MAX_GRASS_INSTANCES)
    this.grassMesh.name = 'NearFieldGrassTufts'
    this.grassMesh.count = 0
    this.grassMesh.frustumCulled = false
    this.grassMesh.castShadow = false
    this.grassMesh.receiveShadow = true

    this.shrubMesh = new THREE.InstancedMesh(this.shrubGeom, this.shrubMat, MAX_SHRUB_INSTANCES)
    this.shrubMesh.name = 'TracksideHeatherShrubs'
    this.shrubMesh.count = 0
    this.shrubMesh.frustumCulled = false
    this.shrubMesh.castShadow = false
    this.shrubMesh.receiveShadow = true

    this.group.add(this.grassMesh, this.shrubMesh)

    // Optional single-draw-call sculpted Blender marsh reed & cattail cluster (`marsh-reeds.glb`)
    if (assets && assets.hasModel('marsh-reeds')) {
      const reedRoot = assets.cloneModel('marsh-reeds', { cloneMaterials: false })
      consolidateUntexturedStaticMeshes(reedRoot)
      mergeStaticMeshesByMaterial(reedRoot)
      let extracted: THREE.BufferGeometry | null = null
      reedRoot.traverse((obj) => {
        if (!extracted && obj instanceof THREE.Mesh && obj.geometry) {
          extracted = obj.geometry.clone()
        }
      })
      if (extracted) {
        this.reedGeom = extracted
        const rMat = new THREE.MeshStandardNodeMaterial({
          side: THREE.DoubleSide,
          roughness: 0.82,
          metalness: 0.0
        })
        const rH = positionGeometry.y.div(1.6).clamp(0.0, 1.0)
        const rBend = rH.mul(rH)
        const rWind = sin(this.uWindTime.mul(1.65).add(positionWorld.x.mul(0.22)).add(positionWorld.z.mul(0.18)))
        const rDist = positionWorld.xz.sub(this.uFocusPos.xz).length()
        const rFade = float(1.0).sub(smoothstep(float(52.0), float(68.0), rDist))
        const rSink = float(1.0).sub(rFade).mul(1.8)
        rMat.positionNode = positionLocal.add(vec3(rWind.mul(0.11).mul(rBend), rSink.negate(), rWind.mul(0.06).mul(rBend)))
        const vCol = (extracted as THREE.BufferGeometry).getAttribute('color')
          ? attribute('color', 'vec3')
          : color('#4a5b34').rgb
        rMat.colorNode = mix(vCol.mul(0.85), vCol.mul(1.12), rH)
        this.reedMat = rMat

        this.reedMesh = new THREE.InstancedMesh(this.reedGeom, this.reedMat, MAX_REED_INSTANCES)
        this.reedMesh.name = 'WetlandMarshReeds'
        this.reedMesh.count = 0
        this.reedMesh.visible = false
        this.reedMesh.frustumCulled = false
        this.reedMesh.castShadow = false
        this.reedMesh.receiveShadow = true
        this.group.add(this.reedMesh)
      }
    }
  }

  private createGroundCoverMaterial(
    maxH: number,
    isShrub: boolean
  ): THREE.MeshStandardNodeMaterial {
    const mat = new THREE.MeshStandardNodeMaterial({
      side: THREE.DoubleSide,
      roughness: isShrub ? 0.86 : 0.84,
      metalness: 0.0
    })

    const hFrac = positionGeometry.y.div(maxH).clamp(0.0, 1.0)
    const bend = hFrac.mul(hFrac)

    // Multi-wave wind sway + gentle distance sink-out at corridor ring perimeter (54m..68m)
    const windA = sin(this.uWindTime.mul(1.9).add(positionWorld.x.mul(0.24)).add(positionWorld.z.mul(0.18)))
    const windB = cos(this.uWindTime.mul(1.15).add(positionWorld.x.mul(0.09)).sub(positionWorld.z.mul(0.12)))
    const amp = isShrub ? 0.055 : 0.088
    const wx = windA.mul(amp).add(windB.mul(amp * 0.45)).mul(bend)
    const wz = windA.mul(amp * 0.6).sub(windB.mul(amp * 0.35)).mul(bend)

    const dist = positionWorld.xz.sub(this.uFocusPos.xz).length()
    const ringFade = float(1.0).sub(smoothstep(float(54.0), float(70.0), dist))
    const sinkY = float(1.0).sub(ringFade).mul(maxH * 1.15)
    mat.positionNode = positionLocal.add(vec3(wx, sinkY.negate(), wz))

    // Biome-driven natural ground cover palette with organic clumping & frost-rime tips:
    const patchNoise = tslNoise2D(positionWorld.xz.mul(0.068))
    const microHue = tslNoise2D(positionWorld.xz.mul(0.26))

    const coastalBase = isShrub ? color('#183322') : color('#1e3a24')
    const coastalTip = isShrub
      ? mix(color('#365434'), color('#61445c'), smoothstep(float(0.56), float(0.86), patchNoise))
      : mix(color('#466738'), color('#738948'), patchNoise)

    const autumnBase = isShrub ? color('#3b1f11') : color('#472c16')
    const autumnTip = isShrub
      ? mix(color('#963419'), color('#bf541d'), patchNoise)
      : mix(color('#a86622'), color('#cf8c32'), patchNoise)

    // Soft frost-tipped winter sedge (bleached wheat-gold, muted sage & heather-taupe) + frosted rime tips!
    const winterBase = isShrub
      ? mix(color('#24382c'), color('#3b3430'), microHue)
      : mix(color('#5e5342'), color('#6e614e'), microHue)
    const winterBodyTip = isShrub
      ? mix(color('#3c5746'), color('#6c565c'), patchNoise)
      : mix(color('#9c8c72'), color('#c0b197'), patchNoise)
    const frostTipMask = smoothstep(float(0.56), float(0.96), hFrac.add(microHue.mul(0.18).sub(0.08)))
    const winterTip = mix(winterBodyTip, color('#dce7f2'), frostTipMask.mul(isShrub ? 0.58 : 0.72))

    const vegBase = mix(coastalBase, autumnBase, this.uAutumnWeight)
    const vegTip = mix(coastalTip, autumnTip, this.uAutumnWeight)

    // Marsh reeds & sedge (rich dark olive-russet stems with golden reed plumes) + golden steppe grass!
    const marshBase = color('#1e2d18')
    const marshTip = mix(color('#58652d'), color('#9a8948'), patchNoise)
    const steppeBase = color('#584f2c')
    const steppeTip = mix(color('#9b8644'), color('#cbb268'), patchNoise)

    const vegWithMarsh = mix(vegBase, marshBase, this.uMarshReed.mul(0.88))
    const tipWithMarsh = mix(vegTip, marshTip, this.uMarshReed.mul(0.88))
    const vegWithSteppe = mix(vegWithMarsh, steppeBase, this.uSteppeGold.mul(0.86))
    const tipWithSteppe = mix(tipWithMarsh, steppeTip, this.uSteppeGold.mul(0.86))

    const finalBase = mix(vegWithSteppe, winterBase, this.uSnowCover.mul(0.88))
    const finalTip = mix(tipWithSteppe, winterTip, this.uSnowCover.mul(0.88))

    // Root AO grounding + warm grazing rim sheen + delicate snow-rime translucency
    const rootAo = mix(float(0.64), float(1.0), smoothstep(float(0.0), float(0.48), hFrac))
    const viewDir = cameraPosition.sub(positionWorld).normalize()
    const grazing = pow(float(1.0).sub(viewDir.y.abs().clamp(0.0, 1.0)), float(2.4)).mul(hFrac).mul(0.24)
    const litCol = mix(finalBase, finalTip, hFrac).mul(rootAo).add(finalTip.mul(grazing))
    mat.colorNode = litCol

    // Soft upward-blended normals for lush backlit meadow shading
    const worldUpView = transformNormalByViewMatrix(vec3(0.0, 1.0, 0.0), cameraViewMatrix)
    mat.normalNode = mix(normalViewGeometry, worldUpView, float(0.58)).normalize()

    return mat
  }

  public applyOriginShift(delta: THREE.Vector3): void {
    this.group.position.sub(delta)
    this.uFocusPos.value.sub(delta)
  }

  public getInstanceCount(): number {
    return this.activeCount
  }

  public rebuildAround(trainS: number, focusPos: THREE.Vector3): void {
    this.group.position.set(0, 0, 0)
    this.lastRingStep = Number.NaN
    this.populateRing(trainS, focusPos)
  }

  public update(
    trainS: number,
    elapsed: number,
    snowCover: number,
    autumnWeight: number,
    focusPos: THREE.Vector3
  ): void {
    this.uWindTime.value = elapsed
    this.uSnowCover.value = snowCover
    this.uAutumnWeight.value = autumnWeight
    this.uFocusPos.value.copy(focusPos)
    const lwNow = sampleLandformWeights(trainS, -24)
    this.uMarshReed.value = Math.min(1, lwNow.marsh * 1.6 + lwNow.riverForest * 0.65)
    this.uSteppeGold.value = Math.min(1, lwNow.steppe * 1.5)

    const stepIdx = Math.floor(trainS / RING_STEP_M)
    if (stepIdx !== this.lastRingStep) {
      this.populateRing(trainS, focusPos)
    }
  }

  private populateRing(trainS: number, focusPos: THREE.Vector3): void {
    this.group.position.set(0, 0, 0)
    const centerStep = Math.floor(trainS / RING_STEP_M)
    this.lastRingStep = centerStep

    let gCount = 0
    let sCount = 0
    let rCount = 0

    const dummy = new THREE.Object3D()
    const up = new THREE.Vector3(0, 1, 0)
    const normal = new THREE.Vector3()
    const tiltQ = new THREE.Quaternion()
    const yawQ = new THREE.Quaternion()

    // Cover -5 steps (-60m) behind to +6 steps (+72m) ahead of train
    for (let st = centerStep - 5; st <= centerStep + 6; st++) {
      const s0 = st * RING_STEP_M
      const grassPerStep = 210
      const shrubPerStep = 48

      for (let i = 0; i < grassPerStep + shrubPerStep; i++) {
        const isShrub = i >= grassPerStep
        if (isShrub && sCount >= MAX_SHRUB_INSTANCES) continue
        if (!isShrub && gCount >= MAX_GRASS_INSTANCES) continue

        const r1 = hash2D(st * 4.13 + i * 0.67, isShrub ? 31.7 : 7.3)
        const r2 = hash2D(st * 7.29 + i * 1.19, isShrub ? 47.1 : 19.9)
        const r3 = hash2D(st * 2.83 + i * 1.71, isShrub ? 61.3 : 29.1)
        const r4 = hash2D(st * 9.17 + i * 0.53, isShrub ? 73.9 : 41.7)

        const s = s0 + r1 * RING_STEP_M
        const side = r2 < 0.5 ? -1 : 1
        // Concentrate lush tufts right along ballast embankments (4.5m..22m) tapering naturally to 48m!
        const lateral = side * (4.4 + Math.pow(r3, 1.38) * 44.0)

        const smp = this.spline.sampleLocal(s)
        if (smp.viaductFactor > 0.22 && Math.abs(lateral) < 28) continue
        if (smp.tunnelFactor > 0.14 && Math.abs(lateral) < 18) continue
        if (smp.snowShedFactor > 0.14 && Math.abs(lateral) < 14) continue
        if (smp.stationFactor > 0.14 && lateral > -16 && lateral < 68) continue
        const segIdx = Math.floor(Math.max(0, s) / STATION_SPACING_M)
        const crS = getSegmentLevelCrossingS(segIdx)
        if (crS !== null && Math.abs(s - crS) < 12 && Math.abs(lateral) < 56) continue

        // Organic natural clumping: snowfield sedge & heather cluster in sheltered drift pockets
        // instead of uniform evenly-scattered spikes across open snow!
        const clumpField =
          0.5 +
          0.32 * Math.sin(s * 0.14 + lateral * 0.19) +
          0.22 * Math.cos(s * 0.27 - lateral * 0.23)
        if (smp.snowCover > 0.65 && r4 > clumpField * (isShrub ? 0.50 : 0.52)) continue

        const lw = sampleLandformWeights(s, lateral)
        const settle = sampleSettlementDensity(s)
        if (settle.zone === 'approach' && Math.abs(lateral) < 42 && r4 > 0.35) continue

        const y = sampleTerrainMeshSurfaceHeight(
          s,
          lateral,
          smp.elevation,
          smp.viaductFactor,
          smp.stationFactor,
          smp.fjordWeight,
          smp.tunnelFactor,
          smp.frozenLake
        )
        const isWetlandEdge = lw.marsh + lw.riverForest > 0.26
        // Marsh & riverbanks sprout tall dense reed/sedge clusters right down to water's edge (y >= 0.05m)!
        if (isWetlandEdge) {
          if (y < 0.04) continue
        } else if (lw.coast > 0.20 && y < 1.35) {
          continue
        }

        const yLat = sampleTerrainMeshSurfaceHeight(
          s,
          lateral + 1.5,
          smp.elevation,
          smp.viaductFactor,
          smp.stationFactor,
          smp.fjordWeight,
          smp.tunnelFactor,
          smp.frozenLake
        )
        const slopeLat = (yLat - y) / 1.5
        if (Math.abs(slopeLat) > 0.78) continue

        const wx = smp.pos.x + smp.flatRight.x * lateral
        const wz = smp.pos.z + smp.flatRight.z * lateral
        const dSq = (wx - focusPos.x) ** 2 + (wz - focusPos.z) ** 2
        if (dSq > 68 * 68) continue

        normal.set(-smp.flatRight.x * slopeLat * 0.55, 1.0, -smp.flatRight.z * slopeLat * 0.55).normalize()
        tiltQ.setFromUnitVectors(up, normal)
        yawQ.setFromAxisAngle(up, r4 * Math.PI * 2)

        // Taller graceful wetland reeds along marsh & riverbank margins, lush wind-rippled tufts on steppe!
        const reedBoost = isWetlandEdge && y < 2.4 && !isShrub ? 1.85 : 1.0
        const scale = isShrub ? 0.58 + r4 * 0.88 : 0.48 + Math.pow(r4, 1.35) * 0.92
        const heightMult = (0.68 + r2 * 0.56) * reedBoost
        dummy.position.set(wx, y - 0.04, wz)
        dummy.quaternion.copy(tiltQ).multiply(yawQ)
        dummy.scale.set(scale * (0.85 + r1 * 0.35), scale * heightMult, scale * (0.85 + r3 * 0.35))
        dummy.updateMatrix()

        if (
          this.reedMesh &&
          rCount < MAX_REED_INSTANCES &&
          !isShrub &&
          lw.marsh + lw.riverForest > 0.22 &&
          y <= 3.2 &&
          r4 > 0.54
        ) {
          const rScale = 0.78 + r1 * 0.62
          dummy.scale.set(rScale, rScale * (0.85 + r2 * 0.45), rScale)
          dummy.updateMatrix()
          this.reedMesh.setMatrixAt(rCount++, dummy.matrix)
        } else if (isShrub) {
          this.shrubMesh.setMatrixAt(sCount++, dummy.matrix)
        } else {
          this.grassMesh.setMatrixAt(gCount++, dummy.matrix)
        }
      }
    }

    this.grassMesh.count = gCount
    this.grassMesh.visible = gCount > 0
    if (gCount > 0) this.grassMesh.instanceMatrix.needsUpdate = true

    this.shrubMesh.count = sCount
    this.shrubMesh.visible = sCount > 0
    if (sCount > 0) this.shrubMesh.instanceMatrix.needsUpdate = true

    if (this.reedMesh) {
      this.reedMesh.count = rCount
      this.reedMesh.visible = rCount > 0
      if (rCount > 0) this.reedMesh.instanceMatrix.needsUpdate = true
    }

    this.activeCount = gCount + sCount + rCount
  }

  public dispose(): void {
    this.grassGeom.dispose()
    this.shrubGeom.dispose()
    this.reedGeom?.dispose()
    this.grassMat.dispose()
    this.shrubMat.dispose()
    this.reedMat?.dispose()
    disposeObject3D(this.group)
  }
}
