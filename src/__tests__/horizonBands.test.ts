import { afterAll, describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { color, float, uniform } from 'three/tsl'
import { GLOBAL_LEGS, GLOBAL_STATION_COUNT, getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { HORIZON_BANDS, HORIZON_IMAGE_HEIGHT, HORIZON_IMAGE_WIDTH, SKYLINE_FADE_START_M, SKYLINE_FULL_M, horizonBandPaths, skylineWeightAt } from '../world/regions/HorizonCatalog'
import { horizonAssetPaths, regionAssetUrls } from '../world/regions/RegionAssetStreamer'
import { REGION_IDS, type RegionId } from '../world/regions/RegionSpec'
import { createAuditRig, settleAuditRig } from '../world/regions/RegionWorldAudit'
import {
  BAND_SKIRT_DEPTH_M,
  CITY_RING_ID,
  CITY_RING_RADIUS_M,
  CITY_RING_SKIRT_DEPTH_M,
  HorizonBandSystem,
  PROCEDURAL_RADIUS_M,
  PROCEDURAL_RING_ID,
  PROCEDURAL_SKIRT_DEPTH_M,
  REGIONAL_RADIUS_M,
  SKYLINE_RADIUS_M,
  cityRingClosed,
  curvatureDropM,
  scanRidgeColumn
} from '../world/regions/horizons/HorizonBandSystem'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { STATION_KIT_IDS, type StationKitPanorama } from '../world/stations/stationKits'
import { PANORAMA_GROUND_V, PANORAMA_HEIGHT, PANORAMA_MAX_ELEV_DEG, PANORAMA_WIDTH, stationPanoramaShapes } from '../world/stations/StationPanorama'
import type { StationKitData } from '../world/stations/StationKitGeometry'
import { stripAssetQuery } from '../core/assetVersion'

/** Issue #224: far horizon bands load with their region, fade by distance and stay off elsewhere. */

const hubS = getStationStopS(getStationIndexById('shanghai-hongqiao'))

function atmosphere() {
  return { fogColor: color('#c8d4dc'), fogFactor: float(0.95), fogDensity: uniform(0.0002), mist: uniform(0.2), night: uniform(0), light: uniform(new THREE.Color(1, 1, 1)) }
}

describe('horizon band catalog', () => {
  it('names every band file after its id and ships each one', () => {
    for (const b of HORIZON_BANDS) {
      const p = horizonBandPaths(b)
      expect(p.albedo).toBe(`/textures/horizons/${b.id}_albedo.webp`)
      expect(p.emissive).toBe(b.emissive ? `/textures/horizons/${b.id}_emissive.webp` : null)
    }
    expect(horizonAssetPaths('jiangnan').sort()).toEqual([
      '/textures/horizons/horizon-jiangnan-plain_albedo.webp',
      '/textures/horizons/skyline-shanghai_albedo.webp',
      '/textures/horizons/skyline-shanghai_emissive.webp'
    ])
    expect(horizonAssetPaths('alps').sort()).toEqual([
      '/textures/horizons/skyline-zurich_albedo.webp',
      '/textures/horizons/skyline-zurich_emissive.webp'
    ])
  })

  it('loads band textures only with the region that shows them', () => {
    for (const id of REGION_IDS) {
      const horizon = regionAssetUrls(id).map(stripAssetQuery).filter((u) => u.startsWith('/textures/horizons/'))
      expect(horizon.length > 0, id).toBe(HORIZON_BANDS.some((b) => b.region === id))
    }
  })

  it('fades a skyline in from 30 km and holds full weight inside 15 km', () => {
    expect(skylineWeightAt(SKYLINE_FADE_START_M + 1)).toBe(0)
    expect(skylineWeightAt(-SKYLINE_FADE_START_M)).toBe(0)
    expect(skylineWeightAt(SKYLINE_FULL_M)).toBe(1)
    expect(skylineWeightAt(0)).toBe(1)
    expect(skylineWeightAt(-3000)).toBe(1)
    const mid = skylineWeightAt((SKYLINE_FADE_START_M + SKYLINE_FULL_M) / 2)
    expect(mid).toBeCloseTo(0.5, 5)
    let prev = 0
    for (let d = SKYLINE_FADE_START_M; d >= SKYLINE_FULL_M; d -= 500) {
      const w = skylineWeightAt(d)
      expect(w).toBeGreaterThanOrEqual(prev)
      prev = w
    }
  })
})

describe('horizon band optics', () => {
  it('sinks a far skyline by Earth curvature less standard refraction (k = 0.13)', () => {
    expect(curvatureDropM(0)).toBe(0)
    expect(curvatureDropM(3000)).toBeCloseTo(0.61, 2)
    expect(curvatureDropM(15_000)).toBeCloseTo(15.4, 1)
    expect(curvatureDropM(30_000)).toBeCloseTo(61.5, 1)
  })
})

describe('horizon band system', () => {
  const rig = createAuditRig()
  afterAll(() => rig.dispose())
  const textures = new Map<string, THREE.Texture>()
  let ready = new Set<RegionId>(['jiangnan'])
  const sources = {
    texture: (path: string) => {
      const key = stripAssetQuery(path)
      if (!textures.has(key)) textures.set(key, new THREE.Texture())
      return textures.get(key)!
    },
    isRegionReady: (id: RegionId) => ready.has(id)
  }
  const sys = new HorizonBandSystem(rig.spline, rig.surface, sources, atmosphere())
  const stat = (id: string) => sys.getStats().find((b) => b.id === id)!
  const mesh = (id: string) => sys.group.getObjectByName(`HorizonBand_${id}`) as THREE.Mesh
  const cameraAt = (s: number) => rig.spline.sampleLocal(s).pos.clone().add(new THREE.Vector3(0, 4, 0))

  it('shows the plain ring and aims the Shanghai arc out of the left window on the approach', () => {
    const s = hubS - 1500
    settleAuditRig(rig, s)
    const cam = cameraAt(s)
    sys.update(s, cam, 1 / 45)
    expect(stat('horizon-jiangnan-plain')).toMatchObject({ bound: true, weight: 1, arcDeg: 360 })
    const sky = stat('skyline-shanghai')
    expect(sky.bound).toBe(true)
    expect(sky.weight).toBe(1)
    expect(sky.arcDeg).toBeGreaterThanOrEqual(26)
    expect(sky.arcDeg).toBeLessThanOrEqual(60)
    expect(sky.distM).toBeGreaterThan(2000)
    expect(sky.distM).toBeLessThan(4500)
    const smp = rig.spline.sampleLocal(s)
    const dir = new THREE.Vector3(Math.sin(THREE.MathUtils.degToRad(sky.bearingDeg)), 0, Math.cos(THREE.MathUtils.degToRad(sky.bearingDeg)))
    expect(dir.dot(smp.flatLeft)).toBeGreaterThan(0.6)
    expect(dir.dot(smp.tangent)).toBeGreaterThan(0)
    expect(mesh('skyline-shanghai').visible).toBe(true)
    expect(mesh('skyline-shanghai').position.x).toBeCloseTo(cam.x, 6)
    expect(SKYLINE_RADIUS_M).toBeGreaterThan(2000)
  })

  it('draws no shadows and stays a few hundred triangles per band', () => {
    for (const b of HORIZON_BANDS) {
      const m = mesh(b.id)
      expect(m.castShadow).toBe(false)
      expect(m.geometry.index!.count / 3).toBeLessThanOrEqual(200)
    }
  })

  it('fades the skyline out far from the hub and hides every band whose region is not loaded', () => {
    const far = hubS - 60_000
    settleAuditRig(rig, far)
    sys.update(far, cameraAt(far), 1 / 45)
    expect(stat('skyline-shanghai').weight).toBe(0)
    expect(stat('horizon-jiangnan-plain').weight).toBe(1)
    const outside = GLOBAL_LEGS.find((l) => l.toStationId === 'zurich-hb')!.startS
    settleAuditRig(rig, outside)
    for (let i = 0; i < 5; i++) sys.update(outside, cameraAt(outside), 1 / 45)
    for (const b of HORIZON_BANDS) expect(mesh(b.id).visible, b.id).toBe(false)
  })

  it('aims the Zurich arc out of the right window at true height as the train leaves Zurich HB', () => {
    ready = new Set<RegionId>(['jiangnan', 'alps'])
    const s = getStationStopS(getStationIndexById('zurich-hb'))
    settleAuditRig(rig, s)
    const cam = cameraAt(s)
    sys.update(s, cam, 1 / 45)
    const sky = stat('skyline-zurich')
    expect(sky).toMatchObject({ bound: true, weight: 1 })
    const trueHeightDeg = THREE.MathUtils.radToDeg(Math.atan(150 / sky.distM))
    expect(sky.arcDeg * (HORIZON_IMAGE_HEIGHT / HORIZON_IMAGE_WIDTH)).toBeCloseTo(trueHeightDeg, 0)
    const smp = rig.spline.sampleLocal(s)
    const dir = new THREE.Vector3(Math.sin(THREE.MathUtils.degToRad(sky.bearingDeg)), 0, Math.cos(THREE.MathUtils.degToRad(sky.bearingDeg)))
    expect(dir.dot(smp.flatLeft)).toBeLessThan(-0.6)
    expect(mesh('skyline-zurich').visible).toBe(true)
    expect(stat('skyline-shanghai').weight).toBe(0)
    ready = new Set<RegionId>(['jiangnan'])
  })

  it('lets go of its textures the moment the region assets are released', () => {
    const s = hubS - 1500
    settleAuditRig(rig, s)
    sys.update(s, cameraAt(s), 1 / 45)
    expect(stat('skyline-shanghai').bound).toBe(true)
    ready = new Set()
    sys.update(s, cameraAt(s), 1 / 45)
    for (const b of HORIZON_BANDS) {
      expect(stat(b.id).bound).toBe(false)
      expect(mesh(b.id).visible).toBe(false)
    }
    sys.dispose()
  }, 60_000)
})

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
  const STATIONS_PER_TEST = 24
  const batches: { loaded: boolean; first: number; last: number }[] = []
  for (const loaded of [true, false])
    for (let first = 1; first <= GLOBAL_STATION_COUNT; first += STATIONS_PER_TEST)
      batches.push({ loaded, first, last: Math.min(GLOBAL_STATION_COUNT, first + STATIONS_PER_TEST - 1) })

  it.each(batches)('gives every bearing a full ring at stations $first-$last and mid-leg, region assets loaded: $loaded', ({ loaded, first, last }) => {
    ready = loaded ? new Set<RegionId>(REGION_IDS) : new Set<RegionId>()
    for (let i = first; i <= last; i++) {
      const stop = getStationStopS(i)
      for (const s of [stop, stop + GLOBAL_LEGS[i - 1].lengthM / 2]) {
        cam.set(0, 0, s)
        sys.update(s, cam, 0)
        expect(sys.ringCoverage(), `station ${i} s ${Math.round(s)} assets ${loaded}`).toBeGreaterThan(0.999)
      }
    }
  }, 60_000)

  it('scans real UnifiedWorldSurface ridges and keeps full ring coverage across representative biomes', () => {
    ready = new Set<RegionId>(REGION_IDS)
    const realSys = new HorizonBandSystem(rig.spline, rig.surface, sources, atmosphere())
    try {
      // Representative biomes: Alps, Steppe, Coast, Canyon, Jiangnan, Hokkaido.
      const sampleStations = [
        'innsbruck-hbf',
        'shalkar',
        'seattle-king-street',
        'glenwood-springs',
        'shanghai-hongqiao',
        'sapporo-station'
      ] as const
      for (const id of sampleStations) {
        const idx = getStationIndexById(id)
        const s = getStationStopS(idx) + GLOBAL_LEGS[idx - 1].lengthM / 2
        rig.spline.rebaseToS(s)
        cam.copy(rig.spline.sampleLocal(s).pos)
        realSys.update(s, cam, 0)
        expect(realSys.ringCoverage(), `${id} mid-leg`).toBeGreaterThan(0.999)
        const ridge = realSys.ridgeForTest()
        expect(ridge.edge.length, id).toBe(ridge.columns)
        expect(Number.isFinite(ridge.relief), id).toBe(true)
        expect(ridge.relief, id).toBeGreaterThanOrEqual(0)
      }
    } finally {
      realSys.dispose()
    }
  }, 30_000)

  it('keeps the procedural ring visible, shadowless and under 200 triangles', () => {
    const ring = sys.group.getObjectByName(`HorizonBand_${PROCEDURAL_RING_ID}`) as THREE.Mesh
    expect(ring.visible).toBe(true)
    expect(ring.castShadow).toBe(false)
    expect(ring.geometry.index!.count / 3).toBeLessThanOrEqual(200)
  }, 60_000)

  it('never calls WGSL smoothstep with inverted (high, low) edges in ProceduralRing', () => {
    const src = readFileSync(resolve('src/world/regions/horizons/HorizonBandSystem.ts'), 'utf8')
    expect(src).not.toMatch(/smoothstep\(\s*(?:near|far)Line\.add\(aa\)\s*,\s*(?:near|far)Line\.sub\(aa\)/)
    expect(src).toMatch(/float\(1\)\.sub\(smoothstep\(nearLine\.sub\(aa\),\s*nearLine\.add\(aa\),\s*y\)\)/)
    expect(src).toMatch(/float\(1\)\.sub\(smoothstep\(farLine\.sub\(aa\),\s*farLine\.add\(aa\),\s*y\)\)/)
  })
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

  it('closes the ring round every station kit: city or hills in every column, buildings in most of them', () => {
    for (const id of STATION_KIT_IDS) {
      const kit = JSON.parse(readFileSync(resolve('public/stations', `${id}.json`), 'utf8')) as StationKitData
      const p = panoramaOf(id)
      expect(cityRingClosed(p), id).toBe(true)
      const smp = rig.spline.sampleLocal(p.stopS)
      const fl = Math.hypot(smp.tangent.x, smp.tangent.z) || 1
      const data = stationPanoramaShapes(kit, { fx: smp.tangent.x / fl, fz: smp.tangent.z / fl, lx: smp.flatLeft.x, lz: smp.flatLeft.z, travelBearingDeg: kit.travelBearingDeg })
      const covered = new Uint8Array(PANORAMA_WIDTH)
      for (const sh of data.shapes) for (let x = Math.floor(sh.c0); x <= Math.ceil(sh.c1); x++) covered[((x % PANORAMA_WIDTH) + PANORAMA_WIDTH) % PANORAMA_WIDTH] = 1
      const minBuildingShare = kit.b.length < 500 ? 0.01 : 0.5 // rural plateau stops (e.g. yozgat: 270 B) close the ring with hills
      expect(covered.reduce((a, b) => a + b, 0) / PANORAMA_WIDTH, id).toBeGreaterThan(minBuildingShare)
    }
    expect(cityRingClosed({ ...panoramaOf(STATION_KIT_IDS[0]), profile: new Float32Array(PANORAMA_WIDTH) })).toBe(false)
  })

  it('keeps the far hills ring on every bearing an open city ring leaves empty', () => {
    const open = { ...panoramaOf(STATION_KIT_IDS[0]), profile: new Float32Array(PANORAMA_WIDTH).fill(4) }
    open.profile.fill(0, 0, PANORAMA_WIDTH >> 1)
    expect(cityRingClosed(open)).toBe(false)
    const sources = { texture: () => null, isRegionReady: () => true, cityPanorama: () => open }
    const sys = new HorizonBandSystem(rig.spline, rig.surface, sources, atmosphere())
    const cam = rig.spline.sampleLocal(open.stopS).pos.clone()
    for (let i = 0; i < 30; i++) sys.update(open.stopS, cam, 0.5)
    expect(sys.ringCoverage()).toBeGreaterThan(0.999)
    sys.dispose()
  })

  it('has station data behind every city skyline arc except the listed pending hubs', () => {
    const hubs = HORIZON_BANDS.flatMap((b) => (b.kind === 'skyline' ? [b.hubStationId] : []))
    expect(hubs.filter((id) => !STATION_KIT_IDS.includes(id))).toEqual(['shanghai-hongqiao'])
  })

  it('fades the whole ring in over time as the train enters its range and out as it leaves', () => {
    const p = panoramaOf('zurich-hb')
    const sys = new HorizonBandSystem(rig.spline, rig.surface, { texture: () => null, isRegionReady: () => false, cityPanorama: () => p }, atmosphere())
    const stat = () => sys.getStats().find((b) => b.id === CITY_RING_ID)!
    const cam = rig.spline.sampleLocal(p.stopS).pos.clone()
    sys.update(p.stopS - 20_000, cam, 1 / 45)
    expect(stat().weight).toBe(0)
    let prev = 0
    for (let i = 0; i < 45; i++) {
      sys.update(p.stopS, cam, 1 / 45)
      expect(stat().weight - prev).toBeLessThan(0.02)
      prev = stat().weight
    }
    expect(prev).toBeGreaterThan(0.4)
    for (let i = 0; i < 90; i++) sys.update(p.stopS, cam, 1 / 45)
    expect(stat()).toMatchObject({ bound: true, weight: 1, arcDeg: 360 })
    for (let i = 0; i < 200; i++) sys.update(p.stopS + 20_000, cam, 1 / 45)
    expect(stat().weight).toBe(0)
    sys.dispose()
  })
})

describe('far hills ring against the real terrain edge', () => {
  const rig = createAuditRig()
  afterAll(() => rig.dispose())
  const sources = { texture: () => null, isRegionReady: () => false }
  const mountainsWest = {
    sampleTerrainHeight: (wx: number, wz: number) => rig.spline.originOffset.y + (wx - rig.spline.originOffset.x < -1800 ? 420 + 160 * Math.sin(wz / 700) : 0)
  }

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
      expect(ring, `bearing ${(a * 180 / Math.PI).toFixed(1)}`).toBeGreaterThanOrEqual(real * 0.9)
    }
    expect(sys.ringCoverage()).toBeGreaterThan(0.999)
    sys.dispose()
  })

  it('raises hills on the flat half to match the mountains on the other half', () => {
    const cam = new THREE.Vector3()
    const sys = new HorizonBandSystem(rig.spline, mountainsWest, sources, atmosphere())
    sys.update(getStationStopS(1) + 20_000, cam, 0)
    const { edge, relief, columns } = sys.ridgeForTest()
    const west = Array.from(edge).filter((_, i) => Math.sin((i / columns) * Math.PI * 2) < -0.7)
    const east = Array.from(edge).filter((_, i) => Math.sin((i / columns) * Math.PI * 2) > 0.7)
    expect(Math.min(...west)).toBeGreaterThan(400)
    expect(Math.max(...east)).toBeLessThan(15)
    expect(relief).toBeGreaterThan(0.5 * Math.min(...west))
    sys.dispose()
  })
})

