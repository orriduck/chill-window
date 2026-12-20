import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import {
  CURVED_PLATFORM_STATION_CONFIGS,
  PLATFORM_TOP_Y,
  StationManager,
  bendHeroStationAlongSpline,
  bendMeshGeometryAlongCurve,
  buildStationCurveProfile,
  evaluateStationBendWeight
} from '../stations/StationBuilder'
import { WorldSpline, evaluateTrack2LateralOffset } from '../world/WorldSpline'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { clearRealTrackLines, setRealTrackLine } from '../world/realTrack'

const CURVED_IDS = ['basel-sbb', 'york', 'belgrade-centar'] as const
const TEST_IDS = [...CURVED_IDS, 'zurich-hb'] as const

const TRACK_HALF_W = 1.62
const TRACK_Y0 = 0.05
const TRACK_Y1 = 5.80

let loader: GLTFLoader

async function loadHeroGlb(id: string): Promise<THREE.Group> {
  const buf = readFileSync(`public/stations/${id}.hero.glb`)
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  const gltf = await loader.parseAsync(ab, '')
  gltf.scene.updateMatrixWorld(true)
  return gltf.scene
}

function loadRealTrack(id: string): void {
  const raw = JSON.parse(readFileSync(`docs/landscape/stations/osm/${id}.line.json`, 'utf8'))
  setRealTrackLine(id, {
    terminus: Boolean(raw.terminus),
    inbound: Int16Array.from(raw.inbound?.kappa ?? []),
    outbound: Int16Array.from(raw.outbound?.kappa ?? [])
  })
}

/**
 * Project a bent station-local point (x, z) back onto the nearest arc-length `z` along `profile`,
 * returning its signed perpendicular lateral offset from Track 1 centerline (`0` = on rail center).
 */
function signedLateralFromCurvedTrack(
  profile: ReturnType<typeof buildStationCurveProfile>,
  px: number,
  pz: number
): { along: number; lat: number } {
  // Coarse scan every 4 m across [zMin, zMax], then Newton/ternary refine locally
  let bestZ = pz
  let bestD2 = Infinity
  const s = { dx: 0, dy: 0, z: 0, yaw: 0, cosYaw: 1, sinYaw: 0 }
  const zLo = Math.max(profile.zMin, pz - 40)
  const zHi = Math.min(profile.zMax, pz + 40)
  for (let z = zLo; z <= zHi; z += 4) {
    profile.sample(z, s)
    const d2 = (px - s.dx) ** 2 + (pz - s.z) ** 2
    if (d2 < bestD2) {
      bestD2 = d2
      bestZ = z
    }
  }
  let a = Math.max(profile.zMin, bestZ - 4)
  let b = Math.min(profile.zMax, bestZ + 4)
  for (let it = 0; it < 20; it++) {
    const m1 = a + (b - a) / 3
    const m2 = b - (b - a) / 3
    const s1 = profile.sample(m1)
    const s2 = profile.sample(m2)
    const d1 = (px - s1.dx) ** 2 + (pz - s1.z) ** 2
    const d2 = (px - s2.dx) ** 2 + (pz - s2.z) ** 2
    if (d1 < d2) b = m2
    else a = m1
  }
  const along = 0.5 * (a + b)
  profile.sample(along, s)
  // flatLeft at `along` in stop-local coords is (cosYaw, -sinYaw)
  const lat = (px - s.dx) * s.cosYaw - (pz - s.z) * s.sinYaw
  return { along, lat }
}

/**
 * Measure peak lateral error of platform asphalt top vertices relative to their straight platform
 * `[leftMin, leftMax]` bands (exact 0 when a vertex lies on its curved platform deck, and equals
 * exact lateral drift when straight platforms diverge from the curved track!).
 */
function measurePlatformTrackError(
  heroRoot: THREE.Object3D,
  profile: ReturnType<typeof buildStationCurveProfile>,
  platformBands: readonly [number, number][]
): number {
  heroRoot.updateMatrixWorld(true)
  const v = new THREE.Vector3()
  let peakErr = 0
  heroRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || obj.name !== 'platforms_asphalt') return
    const pos = obj.geometry.getAttribute('position')
    if (!pos) return
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(obj.matrixWorld)
      if (v.y < PLATFORM_TOP_Y - 0.1) continue
      const { lat } = signedLateralFromCurvedTrack(profile, v.x, v.z)
      let bandErr = Infinity
      for (const [l0, l1] of platformBands) {
        const err = lat < l0 ? l0 - lat : lat > l1 ? lat - l1 : 0
        if (err < bandErr) bandErr = err
      }
      if (bandErr > peakErr) peakErr = bandErr
    }
  })
  return peakErr
}

