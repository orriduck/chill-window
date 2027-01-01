import { crossingsOf } from './crossings'
import { legLineAt } from './legScape'
import type { GreatBridge, MeasuredLine } from './measuredLine'
import { registerSceneryPoint } from './sceneryRegistration'

/**
 * Rivers beside a measured line. The measured land is a mean over 320 m and has no river beds, so each river cuts its own:
 * one water level across, a bed with bars, and a bank that rises to the land. The land, the water mesh, the forest, the
 * grass and the houses all ask here.
 */
export interface River {
  /** A surveyed bridge approach fixes the bank rather than leaving a procedural shoreline. */
  surveyedBanks?: boolean
  bankRunM?: number
  /** A broad channel with a single, deck-referenced water level across the mapped reach. */
  broadChannel?: boolean
  halfM: number
  alpine: boolean
  /** Metres along the line from its first stop, metres to its right; downstream. */
  points: readonly (readonly [past: number, lateralM: number])[]
  /** Bridges of the line over it: distance along the line, and height of the water over the rail there. */
  bridges: readonly { past: number; h: number }[]
}

export interface RiverSpot {
  river: River
  /** Segment from point `i` to the next one, and the share along it. */
  i: number
  t: number
  /** Metres from the edge of the water, negative in the river. */
  out: number
  /** Route distance at which `points` count from 0. */
  baseS: number
  /** The river passes under the line in a gorge, below a bridge with a model of its own. */
  gorge: boolean
}

const CELL_M = 50
/** The banks end here, measured from the edge of the water. */
export const RIVER_BANK_M = 30
// A bridge high above a broad river needs enough run for its approach
// slopes to meet the banks without forming a vertical wall.
const bankReach = (river: River) => river.bankRunM ?? (river.broadChannel ? Math.max(RIVER_BANK_M, 2.5 * Math.abs(river.bridges[0].h)) : RIVER_BANK_M)
/** No water on the bed of the line. */
export const RIVER_CLEAR_M = 16
/** Out here the land grid gets too wide for a bed: the water lies on the land. */
const BED_FULL_M = 160
const BED_END_M = 212

/** A crossing of the line and a river of the map are the same water: half widths and places this close. */
const SAME_HALF_M = 0.3
const SAME_PLACE_M = 60

/** A river goes on this far past its ends, so that it meets the mapped water of a station. */
const RIVER_JOIN_M = 45

function lengthen(points: [number, number][]): [number, number][] {
  const past = ([a, l]: [number, number], [b, m]: [number, number]): [number, number] => {
    const k = RIVER_JOIN_M / (Math.hypot(a - b, l - m) || 1)
    return [a + (a - b) * k, l + (l - m) * k]
  }
  const n = points.length
  return n < 2 ? points : [past(points[0], points[1]), ...points, past(points[n - 1], points[n - 2])]
}

/** What a line says about its rivers. */
type RiverLine = Pick<MeasuredLine, 'rivers' | 'alpine' | 'crossings'> & { greatBridges?: readonly GreatBridge[] }

type Under = 'gorge' | 'bridge' | null
interface LineRivers { crossings: RiverLine['crossings']; rivers: River[]; cells: Map<number, [river: number, i: number, under: Under][]> }
const byLine = new WeakMap<object, LineRivers>()

