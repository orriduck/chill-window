import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node tool without TypeScript declarations
import { apartmentFronts, streetEvidence } from '../../tools/station-refs/lib/streetEvidence.mjs'
import { ARCH_STYLE, FACADE_STYLES, apartmentStyle } from '../world/stations/StationKitGeometry'

function block() {
  // Door lies on a straight edge and is absent in the simplified card.
  const xy = [[0, 0], [5, 0], [10, 0], [10, 10], [0, 10],
    [0, -5], [10, -5], [0, -1], [10, -1], [10, -3], [0, -3]]
  const nodes = new Map(xy.map((p, i) => ['n' + i, { id: 'n' + i, xy: p, tags: {} as Record<string, string> }]))
  nodes.get('n1')!.tags = { entrance: 'yes' }
  const ways = new Map<string, { id: string; tags: Record<string, string>; refs: string[] }>()
  ways.set('w9', { id: 'w9', tags: { building: 'apartments', 'building:levels': '5' }, refs: ['n0', 'n1', 'n2', 'n3', 'n4', 'n0'] })
  ways.set('w7', { id: 'w7', tags: { highway: 'residential', sidewalk: 'left' }, refs: ['n5', 'n6'] })
  ways.set('w8', { id: 'w8', tags: { 'area:highway': 'footway', surface: 'asphalt' }, refs: ['n7', 'n8', 'n9', 'n10', 'n7'] })
  const source = { nodes, ways, memberships: new Map<string, number>() }
  const building = { id: 'way/9', b: 'apartments', lv: '5', local: [[xy[0], xy[2], xy[3], xy[4], xy[0]]] }
  const row = [160, 0, -1, 0, 4, 0, 0, 100, 0, 100, 100, 0, 100]
  return { source, building, row, record: () => streetEvidence(building, row, source) }
}

describe('offline street evidence', () => {
  it('keeps the attached point, area boundaries and directed sidewalk separate', () => {
    const { record, source } = block()
    const door = record().openings[0]
    expect(door.widthM).toBeNull()
    expect(door.projection).toEqual({ edge: 0, u: 0.5, d: 0 })
    expect(door.section.crossings[0]).toMatchObject({ id: 'w8', rangeM: [1, 3], axisM: null, surface: 'asphalt' })
    expect(door.section.road).toMatchObject({ axisM: 5, rangeM: null, sidewalk: { side: 'left', value: 'yes' } })
    source.ways.get('w7')!.refs.reverse()
    expect(record().openings[0].section.road.sidewalk).toMatchObject({ side: 'right', value: 'no' })
    source.ways.get('w8')!.tags.layer = '1'
    expect(record().openings[0].section.crossings).toEqual([])
    source.memberships.set('n1', 2)
    expect(record().openings[0].section).toBeNull()
  })

  it('distinguishes unknown, explicit no, source disagreement and an invalid row', () => {
    const { source, row, record, building } = block()
    source.nodes.get('n1')!.tags = {}
    expect(record().openings).toBeNull()
    source.nodes.get('n1')!.tags = { entrance: 'no' }
    expect(record().openings[0]).toMatchObject({ entrance: 'no', section: null })
    const compile = () => apartmentFronts({ id: 'x', buildings: [building] }, { id: 'x', a: [row] }, source, () => true)
    expect(compile().fronts).toEqual({ 0: [5, 9] })
    row[5]++
    expect(compile().fronts).toEqual({})
    row[5]--
    source.ways.get('w9')!.tags['building:levels'] = '4'
    expect(record().status).toBe('conflict')
    source.ways.delete('w9')
    expect(record().status).toBe('unknown')
  })

  it('keeps all tagged variants between the legacy and monumental styles', () => {
    const styles = new Set()
    for (let levels = 2; levels <= 10; levels++) {
      for (let way = 1; way <= 5; way++) {
        const style = apartmentStyle([levels, way])!
        expect(style).toBeGreaterThanOrEqual(FACADE_STYLES)
        expect(style).toBeLessThan(ARCH_STYLE)
        expect(Math.floor((style - FACADE_STYLES) / 5) + 2).toBe(levels)
        styles.add(style)
      }
    }
    expect(styles.size).toBe(45)
    expect(apartmentStyle()).toBeNull()
    expect(apartmentStyle([3.5, 123])).toBeNull()
    expect(apartmentStyle([11, 123])).toBeNull()
  })
})
