import { expect } from 'vitest'

type Point = readonly [number, number]

/** Ends (along, left) of the South Bay roads that the tests name. The numbers in the labels are old; the ends stay. */
const ENDS: Record<number, readonly [Point, Point]> = {
  3: [[-751, 131], [-416, 180]],
  16: [[-1320, 177], [-421, 84]],
  35: [[-797, 203], [-1070, 201]],
  63: [[-751, 131], [-475, 176]],
  78: [[-1339, 137], [-751, 131]],
  91: [[-198, 14], [-133, 14]],
  108: [[-792, 187], [-1319, 195]],
  117: [[-814, 114], [-772, -105]],
  124: [[-1592, 140], [-1339, 137]],
  125: [[-1319, 188], [-937, 176]],
  137: [[-277, 142], [-240, 49]],
  139: [[-444, 226], [-792, 187]],
  141: [[-628, 189], [-792, 187]],
  142: [[-416, 173], [-381, 185]],
  143: [[-381, 185], [-548, 350]],
  150: [[-132, 20], [-195, 24]],
  151: [[-195, 24], [-250, 206]],
  182: [[-444, 226], [-797, 203]],
  192: [[-133, 29], [-195, 24]],
  241: [[-416, 180], [-381, 185]]
}

/** Index of a road by its place. The order of the survey changes with every new run of roadlevels.py. */
export function bostonRoad(roads: readonly { pts: readonly (readonly number[])[] }[], id: number): number {
  const [from, to] = ENDS[id]
  const off = roads.map(({ pts }) =>
    Math.hypot(pts[0][0] - from[0], pts[0][1] - from[1]) + Math.hypot(pts[pts.length - 1][0] - to[0], pts[pts.length - 1][1] - to[1]))
  const best = off.reduce((k, d, i) => (d < off[k] ? i : k), 0)
  expect(off[best], `road #${id}`).toBeLessThan(40)
  return best
}