/** The bridges of the line over a river, and the segments of the river that pass under them. */
function lineBridges(line: RiverLine, halfM: number, points: River['points']): { bridges: River['bridges']; under: Set<number> } {
  const bridges: { past: number; h: number }[] = [], under = new Set<number>(), nearLine = RIVER_CLEAR_M + halfM * 0.6
  // Crossing half-width is one byte. A saturated width on a long span
  // (Pont de Québec) must still match the mapped channel at that crossing.
  const packedMax = 255 * (line.crossings?.halfM ?? 0)
  const water = crossingsOf(line.crossings).filter((c) => c.kind === 'water' && (
    Math.abs(c.halfM - halfM) < SAME_HALF_M ||
    (halfM > BED_END_M && c.halfM === packedMax && c.span !== null && c.span[1] - c.span[0] >= 2 * halfM)
  ))
  for (let i = 0; i + 1 < points.length; i++) {
    const [a0, l0] = points[i], [a1, l1] = points[i + 1]
    if (l0 * l1 > 0 || l0 === l1) continue
    const past = a0 + ((a1 - a0) * l0) / (l0 - l1), c = water.find((w) => Math.abs(w.points[w.mid].past - past) < SAME_PLACE_M)
    if (!c) continue
    bridges.push({ past: c.points[c.mid].past, h: c.points[c.mid].h })
    under.add(i)
    for (let k = i - 1; k >= 0 && Math.abs(points[k + 1][1]) < nearLine; k--) under.add(k)
    for (let k = i + 1; k + 1 < points.length && Math.abs(points[k][1]) < nearLine; k++) under.add(k)
  }
  return { bridges, under }
}

function riversOf(line: RiverLine, toGame: (m: number) => number): LineRivers {
  let own = byLine.get(line)
  if (own?.crossings === line.crossings && own) return own
  const gorges = (line.greatBridges ?? []).map((b) => [toGame(b.midM), b.spanM / 2] as const)
  const passages: Set<number>[] = []
  const rivers = (line.rivers ?? []).map(([halfM, ...v]): River => {
    const points = lengthen(Array.from({ length: v.length / 2 }, (_, k): [number, number] => {
      const p = registerSceneryPoint(line.crossings?.registration, v[2 * k], v[2 * k + 1])
      return [toGame(p.past), p.right]
    }))
    const { bridges, under } = lineBridges(line, halfM, points)
    passages.push(under)
    const surveyedBanks = bridges.some(b => line.crossings?.aprons?.some(([m]) => Math.abs(toGame(m) - b.past) < 1))
    const broadChannel = halfM > BED_END_M && bridges.length === 1
    const bankRunM = line.crossings?.waterBanks?.find(([m]) => bridges.some(b => Math.abs(toGame(m) - b.past) < 1))?.[1]
    return { halfM, surveyedBanks, bankRunM, broadChannel, alpine: line.alpine === true, points, bridges }
  })
  const cells: LineRivers['cells'] = new Map()
  rivers.forEach((r, k) => {
    for (let i = 0; i + 1 < r.points.length; i++) {
      const [a0, l0] = r.points[i], [a1, l1] = r.points[i + 1], reach = r.halfM + bankReach(r)
      const under: Under = gorges.some(([mid, half]) => Math.abs(a0 - mid) < half) ? 'gorge' : passages[k].has(i) ? 'bridge' : null
      if (!under && (l0 * l1 < 0 || Math.min(Math.abs(l0), Math.abs(l1)) < RIVER_CLEAR_M + r.halfM * 0.6)) continue
      for (let c = Math.floor((Math.min(a0, a1) - reach) / CELL_M); c <= Math.floor((Math.max(a0, a1) + reach) / CELL_M); c++) {
        const list = cells.get(c)
        if (list) list.push([k, i, under])
        else cells.set(c, [[k, i, under]])
      }
    }
  })
  byLine.set(line, (own = { crossings: line.crossings, rivers, cells }))
  return own
}

/** All rivers of a measured line, with the distances of the game. */
export function riversOfLine(line: RiverLine, toGame: (surveyPastM: number) => number): readonly River[] {
  return line.rivers ? riversOf(line, toGame).rivers : []
}

