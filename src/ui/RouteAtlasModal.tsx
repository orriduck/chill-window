import React, { memo, useCallback, useEffect, useMemo, useRef } from 'react'
import { useTrainStore } from '../store/trainStore'
import {
  GLOBAL_ANCHOR_HUBS,
  GLOBAL_LEGS,
  GLOBAL_LOOP_LENGTH_M,
  GLOBAL_REAL_CIRCUIT_KM,
  GLOBAL_STATION_COUNT,
  GLOBAL_STATIONS,
  formatLatLon,
  formatUtcOffset,
  sampleGlobalLocation,
  type LegKind,
  type StationTier
} from '../world/GlobalRailNetwork'
import {
  formatClock12,
  formatEtaShort,
  formatLegMinutes,
  formatTemperatureC,
  formatWeatherLabel
} from './nordicFormat'
import {
  MAJOR_HUB_LABELS,
  NATURAL_EARTH_LAND_COMBINED_PATH,
  SHORT_STATION_LABELS,
  WORLD_GRATICULES,
  WORLD_MAP_HEIGHT,
  WORLD_MAP_WIDTH,
  WORLD_RENDERED_LEGS,
  WORLD_STATIC_LEG_PATHS,
  WORLD_STATION_POINTS,
  interpolateLegGeoPosition,
  projectLonLat
} from './worldMapData'

/**
 * Legacy circular-loop geometry helper preserved for unit-test compatibility.
 */
