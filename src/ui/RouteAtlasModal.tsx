import React from 'react'
import { useTrainStore } from '../store/trainStore'
import {
  GLOBAL_LOOP_LENGTH_M,
  GLOBAL_STATION_COUNT,
  GLOBAL_STATION_SPACING_M,
  GLOBAL_STATIONS,
  formatLatLon,
  formatUtcOffset,
  type SettlementScale
} from '../world/GlobalRailNetwork'
import {
  formatClock12,
  formatEtaShort,
  formatTemperatureC,
  formatWeatherLabel
} from './nordicFormat'

/**
 * Pure geometry helper computing normalized loop angle & 2D SVG coordinates
 * for the 12-station, 864.0 km continuous global railway loop schematic (~25 min/leg).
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

const SCALE_LABELS: Record<SettlementScale, string> = {
  village: 'Village',
  town: 'Town',
  city: 'City',
  'arctic-hub': 'Arctic Hub'
}

/**
 * Pure consistency helper ensuring SVG schematic and 12-station timetable highlight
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

/**
 * Strictly Read-Only Global Trans-Continental Rail Atlas:
 * Displays live 12-station planetary circuit, intercontinental civil-engineering links,
 * live LAT/LON, Local Solar Time + UTC, Regional Weather & Temp, Active Landform Mix,
 * Next Station ETA, Visited Station Stamps, Completed Focus Sessions, and Total Journey Distance —
 * zero manual teleport/jump controls!
 */
