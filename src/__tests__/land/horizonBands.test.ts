import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { color, float, uniform } from 'three/tsl'
import * as THREE from 'three/webgpu'
import { afterAll, describe, expect, it } from 'vitest'
import { stripAssetQuery } from '../../core/assetVersion'
import { GLOBAL_LEGS, GLOBAL_STATION_COUNT, getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import {
  HorizonBandSystem,
  cityRingClosed,
  scanRidgeColumn,
  cityRingEyeParallaxM,
  CITY_RING_RADIUS_M
} from '../../world/regions/horizons/HorizonBandSystem'
import { REGION_IDS, type RegionId } from '../../world/regions/RegionSpec'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import type { StationKitData } from '../../world/stations/StationKitGeometry'
import { decodeStationKitTerrain, STATION_KIT_IDS, type StationKitPanorama } from '../../world/stations/stationKits'
import {
  PANORAMA_GROUND_V,
  PANORAMA_HEIGHT,
  PANORAMA_MAX_ELEV_DEG,
  PANORAMA_WIDTH,
  stationPanoramaShapes
} from '../../world/stations/StationPanorama'

function atmosphere() {
  return { fogColor: color('#c8d4dc'), fogFactor: float(0.95), fogDensity: uniform(0.0002), mist: uniform(0.2), night: uniform(0), light: uniform(new THREE.Color(1, 1, 1)) }
}

describe('horizon ring coverage', () => {
  const rig = createAuditRig()
  afterAll(() => rig.dispose())
  const textures = new Map<string, THREE.Texture>()
  let ready = new Set<RegionId>(REGION_IDS)
  const sources = {
    texture: (path: string) => {
      const key = stripAssetQuery(path)
      if (!textures.has(key)) textures.set(key, new THREE.Texture())
      return textures.get(key)!
    },
    isRegionReady: (id: RegionId) => ready.has(id)
  }

  const flatSurface = { sampleTerrainHeight: () => 0 }
  const stubPos = new THREE.Vector3()
  const stubTangent = new THREE.Vector3(0, 0, 1)
  const stubRight = new THREE.Vector3(1, 0, 0)
  const stubSpline = {
    originOffset: new THREE.Vector3(),
    sampleLocal: (s: number) => ({ pos: stubPos.set(0, 0, s), tangent: stubTangent, flatRight: stubRight })
  }
  const sys = new HorizonBandSystem(stubSpline, flatSurface, sources, atmosphere())
  afterAll(() => sys.dispose())
  const cam = new THREE.Vector3()

  it('gives every bearing a full ring at every station and mid-leg, with and without region assets', () => {
    for (const loaded of [true, false]) {
      ready = loaded ? new Set<RegionId>(REGION_IDS) : new Set<RegionId>()
      for (let i = 1; i <= GLOBAL_STATION_COUNT; i++) {
        const stop = getStationStopS(i)
        for (const s of [stop, stop + GLOBAL_LEGS[i - 1].lengthM / 2]) {
          cam.set(0, 0, s)
          sys.update(s, cam, 0)
          expect(sys.ringCoverage(), `station ${i} s ${Math.round(s)} assets ${loaded}`).toBeGreaterThan(0.999)
        }
      }
    }
  }, 60_000)
})

describe('closed city skyline rings', () => {
  const rig = createAuditRig()
  afterAll(() => rig.dispose())

  const panoramaOf = (id: string): StationKitPanorama => {
    const kit = JSON.parse(readFileSync(resolve('public/stations', `${id}.json`), 'utf8')) as StationKitData
    const stopS = getStationStopS(getStationIndexById(id))
    const smp = rig.spline.sampleLocal(stopS)
    const fl = Math.hypot(smp.tangent.x, smp.tangent.z) || 1
    const data = stationPanoramaShapes(kit, { fx: smp.tangent.x / fl, fz: smp.tangent.z / fl, lx: smp.flatLeft.x, lz: smp.flatLeft.z, travelBearingDeg: kit.travelBearingDeg })
    const canvas = { width: PANORAMA_WIDTH, height: PANORAMA_HEIGHT } as unknown as OffscreenCanvas
    return { stopS, albedo: canvas, emissive: canvas, maxElevDeg: PANORAMA_MAX_ELEV_DEG, groundV: PANORAMA_GROUND_V, profile: data.profile }
  }

  it('shows a high tower near the stop once: it has its own mesh, the ring stands 4.6 km behind it', () => {
    const frame = { fx: 1, fz: 0, lx: 0, lz: 1, travelBearingDeg: 0 }
    for (const id of STATION_KIT_IDS) {
      const kit = JSON.parse(readFileSync(resolve('public/stations', `${id}.json`), 'utf8')) as StationKitData
      const twice = stationPanoramaShapes({ ...kit, c: [] }, frame).shapes.filter(shape => shape.distM < 4_600 && shape.topDeg > 2)
      expect(twice.length, id).toBe(0)
    }
  })

  it('keeps the graded Sisimiut hillside out of the distant skyline', () => {
    const kit = JSON.parse(readFileSync('public/stations/sisimiut.json', 'utf8')) as StationKitData
    const dem = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/sisimiut.terrain.json', 'utf8')))
    const frame = { fx: 1, fz: 0, lx: 0, lz: 1, travelBearingDeg: kit.travelBearingDeg }
    const { terrain } = stationPanoramaShapes(kit, frame, dem)
    // The surveyed distant ridges rise to about 10°, the original pad spur reached 40°.
    expect(Math.max(...terrain)).toBeLessThan(11)
    expect(Math.max(...terrain)).toBeGreaterThan(5)
  })

  it('closes the ring round every station kit: city or hills in every column, buildings in most of them', () => {
    const failures: string[] = []
    for (const id of STATION_KIT_IDS) {
      const kit = JSON.parse(readFileSync(resolve('public/stations', `${id}.json`), 'utf8')) as StationKitData
      const stopS = getStationStopS(getStationIndexById(id))
      const smp = rig.spline.sampleLocal(stopS)
      const fl = Math.hypot(smp.tangent.x, smp.tangent.z) || 1
      const data = stationPanoramaShapes(kit, { fx: smp.tangent.x / fl, fz: smp.tangent.z / fl, lx: smp.flatLeft.x, lz: smp.flatLeft.z, travelBearingDeg: kit.travelBearingDeg })
      const canvas = { width: PANORAMA_WIDTH, height: PANORAMA_HEIGHT } as unknown as OffscreenCanvas
      if (!cityRingClosed({ stopS, albedo: canvas, emissive: canvas, maxElevDeg: PANORAMA_MAX_ELEV_DEG, groundV: PANORAMA_GROUND_V, profile: data.profile })) failures.push(`${id}: open skyline`)
      const covered = new Uint8Array(PANORAMA_WIDTH)
      for (const sh of data.shapes) for (let x = Math.floor(sh.c0); x <= Math.ceil(sh.c1); x++) covered[((x % PANORAMA_WIDTH) + PANORAMA_WIDTH) % PANORAMA_WIDTH] = 1
      const minBuildingShare = kit.b.length < 500 ? 0 : kit.b.length < 1_000 ? 0.4 : 0.5 // small and remote stops close the ring with hills
      const share = covered.reduce((a, b) => a + b, 0) / PANORAMA_WIDTH
      if (['kuujjuaq', 'sisimiut', 'maniitsoq', 'qaqortoq'].includes(id)) {
        // Keep the village sector visible and most of the estuary or fjord open.
        expect(share).toBeGreaterThan(1 / 8)
        expect(share).toBeLessThan(1 / 3)
      } else if (!(share >= minBuildingShare)) failures.push(`${id}: building coverage ${share} < ${minBuildingShare}`)
    }
    expect(failures).toEqual([])
    expect(cityRingClosed({ ...panoramaOf(STATION_KIT_IDS[0]), profile: new Float32Array(PANORAMA_WIDTH) })).toBe(false)
  })
})

describe('far hills ring against the real terrain edge', () => {
  const rig = createAuditRig()
  afterAll(() => rig.dispose())
  const sources = { texture: () => null, isRegionReady: () => false }

  it('stands above every real ridge the terrain square cuts, on all 360 degrees', () => {
    const sys = new HorizonBandSystem(rig.spline, rig.surface, sources, atmosphere())
    const s = getStationStopS(1) + 20_000
    settleAuditRig(rig, s)
    const cam = rig.spline.sampleLocal(s).pos.clone()
    sys.update(s, cam, 0)
    const { edge, columns, baseWY } = sys.ridgeForTest()
    const o = rig.spline.originOffset
    for (let i = 0; i < columns * 4; i++) {
      const a = (i / (columns * 4)) * Math.PI * 2
      const real = scanRidgeColumn((x, z) => rig.surface.sampleTerrainHeight(x, z), cam.x + o.x, cam.z + o.z, baseWY, a)
      const c = (a / (Math.PI * 2)) * columns
      const c0 = Math.floor(c) % columns
      const c1 = (c0 + 1) % columns
      const ring = edge[c0] + (edge[c1] - edge[c0]) * (c - Math.floor(c))
      expect(ring, `bearing ${(a * 180 / Math.PI).toFixed(1)}`).toBeGreaterThanOrEqual(real * 0.895)
    }
    expect(sys.ringCoverage()).toBeGreaterThan(0.999)
    sys.dispose()
  })
})

describe('horizon cache invalidation across origin shifts, rebases, and jumps', () => {
  const sources = { texture: () => null, isRegionReady: () => false }
  const makeStub = () => {
    const originOffset = new THREE.Vector3(0, 0, 0)
    let rebaseVersion = 1
    let frameVersion = 1
    const pos = new THREE.Vector3()
    const tangent = new THREE.Vector3(0, 0, 1)
    const flatRight = new THREE.Vector3(1, 0, 0)
    const spline = {
      originOffset,
      sampleLocal: (s: number) => ({ pos: pos.set(0, 0, s), tangent, flatRight }),
      getRebaseVersion: () => rebaseVersion,
      getFrameVersion: () => frameVersion
    }
    return {
      spline,
      setRebase: (r: number, f: number) => {
        rebaseVersion = r
        frameVersion = f
      }
    }
  }

  it('rescans and snaps when originOffset jumps while local cameraPos stays identical (dt > 0)', () => {
    const stub = makeStub()
    // Alpine wall near world origin (0, 0); flat plain beyond 5 km.
    const surface = {
      sampleTerrainHeight: (wx: number, wz: number) => (Math.hypot(wx, wz) < 5_000 ? 900 : 0)
    }
    const sys = new HorizonBandSystem(stub.spline, surface, sources, atmosphere())
    const cam = new THREE.Vector3(0, 5, 0)

    sys.update(0, cam, 1 / 60)
    const alpine = sys.ridgeForTest()
    expect(Math.max(...alpine.edge)).toBeGreaterThan(500)
    expect(alpine.relief).toBeGreaterThan(500)

    // Cross-continent jump: origin moves 10 km/10 km, local cameraPos stays (0, 5, 0), dt > 0.
    stub.spline.originOffset.set(10_000, 0, 10_000)
    sys.update(0, cam, 1 / 60)
    const plain = sys.ridgeForTest()
    expect(Math.max(...plain.edge)).toBe(0)
    expect(plain.relief).toBeLessThan(alpine.relief)
    sys.dispose()
  })

  it('rescans and snaps when rebaseVersion or frameVersion increments even with identical coords (dt > 0)', () => {
    const stub = makeStub()
    let terrainH = 900
    const surface = { sampleTerrainHeight: () => terrainH }
    const sys = new HorizonBandSystem(stub.spline, surface, sources, atmosphere())
    const cam = new THREE.Vector3(0, 5, 0)

    sys.update(0, cam, 1 / 60)
    const before = sys.ridgeForTest()
    expect(Math.max(...before.edge)).toBeGreaterThan(500)

    // Switch terrain & bump rebaseVersion/frameVersion while keeping local cameraPos, originOffset, and trainS identical.
    terrainH = 0
    stub.setRebase(2, 2)
    sys.update(0, cam, 1 / 60)
    const after = sys.ridgeForTest()
    expect(Math.max(...after.edge)).toBe(0)
    expect(after.relief).toBeLessThan(before.relief)
    sys.dispose()
  })

  it('rescans and snaps when trainS jumps across regions even with identical local cameraPos and origin (dt > 0)', () => {
    const stub = makeStub()
    let terrainH = 900
    const surface = { sampleTerrainHeight: () => terrainH }
    const sys = new HorizonBandSystem(stub.spline, surface, sources, atmosphere())
    const cam = new THREE.Vector3(0, 5, 0)

    sys.update(0, cam, 1 / 60)
    expect(Math.max(...sys.ridgeForTest().edge)).toBeGreaterThan(500)

    terrainH = 0
    sys.update(50_000, cam, 1 / 60)
    expect(Math.max(...sys.ridgeForTest().edge)).toBe(0)
    sys.dispose()
  })

  it('does not rescan on a pure floating-origin shift where world camera position is unchanged', () => {
    const stub = makeStub()
    let samples = 0
    const surface = {
      sampleTerrainHeight: () => {
        samples++
        return 0
      }
    }
    const sys = new HorizonBandSystem(stub.spline, surface, sources, atmosphere())
    const cam = new THREE.Vector3(500, 5, 0)

    sys.update(0, cam, 1 / 60)
    const afterFirst = samples
    expect(afterFirst).toBeGreaterThan(0)

    // Pure floating-origin shift: originOffset +500, local cam -500 -> identical world position (500, 5, 0).
    stub.spline.originOffset.set(500, 0, 0)
    cam.set(0, 5, 0)
    sys.update(0, cam, 1 / 60)
    expect(samples).toBe(afterFirst)
    sys.dispose()
  })
})


describe('city horizon from an elevated camera', () => {
  it('keeps each measured ridge at its true angle instead of lifting a flat wall into the aerial view', () => {
    const sourceEyeY = 24
    const ridgeY = 400
    for (const distanceM of [1500, 4600, 11000]) {
      const sourceRingY = (ridgeY - sourceEyeY) * CITY_RING_RADIUS_M / distanceM
      for (const eyeY of [24, 205, 920]) {
        const ringY = sourceEyeY + sourceRingY + cityRingEyeParallaxM(eyeY, sourceEyeY, distanceM)
        expect(Math.atan2(ringY - eyeY, CITY_RING_RADIUS_M)).toBeCloseTo(Math.atan2(ridgeY - eyeY, distanceM), 10)
      }
    }
  })
})