export function computeAtlasPoint(distanceM: number, radius = 86, cx = 215, cy = 158): {
  x: number
  y: number
  angleRad: number
} {
  const frac =
    (((distanceM % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M) /
    GLOBAL_LOOP_LENGTH_M
  const angleRad = -Math.PI * 0.5 + frac * Math.PI * 2
  return {
    x: cx + Math.cos(angleRad) * radius,
    y: cy + Math.sin(angleRad) * radius,
    angleRad
  }
}

const TIER_LABELS: Record<StationTier, string> = {
  hub: 'HUB',
  regional: 'REGIONAL',
  halt: 'HALT'
}

const LEG_KIND_LABELS: Record<LegKind, string> = {
  'real-osm': 'OSM TRUNK',
  'subsea-tunnel': 'SUBSEA TUNNEL',
  'wilderness-overland': 'WILDERNESS'
}

const LEG_KIND_CLASS: Record<LegKind, string> = {
  'real-osm': 'is-osm',
  'subsea-tunnel': 'is-subsea',
  'wilderness-overland': 'is-wilderness'
}

const MAJOR_HUB_LABEL_BY_ID = new Map(MAJOR_HUB_LABELS.map((spec) => [spec.stationId, spec]))
const SUBSEA_TUNNEL_COUNT = GLOBAL_LEGS.filter((leg) => leg.legKind === 'subsea-tunnel').length
const CIRCUIT_KM_FORMATTED = GLOBAL_REAL_CIRCUIT_KM.toLocaleString('en-US')
const INTERMEDIATE_STATIONS = GLOBAL_STATIONS.filter((st) => !st.isAnchorHub)
const NON_ASCII_RE = /[^\x00-\x7F]/

function formatBilingualLocalSuffix(name: string, localName: string): string | null {
  if (!localName || localName === name) return null
  return NON_ASCII_RE.test(localName) ? localName : null
}

const TIMETABLE_ROWS = GLOBAL_STATIONS.map((st) => ({
  st,
  numStr: String(st.stationNumber).padStart(3, '0'),
  localSuffix: formatBilingualLocalSuffix(st.name, st.localName),
  legMeta: `${st.realDistanceKm.toLocaleString('en-US')} km · ${formatLegMinutes(st.estimatedMinutes)}`,
  subLine: `${st.country} · ${st.operator} · ${st.trunkName}`,
  rowKindClass: st.isAnchorHub ? 'is-anchor-hub' : 'is-intermediate-stop',
  tierClass: st.isAnchorHub ? 'tier-anchor' : `tier-${st.stationTier}`,
  tierLabel: st.isAnchorHub ? 'ANCHOR HUB' : TIER_LABELS[st.stationTier],
  legKindClass:
    st.legKind === 'subsea-tunnel'
      ? 'kind-subsea'
      : st.legKind === 'wilderness-overland'
        ? 'kind-wilderness'
        : 'kind-osm',
  legKindLabel: LEG_KIND_LABELS[st.legKind]
}))

const ATLAS_PICK_RADIUS = 14

/**
 * Nearest station to a point in world-map SVG units, or null when none lies within `maxDist`.
 */
export function pickAtlasStationAt(x: number, y: number, maxDist = ATLAS_PICK_RADIUS): number | null {
  let best: number | null = null
  let bestD2 = maxDist * maxDist
  for (let i = 0; i < WORLD_STATION_POINTS.length; i++) {
    const pt = WORLD_STATION_POINTS[i]
    const d2 = (pt.x - x) ** 2 + (pt.y - y) ** 2
    if (d2 <= bestD2) {
      bestD2 = d2
      best = GLOBAL_STATIONS[i].index
    }
  }
  return best
}

/**
 * Pure consistency helper ensuring the world map and planetary timetable highlight
 * the exact same station during `dwelling` (`currentStation`) vs `cruising` (`nextStation`).
 */
export function resolveAtlasHighlightedStation(params: {
  stationPhase: string
  currentStationName: string | null
  nextStationName: string
  currentLegIndex: number
}): { name: string; index: number } {
  const name =
    params.stationPhase === 'dwelling' && params.currentStationName
      ? params.currentStationName
      : params.nextStationName
  const matched = GLOBAL_STATIONS.find((st) => st.name === name)
  return {
    name,
    index: matched ? matched.index : params.currentLegIndex
  }
}

function readStationIndexFromTarget(target: EventTarget | null): number | null {
  if (!(target instanceof Element)) return null
  const el = target.closest('[data-station-index]')
  if (!el) return null
  const raw = el.getAttribute('data-station-index')
  if (raw === null) return null
  const idx = Number(raw)
  return Number.isInteger(idx) ? idx : null
}

/** Static SVG map backdrop (ocean, graticules, merged Natural Earth land & static rail trunk layers). */
const AtlasStaticMapBackdrop = memo(function AtlasStaticMapBackdrop() {
  return (
    <>
      <defs>
        <linearGradient id="atlas-ocean-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0a121c" />
          <stop offset="52%" stopColor="#0e1927" />
          <stop offset="100%" stopColor="#091018" />
        </linearGradient>
        <radialGradient id="atlas-beacon-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(240, 194, 122, 0.72)" />
          <stop offset="55%" stopColor="rgba(240, 194, 122, 0.22)" />
          <stop offset="100%" stopColor="rgba(240, 194, 122, 0)" />
        </radialGradient>
      </defs>

      {/* Ocean Canvas */}
      <rect
        x="0"
        y="0"
        width={WORLD_MAP_WIDTH}
        height={WORLD_MAP_HEIGHT}
        fill="url(#atlas-ocean-grad)"
      />

      {/* Latitude & Longitude Graticules */}
      <g className="atlas-graticule-layer" aria-hidden="true">
        {WORLD_GRATICULES.map((g) => {
          if (g.kind === 'lat') {
            const { y } = projectLonLat(0, g.deg)
            const isArctic = g.emphasis === 'arctic'
            const isEq = g.emphasis === 'equator'
            return (
              <g key={g.id}>
                <line
                  x1="0"
                  y1={y}
                  x2={WORLD_MAP_WIDTH}
                  y2={y}
                  stroke={
                    isArctic
                      ? 'rgba(125, 211, 252, 0.26)'
                      : isEq
                        ? 'rgba(246, 243, 236, 0.16)'
                        : 'rgba(246, 243, 236, 0.08)'
                  }
                  strokeWidth={isEq ? 0.9 : 0.75}
                  strokeDasharray={isArctic ? '6 5' : isEq ? undefined : '2 6'}
                />
                <text
                  x="10"
                  y={y - 4}
                  className={`atlas-grat-label ${isArctic ? 'is-arctic' : ''}`}
                >
                  {g.label}
                </text>
              </g>
            )
          }
          const { x } = projectLonLat(g.deg, 0)
          return (
            <g key={g.id}>
              <line
                x1={x}
                y1="0"
                x2={x}
                y2={WORLD_MAP_HEIGHT}
                stroke="rgba(246, 243, 236, 0.07)"
                strokeWidth="0.7"
                strokeDasharray="2 6"
              />
              <text
                x={x + 4}
                y={WORLD_MAP_HEIGHT - 8}
                className="atlas-grat-label"
              >
                {g.label}
              </text>
            </g>
          )
        })}
      </g>

      {/* Natural Earth 110m Landmasses (merged single path) */}
      <g className="atlas-land-layer">
        <path d={NATURAL_EARTH_LAND_COMBINED_PATH} className="atlas-land-poly" />
      </g>

      {/* Dense 1:1 Global Rail Legs (antimeridian-split, grouped by legKind into 3 paths) */}
      <g className="atlas-legs-layer">
        <path d={WORLD_STATIC_LEG_PATHS['real-osm']} className="atlas-leg-path is-osm" />
        <path d={WORLD_STATIC_LEG_PATHS['subsea-tunnel']} className="atlas-leg-path is-subsea" />
        <path d={WORLD_STATIC_LEG_PATHS['wilderness-overland']} className="atlas-leg-path is-wilderness" />
      </g>
    </>
  )
})

/** Active leg highlight overlay; re-renders only when the train transitions to a new leg. */
const AtlasActiveLegOverlay = memo(function AtlasActiveLegOverlay({
  activeLegIndex
}: {
  activeLegIndex: number
}) {
  const leg = WORLD_RENDERED_LEGS[activeLegIndex]
  if (!leg) return null
  const kindClass = LEG_KIND_CLASS[leg.legKind]
  return (
    <g
      className="atlas-active-leg-layer"
      data-leg-index={leg.legIndex}
      data-leg-kind={leg.legKind}
    >
      {leg.svgPaths.map((d, segIdx) => (
        <path key={`glow-${segIdx}`} d={d} className={`atlas-leg-glow ${kindClass}`} />
      ))}
      {leg.svgPaths.map((d, segIdx) => (
        <path
          key={`seg-${segIdx}`}
          d={d}
          className={`atlas-leg-path ${kindClass} is-active`}
        />
      ))}
    </g>
  )
})

/** Station dots and curated hub labels; re-renders only on active/stamped station changes. */
const AtlasStationsLayer = memo(function AtlasStationsLayer({
  highlightedIndex,
  visitedSet,
  onBoard
}: {
  highlightedIndex: number
  visitedSet: ReadonlySet<string>
  onBoard?: (stationIndex: number) => void
}) {
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<SVGGElement>) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      const idx = readStationIndexFromTarget(e.target)
      if (idx !== null) {
        e.preventDefault()
        onBoard?.(idx)
      }
    },
    [onBoard]
  )

  return (
    <g onKeyDown={onKeyDown}>
      {/* Subtle Intermediate Station Ticks along the dense 1:1 network */}
      <g className="atlas-intermediate-layer">
        {INTERMEDIATE_STATIONS.map((st) => {
          const pt = WORLD_STATION_POINTS[st.index]
          const isHighlighted = st.index === highlightedIndex
          const isStamped = visitedSet.has(st.id)
          const r = isHighlighted ? 4.2 : st.stationTier === 'hub' ? 2.4 : 1.75
          return (
            <g
              key={st.id}
              className="atlas-node"
              data-station-id={st.id}
              data-station-index={st.index}
              role="button"
              tabIndex={0}
              aria-label={`Board at ${st.name}`}
            >
              {isHighlighted && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={r + 4.4}
                  fill="rgba(240, 194, 122, 0.22)"
                  stroke="rgba(240, 194, 122, 0.78)"
                  strokeWidth="1.15"
                />
              )}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={r}
                className={`atlas-station-dot is-intermediate tier-${st.stationTier} ${isHighlighted ? 'is-highlighted' : ''} ${isStamped ? 'is-stamped' : ''}`}
              />
              {isHighlighted && (
                <text
                  x={pt.x + (pt.x > WORLD_MAP_WIDTH - 135 ? -10 : 10)}
                  y={pt.y - 9}
                  textAnchor={pt.x > WORLD_MAP_WIDTH - 135 ? 'end' : 'start'}
                  className="atlas-hub-label is-highlighted"
                >
                  {st.name}
                </text>
              )}
            </g>
          )
        })}
      </g>

      {/* 23 Major World Anchor Hubs + 15 Curated Non-Overlapping Hub Labels */}
      <g className="atlas-stations-layer">
        {GLOBAL_ANCHOR_HUBS.map((st) => {
          const pt = WORLD_STATION_POINTS[st.index]
          const isHighlighted = st.index === highlightedIndex
          const isStamped = visitedSet.has(st.id)
          const baseR = 4.6
          const r = isHighlighted ? baseR + 1.5 : baseR
          const hubLabel = MAJOR_HUB_LABEL_BY_ID.get(st.id)
          const fallbackLabel =
            !hubLabel && isHighlighted
              ? {
                  label: SHORT_STATION_LABELS[st.id] ?? st.name,
                  dx: pt.x > WORLD_MAP_WIDTH - 120 ? -10 : 10,
                  dy: -9,
                  anchor: (pt.x > WORLD_MAP_WIDTH - 120 ? 'end' : 'start') as
                    | 'start'
                    | 'middle'
                    | 'end'
                }
              : null
          const labelSpec = hubLabel ?? fallbackLabel

          return (
            <g
              key={st.id}
              className="atlas-node"
              data-station-id={st.id}
              data-station-index={st.index}
              data-anchor-hub="true"
              role="button"
              tabIndex={0}
              aria-label={`Board at ${st.name}`}
            >
              {isHighlighted && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={r + 5.2}
                  fill="rgba(240, 194, 122, 0.22)"
                  stroke="rgba(240, 194, 122, 0.75)"
                  strokeWidth="1.2"
                />
              )}
              {isStamped && !isHighlighted && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={r + 2.6}
                  fill="none"
                  stroke="rgba(217, 165, 92, 0.62)"
                  strokeWidth="1.1"
                />
              )}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={r}
                className={`atlas-station-dot is-anchor tier-hub ${isHighlighted ? 'is-highlighted' : ''} ${isStamped ? 'is-stamped' : ''}`}
              />
              {labelSpec && (
                <text
                  x={pt.x + labelSpec.dx}
                  y={pt.y + labelSpec.dy}
                  textAnchor={labelSpec.anchor}
                  className={`atlas-hub-label ${isHighlighted ? 'is-highlighted' : ''}`}
                >
                  {labelSpec.label}
                </text>
              )}
            </g>
          )
        })}
      </g>
    </g>
  )
})

