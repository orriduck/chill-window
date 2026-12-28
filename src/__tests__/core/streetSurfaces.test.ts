import * as THREE from 'three/webgpu'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { TREE_ROW_STEP_M, derive, interpolateTreeRow } from '../../../tools/station-refs/lib/derive.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { GREEN_CLASS_CODES, buildKit, computeGardenCover, keepAdded } from '../../../tools/station-refs/lib/kit.mjs'
import {
  FOOTWAY_LIFT_M,
  FOOTWAY_WIDTH_M,
  GREEN_CLASS_PITCH,
  GREEN_CLASS_PLAYGROUND,
  LOT_ASPHALT,
  PARKING_LOT_LIFT_M,
  PAVING,
  PITCH_TURF,
  PITCH_TURF_LIFT_M,
  PLAYGROUND_TURF,
  ROAD_LIFT_M,
  STREET_TREE_SYNTH_MAX_OSM,
  SURF_PLAIN,
  accToGeometry,
  buildFootways,
  buildRoads,
  buildSurfacePads,
  collectStreetTrees,
  extractParkingLotCars,
  groundClasses,
  kitWater,
  newAcc,
  synthesizeVergeStreetTrees,
  type KitExclusion,
  type KitPlacer,
  type StationKitData
} from '../../world/stations/StationKitGeometry'

function drain(g: Generator<void, void, void>): void {
  while (!g.next().done) {
    // run to completion
  }
}

const flatPlacer: KitPlacer = {
  fx: 0,
  fz: 1,
  lx: 1,
  lz: 0,
  track: (x, z) => [z, x],
  ground: () => ({ low: 0, mid: 0, high: 0 }),
  line: (a) => ({ x: 0, z: a, lx: 1, lz: 0, y: 0 })
}

const emptyEx: KitExclusion = {
  trackMinLeft: -8,
  trackMaxLeft: 8,
  trackEndAlong: Infinity,
  boxes: [{ along0: -120, along1: 30, left0: -12, left1: 12 }],
  rails: [{ along0: -1000, along1: 1000, left: 0 }],
  ballast: [{ along0: -1000, along1: 1000, left0: -5, left1: 5 }]
}

/** Build a closed rectangular OSM polygon centred at (eastM, northM) relative to origin (lat0, lon0). */
function rectPolygon(lat0: number, lon0: number, eastM: number, northM: number, wM: number, hM: number): number[][][][] {
  const mPerDegLat = 111_320
  const mPerDegLon = mPerDegLat * Math.cos((lat0 * Math.PI) / 180)
  const pt = (e: number, n: number) => [lon0 + e / mPerDegLon, lat0 + n / mPerDegLat]
  const hw = wM / 2, hh = hM / 2
  const ring = [
    pt(eastM - hw, northM - hh),
    pt(eastM + hw, northM - hh),
    pt(eastM + hw, northM + hh),
    pt(eastM - hw, northM + hh),
    pt(eastM - hw, northM - hh)
  ]
  return [[ring]]
}

function lineCoords(lat0: number, lon0: number, ptsEN: [number, number][]): number[][] {
  const mPerDegLat = 111_320
  const mPerDegLon = mPerDegLat * Math.cos((lat0 * Math.PI) / 180)
  return ptsEN.map(([e, n]) => [lon0 + e / mPerDegLon, lat0 + n / mPerDegLat])
}