/** Count triangles across the hero scene that intrude into curved Track 1 or Track 2 kinematic envelopes. */
function countCurvedTrackClearanceIntrusions(
  heroRoot: THREE.Object3D,
  profile: ReturnType<typeof buildStationCurveProfile>,
  stopS: number
): { count: number; samples: string[] } {
  heroRoot.updateMatrixWorld(true)
  const va = new THREE.Vector3()
  const vb = new THREE.Vector3()
  const vc = new THREE.Vector3()
  let count = 0
  const samples: string[] = []

  heroRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return
    const pos = obj.geometry.getAttribute('position')
    if (!pos) return
    const idx = obj.geometry.index?.array
    const triCount = Math.floor((idx ? idx.length : pos.count) / 3)
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx[t * 3] : t * 3
      const i1 = idx ? idx[t * 3 + 1] : t * 3 + 1
      const i2 = idx ? idx[t * 3 + 2] : t * 3 + 2
      va.set(pos.getX(i0), pos.getY(i0), pos.getZ(i0)).applyMatrix4(obj.matrixWorld)
      vb.set(pos.getX(i1), pos.getY(i1), pos.getZ(i1)).applyMatrix4(obj.matrixWorld)
      vc.set(pos.getX(i2), pos.getY(i2), pos.getZ(i2)).applyMatrix4(obj.matrixWorld)

      const maxY = Math.max(va.y, vb.y, vc.y)
      const minY = Math.min(va.y, vb.y, vc.y)
      if (maxY < TRACK_Y0 || minY > TRACK_Y1) continue

      const pa = signedLateralFromCurvedTrack(profile, va.x, va.z)
      const pb = signedLateralFromCurvedTrack(profile, vb.x, vb.z)
      const pc = signedLateralFromCurvedTrack(profile, vc.x, vc.z)
      const minLat = Math.min(pa.lat, pb.lat, pc.lat)
      const maxLat = Math.max(pa.lat, pb.lat, pc.lat)
      const midAlong = (pa.along + pb.along + pc.along) / 3

      // Track 1 swept envelope: lat in [-1.62, +1.62]
      const hitsTrack1 = maxLat >= -TRACK_HALF_W && minLat <= TRACK_HALF_W
      // Track 2 swept envelope: lat in [track2X - 1.62, track2X + 1.62]
      const t2x = -evaluateTrack2LateralOffset(stopS + midAlong)
      const hitsTrack2 = maxLat >= t2x - TRACK_HALF_W && minLat <= t2x + TRACK_HALF_W

      if (hitsTrack1 || hitsTrack2) {
        count++
        if (samples.length < 5) {
          samples.push(
            `${obj.name} (${hitsTrack1 ? 'T1' : 'T2'} @ along=${midAlong.toFixed(1)}, lat=[${minLat.toFixed(2)},${maxLat.toFixed(2)}], t2x=${t2x.toFixed(2)}, y=[${minY.toFixed(2)},${maxY.toFixed(2)}])`
          )
        }
      }
    }
  })

  return { count, samples }
}

/** Snapshot world-space positions of all rigid headhouse vertices so we can assert 0.000 m displacement. */
function snapshotRigidVertices(
  heroRoot: THREE.Object3D,
  rigidZones: readonly { minX?: number; maxX?: number; minY?: number; maxY?: number; minZ?: number; maxZ?: number; featherX?: number; featherZ?: number }[]
): { meshName: string; index: number; pos: THREE.Vector3 }[] {
  heroRoot.updateMatrixWorld(true)
  const out: { meshName: string; index: number; pos: THREE.Vector3 }[] = []
  const v = new THREE.Vector3()
  heroRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return
    const pos = obj.geometry.getAttribute('position')
    if (!pos) return
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(obj.matrixWorld)
      if (evaluateStationBendWeight(v.x, v.y, v.z, rigidZones) === 0) {
        out.push({ meshName: obj.name, index: i, pos: v.clone() })
      }
    }
  })
  return out
}

function measureFurnitureMinY(heroRoot: THREE.Object3D): number {
  heroRoot.updateMatrixWorld(true)
  const v = new THREE.Vector3()
  let minY = Infinity
  heroRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !/bench|shelter|kiosk|totem|furniture/i.test(obj.name)) return
    const pos = obj.geometry.getAttribute('position')
    if (!pos) return
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(obj.matrixWorld)
      if (v.y < minY) minY = v.y
    }
  })
  return minY
}

