import { describe, expect, it } from 'vitest'
import type { Crossing } from '../../world/crossings'
import { crossingHeights } from '../../world/stations/legCrossings'
import {
  applyGradeLimitedBridgeBoost,
  buildTownRoad,
  levelStreet,
  prepareRoadTileLayout,
  type StreetRow,
  type TownRoad
} from '../../world/stations/legRoads'
import { buildRoadLevels, clampBridgeElevations, type RoadLevels } from '../../world/stations/roadLevels'
import { computeRoadMarkingLayout, roadMarkingColours } from '../../world/stations/roadMarkingRules'
import { newAcc, ROAD_MARK_CODE } from '../../world/stations/StationKitGeometry'

describe('road lane markings rules', () => {
  it('snaps two-way roads to even lane counts and suppresses dashed bleed inside double-yellow centerlines', () => {
    // 11.0 m two-way primary previously produced an odd 3-lane ghost.
    const usPrimary11 = computeRoadMarkingLayout({ cls: 2, halfW: 5.5, oneway: false, doubleCentreRule: true })
    expect(usPrimary11.lanes).toBe(2)
    expect(usPrimary11.lanes % 2).toBe(0)
    expect(usPrimary11.doubleCentre).toBe(true)
    expect(usPrimary11.laneDashAtCentreSuppressed).toBe(true)
    expect(usPrimary11.leftEdgeUsesCentreColour).toBe(false)

    // 9.5 m & 7.0 m US secondary roads (cls = 3) receive double-yellow centerlines; narrow < 5.6 m rural roads stay clean.
    const usSec7 = computeRoadMarkingLayout({ cls: 3, halfW: 3.5, oneway: false, doubleCentreRule: true })
    expect(usSec7.lanes).toBe(2)
    expect(usSec7.doubleCentre).toBe(true)
    expect(usSec7.laneDashAtCentreSuppressed).toBe(true)

    const usSecNarrow = computeRoadMarkingLayout({ cls: 3, halfW: 2.5, oneway: false, doubleCentreRule: true })
    expect(usSecNarrow.lanes).toBe(2)
    expect(usSecNarrow.doubleCentre).toBe(false)
    expect(usSecNarrow.hasCentre).toBe(false)

    // 13.0 m trunk & 16.0 m two-way motorway snap to 4 even lanes.
    const usTrunk13 = computeRoadMarkingLayout({ cls: 1, halfW: 6.5, oneway: false, doubleCentreRule: true })
    expect(usTrunk13.lanes).toBe(4)
    expect(usTrunk13.doubleCentre).toBe(true)

    // Rural 2-lane tertiary (cls = 4) keeps dashed centerline (no solid double yellow).
    const usTertiary = computeRoadMarkingLayout({ cls: 4, halfW: 4.0, oneway: false, doubleCentreRule: true })
    expect(usTertiary.lanes).toBe(2)
    expect(usTertiary.hasCentre).toBe(false)

    // Europe stays all-white and even-laned on two-way primaries.
    const euPrimary11 = computeRoadMarkingLayout({ cls: 2, halfW: 5.5, oneway: false, doubleCentreRule: false })
    expect(euPrimary11.lanes).toBe(2)
    expect(euPrimary11.doubleCentre).toBe(false)
    expect(euPrimary11.leftEdgeUsesCentreColour).toBe(false)
  })

  it('gives separated US motorways exact 2/3/4 lane counts with yellow left edge while preserving EU hard-shoulder motorways', () => {
    expect(roadMarkingColours('USA').doubleCentre).toBe(true)
    expect(roadMarkingColours('Switzerland').doubleCentre).toBe(false)

    const usMw2 = computeRoadMarkingLayout({ cls: 0, halfW: 4.0, oneway: true, doubleCentreRule: true })
    expect(usMw2.lanes).toBe(2)
    expect(usMw2.leftEdgeUsesCentreColour).toBe(true)
    expect(usMw2.paved).toBeLessThan(4.0)

    const usMw3 = computeRoadMarkingLayout({ cls: 0, halfW: 5.75, oneway: true, doubleCentreRule: true })
    expect(usMw3.lanes).toBe(3)
    expect(usMw3.leftEdgeUsesCentreColour).toBe(true)
    expect(usMw3.paved).toBeLessThan(5.75)

    const usMw4 = computeRoadMarkingLayout({ cls: 0, halfW: 7.5, oneway: true, doubleCentreRule: true })
    expect(usMw4.lanes).toBe(4)
    expect(usMw4.leftEdgeUsesCentreColour).toBe(true)

    // Europe 11.5 m motorway retains 2 lanes + 4 m hard shoulder (3.75 m lanes, white edges).
    const euMw2 = computeRoadMarkingLayout({ cls: 0, halfW: 5.75, oneway: true, doubleCentreRule: false })
    expect(euMw2.lanes).toBe(2)
    expect(euMw2.laneW).toBeCloseTo(3.75, 4)
    expect(euMw2.leftEdgeUsesCentreColour).toBe(false)
  })

  it('keeps tint.x and span.x consistent on asymmetric/tapered legRoads and >16 m roadLevels', () => {
    const world = (past: number, lat: number) => ({ x: lat, z: past })
    const roads: TownRoad[] = [
      // Opposing carriageways forcing asymmetric median clamp on the 4-lane northbound road, plus a collinear taper.
      { cls: 0, oneway: true, halfM: 5.75, points: [[0, 0], [80, 0]], from: 0, to: 80 },
      { cls: 0, oneway: true, halfM: 7.5, points: [[80, 12.2], [0, 12.2]], from: 0, to: 80 },
      { cls: 0, oneway: true, halfM: 5.75, points: [[0, 12.2], [-60, 12.2]], from: -60, to: 0 }
    ]
    const layout = prepareRoadTileLayout(roads, world, () => 0)
    expect(layout.widths.has(roads[1])).toBe(true)
    const acc = newAcc()
    buildTownRoad(acc, roads[1], world, () => 0, { x: 0, y: 0, z: 0 }, -Infinity, undefined, layout)
    let checked = 0
    for (let i = 0; i < acc.pos.length / 3; i++) {
      const code = Math.round(acc.tint[i * 4 + 3] * 255)
      if (code !== ROAD_MARK_CODE) continue
      const halfFromTint = acc.tint[i * 4] * 16
      const spanX = Math.abs(acc.span[i * 2])
      expect(spanX).toBeCloseTo(halfFromTint, 3)
      checked++
    }
    expect(checked).toBeGreaterThan(10)

    // Wide road (> 16 m half-width) in roadLevels keeps tint.x * 16 === |span.x| === 16.
    const wideData: RoadLevels = {
      id: 'test-wide',
      attribution: 'test',
      pierM: 20,
      ground: { v: [], t: [], k: '' },
      roads: [[0, 1, 20, 0, 0, 0, 40, 0, 0]],
      mouths: [],
      walls: [],
      covers: []
    }
    const rAcc = newAcc()
    const emptyGround = { along0: 0, left0: 0, cellM: 10, rows: 1, columns: 1, h: new Int8Array([127]), under: new Int8Array([127]) }
    for (const _ of buildRoadLevels(wideData, { fx: 0, fz: 1, lx: 1, lz: 0 }, emptyGround, [], rAcc)) {
      /* drain */
    }
    for (let i = 0; i < rAcc.pos.length / 3; i++) {
      const code = Math.round(rAcc.tint[i * 4 + 3] * 255)
      if (code < ROAD_MARK_CODE) continue
      expect(rAcc.tint[i * 4] * 16).toBeCloseTo(16, 4)
      expect(Math.abs(rAcc.span[i * 2])).toBeCloseTo(16, 4)
    }
  })
})

