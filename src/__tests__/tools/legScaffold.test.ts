import { describe, expect, it } from 'vitest'
import {
  TILE_SIZE_PX,
  computeTilePlan,
  esriTileUrl,
  latToTileY,
  lonToTileX,
  metersPerPixel,
  parseBbox,
  tileXToLon,
  tileYToLat
  // @ts-expect-error -- ESM Node script without TypeScript declaration file
} from '../../../tools/audit/fetchRefTile.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { escapeHtml, render3wayHtml, sanitizeImageSrc } from '../../../tools/audit/render3wayHtml.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { classifyFaultRow, extractStructuralBlockers, renderTriageMarkdown, triageLegsData } from '../../../tools/station-refs/lib/legTriage.mjs'

describe('fetchRefTile Web Mercator math & planning (offline)', () => {
  it('round-trips WGS84 lon/lat through Web Mercator tile coordinates', () => {
    const samples = [
      { lat: 0, lon: 0, zoom: 12 },
      { lat: 47.378101, lon: 8.539364, zoom: 17 },
      { lat: 41.8781, lon: -87.6298, zoom: 16 },
      { lat: -33.8688, lon: 151.2093, zoom: 15 }
    ]
    for (const s of samples) {
      const tx = lonToTileX(s.lon, s.zoom)
      const ty = latToTileY(s.lat, s.zoom)
      expect(tileXToLon(tx, s.zoom)).toBeCloseTo(s.lon, 6)
      expect(tileYToLat(ty, s.zoom)).toBeCloseTo(s.lat, 6)
    }
  })

  it('computes accurate Web Mercator meters-per-pixel scaled by cos(lat)', () => {
    const eq = metersPerPixel(0, 0)
    // Exact WGS84 equator / 256 px
    expect(eq).toBeCloseTo(156543.033928, 3)
    const zurichZ17 = metersPerPixel(47.3781, 17)
    expect(zurichZ17).toBeCloseTo((eq / 2 ** 17) * Math.cos((47.3781 * Math.PI) / 180), 6)
    expect(zurichZ17).toBeGreaterThan(0.75)
    expect(zurichZ17).toBeLessThan(0.85)
  })

  it('plans exact north-up pixel crop, WGS84 bbox, and ground dimensions from lat/lon/halfM', () => {
    const plan = computeTilePlan({ lat: 47.378101, lon: 8.539364, zoom: 17, halfM: 200 })
    expect(plan.northUp).toBe(true)
    expect(plan.bbox[0]).toBeLessThan(plan.center.lon)
    expect(plan.bbox[2]).toBeGreaterThan(plan.center.lon)
    expect(plan.bbox[1]).toBeLessThan(plan.center.lat)
    expect(plan.bbox[3]).toBeGreaterThan(plan.center.lat)
    expect(plan.center.lat).toBeCloseTo(47.378101, 4)
    expect(plan.center.lon).toBeCloseTo(8.539364, 4)
    expect(plan.groundWidthM).toBeCloseTo(400, 0)
    expect(plan.groundHeightM).toBeCloseTo(400, 0)
    expect(plan.pixelSize.width).toBe(plan.crop.width)
    expect(plan.pixelSize.height).toBe(plan.crop.height)
    expect(plan.grid.tileCount).toBe(plan.tiles.length)
    expect(plan.crop.x).toBeGreaterThanOrEqual(0)
    expect(plan.crop.y).toBeGreaterThanOrEqual(0)
    expect(plan.crop.x + plan.crop.width).toBeLessThanOrEqual(plan.grid.cols * TILE_SIZE_PX)
    expect(plan.crop.y + plan.crop.height).toBeLessThanOrEqual(plan.grid.rows * TILE_SIZE_PX)
    expect(plan.tiles[0].url).toBe(esriTileUrl(plan.tiles[0].z, plan.tiles[0].x, plan.tiles[0].y))
    expect(plan.tiles[0].url).toContain('server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/17/')
  })

  it('plans exact bbox crop and validates bbox ordering', () => {
    const bbox = parseBbox('8.535,47.376,8.543,47.381')
    const plan = computeTilePlan({ bbox, zoom: 17 })
    // Snapped outward to integer pixels, so final bbox strictly covers requested bbox
    expect(plan.bbox[0]).toBeLessThanOrEqual(bbox[0])
    expect(plan.bbox[1]).toBeLessThanOrEqual(bbox[1])
    expect(plan.bbox[2]).toBeGreaterThanOrEqual(bbox[2])
    expect(plan.bbox[3]).toBeGreaterThanOrEqual(bbox[3])
    expect(plan.groundWidthM).toBeGreaterThan(500)
    expect(plan.groundHeightM).toBeGreaterThan(500)
    expect(() => parseBbox('8.55,47.37,8.53,47.38')).toThrow(/west/)
    expect(() => parseBbox('8.53,47.39,8.55,47.37')).toThrow(/south/)
  })
})

