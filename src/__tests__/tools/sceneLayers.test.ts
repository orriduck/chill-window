import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { compareLevels, realLevels, STEP_M } from '../../../tools/scene/layers.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { layerRows } from '../../../tools/station-refs/lib/faults.mjs'

type P = [number, number]
type GeoPt = { a: number; l: number }
type SurfaceHit = [number, string]

function makePlace(elements: unknown[]) {
  const reach = 150
  return {
    km: 10,
    left: 0,
    reach,
    osm: { elements },
    toPlan: (p: GeoPt): P => [p.a, p.l],
    toLatLon: ([a, l]: P) => ({ lat: a, lon: l }),
    near: (pts: P[]) => pts.some(([a, l]) => Math.abs(a) < reach && Math.abs(l) < reach),
    plan: {
      rail: [[-150, 0], [150, 0]] as P[],
      track2: 0,
      streets: [],
      houses: [],
      toPicture: (p: P): P => p,
      fromPicture: (p: P): P => p
    }
  }
}

function makeGame(hitsFor: (p: P) => SurfaceHit[]) {
  return {
    at: (p: P): SurfaceHit[] => {
      const snapped: P = [Math.floor(p[0] / STEP_M) * STEP_M, Math.floor(p[1] / STEP_M) * STEP_M]
      return hitsFor(snapped)
    }
  }
}

const RAIL_AND_ROAD_ELEMENTS = (upperTags: Record<string, string | undefined>, lowerTags: Record<string, string | undefined>, sharedNode = false) => [
  {
    type: 'way',
    id: 1,
    nodes: sharedNode ? [10, 99, 11] : [10, 11],
    tags: { railway: 'rail', name: 'Test Sub', ...upperTags },
    geometry: sharedNode
      ? [{ a: -60, l: 0 }, { a: 0, l: 0 }, { a: 60, l: 0 }]
      : [{ a: -60, l: 0 }, { a: 60, l: 0 }]
  },
  {
    type: 'way',
    id: 2,
    nodes: sharedNode ? [20, 99, 21] : [20, 21],
    tags: { highway: 'primary', name: 'Main Street', ...lowerTags },
    geometry: sharedNode
      ? [{ a: 0, l: -60 }, { a: 0, l: 0 }, { a: 0, l: 60 }]
      : [{ a: 0, l: -60 }, { a: 0, l: 60 }]
  }
]

const flatGame = (railY: number, roadY = 0) =>
  makeGame(([a, l]) => {
    const out: SurfaceHit[] = []
    if (Math.abs(l) <= 4) out.push([railY, 'rail'])
    if (Math.abs(a) <= 4) out.push([roadY, 'road'])
    return out
  })

