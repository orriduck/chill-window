import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  clearRoadClearancePrefix,
  ROAD_GREENERY_MARGIN_M,
  roadBlocksGreenery,
  setRoadClearance
} from '../../world/roadClearance'
import {
  acuteArmSetbackM,
  buildStreetProps,
  collectStreetTrees,
  crossingPaths,
  crosswalkBoxesOverlap,
  decodeKitRoad,
  extractKitRoadClearanceSegments,
  roadJunctions,
  smoothLockedVerticalProfile,
  type CrosswalkBox,
  type KitExclusion,
  type KitPlacer,
  type StreetProps,
  type StationKitData
} from '../../world/stations/StationKitGeometry'

const makePlacer = (): KitPlacer => ({
  fx: 1,
  fz: 0,
  lx: 0,
  lz: 1,
  ground: () => ({ low: 0, mid: 0, high: 0 }),
  track: (x, z) => [x, z],
  line: (along) => ({ x: along, z: 0, lx: 0, lz: 1 })
})

const emptyEx: KitExclusion = {
  ballast: [],
  boxes: [],
  rails: [],
  trackEndAlong: 10_000,
  trackMinLeft: -10,
  trackMaxLeft: 10
}

function pointToSegDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  const t = len2 > 1e-9 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t))
}

function ribbonToBox(pts: [number, number][], halfW: number): CrosswalkBox {
  const [x0, y0] = pts[0]
  const [x1, y1] = pts[1]
  const dx = x1 - x0
  const dy = y1 - y0
  const len = Math.hypot(dx, dy) || 1
  return {
    mx: (x0 + x1) * 0.5,
    my: (y0 + y1) * 0.5,
    ux: dx / len,
    uy: dy / len,
    halfLen: len * 0.5,
    halfW
  }
}

describe('crosswalk non-overlap & acute-angle setback', () => {
  it('detects oriented-box overlaps at arbitrary angles and pushes acute arms back cleanly', () => {
    const a: CrosswalkBox = { mx: 0, my: 0, ux: 1, uy: 0, halfLen: 1.6, halfW: 5 }
    const bPerp: CrosswalkBox = { mx: 2.5, my: 4.5, ux: 0, uy: 1, halfLen: 1.6, halfW: 5 }
    const cClear: CrosswalkBox = { mx: 20, my: 0, ux: 1, uy: 0, halfLen: 1.6, halfW: 5 }
    expect(crosswalkBoxesOverlap(a, bPerp, 0.25)).toBe(true)
    expect(crosswalkBoxesOverlap(a, cClear, 0.25)).toBe(false)

    const rightAngleSetback = acuteArmSetbackM(6, 5, 0)
    const acuteSetback = acuteArmSetbackM(6, 5, Math.cos((35 * Math.PI) / 180))
    expect(acuteSetback).toBeGreaterThan(rightAngleSetback)
  })

  for (const id of ['boston-south', 'zurich-hb'] as const) {
    it(`produces zero overlapping crosswalk boxes inside 600 m for ${id}`, () => {
      const kit = JSON.parse(readFileSync(resolve(`public/stations/${id}.json`), 'utf8')) as StationKitData
      const paths = crossingPaths(kit, roadJunctions(kit)).filter((p) => {
        const [x, y] = p.pts[0]
        return Math.hypot(x, y) <= 600
      })
      expect(paths.length).toBeGreaterThan(100)
      const boxes = paths.map((p) => ribbonToBox(p.pts, p.bands[0].half))
      let overlaps = 0
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          if (crosswalkBoxesOverlap(boxes[i], boxes[j], 0.05)) overlaps++
        }
      }
      expect(overlaps).toBe(0)
    })
  }
})

