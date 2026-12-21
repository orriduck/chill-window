import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node tool without TypeScript declaration file
import { currentReferences } from '../../scripts/score-landscape.mjs'
// @ts-expect-error -- ESM Node tool without TypeScript declaration file
import { streetsInFrame } from '../../scripts/lib/roadCapture.mjs'
// @ts-expect-error -- ESM Node tool without TypeScript declaration file
import { streetFacts } from '../../scripts/lib/roadMetrics.mjs'
// @ts-expect-error -- ESM Node tool without TypeScript declaration file
import { makeFrameConverter } from '../../tools/station-refs/lib/geo.mjs'
// @ts-expect-error -- ESM Node tool without TypeScript declaration file
import { viewpointsInFrame } from '../../tools/station-refs/lib/viewpoints.mjs'

const sargans = { origin: [47.0450709, 9.4450051], travelBearingDeg: 114.9 }
const salzburg = { origin: [47.8149215, 13.0468598], travelBearingDeg: 21.2 }
const streets = {
  frame: { origin: [47.813062, 13.045853], travelBearingDeg: 20.6 },
  radiusM: 2000,
  classes: ['primary'],
  ways: [[42, 0, 2, 75, 1, 3, 1, 2, 2200, 0, 2300, 0]],
  tram: [[2200, 0, 2300, 0]],
  junctions: [[2200, 0, 4]],
  crossings: [[2200, 0, 1]],
  crossingKinds: ['', 'zebra'],
  joins: [[2200, 0]],
  ends: [[2300, 0]],
  signals: [[2200, 0], [0, 0]],
  stops: [[2200, 0, 0], [0, 0, 1]]
}

describe('road and photo references in the station card frame', () => {
  // Independent tangent-plane results at two outer junctions. A rigid transform omits the east scale cos(φO)/cos(φS).
  it.each([
    { id: 'Sargans', source: { origin: [47.045386, 9.445369], travelBearingDeg: 128.2 }, target: sargans,
      point: [1480.5, 345.8], expected: [1530.607769434, 39.329889954] },
    { id: 'Salzburg', source: streets.frame, target: salzburg,
      point: [309.2, 1609.1], expected: [72.39063325, 1607.521421204] }
  ])('accounts for translation, rotation and latitude scale at $id', ({ source, target, point, expected }) => {
    const [a, l] = makeFrameConverter(source, target)(...point)
    expect(a).toBeCloseTo(expected[0], 7)
    expect(l).toBeCloseTo(expected[1], 7)
  })

  it('moves every street channel before filtering and preserves metadata, precision and the source cut', () => {
    const ref = streetsInFrame(streets, salzburg)
    const facts = streetFacts(ref, 30)
    const [p, q] = facts.ways[0].pts
    expect(facts.ways[0]).toMatchObject({ id: 42, cls: 'primary', width: 7.5, bridge: true, layer: 2, lanes: 2, oneway: 1 })
    expect(facts.tram).toEqual([[p, q]])
    expect(facts.junctions).toEqual([[...p, 1]])
    expect(facts.signalNodes).toEqual([p])
    expect(facts.crossings).toEqual([p])
    expect(facts.busStops).toBe(1)
    expect(facts.tramStops).toBe(0)
    expect(ref.joins[0]).toEqual(ref.tram[0].slice(0, 2))
    expect(ref.ends[0]).toEqual(ref.tram[0].slice(2))
    expect(ref.junctions[0][2]).toBe(4)
    expect(ref.cutFrame).toEqual(streets.frame)
    expect(ref.frame).toEqual(salzburg)
    expect(streets.ways[0].slice(8)).toEqual([2200, 0, 2300, 0])
    expect(p[0]).toBeCloseTo(0.026574, 5)
  })

  it('has zero identity drift and never transforms normalized input twice', () => {
    const copy = structuredClone(streets.frame)
    expect(makeFrameConverter(streets.frame, copy)(123.456, -987.654)).toEqual([123.456, -987.654])
    expect(streetsInFrame(streets, copy)).toBe(streets)
    const once = streetsInFrame(streets, salzburg)
    expect(streetsInFrame(once, structuredClone(salzburg))).toBe(once)
  })

  it.each([undefined, null, {}, { origin: [47, 9] }, { origin: [NaN, 9], travelBearingDeg: 0 }])(
    'rejects a missing or incomplete source or target frame (%j)', (bad) => {
      expect(() => streetsInFrame({ ...streets, frame: bad }, salzburg)).toThrow(/frame/)
      expect(() => streetsInFrame(streets, bad)).toThrow(/frame/)
      expect(() => viewpointsInFrame({ frame: bad, viewpoints: [] }, salzburg)).toThrow(/frame/)
      expect(() => viewpointsInFrame({ frame: salzburg, viewpoints: [] }, bad)).toThrow(/frame/)
    }
  )

  it.each([
    { id: 'ddeab8d8', frame: { origin: sargans.origin, travelBearingDeg: 127.9 }, target: sargans,
      lat: 47.045260566, lon: 9.444818306, headingDeg: 119, expected: [-21.71750101, 13.170342561, 4.1] },
    { id: 'cd5b4f18', frame: { origin: [47.8130832, 13.0457692], travelBearingDeg: 20.6 }, target: salzburg,
      lat: 47.813139889, lon: 13.044668169, headingDeg: 109, expected: [-243.879273654, 80.934968977, 87.8] }
  ])('rebuilds $id from the raw photo, independent of stale local fields', ({ frame, target, expected, ...photo }) => {
    const [pose] = viewpointsInFrame({ frame, viewpoints: [{ ...photo, along: 999, left: -999, headingRelDeg: 0 }] }, target)
    expect(pose.along).toBeCloseTo(expected[0], 7)
    expect(pose.left).toBeCloseTo(expected[1], 7)
    expect(pose.headingRelDeg).toBeCloseTo(expected[2], 7)
    expect(viewpointsInFrame({ frame: target, viewpoints: [pose] }, target)).toEqual([pose])
  })

  it('withholds unregistered cached roads and photos while keeping unrelated evidence', () => {
    const old = { near: ['exterior'], refs: [{ id: 'old' }], roads: { zones: { inner: {} } } }
    for (const prev of [old, { ...old, referenceFrame: streets.frame }]) {
      const safe = currentReferences(prev, salzburg)
      expect(safe.roads.missing).toContain('IoU N/A')
      expect(safe.refs).toEqual([])
      expect(safe.near).toEqual(old.near)
    }
    const current = { ...old, referenceFrame: structuredClone(salzburg) }
    expect(currentReferences(current, salzburg)).toBe(current)
  })

  it('does not substitute stored local coordinates for a missing raw photo pose', () => {
    const refs = { frame: sargans, viewpoints: [{ along: 3, left: 5, headingRelDeg: 0 }] }
    expect(() => viewpointsInFrame(refs, sargans)).toThrow(/photo/)
  })
})