describe('layers.mjs compareLevels without point cloud', () => {
  it.each([
    { upperTags: { bridge: 'yes', layer: '1' }, lowerTags: {}, name: 'bridge+layer=1' },
    { upperTags: { layer: '1' }, lowerTags: {}, name: 'layer=1 only' },
    { upperTags: {}, lowerTags: { layer: '-1' }, name: 'lower layer=-1' }
  ])('flags a flat grade-separated crossing ($name) when cloud is null and reports it to runLeg layerRows', ({ upperTags, lowerTags }) => {
    const place = makePlace(RAIL_AND_ROAD_ELEMENTS(upperTags, lowerTags))
    const levels = realLevels(place, 150, null)
    expect(levels.rows).toHaveLength(1)
    expect(levels.rows[0]).toMatchObject({ sure: true, gapM: null, stacked: true, noCloud: true })

    const results = compareLevels(levels, flatGame(0.3, 0), 10)
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({
      state: 'wrong',
      fault: 'flat',
      realM: null
    })
    expect(results[0].gameM).toBeCloseTo(0.3, 1)
    expect(results[0].why).toContain('no point cloud here')

    const rows = layerRows({
      levels: results.map((r: Record<string, unknown>) => ({ ...r, lat: 43.16, lon: -77.61 })),
      pieces: []
    })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ kind: 'level-flat', level: 'P1' })
  })

  it('does not flag genuinely at-grade crossings or properly separated crossings without a cloud', () => {
    // At-grade: same layer, no bridge/tunnel
    const atGrade = realLevels(makePlace(RAIL_AND_ROAD_ELEMENTS({}, {}, true)), 150, null)
    expect(atGrade.rows).toHaveLength(0)

    // Same-level unjoined crossing in OSM is also skipped by crossings()
    const sameLevel = realLevels(makePlace(RAIL_AND_ROAD_ELEMENTS({}, {}, false)), 150, null)
    expect(sameLevel.rows).toHaveLength(0)

    // Direct compareLevels() call with an unstacked null-gap crossing stays right
    const direct = compareLevels({
      ways: [
        { id: 1, name: 'A', cls: 'rail', rail: true, foot: false, level: 0, layer: 0, bridge: false, tunnel: false, nodes: [1, 2], points: [[-60, 0], [60, 0]] },
        { id: 2, name: 'B', cls: 'primary', rail: false, foot: false, level: 0, layer: 0, bridge: false, tunnel: false, nodes: [3, 4], points: [[0, -60], [0, 60]] }
      ],
      rows: [{
        at: [0, 0],
        upper: { id: 1, name: 'A', cls: 'rail', rail: true, foot: false, level: 0, layer: 0, bridge: false, tunnel: false, nodes: [1, 2], points: [[-60, 0], [60, 0]] },
        lower: { id: 2, name: 'B', cls: 'primary', rail: false, foot: false, level: 0, layer: 0, bridge: false, tunnel: false, nodes: [3, 4], points: [[0, -60], [0, 60]] },
        sure: true,
        gapM: null
      }]
    }, flatGame(0, 0), 10)
    expect(direct[0].state).toBe('right')

    // Grade-separated without cloud, built with proper clearance (>= 3.2 m), stays right (no guessed height check)
    const separated = realLevels(makePlace(RAIL_AND_ROAD_ELEMENTS({ bridge: 'yes', layer: '1' }, {})), 150, null)
    const ok = compareLevels(separated, flatGame(6.5, 0), 10)
    expect(ok[0].state).toBe('right')
  })

  it('preserves existing behavior when a point cloud is present (MA)', () => {
    const place = makePlace(RAIL_AND_ROAD_ELEMENTS({ bridge: 'yes', layer: '1' }, {}))
    const cloudAt = (deckY: number) => ({
      read: ({ lat, lon }: { lat: number; lon: number }) => ({
        land: 0,
        deck: Math.abs(lon) <= 6 && Math.abs(lat) <= 12 ? deckY : NaN,
        low: NaN,
        top: NaN,
        water: 0,
        house: 0,
        plant: 0
      })
    })

    const measured = realLevels(place, 150, cloudAt(6))
    expect(measured.rows[0]).toMatchObject({ sure: true, gapM: 6 })
    expect(measured.rows[0].noCloud).toBeUndefined()

    const flatRes = compareLevels(measured, flatGame(0.3, 0), 10)
    expect(flatRes[0]).toMatchObject({ state: 'wrong', fault: 'flat', realM: 6 })
    expect(flatRes[0].why).toBe('they lie 0.3 m apart, in truth 6.0 m')

    const heightRes = compareLevels(measured, flatGame(10, 0), 10)
    expect(heightRes[0]).toMatchObject({ state: 'wrong', fault: 'height', realM: 6 })

    const okRes = compareLevels(measured, flatGame(6, 0), 10)
    expect(okRes[0].state).toBe('right')

    const disagree = realLevels(place, 150, cloudAt(0.5))
    expect(disagree.rows[0].sure).toBe(false)
    expect(compareLevels(disagree, flatGame(0.5, 0), 10)[0].state).toBe('not sure')
  })
})
