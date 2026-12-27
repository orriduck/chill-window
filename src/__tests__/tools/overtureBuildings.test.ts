import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_OVERTURE_RELEASE,
  mergeOvertureSupplement,
  overtureAttribution,
  parseGeojsonSeq
  // @ts-expect-error -- ESM Node script without TypeScript declaration file
} from '../../../tools/station-refs/lib/extract.mjs'
import {
  derive
  // @ts-expect-error -- ESM Node script without TypeScript declaration file
} from '../../../tools/station-refs/lib/derive.mjs'
import {
  deriveCorridor
  // @ts-expect-error -- ESM Node script without TypeScript declaration file
} from '../../../tools/station-refs/lib/corridor.mjs'

const SQUARE_A = [
  [-100.6202, 40.2001],
  [-100.6200, 40.2001],
  [-100.6200, 40.2003],
  [-100.6202, 40.2003],
  [-100.6202, 40.2001]
]

const SQUARE_B = [
  [-100.6194, 40.2002],
  [-100.6192, 40.2002],
  [-100.6192, 40.2004],
  [-100.6194, 40.2004],
  [-100.6194, 40.2002]
]

const SQUARE_C = [
  [-100.6186, 40.2005],
  [-100.6184, 40.2005],
  [-100.6184, 40.2007],
  [-100.6186, 40.2007],
  [-100.6186, 40.2005]
]

function runPythonJson(code: string, input: unknown): unknown {
  const stdout = execFileSync('python3', ['-c', code], {
    input: JSON.stringify(input),
    encoding: 'utf8'
  })
  return JSON.parse(stdout)
}

