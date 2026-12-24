import { describe, expect, it } from 'vitest'
// @ts-expect-error -- pure-Node ESM tool without TypeScript declaration file
import { chainCoastlines, coastlineWaterPolygons, signedAreaEN } from '../../../tools/station-refs/lib/coastline.mjs'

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
})
