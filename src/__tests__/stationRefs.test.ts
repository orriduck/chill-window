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
    const farRaw = {
      elements: [
        { type: 'way', id: 1, tags: { building: 'yes', height: '20' }, bounds: { minlat: 0.0270, minlon: -0.0001, maxlat: 0.0271, maxlon: 0.0001 } },
        { type: 'way', id: 2, tags: { building: 'yes', height: '20' }, bounds: { minlat: -0.0271, minlon: -0.0001, maxlat: -0.0270, maxlon: 0.0001 } }
      ]
    }
    const rail = [[[0, -100], [0, 100]]]
    const out = analyseRings({ near, farRaw, frame, railLines: rail, ground: null })
    expect(out.rings.C.buildings).toBe(2)
    expect(out.rings.C.visibleFromTrackPct).toBe(50)
    expect(out.cost.total.triangles).toBeGreaterThan(0)
  })
})
