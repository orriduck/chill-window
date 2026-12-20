import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { MAJOR, expectedWidthM, kitJunctions, matchPoints, measureTile, readWay, sampleWays, wayGaps } from '../../scripts/lib/roadMetrics.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { deriveStreets } from '../../tools/station-refs/lib/streets.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { KIT_ROAD_FLAG_BRIDGE, KIT_ROAD_FLAG_ONEWAY, buildKit, encodeRoadFlags, isSubsurfaceRoad, roadHalfWidthDm } from '../../tools/station-refs/lib/kit.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { makeFrame } from '../../tools/station-refs/lib/geo.mjs'
import { decodeKitRoad } from '../world/stations/StationKitGeometry'
import { STATION_KIT_IDS, STATION_KIT_PREVIEW_IDS } from '../world/stations/stationKits'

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

  it('filters tunnels, building passages, covered ways and negative layers from surface roads', () => {
    expect(isSubsurfaceRoad({ tunnel: 'yes' })).toBe(true)
    expect(isSubsurfaceRoad({ tunnel: 'building_passage' })).toBe(true)
    expect(isSubsurfaceRoad({ tunnel: 'avalanche_protector' })).toBe(true)
    expect(isSubsurfaceRoad({ covered: 'yes' })).toBe(true)
    expect(isSubsurfaceRoad({ layer: '-1' })).toBe(true)
    expect(isSubsurfaceRoad({ layer: -2 })).toBe(true)
    expect(isSubsurfaceRoad({ tunnel: 'no', covered: 'no', layer: '0' })).toBe(false)
    expect(isSubsurfaceRoad({ bridge: 'yes', layer: '1' })).toBe(false)
    expect(isSubsurfaceRoad({})).toBe(false)
  })

  it('encodes and decodes v2 kit roads (flags + halfWidthDm) and keeps legacy v1 backward compatibility', () => {
    const flags = encodeRoadFlags({ bridge: true, oneway: true, layer: 2 })
    expect(flags & KIT_ROAD_FLAG_BRIDGE).toBe(KIT_ROAD_FLAG_BRIDGE)
    expect(flags & KIT_ROAD_FLAG_ONEWAY).toBe(KIT_ROAD_FLAG_ONEWAY)
    const v2 = decodeKitRoad([2, flags, roadHalfWidthDm('primary', { lanes: 2, oneway: 1 }), 0, 0, 100, 0])
    expect(v2).toMatchObject({ cls: 2, bridge: true, oneway: true, layer: 2, halfWidthM: 3.3, coordOffset: 3 })

    const negFlags = encodeRoadFlags({ layer: -1 })
    expect(decodeKitRoad([4, negFlags, 40, 0, 0, 50, 0]).layer).toBe(-1)

    const v1 = decodeKitRoad([2, 1, 0, 0, 100, 0])
    expect(v1).toMatchObject({ cls: 2, bridge: true, oneway: false, layer: 0, halfWidthM: 5.5, coordOffset: 2 })

    const over = [4, encodeRoadFlags({ bridge: true, layer: 1 }), 33, -1000, 0, 1000, 0]
    const under = [6, encodeRoadFlags({ layer: 0 }), 30, 0, 0, 0, 800]
    expect(kitJunctions([over, under], 500)).toHaveLength(0)
  })

  it('wires streets.json oneway/lanes/width metadata into buildKit and drops underground ways', () => {
    const osm = {
      id: 'test-st',
      name: 'Test',
      attribution: 'OSM',
      license: 'ODbL 1.0',
      frame: { origin: [47.37, 8.54], travelBearingDeg: 0, platformSideInGame: 'left' },
      roads: [
        { cls: 'primary', local: [[0, 0], [100, 0]] },
        { cls: 'primary_link', local: [[0, 30], [80, 30]] },
        { cls: 'primary', tunnel: 'yes', local: [[0, 60], [100, 60]] },
        { cls: 'residential', tunnel: 'building_passage', local: [[0, 80], [40, 80]] },
        { cls: 'service', covered: 'yes', local: [[0, 100], [40, 100]] },
        { cls: 'tertiary', layer: '-1', local: [[0, 120], [80, 120]] }
      ],
      rings: { farTiles: { tileM: 250, rows: [] }, D: { tall: [], landmarks: [] }, skyline: { far: [], outer: [], terrain: [] } }
    }
    const streets = {
      frame: { origin: [47.37, 8.54], travelBearingDeg: 0 },
      classes: ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'pedestrian', 'service', 'busway', 'road', 'motorway_link', 'trunk_link', 'primary_link'],
      ways: [
        // primary oneway 2 lanes => 6.5 m total => half 3.25 m -> 33 dm
        [1, 2, 2, -1, 1, 1, 0, 0, 0, 0, 1000, 0],
        // primary_link untagged => 6.0 m total => half 3.0 m -> 30 dm (not 11 m primary width!)
        [2, 14, -1, -1, 1, 1, 0, 0, 0, 300, 800, 300]
      ]
    }
    const kit = buildKit(osm, null, streets, null, null)
    expect(kit.roads).toHaveLength(2)
    const r0 = decodeKitRoad(kit.roads[0])
    const r1 = decodeKitRoad(kit.roads[1])
    expect(r0).toMatchObject({ cls: 2, oneway: true, bridge: false, layer: 0, halfWidthM: 3.3, coordOffset: 3 })
    expect(r1).toMatchObject({ cls: 2, oneway: true, bridge: false, layer: 0, halfWidthM: 3.0, coordOffset: 3 })
  })

  it('keeps live station kits free of tunnel/subsurface road leaks and shrinks major-road width error', () => {
    const ids = [...STATION_KIT_IDS, ...STATION_KIT_PREVIEW_IDS].filter((id) => existsSync(resolve('public/stations', `${id}.json`)))
    expect(ids.length).toBeGreaterThanOrEqual(STATION_KIT_IDS.length)
    for (const id of ids) {
      const kit = JSON.parse(readFileSync(resolve('public/stations', `${id}.json`), 'utf8')) as { roads: number[][] }
      const osm = JSON.parse(readFileSync(resolve('docs/landscape/stations/osm', `${id}.json`), 'utf8')) as {
        frame: { origin: [number, number]; travelBearingDeg: number }
        roads: { cls: string; tunnel?: string; covered?: string; layer?: string; local: [number, number][] }[]
      }
      const kitKeys = new Set<string>()
      let badRows = 0
      for (const row of kit.roads) {
        if (row.length % 2 !== 1 || row.length < 7) { badRows++; continue }
        const dec = decodeKitRoad(row)
        if (dec.layer < 0 || dec.halfWidthM < 1 || dec.halfWidthM > 16) badRows++
        kitKeys.add(`${row[3]},${row[4]}:${row[row.length - 2]},${row[row.length - 1]}`)
      }
      expect(badRows, `${id} invalid v2 road rows`).toBe(0)
      // Every tunnel / building_passage / covered=yes / layer<0 road in osm/<id>.json must be excluded unless an identical surface span exists.
      const surfaceKeys = new Set(
        osm.roads
          .filter((r) => !isSubsurfaceRoad(r) && r.local?.length >= 2)
          .map((r) => `${Math.round(r.local[0][0] * 10)},${Math.round(r.local[0][1] * 10)}:${Math.round(r.local.at(-1)![0] * 10)},${Math.round(r.local.at(-1)![1] * 10)}`)
      )
      let leaked = 0
      for (const r of osm.roads) {
        if (!isSubsurfaceRoad(r) || !r.local || r.local.length < 2) continue
        const k = `${Math.round(r.local[0][0] * 10)},${Math.round(r.local[0][1] * 10)}:${Math.round(r.local.at(-1)![0] * 10)},${Math.round(r.local.at(-1)![1] * 10)}`
        if (kitKeys.has(k) && !surfaceKeys.has(k)) leaked++
      }
      expect(leaked, `${id} tunnel leak count`).toBe(0)
    }

    // Verify sharp median width-error reduction on dual-carriageway hubs.
    for (const id of ['zurich-hb', 'plovdiv', 'basel-sbb']) {
      const kit = JSON.parse(readFileSync(resolve('public/stations', `${id}.json`), 'utf8')) as { roads: number[][] }
      const osm = JSON.parse(readFileSync(resolve('docs/landscape/stations/osm', `${id}.json`), 'utf8'))
      const str = JSON.parse(readFileSync(resolve('docs/landscape/stations/streets', `${id}.json`), 'utf8'))
      const sf = makeFrame(str.frame.origin[0], str.frame.origin[1], str.frame.travelBearingDeg)
      const of = makeFrame(osm.frame.origin[0], osm.frame.origin[1], osm.frame.travelBearingDeg)
      const sfe = Math.sin((str.frame.travelBearingDeg * Math.PI) / 180)
      const sfn = Math.cos((str.frame.travelBearingDeg * Math.PI) / 180)
      const toOsm = (sa: number, sl: number): [number, number] => {
        const [lat, lon] = sf.fromEN(sa * sfe - sl * sfn, sa * sfn + sl * sfe)
        return of.toTrack(lat, lon)
      }
      const grid = new Map<string, [number, number][]>()
      const cell = 20
      const lines = kit.roads.map((row) => {
        const dec = decodeKitRoad(row)
        const pts: [number, number][] = []
        for (let i = dec.coordOffset; i + 1 < row.length; i += 2) pts.push([row[i] / 10, row[i + 1] / 10])
        return { w: dec.halfWidthM * 2, pts }
      })
      lines.forEach((ln, li) => {
        for (let i = 0; i + 1 < ln.pts.length; i++) {
          const [x0, y0] = ln.pts[i], [x1, y1] = ln.pts[i + 1]
          for (let gx = Math.floor(Math.min(x0, x1) / cell); gx <= Math.floor(Math.max(x0, x1) / cell); gx++)
            for (let gy = Math.floor(Math.min(y0, y1) / cell); gy <= Math.floor(Math.max(y0, y1) / cell); gy++) {
              const k = `${gx},${gy}`
              let b = grid.get(k)
              if (!b) grid.set(k, (b = []))
              b.push([li, i])
            }
        }
      })
      const errs: number[] = []
      for (const wr of str.ways) {
        const way = readWay(wr, str.classes)
        if (way.tunnel || way.layer < 0 || !MAJOR.has(way.cls)) continue
        const mp = way.pts[Math.floor(way.pts.length / 2)]
        const mid = toOsm(mp[0], mp[1])
        const ca = Math.floor(mid[0] / cell), cl = Math.floor(mid[1] / cell)
        let bestW: number | null = null
        let bestD = 8
        for (let da = -1; da <= 1; da++)
          for (let dl = -1; dl <= 1; dl++)
            for (const [li, pi] of grid.get(`${ca + da},${cl + dl}`) ?? []) {
              const [x0, y0] = lines[li].pts[pi], [x1, y1] = lines[li].pts[pi + 1]
              const dx = x1 - x0, dy = y1 - y0, q = dx * dx + dy * dy
              const t = q > 0 ? Math.max(0, Math.min(1, ((mid[0] - x0) * dx + (mid[1] - y0) * dy) / q)) : 0
              const d = Math.hypot(mid[0] - x0 - t * dx, mid[1] - y0 - t * dy)
              if (d < bestD) { bestD = d; bestW = lines[li].w }
            }
        if (bestW !== null) {
          const exp = expectedWidthM(way)
          errs.push(Math.abs(bestW - exp) / exp)
        }
      }
      errs.sort((a, b) => a - b)
      const medianErr = errs[errs.length >> 1]
      expect(medianErr, `${id} major-road median width error`).toBeLessThanOrEqual(0.05)
    }
  }, 30_000)
})
