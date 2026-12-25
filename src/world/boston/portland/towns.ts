import type { TownLeg, TownLine, TownPlace } from '../../stations/LegTowns'
import type { PortlandRoute } from './route'
import type { Leg } from './track'
import { registerPortlandCrossings, type CrossingData } from '../../crossings'
import { roadMarkingColours } from '../../stations/roadMarkingRules'
import { TOWN_LOOKS } from '../../stations/townLooks'
import { SOUTH_S } from '../BostonService'

/** Brings the start of both legs, 7.2 km before Boston South, to a positive distance. */
const LEAD_M = 8_000
const toGame = (m: number) => m + LEAD_M
const loadLegCrossings = (leg: 'coast' | 'north', loader: () => Promise<CrossingData>) => () =>
  loader().then(data => { registerPortlandCrossings(leg, data, toGame); return data })

const look = TOWN_LOOKS.new_england
const dryM = 0.8
const roadPaint = roadMarkingColours('USA')
const LINES: Record<Leg | 'coast', TownLine> = {
  coast: {
    from: 'boston-south',
    towns: () => import('./towns/coast').then(m => m.TOWNS),
    roads: () => import('./towns/coastRoads').then(m => m.ROADS),
    loadCrossings: loadLegCrossings('coast', () => import('./towns/coastCrossings').then(m => m.CROSSINGS)),
    electrified: false,
    look, dryM, roadPaint, brickShare: 1
  },
  west: { from: 'boston-south', towns: () => import('./towns/west').then(m => m.TOWNS), roads: () => import('./towns/westRoads').then(m => m.ROADS), look, dryM, roadPaint, brickShare: 1 },
  north: {
    from: 'boston-south',
    towns: () => import('./towns/north').then(m => m.TOWNS),
    roads: () => import('./towns/northRoads').then(m => m.ROADS),
    loadCrossings: loadLegCrossings('north', () => import('./towns/northCrossings').then(m => m.CROSSINGS)),
    electrified: false,
    look, dryM, roadPaint, brickShare: 1
  }
}
export function portlandTownFiles(): Promise<unknown>[] {
  return Object.values(LINES).flatMap(line => [line.towns!(), line.roads!(), ...(line.loadCrossings ? [line.loadCrossings()] : [])])
}

/** The houses of one leg. Both legs have theirs near the switch, and the first one draws the shared part. */
export function portlandLeg(route: PortlandRoute | null | undefined, leg: Leg): TownLeg | false | null {
  if (!route) return null
  if (route.leg !== leg && !route.nearFork()) return false
  return {
    leg, place: portlandTowns(route.atPortlandFork && leg === 'west' ? 'coast' : leg), on: fn => route.onLeg(leg, fn),
    serves: (_, toS) => !route.nearFork() || (toS > route.forkS ? route.leg === leg : leg === (route.atPortlandFork ? 'north' : 'west'))
  }
}

export function portlandTowns(leg: Leg | 'coast'): (s: number) => TownPlace {
  return s => ({ line: LINES[leg], past: s - SOUTH_S + LEAD_M, toGame })
}
