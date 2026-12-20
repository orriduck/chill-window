import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import {
  DETERMINISTIC_TERRAIN_SEED,
  sampleLandformWeights,
  setTerrainSessionSeed
} from '../world/TerrainPatchField'
import {
  RING0_MAX_LATERAL_M,
  RING1_GRID_STEP_M,
  RING2_GRID_STEP_M,
  UnifiedWorldSurface
} from '../world/UnifiedWorldSurface'
import { WorldSpline } from '../world/WorldSpline'
import {
  ROAD_CLASS_LIFT_STEP_M,
  ROAD_LIFT_M,
  ROAD_LIFT_MAX_M,
  ROAD_MARK_CODE,
  ROAD_PROP_JUNCTION_MARGIN_M,
  ROAD_SKIRT_BURY_M,
  ROAD_STEP_CORRIDOR_M,
  ROAD_STEP_NEAR_M,
  ROAD_ZEBRA_CODE,
  SURF_PLAIN,
  buildRoads,
  buildStreetProps,
  decodeKitRoad,
  newAcc,
  roadJunctions,
  roadLiftM,
  type KitExclusion,
  type KitPlacer,
  type StationKitData
} from '../world/stations/StationKitGeometry'
import { makePlacer, type StationSplineLike, type StationSurfaceLike } from '../world/stations/StationSurroundings'
import { STATION_KIT_IDS } from '../world/stations/stationKits'

function drain(gen: Generator<void, void, void>): void {
  for (const _ of gen) {
    // run generator to completion
  }
}

function emptyExclusion(): KitExclusion {
  return {
    trackMinLeft: -10,
    trackMaxLeft: 6,
    trackEndAlong: Infinity,
    boxes: [],
    rails: [],
    ballast: []
  }
}

function baseKit(roads: number[][]): StationKitData {
  return {
    v: 1,
    id: 'test-road-a2',
    name: 'Test Road A2',
    attribution: 'test',
    license: 'ODbL 1.0',
    travelBearingDeg: 0,
    platformSideInGame: 'left',
    tileM: 250,
    station: null,
    canopies: [],
    a: [],
    b: [],
    c: [],
    d: [],
    roads,
    skyline: { far: [], outer: [], terrain: [] }
  }
}

/** v2 road row `[cls, flags, halfWidthDm, a0, l0, ...]` in decimetres. */
function v2Road(cls: number, halfWidthM: number, pts: [number, number][], { bridge = false, oneway = false, layer = 0 } = {}): number[] {
  const encLayer = layer < 0 ? layer + 8 : layer
  const flags = (bridge ? 1 : 0) | (oneway ? 2 : 0) | ((encLayer & 7) << 2)
  const flat: number[] = []
  for (const [a, l] of pts) flat.push(Math.round(a * 10), Math.round(l * 10))
  return [cls, flags, Math.round(halfWidthM * 10), ...flat]
}