describe('abnormal road slope guards', () => {
  it('limits bridge approach boost grades to <= 0.07 on short 20–50 m spans without ski-jumps', () => {
    for (const totalLen of [20, 30, 50, 180]) {
      const n = Math.max(2, Math.ceil(totalLen / 10))
      const dists = Array.from({ length: n + 1 }, (_, i) => (totalLen * i) / n)
      const ys = dists.map(() => 10)
      applyGradeLimitedBridgeBoost(dists, ys, totalLen * 0.5, 4.5)
      expect(ys[0]).toBe(10)
      expect(ys[ys.length - 1]).toBe(10)
      for (let i = 1; i < ys.length; i++) {
        const grade = Math.abs(ys[i] - ys[i - 1]) / (dists[i] - dists[i - 1])
        expect(grade, `len=${totalLen} seg=${i}`).toBeLessThanOrEqual(0.0705)
      }
      if (totalLen >= 180) {
        // Long bridges still achieve full smooth headroom boost at mid-span.
        expect(Math.max(...ys)).toBeGreaterThan(14.0)
      }
    }
  })

  it('eases bank approaches smoothly into decks() river bridges and caps rural road midBumps', () => {
    // Bank approach at y = 0 meeting a river bridge deck at y = 2.0 (8 m step spacing).
    const rows: StreetRow[] = [
      { along: 0, halfL: 3.5, halfR: 3.5, left: 0, right: 0, crown: 0, deck: null },
      { along: 8, halfL: 3.5, halfR: 3.5, left: 0, right: 0, crown: 0, deck: null },
      { along: 16, halfL: 3.5, halfR: 3.5, left: 0, right: 0, crown: 0, deck: null },
      { along: 24, halfL: 3.5, halfR: 3.5, left: 0, right: 0, crown: 0, deck: null },
      { along: 32, halfL: 3.5, halfR: 3.5, left: 2.0, right: 2.0, crown: 0, deck: 2.0 }
    ]
    levelStreet(rows, [], false)
    for (let i = 1; i < rows.length; i++) {
      const grade = Math.abs(rows[i].left - rows[i - 1].left) / (rows[i].along - rows[i - 1].along)
      expect(grade, `seg ${i} into river deck`).toBeLessThanOrEqual(0.0805)
    }
    expect(rows[3].left).toBeGreaterThan(1.3)

    // Rural secondary road (cls = 3) beside a sharp 6 m edge cliff caps midBumps uplift to <= gMid + 1.8 m.
    const world = (past: number, lat: number) => ({ x: lat, z: past })
    const ruralRoad: TownRoad = { cls: 3, oneway: false, halfM: 3.5, points: [[0, 0], [16, 0]], from: 0, to: 16 }
    const cliffEdgeGround = (x: number, z: number) => (Math.abs(z - 4) < 1 && x > 2.5 ? 6.0 : 0)
    const acc = newAcc()
    buildTownRoad(acc, ruralRoad, world, cliffEdgeGround, { x: 0, y: 0, z: 0 }, -Infinity)
    let maxY = -Infinity
    for (let i = 1; i < acc.pos.length; i += 3) maxY = Math.max(maxY, acc.pos[i])
    expect(maxY).toBeLessThan(2.2)
  })

  it('uses grade-based ramps for US level/under/over crossings and smooths hillside topG steps', () => {
    const makeCrossing = (kind: 'over' | 'level' | 'under', cls: number, h: number): Crossing => ({
      kind,
      cls,
      halfM: 3.5,
      oneway: false,
      pave: [false, false],
      stairs: [false, false],
      points: [
        { past: 0, lat: -90, h, run: 0 },
        { past: 0, lat: -10, h, run: 80 },
        { past: 0, lat: 0, h, run: 90 },
        { past: 0, lat: 10, h, run: 100 },
        { past: 0, lat: 90, h, run: 180 }
      ],
      mid: 2,
      lo: 1,
      hi: 3,
      span: null,
      from: -10,
      to: 10,
      low: null,
      reachM: 34
    })

    const world = (past: number, lat: number) => ({ x: lat, z: -past })
    const anchor = { x: 0, y: 0, z: 0 }

    // Level crossing on a 2.8 m embankment above flat prairie: ramp extends well beyond 8 m so max grade stays gentle.
    const levelRows = crossingHeights(makeCrossing('level', 3, 0), {
      world,
      railY: () => 2.8,
      track2: () => 4.2,
      ground: () => 0,
      anchor,
      dryM: -Infinity
    }).filter((r): r is NonNullable<typeof r> => r !== null && r.x < -10)
    for (let i = 1; i < levelRows.length; i++) {
      const grade = Math.abs(levelRows[i].y - levelRows[i - 1].y) / Math.hypot(levelRows[i].x - levelRows[i - 1].x, levelRows[i].z - levelRows[i - 1].z)
      expect(grade, `level crossing seg ${i}`).toBeLessThan(0.11)
    }

    // Overbridge hitting a sharp rising hillside step at x = 25 m gets smoothed by the 2-pass grade smoother.
    const overRows = crossingHeights(makeCrossing('over', 1, 7.0), {
      world,
      railY: () => 0,
      track2: () => 4.2,
      ground: (x) => (x > 25 ? 8.8 : 0),
      anchor,
      dryM: -Infinity
    }).filter((r): r is NonNullable<typeof r> => r !== null)
    const rightRamp = overRows.filter((r) => r.x >= 16 && r.x <= 40)
    for (let i = 1; i < rightRamp.length; i++) {
      const grade = Math.abs(rightRamp[i].y - rightRamp[i - 1].y) / Math.hypot(rightRamp[i].x - rightRamp[i - 1].x, rightRamp[i].z - rightRamp[i - 1].z)
      expect(grade, `overbridge hillside step seg ${i}`).toBeLessThanOrEqual(0.085)
    }
  })

  it('clamps both upward and downward single-vertex spikes in roadLevels across bridge and approach segments', () => {
    const mkRoad = (cls: number, bridge: boolean, ys: number[], xStart = 0) => {
      const pts = ys.map((y, i): [number, number, number] => [xStart + i * 10, 0, y])
      const run = ys.map((_, i) => i * 10)
      const side = ys.map((): [number, number] => [0, 1])
      return { cls, oneway: false, bridge, half: 4, pts, side, run }
    }
    // Bridge (cls = 1, maxGrade = 0.08) with an upward +5 m LiDAR spike AND a downward -4 m drop,
    // joined at x = 40 to a non-bridge approach (cls = 2, maxGrade = 0.10) with an upward +4.5 m spike.
    const bridge = mkRoad(1, true, [10, 15, 10, 6, 10], 0)
    const approach = mkRoad(2, false, [10, 14.5, 9, 8], 40)
    clampBridgeElevations([bridge, approach])

    // Upward spike at bridge[1] clamped down to <= 10.8 (not lifting neighbors!).
    expect(bridge.pts[1][2]).toBeLessThanOrEqual(10.81)
    expect(bridge.pts[1][2]).toBeGreaterThanOrEqual(10.0)
    // Downward spike at bridge[3] lifted up to >= 9.2.
    expect(bridge.pts[3][2]).toBeGreaterThanOrEqual(9.19)
    // Approach upward spike clamped down (<= 10.0 + 1.0 = 11.0, and <= 9.0 + 1.0 = 10.0 -> 10.0).
    expect(approach.pts[1][2]).toBeLessThanOrEqual(10.01)
    // Shared junction at x = 40 stays pinned and flush.
    expect(bridge.pts[4][2]).toBe(10)
    expect(approach.pts[0][2]).toBe(10)
  })

  it('skips roadLevels bridge end abutments within TRACK_HALF_M (3.7 m) of any track edge, including non-1.5 m half-widths', () => {
    const emptyGround = { along0: 0, left0: 0, cellM: 10, rows: 4, columns: 4, h: new Int8Array(16), under: new Int8Array(16) }
    const mkData = (half: number): RoadLevels => ({
      id: 'abutment-clearance',
      attribution: 'test',
      pierM: 100,
      ground: { v: [], t: [], k: '' },
      roads: [[9, 3, half, 10, 10, 9, 10, 26, 9]], // one-way bridge, y = 9 m, span 16 m along left
      mouths: [],
      walls: [],
      covers: []
    })
    // Road runs along +left (ua = 0, ul = 1), so abutment width runs along +/-along.
    // Place a track 3.4 m beyond the +r.half edge (along = 10 + 3.2 + 3.4 = 16.6 m).
    // Previously abutment() stepped by 1.5 m from -3.2 (missing +3.2) and checked reach=3.0 m,
    // dropping a full 6.4 m wide pier (#88847c) through Track 2's outer rail and sleepers.
    const tracks = [[[16.6, 10, 0], [16.6, 26, 0]]]
    const acc = newAcc()
    for (const _ of buildRoadLevels(mkData(3.2), { fx: 1, fz: 0, lx: 0, lz: 1 }, emptyGround, tracks, acc)) {
      // drain
    }
    const pierColourTris = countPierWallTris(acc)
    expect(pierColourTris).toBe(0)
  })
})

function countPierWallTris(acc: ReturnType<typeof newAcc>): number {
  let count = 0
  for (let i = 0; i < acc.idx.length; i += 3) {
    const v = acc.idx[i]
    const r = Math.round(acc.tint[v * 4] * 255)
    const g = Math.round(acc.tint[v * 4 + 1] * 255)
    const b = Math.round(acc.tint[v * 4 + 2] * 255)
    const minY = Math.min(acc.pos[acc.idx[i] * 3 + 1], acc.pos[acc.idx[i + 1] * 3 + 1], acc.pos[acc.idx[i + 2] * 3 + 1])
    if (r === 0x88 && g === 0x84 && b === 0x7c && minY < 1.0) count++
  }
  return count
}
