import { countryAtS } from './GlobalRailNetwork'
import { crossingAt, crossingSkew, crossingsOf, openingOf } from './crossings'
import type { LegLandmark } from './measuredLine'
import { gamePast, pastOf, surveyedLines, type SurveyedLine } from './surveyedRail'
import { GAUGE_HALF_M, RAIL_HEAD_HALF_M } from './trackSection'

/**
 * Guard rails: two old rails between the running rails on a bridge. They keep a derailed wheel on the deck. Rule, sources
 * and limits: `.agents/skills/track-tool/SKILL.md`, "Guard rails".
 */
export interface GuardShape {
  /** Points from the closed end to the full shape: metres from the end, metres from the track centre to the rail. */
  nose: readonly (readonly [number, number])[]
  /** The ends stand this far outside the bridge. */
  leadM: number
}

const INCH_M = 0.0254
/** Centre of a guard rail with this free width to the running rail. */
const beside = (gapM: number): number => GAUGE_HALF_M - 2 * RAIL_HEAD_HALF_M - gapM
/** The heads of the pair touch here. */
const CLOSED_M = RAIL_HEAD_HALF_M + 0.002
/** Union Pacific standard drawing 4002D. */
const NORTH_AMERICA: GuardShape = { leadM: 15.24, nose: [[0, CLOSED_M], [1.22, CLOSED_M], [4.88, beside(18 * INCH_M)], [15.24, beside(18 * INCH_M)], [19.81, beside(12 * INCH_M)]] }
/** The usual 180 mm; the ends close over the last 5 m, as the photos show. */
const EUROPE: GuardShape = { leadM: 15, nose: [[0, CLOSED_M], [5, beside(0.18)]] }

/** The top of a guard rail lies this far under the running rail. Its foot then rests on the sleeper. */
export const GUARD_RAIL_DROP_M = 0.012
/** A shorter piece between two obstacles is left out. */
export const GUARD_RAIL_MIN_M = 40

const isNorthAmerica = (s: number): boolean => { const c = countryAtS(s); return c === 'USA' || c === 'Canada' }
export const guardShapeAt = (s: number): GuardShape => (isNorthAmerica(s) ? NORTH_AMERICA : EUROPE)

/** Metres from the track centre to each guard rail, `d` metres from the closed end. */
export function guardOffset({ nose }: GuardShape, d: number): number {
  let i = 1
  while (i < nose.length - 1 && nose[i][0] < d) i++
  const [d0, o0] = nose[i - 1], [d1, o1] = nose[i]
  return o0 + (o1 - o0) * Math.min(1, Math.max(0, (d - d0) / (d1 - d0)))
}

/** A bridge over this length has them over water or a main road. */
export const LONG_BRIDGE_M = 60
/** UP 4002D: truss spans longer than 125 ft. A steel bridge with a model of its own counts as one. */
const MODEL_BRIDGE_M = 38
/** UP 4002D: deck spans 40 ft or more above the ground. */
const HIGH_M = 12.2
const HIGH_BRIDGE_M = 30
/** Motorway and trunk road. */
const MAIN_ROAD_CLS = 1

/** Exceptions of a line. `skip`: names of bridge models. `add`: survey metres of a bridge that a photo shows with guard rails. */
const EXCEPTIONS: Readonly<Record<string, { skip?: readonly string[]; add?: readonly number[] }>> = {
  // Arches of stone or concrete: the ballast goes on over them.
  'cleveland-erie': { skip: ['grand-river-viaduct-painesville', 'ashtabula-river-arch-bridge'] },
  'providence-boston': { skip: ['canton-viaduct'] },
  // The Rhine truss between Buchs and Schaan.
  'sargans-innsbruck': { add: [16_520] }
}

export interface JudgedBridge { from: number; to: number; picked: boolean; why: string }

