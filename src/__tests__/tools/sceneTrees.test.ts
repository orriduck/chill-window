import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { greensOf, guides, treesOf } from '../../../tools/scene/plan.mjs'

type P = [number, number]

function makePlace(elements: unknown[], gameTrees: [number, number, number, string][] = []) {
  const reach = 150
  const left = 0
  return {
    km: 10,
    left,
    reach,
    osm: { elements },
    toPlan: (p: { a: number; l: number }): P => [p.a, p.l],
    near: (pts: P[]) => pts.some(([a, l]) => Math.abs(a) < reach && Math.abs(l - left) < reach),
    plan: {
      rail: [[-150, 0], [150, 0]] as P[],
      track2: 0,
      streets: [],
      houses: [],
      trees: gameTrees
    }
  }
}

describe('scene tree extraction and guide overlay', () => {
  it('extracts woods, scrub, enclosing forests, tree rows and single trees with radii', () => {
    const place = makePlace([
      {
        type: 'way',
        id: 1,
        tags: { natural: 'wood', name: 'Trackside Wood', leaf_type: 'mixed' },
        geometry: [{ a: -40, l: 20 }, { a: 40, l: 20 }, { a: 40, l: 80 }, { a: -40, l: 80 }, { a: -40, l: 20 }]
      },
      {
        type: 'way',
        id: 2,
        tags: { natural: 'scrub' },
        geometry: [{ a: 10, l: -50 }, { a: 30, l: -50 }, { a: 30, l: -20 }, { a: 10, l: -20 }, { a: 10, l: -50 }]
      },
      {
        type: 'relation',
        id: 3,
        tags: { landuse: 'forest', name: 'Big Forest' },
        members: [
          {
            role: 'outer',
            geometry: [{ a: -500, l: -500 }, { a: 500, l: -500 }, { a: 500, l: 500 }, { a: -500, l: 500 }, { a: -500, l: -500 }]
          }
        ]
      },
      {
        type: 'way',
        id: 4,
        tags: { natural: 'tree_row', leaf_type: 'broadleaved' },
        geometry: [{ a: -60, l: 15 }, { a: 0, l: 18 }, { a: 60, l: 15 }]
      },
      {
        type: 'node',
        id: 5,
        lat: 47.2,
        lon: 8.8,
        a: 12,
        l: -18,
        tags: { natural: 'tree', diameter_crown: '10', species: 'Acer platanoides' }
      },
      {
        type: 'node',
        id: 6,
        lat: 47.2,
        lon: 8.8,
        a: 24,
        l: -22,
        tags: { natural: 'tree', circumference: '2.0' }
      },
      {
        type: 'node',
        id: 7,
        lat: 47.2,
        lon: 8.8,
        a: -10,
        l: -14,
        tags: { natural: 'tree' }
      },
      {
        type: 'node',
        id: 8,
        lat: 47.2,
        lon: 8.8,
        a: 300,
        l: 300,
        tags: { natural: 'tree' }
      }
    ])

    const trees = treesOf(place)
    expect(trees.woods.map((w: { id: string; use: string }) => [w.id, w.use])).toEqual([
      ['relation/3', 'landuse=forest'],
      ['way/1', 'natural=wood'],
      ['way/2', 'natural=scrub']
    ])
    expect(trees.rows).toHaveLength(1)
    expect(trees.rows[0].id).toBe('way/4')
    expect(trees.points).toHaveLength(3)
    expect(trees.points[0]).toMatchObject({ id: 'node/5', radiusM: 5, radiusFrom: 'diameter_crown', species: 'Acer platanoides' })
    expect(trees.points[1]).toMatchObject({ id: 'node/6', radiusM: 4, radiusFrom: 'circumference' })
    expect(trees.points[2]).toMatchObject({ id: 'node/7', radiusM: 3.5, radiusFrom: 'default' })
  })

  it('draws real woods, scrub, tree rows, single trees and game trees in guides SVG', () => {
    const place = makePlace([
      {
        type: 'way',
        id: 1,
        tags: { natural: 'wood' },
        geometry: [{ a: -40, l: 20 }, { a: 40, l: 20 }, { a: 40, l: 80 }, { a: -40, l: 80 }, { a: -40, l: 20 }]
      },
      {
        type: 'way',
        id: 2,
        tags: { natural: 'scrub' },
        geometry: [{ a: 10, l: -50 }, { a: 30, l: -50 }, { a: 30, l: -20 }, { a: 10, l: -20 }, { a: 10, l: -50 }]
      },
      {
        type: 'way',
        id: 3,
        tags: { natural: 'tree_row' },
        geometry: [{ a: -60, l: 15 }, { a: 60, l: 15 }]
      },
      {
        type: 'node',
        id: 4,
        lat: 47.2,
        lon: 8.8,
        a: 12,
        l: -18,
        tags: { natural: 'tree', diameter_crown: '8' }
      }
    ], [[10, 20, 3.6, 'street-linden'], [-20, -30, 3.15, 'nordic-spruce']])

    const trees = treesOf(place)
    const px = ([a, l]: P): P => [500 - l * 2, 500 - a * 2]
    const withGame = guides(place, { streets: { rows: [] }, buildings: { rows: [] }, trees }, px, 2, 1000, { game: true })
    expect(withGame).toContain('data-layer="wood"')
    expect(withGame).toContain('fill="#2ecc71"')
    expect(withGame).toContain('stroke-dasharray="5 4"')
    expect(withGame).toContain('data-layer="tree_row"')
    expect(withGame).toContain('data-layer="tree"')
    expect(withGame).toContain('stroke="#38e86c"')
    expect(withGame).toContain('data-layer="game_tree"')
    expect(withGame).toContain('stroke="#d4ff2a"')

    const withoutGame = guides(place, { streets: { rows: [] }, buildings: { rows: [] }, trees }, px, 2, 1000, { game: false })
    expect(withoutGame).toContain('data-layer="wood"')
    expect(withoutGame).not.toContain('data-layer="game_tree"')

    const noTrees = guides(place, { streets: { rows: [] }, buildings: { rows: [] }, trees: null }, px, 2, 1000, { game: true })
    expect(noTrees).not.toContain('data-layer="wood"')
    expect(noTrees).not.toContain('data-layer="game_tree"')
  })

  it('extracts green spaces distinct from woodland and draws them underneath woods', () => {
    const place = makePlace([
      {
        type: 'way',
        id: 10,
        tags: { leisure: 'park', name: 'Lakeside Park' },
        geometry: [{ a: -120, l: -80 }, { a: 120, l: -80 }, { a: 120, l: 80 }, { a: -120, l: 80 }, { a: -120, l: -80 }]
      },
      {
        type: 'way',
        id: 11,
        tags: { landuse: 'meadow' },
        geometry: [{ a: -50, l: 10 }, { a: 20, l: 10 }, { a: 20, l: 50 }, { a: -50, l: 50 }, { a: -50, l: 10 }]
      },
      {
        type: 'relation',
        id: 12,
        tags: { natural: 'grassland' },
        members: [
          {
            role: 'outer',
            geometry: [{ a: -400, l: -400 }, { a: 400, l: -400 }, { a: 400, l: 400 }, { a: -400, l: 400 }, { a: -400, l: -400 }]
          }
        ]
      },
      {
        type: 'way',
        id: 13,
        tags: { leisure: 'pitch' },
        geometry: [{ a: 0, l: -60 }, { a: 30, l: -60 }, { a: 30, l: -40 }, { a: 0, l: -40 }, { a: 0, l: -60 }]
      },
      {
        type: 'way',
        id: 14,
        tags: { landuse: 'forest' },
        geometry: [{ a: -40, l: 20 }, { a: 40, l: 20 }, { a: 40, l: 80 }, { a: -40, l: 80 }, { a: -40, l: 20 }]
      },
      {
        type: 'way',
        id: 15,
        tags: { natural: 'wood' },
        geometry: [{ a: 10, l: 10 }, { a: 30, l: 10 }, { a: 30, l: 30 }, { a: 10, l: 30 }, { a: 10, l: 10 }]
      },
      {
        type: 'way',
        id: 16,
        tags: { leisure: 'park', building: 'yes' },
        geometry: [{ a: -10, l: -10 }, { a: 10, l: -10 }, { a: 10, l: 10 }, { a: -10, l: 10 }, { a: -10, l: -10 }]
      }
    ])

    const greens = greensOf(place)
    const trees = treesOf(place)
    expect(greens.map((g: { id: string; use: string }) => [g.id, g.use])).toEqual([
      ['relation/12', 'natural=grassland'],
      ['way/10', 'leisure=park'],
      ['way/11', 'landuse=meadow'],
      ['way/13', 'leisure=pitch']
    ])

    const px = ([a, l]: P): P => [500 - l * 2, 500 - a * 2]
    const svg = guides(place, { streets: { rows: [] }, buildings: { rows: [] }, greens, trees }, px, 2, 1000, { game: false })
    expect(svg).toContain('data-layer="green"')
    expect(svg).toContain('fill="#7fe5c2"')
    expect(svg).toContain('stroke="#7fe5c2"')
    expect(svg).toContain('data-use="leisure=park"')
    expect(svg).toContain('data-use="natural=grassland"')
    expect(svg.indexOf('data-layer="green"')).toBeLessThan(svg.indexOf('data-layer="wood"'))

    const greensOnly = guides(place, { streets: { rows: [] }, buildings: { rows: [] }, greens, trees: null }, px, 2, 1000, { game: true })
    expect(greensOnly).toContain('data-layer="green"')
    expect(greensOnly).not.toContain('data-layer="wood"')
  })
})