describe('render3wayHtml escaping & required panes', () => {
  it('escapes HTML/script injection and rejects unsafe image URLs', () => {
    expect(escapeHtml('<script>"x"&\'y\'</script>')).toBe('&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/script&gt;')
    expect(sanitizeImageSrc('javascript:alert(1)')).toBe('')
    expect(sanitizeImageSrc('data:text/html,<script>x</script>')).toBe('')
    expect(sanitizeImageSrc('data:image/jpeg;base64,abc123')).toBe('data:image/jpeg;base64,abc123')
    expect(sanitizeImageSrc('https://example.com/a.jpg')).toBe('https://example.com/a.jpg')
    expect(sanitizeImageSrc('shots/before.png')).toBe('shots/before.png')

    const html = render3wayHtml({
      title: 'Audit <img src=x onerror=alert(1)>',
      tabs: [
        {
          id: 'tab-1',
          title: 'Station <b>One</b>',
          note: '</script><script>alert(2)</script>',
          real: { src: 'ref.jpg', caption: 'Real "satellite"' },
          before: { src: 'before.png' },
          after: { src: 'javascript:alert(3)' },
          obliques: [{ label: 'Bridge <close>', src: 'oblique.png', caption: "pier 'A'" }],
          meta: {
            zoom: 17,
            bbox: [8.53, 47.37, 8.55, 47.39],
            groundWidthM: 400,
            groundHeightM: 400,
            pixelSize: { width: 512, height: 512 },
            metersPerPixel: 0.781,
            retrievedAtUtc: '2026-12-31T12:00:00Z',
            attribution: 'Tiles © Esri'
          }
        }
      ]
    })

    // Raw HTML injection payloads must never appear unescaped.
    expect(html).not.toContain('<img src=x onerror=alert(1)>')
    expect(html).not.toContain('<b>One</b>')
    expect(html).not.toContain('</script><script>alert(2)</script>')
    expect(html).not.toContain('javascript:alert(3)')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(html).toContain('Station &lt;b&gt;One&lt;/b&gt;')
    expect(html).toContain('&lt;/script&gt;&lt;script&gt;alert(2)&lt;/script&gt;')
    expect(html).toContain('Station \\u003cb\\u003eOne\\u003c/b\\u003e')

    // Required panes must all be present.
    expect(html).toContain('data-pane="real"')
    expect(html).toContain('data-pane="before"')
    expect(html).toContain('data-pane="after"')
    expect(html).toContain('data-pane="oblique"')
    expect(html).toContain('Real Satellite Ref')
    expect(html).toContain('Before (North-Up)')
    expect(html).toContain('After (North-Up)')
    expect(html).toContain('Oblique Closeups (1)')
    expect(html).toContain('400 × 400 m')
    expect(html).toContain('fetched 2026-12-31')
  })
})