/** All mapped bridges of a line, in metres past its start, with the decision for each. */
export function judgeBridges(l: SurveyedLine, models: readonly LegLandmark[]): JudgedBridge[] {
  const { line } = l, { skip = [], add = [] } = EXCEPTIONS[line.id] ?? {}, rule = isNorthAmerica(l.startS + l.lengthM / 2)
  const openings = crossingsOf(line.crossings).filter((c) => (c.kind === 'under' || c.kind === 'water') && !c.low && c.crossesRail !== false)
    .map((c) => { const [a, b] = openingOf(c), m = c.points[c.mid]; return { from: m.past + a, to: m.past + b, deep: -m.h, big: c.kind === 'water' || c.cls <= MAIN_ROAD_CLS } })
  const own = models.filter((m) => m.anchor === 'rail' && Math.abs(m.lateralM) < 8).map((m) => ({ id: m.id, at: gamePast(l, m.pastM), half: m.bridgeDeckHalfM ?? m.excludeAlongHalfM }))
  return (line.profile?.bridges ?? []).map(([a, b]): JudgedBridge => {
    let from = gamePast(l, a + line.leadM), to = gamePast(l, b + line.leadM)
    const length = to - from, over = openings.filter((o) => o.to > from && o.from < to), model = own.find((m) => m.at > from && m.at < to)
    const say = (picked: boolean, why: string): JudgedBridge => ({ from, to, picked, why })
    if (add.some((m) => { const at = gamePast(l, m); return at > from && at < to })) return say(true, 'a photo shows them')
    if (!rule) return say(false, 'Europe: no photo shows them')
    if (model && skip.includes(model.id)) return say(false, 'stone or concrete arch')
    if (!model && !over.length) return say(false, 'the game draws a bank here')
    if (model && length >= MODEL_BRIDGE_M) {
      // Only the spans have them, not a long approach.
      if (length > 2 * model.half + LONG_BRIDGE_M) [from, to] = [Math.max(from, model.at - model.half), Math.min(to, model.at + model.half)]
      return say(true, 'steel truss or girder bridge')
    }
    if (length >= HIGH_BRIDGE_M && over.some((o) => o.deep >= HIGH_M)) return say(true, 'high bridge')
    if (length < LONG_BRIDGE_M) return say(false, 'short')
    return over.some((o) => o.big) ? say(true, 'long bridge over water or a main road') : say(false, 'long, but only over small streets')
  })
}

interface Range { from: number; to: number }
interface Picked { crossings: unknown; bridges: unknown; models: readonly LegLandmark[]; guarded: Range[]; streets: Range[] }
const picked = new Map<string, Picked>()
const models = new Map<string, readonly LegLandmark[]>()
let version = 0
/** Rises when the bridge models of a line are known. */
export const guardRailsVersion = (): number => version

/** The list of models comes with the scenery of the leg. Until then the bridges that need it have no guard rails. */
function modelsOf({ line }: SurveyedLine): readonly LegLandmark[] {
  const known = models.get(line.id)
  if (known) return known
  models.set(line.id, [])
  line.landmarks?.().then((list) => { models.set(line.id, list); version++ }, () => models.delete(line.id))
  return []
}

function picksOf(l: SurveyedLine): Picked {
  const list = modelsOf(l), known = picked.get(l.line.id)
  if (known && known.models === list && known.crossings === l.line.crossings && known.bridges === l.line.profile?.bridges) return known
  const streets = crossingsOf(l.line.crossings).filter((c) => c.kind === 'level' && c.crossesRail !== false).map((c) => {
    const at = [-2, 2, 6].map((lat) => crossingAt(c, lat).past), half = (c.halfM + 3) * crossingSkew(c)
    return { from: Math.min(...at) - half, to: Math.max(...at) + half }
  })
  const made: Picked = { crossings: l.line.crossings, bridges: l.line.profile?.bridges, models: list, guarded: judgeBridges(l, list).filter((b) => b.picked), streets }
  picked.set(l.line.id, made)
  return made
}

/** Bridges with guard rails that touch a part of the route, and the streets on the level near them. */
export function guardedBridges(from: number, to: number): { bridges: Range[]; streets: Range[] } {
  const out: { bridges: Range[]; streets: Range[] } = { bridges: [], streets: [] }, mid = (from + to) / 2, reach = (to - from) / 2 + 64
  for (const l of surveyedLines()) {
    const past = pastOf(l, mid), base = mid - past
    if (!l.profile || past > l.lengthM + reach) continue
    const { guarded, streets } = picksOf(l), near = guarded.filter((b) => b.from < past + reach && b.to > past - reach)
    if (!near.length) continue
    const shift = (r: Range): Range => ({ from: r.from + base, to: r.to + base })
    out.bridges.push(...near.map(shift))
    out.streets.push(...streets.filter((r) => near.some((b) => r.from < b.to + 20 && r.to > b.from - 20)).map(shift))
  }
  return out
}
