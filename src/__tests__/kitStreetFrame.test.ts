import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node tool without TypeScript declaration file
import { buildKit } from '../../tools/station-refs/lib/kit.mjs'

interface Frame {
  origin: [number, number]
  travelBearingDeg: number
  local?: string
}

const cardFrame: Frame = { origin: [0.001, 0.002], travelBearingDeg: 0 }
const sourceFrame: Frame = { origin: [0, 0], travelBearingDeg: 90 }
const signalPoints = [[0, 0], [300, 400], [-750, 1200], [420, -310]]
const expectedPoints = [[-1112, 2224], [-712, 1924], [88, 2974], [-1422, 1804]]
const fixture = () => ({
  osm: { id: 'frame-fixture', frame: structuredClone(cardFrame) },
  streets: {
    frame: structuredClone(sourceFrame),
    signals: structuredClone(signalPoints),
    tram: [signalPoints.slice(0, 3).flat(), signalPoints.slice(2).flat()]
  }
})

// Direct affine matrix from the documented tangent-plane frames, independent of geo.mjs.
function projectToCard([aDm, lDm]: number[], source: Frame, target: Frame): number[] {
  const rad = Math.PI / 180
  const k = 6371008.8 * rad
  const bs = source.travelBearingDeg * rad
  const bt = target.travelBearingDeg * rad
  const scale = Math.cos(target.origin[0] * rad) / Math.cos(source.origin[0] * rad)
  const east = k * Math.cos(target.origin[0] * rad) * (source.origin[1] - target.origin[1])
  const north = k * (source.origin[0] - target.origin[0])
  const m00 = Math.sin(bt) * scale * Math.sin(bs) + Math.cos(bt) * Math.cos(bs)
  const m01 = -Math.sin(bt) * scale * Math.cos(bs) + Math.cos(bt) * Math.sin(bs)
  const m10 = -Math.cos(bt) * scale * Math.sin(bs) + Math.sin(bt) * Math.cos(bs)
  const m11 = Math.cos(bt) * scale * Math.cos(bs) + Math.sin(bt) * Math.sin(bs)
  return [
    east * Math.sin(bt) + north * Math.cos(bt) + (m00 * aDm + m01 * lDm) / 10,
    -east * Math.cos(bt) + north * Math.sin(bt) + (m10 * aDm + m11 * lDm) / 10
  ]
}

// Source signal indices recovered from the 9 + 79 existing baked instances in the
// 2026-12-20 Item #95 audit. Remaining source nodes were filtered by the old bake.
const auditedSignalIndices = {
  sargans: [0, 1, 6, 7, 8, 9, 12, 13, 14],
  'salzburg-hbf': [
    0, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 20, 21, 22, 23, 25, 26,
    27, 28, 31, 32, 33, 34, 35, 38, 39, 40, 41, 42, 44, 45, 47, 49, 50, 51, 52, 53, 54,
    55, 56, 57, 59, 61, 66, 69, 70, 73, 77, 78, 79, 82, 83, 85, 86, 89, 90, 91, 92, 93,
    94, 95, 96, 97, 98, 99, 100, 101, 104, 105, 106, 107, 108, 112
  ]
}

