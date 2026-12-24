import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AtlasTimetable, timetableKeyIndex } from './AtlasTimetable'
import { FlipValue, useReadingChange } from './FlipValue'
import { JourneyValue } from './JourneyValue'
import { useDialogFocus } from './useDialogFocus'
import { useTrainStore } from '../store/trainStore'
import {
  GLOBAL_LEGS,
  GLOBAL_STATION_COUNT,
  GLOBAL_STATIONS,
  formatLatLon,
  formatUtcOffset,
  sampleGlobalLocation
} from '../world/GlobalRailNetwork'
import { isStationOpen } from '../world/openStations'
import {
  formatClock24,
  formatEtaShort,
  formatTemperatureC,
  formatWeatherLabel
} from './nordicFormat'
import {
  MAJOR_HUB_IDS,
  SHORT_STATION_LABELS,
  WORLD_STATION_POINTS,
  interpolateLegGeoPosition,
  legShownFor,
  legView,
  legWays,
  projectLonLat,
  routeView,
  type LegWays
} from './worldMapData'
import { MAP_LAT_MIN, mapRadius, turned } from './worldProjection'
import { LEG_COUNTRIES, LEG_TOWNS, ROUTE_COUNTRIES } from '../generated/mapNames'
import { BORDER_PATH, DISPUTED_BORDER_PATH, LAKE_PATH, LAND_PATH, RIVER_PATH, SHAPE_UNITS } from '../generated/worldShapes'
import { IconNextStop } from './HudIcons'
import { useMapView } from './useMapView'

const BOSTON_INDEX = GLOBAL_STATIONS.findIndex((st) => st.id === 'boston-south')
/** Hubs last, on top of the stops between them. */
const DRAWN_STATIONS = [...GLOBAL_STATIONS].sort((a, b) => Number(a.isAnchorHub) - Number(b.isAnchorHub))
const OPEN_STATIONS = GLOBAL_STATIONS.map((st) => st.index).filter(isStationOpen)
const PARALLELS = [66.5, 60, 30, 0]
const MERIDIANS = [0, 60, 120, 180, 240, 300]
/** The names of the parallels stand over the empty Pacific. */
const PARALLEL_LABEL_LON = -160
const PICK_PX = 14
const ATLAS_PICK_RADIUS = 14

/**
 * Nearest station to a point in world-map SVG units, or null when none lies within `maxDist`.
 */
