import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { horizonAudit, periodicity, colourHistogram, histogramDistance, sweepBins } from '../../scripts/lib/landscapeMetrics.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { UNCHANGED_SHOT_MAX_DIFF, carriedJudgeScores, scoreJudges, scoreLandscape } from '../../scripts/lib/landscapeScore.mjs'

type Img = { w: number; h: number; data: Uint8Array }

function image(w: number, h: number, fill: (x: number, y: number) => [number, number, number]): Img {
  const data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = fill(x, y)
      const i = (y * w + x) * 4
      data[i] = r
      data[i + 1] = g
      data[i + 2] = b
      data[i + 3] = 255
    }
  return { w, h, data }
}

/** A level 30° sweep frame whose band rows depend on the compass bearing of each column. */
function sweepFrame(headingDeg: number, rows: (bearing: number) => [number, number] | null, w = 96, h = 60) {
  const th = Math.tan((15 * Math.PI) / 180) * (w / h)
  const band = new Uint8Array(w * h)
  for (let x = 0; x < w; x++) {
    const bearing = (headingDeg + (Math.atan(((x + 0.5) / w - 0.5) * 2 * th) * 180) / Math.PI + 360) % 360
    const r = rows(bearing)
    if (r) for (let y = r[0]; y <= r[1]; y++) band[y * w + x] = 1
  }
  return { w, h, band, nonSky: band, headingDeg }
}

const flatSkyline = { terrain: Array(180).fill(2), outer: [], far: [] }

