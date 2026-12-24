import type { TownLeg, TownLine, TownPlace } from '../../stations/LegTowns'
import type { PortlandRoute } from './route'
import type { Leg } from './track'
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
const LINES: Record<Leg | 'coast', TownLine> = {
  coast: { towns: () => import('./towns/coast').then(m => m.TOWNS), roads: () => import('./towns/coastRoads').then(m => m.ROADS), look, dryM, roadPaint },
  worcester: { towns: () => import('./towns/west').then(m => m.TOWNS), roads: () => import('./towns/westRoads').then(m => m.ROADS), look, dryM, roadPaint },
  north: { towns: () => import('./towns/north').then(m => m.TOWNS), roads: () => import('./towns/northRoads').then(m => m.ROADS), look, dryM, roadPaint }
}
export function portlandTownFiles(): Promise<unknown>[] {
  return Object.values(LINES).flatMap(line => [line.towns!(), line.roads!()])
}

/** Brings the start of both legs, 72.5 km before Boston South, to a positive distance. */
const LEAD_M = 74_000

/** The houses of one leg. Both legs have theirs near the switch, and the first one draws the shared part. */
export function portlandLeg(route: PortlandRoute | null | undefined, leg: Leg): TownLeg | false | null {
  if (!route) return null
  if (route.leg !== leg && !route.nearFork()) return false
  return {
    leg, place: portlandTowns(route.atPortlandFork && leg === 'worcester' ? 'coast' : leg), on: fn => route.onLeg(leg, fn),
    serves: (_, toS) => !route.nearFork() || (toS > route.forkS ? route.leg === leg : leg === (route.atPortlandFork ? 'north' : 'worcester'))
  }
}

export function portlandTowns(leg: Leg | 'coast'): (s: number) => TownPlace {
  return s => ({ line: LINES[leg], past: s - SOUTH_S + LEAD_M, toGame: m => m + LEAD_M })
}