describe('derive.mjs & kit.mjs street-level OSM surface extraction', () => {
  it('interpolates natural=tree_row polylines at ~10 m intervals', () => {
    expect(TREE_ROW_STEP_M).toBe(10)
    const pts = interpolateTreeRow([[0, 0], [50, 0]], 10)
    expect(pts).toHaveLength(6)
    expect(pts[0]).toEqual([0, 0])
    expect(pts[3]).toEqual([30, 0])
    expect(pts[5]).toEqual([50, 0])

    const bent = interpolateTreeRow([[0, 0], [15, 0], [15, 20]], 10)
    expect(bent.length).toBeGreaterThanOrEqual(4)
    expect(bent.at(-1)).toEqual([15, 20])
  })

  it('extracts parking (>=120 m², <=1.2 km), footways (<=500 m), Ring A green (>=150 m²) with pitch/playground tags, tree_row spacing, and residential gardenCover', () => {
    const lat0 = 40.2
    const lon0 = -100.62
    const elements = [
      // Main rail along east-west for travelAxis
      { type: 'way', id: 1, tags: { railway: 'rail', usage: 'main' }, line: lineCoords(lat0, lon0, [[-400, 0], [400, 0]]) },
      // Residential landuse (~50% of 2 km circle) so gardenCover auto-computes
      { type: 'way', id: 2, tags: { landuse: 'residential' }, polygons: rectPolygon(lat0, lon0, 0, 600, 2600, 1400) },
      // Valid surface parking: 30m x 20m = 600 m² at 120 m -> KEPT
      { type: 'way', id: 10, tags: { amenity: 'parking', parking: 'surface' }, polygons: rectPolygon(lat0, lon0, 80, 120, 30, 20) },
      // Too small parking: 10m x 10m = 100 m² (< 120 m²) -> SKIPPED
      { type: 'way', id: 11, tags: { amenity: 'parking' }, polygons: rectPolygon(lat0, lon0, 150, 120, 10, 10) },
      // Underground parking: 40m x 40m -> SKIPPED
      { type: 'way', id: 12, tags: { amenity: 'parking', parking: 'underground' }, polygons: rectPolygon(lat0, lon0, -80, 120, 40, 40) },
      // Far parking: 40m x 40m at 1400 m (> 1.2 km) -> SKIPPED
      { type: 'way', id: 13, tags: { amenity: 'parking' }, polygons: rectPolygon(lat0, lon0, 0, 1400, 40, 40) },
      // Valid Ring A footway sidewalk (80 m long, inside 500 m) -> KEPT
      { type: 'way', id: 20, tags: { highway: 'footway', footway: 'sidewalk' }, line: lineCoords(lat0, lon0, [[40, 60], [120, 60]]) },
      // Crosswalk footway=crossing -> SKIPPED
      { type: 'way', id: 21, tags: { highway: 'footway', footway: 'crossing' }, line: lineCoords(lat0, lon0, [[40, 80], [52, 80]]) },
      // Far footway (> 500 m) -> SKIPPED
      { type: 'way', id: 22, tags: { highway: 'footway' }, line: lineCoords(lat0, lon0, [[600, 600], [680, 600]]) },
      // Ring A small playground: 14m x 14m = 196 m² (>= 150 m², < 400 m²) -> KEPT with cls='playground'
      { type: 'way', id: 30, tags: { leisure: 'playground' }, polygons: rectPolygon(lat0, lon0, -100, 180, 14, 14) },
      // Ring A pitch: 30m x 20m = 600 m² -> KEPT with cls='pitch'
      { type: 'way', id: 31, tags: { leisure: 'pitch' }, polygons: rectPolygon(lat0, lon0, -180, 180, 30, 20) },
      // Ring B small playground: 14m x 14m = 196 m² at 700 m (< 400 m² outside Ring A) -> SKIPPED
      { type: 'way', id: 32, tags: { leisure: 'playground' }, polygons: rectPolygon(lat0, lon0, 0, 700, 14, 14) },
      // Tree row: 50 m long straight 2-point way -> interpolated to ~6 trees (~10 m spacing)
      { type: 'way', id: 40, tags: { natural: 'tree_row' }, line: lineCoords(lat0, lon0, [[20, 160], [70, 160]]) }
    ]

    const st = { id: 'test-town', name: 'Test Town', lat: lat0, lon: lon0, bearingFromPrevDeg: 90, bearingToNextDeg: 90, platformSide: 'right' }
    const resolved = { lat: lat0, lon: lon0, method: 'override', offsetFromTableM: 0, axis: { bearingDeg: 90, source: 'test', routeBearingDeg: 90 } }
    const res = derive(st, resolved, { raw: { center: { lat: lat0, lon: lon0 }, endpoint: 'test', osmBase: '2026-12-27', fetchedAt: '2026-12-27', elements }, full: true })

    expect(res.data.parking).toHaveLength(1)
    expect(res.data.parking[0].id).toBe('way/10')
    expect(res.data.footways).toHaveLength(1)
    expect(res.data.footways[0].id).toBe('way/20')
    expect(res.data.green.map((g: { id: string; cls: string }) => [g.id, g.cls])).toEqual([
      ['way/30', 'playground'],
      ['way/31', 'pitch']
    ])
    expect(res.data.trees.length).toBeGreaterThanOrEqual(6)

    const kit = buildKit(res.data, null, null, null, null)
    expect(GREEN_CLASS_CODES).toEqual(['park', 'pitch', 'playground'])
    expect(kit.parking).toHaveLength(1)
    expect(kit.footways).toHaveLength(1)
    expect(kit.green).toHaveLength(2)
    expect(kit.greenClasses).toEqual([GREEN_CLASS_PLAYGROUND, GREEN_CLASS_PITCH])
    expect(kit.trees.length / 2).toBeGreaterThanOrEqual(6)
    expect(kit.gardenCover).toBeGreaterThanOrEqual(0.2)
    expect(kit.gardenCover).toBeLessThanOrEqual(0.28)
  })

  it('auto-computes gardenCover only for residential towns while keeping dense cores and explicit overrides untouched', () => {
    expect(computeGardenCover({ landuseMixPct: { residential: 29.7 }, buildingCoverPct: 7.3 })).toBe(0.23)
    expect(computeGardenCover({ landuseMixPct: { residential: 50.3 }, buildingCoverPct: 13.0 })).toBe(0.28)
    // Dense cores (boston-south, zurich-hb) stay undefined
    expect(computeGardenCover({ landuseMixPct: { residential: 2.3 }, buildingCoverPct: 28.5 })).toBeUndefined()
    expect(computeGardenCover({ landuseMixPct: { residential: 59.1 }, buildingCoverPct: 26.8 })).toBeUndefined()
    expect(computeGardenCover({ landuseMixPct: { residential: 12.0 }, buildingCoverPct: 10.0 })).toBeUndefined()
    // Explicit override preserved by keepAdded()
    const kit = keepAdded({ gardenCover: 0.23 }, { gardenCover: 0.35 })
    expect(kit.gardenCover).toBe(0.35)
  })
})

