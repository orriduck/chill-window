import { describe, expect, it } from 'vitest'
// @ts-expect-error -- pure-Node ESM tool without TypeScript declaration file
import { chainCoastlines, coastlineWaterPolygons, signedAreaEN } from '../../tools/station-refs/lib/coastline.mjs'

type Pt = [number, number]

function pointInRing(pt: Pt, ring: Pt[]): boolean {
  const [x, y] = pt
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function isSea(pt: Pt, polys: { rings: Pt[][] }[]): boolean {
  return polys.some((p) => pointInRing(pt, p.rings[0]) && !p.rings.slice(1).some((h) => pointInRing(pt, h)))
}

describe('natural=coastline water polygonizer', () => {
  it('returns empty for landlocked features with no coastline tags', () => {
    const feats = [
      { id: 'way/1', tags: { natural: 'water' }, kind: 'area', rings: [[[-100, -100], [100, -100], [100, 100], [-100, 100]]] },
      { id: 'way/2', tags: { highway: 'primary' }, kind: 'line', lines: [[[-500, 0], [500, 0]]] }
    ]
    expect(coastlineWaterPolygons(feats, 1000)).toEqual([])
  })

  it('stitches a straight multi-segment coast with OSM left=land / right=water orientation', () => {
    // Directed West -> East along y = 0: North (y > 0) is LEFT (land), South (y < 0) is RIGHT (water)
    const feats = [
      { id: 'way/1', tags: { natural: 'coastline' }, kind: 'line', lines: [[[-1500, 0], [-200, 0]]] },
      { id: 'way/2', tags: { natural: 'coastline' }, kind: 'line', lines: [[[-200, 0], [400, 0]]] },
      { id: 'way/3', tags: { natural: 'coastline' }, kind: 'line', lines: [[[400, 0], [1500, 0]]] }
    ]
    const polys = coastlineWaterPolygons(feats, 1000)
    expect(polys).toHaveLength(1)
    expect(polys[0].rings).toHaveLength(1)
    expect(isSea([0, 500], polys)).toBe(false)
    expect(isSea([0, -500], polys)).toBe(true)
    expect(isSea([-900, -900], polys)).toBe(true)
    expect(isSea([900, 900], polys)).toBe(false)
    expect(signedAreaEN(polys[0].rings[0])).toBeLessThan(0)
  })

  it('polygonizes a synthetic bay / gulf entering and exiting the same bbox edge', () => {
    // Bay opening to the West (like Gulf of İzmit): enters (-1200, 300) -> east to (400, 300) -> south to (400, -300) -> west to (-1200, -300)
    // Land is north, east, and south of the bay; water is inside the bay (x < 400, |y| < 300)
    const feats = [
      {
        id: 'way/bay1',
        tags: { natural: 'coastline' },
        kind: 'line',
        lines: [[[-1200, 300], [400, 300], [400, -300]]]
      },
      {
        id: 'way/bay2',
        tags: { natural: 'coastline' },
        kind: 'line',
        lines: [[[400, -300], [-1200, -300]]]
      }
    ]
    const polys = coastlineWaterPolygons(feats, 1000)
    expect(polys).toHaveLength(1)
    expect(isSea([0, 0], polys)).toBe(true)
    expect(isSea([-800, 100], polys)).toBe(true)
    expect(isSea([0, 500], polys)).toBe(false)
    expect(isSea([0, -500], polys)).toBe(false)
    expect(isSea([700, 0], polys)).toBe(false)
  })

  it('polygonizes a strait between two shores and carves an interior CCW island as a land hole', () => {
    // West shore (land west = left, water east = right): runs South -> North at x = -400
    // East shore (land east = left, water west = right): runs North -> South at x = +400
    // Island inside the strait centered at (0, 0), radius 100 m, CCW (land inside = left)
    const island: Pt[] = [
      [-100, -100],
      [100, -100],
      [100, 100],
      [-100, 100],
      [-100, -100]
    ]
    const feats = [
      { id: 'way/w', tags: { natural: 'coastline' }, kind: 'line', lines: [[[-400, -1500], [-400, 1500]]] },
      { id: 'way/e', tags: { natural: 'coastline' }, kind: 'line', lines: [[[400, 1500], [400, -1500]]] },
      // Duplicate island emitted as both LineString and Polygon with same id (as osmium export does)
      { id: 'way/isl', tags: { natural: 'coastline', place: 'island' }, kind: 'line', lines: [island] },
      { id: 'way/isl', tags: { natural: 'coastline', place: 'island' }, kind: 'area', rings: [island] }
    ]
    const polys = coastlineWaterPolygons(feats, 1000)
    expect(polys).toHaveLength(1)
    expect(polys[0].rings).toHaveLength(2) // 1 outer strait + 1 deduplicated island hole
    expect(isSea([-700, 0], polys)).toBe(false) // west land
    expect(isSea([700, 0], polys)).toBe(false)  // east land
    expect(isSea([0, 500], polys)).toBe(true)   // strait north of island
    expect(isSea([250, 0], polys)).toBe(true)   // strait east of island
    expect(isSea([0, 0], polys)).toBe(false)    // interior of island is LAND
  })

  it('handles open sea containing only an interior island (whole bbox is water minus island hole)', () => {
    const island: Pt[] = [
      [-120, -80],
      [120, -80],
      [120, 80],
      [-120, 80],
      [-120, -80]
    ]
    const feats = [{ id: 'way/isl', tags: { natural: 'coastline' }, kind: 'line', lines: [island] }]
    const polys = coastlineWaterPolygons(feats, 1000)
    expect(polys).toHaveLength(1)
    expect(polys[0].rings).toHaveLength(2)
    expect(isSea([0, 0], polys)).toBe(false)
    expect(isSea([500, 500], polys)).toBe(true)
  })

  it('chains unordered multi-way open coastlines strictly head-to-tail without reversing', () => {
    const { open, closed } = chainCoastlines([
      [[20, 0], [30, 0]],
      [[0, 0], [10, 0]],
      [[10, 0], [20, 0]]
    ])
    expect(closed).toHaveLength(0)
    expect(open).toHaveLength(1)
    expect(open[0]).toEqual([[0, 0], [10, 0], [20, 0], [30, 0]])
  })
})
