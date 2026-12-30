import type { TownLeg, TownLine, TownPlace } from '../../stations/LegTowns'
import type { ProfiledCrossing } from '../../stations/legCrossings'
import type { PortlandRoute } from './route'
import type { Leg } from './track'
import { portlandCrossingsOf, registerPortlandCrossings, type CrossingData } from '../../crossings'
import { roadMarkingColours } from '../../stations/roadMarkingRules'
import { TOWN_LOOKS } from '../../stations/townLooks'
import { SOUTH_S } from '../BostonService'

/** Brings the start of both legs, 7.2 km before Boston South, to a positive distance. */
const LEAD_M = 8_000
const toGame = (m: number) => m + LEAD_M
interface BostonBridgeData extends CrossingData {
  /** Centre marks of paired carriageways with baked approach profiles. */
  gradedCuts?: readonly number[]
  /** Clear-span road decks supported at their two abutments only. */
  singleSpans?: readonly number[]
  /** Crossing centre, two bearing offsets, rise and remaining approach piers, in metres. */
  throughArches?: readonly (readonly number[])[]
}

const loadLegCrossings = (leg: 'coast' | 'north', loader: () => Promise<BostonBridgeData>) => () => loader().then(d => {
  const streets: ProfiledCrossing[] = registerPortlandCrossings(leg, d, toGame)
  const bridgeAt = (m: number) => streets.find(c => c.kind === 'over' && Math.abs(c.points[c.mid].past - toGame(m)) < 1)
  for (const m of d.singleSpans ?? []) {
    const c = bridgeAt(m)
    if (!c) throw new Error(`Missing single-span bridge at ${m}`)
    c.legs = []
    c.levelApproach = true
  }
  for (const [m, start, end, rise, ...approaches] of d.throughArches ?? []) {
    const c = bridgeAt(m)
    if (!c) throw new Error(`Missing arch bridge at ${m}`)
    c.arch = { start, end, rise }
    c.legs = [start, end, ...approaches]
  }
  // Both directions of Soldiers Field Road share the same graded cut.
  for (const m of d.gradedCuts ?? []) {
    const c = streets.find(c => c.kind === 'under' && Math.abs(c.points[c.mid].past - toGame(m)) < 1)
    if (!c) throw new Error(`Missing road underpass at ${m}`)
    c.gradedCut = true
  }
  return d
})

const look = TOWN_LOOKS.new_england
const dryM = 0.8
const roadPaint = roadMarkingColours('USA')
// Baked r2-pike-* overpass bands (distance from Boston South in m) whose own
// decks replace OSM bridge=true segments in westRoads.ts (prevents duplicate
// flat roads and B26's floating stone-walled asphalt ramp under B25).
const BAKED_WEST_BRIDGE_BANDS: readonly (readonly [fromD: number, toD: number])[] = [
  [2935, 3045], // B15 parallel green-girder overpasses (r2-pike-3080)
  [3350, 3435], // B17 overpass (r2-pike-3660)
  [4610, 4635], // B22 overpass (r2-pike-4820)
  [4845, 4875], // B24 skew bridge (r2-pike-4820)
  [4935, 5050], // B25/B26 Commonwealth Ave + Essex St skew bridge (r2-pike-4820)
]

const LINES: Record<Leg | 'coast', TownLine> = {
  coast: {
    from: 'boston-south',
    towns: () => import('./towns/coast').then(m => m.TOWNS),
    roads: () => import('./towns/coastRoads').then(m => m.ROADS),
    loadCrossings: loadLegCrossings('coast', () => import('./towns/coastCrossings').then(m => m.CROSSINGS)),
    landmarks: async () => {
      const [pf, fb] = await Promise.all([
        import('../../../generated/lines/portland-freeport/landmarks'),
        import('../../../generated/lines/freeport-brunswick/landmarks')
      ])
      return [...pf.LANDMARKS, ...fb.LANDMARKS]
    },
    electrified: false,
    look, dryM, roadPaint, brickShare: 1
  },
  west: {
    from: 'boston-south',
    towns: () => import('./towns/west').then(m => m.TOWNS),
    roads: () => import('./towns/westRoads').then(m => m.ROADS),
    filterRoads(town) {
      const roads = town.roads.filter(road => {
        if (!road.bridge) {
          // B26: westRoads.ts decoded 618 ([-5106,16]..[-5232,74]),
          // 623 ([-5210.5,88.5]..[-5084.5,28.5]), and 688 ([-5084.5,28.5]..[-5064.5,19])
          // are non-bridge one-way duplicate slabs terminating into the B25
          // Commonwealth Ave stone abutment.
          if (road.cls === 2 && road.oneway) {
            const fromD = LEAD_M - road.to, toD = LEAD_M - road.from
            if (fromD >= 5060 && toD <= 5235 && road.points.every(([, lat]) => lat >= 14 && lat <= 90)) {
              return false
            }
          }
          return true
        }
        const fromD = LEAD_M - road.to, toD = LEAD_M - road.from
        const overlapsBand = BAKED_WEST_BRIDGE_BANDS.some(([a, b]) => toD >= a && fromD <= b)
        const nearCorridor = road.points.some(([, lat]) => lat >= -55 && lat <= 65)
        return !(overlapsBand && nearCorridor)
      })
      return { ...town, roads }
    },
    look, dryM, roadPaint, brickShare: 1
  },
  north: {
    from: 'boston-south',
    towns: () => import('./towns/north').then(m => m.TOWNS),
    roads: () => import('./towns/northRoads').then(m => m.ROADS),
    registeredCrossings: () => portlandCrossingsOf('north'),
    fitBridges(bridges) {
      // Memorial Drive crosses both arms of the BU rotary. Bare earth has
      // no deck there. Preserve the two measured tie-ins and estimate the
      // vertical curve between them from a 5.5 m lift over the rotary.
      for (const [road, { dists, totalLen, ys }] of bridges) {
        if (road.cls !== 1 || !road.bridge || Math.abs(road.from - toGame(-4892)) > 2 || Math.abs(road.points[0][1] + 250) > 2) continue
        for (let i = 1; i < ys.length - 1; i++) {
          const approach = Math.min(dists[i], totalLen - dists[i])
          const y = ys[i]
          if (y !== null) ys[i] = y + 5.5 * Math.sin(Math.min(1, approach / 81) * Math.PI / 2)
        }
      }
    },
    loadCrossings: loadLegCrossings('north', () => import('./towns/northCrossings').then(m => m.CROSSINGS)),
    landmarks: () => import('../../../generated/lines/boston-portland/landmarks').then(m => m.LANDMARKS),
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
