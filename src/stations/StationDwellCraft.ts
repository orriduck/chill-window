import * as THREE from 'three/webgpu'
import { abs, color, exp, float, mix, normalLocal, normalView, normalWorld, positionLocal, positionViewDirection, pow, smoothstep, texture } from 'three/tsl'
import { getSharedTslNoiseTexture } from '../core/tslNoise'
import { worldXZ } from '../core/worldAnchor'
import { portlandStops } from '../world/boston/portlandStops'
import type { StationDescriptor } from '../world/BiomeRegistry'
import { GLOBAL_STATION_COUNT, ISLAND_PLATFORM_TRACK2_LAT_M, getStationSpecByIndex } from '../world/GlobalRailNetwork'

type Node = any

export const DWELL_PLATFORM_TOP_Y = 0.96
export const TRACK_ENVELOPE_HALF_W = 1.62
export const PID_BOARD_WIDTH_M = 1.64
export const PID_BOARD_HEIGHT_M = 0.54
export const PID_BOARD_DEPTH_M = 0.085
export const PID_MIN_SIGN_SEPARATION_M = 2.4
export const PID_MIN_TRACK_CLEARANCE_M = 0.32

/** Station window glow: dark glass in full daylight, fully lit after dusk. */
export function stationWindowGlow(daylightFactor: number): number {
  const dusk = Math.min(1, Math.max(0, (0.88 - daylightFactor) / 0.72))
  const lit = 0.45 + 0.99 * Math.max(dusk, 0.25)
  return lit * Math.min(1, dusk / 0.25)
}

/** Canopy dusk strength: strictly 0.0 in full daylight (daylightFactor >= 0.88), smoothly ramping to 1.0 at twilight/night. */
export function stationCanopyDuskStrength(daylightFactor: number): number {
  const t = Math.min(1, Math.max(0, (0.88 - daylightFactor) / 0.72))
  return t * t * (3 - 2 * t)
}

/** Canopy lamp glow uniform: 0.0 in full daylight, ramping smoothly up to 1.48 at dusk/night. */
export function stationLampGlow(daylightFactor: number): number {
  return 1.48 * stationCanopyDuskStrength(daylightFactor)
}

/**
 * Clamp a station-local canopy PointLight socket strictly beneath any overhead canopy roof/soffit
 * so an unshadowed PointLight never floats above a low gabled canopy roof and casts a phantom spot.
 */
export function clampCanopyLightUnderSoffit(
  pos: THREE.Vector3,
  overheadMeshes: THREE.Object3D[],
  platformTopY = DWELL_PLATFORM_TOP_Y
): THREE.Vector3 {
  if (overheadMeshes.length === 0) return pos
  const probeBottomY = platformTopY + 1.5
  const probeTopY = pos.y + 0.35
  const span = probeTopY - probeBottomY
  if (span <= 0.1) return pos

  const rayUp = new THREE.Raycaster(
    new THREE.Vector3(pos.x, probeBottomY, pos.z),
    new THREE.Vector3(0, 1, 0),
    0.05,
    span
  )
  const rayDown = new THREE.Raycaster(
    new THREE.Vector3(pos.x, probeTopY, pos.z),
    new THREE.Vector3(0, -1, 0),
    0.05,
    span
  )

  let minHitY = Number.POSITIVE_INFINITY
  for (const hit of rayUp.intersectObjects(overheadMeshes, false)) {
    if (hit.point.y >= platformTopY + 1.6 && hit.point.y < minHitY) {
      minHitY = hit.point.y
    }
  }
  for (const hit of rayDown.intersectObjects(overheadMeshes, false)) {
    if (hit.point.y >= platformTopY + 1.6 && hit.point.y < minHitY) {
      minHitY = hit.point.y
    }
  }

  if (Number.isFinite(minHitY) && minHitY <= pos.y + 0.30) {
    const lowCanopyCapY = platformTopY + 2.45
    const soffitSafeY = minHitY < 4.5 ? Math.min(minHitY - 0.35, lowCanopyCapY) : minHitY - 0.35
    pos.y = Math.min(pos.y, Math.max(platformTopY + 2.0, soffitSafeY))
  }
  return pos
}

/** Calibrated permanent 2-PointLight canopy pool parameters (zero runtime light add/remove, zero bloom blowout). */
export const CANOPY_POOL_LIGHT_CONFIG = {
  colorHex: 0xffbe66,
  distanceM: 24,
  decay: 1.75,
  dayIntensity: 0.0,
  nightIntensity: 6.2,
  poolRadiusM: 5.4,
  poolEmissivePeak: 0.24,
  lampBulbMinEmissive: 0.45,
  lampBulbMaxEmissive: 2.05,
  lampHaloOpacity: 0.072,
  pidMaxEmissiveIntensity: 0.72
} as const