export function pickAtlasStationAt(x: number, y: number, maxDist = ATLAS_PICK_RADIUS): number | null {
  let best: number | null = null
  let bestD2 = maxDist * maxDist
  for (let i = 0; i < WORLD_STATION_POINTS.length; i++) {
    if (!isStationOpen(i)) continue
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

/** Static SVG map backdrop (graticules, Natural Earth land and water, country borders and the whole route). */
const AtlasStaticMapBackdrop = memo(function AtlasStaticMapBackdrop() {
  // One path for each leg: a browser skips a path out of view, but dashes a path round the world whole.
  const ways = useMemo(() => GLOBAL_LEGS.map((_, i) => legWays(i)), [])
  return (
    <>
      <g className="atlas-graticule-layer" aria-hidden="true">
        {MERIDIANS.map((lon) => {
          const from = projectLonLat(lon, 80), to = projectLonLat(lon, MAP_LAT_MIN)
          return <line key={lon} x1={from.x} y1={from.y} x2={to.x} y2={to.y} className="atlas-graticule" strokeWidth="0.7" strokeDasharray="2 6" />
        })}
        {PARALLELS.map((lat) => {
          const { x, y } = projectLonLat(PARALLEL_LABEL_LON, lat), isArctic = lat === 66.5
          return (
            <g key={lat}>
              <path data-parallel={mapRadius(lat)} className={`atlas-graticule ${isArctic ? 'is-arctic' : ''}`} strokeWidth="0.75" strokeDasharray={isArctic ? '6 5' : '2 6'} />
              <g transform={`translate(${x}, ${y})`}>
                <text y="-4" className="atlas-grat-label atlas-steady">{lat ? `${lat}°N` : '0°'}</text>
              </g>
            </g>
          )
        })}
      </g>

      <g transform={`scale(${1 / SHAPE_UNITS})`}>
        <path d={LAND_PATH} className="atlas-land-poly" />
        <path d={RIVER_PATH} className="atlas-river" />
        <path d={LAKE_PATH} className="atlas-lake" />
        <path d={BORDER_PATH} className="atlas-border" />
        <path d={DISPUTED_BORDER_PATH} className="atlas-border is-disputed" />
      </g>

      {ways.map(({ real }, i) => real && <path key={i} d={real} className="atlas-leg-path is-real" />)}
      {ways.map(({ generated }, i) => generated && <path key={i} d={generated} className="atlas-leg-path" />)}
    </>
  )
})

/** The leg in view, over the rest of the route. */
const AtlasShownLeg = memo(function AtlasShownLeg({ ways: { real, generated } }: { ways: LegWays }) {
  return (
    <g>
      <path d={real + generated} className="atlas-leg-glow" />
      <path d={real} className="atlas-leg-path is-real is-active" />
      <path d={generated} className="atlas-leg-path is-active" />
    </g>
  )
})

const AtlasCountries = memo(function AtlasCountries({ names }: { names: readonly (readonly [name: string, lon: number, lat: number])[] }) {
  return (
    <g aria-hidden="true">
      {names.map(([name, lon, lat]) => {
        const { x, y } = projectLonLat(lon, lat)
        return (
          <g key={`${name}${lon}`} transform={`translate(${x}, ${y})`}>
            <text y="4" textAnchor="middle" className="atlas-country atlas-steady">{name}</text>
          </g>
        )
      })}
    </g>
  )
})

const AtlasTowns = memo(function AtlasTowns({ legIndex }: { legIndex: number }) {
  return (
    <g className="atlas-towns" aria-hidden="true">
      {LEG_TOWNS[legIndex].map(([name, lon, lat, side]) => {
        const { x, y } = projectLonLat(lon, lat)
        return (
          <g key={name} transform={`translate(${x}, ${y})`}>
            <g className="atlas-steady">
              <circle r="2" className="atlas-town-dot" />
              <text x={7 * side} y="3.5" textAnchor={side > 0 ? 'start' : 'end'} className="atlas-country is-town">{name}</text>
            </g>
          </g>
        )
      })}
    </g>
  )
})

interface NamePlace {
  dx: number
  dy: number
  anchor: 'start' | 'middle' | 'end'
}

/** Beside the dot in a direction: 0° is down, 90° is right. */
function namePlace(deg: number): NamePlace {
  const side = Math.sin((deg * Math.PI) / 180), down = Math.cos((deg * Math.PI) / 180)
  return { dx: 11 * side, dy: 4 + 13 * down, anchor: side > 0.4 ? 'start' : side < -0.4 ? 'end' : 'middle' }
}

const PANEL_PX = 530
const NAME_H = 13
const LETTER_W = 6
const stationName = (index: number) => SHORT_STATION_LABELS[GLOBAL_STATIONS[index].id] ?? GLOBAL_STATIONS[index].name

/** The names on the map of the whole route. Each stands away from the pole if it can, else on another side of its dot; one without a free side is left out. */
function routeNames(turn: number, highlightedIndex: number): Map<number, NamePlace> {
  const px = PANEL_PX / routeView(turn).w, taken: [x: number, y: number, w: number][] = []
  const free = (x: number, y: number, w: number) => taken.every(([tx, ty, tw]) => Math.abs(x - tx) > (w + tw) / 2 || Math.abs(y - ty) > NAME_H)
  for (const [name, lon, lat] of ROUTE_COUNTRIES) {
    const { x, y } = turned(projectLonLat(lon, lat), turn)
    taken.push([x * px, y * px + 4, name.length * LETTER_W])
  }
  const names = new Map<number, NamePlace>()
  const hubs = GLOBAL_STATIONS.filter((st) => MAJOR_HUB_IDS.has(st.id)).map((st) => st.index)
  for (const index of new Set([highlightedIndex, ...hubs])) {
    const at = turned(WORLD_STATION_POINTS[index], turn), w = stationName(index).length * LETTER_W
    for (const side of [0, 180, 90, -90]) {
      const place = namePlace(GLOBAL_STATIONS[index].lonDeg - turn + side)
      const x = at.x * px + place.dx + (place.anchor === 'start' ? w / 2 : place.anchor === 'end' ? -w / 2 : 0), y = at.y * px + place.dy
      if (!free(x, y, w)) continue
      taken.push([x, y, w])
      names.set(index, place)
      break
    }
  }
  return names
}

/** Station dots and curated hub labels; re-renders only when the marked stations change. */
const AtlasStationsLayer = memo(function AtlasStationsLayer({
  highlightedIndex,
  turn,
  ends,
  visitedSet,
  onSelect
}: {
  highlightedIndex: number
  /** How far the map is turned. */
  turn: number
  /** The two stations of the leg in view. Null where the whole route is in view. */
  ends: readonly number[] | null
  visitedSet: ReadonlySet<string>
  onSelect: (stationIndex: number) => void
}) {
  const [focusedIndex, setFocusedIndex] = useState(highlightedIndex)
  const names = useMemo(() => (ends ? null : routeNames(turn, highlightedIndex)), [ends, turn, highlightedIndex])
  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<SVGGElement>) => {
      const idx = readStationIndexFromTarget(e.target)
      if (idx === null) return
      const at = timetableKeyIndex(e.key, OPEN_STATIONS.indexOf(idx), OPEN_STATIONS.length)
      if (at !== null) {
        const next = OPEN_STATIONS[at]
        e.preventDefault()
        setFocusedIndex(next)
        e.currentTarget.querySelector<SVGGElement>(`[data-station-index="${next}"]`)?.focus()
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        onSelect(idx)
      }
    },
    [onSelect]
  )

  return (
    <g onKeyDown={onKeyDown}>
      {DRAWN_STATIONS.map((st) => {
        const pt = WORLD_STATION_POINTS[st.index]
        const isHighlighted = st.index === highlightedIndex
        const isEnd = ends?.includes(st.index) ?? false
        const r = (st.isAnchorHub ? 4.6 : st.stationTier === 'hub' ? 2.6 : 2) + (isHighlighted ? 1.6 : isEnd ? 1 : 0)
        const place = isEnd ? { dx: 0, dy: -13, anchor: 'middle' as const } : names?.get(st.index)
        return (
          <g
            key={st.id}
            className="atlas-node"
            transform={`translate(${pt.x}, ${pt.y})`}
            data-station-id={st.id}
            data-station-index={st.index}
            data-anchor-hub={st.isAnchorHub ? 'true' : undefined}
            role="button"
            aria-disabled={!isStationOpen(st.index)}
            tabIndex={st.index === focusedIndex ? 0 : -1}
            aria-label={isStationOpen(st.index) ? `Select ${st.name}` : `${st.name}, not open yet`}
          >
            <g className="atlas-steady">
              {isHighlighted && <circle r={r + 5} className="atlas-station-halo" />}
              <circle
                r={r}
                className={`atlas-station-dot ${st.isAnchorHub ? 'is-anchor' : 'is-intermediate'} tier-${st.stationTier} ${isHighlighted ? 'is-highlighted' : ''} ${visitedSet.has(st.id) ? 'is-stamped' : ''}`}
              />
              {place && (
                <text x={place.dx} y={place.dy} textAnchor={place.anchor}
                  className={`atlas-hub-label ${isHighlighted || isEnd ? 'is-highlighted' : ''}`}>
                  {stationName(st.index)}
                </text>
              )}
            </g>
          </g>
        )
      })}
    </g>
  )
})

