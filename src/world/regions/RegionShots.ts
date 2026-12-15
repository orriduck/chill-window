import { GLOBAL_STATIONS, type GlobalLegSpec } from '../GlobalRailNetwork'
import { getRegionSpec } from './RegionRegistry'
import { listRegionBorders, regionWeightOf, sampleRegionWeights } from './RegionSampler'
import { regionLegs } from './RegionTransects'
import type { RegionId, RegionShotId, RegionShotSpec } from './RegionSpec'

export const REGION_SHOT_IDS: readonly RegionShotId[] = [
  'window-left',
  'window-right',
  'window-dusk',
  'exterior-bridge',
  'hub-approach',
  'hub-platform',
  'border-in',
  'border-out',
  'platform-wet',
  'bridge-low-sun',
  'window-glass',
  'cabin-night'
]

/** Fixed material shots (ground-scene realism): wet surfaces, water, glass, contact shadows, dark sides. */
export const MATERIAL_SHOT_IDS: readonly RegionShotId[] = ['platform-wet', 'bridge-low-sun', 'window-glass', 'cabin-night']

export const HUB_APPROACH_OFFSET_M = 1_500
export const SHOT_SEED = 20261213
export const BORDER_IN_AT = 0.75
export const BORDER_OUT_AT = 0.25

const BUSIEST_HUB: Partial<Record<RegionId, string>> = {
  jiangnan: 'shanghai-hongqiao'
}

const DAY_HOURS = 14.5
const RIGHT_WINDOW_YAW_DEG = 270
const GLASS_YAW_DEG = -30
const GLASS_PITCH_DEG = -20
const LOW_SUN_HOURS = 17.8
const NIGHT_HOURS = 22.5
const DRY = 0.1
const SOAKED = 0.95
const DUSK_HOURS = 18.6

export interface RegionShot extends RegionShotSpec {
  region: RegionId
  label: string
}

export function regionHub(region: RegionId) {
  const stations = GLOBAL_STATIONS.filter((s) => s.region === region)
  if (stations.length === 0) throw new Error(`region ${region} has no stations`)
  const pinned = BUSIEST_HUB[region]
  return (
    (pinned && stations.find((s) => s.id === pinned)) ||
    stations.find((s) => s.stationTier === 'hub') ||
    stations[0]
  )
}

const PURE_FRACTIONS = [0.5, 0.35, 0.65, 0.2, 0.8, 0.1, 0.9]

function isPure(region: RegionId, s: number): boolean {
  return regionWeightOf(sampleRegionWeights(s), region) === 1
}

/** A point on the leg that is fully inside the region (outside any blend band), or null. */
function purePoint(region: RegionId, leg: GlobalLegSpec): number | null {
  for (const f of PURE_FRACTIONS) {
    const s = leg.startS + leg.lengthM * f
    if (isPure(region, s)) return s
  }
  return null
}

function bridgeMiddle(leg: GlobalLegSpec): number {
  const [v0, v1] = leg.viaductRangeInLeg
  return leg.startS + (v0 + v1) * 0.5
}

/** The fixed shot pack of plan 4.3 for one region. Same inputs give the same shots on every run. */
export function buildRegionShotPlan(region: RegionId): RegionShot[] {
  const legs = regionLegs(region)
  if (legs.length === 0) throw new Error(`region ${region} has no legs`)
  const views = [...legs]
    .sort((a, b) => b.lengthM - a.lengthM)
    .map((leg) => ({ leg, s: purePoint(region, leg) }))
    .filter((v): v is { leg: GlobalLegSpec; s: number } => v.s !== null)
  if (views.length === 0) throw new Error(`region ${region} has no point outside its blend bands`)
  const longest = views[0]
  const second = views[1] ?? longest
  const span = (l: GlobalLegSpec) => l.viaductRangeInLeg[1] - l.viaductRangeInLeg[0]
  const bridges = [...legs].sort((a, b) => span(b) - span(a))
  const bridgeLeg = bridges.find((l) => isPure(region, bridgeMiddle(l))) ?? bridges[0]
  const hub = regionHub(region)
  const borders = listRegionBorders()
  const inbound = borders.find((b) => b.to === region)
  const outbound = borders.find((b) => b.from === region)
  const spec = getRegionSpec(region)
  const name = spec.name

  const shot = (
    id: RegionShotId,
    label: string,
    routeS: number,
    extra: Partial<RegionShotSpec> = {}
  ): RegionShot => ({
    region,
    id,
    label: `${name} · ${label}`,
    routeS: Math.round(routeS),
    localHours: DAY_HOURS,
    weather: 'clear',
    wetness: DRY,
    camera: 'window',
    yawDeg: 0,
    pitchDeg: 0,
    seatIndex: 0,
    ...extra
  })

  const borderS = (b: (typeof borders)[number] | undefined, at: number, fallback: number) =>
    b ? b.startS + (b.endS - b.startS) * at : fallback

  const plan = [
    shot('window-left', `${longest.leg.fromStationId} → ${longest.leg.toStationId}, left window`, longest.s),
    shot('window-right', `${longest.leg.fromStationId} → ${longest.leg.toStationId}, right window`, longest.s, {
      seatIndex: 1,
      yawDeg: RIGHT_WINDOW_YAW_DEG
    }),
    shot('window-dusk', `${second.leg.fromStationId} → ${second.leg.toStationId}, dusk`, second.s, {
      localHours: DUSK_HOURS
    }),
    shot('exterior-bridge', `${bridgeLeg.toStationId} ${bridgeLeg.bridgeVariant} bridge`, bridgeMiddle(bridgeLeg), {
      camera: 'exterior'
    }),
    shot('hub-approach', `${hub.id} approach`, hub.stationDistanceM - HUB_APPROACH_OFFSET_M),
    shot('hub-platform', `${hub.id} platform`, hub.stationDistanceM, {
      camera: 'platform',
      stationNumber: hub.index + 1
    }),
    shot(
      'border-in',
      inbound ? `border ${inbound.from} → ${inbound.to}` : 'first leg start',
      borderS(inbound, BORDER_IN_AT, legs[0].startS + 8_000)
    ),
    shot(
      'border-out',
      outbound ? `border ${outbound.from} → ${outbound.to}` : 'last leg end',
      borderS(outbound, BORDER_OUT_AT, legs[legs.length - 1].endS - 8_000)
    ),
    shot('platform-wet', `${hub.id} platform, rain`, hub.stationDistanceM, {
      camera: 'platform',
      stationNumber: hub.index + 1,
      weather: 'rain',
      wetness: SOAKED
    }),
    shot('bridge-low-sun', `${bridgeLeg.toStationId} bridge, low sun`, bridgeMiddle(bridgeLeg), {
      camera: 'exterior',
      localHours: LOW_SUN_HOURS
    }),
    shot('window-glass', `${longest.leg.toStationId} leg, oblique glass and table`, longest.s, {
      yawDeg: GLASS_YAW_DEG,
      pitchDeg: GLASS_PITCH_DEG
    }),
    shot('cabin-night', `${longest.leg.toStationId} leg, night cabin`, longest.s, { localHours: NIGHT_HOURS })
  ]
  const pinned = new Map((spec.verificationShots ?? []).map((v) => [v.id, v]))
  return plan.map((p) => (pinned.has(p.id) ? { ...p, ...pinned.get(p.id)! } : p))
}