/** Wet-platform procedural rain puddle constants (world-anchored, zero extra textures, zero extra draw calls). */
export const RAIN_PUDDLE_CONFIG = {
  macroFreq: 0.24,
  midFreq: 0.58,
  wetnessOnset: 0.18,
  wetnessFull: 0.72,
  edgeSoftLow: 0.055,
  edgeSoftHigh: 0.025,
  dampDarken: 0.70,
  puddleDarken: 0.46,
  puddleRoughness: 0.026,
  dampRoughnessMin: 0.40,
  maxSkyReflEmissive: 0.13
} as const

/**
 * World-anchored TSL procedural rain puddle nodes for horizontal platform asphalt/concrete surfaces.
 * Reuses `getSharedTslNoiseTexture()` (ZERO extra textures, ZERO extra draw calls) and `worldXZ()`.
 */
export function createPlatformPuddleNodes(
  uWetness: Node,
  uDaylight: Node | null,
  dryRoughness: number
): {
  puddleMask: Node
  dampScale: Node
  roughnessNode: Node
  skyReflEmissive: Node
} {
  const noiseTex = getSharedTslNoiseTexture()
  const wXZ = worldXZ()
  const macro = texture(noiseTex, wXZ.mul(RAIN_PUDDLE_CONFIG.macroFreq / 16)).g
  const mid = texture(noiseTex, wXZ.mul(RAIN_PUDDLE_CONFIG.midFreq / 16)).a
  const upFace = smoothstep(float(0.75), float(0.96), normalWorld.y.max(normalLocal.y.mul(0.0)))
  const wet = uWetness.clamp(0.0, 1.0)
  const wetDrive = smoothstep(float(RAIN_PUDDLE_CONFIG.wetnessOnset), float(RAIN_PUDDLE_CONFIG.wetnessFull), wet)
  const basin = macro.mul(0.62).add(mid.mul(0.38))
  const threshold = mix(float(0.88), float(0.55), wetDrive)
  const puddleMask = smoothstep(
    threshold.sub(RAIN_PUDDLE_CONFIG.edgeSoftLow),
    threshold.add(RAIN_PUDDLE_CONFIG.edgeSoftHigh),
    basin
  )
    .mul(wetDrive)
    .mul(upFace)

  const dampOnly = mix(float(1.0), float(RAIN_PUDDLE_CONFIG.dampDarken), wet.mul(0.68))
  const dampScale = dampOnly.mul(mix(float(1.0), float(RAIN_PUDDLE_CONFIG.puddleDarken), puddleMask))
  const dampRough = mix(float(dryRoughness), float(RAIN_PUDDLE_CONFIG.dampRoughnessMin), wet.mul(0.78))
  const roughnessNode = mix(dampRough, float(RAIN_PUDDLE_CONFIG.puddleRoughness), puddleMask)

  // Grazing-angle sky/canopy Fresnel specular sheen strictly inside puddle depressions (kept subtle & dark under roofs).
  const ndv = abs(normalView.normalize().dot(positionViewDirection.normalize())).clamp(0.0, 1.0)
  const fresnel = float(0.08).add(float(0.92).mul(pow(float(1.0).sub(ndv), float(4.2))))
  const dayMix = uDaylight ? uDaylight.clamp(0.0, 1.0) : float(0.35)
  const skyTint = mix(color('#1c2f4b'), color('#7f9ab8'), dayMix)
  const skyReflEmissive = skyTint
    .mul(fresnel.mul(RAIN_PUDDLE_CONFIG.maxSkyReflEmissive).clamp(0.0, RAIN_PUDDLE_CONFIG.maxSkyReflEmissive))
    .mul(puddleMask)

  return { puddleMask, dampScale, roughnessNode, skyReflEmissive }
}

/**
 * TSL warm luminaire ground pools locked precisely to the active station's 2 overhead canopy light sockets.
 * Zero extra PointLights, zero extra draw calls, zero bloom blowout.
 */
export function createCanopyPoolEmissiveNode(
  uPoolA: Node,
  uPoolB: Node,
  uPoolWeight: Node,
  uLampGlow: Node,
  puddleMask: Node
): Node {
  const upFace = smoothstep(float(0.75), float(0.96), normalLocal.y)
  const inv2r2 = float(1.0 / (2.0 * CANOPY_POOL_LIGHT_CONFIG.poolRadiusM * CANOPY_POOL_LIGHT_CONFIG.poolRadiusM))
  const dA = positionLocal.xz.sub(uPoolA.xz)
  const dB = positionLocal.xz.sub(uPoolB.xz)
  // Y-height band guard: never project 2D xz ground pools onto roofs/parapets above the luminaire.
  const belowA = float(1.0).sub(smoothstep(uPoolA.y.sub(0.30), uPoolA.y.sub(0.20), positionLocal.y))
  const belowB = float(1.0).sub(smoothstep(uPoolB.y.sub(0.30), uPoolB.y.sub(0.20), positionLocal.y))
  const poolA = exp(dA.dot(dA).mul(inv2r2).negate()).mul(belowA)
  const poolB = exp(dB.dot(dB).mul(inv2r2).negate()).mul(belowB)
  const combined = poolA.add(poolB).clamp(0.0, 1.0)
  const wetGain = float(0.75).add(puddleMask.mul(0.85))
  const strength = uLampGlow
    .mul(CANOPY_POOL_LIGHT_CONFIG.poolEmissivePeak)
    .clamp(0.0, 0.34)
    .mul(uPoolWeight)
    .mul(upFace)
    .mul(wetGain)
  return color('#ffb85c').rgb.mul(combined.mul(strength))
}

