import type { TownLine, TownPlace } from '../../stations/LegTowns'
import { roadMarkingColours } from '../../stations/roadMarkingRules'
import { SOUTH_S } from '../BostonService'

/** Clapboard and brick walls under dark shingle roofs. Estimated: the map has no colour for most houses. */
const look = {
  walls: [0xe9e7e0, 0xdfddd4, 0xd3cfc2, 0xb9c0c2, 0x9fa9ad, 0xc9bf9f, 0x8f9a86, 0x7d8b99, 0x8a4b3f, 0x9c5a48, 0xe3dfd0, 0xb3a88f],
  roofs: [0x3f4246, 0x4b4d50, 0x57534e, 0x35383c, 0x5e5a55],
  hipped: 0.12
}
const dryM = 0.8
const roadPaint = roadMarkingColours('USA')
const slope = { share: 0.4, footM: 3, floorsM: 9 }
const LINES: Record<'worcester' | 'north', TownLine> = {
  worcester: { towns: () => import('./towns/west').then(m => m.TOWNS), roads: () => import('./towns/westRoads').then(m => m.ROADS), look, dryM, slope, roadPaint },
  north: { towns: () => import('./towns/north').then(m => m.TOWNS), roads: () => import('./towns/northRoads').then(m => m.ROADS), look, dryM, slope, roadPaint }
}
/** Brings the start of both legs, 72.5 km before Boston South, to a positive distance. */
const LEAD_M = 74_000

export function portlandTowns(leg: 'worcester' | 'north'): (s: number) => TownPlace {
  return s => ({ line: LINES[leg], past: s - SOUTH_S + LEAD_M, toGame: m => m + LEAD_M })
}