describe('2.5D horizon single-sided inward winding, placeholders & deep skirts', () => {
  const rig = createAuditRig()
  afterAll(() => rig.dispose())
  const sources = { texture: () => null, isRegionReady: () => false }

  function verifyInwardFrontNormals(mesh: THREE.Mesh, vertexWorldPos: (t: number, row: number) => THREE.Vector3): void {
    const mat = mesh.material as THREE.Material
    expect(mat.side, `${mesh.name} must be single-sided FrontSide`).toBe(THREE.FrontSide)
    expect(mat.side, `${mesh.name} must never use DoubleSide`).not.toBe(THREE.DoubleSide)
    const posAttr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const idx = mesh.geometry.getIndex()!
    expect(idx.count).toBeGreaterThan(0)
    const e1 = new THREE.Vector3()
    const e2 = new THREE.Vector3()
    const normal = new THREE.Vector3()
    const toCam = new THREE.Vector3()
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i)
      const b = idx.getX(i + 1)
      const c = idx.getX(i + 2)
      const p0 = vertexWorldPos(posAttr.getX(a), posAttr.getY(a))
      const p1 = vertexWorldPos(posAttr.getX(b), posAttr.getY(b))
      const p2 = vertexWorldPos(posAttr.getX(c), posAttr.getY(c))
      e1.subVectors(p1, p0)
      e2.subVectors(p2, p0)
      normal.crossVectors(e1, e2)
      // Camera is at cylinder axis (0, y, 0); inward horizontal vector from triangle centroid is (-cx, 0, -cz).
      const cx = (p0.x + p1.x + p2.x) / 3
      const cz = (p0.z + p1.z + p2.z) / 3
      toCam.set(-cx, 0, -cz)
      expect(normal.dot(toCam), `${mesh.name} tri ${i / 3} normal must face inward toward camera`).toBeGreaterThan(0)
    }
  }

  it('uses single-sided FrontSide with inward-facing triangle normals on ProceduralRing, Band and CityRing', () => {
    const sys = new HorizonBandSystem(rig.spline, rig.surface, sources, atmosphere())
    try {
      const proc = sys.group.getObjectByName(`HorizonBand_${PROCEDURAL_RING_ID}`) as THREE.Mesh
      verifyInwardFrontNormals(proc, (t, row) => {
        const ang = t * Math.PI * 2
        const y = (1 - row) * (300 + PROCEDURAL_SKIRT_DEPTH_M) - PROCEDURAL_SKIRT_DEPTH_M
        return new THREE.Vector3(Math.sin(ang) * PROCEDURAL_RADIUS_M, y, Math.cos(ang) * PROCEDURAL_RADIUS_M)
      })

      const city = sys.group.getObjectByName(`HorizonBand_${CITY_RING_ID}`) as THREE.Mesh
      verifyInwardFrontNormals(city, (t, row) => {
        const ang = t * Math.PI * 2
        const y = (0.875 - row) * 1800
        return new THREE.Vector3(Math.sin(ang) * CITY_RING_RADIUS_M, y, Math.cos(ang) * CITY_RING_RADIUS_M)
      })

      for (const spec of HORIZON_BANDS) {
        const bandMesh = sys.group.getObjectByName(`HorizonBand_${spec.id}`) as THREE.Mesh
        const radius = spec.kind === 'regional' ? REGIONAL_RADIUS_M : SKYLINE_RADIUS_M
        const arc = spec.kind === 'regional' ? Math.PI * 2 : THREE.MathUtils.degToRad(50)
        const bearing = 0.7
        verifyInwardFrontNormals(bandMesh, (t, row) => {
          const ang = bearing - (t - 0.5) * arc
          const yTop = spec.groundV * 1000
          const yBot = Math.min((spec.groundV - 1) * 1000, -BAND_SKIRT_DEPTH_M)
          const y = yTop + (yBot - yTop) * row
          return new THREE.Vector3(Math.sin(ang) * radius, y, Math.cos(ang) * radius)
        })
      }
    } finally {
      sys.dispose()
    }
  })

  it('gives every emissive Band distinct albedo and emissive placeholder Textures for WebGPU binding safety', () => {
    const sys = new HorizonBandSystem(rig.spline, rig.surface, sources, atmosphere())
    try {
      const placeholders = sys.placeholderTexturesForTest()
      const emissiveBands = placeholders.filter((p) => p.emissive !== null)
      expect(emissiveBands.length).toBeGreaterThan(0)
      for (const p of emissiveBands) {
        expect(p.albedo, `${p.id} must have a placeholder albedo texture`).toBeInstanceOf(THREE.Texture)
        expect(p.emissive, `${p.id} must have a placeholder emissive texture`).toBeInstanceOf(THREE.Texture)
        expect(p.albedo, `${p.id} must not share one placeholder Texture between albedo and emissive`).not.toBe(p.emissive)
      }
    } finally {
      sys.dispose()
    }
  })

  it('anchors deep base skirts (>= 100 m below baseY) and enforces strictly ascending WGSL smoothstep edges', () => {
    expect(BAND_SKIRT_DEPTH_M).toBeGreaterThanOrEqual(100)
    expect(PROCEDURAL_SKIRT_DEPTH_M).toBeGreaterThanOrEqual(100)
    expect(CITY_RING_SKIRT_DEPTH_M).toBeGreaterThanOrEqual(100)

    const src = readFileSync(resolve('src/world/regions/horizons/HorizonBandSystem.ts'), 'utf8')
    // No DoubleSide anywhere in HorizonBandSystem
    expect(src).not.toMatch(/THREE\.DoubleSide/)
    // Single-pass haze (never enables scene fog alongside custom haze)
    expect(src).not.toMatch(/fog:\s*true/)
    // Verify all numeric-literal smoothstep(a, b, ...) calls have strictly ascending a < b
    const numericSmoothsteps = [...src.matchAll(/smoothstep\(\s*(?:float\()?\s*(-?\d+(?:\.\d+)?)\s*\)?\s*,\s*(?:float\()?\s*(-?\d+(?:\.\d+)?)\s*\)?\s*,/g)]
    expect(numericSmoothsteps.length).toBeGreaterThan(8)
    for (const m of numericSmoothsteps) {
      const low = Number(m[1])
      const high = Number(m[2])
      expect(low, `smoothstep(${low}, ${high}, ...) must have low < high`).toBeLessThan(high)
    }
  })
})