export interface PlatformPidRow {
  service: string
  destination: string
  timeLabel: string
  trackLabel: string
  highlight?: boolean
}

export interface PlatformPidSpec {
  bgHex: string
  headerBgHex: string
  headerTextHex: string
  accentHex: string
  borderHex: string | null
  rowTextHex: string
  timeHex: string
  serviceBadgeBg: string
  serviceBadgeText: string
  headerTitle: string
  platformLabel: string
  footerLabel: string
  rows: PlatformPidRow[]
}

function formatClockHHMM(hoursFloat: number): string {
  const totalMin = ((Math.round(hoursFloat * 60) % 1440) + 1440) % 1440
  const hh = Math.floor(totalMin / 60)
  const mm = totalMin % 60
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

function nextStationSpec(currentIndex1: number, step: number) {
  const zero = ((currentIndex1 - 1 + step) % GLOBAL_STATION_COUNT + GLOBAL_STATION_COUNT) % GLOBAL_STATION_COUNT
  return getStationSpecByIndex(zero + 1)
}

/** Period- and country-authentic hanging departure PID board specification driven by live route & solar time. */
export function resolvePlatformPidSpec(desc: StationDescriptor, localSolarTime = 10.17, bostonDeparture = false): PlatformPidSpec {
  const next1 = nextStationSpec(desc.index, 1)
  const next2 = nextStationSpec(desc.index, 2)
  const dep1 = formatClockHHMM(localSolarTime + 3 / 60)
  const dep2 = formatClockHHMM(localSolarTime + 21 / 60)

  const base = {
    rows: [
      { service: 'EC 01', destination: next1.name, timeLabel: dep1, trackLabel: '1', highlight: true },
      { service: 'IR 14', destination: next2.name, timeLabel: dep2, trackLabel: '2', highlight: false }
    ]
  }

  if (desc.country === 'Switzerland') {
    return {
      bgHex: '#0d2654',
      headerBgHex: '#193670',
      headerTextHex: '#f5f7fa',
      accentHex: '#c81d25',
      borderHex: null,
      rowTextHex: '#f2f6fc',
      timeHex: '#ffd870',
      serviceBadgeBg: '#c81d25',
      serviceBadgeText: '#ffffff',
      headerTitle: 'Abfahrt · Départ',
      platformLabel: 'Gl. 1',
      footerLabel: `SBB CFF FFS · ${desc.name}`,
      rows: [
        { service: 'EC', destination: next1.name, timeLabel: dep1, trackLabel: '1', highlight: true },
        { service: 'IC', destination: next2.name, timeLabel: dep2, trackLabel: '2', highlight: false }
      ]
    }
  }
  if (desc.country === 'Austria') {
    return {
      bgHex: '#0a2b57',
      headerBgHex: '#0d3b75',
      headerTextHex: '#f7f9fc',
      accentHex: '#e31e24',
      borderHex: '#e8eff7',
      rowTextHex: '#f4f7fb',
      timeHex: '#ffd466',
      serviceBadgeBg: '#d81e28',
      serviceBadgeText: '#ffffff',
      headerTitle: 'Abfahrt · Departure',
      platformLabel: 'Bst. 1',
      footerLabel: `ÖBB · ${desc.name}`,
      rows: [
        { service: 'RJX', destination: next1.name, timeLabel: dep1, trackLabel: '1', highlight: true },
        { service: 'EC', destination: next2.name, timeLabel: dep2, trackLabel: '2', highlight: false }
      ]
    }
  }
  if (desc.country === 'Hungary') {
    return {
      bgHex: '#08254d',
      headerBgHex: '#0a3678',
      headerTextHex: '#ffffff',
      accentHex: '#f2c41a',
      borderHex: '#eef3f9',
      rowTextHex: '#f5f8fc',
      timeHex: '#f5d04c',
      serviceBadgeBg: '#f2c41a',
      serviceBadgeText: '#0a254d',
      headerTitle: 'Indulás · Departures',
      platformLabel: '1. vág.',
      footerLabel: `MÁV-START · ${desc.name}`,
      ...base
    }
  }
  if (desc.country === 'Serbia') {
    return {
      bgHex: '#08234a',
      headerBgHex: '#0f3d7d',
      headerTextHex: '#ffffff',
      accentHex: '#4ea3e8',
      borderHex: '#eef3f9',
      rowTextHex: '#f4f8fc',
      timeHex: '#ffcf64',
      serviceBadgeBg: '#2e7fc4',
      serviceBadgeText: '#ffffff',
      headerTitle: 'ПОЛАСЦИ · DEP',
      platformLabel: 'Peron 1',
      footerLabel: `SRBIJA VOZ · ${desc.name}`,
      ...base
    }
  }
  if (desc.country === 'Bulgaria') {
    return {
      bgHex: '#08244f',
      headerBgHex: '#0c3876',
      headerTextHex: '#ffffff',
      accentHex: '#dbe8fa',
      borderHex: '#eef3f9',
      rowTextHex: '#f4f8fc',
      timeHex: '#ffcf64',
      serviceBadgeBg: '#1c56a0',
      serviceBadgeText: '#ffffff',
      headerTitle: 'ЗАМИНАВАЩИ · DEP',
      platformLabel: 'Коловоз 1',
      footerLabel: `BDŽ · ${desc.name}`,
      ...base
    }
  }
  if (desc.country === 'Türkiye') {
    return {
      bgHex: '#121c27',
      headerBgHex: '#b91c24',
      headerTextHex: '#ffffff',
      accentHex: '#0d5c9e',
      borderHex: '#dce3ec',
      rowTextHex: '#f2f5f8',
      timeHex: '#ffd268',
      serviceBadgeBg: '#0d5c9e',
      serviceBadgeText: '#ffffff',
      headerTitle: 'KALKIŞ · DEPARTURE',
      platformLabel: 'Peron 1',
      footerLabel: `${desc.operator} · ${desc.name}`,
      rows: [
        { service: 'YHT', destination: next1.name, timeLabel: dep1, trackLabel: '1', highlight: true },
        { service: 'EC', destination: next2.name, timeLabel: dep2, trackLabel: '2', highlight: false }
      ]
    }
  }
  if (desc.country === 'Georgia') {
    return {
      bgHex: '#081d3f',
      headerBgHex: '#10346b',
      headerTextHex: '#ffffff',
      accentHex: '#c41e3a',
      borderHex: '#eef3f9',
      rowTextHex: '#f4f8fc',
      timeHex: '#ffd268',
      serviceBadgeBg: '#c41e3a',
      serviceBadgeText: '#ffffff',
      headerTitle: 'გასვლა · DEP',
      platformLabel: 'Plat 1',
      footerLabel: `GR · ${desc.name}`,
      ...base
    }
  }
  if (desc.country === 'Azerbaijan') {
    return {
      bgHex: '#06254d',
      headerBgHex: '#0b3d7a',
      headerTextHex: '#ffffff',
      accentHex: '#0099d8',
      borderHex: '#eef3f9',
      rowTextHex: '#f4f8fc',
      timeHex: '#ffd268',
      serviceBadgeBg: '#0099d8',
      serviceBadgeText: '#ffffff',
      headerTitle: 'YOLA DÜŞMƏ · DEP',
      platformLabel: 'Plat 1',
      footerLabel: `ADY · ${desc.name}`,
      ...base
    }
  }
  if (desc.country === 'Kazakhstan') {
    return {
      bgHex: '#06244d',
      headerBgHex: '#0a3670',
      headerTextHex: '#ffffff',
      accentHex: '#f0c030',
      borderHex: '#f5f8fc',
      rowTextHex: '#f6f8fb',
      timeHex: '#f5dc86',
      serviceBadgeBg: '#f0c030',
      serviceBadgeText: '#0a2b57',
      headerTitle: 'ЖӨНЕЛТУ · DEP',
      platformLabel: 'Plat 1',
      footerLabel: `ҚТЖ / KTZ · ${desc.name}`,
      ...base
    }
  }
  if (desc.country === 'UK') {
    return {
      bgHex: '#111316',
      headerBgHex: '#20242a',
      headerTextHex: '#f4f2ec',
      accentHex: '#b5121b',
      borderHex: '#596068',
      rowTextHex: '#ffc44d',
      timeHex: '#ffcf66',
      serviceBadgeBg: '#b5121b',
      serviceBadgeText: '#ffffff',
      headerTitle: 'Departures',
      platformLabel: 'Plat 1',
      footerLabel: `LNER · ${desc.name}`,
      rows: [
        { service: 'LNER', destination: next1.name, timeLabel: dep1, trackLabel: '1', highlight: true },
        { service: 'EC', destination: next2.name, timeLabel: dep2, trackLabel: '2', highlight: false }
      ]
    }
  }
  if (desc.stationStyle === 'cn-hsr-canopy') {
    return {
      bgHex: '#122952',
      headerBgHex: '#1d468a',
      headerTextHex: '#ffffff',
      accentHex: '#d7e2f0',
      borderHex: '#b8cbe3',
      rowTextHex: '#f2f7ff',
      timeHex: '#ffd86b',
      serviceBadgeBg: '#2b67c4',
      serviceBadgeText: '#ffffff',
      headerTitle: '发车 · Departures',
      platformLabel: '1站台',
      footerLabel: `${desc.localName} · CRH`,
      rows: [
        { service: 'G101', destination: next1.name, timeLabel: dep1, trackLabel: '1', highlight: true },
        { service: 'D208', destination: next2.name, timeLabel: dep2, trackLabel: '2', highlight: false }
      ]
    }
  }
  if (desc.stationStyle === 'jp-concourse') {
    return {
      bgHex: '#101d30',
      headerBgHex: '#18304f',
      headerTextHex: '#ffffff',
      accentHex: '#3ba64a',
      borderHex: '#6b87ae',
      rowTextHex: '#f2f7ff',
      timeHex: '#ffd068',
      serviceBadgeBg: '#3ba64a',
      serviceBadgeText: '#0c1926',
      headerTitle: '発車 · Departure',
      platformLabel: '1番線',
      footerLabel: `${desc.operator} · ${desc.name}`,
      ...base
    }
  }
  if (desc.stationStyle === 'paris-vault') {
    return {
      bgHex: '#101d33',
      headerBgHex: '#182b4b',
      headerTextHex: '#ffffff',
      accentHex: '#eab238',
      borderHex: '#c8d4e6',
      rowTextHex: '#f4f7fb',
      timeHex: '#ffcf5c',
      serviceBadgeBg: '#a61c3c',
      serviceBadgeText: '#ffffff',
      headerTitle: 'Départs · Voie 1',
      platformLabel: 'Voie 1',
      footerLabel: `SNCF · ${desc.name}`,
      rows: [
        { service: 'TGV', destination: next1.name, timeLabel: dep1, trackLabel: '1', highlight: true },
        { service: 'TER', destination: next2.name, timeLabel: dep2, trackLabel: '2', highlight: false }
      ]
    }
  }
  if (desc.country === 'USA') {
    const isBoston = desc.stationId === 'boston-south'
    const isPenn = desc.stationId === 'new-york-penn'
    const isDowneaster = desc.stationId === 'portland-me' || desc.stationId === 'freeport' || desc.stationId === 'brunswick' || desc.stationId === 'waterville-me' || desc.stationId === 'jackman-me'
    const isNec = isBoston || isPenn || desc.stationId === 'providence' || desc.stationId === 'new-haven-union'
    const isZephyr = desc.stationId === 'denver-union' || desc.stationId === 'galesburg' || desc.stationId === 'osceola' || desc.stationId === 'omaha' || desc.stationId === 'lincoln-ne' || desc.stationId === 'hastings-ne' || desc.stationId === 'mccook' || desc.stationId === 'fort-morgan'
    const isLakeShoreOnly = desc.stationId === 'chicago-union' || desc.stationId === 'south-bend' || desc.stationId === 'toledo' || desc.stationId === 'cleveland' || desc.stationId === 'erie'
    const isMta = desc.stationId === 'poughkeepsie' || desc.stationId === 'new-haven-union'
    const trackLabel = isBoston ? 'Track 4' : isPenn ? 'Track 9' : 'Track 1'
    const svc1 = isDowneaster ? 'DWN' : isNec ? 'ACELA' : isZephyr ? 'CZ' : isLakeShoreOnly ? 'LSL' : 'EMP'
    const svc2 = isDowneaster ? 'DWN' : isMta ? 'MNR' : isNec ? 'NER' : isZephyr ? 'SWC' : isLakeShoreOnly ? 'CAP' : 'LSL'
    const dest1 = isBoston && bostonDeparture ? portlandStops[1].name : next1.name
    const dest2 = isBoston && bostonDeparture ? 'Portland (ME)' : next2.name
    const accentHex = isMta ? (desc.stationId === 'poughkeepsie' ? '#009b3a' : '#d21b2c') : isBoston || desc.stationId === 'providence' ? '#7a2582' : '#0082ba'
    const headerTitle = isDowneaster ? 'Amtrak Downeaster' : isPenn ? 'Departures · Penn / Moynihan' : 'Departures · Amtrak'
    const footerLabel = isDowneaster
      ? `AMTRAK DOWNEASTER · ${desc.name}`
      : isMta
        ? `MTA METRO-NORTH · AMTRAK · ${desc.name}`
        : isBoston || desc.stationId === 'providence'
          ? `AMTRAK · MBTA · ${desc.name}`
          : `AMTRAK · ${desc.name}`
    return {
      bgHex: '#0c1c30',
      headerBgHex: '#0f3366',
      headerTextHex: '#f5f8fc',
      accentHex,
      borderHex: '#8ba4c4',
      rowTextHex: '#f4f7fb',
      timeHex: '#ffd268',
      serviceBadgeBg: isDowneaster ? '#c4202b' : isNec ? '#0082ba' : '#1b5799',
      serviceBadgeText: '#ffffff',
      headerTitle,
      platformLabel: trackLabel,
      footerLabel,
      rows: [
        { service: svc1, destination: dest1, timeLabel: dep1, trackLabel: trackLabel.replace('Track ', ''), highlight: true },
        { service: svc2, destination: dest2, timeLabel: dep2, trackLabel: isBoston ? '5' : isPenn ? '10' : '2', highlight: false }
      ]
    }
  }
  if (desc.country === 'Canada') {
    return {
      bgHex: '#12151a',
      headerBgHex: '#1d2229',
      headerTextHex: '#f8fafc',
      accentHex: '#f2b705',
      borderHex: '#d4a62a',
      rowTextHex: '#f4f7fb',
      timeHex: '#ffd268',
      serviceBadgeBg: '#f2b705',
      serviceBadgeText: '#14171c',
      headerTitle: 'Départs / Departures · VIA Rail',
      platformLabel: 'Voie 1',
      footerLabel: `VIA RAIL CANADA · ${desc.name}`,
      rows: [
        { service: 'VIA', destination: next1.name, timeLabel: dep1, trackLabel: '1', highlight: true },
        { service: 'VIA', destination: next2.name, timeLabel: dep2, trackLabel: '2', highlight: false }
      ]
    }
  }
  return {
    bgHex: '#101e30',
    headerBgHex: '#172c47',
    headerTextHex: '#f4f7fb',
    accentHex: '#d9ae63',
    borderHex: '#8da2bd',
    rowTextHex: '#f4f7fb',
    timeHex: '#ffd268',
    serviceBadgeBg: '#c84b31',
    serviceBadgeText: '#ffffff',
    headerTitle: 'Departures',
    platformLabel: 'Plat 1',
    footerLabel: `${desc.operator} · ${desc.name}`,
    rows: base.rows
  }
}

export function createPlatformPidTexture(
  desc: StationDescriptor,
  localSolarTime = 10.17,
  bostonDeparture = false
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 192
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const spec = resolvePlatformPidSpec(desc, localSolarTime, bostonDeparture)

  // Outer enclosure field
  ctx.fillStyle = spec.bgHex
  ctx.fillRect(0, 0, 512, 192)

  // Header bar
  ctx.fillStyle = spec.headerBgHex
  ctx.fillRect(0, 0, 512, 46)
  ctx.fillStyle = spec.accentHex
  ctx.fillRect(0, 42, 512, 5)

  // Header text & platform badge
  ctx.fillStyle = spec.headerTextHex
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
  ctx.fillText(spec.headerTitle, 18, 22)

  ctx.textAlign = 'right'
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
  ctx.fillText(spec.platformLabel, 494, 22)

  // Two crisp departure rows
  spec.rows.forEach((row, i) => {
    const ry = 76 + i * 48
    if (i === 1) {
      ctx.fillStyle = 'rgba(255,255,255,0.14)'
      ctx.fillRect(16, ry - 25, 480, 1.5)
    }

    // Service badge
    ctx.fillStyle = row.highlight ? spec.serviceBadgeBg : 'rgba(255,255,255,0.16)'
    ctx.fillRect(16, ry - 15, 68, 30)
    ctx.fillStyle = row.highlight ? spec.serviceBadgeText : spec.rowTextHex
    ctx.textAlign = 'center'
    ctx.font = '700 17px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
    ctx.fillText(row.service, 50, ry + 1)

    // Destination (auto-fit so long station names never clip!)
    ctx.fillStyle = spec.rowTextHex
    ctx.textAlign = 'left'
    let fontPx = 23
    ctx.font = `600 ${fontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    while (fontPx > 14 && ctx.measureText(row.destination).width > 286) {
      fontPx -= 1
      ctx.font = `600 ${fontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    }
    ctx.fillText(row.destination, 98, ry + 1)

    // Time
    ctx.fillStyle = spec.timeHex
    ctx.textAlign = 'right'
    ctx.font = '700 23px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, monospace'
    ctx.fillText(row.timeLabel, 466, ry + 1)

    // Track number pill
    ctx.fillStyle = 'rgba(255,255,255,0.18)'
    ctx.fillRect(474, ry - 14, 24, 28)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.font = '700 16px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
    ctx.fillText(row.trackLabel, 486, ry + 1)
  })

  // Footer micro-bar
  ctx.fillStyle = 'rgba(0,0,0,0.28)'
  ctx.fillRect(0, 158, 512, 34)
  ctx.fillStyle = 'rgba(240,245,252,0.82)'
  ctx.textAlign = 'left'
  ctx.font = '600 14px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
  ctx.fillText(spec.footerLabel, 18, 176)

  if (spec.borderHex) {
    ctx.strokeStyle = spec.borderHex
    ctx.lineWidth = 4
    ctx.strokeRect(2, 2, 508, 188)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.flipY = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

export interface PlatformPidPlacement {
  x: number
  y: number
  z: number
  rodTopY: number
}

export interface PidAvoidSocket {
  x: number
  y: number
  z: number
}

/**
 * Compute a guaranteed track-clear, sign-collision-free hanging PID position in station-local space.
 * Respects Track 1 (`±1.62 m`), Track 2 (`track2X ± 1.62 m`), `PLATFORM_TOP_Y = 0.96 m`, and existing sockets.
 */
export function computePlatformPidPlacement(params: {
  sideSign: 1 | -1
  canopyRefX?: number | null
  canopyRefY?: number | null
  anchorZ?: number
  terminusEndZ?: number
  avoidSockets?: readonly PidAvoidSocket[]
}): PlatformPidPlacement {
  const { sideSign, canopyRefX, canopyRefY, anchorZ = 0, terminusEndZ, avoidSockets = [] } = params
  const halfW = PID_BOARD_WIDTH_M * 0.5
  const track1ClearAbs = TRACK_ENVELOPE_HALF_W + PID_MIN_TRACK_CLEARANCE_M + halfW // 2.76 m minimum |x|
  const rawX = typeof canopyRefX === 'number' && Math.sign(canopyRefX) === sideSign ? canopyRefX + sideSign * 0.55 : sideSign * 4.92
  let x = rawX
  if (sideSign > 0) {
    x = Math.max(track1ClearAbs, Math.min(5.95, rawX))
  } else {
    const track2Edge = -ISLAND_PLATFORM_TRACK2_LAT_M + TRACK_ENVELOPE_HALF_W + PID_MIN_TRACK_CLEARANCE_M + halfW // -6.00 m
    x = Math.min(-track1ClearAbs, Math.max(track2Edge, rawX))
  }

  const y = DWELL_PLATFORM_TOP_Y + 2.38 // center 3.34 m -> bottom 3.07 m (2.11 m clear above 0.96 m platform, clears overhead clocks!)
  const boardTop = y + PID_BOARD_HEIGHT_M * 0.5 + 0.03
  const rodTopY = Math.max(boardTop + 0.45, Math.min(9.8, typeof canopyRefY === 'number' ? canopyRefY : 4.65))

  const candidates = [
    anchorZ + 4.0,
    anchorZ - 5.8,
    anchorZ + 10.2,
    anchorZ - 11.4,
    anchorZ + 16.0,
    anchorZ - 18.0
  ]
  const maxAllowedZ = typeof terminusEndZ === 'number' ? terminusEndZ - 3.5 : Infinity

  let chosenZ = candidates[0]
  let bestScore = -Infinity
  for (const cz of candidates) {
    if (cz > maxAllowedZ) continue
    let minDist = Infinity
    for (const s of avoidSockets) {
      if (Math.sign(s.x) !== sideSign) continue
      const d = Math.abs(s.z - cz)
      if (d < minDist) minDist = d
    }
    if (minDist >= PID_MIN_SIGN_SEPARATION_M) {
      chosenZ = cz
      break
    }
    if (minDist > bestScore) {
      bestScore = minDist
      chosenZ = cz
    }
  }
  if (chosenZ > maxAllowedZ) {
    chosenZ = maxAllowedZ - 2.0
  }

  return { x, y, z: chosenZ, rodTopY }
}

export interface BuiltPlatformPid {
  group: THREE.Group
  screenMat: THREE.MeshStandardNodeMaterial
  texture: THREE.CanvasTexture | null
  dispose: () => void
}

/**
 * Build a crisp 2-draw-call double-sided hanging departure PID board:
 *  - Draw call 1: merged dark-iron bezel housing + twin vertical hanger rods (`ironMat`, shared!)
 *  - Draw call 2: single double-sided 2-quad `BufferGeometry` screen face (`CanvasTexture`, zero bloom blowout!)
 */
export function buildHangingPlatformPidBoard(
  desc: StationDescriptor,
  placement: PlatformPidPlacement,
  ironMat: THREE.MeshStandardNodeMaterial,
  localSolarTime = 10.17,
  initialEmissiveIntensity = 0.45,
  bostonDeparture = false
): BuiltPlatformPid {
  const group = new THREE.Group()
  group.name = `PlatformPidBoard_${desc.stationId}`
  group.position.set(placement.x, placement.y, placement.z)

  const tex = createPlatformPidTexture(desc, localSolarTime, bostonDeparture)
  const clampedEmissive = Math.min(CANOPY_POOL_LIGHT_CONFIG.pidMaxEmissiveIntensity, Math.max(0.20, initialEmissiveIntensity))
  const screenMat = new THREE.MeshStandardNodeMaterial({
    color: '#ffffff',
    map: tex,
    emissive: '#ffffff',
    emissiveMap: tex,
    emissiveIntensity: clampedEmissive,
    roughness: 0.24,
    metalness: 0.08
  })
  screenMat.userData.chunkOwned = true

  // Merge slim dark-iron housing box + twin vertical hanger rods into 1 BufferGeometry (1 draw call)
  const hw = PID_BOARD_WIDTH_M * 0.5
  const hh = PID_BOARD_HEIGHT_M * 0.5
  const hd = PID_BOARD_DEPTH_M * 0.5
  const framePad = 0.04
  const rodLen = Math.max(0.35, placement.rodTopY - (placement.y + hh + framePad))
  const rodCenterY = hh + framePad + rodLen * 0.5
  const rodOffsetX = hw * 0.68

  const parts: THREE.BufferGeometry[] = []
  const boxG = new THREE.BoxGeometry(PID_BOARD_WIDTH_M + framePad * 2, PID_BOARD_HEIGHT_M + framePad * 2, PID_BOARD_DEPTH_M)
  parts.push(boxG)
  for (const rx of [-rodOffsetX, rodOffsetX]) {
    const rodG = new THREE.CylinderGeometry(0.018, 0.018, rodLen, 6)
    rodG.translate(rx, rodCenterY, 0)
    parts.push(rodG)
  }

  let totalVerts = 0
  let totalIdx = 0
  for (const g of parts) {
    totalVerts += g.attributes.position.count
    totalIdx += g.index ? g.index.count : g.attributes.position.count
  }
  const mergedPos = new Float32Array(totalVerts * 3)
  const mergedNorm = new Float32Array(totalVerts * 3)
  const mergedIdx = new Uint16Array(totalIdx)
  let vOff = 0
  let iOff = 0
  for (const g of parts) {
    const p = g.attributes.position
    const n = g.attributes.normal
    mergedPos.set(p.array as Float32Array, vOff * 3)
    mergedNorm.set(n.array as Float32Array, vOff * 3)
    if (g.index) {
      const idx = g.index.array
      for (let k = 0; k < idx.length; k++) mergedIdx[iOff + k] = idx[k] + vOff
      iOff += idx.length
    } else {
      for (let k = 0; k < p.count; k++) mergedIdx[iOff + k] = vOff + k
      iOff += p.count
    }
    vOff += p.count
    g.dispose()
  }
  const housingGeom = new THREE.BufferGeometry()
  housingGeom.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3))
  housingGeom.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3))
  housingGeom.setIndex(new THREE.BufferAttribute(mergedIdx, 1))
  housingGeom.computeBoundingSphere()

  const housingMesh = new THREE.Mesh(housingGeom, ironMat)
  housingMesh.name = 'PidHousingAndRods'
  housingMesh.userData.sharedAssetGeom = false
  housingMesh.castShadow = false
  housingMesh.receiveShadow = false
  group.add(housingMesh)

  // Single 2-quad double-sided screen mesh facing -Z and +Z (1 draw call)
  const zFace = hd + 0.004
  const scrPos = new Float32Array([
    // -Z face (reads looking forward along +Z, and head-on from Car 02 when PID is ahead!)
    hw, -hh, -zFace,
    -hw, -hh, -zFace,
    -hw, hh, -zFace,
    hw, hh, -zFace,
    // +Z face (reads looking back along -Z)
    -hw, -hh, zFace,
    hw, -hh, zFace,
    hw, hh, zFace,
    -hw, hh, zFace
  ])
  const scrNorm = new Float32Array([
    0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1,
    0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1
  ])
  const scrUv = new Float32Array([
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1
  ])
  const scrIdx = new Uint16Array([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
  const scrGeom = new THREE.BufferGeometry()
  scrGeom.setAttribute('position', new THREE.BufferAttribute(scrPos, 3))
  scrGeom.setAttribute('normal', new THREE.BufferAttribute(scrNorm, 3))
  scrGeom.setAttribute('uv', new THREE.BufferAttribute(scrUv, 2))
  scrGeom.setIndex(new THREE.BufferAttribute(scrIdx, 1))
  scrGeom.computeBoundingSphere()

  const screenMesh = new THREE.Mesh(scrGeom, screenMat)
  screenMesh.name = 'PidScreenFaces'
  screenMesh.userData.sharedAssetGeom = false
  screenMesh.castShadow = false
  screenMesh.receiveShadow = false
  group.add(screenMesh)

  const dispose = () => {
    group.removeFromParent()
    housingGeom.dispose()
    scrGeom.dispose()
    screenMat.dispose()
    tex?.dispose()
  }

  return { group, screenMat, texture: tex, dispose }
}