/** The river nearest to a point beside the line, up to `RIVER_BANK_M` from its water. */
export function riverSpot(s: number, lateralM: number): RiverSpot | null {
  const at = legLineAt(s, 0)
  if (!at?.line.rivers) return null
  const { rivers, cells } = riversOf(at.line, at.toGame), list = cells.get(Math.floor(at.past / CELL_M))
  if (!list) return null
  let best: RiverSpot | null = null
  for (const [k, i, under] of list) {
    if (!under && Math.abs(lateralM) < RIVER_CLEAR_M - 4) continue
    const river = rivers[k], [a0, l0] = river.points[i], [a1, l1] = river.points[i + 1], da = a1 - a0, dl = l1 - l0
    const t = Math.min(1, Math.max(0, ((at.past - a0) * da + (lateralM - l0) * dl) / Math.max(1e-6, da * da + dl * dl)))
    const out = Math.hypot(at.past - a0 - da * t, lateralM - l0 - dl * t) - river.halfM
    if (out < bankReach(river) && (!best || out < best.out)) best = { river, i, t, out, baseS: s - at.past, gorge: under === 'gorge' || Boolean(river.broadChannel) }
  }
  return best
}

const ease = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c) }

/** How far a river is let into the land at this distance from the line. */
export const riverBedShare = (lateralM: number, river?: River) => river?.broadChannel ? 1 : ease((BED_END_M - Math.abs(lateralM)) / (BED_END_M - BED_FULL_M))

/** Uneven edges and bars, 0 on average, about -1 to 1. */
export function shoreNoise(x: number, z: number): number {
  return (Math.sin(x * 0.093 + z * 0.061 + 1.3) * Math.cos(z * 0.087 - x * 0.039) + 0.6 * Math.sin(x * 0.21 - z * 0.27 + 0.4) * Math.cos(x * 0.31 + z * 0.17) + 0.35 * Math.sin(x * 0.61 + z * 0.53)) * 0.72
}

/** Height of the land with the river let in. `level` is the height of the water at the spot. */
export function cutRiverBed(y: number, spot: RiverSpot, level: number, lateralM: number, x: number, z: number): number {
  // Ease the track-side embankment over at least 16 m (or 2:1 run for deep cuts) so bridge ends never carve a vertical cliff in the snow.
  const runM = Math.max(16, Math.abs(y - level) * 2.0)
  const { halfM, alpine } = spot.river, share = riverBedShare(lateralM, spot.river) * (spot.gorge ? 1 : ease((Math.abs(lateralM) - RIVER_CLEAR_M + 4) / runM))
  if (share <= 0) return y
  const out = spot.out + shoreNoise(x, z) * Math.min(spot.river.surveyedBanks ? 0.4 : 3.2, halfM * 0.3)
  let cut: number
  if (out <= 0) {
    const bar = alpine ? Math.max(0, Math.sin(x * 0.021 + z * 0.017) * Math.cos(z * 0.019 - x * 0.013) - 0.35) * 2.6 : 0
    cut = level - Math.min(-out * 0.32, halfM * 0.12 + 0.7) + bar * ease((halfM + out * 1.4) / halfM)
  } else cut = level + (out < 2.6 ? out * 0.24 : 0.62 + (out - 2.6) * 0.58)
  const reach = bankReach(spot.river)
  cut += Math.max(0, y - cut) * ease((spot.out - reach * 0.5) / (reach * 0.5))
  // The far bank of a river on a slope would stand lower than its water.
  const held = out > 0 && out < 9 ? Math.max(y, level + Math.min(0.5, out * 0.24)) : y
  return y + (Math.min(held, cut) - y) * share
}

const VIEW_M = 100
/** True between the line and a river or on its bank: few trees stand here, so that the water shows from the seat. */
export function beforeRiver(s: number, lateralM: number): boolean {
  const at = legLineAt(s, 0)
  if (!at?.line.rivers || Math.abs(lateralM) > VIEW_M + 30) return false
  const { rivers, cells } = riversOf(at.line, at.toGame)
  for (const [k, i] of cells.get(Math.floor(at.past / CELL_M)) ?? []) {
    const l = rivers[k].points[i][1]
    if (l * lateralM > 0 && Math.abs(l) - rivers[k].halfM < VIEW_M && Math.abs(l) > Math.abs(lateralM)) return true
  }
  return false
}