it('marks live tree crowns on the game photo while keeping the street overlay off', () => {
  const place = makePlace([{
    type: 'way', id: 24, tags: { leisure: 'park' },
    geometry: [{ a: 0, l: 0 }, { a: 30, l: 0 }, { a: 30, l: 40 }, { a: 0, l: 40 }, { a: 0, l: 0 }]
  }], [[10, 20, 3.6, 'street-linden']])
  const px = ([a, l]: P): P => [500 - l * 2, 500 - a * 2]
  const lists = { streets: { rows: [] }, buildings: { rows: [] }, greens: greensOf(place), trees: treesOf(place) }
  const photo = guides(place, lists, px, 2, 1000, { game: false, gameTrees: true })
  expect(photo).toContain('data-layer="green"')
  expect(photo).toContain('data-layer="game_tree" cx="460.0" cy="480.0" r="7.2"')
  const hidden = guides(place, { ...lists, trees: null }, px, 2, 1000, { game: false, gameTrees: true })
  expect(hidden).not.toContain('game_tree')
  expect(hidden).toContain('data-layer="green"')
})

it('keeps the intact wood on a guide when a neighbouring relation member was clipped', () => {
  const ring = [{ a: 0, l: 0 }, { a: 8, l: 0 }, { a: 8, l: 10 }, { a: 0, l: 0 }]
  const place = makePlace([{ type: 'relation', id: 23, tags: { natural: 'wood' }, members: [
    { role: 'outer', geometry: [ring[0], null, ring[2], ring[3]] },
    { role: 'outer', geometry: ring }
  ] }])
  expect(treesOf(place).woods).toMatchObject([{ id: 'relation/23', areaM2: 40 }])
})