describe('Overture Maps buildings offline supplement workflow', () => {
  it('maps Overture rows to OSM-compatible geojsonseq, filters OSM footprints when requested, and extracts OSM height map', () => {
    const fixtureRows = [
      {
        id: 'ov-osm-way',
        subtype: 'residential',
        class: 'house',
        height: 6.24,
        num_floors: 2,
        roof_shape: 'gabled',
        facade_material: 'brick',
        facade_color: '#8c4a32',
        roof_color: '#444444',
        roof_material: 'slate',
        is_underground: false,
        sources: [
          { property: '', dataset: 'OpenStreetMap', record_id: 'w552466156@3' },
          { property: '/properties/height', dataset: 'Microsoft ML Buildings', record_id: null }
        ],
        geometry: { type: 'Polygon', coordinates: [SQUARE_A] }
      },
      {
        id: 'ov-osm-rel',
        subtype: 'commercial',
        class: null,
        height: 14.0,
        num_floors: null,
        roof_shape: null,
        facade_material: null,
        facade_color: null,
        roof_color: null,
        roof_material: null,
        is_underground: false,
        sources: [{ property: '', dataset: 'OpenStreetMap', record_id: 'r99123@1' }],
        geometry: { type: 'Polygon', coordinates: [SQUARE_B] }
      },
      {
        id: 'ov-ms-house',
        subtype: 'residential',
        class: 'detached',
        height: 7.46,
        num_floors: 2,
        roof_shape: 'hipped',
        facade_material: 'wood',
        facade_color: '#d8cfc4',
        roof_color: '#5a524c',
        roof_material: 'asphalt',
        is_underground: false,
        sources: [{ property: '', dataset: 'Microsoft ML Buildings', record_id: null }],
        geometry: { type: 'Polygon', coordinates: [SQUARE_B] }
      },
      {
        id: 'ov-esri-fallback',
        subtype: 'industrial',
        class: null,
        height: null,
        num_floors: 1,
        roof_shape: 'flat',
        facade_material: null,
        facade_color: null,
        roof_color: null,
        roof_material: null,
        is_underground: false,
        sources: [{ property: '', dataset: 'Esri Community Maps', record_id: 'esri-1' }],
        geometry: { type: 'Polygon', coordinates: [SQUARE_C] }
      },
      {
        id: 'ov-ms-generic',
        subtype: null,
        class: null,
        height: 4.0,
        num_floors: null,
        roof_shape: null,
        facade_material: null,
        facade_color: null,
        roof_color: null,
        roof_material: null,
        is_underground: false,
        sources: [{ property: '', dataset: 'Microsoft ML Buildings', record_id: null }],
        geometry: { type: 'Polygon', coordinates: [SQUARE_C] }
      },
      {
        id: 'ov-underground',
        subtype: 'service',
        class: null,
        height: 5.0,
        num_floors: null,
        roof_shape: null,
        facade_material: null,
        facade_color: null,
        roof_color: null,
        roof_material: null,
        is_underground: true,
        sources: [{ property: '', dataset: 'Microsoft ML Buildings', record_id: null }],
        geometry: { type: 'Polygon', coordinates: [SQUARE_C] }
      },
      {
        id: 'ov-point',
        subtype: 'residential',
        class: null,
        height: 5.0,
        num_floors: null,
        roof_shape: null,
        facade_material: null,
        facade_color: null,
        roof_color: null,
        roof_material: null,
        is_underground: false,
        sources: [{ property: '', dataset: 'Microsoft ML Buildings', record_id: null }],
        geometry: { type: 'Point', coordinates: [-100.62, 40.2] }
      }
    ]

    const script = [
      'import json, sys',
      'sys.path.insert(0, "tools/station-refs")',
      'from overture_buildings import convert_rows, overture_attribution',
      'rows = json.load(sys.stdin)',
      'non_osm, heights = convert_rows(rows, non_osm_only=True)',
      'all_feats, _ = convert_rows(rows, non_osm_only=False)',
      'print(json.dumps({"non_osm": non_osm, "all_count": len(all_feats), "heights": heights, "attr": overture_attribution()}))'
    ].join(';')

    const res = runPythonJson(script, fixtureRows) as {
      non_osm: Array<{ type: string; geometry: { type: string }; properties: Record<string, string> }>
      all_count: number
      heights: Record<string, number>
      attr: string
    }

    // 2 OSM + 3 valid non-OSM = 5 when non_osm_only=False (underground and Point skipped).
    expect(res.all_count).toBe(5)
    expect(res.non_osm).toHaveLength(3)
    expect(res.non_osm.map((f) => f.properties['@id'])).toEqual([
      'overture:ov-ms-house',
      'overture:ov-esri-fallback',
      'overture:ov-ms-generic'
    ])
    expect(res.non_osm[0].properties).toEqual({
      '@type': 'way',
      '@id': 'overture:ov-ms-house',
      building: 'detached',
      height: '7.5',
      'building:levels': '2',
      'roof:shape': 'hipped',
      'building:material': 'wood',
      'building:colour': '#d8cfc4',
      'roof:colour': '#5a524c',
      'roof:material': 'asphalt'
    })
    expect(res.non_osm[1].properties).toMatchObject({
      '@type': 'way',
      '@id': 'overture:ov-esri-fallback',
      building: 'industrial',
      'building:levels': '1',
      'roof:shape': 'flat'
    })
    expect(res.non_osm[2].properties).toMatchObject({
      '@type': 'way',
      '@id': 'overture:ov-ms-generic',
      building: 'yes',
      height: '4'
    })
    expect(res.heights).toEqual({
      'way/552466156': 6.2,
      'relation/99123': 14
    })
    expect(res.attr).toContain(`release ${DEFAULT_OVERTURE_RELEASE}`)
    expect(res.attr).toContain('Overture Maps Foundation')
    expect(res.attr).toContain('Microsoft ML Buildings')
    expect(res.attr).toContain('Esri Community Maps contributors')
    expect(res.attr).toContain('USGS 3DEP')
  })

  it('merges non-OSM geojsonseq elements and backfills missing OSM way heights without clobbering existing OSM tags', () => {
    const osmElements = [
      {
        type: 'way',
        id: 552466156,
        tags: { building: 'train_station', name: 'McCook Depot', wikidata: 'Q123' },
        polygons: [[SQUARE_A]]
      },
      {
        type: 'way',
        id: 552466157,
        tags: { building: 'commercial', height: '11.5', name: 'Existing Tall Block' },
        polygons: [[SQUARE_B]]
      },
      {
        type: 'way',
        id: 552466158,
        tags: { building: 'office', 'building:levels': '30', name: 'Existing Levels Tower' },
        polygons: [[SQUARE_B]]
      },
      {
        type: 'way',
        id: 9001,
        tags: { railway: 'rail', usage: 'main' },
        line: [[-100.625, 40.2], [-100.615, 40.2]]
      }
    ]

    const geojsonl = [
      JSON.stringify({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [SQUARE_C] },
        properties: { '@type': 'way', '@id': 'overture:ms-1', building: 'house', height: '6.8' }
      }),
      // Duplicate of existing OSM key must not be appended twice.
      JSON.stringify({
        type: 'Feature',
        geometry: { type: 'Polygon', coordinates: [SQUARE_A] },
        properties: { '@type': 'way', '@id': 552466156, building: 'yes' }
      })
    ].join('\n')

    const parsed = parseGeojsonSeq(geojsonl)
    expect(parsed).toHaveLength(2)

    const merged = mergeOvertureSupplement(osmElements, parsed, {
      'way/552466156': 8.4,
      'way/552466157': 4.1,
      'way/552466158': 26.0
    })

    expect(merged.added).toBe(1)
    expect(merged.backfilledHeights).toBe(1)
    expect(merged.elements).toHaveLength(5)

    const station = merged.elements.find((e: { id: unknown }) => e.id === 552466156)
    expect(station.tags).toEqual({
      building: 'train_station',
      name: 'McCook Depot',
      wikidata: 'Q123',
      height: '8.4'
    })
    // Existing OSM height tag stays untouched.
    const existingTall = merged.elements.find((e: { id: unknown }) => e.id === 552466157)
    expect(existingTall.tags.height).toBe('11.5')
    // Existing OSM building:levels tag is not overridden by an ML height estimate.
    const existingLevels = merged.elements.find((e: { id: unknown }) => e.id === 552466158)
    expect(existingLevels.tags.height).toBeUndefined()
    expect(existingLevels.tags['building:levels']).toBe('30')
    // Non-building rail ways stay intact.
    expect(merged.elements.find((e: { id: unknown }) => e.id === 9001)?.tags.railway).toBe('rail')
    // Non-OSM Overture building appended.
    expect(merged.elements.find((e: { id: unknown }) => e.id === 'overture:ms-1')?.tags).toEqual({
      building: 'house',
      height: '6.8'
    })
  })

  it('emits ODbL Overture attribution in derive(), deriveCorridor(), and legtowns.py headers only when supplemented', async () => {
    const attr = overtureAttribution('2026-12-16.0')
    expect(attr.license).toBe('ODbL 1.0')
    expect(attr.overtureRelease).toBe('2026-12-16.0')
    expect(attr.attribution).toBe(
      'Overture Maps Foundation (overturemaps.org, release 2026-12-16.0, ODbL 1.0); © OpenStreetMap contributors (ODbL 1.0); Microsoft ML Buildings (ODbL 1.0); Esri Community Maps contributors (CC BY 4.0); USGS 3DEP (Public Domain)'
    )

    const st = {
      id: 'mccook',
      name: 'McCook',
      localName: 'McCook',
      lat: 40.2,
      lon: -100.62,
      bearingFromPrevDeg: 90,
      bearingToNextDeg: 90,
      platformSide: 'right'
    }
    const resolved = { lat: 40.2, lon: -100.62, method: 'override', offsetFromTableM: 0 }
    const baseElements = [
      { type: 'way', id: 1, tags: { railway: 'rail', usage: 'main' }, line: [[-100.625, 40.2], [-100.615, 40.2]] },
      { type: 'way', id: 2, tags: { building: 'house', height: '7.2' }, polygons: [[SQUARE_A]] }
    ]

    const plain = derive(st, resolved, { raw: { center: { lat: 40.2, lon: -100.62 }, endpoint: 'geofabrik:nebraska', osmBase: '2026-12-26', fetchedAt: '2026-12-27', elements: baseElements }, full: true })
    expect(plain.data.attribution).toBe('© OpenStreetMap contributors')
    expect(plain.data.overtureRelease).toBeUndefined()
    expect(plain.massing.overtureRelease).toBeUndefined()

    const supplemented = derive(st, resolved, {
      raw: {
        center: { lat: 40.2, lon: -100.62 },
        endpoint: 'geofabrik:nebraska',
        osmBase: '2026-12-26',
        fetchedAt: '2026-12-27',
        elements: baseElements,
        buildingsSupplement: { provider: 'overture', release: '2026-12-16.0', added: 1, backfilledHeights: 0 }
      },
      full: true
    })
    expect(supplemented.data.attribution).toBe(attr.attribution)
    expect(supplemented.data.overtureRelease).toBe('2026-12-16.0')
    expect(supplemented.data.license).toBe('ODbL 1.0')
    expect(supplemented.massing.attribution).toBe(attr.attribution)
    expect(supplemented.massing.overtureRelease).toBe('2026-12-16.0')

    // Corridor attribution check using an existing committed line file with mocked empty elements.
    const corPlain = await deriveCorridor({ id: 'albany-rensselaer' }, { elements: [] })
    expect(corPlain.overtureRelease).toBeUndefined()
    const corOverture = await deriveCorridor(
      { id: 'albany-rensselaer' },
      { elements: [], buildingsSupplement: 'overture', overtureRelease: '2026-12-16.0', overtureSupplement: { elements: [], osmHeights: {} } }
    )
    expect(corOverture.attribution).toBe(attr.attribution)
    expect(corOverture.overtureRelease).toBe('2026-12-16.0')
    expect(corOverture.license).toBe('ODbL 1.0')

    // legtowns.py header formatting & CLI flag parsing (pure stdlib check with numpy/PIL stubbed).
    const legtownsCheck = runPythonJson(
      [
        'import json, sys, types',
        'sys.modules["numpy"] = types.ModuleType("numpy")',
        'pil = types.ModuleType("PIL")',
        'pil.Image = object(); pil.ImageDraw = object()',
        'sys.modules["PIL"] = pil',
        'sys.path.insert(0, "tools/station-refs")',
        'import legtowns',
        'pos, sup, rel = legtowns.parse_cli(["line-a", "p.json.gz", "b.geojsonl", "--buildings-supplement", "overture", "--overture-release", "2026-12-16.0"])',
        'print(json.dumps({"plain": legtowns.buildings_credit(), "overture": legtowns.buildings_credit(sup, rel), "pos": pos, "sup": sup, "rel": rel}))'
      ].join(';'),
      {}
    ) as { plain: string; overture: string; pos: string[]; sup: string; rel: string }

    expect(legtownsCheck.plain).toBe('© OpenStreetMap contributors, ODbL 1.0.')
    expect(legtownsCheck.overture).toBe(`${attr.attribution}.`)
    expect(legtownsCheck.pos).toEqual(['line-a', 'p.json.gz', 'b.geojsonl'])
    expect(legtownsCheck.sup).toBe('overture')
    expect(legtownsCheck.rel).toBe('2026-12-16.0')
  })
})