describe('legTriage systemic clustering & P0-first ranking', () => {
  const fixtureLegs = [
    {
      id: 'leg-alpha',
      corridor: 'Corridor North',
      legKm: 100,
      pass1: {
        failures: [
          '[Station bearings] alpha (from): kit travelBearingDeg 114.9° diverges 112.8° from traced leg-alpha heading 2.1° (limit < 45°)',
          '[Terrain voids/grade] 5 DEM void cell(s) (< -150 m) in scape.ts'
        ]
      },
      rows: [
        { kind: 'street-gap', level: 'P0', km: 20.1, right: 30, size: 150, deg: 20, seen: 'seat', what: '150 m of a street of class 6 are on the map and not drawn' },
        { kind: 'street-gap', level: 'P0', km: 20.2, right: 32, size: 180, deg: 21, seen: 'seat', what: '180 m of a street of class 6 are on the map and not drawn' },
        { kind: 'street-gap', level: 'P0', km: 55.0, right: 18, size: 40, deg: 15, seen: 'seat', what: '40 m are missing between two ends of a street of class 2' },
        { kind: 'bridge-end-in-air', level: 'P0', km: 20.15, right: 25, size: 30, deg: 40, seen: 'seat', what: 'a bridge of class 0 over the line ends 30.0 m over the land behind it' },
        { kind: 'thing-in-train', level: 'P0', km: 12.5, right: 4, size: 5, lat: 41.1, lon: -88.2, seen: 'seat', what: 'a pier, wall or mast of a street stands 0.1 to 2.0 m over the right rail, where the train passes' }
      ]
    },
    {
      id: 'leg-beta',
      corridor: 'Corridor South',
      legKm: 80,
      runLog: 'Error [ERR_MODULE_NOT_FOUND]: Cannot find module ./registration',
      rows: [
        // Ungraded rows should be auto-graded via faults.mjs.
        { kind: 'street-gap', km: 40.0, right: 28, size: 220, seen: 'seat', what: '220 m of a street of class 6 are on the map and not drawn' },
        { kind: 'street-gap', level: 'P1', km: 10.0, right: 40, size: 12, deg: 2.0, seen: 'seat', what: '12 m of a street of class 9 are on the map and not drawn' },
        { kind: 'thing-in-train', km: 5.2, right: 0, size: 6, lat: 46.7, lon: -71.3, seen: 'seat', what: 'a house stands 0.1 to 3.5 m over the right rail, where the train passes' }
      ]
    }
  ]

  it('clusters street-gap by emitter, class, length, distance, and nearby bridge context', () => {
    const info = classifyFaultRow(fixtureLegs[0].rows[0], { legKm: 100, bridgeKms: [20.15], seamKms: [], airKms: [] })
    expect(info.subtype).toBe('unrendered-road')
    expect(info.streetClassName).toBe('residential')
    expect(info.lengthBand).toBe('100-300m')
    expect(info.distanceBand).toBe('25-50m')
    expect(info.contextTags).toContain('bridge')
  })

  it('ranks P0 multipliers first, extracts structural blockers, grades ungraded rows, and sorts thing-in-train', () => {
    const report = triageLegsData(fixtureLegs, { top: 10 })
    expect(report.totals.ungradedConverted).toBe(2)
    expect(report.totals.p0).toBe(7) // 5 from alpha + 2 ungraded-converted from beta

    // Top cluster must be the 3x unrendered class-6 residential street-gap multiplier
    expect(report.worklist[0].kind).toBe('street-gap')
    expect(report.worklist[0].subtype).toBe('unrendered-road')
    expect(report.worklist[0].p0).toBe(3)
    expect(report.worklist[0].affectedLegCount).toBe(2)

    // P0 clusters must always precede P1-only clusters
    for (let i = 1; i < report.worklist.length; i++) {
      expect(report.worklist[i - 1].p0).toBeGreaterThanOrEqual(report.worklist[i].p0)
    }

    // Structural blockers explicitly extracted
    const blockerKinds = report.structuralBlockers.map((b: { kind: string }) => b.kind)
    expect(blockerKinds).toContain('bearing-mismatch')
    expect(blockerKinds).toContain('dem-void')
    expect(blockerKinds).toContain('pass1-esm-error')
    expect(report.structuralBlockers.find((b: { kind: string; count: number }) => b.kind === 'dem-void')?.count).toBe(5)

    // thing-in-train exact entries sorted by legId + km
    expect(report.thingInTrain).toHaveLength(2)
    expect(report.thingInTrain[0].legId).toBe('leg-alpha')
    expect(report.thingInTrain[0].subtype).toBe('pier-wall-mast')
    expect(report.thingInTrain[1].legId).toBe('leg-beta')
    expect(report.thingInTrain[1].subtype).toBe('house')
    expect(report.thingInTrain[1].lat).toBe(46.7)

    // Markdown rendering contains key headings & blockers
    const md = renderTriageMarkdown(report, { sourceLabel: 'fixture' })
    expect(md).toContain('## Structural Blockers')
    expect(md).toContain('unrendered-road')
    expect(md).toContain('bridge-end-in-air')
    expect(md).toContain('thing-in-train')
  })

  it('supports corridor and fault filters', () => {
    const filtered = triageLegsData(fixtureLegs, { corridor: 'north', fault: 'street-gap', top: 5 })
    expect(filtered.totals.legs).toBe(1)
    expect(filtered.totals.total).toBe(3)
    expect(filtered.worklist.every((c: { kind: string }) => c.kind === 'street-gap')).toBe(true)

    const blockers = extractStructuralBlockers('x', { failures: ['[Rail heights] x: the line moved: run with --fetch'] })
    expect(blockers[0]).toMatchObject({ kind: 'rail-heights-moved', level: 'P0' })
  })
})
