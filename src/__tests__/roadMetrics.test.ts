import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { expectedWidthM, kitJunctions, matchPoints, measureTile, sampleWays, wayGaps } from '../../scripts/lib/roadMetrics.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { deriveStreets } from '../../tools/station-refs/lib/streets.mjs'

const W = 200
const H = 120

/** Horizontal road band rows [y0, y1] across the tile, optionally broken between x0 and x1. */
function band(y0: number, y1: number, gap: [number, number] | null = null) {
  const m = new Uint8Array(W * H)
  for (let y = y0; y <= y1; y++) for (let x = 0; x < W; x++) if (!gap || x < gap[0] || x > gap[1]) m[y * W + x] = 1
  return m
}

const all = new Uint8Array(W * H).fill(1)
const samples = Array.from({ length: 190 }, (_, i) => ({ x: 5 + i, y: 60, nx: 0, ny: 1, way: 0, s: i, inCell: true }))

describe('road metrics', () => {
  it('measures overlap, width and an interior gap on a broken road', () => {
    const osm = band(56, 64)
    const whole = measureTile({ w: W, h: H, ppm: 1, road: band(56, 64), osm, region: all, samples, junctions: [], widths: true })
    expect(whole.inter / whole.union).toBe(1)
    expect(whole.samples.every((s: { present: boolean }) => s.present)).toBe(true)
    expect(whole.samples[50].width).toBeCloseTo(9, 0)
    const broken = measureTile({ w: W, h: H, ppm: 1, road: band(56, 64, [90, 110]), osm, region: all, samples, junctions: [], widths: false })
    expect(wayGaps(broken.samples, 1)).toHaveLength(1)
    expect(broken.sceneParts).toBe(2)
    expect(broken.osmParts).toBe(1)
  })

  it('uses tagged width, then lanes, then the class default', () => {
    expect(expectedWidthM({ cls: 'residential', width: 9, lanes: null, oneway: 0 })).toBe(9)
    expect(expectedWidthM({ cls: 'primary', width: null, lanes: 4, oneway: 0 })).toBe(13)
    expect(expectedWidthM({ cls: 'primary', width: null, lanes: null, oneway: 0 })).toBeGreaterThan(expectedWidthM({ cls: 'residential', width: null, lanes: null, oneway: 0 }))
  })

  it('finds T junctions in the kit even when the through road has no vertex there', () => {
    const through = [6, 0, -1000, 0, 1000, 0]
    const side = [6, 0, 0, 0, 0, 800]
    const j = kitJunctions([through, side], 500)
    expect(j).toHaveLength(1)
    const m = matchPoints([[0.5, 0.5]], j, 12)
    expect(m.matched).toBe(1)
  })

  it('does not count a road end under a bridge as a junction', () => {
    const bridge = [4, 1, -1000, 0, 1000, 0]
    const below = [6, 0, 0, 0, 0, 800]
    expect(kitJunctions([bridge, below], 500)).toHaveLength(0)
  })

  it('samples ways inside the zone only', () => {
    const s = sampleWays([{ pts: [[-30, 0], [30, 0]] }], 20, 2)
    expect(s.length).toBe(21)
    expect(s.every((p: { a: number }) => Math.abs(p.a) <= 20)).toBe(true)
  })

  it('builds the street graph: junctions, joins, ends, signals and crossings', () => {
    const frame = { toTrack: (lat: number, lon: number) => [lon * 1e5, lat * 1e5] }
    const els = [
      { type: 'way', id: 1, tags: { highway: 'primary', lanes: '4' }, line: [[-0.001, 0], [0, 0], [0.001, 0]] },
      { type: 'way', id: 2, tags: { highway: 'residential' }, line: [[0, 0], [0, 0.001]] },
      { type: 'way', id: 3, tags: { highway: 'residential' }, line: [[0, 0.001], [0.0005, 0.0015]] },
      { type: 'way', id: 4, tags: { railway: 'tram' }, line: [[-0.001, 0.0001], [0.001, 0.0001]] },
      { type: 'node', id: 5, tags: { highway: 'traffic_signals' }, lat: 0, lon: 0 },
      { type: 'node', id: 6, tags: { highway: 'crossing', crossing: 'zebra' }, lat: 0, lon: 0.001 }
    ]
    const s = deriveStreets(els, frame, 2000)
    expect(s.ways).toHaveLength(3)
    expect(s.junctions).toEqual([[0, 0, 3]])
    expect(s.joins).toHaveLength(1)
    expect(s.ends.length).toBe(3)
    expect(s.signals).toHaveLength(1)
    expect(s.crossings[0][2]).toBe(1)
    expect(s.tram).toHaveLength(1)
  })
})