describe('StationKitGeometry parking priority, footways, pitch/playground accents & verge street trees', () => {
  it('prioritizes kit.parking in groundClasses, disables LOT_SHARE hash fallback when parking is present, and drives extractParkingLotCars', () => {
    // 40 m x 40 m parking lot centred at a=100m, l=100m (low residential cover)
    const lotRing = [800, 800, 1200, 800, 1200, 1200, 800, 1200]
    // Dense downtown building at a=220m, l=220m (cell 5,5)
    const denseBld = [120, 0, -1, 0, 0, 2000, 2000, 2650, 2000, 2650, 2650, 2000, 2650]
    const pitchRing = [200, 1400, 600, 1400, 600, 1800, 200, 1800]
    const playgroundRing = [700, 1400, 900, 1400, 900, 1600, 700, 1600]

    const kitWithParking = {
      id: 'mccook',
      green: [pitchRing, playgroundRing],
      greenClasses: [GREEN_CLASS_PITCH, GREEN_CLASS_PLAYGROUND],
      parking: [lotRing],
      a: [denseBld]
    }
    const classWith = groundClasses(kitWithParking, () => true)
    // Inside OSM parking lot -> LOT_ASPHALT even with 0% building cover
    expect(classWith(100, 100, 2, 2)).toBe(LOT_ASPHALT)
    // Pitch & playground return subtle turf palettes when laid
    expect(classWith(40, 160, 1, 4)).toBe(PITCH_TURF)
    expect(classWith(80, 150, 2, 3)).toBe(PLAYGROUND_TURF)
    // Dense built-up cells NEVER get random LOT_SHARE asphalt when kit.parking is present
    for (let i = 0; i < 12; i++) {
      for (let j = 0; j < 12; j++) {
        const a = (i + 0.5) * 40, l = (j + 0.5) * 40
        if (a >= 80 && a <= 120 && l >= 80 && l <= 120) continue
        const cls = groundClasses({ id: 'mccook', green: [], parking: [lotRing], a: [] })(a, l, i, j)
        expect(cls).toBe(PAVING)
      }
    }

    // Fallback: when kit.parking is empty, LOT_SHARE hash still produces a mix of LOT_ASPHALT and PAVING
    let sawLot = false, sawPaving = false
    const classFallback = groundClasses({ id: 'zurich-hb', green: [], a: [] })
    for (let i = 0; i < 12; i++) {
      for (let j = 0; j < 12; j++) {
        const cls = classFallback((i + 0.5) * 40, (j + 0.5) * 40, i, j)
        if (cls === LOT_ASPHALT) sawLot = true
        if (cls === PAVING) sawPaving = true
      }
    }
    expect(sawLot).toBe(true)
    expect(sawPaving).toBe(true)

    // buildSurfacePads emits exact triangulated LOT_ASPHALT (driving extractParkingLotCars) + pitch/playground turf accents (no parked cars)
    const padAcc = newAcc()
    drain(buildSurfacePads(kitWithParking, flatPlacer, emptyEx, padAcc, kitWater({} as StationKitData)))
    expect(padAcc.idx.length).toBeGreaterThan(0)

    let lotVerts = 0, pitchTurfVerts = 0
    for (let i = 0; i < padAcc.pos.length / 3; i++) {
      const r = padAcc.tint[i * 4], g = padAcc.tint[i * 4 + 1], b = padAcc.tint[i * 4 + 2]
      const y = padAcc.pos[i * 3 + 1]
      if (g - r > 0.04 && g - b > 0.14) {
        pitchTurfVerts++
        expect(y).toBeCloseTo(PITCH_TURF_LIFT_M, 3)
      } else {
        lotVerts++
        expect(y).toBeCloseTo(PARKING_LOT_LIFT_M, 3)
      }
    }
    expect(lotVerts).toBeGreaterThan(0)
    expect(pitchTurfVerts).toBeGreaterThan(0)

    // extractParkingLotCars automatically parks cars inside the OSM parking polygon, and 0 cars on the pitch/playground
    const geom = accToGeometry(padAcc)
    const mesh = new THREE.Mesh(geom)
    const parked = extractParkingLotCars({
      roadMeshes: [{ mesh, matrix: new THREE.Matrix4() }],
      buildingMeshes: [],
      ringBPlacements: [],
      waters: [],
      existingPropPositions: [],
      placer: flatPlacer,
      ex: emptyEx,
      worldAnchorBaseX: 0,
      worldAnchorBaseZ: 0
    })
    geom.dispose()
    const allCars = [...parked.cars, ...parked.suvs, ...parked.trucks]
    expect(allCars.length / 4).toBeGreaterThan(3)
    for (let i = 0; i < allCars.length; i += 4) {
      const x = allCars[i], z = allCars[i + 2] // flatPlacer maps x = left, z = along
      expect(x).toBeGreaterThanOrEqual(79)
      expect(x).toBeLessThanOrEqual(121)
      expect(z).toBeGreaterThanOrEqual(79)
      expect(z).toBeLessThanOrEqual(121)
    }

    // Empty kit emits 0 triangles (preserves untouched stations like boston-south)
    const emptyAcc = newAcc()
    drain(buildSurfacePads({ green: [] }, flatPlacer, emptyEx, emptyAcc))
    expect(emptyAcc.idx.length).toBe(0)
  })

  it('emits subtle 1.6 m raised concrete footway ribbons in Ring A clear of roads and rails', () => {
    expect(FOOTWAY_WIDTH_M).toBe(1.6)
    expect(FOOTWAY_LIFT_M).toBeLessThan(ROAD_LIFT_M)
    const kit = {
      roads: [[6, 0, 35, 0, 800, 1000, 800]],
      footways: [[200, 1000, 800, 1000]], // 60 m sidewalk parallel to road at l = 100 m
      rails: [],
      water: []
    } as unknown as StationKitData

    const acc = newAcc()
    drain(buildFootways(kit, flatPlacer, emptyEx, acc, kitWater(kit)))
    expect(acc.idx.length).toBeGreaterThan(20)

    let topVerts = 0, skirtVerts = 0
    let minX = Infinity, maxX = -Infinity
    for (let i = 0; i < acc.pos.length / 3; i++) {
      const code = Math.round(acc.tint[i * 4 + 3] * 255)
      expect(code).toBe(SURF_PLAIN)
      if (acc.nrm[i * 3 + 1] > 0.9) {
        topVerts++
        expect(acc.pos[i * 3 + 1]).toBeCloseTo(FOOTWAY_LIFT_M, 3)
        minX = Math.min(minX, acc.pos[i * 3])
        maxX = Math.max(maxX, acc.pos[i * 3])
      } else {
        skirtVerts++
      }
    }
    expect(topVerts).toBeGreaterThan(20)
    expect(skirtVerts).toBeGreaterThan(20)
    expect(maxX - minX).toBeCloseTo(FOOTWAY_WIDTH_M, 2)

    // Also integrated into buildRoads
    const roadAcc = newAcc()
    drain(buildRoads(kit, flatPlacer, emptyEx, roadAcc, 1000))
    expect(roadAcc.idx.length).toBeGreaterThan(acc.idx.length)
  })

  it('synthesizes deterministic verge street trees along cls 4..6 roads when OSM trees < 40 and respects all clearances', () => {
    expect(STREET_TREE_SYNTH_MAX_OSM).toBe(40)
    const kit = {
      id: 'synth-test',
      trees: [],
      roads: [
        // cls 6 residential street running along a = 60..280 m at l = 80 m (halfWidth = 3.5 m)
        [6, 0, 35, 600, 800, 2800, 800],
        // cls 2 primary arterial (NOT eligible for verge trees) at l = 200 m
        [2, 0, 55, 600, 2000, 2800, 2000]
      ],
      // Building footprint sitting beside part of the residential street at a in [100..130], l in [84..100]
      a: [[60, 0, -1, 0, 0, 1000, 840, 1300, 840, 1300, 1000, 1000, 1000]],
      parking: [[1800, 840, 2200, 840, 2200, 1100, 1800, 1100]],
      rails: [],
      water: []
    } as unknown as StationKitData

    const synthA = synthesizeVergeStreetTrees(kit, flatPlacer, emptyEx)
    const synthB = synthesizeVergeStreetTrees(kit, flatPlacer, emptyEx)
    // Strictly deterministic
    expect(synthA).toEqual(synthB)
    expect(synthA.length / 2).toBeGreaterThan(5)

    // Verify clearances on every generated tree
    const pts: [number, number][] = []
    for (let i = 0; i + 1 < synthA.length; i += 2) {
      const a = synthA[i] / 10, l = synthA[i + 1] / 10
      pts.push([a, l])
      // Clear of primary arterial (no trees generated near l = 200 m)
      expect(Math.abs(l - 200)).toBeGreaterThan(20)
      // Clear of residential road carriageway (l = 80 m, halfWidth = 3.5 m + 1.8 m clear)
      expect(Math.abs(l - 80)).toBeGreaterThanOrEqual(5.2)
      // Clear of building footprint [100..130] x [84..100] with 3.5 m buffer
      expect(a > 96.6 && a < 133.4 && l > 80.6 && l < 103.4).toBe(false)
      // Clear of parking lot [180..220] x [84..110]
      expect(a > 179 && a < 221 && l > 83 && l < 111).toBe(false)
      // Clear of main track ballast
      expect(Math.abs(l)).toBeGreaterThan(10)
    }
    // Minimum 12 m tree-to-tree spacing
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        expect(Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1])).toBeGreaterThanOrEqual(11.8)
      }
    }

    // collectStreetTrees emits the synthesized trees when OSM < 40, and skips synthesis when OSM >= 40
    const outSparse: number[] = []
    drain(collectStreetTrees(kit, flatPlacer, emptyEx, { x: 0, z: 0 }, 1000, outSparse))
    expect(outSparse.length / 4).toBe(synthA.length / 2)

    const denseTrees = Array.from({ length: 40 }, (_, k) => [500 + k * 20, 1500]).flat()
    const denseKit = { ...kit, trees: denseTrees }
    expect(synthesizeVergeStreetTrees(denseKit, flatPlacer, emptyEx)).toEqual([])
    const outDense: number[] = []
    drain(collectStreetTrees(denseKit, flatPlacer, emptyEx, { x: 0, z: 0 }, 1000, outDense))
    expect(outDense.length / 4).toBe(40)
  })

  it('verifies re-derived pilot kits (mccook & hastings-ne) carry parking, greenClasses, residential gardenCover, and verge street trees', () => {
    for (const id of ['mccook', 'hastings-ne'] as const) {
      const kit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8')) as StationKitData
      expect(kit.parking?.length ?? 0, `${id} parking`).toBeGreaterThanOrEqual(7)
      expect(kit.greenClasses?.length ?? 0, `${id} greenClasses`).toBe(kit.green?.length ?? 0)
      expect(kit.greenClasses?.includes(GREEN_CLASS_PITCH), `${id} has pitch`).toBe(true)
      expect(kit.greenClasses?.includes(GREEN_CLASS_PLAYGROUND), `${id} has playground`).toBe(true)
      expect(kit.gardenCover, `${id} gardenCover`).toBeGreaterThanOrEqual(0.22)
      expect(kit.gardenCover, `${id} gardenCover`).toBeLessThanOrEqual(0.28)
      if (id === 'mccook') expect(kit.footways?.length ?? 0).toBeGreaterThanOrEqual(1)

      const verge = synthesizeVergeStreetTrees(kit, flatPlacer, emptyEx)
      expect(verge.length / 2, `${id} verge trees`).toBeGreaterThan(50)
      expect(verge.length / 2, `${id} verge trees capped`).toBeLessThanOrEqual(360)
    }
  })

  it('keeps Boston South paved around mapped lots and walks without adding suburban gardens or synthetic trees', () => {
    const boston = JSON.parse(readFileSync('public/stations/boston-south.json', 'utf8')) as StationKitData
    expect(boston.gardenCover).toBeUndefined()
    expect(boston.parking?.length ?? 0).toBeGreaterThan(0)
    expect(boston.footways?.length ?? 0).toBeGreaterThan(0)
    expect(synthesizeVergeStreetTrees(boston, flatPlacer, emptyEx)).toEqual([])
  })
})
