import { getLegAtDistance, type GlobalLegSpec } from '../GlobalRailNetwork'
import { crossingAt, crossingsOf, openingOf } from '../crossings'
import { TERMINUS_BUFFER_AHEAD_M } from '../terminus'
import { departureTunnelFactor } from '../railProfile'
import { gamePast, surveyedLines, type SurveyedLine } from '../surveyedRail'

/** A bridge or tunnel of a leg. Distances count from the start of the leg. */
export interface LegStructure {
  kind: 'bridge' | 'tunnel'
  startM: number
  endM: number
  /** Where the river or street lies under the deck at an offset to the side: it can cross at an angle. */
  openAt?: (lateralM: number) => number
}

const surveyedLeg = (leg: GlobalLegSpec): SurveyedLine | null =>
  surveyedLines().find((l) => l.profile && l.line.from === leg.fromStationId && l.line.to === leg.toStationId) ?? null
const baseOf = (l: SurveyedLine): number => (l.reversal ? TERMINUS_BUFFER_AHEAD_M : 0)
/** Ranges of the surveyed profile as distances from the start of the leg. */
const legRange = (l: SurveyedLine, [a, b]: readonly [number, number]): [number, number] =>
  [gamePast(l, a + l.line.leadM) + baseOf(l), gamePast(l, b + l.line.leadM) + baseOf(l)]

/**
 * The bridges and tunnels that the game draws on a leg. A surveyed leg has the real ones: the openings under the line
 * (known after `loadScapes`; a foot tunnel has none) and its tunnels. Every other leg has one bridge and at most one tunnel of its formula.
 */
export function legStructures(leg: GlobalLegSpec): LegStructure[] {
  const l = surveyedLeg(leg)
  if (!l) {
    if (leg.segments.length > 0) {
      const out: LegStructure[] = []
      for (const seg of leg.segments) {
        if (seg.kind === 'viaduct' || seg.kind === 'bridge') {
          out.push({ kind: 'bridge', startM: seg.startM, endM: seg.endM })
        } else if (seg.kind === 'tunnel' || seg.kind === 'subsea') {
          out.push({ kind: 'tunnel', startM: seg.startM, endM: seg.endM })
        }
      }
      return out
    }
    const [v0, v1] = leg.viaductRangeInLeg, tunnel = leg.tunnelRangeInLeg
    return [{ kind: 'bridge', startM: v0, endM: v1 }, ...(tunnel ? [{ kind: 'tunnel' as const, startM: tunnel[0], endM: tunnel[1] }] : [])]
  }
  const base = baseOf(l), profile = l.profile!
  const bridges = crossingsOf(l.line.crossings).filter((c) => (c.kind === 'under' || c.kind === 'water') && !c.low).map((c): LegStructure => {
    const [a, b] = openingOf(c), middle = c.points[c.mid].past + base
    return { kind: 'bridge', startM: middle + a, endM: middle + b, openAt: (lateralM) => Math.min(middle + b, Math.max(middle + a, crossingAt(c, lateralM).past + base)) }
  })
  const great = (l.line.greatBridges ?? []).map((b): LegStructure => {
    const middle = gamePast(l, b.midM) + base
    return { kind: 'bridge', startM: middle - b.spanM / 2, endM: middle + b.spanM / 2 }
  })
  const tunnels = profile.tunnels.filter(([a, b]) => departureTunnelFactor(profile, (a + b) / 2 + l.line.leadM) > 0.5).map((t): LegStructure => {
    const [startM, endM] = legRange(l, t)
    return { kind: 'tunnel', startM, endM }
  })
  return [...bridges, ...great, ...tunnels].sort((a, b) => a.startM - b.startM)
}

/** Whether route distance `s` lies on a surveyed great bridge (main span or either stone-arch approach). */
export function onGreatBridge(s: number): boolean {
  const { leg, localS } = getLegAtDistance(s)
  const l = surveyedLeg(leg)
  const bridges = l?.line.greatBridges
  if (!l || !bridges?.length) return false
  const base = baseOf(l)
  for (const b of bridges) {
    const mid = gamePast(l, b.midM) + base
    if (localS >= mid - b.spanM / 2 - b.beforeM && localS <= mid + b.spanM / 2 + b.afterM) return true
  }
  return false
}

/** The mapped bridges of a surveyed leg without an opening: no street, path or water is mapped under them. */
export function bridgesWithoutOpening(leg: GlobalLegSpec): [number, number][] {
  const l = surveyedLeg(leg), open = legStructures(leg)
  return (l?.profile?.bridges ?? []).map((b) => legRange(l!, b)).filter(([a, b]) => !open.some((o) => o.kind === 'bridge' && o.startM < b + 5 && o.endM > a - 5))
}

/** The longest mapped bridge of a surveyed leg, or the bridge of the formula. */
export function mainBridge(leg: GlobalLegSpec): [number, number] {
  const l = surveyedLeg(leg)
  if (!l?.profile?.bridges.length) {
    if (leg.segments.length > 0) {
      let best: [number, number] | null = null
      for (const seg of leg.segments) {
        if (seg.kind !== 'viaduct' && seg.kind !== 'bridge') continue
        if (!best || seg.endM - seg.startM > best[1] - best[0]) {
          best = [seg.startM, seg.endM]
        }
      }
      if (best) return best
    }
    return leg.viaductRangeInLeg
  }
  return legRange(l, l.profile.bridges.reduce((best, b) => (b[1] - b[0] > best[1] - best[0] ? b : best)))
}