describe('Road Stage A2 — deterministic terrain seed, ring sampling, skirts, normals, micro-offset & prop hygiene', () => {
  it('locks terrain height and landforms identically across session seeds inside every kit station 10.5 km radius', () => {
    const stations = ['zurich-hb', 'innsbruck-hbf', 'plovdiv'].filter((id) => STATION_KIT_IDS.includes(id))
    expect(stations.length).toBe(3)

    for (const id of stations) {
      const stopS = getStationStopS(getStationIndexById(id))
      const spline = new WorldSpline(stopS)
      const surface = new UnifiedWorldSurface(spline)
      surface.ensureCacheAround(stopS)
      const probeOffsets = [-8_500, -3_200, 0, 3_500, 9_800]
      const probeLaterals = [-600, -180, 0, 180, 600]

      setTerrainSessionSeed(DETERMINISTIC_TERRAIN_SEED)
      const refHeights: number[] = []
      const refWeights: number[][] = []
      for (const ds of probeOffsets) {
        const smp = spline.sampleLocal(stopS + ds)
        for (const lat of probeLaterals) {
          const wx = smp.worldPos.x + smp.flatRight.x * lat
          const wz = smp.worldPos.z + smp.flatRight.z * lat
          refHeights.push(surface.sampleTerrainHeight(wx, wz))
          const lw = sampleLandformWeights(stopS + ds, lat)
          refWeights.push([lw.woodland, lw.mountain, lw.marsh, lw.riverForest, lw.steppe, lw.coast])
        }
      }

      // Change live session seed to a completely different random seed.
      setTerrainSessionSeed(1987654321)
      let idx = 0
      let maxDeltaM = 0
      for (const ds of probeOffsets) {
        const smp = spline.sampleLocal(stopS + ds)
        for (const lat of probeLaterals) {
          const wx = smp.worldPos.x + smp.flatRight.x * lat
          const wz = smp.worldPos.z + smp.flatRight.z * lat
          const h = surface.sampleTerrainHeight(wx, wz)
          maxDeltaM = Math.max(maxDeltaM, Math.abs(h - refHeights[idx]))
          const lw = sampleLandformWeights(stopS + ds, lat)
          const got = [lw.woodland, lw.mountain, lw.marsh, lw.riverForest, lw.steppe, lw.coast]
          for (let c = 0; c < 6; c++) {
            expect(got[c], `${id} ds=${ds} lat=${lat} c=${c}`).toBeCloseTo(refWeights[idx][c], 10)
          }
          idx++
        }
      }
      expect(maxDeltaM, `${id} seed divergence`).toBe(0)
    }

    setTerrainSessionSeed(DETERMINISTIC_TERRAIN_SEED)
  }, 30_000)

  it('makePlacer().ground() samples Ring 0 inside RING0_MAX_LATERAL_M and does not lift Ring 1 valleys to coarse Ring 2 triangles', () => {
    const spline: StationSplineLike = {
      originOffset: new THREE.Vector3(),
      getAnchorS: () => 0,
      sampleLocal(s: number) {
        return {
          worldPos: new THREE.Vector3(0, 10, s),
          tangent: new THREE.Vector3(0, 0, 1),
          flatLeft: new THREE.Vector3(1, 0, 0)
        }
      }
    }
    let ring0Calls = 0
    const surface: StationSurfaceLike = {
      sampleTerrainHeight: () => 10,
      sampleGridTriangleHeight: (_wx, _wz, step) => {
        if (step === RING1_GRID_STEP_M) return { y: 12 } // Ring 1 valley
        if (step === RING2_GRID_STEP_M) return { y: 38 } // Coarse Ring 2 ridge bridging valley
        return { y: 10 }
      },
      sampleRing0TriangleHeight: (_s, lateralM) => {
        ring0Calls++
        // Ring 0 mesh sits at 11.2 m (slightly different from analytic mid=10).
        return { y: 11.2 + Math.abs(lateralM) * 0.01, slope: 0.01 }
      },
      evaluateWorldSurface: (wx, wz) => ({ nearestS: wz, lateralM: -wx })
    }
    const placer = makePlacer(spline, surface, 0, new THREE.Vector3(0, 10, 0))

    // Inside Ring 0 (left = 100 m => |lateralM| = 100 <= 220 - 24): high must equal Ring 0 height, NOT Ring 2 (38)!
    const g0 = placer.ground(100, 0)
    expect(ring0Calls).toBe(1)
    expect(g0.high).toBeCloseTo(11.2 + 1.0 - 10, 6)
    expect(g0.low).toBeCloseTo(10 - 10, 6)

    // Inside Ring 1 valley (left = 400 m => > 220 and <= 1440): high must equal Ring 1 (12 - 10 = 2), NOT Ring 2 (38 - 10 = 28)!
    const g1 = placer.ground(400, 0)
    expect(ring0Calls).toBe(1) // did not sample Ring 0 outside 220 m
    expect(g1.high).toBeCloseTo(12 - 10, 6)
    expect(g1.low).toBeCloseTo(10 - 10, 6)

    // Beyond Ring 1 active mask (left = 1600 m > 1440 m): Ring 2 is included so coarse Ring 2 cannot poke through.
    const g2 = placer.ground(1600, 0)
    expect(g2.high).toBeCloseTo(38 - 10, 6)
    expect(RING0_MAX_LATERAL_M).toBe(220)
  })

  it('subdivides ribbons at 10 m near / 16 m corridor, emits skirts to g.low - 0.15 m, real sloped normals, and class micro-offsets', () => {
    // Alternating terrain bumps (> 1 m deviation at every 10 m / 16 m step) verify full subdivision is retained on slopes.
    const slopeFn = (x: number, z: number) => z * 0.08 + x * 0.03 + (z >= 2400 ? ((Math.round((z - 2500) / 16) & 1) ? 1.0 : -1.0) : Math.sin(z * 0.35) * 1.2)
    const placer: KitPlacer = {
      fx: 0,
      fz: 1,
      lx: 1,
      lz: 0,
      track: (x, z) => [z, x],
      ground: (x, z) => {
        const y = slopeFn(x, z)
        return { low: y - 0.6, mid: y, high: y }
      },
      line: (along) => ({ x: 0, z: along, lx: 1, lz: 0, y: 0 })
    }

    // Road A: primary (cls=2) along z from 0..100 m (near zone => 10 m step => 10 segments).
    // Road B: residential (cls=5) crossing at z=50 m (minor class sits lower than primary).
    // Road C: corridor secondary (cls=3) from z=2500..2660 m (160 m => 16 m step => 10 segments).
    const kit = baseKit([
      v2Road(2, 5.0, [[0, 0], [50, 0], [100, 0]]),
      v2Road(5, 3.2, [[50, 0], [50, 30]]),
      v2Road(3, 4.5, [[2500, 0], [2660, 0]])
    ])
    const acc = newAcc()
    drain(buildRoads(kit, placer, emptyExclusion(), acc, 10_000))

    let maxTopNearY = -Infinity
    let maxTopMinorY = -Infinity
    let maxZebraY = -Infinity
    let skirtVerts = 0
    let maxSkirtClearanceAboveLow = -Infinity
    let slopedRoadNormals = 0
    const nearPrimaryZ = new Set<number>()
    const corridorZ = new Set<number>()

    for (let i = 0; i < acc.pos.length / 3; i++) {
      const x = acc.pos[i * 3]
      const y = acc.pos[i * 3 + 1]
      const z = acc.pos[i * 3 + 2]
      const nx = acc.nrm[i * 3]
      const ny = acc.nrm[i * 3 + 1]
      const nz = acc.nrm[i * 3 + 2]
      const code = Math.round(acc.tint[i * 4 + 3] * 255)
      const g = placer.ground(x, z)
      if (code === ROAD_MARK_CODE + 2) {
        maxTopNearY = Math.max(maxTopNearY, y - g.high)
        nearPrimaryZ.add(Math.round(z))
        if (Math.hypot(nx, nz) > 0.02 && ny > 0.9) slopedRoadNormals++
      } else if (code === ROAD_MARK_CODE + 5) {
        maxTopMinorY = Math.max(maxTopMinorY, y - g.high)
      } else if (code === ROAD_MARK_CODE + 3) {
        corridorZ.add(Math.round(z))
        if (Math.hypot(nx, nz) > 0.02 && ny > 0.9) slopedRoadNormals++
      } else if (code === ROAD_ZEBRA_CODE) {
        maxZebraY = Math.max(maxZebraY, y - g.high)
      } else if (code === SURF_PLAIN) {
        // Skirt toe vertices sit below g.low - ROAD_SKIRT_BURY_M (while top skirt edge matches ribbon edge).
        if (y < g.high) {
          skirtVerts++
          maxSkirtClearanceAboveLow = Math.max(maxSkirtClearanceAboveLow, y - (g.low - ROAD_SKIRT_BURY_M))
        }
      }
    }

    // Subdivision checks: 0..100 m @ 10 m = 11 unique stations; 2500..2660 m @ 16 m = 11 unique stations.
    expect(ROAD_STEP_NEAR_M).toBe(10)
    expect(ROAD_STEP_CORRIDOR_M).toBe(16)
    expect(nearPrimaryZ.size).toBe(11)
    expect(corridorZ.size).toBe(11)

    // Micro-offset ordering: cls=2 sits strictly above cls=5 by 3 * 0.003 = 0.009 m; zebra sits strictly above cls=0!
    expect(roadLiftM(0)).toBeCloseTo(ROAD_LIFT_M + 10 * ROAD_CLASS_LIFT_STEP_M, 6)
    expect(maxTopNearY).toBeCloseTo(roadLiftM(2), 4)
    expect(maxTopMinorY).toBeCloseTo(roadLiftM(5), 4)
    expect(maxTopNearY - maxTopMinorY).toBeCloseTo(3 * ROAD_CLASS_LIFT_STEP_M, 4)
    expect(maxZebraY).toBeGreaterThan(ROAD_LIFT_MAX_M)

    // Skirt depth check: near-road skirts emitted (shared strip vertices) and every toe reaches <= g.low - 0.15 m
    // (allowing 0.02 m for the ~0.5 m outward toe offset on the 3% cross-slope).
    expect(skirtVerts).toBeGreaterThanOrEqual(20)
    expect(maxSkirtClearanceAboveLow).toBeLessThanOrEqual(0.02)

    // Real finite-difference normals on sloped roads (not hardcoded (0, 1, 0)).
    expect(slopedRoadNormals).toBeGreaterThan(20)
  })

  it('keeps road normals exactly (0, 1, 0) on dead-flat city ground', () => {
    const flatPlacer: KitPlacer = {
      fx: 0,
      fz: 1,
      lx: 1,
      lz: 0,
      track: (x, z) => [z, x],
      ground: () => ({ low: 0, mid: 0, high: 0 }),
      line: (along) => ({ x: 0, z: along, lx: 1, lz: 0, y: 0 })
    }
    const kit = baseKit([v2Road(2, 5.0, [[0, 0], [40, 0]])])
    const acc = newAcc()
    drain(buildRoads(kit, flatPlacer, emptyExclusion(), acc, 1_000))
    let roadVerts = 0
    for (let i = 0; i < acc.pos.length / 3; i++) {
      if (Math.round(acc.tint[i * 4 + 3] * 255) !== ROAD_MARK_CODE + 2) continue
      roadVerts++
      expect(acc.nrm[i * 3]).toBe(0)
      expect(acc.nrm[i * 3 + 1]).toBe(1)
      expect(acc.nrm[i * 3 + 2]).toBe(0)
    }
    expect(roadVerts).toBeGreaterThan(0)
  })

  it('excludes lamps, parked cars, and bollards within otherHalf + 4 m of junctions and out of other carriageways', () => {
    const flatPlacer: KitPlacer = {
      fx: 0,
      fz: 1,
      lx: 1,
      lz: 0,
      track: (x, z) => [z, x],
      ground: () => ({ low: 0, mid: 0, high: 0 }),
      line: (along) => ({ x: 0, z: along, lx: 1, lz: 0, y: 0 })
    }
    // Dual carriageway (parallel oneway primary halves spaced 9 m apart, half 3.5 m each => 2 m median too narrow for lamps!)
    // plus a T-junction residential street and a pedestrian street with bollards meeting the primary road.
    const kit = baseKit([
      v2Road(2, 3.5, [[0, 100], [200, 100]], { oneway: true }),
      v2Road(2, 3.5, [[200, 109], [0, 109]], { oneway: true }),
      v2Road(5, 3.5, [[100, 100], [100, 200]]),
      v2Road(8, 2.5, [[140, 100], [140, 160]])
    ])
    const props = { lamps: [], cars: [], bollards: [], signals: [] }
    drain(buildStreetProps(kit, flatPlacer, emptyExclusion(), props))
    const junctions = roadJunctions(kit)
    const decoded = kit.roads.map(decodeKitRoad)

    const checkList = (list: number[], label: string) => {
      for (let i = 0; i < list.length; i += 4) {
        const px = list[i], pz = list[i + 2]
        // In flatPlacer (fx=0,fz=1,lx=1,lz=0): world (x, z) maps to (a=z, l=x).
        const a = pz, l = px
        for (const [key, rows] of junctions) {
          const [ja, jl] = key.split(',').map((v) => Number(v) / 10)
          const otherHalf = Math.max(...rows.map((r) => decoded[r].halfWidthM))
          expect(
            Math.hypot(a - ja, l - jl),
            `${label} too close to junction (${ja},${jl})`
          ).toBeGreaterThanOrEqual(otherHalf + ROAD_PROP_JUNCTION_MARGIN_M - 1e-3)
        }
      }
    }
    checkList(props.lamps, 'lamp')
    checkList(props.cars, 'car')
    checkList(props.bollards, 'bollard')

    // Zero lamps inside the dual-carriageway median strip (l in (100 - 3.5, 109 + 3.5) would overlap carriageway 109).
    for (let i = 0; i < props.lamps.length; i += 4) {
      const a = props.lamps[i + 2], l = props.lamps[i]
      if (a >= 0 && a <= 200) {
        expect(l > 105.5 && l < 112.5, `lamp spawned on opposite dual carriageway at (${a},${l})`).toBe(false)
      }
    }
  })

  it('keeps tunnelLeakCount === 0 and excludes junction-zone props on live plovdiv kit', () => {
    const kitPath = resolve('public/stations/plovdiv.json')
    if (!existsSync(kitPath)) return
    const kit = JSON.parse(readFileSync(kitPath, 'utf8')) as StationKitData
    let tunnelLeakCount = 0
    for (const row of kit.roads) {
      const dec = decodeKitRoad(row)
      if (dec.layer < 0) tunnelLeakCount++
    }
    expect(tunnelLeakCount).toBe(0)

    const flatPlacer: KitPlacer = {
      fx: 0,
      fz: 1,
      lx: 1,
      lz: 0,
      track: (x, z) => [z, x],
      ground: () => ({ low: 0, mid: 0, high: 0 }),
      line: (along) => ({ x: 0, z: along, lx: 1, lz: 0, y: 0 })
    }
    const props = { lamps: [], cars: [], bollards: [], signals: [] }
    drain(buildStreetProps(kit, flatPlacer, emptyExclusion(), props))
    expect(props.lamps.length / 4).toBeGreaterThan(20)
    expect(props.cars.length / 4).toBeGreaterThan(10)

    const junctions = roadJunctions(kit)
    const decoded = kit.roads.map(decodeKitRoad)
    const checkMinClearance = (list: number[], label: string) => {
      for (let i = 0; i < list.length; i += 4) {
        const a = list[i + 2], l = list[i]
        for (const [key, rows] of junctions) {
          const [ja, jl] = key.split(',').map((v) => Number(v) / 10)
          if (Math.abs(a - ja) > 25 || Math.abs(l - jl) > 25) continue
          const sortedHalves = rows.map((r) => decoded[r].halfWidthM).sort((u, v) => v - u)
          // Use second-largest halfWidth when prop belongs to largest road at junction (lower bound of otherHalf).
          const minOtherHalf = sortedHalves.length > 1 ? sortedHalves[1] : sortedHalves[0]
          expect(
            Math.hypot(a - ja, l - jl),
            `plovdiv ${label} at (${a.toFixed(1)},${l.toFixed(1)}) violated junction (${ja},${jl})`
          ).toBeGreaterThanOrEqual(minOtherHalf + ROAD_PROP_JUNCTION_MARGIN_M - 0.01)
        }
      }
    }
    checkMinClearance(props.lamps, 'lamp')
    checkMinClearance(props.cars, 'car')
    checkMinClearance(props.bollards, 'bollard')
  }, 15_000)
})
