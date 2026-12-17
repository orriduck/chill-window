import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node tool without TypeScript declaration file
import { clipRingToSquare, joinRings, makeFrame, principalAxisDeg, simplifyIndices } from '../../tools/station-refs/lib/geo.mjs'
// @ts-expect-error -- ESM Node tool without TypeScript declaration file
import { nameScore } from '../../tools/station-refs/lib/osm.mjs'
// @ts-expect-error -- ESM Node tool without TypeScript declaration file
import { Raster } from '../../tools/station-refs/lib/raster.mjs'
// @ts-expect-error -- ESM Node tool without TypeScript declaration file
import { analyseRings } from '../../tools/station-refs/lib/rings.mjs'
// @ts-expect-error -- ESM Node tool without TypeScript declaration file
import { classifyPhoto } from '../../tools/station-refs/lib/visual.mjs'
// @ts-expect-error -- ESM Node tool without TypeScript declaration file
import { snapToTrack, stationHeight } from '../../tools/station-refs/lib/derive.mjs'
// @ts-expect-error -- ESM Node tool without TypeScript declaration file
import { commonsHeading } from '../../tools/station-refs/lib/viewpoints.mjs'

describe('station reference pipeline helpers', () => {
  it('maps lat/lon into the track-local frame and back', () => {
    const f = makeFrame(47.378, 8.54, 90)
    const [e, n] = f.toEN(47.378, 8.55)
    const [along, left] = f.enToTrack(e, n)
    expect(along).toBeGreaterThan(700)
    expect(Math.abs(left)).toBeLessThan(1e-6)
    const [lat, lon] = f.fromEN(e, n)
    expect(lat).toBeCloseTo(47.378, 6)
    expect(lon).toBeCloseTo(8.55, 6)
    expect(f.enToTrack(0, 100)[1]).toBeCloseTo(100, 6)
  })

  it('simplifies, joins and clips geometry', () => {
    const line = [[0, 0], [1, 0.01], [2, 0], [3, 5]]
    expect(simplifyIndices(line, 0.1)).toEqual([0, 2, 3])
    const rings = joinRings([[[0, 0], [1, 0]], [[1, 1], [1, 0]], [[1, 1], [0, 1], [0, 0]]])
    expect(rings).toHaveLength(1)
    expect(rings[0][0]).toEqual(rings[0][rings[0].length - 1])
    expect(clipRingToSquare([[-5, -5], [5, -5], [5, 5], [-5, 5]], 2).every(([x, y]: number[]) => Math.abs(x) <= 2 && Math.abs(y) <= 2)).toBe(true)
    expect(principalAxisDeg([[[0, 0], [100, 0]]])).toBeCloseTo(90, 6)
  })

  it('matches station names across scripts and suffixes', () => {
    expect(nameScore(['Zürich HB'], { name: 'Zürich Hauptbahnhof' })).toBeGreaterThan(0.3)
    expect(nameScore(['Suzhou North', '苏州北站'], { name: '苏州北' })).toBeGreaterThan(0.8)
    expect(nameScore(['Wien Hauptbahnhof'], { name: 'Linz Hauptbahnhof' })).toBe(0)
  })

  it('classifies photo titles', () => {
    expect(classifyPhoto('Aerial view of the station')).toBe('aerial')
    expect(classifyPhoto('Bahnsteig 3')).toBe('platform')
    expect(classifyPhoto('Bahnhofstrasse at night')).toBe('street')
  })

  it('writes an indexed PNG', () => {
    const r = new Raster(16, 100, ['#000000', '#ffffff'])
    r.fillRings([[[-50, -50], [50, -50], [50, 50], [-50, 50]]], 1)
    const png = r.toPng()
    expect(png.subarray(1, 4).toString('ascii')).toBe('PNG')
    expect(r.px.filter((v: number) => v === 1).length).toBe(64)
  })

  it('hides a far building behind a taller near one', () => {
    const frame = makeFrame(0, 0, 0)
    const near = [{ e: 0, n: 300, r: 30, h: 40, src: 0, area: 900, ring: 'A', verts: 4, vertsSimplified: 4, pitched: false }]
    const far = [
      { e: 0, n: 3000, r: 8, h: 20, src: 0, area: 200, ring: 'C' },
      { e: 0, n: -3000, r: 8, h: 20, src: 0, area: 200, ring: 'C' }
    ]
    const outer = [{ e: 7000, n: 0, r: 20, h: 120, src: 0, area: 1600, ring: 'D' }]
    const rail = [[[0, -100], [0, 100]]]
    const out = analyseRings({ near, far, outer, frame, railLines: rail, ground: null })
    expect(out.rings.C.buildings).toBe(2)
    expect(out.rings.C.visibleFromTrackPct).toBe(50)
    expect(out.rings.D.buildings).toBe(1)
    expect(out.rings.D.visibleFromTrackPct).toBe(100)
    expect(out.cost.total.triangles).toBeGreaterThan(0)
  })
  it('moves the card origin from the station building onto the nearest open-air track', () => {
    const frame = makeFrame(47.5, 7.6, 90)
    const line = (left: number) => [-300, 300].map((a) => frame.fromEN(a, left)).map(([lat, lon]) => [lon, lat])
    const raw = {
      elements: [
        { type: 'way', id: 1, tags: { railway: 'rail', usage: 'main' }, line: line(-140) },
        { type: 'way', id: 2, tags: { railway: 'rail', service: 'siding' }, line: line(-42) },
        { type: 'way', id: 3, tags: { railway: 'rail', service: 'yard' }, line: line(-20) },
        { type: 'way', id: 4, tags: { railway: 'rail', tunnel: 'yes' }, line: line(-5) }
      ]
    }
    const st = { bearingFromPrevDeg: 90, bearingToNextDeg: 90 }
    const snapped = snapToTrack(st, { lat: 47.5, lon: 7.6 }, raw)
    expect(snapped.snap.track).toBe('way/2')
    expect(Math.abs(makeFrame(47.5, 7.6, 90).toTrack(snapped.lat, snapped.lon)[1] + 42)).toBeLessThan(0.2)
  })

  it('gives station buildings the measured station level height', () => {
    expect(stationHeight({ building: 'train_station', 'building:levels': '2' }).h).toBe(8)
    expect(stationHeight({ building: 'train_station', height: '20', min_height: '6' })).toMatchObject({ h: 20, minH: 6 })
  })

  it('reads the camera heading from a Commons location template', () => {
    expect(commonsHeading('{{Location|53.95|-1.09|heading:180}}')).toBe(180)
    expect(commonsHeading('{{Location dec|47.5|7.6|heading:NE}}')).toBe(45)
    expect(commonsHeading('{{Camera location|47.5|7.6|heading:-10}}')).toBe(350)
    expect(commonsHeading('{{Object location|47.5|7.6|heading:90}}')).toBeNull()
    expect(commonsHeading('{{Location|47.5|7.6}}')).toBeNull()
  })
})