/**
 * Itinerary: the route on a Natural Earth map, seen from above the North Pole, beside a scrollable timetable.
 * A dot or timetable row of an open station selects a station, and the map shows its leg; nothing loads until the start button.
 * A click on open map shows the whole route.
 * Zero biome, time, or weather override controls.
 */
export const RouteAtlasModal: React.FC<{
  onClose: () => void
  onSelect?: (stationIndex: number) => void
}> = ({ onClose, onSelect }) => {
  const dialogRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<SVGSVGElement>(null)
  const worldRef = useRef<SVGGElement>(null)
  const [mapExpanded, setMapExpanded] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [wholeRoute, setWholeRoute] = useState(false)
  const select = useCallback((stationIndex: number) => {
    setSelectedIndex(stationIndex)
    setWholeRoute(false)
  }, [])
  useDialogFocus(dialogRef, true, onClose)
  const distanceM = useTrainStore((s) => s.distanceM)
  const totalJourneyKm = useTrainStore((s) => s.totalJourneyKm)
  const serviceEnded = useTrainStore(s => s.serviceEnded)
  const bostonDeparture = useTrainStore((s) => s.bostonDeparture)
  const showsPortland = bostonDeparture || selectedIndex === BOSTON_INDEX
  const [portlandWays, setPortlandWays] = useState<LegWays | null>(null)
  useEffect(() => {
    if (!showsPortland) return
    let active = true
    void import('../world/boston/portland/route').then(({ portlandMapLines }) => {
      if (!active) return
      const generated = portlandMapLines().map(line => line.map(({ lat, lon }, i) => {
        const point = projectLonLat(lon, lat)
        return `${i ? 'L' : 'M'}${point.x.toFixed(3)},${point.y.toFixed(3)}`
      }).join('')).join('')
      setPortlandWays({ real: '', generated })
    })
    return () => { active = false }
  }, [showsPortland])
  const currentLegIndex = useTrainStore((s) => s.currentLegIndex)
  const latitudeDeg = useTrainStore((s) => s.latitudeDeg)
  const longitudeDeg = useTrainStore((s) => s.longitudeDeg)
  const timeOfDay = useTrainStore((s) => s.timeOfDay)
  const night = useTrainStore((s) => s.daylightFactor < 0.25)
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
  const prepareStation = useTrainStore((s) => s.actions.prepareStation)
  const start = onSelect ?? prepareStation

  const highlighted = resolveAtlasHighlightedStation({
    stationPhase,
    currentStationName,
    nextStationName,
    currentLegIndex
  })
  const highlightedStationName = highlighted.name
  const highlightedIndex = highlighted.index
  const visitedSet = useMemo(() => new Set(visitedStationIds), [visitedStationIds])

  const loc = sampleGlobalLocation(distanceM)
  const activeLegIndex = loc.currentLeg
  const trainGeo = bostonDeparture ? projectLonLat(longitudeDeg, latitudeDeg) : interpolateLegGeoPosition(loc.currentLeg, loc.legProgress)

  const shownLeg = legShownFor(selectedIndex ?? (bostonDeparture ? currentLegIndex : stationPhase === 'dwelling' ? highlightedIndex : activeLegIndex))
  const shownWays = useMemo(() => legWays(shownLeg), [shownLeg])
  const view = useMemo(() => {
    const near = legView(shownLeg)
    return wholeRoute ? routeView(near.turn) : near
  }, [wholeRoute, shownLeg])
  const ends = useMemo(() => (wholeRoute ? null : [GLOBAL_LEGS[shownLeg].fromStationIndex, GLOBAL_LEGS[shownLeg].toStationIndex]), [wholeRoute, shownLeg])
  useMapView(mapRef, worldRef, view)

  const onMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const ctm = worldRef.current?.getScreenCTM()
    if (!ctm) return
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    const picked = pickAtlasStationAt(pt.x, pt.y, PICK_PX / Math.hypot(ctm.a, ctm.b))
    if (picked !== null) select(picked)
    else setWholeRoute((whole) => !whole)
  }

  const distText =
    nextStationDistanceM >= 1000
      ? `${(nextStationDistanceM / 1000).toFixed(1)} km`
      : `${nextStationDistanceM} m`

  const displayTime = formatClock24(timeOfDay)
  const displayZone = localZoneLabel || formatUtcOffset(timezoneOffsetHours)
  const localTime = useReadingChange<HTMLSpanElement>(displayZone)
  const climate = useReadingChange<HTMLSpanElement>(weather)

  return (
    <div
      className="atlas-backdrop"
      data-entry={onSelect ? true : undefined}
      data-light={night && !onSelect ? 'night' : 'day'}
      ref={dialogRef}
      onKeyDown={(event) => event.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-label="Itinerary"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="nordic-sheet atlas-modal atlas-modal-global">
        <div className="drawer-header atlas-header">
          <div className="atlas-header-title">
            <h3 className="drawer-title">Itinerary</h3>
            <div className="nordic-eyebrow">{OPEN_STATIONS.length} of {GLOBAL_STATION_COUNT} stations open</div>
          </div>
          <div className="atlas-live">
            <FlipValue className="atlas-live-station" flipKey={highlightedStationName}>{highlightedStationName}</FlipValue>
            <span className="atlas-live-phase">{serviceEnded ? 'End of route · Choose a station' : stationPhase === 'dwelling' ? 'At platform' : 'Next station'}</span>
            {stationPhase !== 'dwelling' && (
              <span className="atlas-live-eta">
                <JourneyValue value={`${distText} · ETA ${formatEtaShort(nextStationEtaSec)}`} />
              </span>
            )}
          </div>
          <button
            className="nordic-close-btn"
            data-dialog-initial-focus
            onClick={onClose}
            aria-label="Close Itinerary"
          >
            ×
          </button>
        </div>

        {/* Live Planetary Telemetry Strip (100% Read-Only) */}
        <div className="atlas-telemetry-grid">
          <div className="atlas-stat">
            <span className="nordic-eyebrow">Coordinates</span>
            <span className="atlas-stat-val"><JourneyValue value={formatLatLon(latitudeDeg, longitudeDeg)} /></span>
          </div>
          <div className="atlas-stat">
            <span className="nordic-eyebrow">Local Time</span>
            <span ref={localTime} className="atlas-stat-val">
              <JourneyValue value={`${displayTime} · ${displayZone}`} />
            </span>
          </div>
          <div className="atlas-stat">
            <span className="nordic-eyebrow">Regional Climate</span>
            <span ref={climate} className="atlas-stat-val">
              <JourneyValue value={`${formatWeatherLabel(weather)} · ${formatTemperatureC(temperatureC)}`} />
            </span>
          </div>
          <div className="atlas-stat">
            <span className="nordic-eyebrow">Active Landform</span>
            <span className="atlas-stat-val">{activeLandformLabel}</span>
          </div>
          <div className="atlas-stat">
            <span className="nordic-eyebrow">Journey Logged</span>
            <span className="atlas-stat-val">
              <JourneyValue value={`${totalJourneyKm.toFixed(1)} km · ${visitedStationIds.length}/${GLOBAL_STATION_COUNT} Stamps`} />
            </span>
          </div>
        </div>

        <div className="atlas-body atlas-body-world">
          <div className="atlas-world-col" data-expanded={mapExpanded}>
            <button type="button" className="atlas-map-toggle" aria-expanded={mapExpanded} aria-controls="atlas-map-panel" onClick={() => setMapExpanded((open) => !open)}>
              {mapExpanded ? "Hide map" : "Show map"}
            </button>
            <div id="atlas-map-panel" className="atlas-map-panel">
              <div className="atlas-world-frame">
                <svg
                  ref={mapRef}
                  className="atlas-world-svg"
                  data-whole={wholeRoute}
                  onClick={onMapClick}
                  role="group"
                  aria-label={`Map of the ${GLOBAL_STATION_COUNT} stations`}
                >
                  <g ref={worldRef}>
                    <AtlasStaticMapBackdrop />
                    <AtlasCountries names={wholeRoute ? ROUTE_COUNTRIES : LEG_COUNTRIES[shownLeg]} />
                    {!wholeRoute && <AtlasTowns legIndex={shownLeg} />}
                    <AtlasShownLeg ways={shownLeg === BOSTON_INDEX && portlandWays ? portlandWays : shownWays} />
                    <AtlasStationsLayer
                      highlightedIndex={selectedIndex ?? highlightedIndex}
                      turn={view.turn}
                      ends={ends}
                      visitedSet={visitedSet}
                      onSelect={select}
                    />
                    <g transform={`translate(${trainGeo.x.toFixed(3)}, ${trainGeo.y.toFixed(3)})`} aria-label="Live Express Position">
                      <g className="atlas-steady">
                        <circle r="16" className="atlas-station-halo" />
                        <circle r="9.5" className="atlas-beacon-pulse" />
                        <circle r="4.6" className="atlas-beacon-core" />
                      </g>
                    </g>
                  </g>
                </svg>
                <div className="atlas-legend">
                  <span><i className="atlas-swatch" />Real map data</span>
                  <span><i className="atlas-swatch is-generated" />Generated scenery</span>
                </div>
              </div>
            </div>
          </div>

          {/* Scrollable 1:1 Planetary Timetable Directory */}
          <AtlasTimetable
            highlightedIndex={highlightedIndex}
            selectedIndex={selectedIndex}
            stationPhase={stationPhase}
            visitedSet={visitedSet}
            onSelect={select}
          />
        </div>

        <div className="atlas-start">
          <span className="atlas-start-name" aria-live="polite">
            {selectedIndex === null ? 'Select a station' : GLOBAL_STATIONS[selectedIndex].name}
          </span>
          <button type="button" className="atlas-start-btn" data-atlas-start disabled={selectedIndex === null}
            onClick={() => selectedIndex !== null && start?.(selectedIndex)}>
            Start here<IconNextStop size={17} />
          </button>
        </div>
      </div>
    </div>
  )
}
