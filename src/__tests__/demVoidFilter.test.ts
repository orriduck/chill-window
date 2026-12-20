import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_VOID_THRESHOLD_M,
  filterDemVoids
  // @ts-expect-error -- pure-Node ESM tool without TypeScript declaration file
} from '../../tools/station-refs/lib/terrainGrid.mjs'
import {
  BLOCKED_HOSTS,
  ORTHO_PROVIDERS,
  assertLegalOpenDataUrl,
  buildQaOverlayManifest,
  lonLatToTile,
  selectOrthoProvider,
  tilesForBbox
  // @ts-expect-error -- pure-Node ESM tool without TypeScript declaration file
} from '../../tools/station-refs/lib/qaOverlay.mjs'

const ROOT = resolve(__dirname, '../..')

function flatGrid(n: number, valDm = 0): Int16Array {
  const h = new Int16Array(n * n)
  h.fill(valDm)
  return h
}

describe('Single-pixel DEM void filter (terrainGrid.mjs)', () => {
  it('catches Port Baku-style -191.8 m single-pixel void and fills with 8-neighbor median', () => {
    const n = 5
    const h = flatGrid(n, -122)
    // Exact neighborhood from baku-central.terrain.json around [60, 72] (along=0, left=1800)
    const ci = 2
    const cj = 2
    const neighbors = [
      [-1, -1, -248], [-1, 0, 93], [-1, 1, -134],
      [0, -1, -122], /* center */ [0, 1, -131],
      [1, -1, -122], [1, 0, -104], [1, 1, -122]
    ]
    for (const [di, dj, v] of neighbors) h[(ci + di) * n + (cj + dj)] = v
    h[ci * n + cj] = -1918 // -191.8 m void

    const res = filterDemVoids(h, n)
    expect(DEFAULT_VOID_THRESHOLD_M).toBe(60)
    expect(res.count).toBe(1)
    expect(res.fixed[0]).toMatchObject({ i: ci, j: cj, oldDm: -1918, newDm: -122, minNeighborDm: -248, medianDm: -122 })
    expect(h[ci * n + cj]).toBe(-122)
  })

  it('leaves real mountain peaks and positive ridges untouched', () => {
    const n = 7
    const h = flatGrid(n, 10000) // +1000 m baseline
    h[3 * n + 3] = 12500 // +250 m sharp alpine peak
    h[3 * n + 4] = 11900 // steep ridge shoulder
    const before = new Int16Array(h)

    const res = filterDemVoids(h, n)
    expect(res.count).toBe(0)
    expect(Array.from(h)).toEqual(Array.from(before))
  })

  it('leaves steep escarpments and cliff faces untouched', () => {
    const n = 7
    const h = flatGrid(n, 0)
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        // 150 m sheer drop between columns j=2 and j=3
        h[i * n + j] = j <= 2 ? 1500 : 0
      }
    }
    const before = new Int16Array(h)

    const res = filterDemVoids(h, n)
    expect(res.count).toBe(0)
    expect(Array.from(h)).toEqual(Array.from(before))
  })

  it('leaves narrow river canyons untouched (at least one neighbor stays low)', () => {
    const n = 7
    const h = flatGrid(n, 2000) // +200 m plateau
    // Narrow 1-cell-wide canyon cutting vertically at j = 3, 180 m deep
    for (let i = 0; i < n; i++) h[i * n + 3] = 200
    const before = new Int16Array(h)

    const res = filterDemVoids(h, n)
    expect(res.count).toBe(0)
    expect(Array.from(h)).toEqual(Array.from(before))
  })

  it('leaves border and corner valley-slope cells untouched (Sargans / Tbilisi regression)', () => {
    const n = 5
    const h = flatGrid(n, 13000)
    h[0 * n + 0] = 11500 // corner sloping 150 m lower than all 3 inward neighbors
    h[2 * n + 4] = 12200 // edge sloping 80 m lower than all 5 inward neighbors
    const before = new Int16Array(h)

    const res = filterDemVoids(h, n)
    expect(res.count).toBe(0)
    expect(Array.from(h)).toEqual(Array.from(before))
  })

  it('uses an immutable snapshot so adjacent repairs do not cascade', () => {
    const n = 5
    const h = flatGrid(n, 0)
    h[1 * n + 1] = -800 // -80 m isolated void
    h[3 * n + 3] = -550 // -55 m depression (below threshold 60 m)
    const res = filterDemVoids(h, n, { thresholdM: 60 })
    expect(res.count).toBe(1)
    expect(h[1 * n + 1]).toBe(0)
    expect(h[3 * n + 3]).toBe(-550)
  })

  it('confirms all shipped public/stations/*.terrain.json files contain zero remaining void pixels', () => {
    const dir = join(ROOT, 'public/stations')
    const files = readdirSync(dir).filter((f) => f.endsWith('.terrain.json')).sort()
    expect(files.length).toBeGreaterThanOrEqual(33)
    const found: string[] = []
    for (const file of files) {
      const json = JSON.parse(readFileSync(join(dir, file), 'utf8'))
      const buf = Buffer.from(json.h, 'base64')
      const h = new Int16Array(buf.buffer, buf.byteOffset, buf.byteLength / 2)
      const res = filterDemVoids(h, json.n)
      if (res.count > 0) found.push(`${file}:${JSON.stringify(res.fixed)}`)
    }
    expect(found).toEqual([])
  })
})