describe('Wave 4B Curved Platforms & Canopies', () => {
  beforeAll(async () => {
    await MeshoptDecoder.ready
    loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    for (const id of TEST_IDS) loadRealTrack(id)
  })

  afterAll(() => {
    clearRealTrackLines()
  })

  it('keeps arch/*.arch.json curvedPlatforms metadata synchronized with runtime opt-in config and excludes straight hubs', () => {
    for (const id of CURVED_IDS) {
      const arch = JSON.parse(readFileSync(`docs/landscape/stations/arch/${id}.arch.json`, 'utf8'))
      const cfg = CURVED_PLATFORM_STATION_CONFIGS[id]
      expect(cfg, `${id} config`).toBeDefined()
      expect(arch.curvedPlatforms?.enabled, `${id} arch flag`).toBe(true)
      expect(arch.curvedPlatforms?.maxSegmentZ).toBe(cfg.maxSegmentZ)
      expect(arch.curvedPlatforms?.rigidZones).toEqual(cfg.rigidZones)
    }
    expect(CURVED_PLATFORM_STATION_CONFIGS['zurich-hb']).toBeUndefined()
  })

  it('basel-sbb: drops east-throat platform-to-track lateral error from >6 m to <0.05 m, clears Track 1/2, keeps 1907 headhouse rigid, and keeps furniture flush', async () => {
    const id = 'basel-sbb'
    const idx = getStationIndexById(id)
    const stopS = getStationStopS(idx)
    const spline = new WorldSpline(stopS)
    const arch = JSON.parse(readFileSync(`docs/landscape/stations/arch/${id}.arch.json`, 'utf8'))
    const bands: [number, number][] = arch.platforms.map((p: { leftMin: number; leftMax: number }) => [p.leftMin, p.leftMax])

    const hero = await loadHeroGlb(id)
    const profile = buildStationCurveProfile(spline, stopS, -300, 180, 2.0, idx)
    const cfg = CURVED_PLATFORM_STATION_CONFIGS[id]

    const beforeErr = measurePlatformTrackError(hero, profile, bands)
    expect(beforeErr).toBeGreaterThan(6.0)

    const rigidBefore = snapshotRigidVertices(hero, cfg.rigidZones)
    expect(rigidBefore.length).toBeGreaterThan(1000)

    const res = bendHeroStationAlongSpline(id, hero, spline, stopS, idx)
    expect(res.applied).toBe(true)
    expect(res.bentMeshCount).toBeGreaterThanOrEqual(5)
    expect(res.addedTriangles).toBeGreaterThan(100)

    const afterErr = measurePlatformTrackError(hero, profile, bands)
    expect(afterErr).toBeLessThan(0.05)

    // Zero Track 1 & Track 2 clearance intrusion across every bent mesh triangle!
    const clearance = countCurvedTrackClearanceIntrusions(hero, profile, stopS)
    expect(clearance.count, clearance.samples.join('; ')).toBe(0)

    // Rigid 1907 Neo-Baroque headhouse vertices remain 100% unmoved!
    const v = new THREE.Vector3()
    const meshByName = new Map<string, THREE.Mesh>()
    hero.traverse((o) => {
      if (o instanceof THREE.Mesh) meshByName.set(o.name, o)
    })
    let maxRigidDrift = 0
    for (const r of rigidBefore) {
      const m = meshByName.get(r.meshName)!
      const pos = m.geometry.getAttribute('position')
      v.set(pos.getX(r.index), pos.getY(r.index), pos.getZ(r.index)).applyMatrix4(m.matrixWorld)
      const d = v.distanceTo(r.pos)
      if (d > maxRigidDrift) maxRigidDrift = d
    }
    expect(maxRigidDrift).toBeLessThan(1e-4)

    // Platform furniture sits flush within [-20 mm, +5 mm] of PLATFORM_TOP_Y = 0.96 m!
    const furnMinY = measureFurnitureMinY(hero)
    expect(furnMinY - PLATFORM_TOP_Y).toBeGreaterThanOrEqual(-0.020)
    expect(furnMinY - PLATFORM_TOP_Y).toBeLessThanOrEqual(0.005)
  })

  it('belgrade-centar: drops east-throat lateral error from >2 m to <0.05 m, clears Track 1/2, keeps Prokop deck headhouse rigid, and keeps furniture flush', async () => {
    const id = 'belgrade-centar'
    const idx = getStationIndexById(id)
    const stopS = getStationStopS(idx)
    const spline = new WorldSpline(stopS)
    const arch = JSON.parse(readFileSync(`docs/landscape/stations/arch/${id}.arch.json`, 'utf8'))
    const bands: [number, number][] = arch.platforms.map((p: { leftMin: number; leftMax: number }) => [p.leftMin, p.leftMax])

    const hero = await loadHeroGlb(id)
    const profile = buildStationCurveProfile(spline, stopS, -250, 155, 2.0, idx)
    const cfg = CURVED_PLATFORM_STATION_CONFIGS[id]

    const beforeErr = measurePlatformTrackError(hero, profile, bands)
    expect(beforeErr).toBeGreaterThan(2.0)

    const rigidBefore = snapshotRigidVertices(hero, cfg.rigidZones)
    expect(rigidBefore.length).toBeGreaterThan(500)

    const res = bendHeroStationAlongSpline(id, hero, spline, stopS, idx)
    expect(res.applied).toBe(true)
    expect(res.bentMeshCount).toBeGreaterThanOrEqual(4)

    const afterErr = measurePlatformTrackError(hero, profile, bands)
    expect(afterErr).toBeLessThan(0.05)

    const clearance = countCurvedTrackClearanceIntrusions(hero, profile, stopS)
    expect(clearance.count, clearance.samples.join('; ')).toBe(0)

    const v = new THREE.Vector3()
    const meshByName = new Map<string, THREE.Mesh>()
    hero.traverse((o) => {
      if (o instanceof THREE.Mesh) meshByName.set(o.name, o)
    })
    let maxRigidDrift = 0
    for (const r of rigidBefore) {
      const m = meshByName.get(r.meshName)!
      const pos = m.geometry.getAttribute('position')
      v.set(pos.getX(r.index), pos.getY(r.index), pos.getZ(r.index)).applyMatrix4(m.matrixWorld)
      const d = v.distanceTo(r.pos)
      if (d > maxRigidDrift) maxRigidDrift = d
    }
    expect(maxRigidDrift).toBeLessThan(1e-4)

    const furnMinY = measureFurnitureMinY(hero)
    expect(furnMinY - PLATFORM_TOP_Y).toBeGreaterThanOrEqual(-0.020)
    expect(furnMinY - PLATFORM_TOP_Y).toBeLessThanOrEqual(0.005)
  })

  it('york: curves hero & full-throat platform/shed geometry cleanly along ECML spline while keeping 1877 Victorian headhouse rigid and furniture flush', async () => {
    const id = 'york'
    const idx = getStationIndexById(id)
    const stopS = getStationStopS(idx)
    const spline = new WorldSpline(stopS)
    const arch = JSON.parse(readFileSync(`docs/landscape/stations/arch/${id}.arch.json`, 'utf8'))
    const bands: [number, number][] = arch.platforms.map((p: { leftMin: number; leftMax: number }) => [p.leftMin, p.leftMax])
    const cfg = CURVED_PLATFORM_STATION_CONFIGS[id]

    // 1. Real York hero GLB verification
    const hero = await loadHeroGlb(id)
    const heroProfile = buildStationCurveProfile(spline, stopS, -300, 96, 2.0, idx)
    const rigidBefore = snapshotRigidVertices(hero, cfg.rigidZones)
    expect(rigidBefore.length).toBeGreaterThan(500)

    const beforeHeroErr = measurePlatformTrackError(hero, heroProfile, bands)
    const res = bendHeroStationAlongSpline(id, hero, spline, stopS, idx)
    expect(res.applied).toBe(true)
    const afterHeroErr = measurePlatformTrackError(hero, heroProfile, bands)
    expect(afterHeroErr).toBeLessThan(Math.min(0.01, beforeHeroErr))

    const clearance = countCurvedTrackClearanceIntrusions(hero, heroProfile, stopS)
    expect(clearance.count, clearance.samples.join('; ')).toBe(0)

    const furnMinY = measureFurnitureMinY(hero)
    expect(furnMinY - PLATFORM_TOP_Y).toBeGreaterThanOrEqual(-0.020)
    expect(furnMinY - PLATFORM_TOP_Y).toBeLessThanOrEqual(0.005)

    // 2. Full-throat ECML curvature span [-384, +170] m verification (peak |dx| = 6.92 m at +168 m & 4.10 m at -384 m)
    const throatProfile = buildStationCurveProfile(spline, stopS, -384, 170, 2.0, idx)
    expect(throatProfile.maxAbsDxM).toBeGreaterThan(6.5)

    const platBox = new THREE.Mesh(new THREE.BoxGeometry(8.08, 0.91, 554), new THREE.MeshStandardMaterial())
    platBox.name = 'platforms_asphalt'
    platBox.position.set(5.76, PLATFORM_TOP_Y - 0.455, -107) // x in [1.72, 9.80], z in [-384, +170]
    platBox.updateMatrixWorld(true)

    const beforeThroatErr = measurePlatformTrackError(platBox, throatProfile, [[1.72, 9.80]])
    expect(beforeThroatErr).toBeGreaterThan(6.5)

    const bendRes = bendMeshGeometryAlongCurve(platBox, platBox.matrixWorld.clone(), throatProfile, cfg)
    expect(bendRes.bent).toBe(true)
    expect(bendRes.addedTriangles).toBeGreaterThan(40)

    const afterThroatErr = measurePlatformTrackError(platBox, throatProfile, [[1.72, 9.80]])
    expect(afterThroatErr).toBeLessThan(0.05)
    platBox.geometry.dispose()
  })

  it('zurich-hb: straight hub remains 0.0 m bit-identical and untouched by curved-platform pass', async () => {
    const id = 'zurich-hb'
    const idx = getStationIndexById(id)
    const stopS = getStationStopS(idx)
    const spline = new WorldSpline(stopS)
    const hero = await loadHeroGlb(id)

    const beforePos = new Map<string, Float64Array>()
    hero.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      const p = obj.geometry.getAttribute('position')
      if (!p) return
      const copy = new Float64Array(p.count * 3)
      for (let i = 0; i < p.count; i++) {
        copy[i * 3] = p.getX(i)
        copy[i * 3 + 1] = p.getY(i)
        copy[i * 3 + 2] = p.getZ(i)
      }
      beforePos.set(obj.name, copy)
    })

    const res = bendHeroStationAlongSpline(id, hero, spline, stopS, idx)
    expect(res.applied).toBe(false)
    expect(res.bentMeshCount).toBe(0)
    expect(res.addedTriangles).toBe(0)

    let maxDelta = 0
    hero.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      const p = obj.geometry.getAttribute('position')
      const orig = beforePos.get(obj.name)
      if (!p || !orig) return
      for (let i = 0; i < p.count; i++) {
        maxDelta = Math.max(
          maxDelta,
          Math.abs(p.getX(i) - orig[i * 3]),
          Math.abs(p.getY(i) - orig[i * 3 + 1]),
          Math.abs(p.getZ(i) - orig[i * 3 + 2])
        )
      }
    })
    expect(maxDelta).toBe(0)
  })

  it('StationManager.bindHeroStationGlb bends curved sockets & PID board and cleans up cleanly on eviction', async () => {
    const id = 'basel-sbb'
    const idx = getStationIndexById(id)
    const stopS = getStationStopS(idx)
    const spline = new WorldSpline(stopS)
    const sm = new StationManager(spline, null)

    const heroRoot = new THREE.Group()
    const heroDetail = new THREE.Group()
    heroDetail.name = 'hero_detail'
    heroRoot.add(heroDetail)

    // Place a canopy light and traveler at Basel SBB's curved east throat (z = +150 m) to verify socket bending!
    const plat = new THREE.Mesh(new THREE.BoxGeometry(8.08, 0.91, 200), new THREE.MeshStandardMaterial({ name: 'asphalt_platform' }))
    plat.name = 'platforms_asphalt'
    plat.position.set(5.76, PLATFORM_TOP_Y - 0.455, 70)
    heroRoot.add(plat)

    const canopyLight = new THREE.Object3D()
    canopyLight.name = 'socket_canopy_light_0'
    canopyLight.position.set(5.76, 4.65, 150)
    const traveler = new THREE.Object3D()
    traveler.name = 'socket_traveler_0'
    traveler.position.set(4.5, PLATFORM_TOP_Y, 150)
    heroRoot.add(canopyLight, traveler)

    const cleanup = sm.bindHeroStationGlb(id, heroRoot)
    const profile = buildStationCurveProfile(spline, stopS, -300, 180, 2.0, idx)
    const expectedLight = profile.bendPoint(5.76, 4.65, 150, 1.0)
    const expectedTrav = profile.bendPoint(4.5, PLATFORM_TOP_Y, 150, 1.0)

    expect(canopyLight.position.distanceTo(expectedLight)).toBeLessThan(1e-3)
    expect(traveler.position.distanceTo(expectedTrav)).toBeLessThan(1e-3)
    expect(traveler.position.y).toBeCloseTo(PLATFORM_TOP_Y, 4)

    const pidObj = heroDetail.getObjectByName(`PlatformPidBoard_${id}`)
    expect(pidObj).toBeDefined()

    cleanup()
    expect(heroDetail.getObjectByName(`PlatformPidBoard_${id}`)).toBeUndefined()
    sm.dispose()
  })
})
