import { GLOBAL_LEGS, GLOBAL_STATIONS, type GlobalLegSpec } from '../GlobalRailNetwork'
import { legStructures } from './LegStructures'
import { REGION_SPECS, PILOT_REGION_ID } from './RegionRegistry'
import { listRegionBorders } from './RegionSampler'
import type { RegionId } from './RegionSpec'

export type TransectKind = 'hub-approach' | 'mid-leg' | 'bridge' | 'tunnel' | 'border'

export interface RegionTransect {
  region: RegionId
  kind: TransectKind
  label: string
  legIndex: number
  startS: number
  endS: number
}

export const HUB_APPROACH_HALF_M = 5_000
export const MID_LEG_WINDOW_M = 4_000
export const BORDER_HALF_M = 12_000

/** Legs whose destination station is in the region (the leg arriving at each of its stations). */
export function regionLegs(region: RegionId): GlobalLegSpec[] {
  return GLOBAL_LEGS.filter((l) => GLOBAL_STATIONS[l.toStationIndex].region === region)
}

/** Fixed audit transect of plan 4.2: hub approaches, two mid-leg windows, every bridge and tunnel, both borders. */
export function buildRegionTransects(region: RegionId): RegionTransect[] {
  const out: RegionTransect[] = []
  const legs = regionLegs(region)
  for (const st of GLOBAL_STATIONS.filter((s) => s.region === region && s.stationTier === 'hub')) {
    out.push({
      region,
      kind: 'hub-approach',
      label: `${st.id} ±5 km`,
      legIndex: (st.index - 1 + GLOBAL_LEGS.length) % GLOBAL_LEGS.length,
      startS: st.stationDistanceM - HUB_APPROACH_HALF_M,
      endS: st.stationDistanceM + HUB_APPROACH_HALF_M
    })
  }
  const longest = [...legs].sort((a, b) => b.lengthM - a.lengthM).slice(0, 2)
  for (const leg of longest) {
    const mid = leg.startS + leg.lengthM * 0.5
    out.push({
      region,
      kind: 'mid-leg',
      label: `${leg.fromStationId} → ${leg.toStationId} middle`,
      legIndex: leg.index,
      startS: mid - MID_LEG_WINDOW_M * 0.5,
      endS: mid + MID_LEG_WINDOW_M * 0.5
    })
  }
  for (const leg of legs) {
    for (const { kind, startM, endM } of legStructures(leg)) {
      const label = `${leg.toStationId} ${kind === 'bridge' ? leg.bridgeVariant : `${leg.tunnelStyle ?? 'surveyed'} tunnel`}`
      out.push({ region, kind, label, legIndex: leg.index, startS: leg.startS + startM, endS: leg.startS + endM })
    }
  }
  for (const b of listRegionBorders().filter((x) => x.from === region || x.to === region)) {
    const mid = (b.startS + b.endS) * 0.5
    out.push({
      region,
      kind: 'border',
      label: `${b.from} → ${b.to}${b.hard ? ' (hard)' : ''}`,
      legIndex: b.legIndex,
      startS: mid - BORDER_HALF_M,
      endS: mid + BORDER_HALF_M
    })
  }
  return out
}

/** Regions the CI audit covers: every art region, plus the pilot as the "before" baseline. */
export function auditedRegions(): RegionId[] {
  const ids = REGION_SPECS.filter((s) => s.art).map((s) => s.id)
  return ids.includes(PILOT_REGION_ID) ? ids : [PILOT_REGION_ID, ...ids]
}