describe('kit street frame compilation', () => {
  it('translates and rotates signals and every tram vertex into the station card frame in integer decimetres', () => {
    const { osm, streets } = fixture()
    const original = structuredClone(streets)
    const kit = buildKit(osm, null, streets)
    expect(kit.signals).toEqual(expectedPoints.flat())
    expect(kit.tram).toEqual([expectedPoints.slice(0, 3).flat(), expectedPoints.slice(2).flat()])
    expect(streets).toEqual(original)
  })

  it('uses the same transform when matching road metadata to station card roads', () => {
    const { osm, streets } = fixture()
    const kit = buildKit({
      ...osm,
      roads: [{ cls: 'primary', local: expectedPoints.slice(0, 2).map((p) => p.map((v) => v / 10)) }]
    }, null, {
      ...streets,
      classes: ['primary'],
      ways: [[1, 0, 2, 80, 1, 0, 0, 0, ...signalPoints.slice(0, 2).flat()]]
    })
    expect(kit.roads).toEqual([[2, 2, 40, ...expectedPoints.slice(0, 2).flat()]])
  })

  it('is repeatable and does not double-transform points already carrying the target frame header', () => {
    const { osm, streets } = fixture()
    const first = buildKit(osm, null, streets)
    expect(buildKit(osm, null, streets)).toEqual(first)
    const alreadyInCard = {
      frame: { ...cardFrame, platformSideInGame: 'right' },
      signals: expectedPoints,
      tram: first.tram
    }
    expect(buildKit(osm, null, alreadyInCard)).toEqual(first)
  })

  it.each(['signals', 'tram', 'ways'] as const)('rejects missing or incompatible frames for %s', (channel) => {
    const invalidFrames = [
      undefined,
      { travelBearingDeg: 0 },
      { origin: [0], travelBearingDeg: 0 },
      { origin: [NaN, 0], travelBearingDeg: 0 },
      { origin: [0, 181], travelBearingDeg: 0 },
      { origin: [90, 0], travelBearingDeg: 0 },
      { origin: [0, 0] },
      { origin: [0, 0], travelBearingDeg: Infinity },
      { origin: [0, 0], travelBearingDeg: '0' },
      { origin: [0, 0], travelBearingDeg: 0, local: '[east, north] metres' },
      { origin: [0, 0], travelBearingDeg: 0, local: 123 }
    ]
    const geometry = channel === 'signals' ? { signals: [[10, 20]] }
      : channel === 'tram' ? { tram: [[10, 20, 30, 40]] }
        : { classes: ['primary'], ways: [[1, 0, 2, 60, 0, 0, 0, 0, 10, 20, 30, 40]] }
    for (const frame of invalidFrames) {
      expect(() => buildKit({ frame: cardFrame }, null, { ...geometry, frame })).toThrow(/streets frame/)
      expect(() => buildKit({ frame }, null, { ...geometry, frame: sourceFrame })).toThrow(/OSM frame/)
    }
  })

  it('allows absent or empty street channels without a source frame', () => {
    for (const streets of [null, {}, { signals: [], tram: [] }]) {
      expect(buildKit({ frame: cardFrame }, null, streets)).toMatchObject({ signals: [], tram: [] })
    }
  })

  it.each([
    ['sargans', 16, 9],
    ['salzburg-hbf', 118, 79]
  ] as const)('reprojects all %s signals, including its %i source nodes and %i previously baked instances', (id, sourceCount, bakedCount) => {
    const osm = JSON.parse(readFileSync(resolve('docs/landscape/stations/osm', `${id}.json`), 'utf8'))
    const streets = JSON.parse(readFileSync(resolve('docs/landscape/stations/streets', `${id}.json`), 'utf8'))
    const kit = buildKit(osm, null, streets)
    expect(streets.signals).toHaveLength(sourceCount)
    expect(kit.signals).toHaveLength(sourceCount * 2)
    const expected = streets.signals.map((point: number[]) => projectToCard(point, streets.frame, osm.frame))
    for (let i = 0; i < expected.length; i++) {
      const actual = kit.signals.slice(i * 2, i * 2 + 2)
      expect(actual).toEqual(expected[i].map((v: number) => Math.round(v * 10)))
      expect(Math.hypot(actual[0] / 10 - expected[i][0], actual[1] / 10 - expected[i][1])).toBeLessThanOrEqual(Math.SQRT2 * 0.05)
    }
    const indices = auditedSignalIndices[id]
    expect(indices).toHaveLength(bakedCount)
    expect(new Set(indices).size).toBe(bakedCount)
    for (const index of indices) {
      expect(kit.signals.slice(index * 2, index * 2 + 2)).not.toEqual(streets.signals[index])
    }
    const alreadyInCard = {
      ...streets,
      frame: osm.frame,
      ways: [],
      signals: expected.map((p: number[]) => p.map((v: number) => Math.round(v * 10))),
      tram: kit.tram
    }
    const recompiled = buildKit(osm, null, alreadyInCard)
    expect(recompiled.signals).toEqual(kit.signals)
    expect(recompiled.tram).toEqual(kit.tram)
    expect(buildKit(osm, null, streets)).toEqual(kit)
  })
})

it.each(['innsbruck-hbf', 'linz-hbf', 'sofia-central', 'eskisehir', 'baku-central'])(
  '%s matches the independent station-frame projection without changing tram topology',
  (id) => {
    const osm = JSON.parse(readFileSync(resolve('docs/landscape/stations/osm', `${id}.json`), 'utf8'))
    const streets = JSON.parse(readFileSync(resolve('docs/landscape/stations/streets', `${id}.json`), 'utf8'))
    const kit = buildKit(osm, null, streets)
    const project = (p: number[]) => projectToCard(p, streets.frame, osm.frame).map((m) => Math.round(m * 10))
    const signals = streets.signals.map(project)
    const tram = streets.tram.map((row: number[]) => {
      const result = []
      for (let i = 0; i < row.length; i += 2) result.push(...project(row.slice(i, i + 2)))
      return result
    })
    expect(kit.signals).toEqual(signals.flat())
    expect(kit.tram).toEqual(tram)
    expect(buildKit({ frame: osm.frame }, null, { frame: osm.frame, signals, tram }))
      .toMatchObject({ signals: kit.signals, tram: kit.tram })
  }
)