describe('terrain road vertical sawtooth smoothing with locked endpoints', () => {
  it('reduces vertical reversals and max grade delta while keeping endpoints & junctions locked', () => {
    const along = Array.from({ length: 17 }, (_, i) => i * 10)
    const raw = along.map((s, i) => {
      const base = 10 + s * 0.02
      const saw = i === 0 || i === 8 || i === 16 ? 0 : i % 2 === 0 ? -1.4 : 1.4
      return base + saw
    })
    const locked = along.map((_, i) => i === 0 || i === 8 || i === 16)
    const floor = raw.map((y) => y - 1.5)

    const countReversals = (ys: number[]) => {
      let rev = 0
      let prevSign = 0
      for (let i = 1; i < ys.length; i++) {
        const d = ys[i] - ys[i - 1]
        const sign = Math.abs(d) < 0.02 ? 0 : Math.sign(d)
        if (sign !== 0 && prevSign !== 0 && sign !== prevSign) rev++
        if (sign !== 0) prevSign = sign
      }
      return rev
    }
    const maxGrade = (ys: number[]) => {
      let m = 0
      for (let i = 1; i < ys.length; i++) m = Math.max(m, Math.abs(ys[i] - ys[i - 1]) / (along[i] - along[i - 1]))
      return m
    }

    const beforeRev = countReversals(raw)
    const beforeGrade = maxGrade(raw)
    const smoothed = raw.slice()
    smoothLockedVerticalProfile(along, smoothed, locked, 0.085, floor)
    const afterRev = countReversals(smoothed)
    const afterGrade = maxGrade(smoothed)

    expect(smoothed[0]).toBe(raw[0])
    expect(smoothed[8]).toBe(raw[8])
    expect(smoothed[16]).toBe(raw[16])
    expect(afterRev).toBeLessThan(beforeRev / 2)
    expect(afterGrade).toBeLessThan(beforeGrade)
    expect(afterGrade).toBeLessThanOrEqual(0.086)
  })
})

it('guards both ends of the Oreway shed step without blocking the door or the gravel lane', () => {
  const kit: StationKitData = JSON.parse(readFileSync('public/stations/oreway.json', 'utf8'))
  const props: StreetProps = { lamps: [], cars: [], signals: [], bollards: [] }
  for (const _ of buildStreetProps(kit, makePlacer(), emptyEx, props)) { /* drain */ }
  // In this frame x is along the track and z is left. The step spans 7–8.7 m.
  const shoulder: number[] = []
  for (let i = 0; i < props.bollards.length; i += 4) {
    const left = props.bollards[i + 2]
    if (left > -20.5 && left < -19.75) shoulder.push(props.bollards[i])
  }
  expect(shoulder.some(a => a >= 6 && a < 7)).toBe(true)
  expect(shoulder.some(a => a > 8.7 && a <= 10)).toBe(true)
  expect(shoulder.some(a => a >= 7 && a <= 8.7)).toBe(false)
})

it('points both kerbside lamp arms into the street so their benches sit behind the kerb', () => {
  const kit = { roads: [[2, 0, 60, 0, 800, 1000, 800]] } as unknown as StationKitData
  const props: StreetProps = { lamps: [], cars: [], signals: [], signalMasts: [], bollards: [] }
  const placer = { ...makePlacer(), fx: 0, fz: 1, lx: 1, lz: 0, track: (x: number, z: number): [number, number] => [z, x] }
  for (const _ of buildStreetProps(kit, placer, emptyEx, props)) { /* drain */ }
  const sides = new Set<number>()
  for (let i = 0; i < props.lamps.length; i += 4) {
    const x = props.lamps[i] - 80, direction = Math.cos(props.lamps[i + 3])
    sides.add(Math.sign(x))
    expect(x * direction).toBeLessThan(0)
  }
  expect(sides.size).toBe(2)
})

it('keeps a working signal on the next clear verge when pavement flares past the mapped kerb', () => {
  const kit = {
    roads: [[2, 0, 60, 0, 800, 1000, 800]],
    signals: [500, 800]
  } as unknown as StationKitData
  const props: StreetProps = { lamps: [], cars: [], signals: [], signalMasts: [], bollards: [] }
  const poleBlocked = (_x: number, z: number) => Math.abs(z - 80) < 7
  for (const _ of buildStreetProps(kit, makePlacer(), emptyEx, props, { poleBlocked })) { /* drain */ }
  expect(props.signalMasts).toHaveLength(4)
  for (const poles of [props.lamps, props.signalMasts!]) {
    for (let i = 0; i < poles.length; i += 4) expect(Math.abs(poles[i + 2] - 80)).toBeGreaterThanOrEqual(7)
  }
})