export const RouteAtlasModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const distanceM = useTrainStore((s) => s.distanceM)
  const totalJourneyKm = useTrainStore((s) => s.totalJourneyKm)
  const currentLegIndex = useTrainStore((s) => s.currentLegIndex)
  const latitudeDeg = useTrainStore((s) => s.latitudeDeg)
  const longitudeDeg = useTrainStore((s) => s.longitudeDeg)
  const timeOfDay = useTrainStore((s) => s.timeOfDay)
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
  const focusCompletedCount = useTrainStore((s) => s.focusJourney.completedCount)

  const highlighted = resolveAtlasHighlightedStation({
    stationPhase,
    currentStationName,
    nextStationName,
    currentLegIndex
  })
  const highlightedStationName = highlighted.name
  const highlightedIndex = highlighted.index
  const visitedSet = new Set(visitedStationIds)

  const trainPt = computeAtlasPoint(distanceM)
  const distText =
    nextStationDistanceM >= 1000
      ? `${(nextStationDistanceM / 1000).toFixed(1)} km`
      : `${nextStationDistanceM} m`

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
        <div className="drawer-header">
          <div>
            <div className="nordic-eyebrow">
              Global Circumnavigation Circuit · {GLOBAL_STATION_COUNT} Stations · {(GLOBAL_LOOP_LENGTH_M / 1000).toFixed(1)} km · ~25 min/leg
            </div>
            <h3 className="drawer-title">Global Rail Atlas</h3>
          </div>
          <button className="nordic-close-btn" onClick={onClose} aria-label="Close Global Rail Atlas">
            ×
          </button>
        </div>

        {/* Live Planetary Telemetry Strip (100% Read-Only) */}
        <div className="atlas-telemetry-grid">
          <div className="atlas-stat">
            <span className="nordic-eyebrow">Coordinates</span>
            <span className="atlas-stat-val">{formatLatLon(latitudeDeg, longitudeDeg)}</span>
          </div>
          <div className="atlas-stat">
            <span className="nordic-eyebrow">Local Solar</span>
            <span className="atlas-stat-val">
              {formatClock12(timeOfDay)} · {formatUtcOffset(timezoneOffsetHours)}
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
              {focusCompletedCount > 0 ? ` · ${focusCompletedCount} Focus` : ''}
            </span>
          </div>
        </div>

        <div className="atlas-body">
          {/* Minimalist Read-Only 12-Station SVG Schematic */}
          <div className="atlas-map-wrap">
            <svg
              viewBox="0 0 440 316"
              className="atlas-svg"
              aria-label="23-Station Global Railway Loop Schematic"
            >
              {/* Subtle planetary graticule rings */}
              <circle
                cx="215"
                cy="158"
                r="86"
                fill="none"
                stroke="rgba(246,243,236,0.24)"
                strokeWidth="1.5"
                strokeDasharray="3 5"
              />
              <circle
                cx="215"
                cy="158"
                r="62"
                fill="none"
                stroke="rgba(246,243,236,0.08)"
                strokeWidth="1"
              />

              {/* Highlight intercontinental engineering link arcs (generously padded inside 440x316 viewBox!) */}
              {GLOBAL_STATIONS.map((st) => {
                if (!st.specialLinkLabel) return null
                const midLegS = st.index * GLOBAL_STATION_SPACING_M + GLOBAL_STATION_SPACING_M * 0.5
                const dotPt = computeAtlasPoint(midLegS, 86, 215, 158)
                const labelPt = computeAtlasPoint(midLegS, 102, 215, 158)
                const dx = labelPt.x - 215
                const anchor = Math.abs(dx) < 28 ? 'middle' : dx > 0 ? 'start' : 'end'
                const padX = anchor === 'start' ? 4 : anchor === 'end' ? -4 : 0
                return (
                  <g key={`link-${st.id}`}>
                    <circle cx={dotPt.x} cy={dotPt.y} r="2.2" fill="rgba(240,194,122,0.78)" />
                    <text
                      x={labelPt.x + padX}
                      y={labelPt.y + (labelPt.y > 240 ? 10 : 0)}
                      textAnchor={anchor}
                      fill="rgba(240,194,122,0.78)"
                      fontSize="6.6"
                      letterSpacing="0.6"
                    >
                      {st.specialLinkLabel.toUpperCase()}
                    </text>
                  </g>
                )
              })}

              {/* 12 Read-Only Station Nodes (zero click/teleport handlers) */}
              {GLOBAL_STATIONS.map((st) => {
                const stopS = st.stationNumber * GLOBAL_STATION_SPACING_M
                const pt = computeAtlasPoint(stopS)
                const isNext = st.index === highlightedIndex
                const isStamped = visitedSet.has(st.id)
                return (
                  <g key={st.id} className="atlas-node-readonly">
                    {isStamped && !isNext && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={5.8}
                        fill="none"
                        stroke="rgba(217,165,92,0.52)"
                        strokeWidth="1"
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isNext ? 5.6 : 3.6}
                      fill={isNext ? '#d9a55c' : isStamped ? '#8e6b3a' : '#161b20'}
                      stroke={isNext || isStamped ? '#f0c27a' : 'rgba(246,243,236,0.74)'}
                      strokeWidth="1.4"
                    />
                  </g>
                )
              })}

              {/* Live Glowing Amber Express Marker */}
              <circle cx={trainPt.x} cy={trainPt.y} r="9.5" fill="rgba(217,165,92,0.24)" />
              <circle
                cx={trainPt.x}
                cy={trainPt.y}
                r="4.2"
                fill="#f0c27a"
                stroke="#14191d"
                strokeWidth="1.4"
              />

              {/* Center Live Next-Stop Readout */}
              <text
                x="215"
                y="141"
                textAnchor="middle"
                fill="rgba(246,243,236,0.52)"
                fontSize="8"
                letterSpacing="2.2"
              >
                {stationPhase === 'dwelling' ? 'DWELLING AT' : 'NEXT STATION'}
              </text>
              <text
                x="215"
                y="160"
                textAnchor="middle"
                fill="#f6f3ec"
                fontSize="11.2"
                fontFamily="Iowan Old Style, Georgia, serif"
              >
                {highlightedStationName}
              </text>
              <text
                x="215"
                y="177"
                textAnchor="middle"
                fill="#d9a55c"
                fontSize="8.8"
                letterSpacing="1.2"
              >
                {stationPhase === 'dwelling'
                  ? 'PLATFORM DOCKED'
                  : `${distText.toUpperCase()} · ETA ${formatEtaShort(nextStationEtaSec)}`}
              </text>
            </svg>
          </div>

          {/* 12-Station Read-Only Global Timetable Directory */}
          <div className="atlas-timetable-col">
            <div className="nordic-eyebrow atlas-timetable-head">
              {GLOBAL_STATION_COUNT}-Station Planetary Timetable
            </div>
            <div className="atlas-list atlas-station-list atlas-station-scroll">
              {GLOBAL_STATIONS.map((st) => {
                const isNext = st.index === highlightedIndex
                const isStamped = visitedSet.has(st.id)
                return (
                  <div key={st.id} className={`atlas-row ${isNext ? 'active' : ''}`}>
                    <div className="atlas-row-info">
                      <span className="atlas-row-name">
                        <span className="atlas-row-num">
                          {String(st.stationNumber).padStart(2, '0')}
                        </span>{' '}
                        {st.name}
                      </span>
                      <span className="atlas-row-sub">
                        {formatLatLon(st.latDeg, st.lonDeg)} · {formatUtcOffset(st.timezoneOffsetHours)}
                        {st.specialLinkLabel ? ` · ${st.specialLinkLabel}` : ''}
                      </span>
                    </div>
                    <div className="atlas-row-meta">
                      {isStamped && <span className="atlas-stamp-badge">Stamped</span>}
                      <span className="atlas-scale-badge">{SCALE_LABELS[st.settlementScale]}</span>
                      {isNext && (
                        <span className="atlas-live-tag">
                          {stationPhase === 'dwelling' ? 'Dwelling' : 'En Route'}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
