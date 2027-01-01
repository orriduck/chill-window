import type { TownLeg, TownLine, TownPlace } from '../../stations/LegTowns'
import type { CityHouseRow } from '../../stations/cityHouses'
import type { CityLotRow } from '../../stations/cityLots'
import type { ProfiledCrossing } from '../../stations/legCrossings'
import type { PortlandRoute } from './route'
import type { Leg } from './track'
import { portlandCrossingsOf, registerPortlandCrossings, type CrossingData } from '../../crossings'
import { roadMarkingColours } from '../../stations/roadMarkingRules'
import { TOWN_LOOKS } from '../../stations/townLooks'
import { SOUTH_S } from '../BostonService'
import { onCutFloor } from './westLand'
import { boxHitsPikeRamp, pikeRampWorldQuads, pointInPikeRamp, segmentHitsPikeRamp } from './pikeRamps'

/** Brings the start of both legs, 7.2 km before Boston South, to a positive distance. */
const LEAD_M = 8_000
const toGame = (m: number) => m + LEAD_M
/** The open cut of the Pike runs from the mouth of the cover to the viaduct at Allston. */
const MOUTH_M = 2_842
const VIADUCT_M = 5_200
const STUB_M = 25
/** The brick city ends at Sullivan Square. */
const CITY_END_M = 9_000
const MOUNTFORT_M = [4_880, 4_965]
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

const land = (leg: Leg) => async () => {
  const [lots, houses, { decodeCityLots, decodeTrees }, { decodeCityHouses }] = await Promise.all([import('./cityLots.json'), import('./cityHouses.json'), import('../../stations/cityLots'), import('../../stations/cityHouses')])
  const pastOf = (d: number) => LEAD_M - d
  return { lots: decodeCityLots(lots.default[leg] as unknown as CityLotRow[], pastOf), houses: leg === 'west' ? decodeCityHouses(houses.default.rows as unknown as CityHouseRow[], pastOf) : [], trees: decodeTrees(lots.default.trees[leg]) }
}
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
    roadMarks: () => import('./towns/westMarks').then(m => m.MARKS),
    roadPhoto: () => import('./towns/westPhoto').then(m => m.PHOTO),
    filterRoads(town, world) {
      const kept: typeof town.roads = []
      // Only the Pike runs on the floor of the cut.
      const onFloor = (past: number, lat: number) => { const d = LEAD_M - past; return d > MOUTH_M && d < VIADUCT_M && onCutFloor(d, lat, 1) }
      for (let road of town.roads) {
        // The two directions of Mountfort Street lie side by side on one street, 7 m apart.
        if (!road.bridge && road.points.some(([p, l]) => LEAD_M - p > MOUNTFORT_M[0] && LEAD_M - p < MOUNTFORT_M[1] && l > 28 && l < 45) && road.from < LEAD_M - MOUNTFORT_M[0] && road.halfM < 6) road = { ...road, halfM: Math.min(road.halfM, 3.5) }
        if (!road.bridge) {
          // Split/clip non-motorway local streets that cut across solid Pike approach ramp
          // embankments (B15, B17 ramp 4 #1226 / L10485, B22 ramp 11 L24046/2544/2519/2654).
          if (world && road.cls !== 0 && road.points.length >= 2) {
            const covered = (p: number, lat: number) => onFloor(p, lat) || (w => pointInPikeRamp(w.x, w.z, 0.25))(world(p, lat))
            const floorBetween = ([p0, l0]: readonly [number, number], [p1, l1]: readonly [number, number]) => {
              const n = Math.ceil(Math.hypot(p1 - p0, l1 - l0) / 4) || 1
              return Array.from({ length: n + 1 }, (_, k) => k / n).some(u => onFloor(p0 + (p1 - p0) * u, l0 + (l1 - l0) * u))
            }
            const flush = () => {
              if (run.length >= 2) {
                const ps = run.map(([p]) => p)
                kept.push({ ...road, points: run, from: Math.min(...ps), to: Math.max(...ps) })
              }
              run = []
            }
            let run: [number, number][] = []
            let clipped = false
            for (let i = 1; i < road.points.length; i++) {
              const [p0, l0] = road.points[i - 1], [p1, l1] = road.points[i]
              const a = world(p0, l0), b = world(p1, l1)
              if (!segmentHitsPikeRamp(a.x, a.z, b.x, b.z, 0.25) && !floorBetween(road.points[i - 1], road.points[i])) {
                if (run.length === 0) run.push(road.points[i - 1])
                run.push(road.points[i])
                continue
              }
              // Take out the part on the ramp only, or the street stops short of the foot of the ramp.
              clipped = true
              const n = Math.max(1, Math.ceil(Math.hypot(p1 - p0, l1 - l0)))
              for (let k = 0; k <= n; k++) {
                const at: [number, number] = [p0 + (p1 - p0) * k / n, l0 + (l1 - l0) * k / n]
                if (covered(...at)) flush()
                else if (!run.length || k === n || k > 0 && covered(p0 + (p1 - p0) * (k + 1) / n, l0 + (l1 - l0) * (k + 1) / n)) run.push(at)
              }
            }
            if (clipped) {
              flush()
              continue
            }
          }
          kept.push(road)
          continue
        }
        const fromD = LEAD_M - road.to, toD = LEAD_M - road.from
        const overlapsBand = BAKED_WEST_BRIDGE_BANDS.some(([a, b]) => toD >= a && fromD <= b)
        const nearCorridor = road.points.some(([, lat]) => lat >= -55 && lat <= 65)
        if (!(overlapsBand && nearCorridor)) kept.push(road)
      }
      // What a bridge leaves of its ramp when a baked deck takes its place.
      const gone = new Set(town.roads.filter(r => r.bridge && !kept.includes(r)).flatMap(r => [r.points[0], r.points.at(-1)!]).map(String))
      const stub = (r: typeof kept[number]) => !r.bridge && r.cls === 5 && r.to - r.from < STUB_M && r.points.length < 4 && Math.hypot(r.points[0][0] - r.points.at(-1)![0], r.points[0][1] - r.points.at(-1)![1]) < STUB_M && [r.points[0], r.points.at(-1)!].some(p => gone.has(String(p)))
      return { ...town, roads: kept.filter(r => !stub(r)) }
    },
    filterHouses(houses, place) {
      // Remove west buildings whose rotated footprint intersects any baked Pike ramp (B15, B22).
      return houses.filter(h => {
        if (!h.lengthM || !h.widthM) return true
        const fromD = LEAD_M - h.past
        const halfM = (Math.abs(Math.sin(h.turn)) * h.lengthM + Math.abs(Math.cos(h.turn)) * h.widthM) / 2
        if (onCutFloor(fromD, h.lateralM, halfM)) return false
        if (fromD < 2800 || fromD > 5200) return true
        const { x, z, ux, uz } = place(h)
        return !boxHitsPikeRamp(x, z, ux, uz, h.lengthM / 2, h.widthM / 2, 1.0)
      })
    },
    // Suppress HighwayCobraPoles/bulbs standing inside or overhanging Pike ramps (B17 #88/#90).
    excludeLight: (wx, wz) => pointInPikeRamp(wx, wz, 4.0),
    paved: (from, to) => pikeRampWorldQuads().filter(({ d }) => LEAD_M - d > from - 200 && LEAD_M - d < to + 200).map(({ poly }) => poly),
    land: land('west'),
    looks: [[0, 'boston_city']], look, dryM, roadPaint, brickShare: 1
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
    land: land('north'),
    looks: [[0, 'boston_city'], [CITY_END_M, 'new_england']], look, dryM, roadPaint, brickShare: 1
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