describe('Road Stage C open-data QA overlay & KartaView API hygiene', () => {
  it('selects legal open national orthophoto providers for CH, AT, FR, US and falls back cleanly elsewhere', () => {
    expect(selectOrthoProvider('Switzerland')?.id).toBe('swisstopo')
    expect(selectOrthoProvider('Austria')?.id).toBe('basemap-at')
    expect(selectOrthoProvider('France')?.id).toBe('ign')
    expect(selectOrthoProvider('USA')?.id).toBe('naip')
    expect(selectOrthoProvider('Kazakhstan')).toBeNull()
    expect(Object.keys(ORTHO_PROVIDERS).sort()).toEqual(['basemap-at', 'ign', 'naip', 'swisstopo'])
  })

  it('computes Web Mercator tiles and deterministic offline manifests with zero blocked hosts', () => {
    expect(lonLatToTile(8.5402, 47.3779, 16)).toEqual({ x: 34322, y: 22949 })
    expect(tilesForBbox(47.3779, 8.5402, 500, 16).tiles.length).toBeGreaterThanOrEqual(4)

    const cases = [
      { id: 'zurich-hb', name: 'Zürich HB', country: 'Switzerland', lat: 47.3779, lon: 8.5402 },
      { id: 'wien-hbf', name: 'Wien Hbf', country: 'Austria', lat: 48.1852, lon: 16.3765 },
      { id: 'paris-gare-de-lyon', name: 'Paris Gare de Lyon', country: 'France', lat: 48.8443, lon: 2.3744 },
      { id: 'new-york-penn', name: 'New York Penn', country: 'USA', lat: 40.7506, lon: -73.9935 },
      { id: 'aktau-port', name: 'Aktau Port', country: 'Kazakhstan', lat: 43.65, lon: 51.16 }
    ]

    for (const c of cases) {
      const m = buildQaOverlayManifest({ ...c, zoom: 16, halfExtentM: 500 })
      const urls: string[] = [
        ...m.ortho.tiles.map((t: { url: string }) => t.url),
        m.street.panoramax.apiUrl,
        m.street.panoramax.viewerUrl,
        m.street.mapillary.apiUrl,
        m.street.mapillary.viewerUrl,
        m.street.kartaview.apiUrl,
        m.street.kartaview.viewerUrl
      ]
      for (const u of urls) {
        expect(() => assertLegalOpenDataUrl(u)).not.toThrow()
        for (const bad of BLOCKED_HOSTS) expect(u.toLowerCase()).not.toContain(bad)
      }
      expect(m.street.kartaview.apiUrl).toContain('https://api.kartaview.org/2.0/photo/')
      if (c.country === 'Kazakhstan') {
        expect(m.ortho.status).toBe('no-open-national-ortho')
        expect(m.ortho.tileCount).toBe(0)
      } else {
        expect(m.ortho.status).toBe('available')
        expect(m.ortho.tileCount).toBeGreaterThan(0)
      }
    }
  })

  it('rejects Google, EOX CC BY-NC-SA, deprecated openstreetcam.org, and plain HTTP URLs', () => {
    expect(() => assertLegalOpenDataUrl('https://maps.googleapis.com/maps/api/streetview')).toThrow()
    expect(() => assertLegalOpenDataUrl('https://earth.google.com/web/')).toThrow()
    expect(() => assertLegalOpenDataUrl('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/10/1/1.jpg')).toThrow()
    expect(() => assertLegalOpenDataUrl('https://api.openstreetcam.org/2.0/photo/?lat=0&lng=0')).toThrow()
    expect(() => assertLegalOpenDataUrl('http://wmts.geo.admin.ch/tile.jpeg')).toThrow()
  })

  it('confirms tools/station-refs/lib/visual.mjs uses api.kartaview.org and never api.openstreetcam.org', () => {
    const p = join(ROOT, 'tools/station-refs/lib/visual.mjs')
    expect(existsSync(p)).toBe(true)
    const src = readFileSync(p, 'utf8')
    expect(src).toContain('https://api.kartaview.org/2.0/photo/')
    expect(src).not.toContain('openstreetcam.org')
  })
})