describe('landscape metrics', () => {
  it('finds open sky, floating and too-tall band pieces against the OSM skyline', () => {
    const sweep = (rows: (b: number) => [number, number] | null) => sweepBins([0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((hd) => sweepFrame(hd, rows)), { vfovDeg: 30 })
    const good = horizonAudit(sweep(() => [25, 30]), flatSkyline)
    expect(good.visibleGapPct).toBe(0)
    expect(good.floatingPct).toBe(0)
    expect(good.overshootPct).toBe(0)
    const bad = horizonAudit(sweep((b) => (b >= 100 && b < 120 ? null : b >= 200 && b < 210 ? [4, 12] : [25, 30])), flatSkyline)
    expect(bad.visibleGapPct).toBeCloseTo((10 / 180) * 100, 0)
    expect(bad.floatingPct).toBeCloseTo((5 / 180) * 100, 0)
    expect(bad.overshootPct).toBeCloseTo((5 / 180) * 100, 0)
    expect(bad.worst.find((w: { kind: string }) => w.kind === 'gap')).toMatchObject({ from: 100, to: 120 })
  })

  it('scores a repeated window grid as periodic and noise as not', () => {
    const grid = image(160, 80, (x, y) => (x % 16 < 6 && y % 12 < 6 ? [40, 50, 60] : [210, 205, 195]))
    let seed = 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 255
    const noise = image(160, 80, () => {
      const v = rnd()
      return [v, v, v]
    })
    expect(periodicity(grid)).toBeGreaterThan(0.5)
    expect(periodicity(noise)).toBeLessThan(0.35)
  })

  it('measures palette distance from 0 (same) to 1 (disjoint)', () => {
    const red = colourHistogram(image(10, 10, () => [200, 20, 20]))
    const blue = colourHistogram(image(10, 10, () => [20, 20, 200]))
    expect(histogramDistance(red, red)).toBe(0)
    expect(histogramDistance(red, blue)).toBe(1)
  })
})

const goodEvidence = {
  layout: { ringA: { medianIoU: 1, centroidErrorP90M: 0 }, station: { iou: 0.9 }, ringB: { centroidErrorP90M: 1, areaRatio: 1 } },
  refs: [{ colourDist: 0.2, edgeRatio: 0.9, paletteRatio: 0.9, skylineIoU: 0.85 }],
  near: [{ id: 'arrive', maskPct: 30, periodicity: 0.2, paletteBins: 12 }],
  materials: [{ layer: 'stationKits', material: 'StationKitFacade', meshes: 4, triangles: 100000, instances: 4, trisPerInstance: 25000, maps: ['map', 'normalMap', 'roughnessMap'] }],
  horizon: { visibleGapPct: 0, floatingPct: 0, holePct: 0, worst: [] },
  groundContact: { floatingTreeCount: 0, outOfTerrainBoundsTrees: 0 },
  stability: { ok: true },
  judges: { dims: Object.fromEntries(['fidelity', 'detail', 'richness', 'material', 'completeness', 'roads'].map((d) => [d, { median: 3.5 }])) },
  roads: {
    zones: {
      inner: {
        radiusM: 500, iou: 0.7, recall: 0.85, precision: 0.8, centrelineErrorP90M: 2, gaps: 0, bridgeGaps: 0, gapsPerKm: 0, danglingEnds: 0, sceneParts: 3, osmParts: 3,
        junctions: { osm: 40, scene: 40, matched: 38, recall: 0.95 },
        hierarchy: { sceneMajorToMinor: 1.9, osmMajorToMinor: 2, widthErrorMedianPct: 12 },
        junctionSurface: { measured: 30, badPct: 3, notchPct: 3, paintThroughPct: 0 },
        crossings: { osm: 20, present: 19, recall: 0.95 }
      }
    },
    furniture: { signals: { osmJunctions: 10, scene: 10, recall: 1 }, crossings: { osm: 20, present: 19, recall: 0.95 }, tram: { osmKm: 3, coverage: 0.95 } }
  },
  perf: {
    shots: [{ id: 'arrive', camera: 'window', triangles: { max: 600000 }, drawCalls: { max: 150 }, avgMs: { max: 22.2 }, p95Ms: { max: 33 }, maxMs: { max: 40 } }],
    approach: [],
    errors: [],
    route: {
      errors: [],
      segments: [
        ['dense city', 'city', 'Switzerland'],
        ['mountains', 'mountains', 'Switzerland'],
        ['station approach', 'approach', 'Austria'],
        ['open country', 'open', 'Austria']
      ].map(([label, kind, country]) => ({ label, kind, country, station: 's', level: 4, why: 'all checks at level 4' }))
    }
  }
}

describe('landscape scorecard', () => {
  it('accepts evidence that meets every rule', () => {
    const card = scoreLandscape(goodEvidence)
    expect(card.accepted).toBe(true)
    expect(card.mergeBlockedBy).toEqual([])
  })

  it('reproduces the Zurich spot check: horizon gaps and flat placeholder art score well below 3', () => {
    const card = scoreLandscape({
      ...goodEvidence,
      horizon: { visibleGapPct: 31.7, floatingPct: 27.8, overshootPct: 27.8, holePct: 0.6, bandRmsDeg: 10.8, worst: [{ kind: 'gap', from: 40, to: 56 }] },
      materials: [
        { layer: 'stationKits', material: 'StationKitFacade', meshes: 4, triangles: 100000, instances: 4, trisPerInstance: 25000, maps: [] },
        { layer: 'stationKits', material: 'StreetTree', meshes: 1, triangles: 16000, instances: 2000, trisPerInstance: 8, maps: [] },
        { layer: 'PooledCorridorProps', material: 'Sleeper', meshes: 1, triangles: 24000, instances: 2000, trisPerInstance: 12, maps: ['map'] }
      ],
      near: [{ id: 'arrive', maskPct: 30, periodicity: 0.6, paletteBins: 5 }]
    })
    const by = Object.fromEntries(card.dimensions.map((d: { id: string; score: number }) => [d.id, d.score]))
    expect(by.detail).toBe(1)
    expect(card.allCauses.some((c: { cause: string }) => c.cause.includes('Sleeper'))).toBe(false)
    expect(by.fidelity).toBeLessThanOrEqual(2)
    expect(by.completeness).toBeLessThanOrEqual(1)
    expect(by.richness).toBeLessThanOrEqual(2)
    expect(card.accepted).toBe(false)
    expect(card.mergeBlockedBy).toContain('completeness')
    expect(card.topCauses).toHaveLength(3)
  })

  it('flags stitched roads, one width for every class and missing signals and tram', () => {
    const inner = goodEvidence.roads.zones.inner
    const card = scoreLandscape({
      ...goodEvidence,
      roads: {
        zones: { inner: { ...inner, gaps: 30, gapsPerKm: 1.2, danglingEnds: 60, hierarchy: { sceneMajorToMinor: 1.1, osmMajorToMinor: 2, widthErrorMedianPct: 30 }, junctionSurface: { measured: 30, badPct: 60, notchPct: 55, paintThroughPct: 20 } } },
        furniture: { signals: { osmJunctions: 12, scene: 0, recall: 0 }, crossings: inner.crossings, tram: { osmKm: 8, coverage: 0 } }
      }
    })
    const roads = card.dimensions.find((d: { id: string }) => d.id === 'roads')
    expect(roads.score).toBe(0)
    const causes = roads.caps.map((c: { cause: string }) => c.cause).join(' | ')
    expect(causes).toContain('all roads the same width')
    expect(causes).toContain('patchy road pieces')
    expect(causes).toContain('traffic signals missing')
    expect(causes).toContain('tram tracks')
    expect(causes).toContain('junctions not one surface')
    expect(roads.blocksMerge).toBe(false)
  })

  it('flags a regression against the baseline', () => {
    const base = { dimensions: [{ id: 'performance', score: 4 }] }
    const segments = goodEvidence.perf.route.segments.map((s, i) => (i ? s : { ...s, level: 3, why: 'p99 frame 40 ms' }))
    const card = scoreLandscape({ ...goodEvidence, perf: { ...goodEvidence.perf, route: { errors: [], segments } } }, { baseline: base })
    expect(card.mergeBlockedBy).toContain('performance (regressed)')
  })

  it('scores performance on frame-time stability, not render load', () => {
    const heavy = { ...goodEvidence.perf, shots: [{ ...goodEvidence.perf.shots[0], triangles: { max: 2_000_000 }, drawCalls: { max: 300 } }] }
    expect(scoreLandscape({ ...goodEvidence, perf: heavy }).dimensions.find((d: { id: string }) => d.id === 'performance')?.score).toBe(4)
    const oneCountry = goodEvidence.perf.route.segments.map((s) => ({ ...s, country: 'Switzerland' }))
    const narrow = scoreLandscape({ ...goodEvidence, perf: { ...goodEvidence.perf, route: { errors: [], segments: oneCountry } } })
    expect(narrow.dimensions.find((d: { id: string }) => d.id === 'performance')?.score).toBe(3)
  })

  it('drops judges who score real photos below 3 and reports agreement', () => {
    const key = { 'item-01': { A: 'render', B: 'photo' } }
    const s = (render: number, photo: number) => ({ real: 'B', scores: { A: { detail: render }, B: { detail: photo } } })
    const res = scoreJudges(key, [
      { judge: 'a', items: { 'item-01': s(1, 4) } },
      { judge: 'b', items: { 'item-01': s(2, 4) } },
      { judge: 'c', items: { 'item-01': s(4, 1) } }
    ])
    expect(res.judges).toBe(2)
    expect(res.dims.detail.median).toBe(1.5)
    expect(res.dims.detail.agreement).toBe(1)
    expect(res.photoSpotted).toBe(1)
  })

  it('scores a dimension on the median of per-shot medians, so judge noise on unchanged shots cannot flip it (PR 284)', () => {
    const cabin = ['seat-day', 'seat-dusk', 'seat-night', 'aisle', 'window', 'table']
    const outside = ['ext-side', 'ext-front', 'bogie', 'roof', 'passing', 'passing-tgv-m', 'passing-cr220j', 'passing-avelia-liberty']
    const shots = [...cabin, ...outside]
    const key = Object.fromEntries(shots.map((shot, i) => [`item-${i}`, { A: 'render', shot }]))
    const run = (raised: Record<string, string[]>) =>
      scoreJudges(key, ['a', 'b', 'c'].map((judge) => ({
        judge,
        items: Object.fromEntries(shots.map((shot, i) => [`item-${i}`, { scores: { A: { material: (cabin.includes(shot) ? 2 : 1) + (raised[judge]?.includes(shot) ? 1 : 0) } } }]))
      })), ['material'])
    const v2459 = run({ b: ['bogie'], c: ['ext-side', 'ext-front', 'passing'] })
    const v2464 = run({ a: ['bogie', 'roof'] })
    expect(v2459.dims.material.perJudge).toEqual([1.43, 1.5, 1.64])
    expect(v2464.dims.material.perJudge).toEqual([1.57, 1.43, 1.43])
    expect(v2464.perShot).toEqual(v2459.perShot)
    expect(v2459.dims.material.median).toBe(1)
    expect(v2464.dims.material.median).toBe(1)
  })

  it('keeps the earlier judged score of a shot whose render did not change and judges only the changed shots', () => {
    const baseline = { perShot: { table: { dims: { detail: 1 } }, aisle: { dims: { detail: 2 } } } }
    const carried = carriedJudgeScores(baseline, { table: UNCHANGED_SHOT_MAX_DIFF - 0.01, aisle: UNCHANGED_SHOT_MAX_DIFF, roof: 0 })
    expect(carried).toEqual({ table: { detail: 1 } })
    const key = { 'item-01': { A: 'render', shot: 'aisle' } }
    const res = scoreJudges(key, [
      { judge: 'a', items: { 'item-01': { scores: { A: { detail: 3 } } } } },
      { judge: 'b', items: { 'item-01': { scores: { A: { detail: 2 } } } } }
    ], ['detail'], { carried })
    expect(res.dims.detail.perJudge).toEqual([2, 1.5])
    expect(res.perShot).toEqual({ aisle: { dims: { detail: 2.5 } }, table: { dims: { detail: 1 }, carried: true } })
  })
})