/** Scrollable Planetary Timetable; isolated from per-frame distanceM updates via React.memo. */
const AtlasTimetable = memo(function AtlasTimetable({
  highlightedIndex,
  stationPhase,
  visitedSet,
  startFromStation
}: {
  highlightedIndex: number
  stationPhase: string
  visitedSet: ReadonlySet<string>
  startFromStation?: (stationIndex: number) => void
}) {
  const activeRowRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const el = activeRowRef.current
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior })
      }
    })
    return () => window.cancelAnimationFrame(rafId)
  }, [highlightedIndex])

  const onListKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      const idx = readStationIndexFromTarget(e.target)
      if (idx !== null) {
        e.preventDefault()
        startFromStation?.(idx)
      }
    },
    [startFromStation]
  )

  return (
    <div className="atlas-timetable-col">
      <div className="atlas-timetable-head">
        <span className="nordic-eyebrow">
          {GLOBAL_STATION_COUNT}-Station Planetary Timetable
        </span>
        <span className="atlas-readonly-tag">Click to Board</span>
      </div>
      <div
        className="atlas-list atlas-station-list atlas-station-scroll"
        onKeyDown={onListKeyDown}
      >
        {TIMETABLE_ROWS.map((row) => {
          const { st } = row
          const isHighlighted = st.index === highlightedIndex
          const isStamped = visitedSet.has(st.id)
          return (
            <div
              key={st.id}
              ref={isHighlighted ? activeRowRef : undefined}
              className={`atlas-row ${row.rowKindClass} ${isHighlighted ? 'active' : ''}`}
              data-station-row={st.id}
              data-station-index={st.index}
              data-anchor-hub={st.isAnchorHub ? 'true' : undefined}
              role="button"
              tabIndex={0}
              aria-label={`Board at ${st.name}`}
              onClick={() => startFromStation?.(st.index)}
            >
              <div className="atlas-row-info">
                <div className="atlas-row-top">
                  <span className="atlas-row-name">
                    <span className="atlas-row-num">{row.numStr}</span>
                    <span className="atlas-row-title">{st.name}</span>
                    {row.localSuffix && (
                      <span className="atlas-row-local"> · {row.localSuffix}</span>
                    )}
                  </span>
                  <span className="atlas-leg-meta">{row.legMeta}</span>
                </div>
                <span className="atlas-row-sub">{row.subLine}</span>
                <div className="atlas-row-tags">
                  <span className={`atlas-tier-badge ${row.tierClass}`}>
                    {row.tierLabel}
                  </span>
                  <span className={`atlas-kind-badge ${row.legKindClass}`}>
                    {row.legKindLabel}
                  </span>
                  {isStamped && <span className="atlas-stamp-badge">Stamped</span>}
                  {isHighlighted && (
                    <span className="atlas-live-tag">
                      {stationPhase === 'dwelling' ? 'Dwelling' : 'En Route'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
})

/**
 * Global Rail Atlas:
 * Renders a live Natural Earth 110m equirectangular vector world map with the dense 1:1
 * ~190-station OSM global rail network, 23 bright anchor hubs, 15 curated non-overlapping labels,
 * antimeridian-safe polylines, pressurized subsea tunnels, uninhabited wilderness corridors,
 * a live pulsing express beacon, and a scrollable Planetary Timetable.
 * Clicking a station (map dot or timetable row) boards the express at that platform.
 * Zero biome, time, or weather override controls.
 */
export const RouteAtlasModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const distanceM = useTrainStore((s) => s.distanceM)
  const totalJourneyKm = useTrainStore((s) => s.totalJourneyKm)
  const currentLegIndex = useTrainStore((s) => s.currentLegIndex)
  const latitudeDeg = useTrainStore((s) => s.latitudeDeg)
  const longitudeDeg = useTrainStore((s) => s.longitudeDeg)
  const timeOfDay = useTrainStore((s) => s.timeOfDay)
  const localTimeLabel = useTrainStore((s) => s.localTimeLabel)
  const localZoneLabel = useTrainStore((s) => s.localZoneLabel)
  const timezoneOffsetHours = useTrainStore((s) => s.timezoneOffsetHours)
  const weather = useTrainStore((s) => s.weather)
  const temperatureC = useTrainStore((s) => s.temperatureC)
  const activeLandformLabel = useTrainStore((s) => s.activeLandformLabel)
  const nextStationName = useTrainStore((s) => s.nextStationName)
  const nextStationDistanceM = useTrainStore((s) => s.nextStationDistanceM)
  const nextStationEtaSec = useTrainStore((s) => s.nextStationEtaSec)
  const stationPhase = useTrainStore((s) => s.stationPhase)
  const currentStationName = useTrainStore((s) => s.currentStationName)
  const visitedStationIds = useTrainStore((s) => s.visitedStationIds)
  const startFromStation = useTrainStore((s) => s.actions.startFromStation)

  const highlighted = resolveAtlasHighlightedStation({
    stationPhase,
    currentStationName,
    nextStationName,
    currentLegIndex
  })
  const highlightedStationName = highlighted.name
  const highlightedIndex = highlighted.index
  const visitedSet = useMemo(() => new Set(visitedStationIds), [visitedStationIds])

  const boardAtMapPoint = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const ctm = e.currentTarget.getScreenCTM()
      if (!ctm) return
      const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
      const picked = pickAtlasStationAt(pt.x, pt.y)
      if (picked !== null) startFromStation?.(picked)
    },
    [startFromStation]
  )

  const loc = sampleGlobalLocation(distanceM)
  const activeLegIndex = loc.currentLeg
  const trainGeo = interpolateLegGeoPosition(loc.currentLeg, loc.legProgress)

  const distText =
    nextStationDistanceM >= 1000
      ? `${(nextStationDistanceM / 1000).toFixed(1)} km`
      : `${nextStationDistanceM} m`

  const displayTime = localTimeLabel || formatClock12(timeOfDay)
  const displayZone = localZoneLabel || formatUtcOffset(timezoneOffsetHours)

  return (
    <div
      className="atlas-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Global Trans-Continental Rail Atlas"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="nordic-sheet atlas-modal atlas-modal-global">
        <div className="drawer-header atlas-header">
          <div className="atlas-header-title">
            <div className="nordic-eyebrow">
              {GLOBAL_STATION_COUNT} Stations · {CIRCUIT_KM_FORMATTED} km Real 1:1 Rail · Real Local Time · {SUBSEA_TUNNEL_COUNT} Subsea Tunnels
            </div>
            <h3 className="drawer-title">Global Rail Atlas</h3>
          </div>
          <div className="atlas-header-right">
            <div className="atlas-live-pill">
              <span className="atlas-live-pill-dot" aria-hidden="true" />
              <span className="atlas-live-pill-phase">
                {stationPhase === 'dwelling' ? 'Dwelling' : 'En Route'}
              </span>
              <span className="atlas-live-pill-sep">·</span>
              <span className="atlas-live-pill-station">{highlightedStationName}</span>
              <span className="atlas-live-pill-sep atlas-live-pill-eta-sep">·</span>
              <span className="atlas-live-pill-eta">
                {stationPhase === 'dwelling'
                  ? 'Platform Docked'
                  : `${distText} · ETA ${formatEtaShort(nextStationEtaSec)}`}
              </span>
            </div>
            <button
              className="nordic-close-btn"
              onClick={onClose}
              aria-label="Close Global Rail Atlas"
            >
              ×
            </button>
          </div>
        </div>

        {/* Live Planetary Telemetry Strip (100% Read-Only) */}
        <div className="atlas-telemetry-grid">
          <div className="atlas-stat">
            <span className="nordic-eyebrow">Coordinates</span>
            <span className="atlas-stat-val">{formatLatLon(latitudeDeg, longitudeDeg)}</span>
          </div>
          <div className="atlas-stat">
            <span className="nordic-eyebrow">Local Time</span>
            <span className="atlas-stat-val">
              {displayTime} · {displayZone}
            </span>
          </div>
          <div className="atlas-stat">
            <span className="nordic-eyebrow">Regional Climate</span>
            <span className="atlas-stat-val">
              {formatWeatherLabel(weather)} · {formatTemperatureC(temperatureC)}
            </span>
          </div>
          <div className="atlas-stat">
            <span className="nordic-eyebrow">Active Landform</span>
            <span className="atlas-stat-val">{activeLandformLabel}</span>
          </div>
          <div className="atlas-stat">
            <span className="nordic-eyebrow">Journey Logged</span>
            <span className="atlas-stat-val">
              {totalJourneyKm.toFixed(1)} km · {visitedStationIds.length}/{GLOBAL_STATION_COUNT} Stamps
            </span>
          </div>
        </div>

        <div className="atlas-body atlas-body-world">
          {/* Natural Earth 110m Equirectangular Global Rail Vector Map */}
          <div className="atlas-world-col">
            <div className="atlas-world-frame">
              <svg
                viewBox={`0 0 ${WORLD_MAP_WIDTH} ${WORLD_MAP_HEIGHT}`}
                className="atlas-svg atlas-world-svg"
                onClick={boardAtMapPoint}
                role="img"
                aria-label={`Natural Earth 110m ${GLOBAL_STATION_COUNT}-Station 1:1 Global Railway Circuit Map`}
              >
                <AtlasStaticMapBackdrop />
                <AtlasActiveLegOverlay activeLegIndex={activeLegIndex} />
                <AtlasStationsLayer
                  highlightedIndex={highlightedIndex}
                  visitedSet={visitedSet}
                  onBoard={startFromStation}
                />

                {/* Live Pulsing Express Beacon interpolated along active 1:1 leg */}
                <g
                  className="atlas-train-beacon"
                  transform={`translate(${trainGeo.x.toFixed(1)}, ${trainGeo.y.toFixed(1)})`}
                  aria-label="Live Express Position"
                >
                  <circle cx="0" cy="0" r="18" fill="url(#atlas-beacon-glow)" />
                  <circle cx="0" cy="0" r="9.5" className="atlas-beacon-pulse" />
                  <circle cx="0" cy="0" r="4.6" className="atlas-beacon-core" />
                </g>
              </svg>
            </div>

            {/* Compact Cartographic Legend */}
            <div className="atlas-legend-bar">
              <div className="atlas-legend-group">
                <span className="atlas-legend-item">
                  <span className="atlas-swatch swatch-osm" />
                  Real OSM Trunk
                </span>
                <span className="atlas-legend-item">
                  <span className="atlas-swatch swatch-subsea" />
                  Subsea Tunnel ({SUBSEA_TUNNEL_COUNT})
                </span>
                <span className="atlas-legend-item">
                  <span className="atlas-swatch swatch-wilderness" />
                  Wilderness
                </span>
              </div>
              <div className="atlas-legend-group">
                <span className="atlas-legend-item">
                  <span className="atlas-dot-swatch dot-hub" />
                  23 Anchor Hubs
                </span>
                <span className="atlas-legend-item">
                  <span className="atlas-dot-swatch dot-regional" />
                  Intermediate Stop
                </span>
                <span className="atlas-legend-item">
                  <span className="atlas-dot-swatch dot-train" />
                  Express
                </span>
              </div>
            </div>
          </div>

          {/* Scrollable 1:1 Planetary Timetable Directory */}
          <AtlasTimetable
            highlightedIndex={highlightedIndex}
            stationPhase={stationPhase}
            visitedSet={visitedSet}
            startFromStation={startFromStation}
          />
        </div>
      </div>
    </div>
  )
}