describe('carriageway exclusion for trees and shrubs', () => {
  it('keeps the surveyed neighbours and rim tree when pavement covers the middle tree', () => {
    const kit: StationKitData = {
      v: 1, id: 'test', name: 'test', attribution: '', license: '',
      travelBearingDeg: 0, platformSideInGame: 'left', tileM: 100,
      station: null, canopies: [], a: [], b: [], c: [], d: [], roads: [],
      skyline: { far: [], outer: [], terrain: [] },
      trees: [100, 200, 300, 400, 500, 600], excludedTreeIndices: [1], rimTrees: [700, 800]
    }
    const out: number[] = []
    for (const _ of collectStreetTrees(kit, makePlacer(), emptyEx, { x: 0, z: 0 }, 0, out)) {
      /* drain */
    }
    expect(out.filter((_, i) => i % 4 < 2)).toEqual([10, 20, 50, 60, 70, 80])
  })

  it('blocks ground-level greenery inside carriageway + curb buffer while sparing elevated viaducts', () => {
    const prefix = 'test-mgt-greenery:'
    clearRoadClearancePrefix(prefix)
    setRoadClearance(`${prefix}surface`, [
      { ax: 0, az: 0, bx: 40, bz: 0, yA: 5, yB: 5, halfM: 4 }
    ])
    setRoadClearance(`${prefix}viaduct`, [
      { ax: 0, az: 50, bx: 40, bz: 50, yA: 18, yB: 18, halfM: 4 }
    ])
    // Surface road: inside asphalt and inside curb buffer blocked; outside buffer allowed.
    expect(roadBlocksGreenery(20, 0, 5)).toBe(true)
    expect(roadBlocksGreenery(20, 4 + ROAD_GREENERY_MARGIN_M - 0.1, 5)).toBe(true)
    expect(roadBlocksGreenery(20, 4 + ROAD_GREENERY_MARGIN_M + 0.5, 5)).toBe(false)
    // Elevated viaduct 13 m above ground does NOT block trees underneath.
    expect(roadBlocksGreenery(20, 50, 5)).toBe(false)
    clearRoadClearancePrefix(prefix)
  })

  for (const id of ['boston-south', 'zurich-hb'] as const) {
    it(`places zero street trees inside surface road carriageways (+ curb buffer) for ${id}`, () => {
      const kit = JSON.parse(readFileSync(resolve(`public/stations/${id}.json`), 'utf8')) as StationKitData
      const placer = makePlacer()
      const anchor = { x: 0, z: 0 }
      const out: number[] = []
      for (const _ of collectStreetTrees(kit, placer, emptyEx, anchor, 0, out)) {
        /* drain */
      }
      expect(out.length / 4).toBeGreaterThan(100)

      const segs = extractKitRoadClearanceSegments(kit, placer, anchor)
      const cellM = 24
      const grid = new Map<string, typeof segs>()
      for (const s of segs) {
        const pad = s.halfM + ROAD_GREENERY_MARGIN_M + 1
        for (let gx = Math.floor((Math.min(s.ax, s.bx) - pad) / cellM); gx <= Math.floor((Math.max(s.ax, s.bx) + pad) / cellM); gx++) {
          for (let gz = Math.floor((Math.min(s.az, s.bz) - pad) / cellM); gz <= Math.floor((Math.max(s.az, s.bz) + pad) / cellM); gz++) {
            const k = `${gx},${gz}`
            let list = grid.get(k)
            if (!list) grid.set(k, (list = []))
            list.push(s)
          }
        }
      }
      let violations = 0
      for (let i = 0; i + 3 < out.length; i += 4) {
        const wx = out[i]
        const wz = out[i + 1]
        const list = grid.get(`${Math.floor(wx / cellM)},${Math.floor(wz / cellM)}`)
        if (!list) continue
        for (const s of list) {
          if (pointToSegDist(wx, wz, s.ax, s.az, s.bx, s.bz) < s.halfM + ROAD_GREENERY_MARGIN_M - 1e-4) {
            violations++
            break
          }
        }
      }
      expect(violations).toBe(0)
      // Sanity check decodeKitRoad matches extractKitRoadClearanceSegments
      expect(kit.roads.filter((r) => { const d = decodeKitRoad(r); return !d.bridge && d.layer === 0 && d.cls <= 6 }).length).toBeGreaterThan(0)
    })
  }
})
