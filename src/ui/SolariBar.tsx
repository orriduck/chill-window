import React, { useEffect, useRef, useState } from 'react'
import { useTrainStore } from '../store/trainStore'
import { LEG_WAIT_COUNT_SEC } from '../stations/StationMotion'
import type { ActiveDrawer, CameraMode, CarriageId, StationPhase, WeatherPreset } from '../store/trainStore'
import type { RegionId } from '../world/regions/RegionSpec'
import type { RadioChannelId } from '../audio/radioChannels'
import { GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { getRegionSpec } from '../world/regions/RegionRegistry'
import { countryPlate } from './PlacePanel'
import { FlipValue, useReadingChange } from './FlipValue'
import { JourneyValue } from './JourneyValue'
import { SelectedShape } from './SelectedShape'
import { useSignWidth } from './useSignWidth'
import { formatClock24, formatSolariEta } from './nordicFormat'
import {
  IconAudio,
  IconAudioMuted,
  IconCabinMenu,
  IconClock,
  IconExteriorTrain,
  IconHold,
  IconNextStop,
  IconSpeedGauge,
  IconWeatherClear,
  IconWeatherMist,
  IconWeatherNight,
  IconWeatherRain,
  IconWeatherSnow,
  IconWindowView
} from './HudIcons'

export const SOLARI_BLOCK_ORDER = [
  'next-station',
  'time',
  'weather',
  'speed',
  'view',
  'audio',
  'options'
] as const

export type SolariBlockId = (typeof SOLARI_BLOCK_ORDER)[number]

const WEATHER_LABELS: Record<WeatherPreset, string> = {
  clear: 'Clear',
  snow: 'Snow',
  rain: 'Rain',
  mist: 'Mist'
}

const WEATHER_ICONS = {
  clear: IconWeatherClear, night: IconWeatherNight, rain: IconWeatherRain,
  mist: IconWeatherMist, snow: IconWeatherSnow
}

const TRACK_SHORT_LABELS: Record<RadioChannelId, string> = {
  'felt-piano': 'Piano',
  'alpine-rhodes': 'Rhodes',
  'nocturne-strings': 'Strings',
  'minimalist-pulse': 'Pulse'
}

export function resolveSpeedFlipKey(speedKmh: number): string {
  return String(Math.max(0, Math.round(speedKmh)))
}

export interface SolariBlockProps {
  id: SolariBlockId
  /** Semantic face, independent of numeric ticks. */
  flipKey: string
  icon: React.ReactNode
  /** Changes when the icon shows another state. */
  iconKey?: string
  /** Compact resting value (number or 2-char code), or omitted for pure icon menu slots. */
  compactValue?: React.ReactNode
  /** Optional extra detail shown on disclosure. */
  expandLabel?: string
  unit?: string
  interactive?: boolean
  active?: boolean
  ariaLabel?: string
  ariaExpanded?: boolean
  onClick?: () => void
  className?: string
}

export const SolariBlock: React.FC<SolariBlockProps> = ({
  id,
  flipKey,
  icon,
  iconKey,
  compactValue,
  expandLabel,
  unit,
  interactive = false,
  active = false,
  ariaLabel,
  ariaExpanded,
  onClick,
  className = ''
}) => {
  const context = id === 'time' || id === 'weather' ? flipKey : undefined
  const reading = useReadingChange<HTMLSpanElement>(context)
  const detail = useReadingChange<HTMLSpanElement>(context)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const blockRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!detailsOpen) return
    const dismiss = (event: PointerEvent) => {
      if (!blockRef.current?.contains(event.target as Node)) setDetailsOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDetailsOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', escape)
    }
  }, [detailsOpen])
  const inner = (
    <span ref={reading} className="wayfind-slot-core">
      <span key={iconKey} className="wayfind-icon swap-in" aria-hidden="true">{icon}</span>
      {compactValue !== undefined && (
        typeof compactValue === 'string' || typeof compactValue === 'number' ? (
          <span className="wayfind-value-wrap wayfind-value solari-mono-num">
            <JourneyValue value={compactValue} />
            {unit && <span className="wayfind-unit">{unit}</span>}
          </span>
        ) : (
          <FlipValue flipKey={flipKey} className="wayfind-value-wrap">
            <span className="wayfind-value solari-mono-num">{compactValue}</span>
          </FlipValue>
        )
      )}
      {interactive && expandLabel !== undefined && <span className="wayfind-expand" hidden>{expandLabel}</span>}
    </span>
  )

  const sharedClasses = [
    'solari-block',
    `solari-block-${id}`,
    interactive ? 'is-interactive' : 'is-telemetry',
    compactValue === undefined ? 'is-icon-only' : '',
    active ? 'is-active' : '',
    className
  ]
    .filter(Boolean)
    .join(' ')

  if (interactive) {
    return (
      <button
        type="button"
        className={sharedClasses}
        data-solari-block={id}
        data-pick={id}
        aria-label={ariaLabel}
        aria-expanded={ariaExpanded}
        onClick={onClick}
      >
        {inner}
      </button>
    )
  }

  return (
    <button
      type="button"
      ref={blockRef}
      className={sharedClasses}
      data-solari-block={id}
      data-details-open={detailsOpen}
      data-weather={id === 'weather' ? flipKey : undefined}
      aria-label={detailsOpen && id === 'speed' ? `${ariaLabel}, ${expandLabel}` : ariaLabel}
      aria-expanded={detailsOpen}
      aria-controls={`wayfind-detail-${id}`}
      onBlur={() => setDetailsOpen(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setDetailsOpen(false)
          event.stopPropagation()
        }
      }}
      onClick={() => setDetailsOpen((open) => !open)}
    >
      {inner}
      <span id={`wayfind-detail-${id}`} className="wayfind-detail" aria-hidden="true">
        {detailsOpen && expandLabel && <span ref={detail} className="wayfind-detail-reading"><JourneyValue value={expandLabel} /></span>}
      </span>
    </button>
  )
}

const stationCountries = new Map(GLOBAL_STATIONS.map(({ name, country }) => [name, country]))

/** The place sign turns between station and region every 10 s; a click turns it at once and starts the 10 s again. */
export const JOURNEY_CAROUSEL_MS = 10_000

/** Crossing into another country or region interrupts the sign for 10 s, then the turns resume. */
export const JOURNEY_CROSSING_MS = 10_000

/** How long the clock stays inverted after the train enters another time zone. */
export const ZONE_CHANGE_MS = 4_000

/** True for `ms` after `key` changes; never on the first render. */
function useBriefly(key: string, ms: number) {
  const [on, setOn] = useState(false)
  const last = useRef(key)
  useEffect(() => {
    if (last.current === key) return
    last.current = key
    setOn(true)
    const timer = window.setTimeout(() => setOn(false), ms)
    return () => window.clearTimeout(timer)
  }, [key, ms])
  return on
}

export function JourneyCarousel({ station, atStation, region, country }: {
  station: string
  atStation: boolean
  region: string
  country: string
}) {
  const [showRegion, setShowRegion] = useState(false)
  const [crossing, setCrossing] = useState(false)
  const placeKey = `${region}|${country}`
  const lastPlace = useRef(placeKey)
  useEffect(() => {
    if (lastPlace.current === placeKey) return
    lastPlace.current = placeKey
    setCrossing(true)
  }, [placeKey])
  useEffect(() => {
    const timer = crossing
      ? window.setTimeout(() => setCrossing(false), JOURNEY_CROSSING_MS)
      : window.setTimeout(() => setShowRegion(value => !value), JOURNEY_CAROUSEL_MS)
    return () => window.clearTimeout(timer)
  }, [showRegion, crossing, placeKey])
  const face = crossing ? 'crossing' : showRegion ? 'region' : 'station'
  const place = crossing || showRegion ? region : station
  const nation = countryPlate(crossing || showRegion ? country : stationCountries.get(station) ?? country).name
  const label = nation && nation !== place ? `${place}, ${nation}` : place
  const next = face === 'station' && !atStation
  const reading = crossing ? `Entering ${label}` : next ? `Next station ${label}` : label

  const { sign, sizer } = useSignWidth(reading)
  const text = <>
    {next && <span className="journey-next">Next</span>}
    {crossing && <span className="journey-next">Entering</span>}
    {place}{label !== place && <>, <span className="journey-country">{nation}</span></>}
  </>

  return (
    <button
      type="button"
      ref={sign}
      className="journey-carousel"
      data-face={face}
      aria-label={`${reading}. Show ${showRegion === crossing ? 'region' : 'station'}`}
      onClick={() => crossing ? setCrossing(false) : setShowRegion(value => !value)}
    >
      <FlipValue flipKey={`${face}:${reading}`} className="journey-carousel-name" fade>
        {text}
      </FlipValue>
      <span ref={sizer} className="journey-sizer" aria-hidden="true">{text}</span>
    </button>
  )
}

export interface SolariBarProps {
  timeOfDay: number
  localZoneLabel: string
  daylightFactor: number
  weather: WeatherPreset
  temperatureC: number
  currentCountry: string
  currentRegionId: RegionId
  stationPhase: StationPhase
  serviceEnded?: boolean
  stationHold: boolean
  dwellRemainingSec: number
  nextStationName: string
  nextStationDistanceM: number
  nextStationEtaSec: number
  currentStationName: string | null
  speedKmh: number
  cameraMode: CameraMode
  activeCarriage: CarriageId
  audioMuted: boolean
  radioChannel: RadioChannelId | null
  activeDrawer: ActiveDrawer
  debugMode: boolean
  onToggleDrawer: (drawer: Exclude<ActiveDrawer, 'none'>) => void
  popoverSlot?: React.ReactNode
}

export const SolariBar: React.FC<SolariBarProps> = ({
  timeOfDay,
  localZoneLabel,
  daylightFactor,
  weather,
  temperatureC,
  currentCountry,
  currentRegionId,
  stationPhase,
  serviceEnded,
  stationHold,
  dwellRemainingSec,
  nextStationName,
  nextStationDistanceM,
  nextStationEtaSec,
  currentStationName,
  speedKmh,
  cameraMode,
  activeCarriage,
  audioMuted,
  radioChannel,
  activeDrawer,
  debugMode,
  onToggleDrawer,
  popoverSlot
}) => {
  const clockText = formatClock24(timeOfDay)
  const zoneText = localZoneLabel || 'UTC'
  const zoneChanged = useBriefly(zoneText, ZONE_CHANGE_MS)
  const roundedTemp = Math.round(temperatureC)
  const weatherWord = WEATHER_LABELS[weather] ?? 'Clear'

  const night = daylightFactor < 0.25
  const sky = weather === 'clear' && night ? 'night' : weather
  const WeatherIcon = WEATHER_ICONS[sky]

  const regionName = getRegionSpec(currentRegionId)?.name ?? currentRegionId

  const nextStopFull = formatSolariEta({
    phase: stationPhase,
    hold: stationHold,
    dwellRemainingSec,
    nextStationName,
    nextStationDistanceM,
    nextStationEtaSec,
    currentStationName
  })
  const minutes = /^ETA (<?\d+)m$/.exec(nextStopFull.eta)
  const departureHeld = stationPhase === 'dwelling' && stationHold
  const waitsForLeg = useTrainStore((s) => s.legLoadingPercent !== null) && !departureHeld && dwellRemainingSec <= LEG_WAIT_COUNT_SEC

  const displaySpeed = Math.max(0, Math.round(speedKmh))
  const viewModeLabel = cameraMode === 'exterior' ? 'Exterior' : 'Window'
  const ViewIcon = cameraMode === 'exterior' ? IconExteriorTrain : IconWindowView

  const audioStateText = audioMuted
    ? 'Off'
    : radioChannel
      ? TRACK_SHORT_LABELS[radioChannel]
      : 'On'
  const AudioIcon = audioMuted ? IconAudioMuted : IconAudio

  const CARRIAGE_NUMBERS: Record<CarriageId, string> = {
  deluxe: 'Car 01',
  sleeper: 'Car 02',
  couchette: 'Car 03',
  quiet: 'Car 04',
  bistro: 'Car 05',
  lounge: 'Car 06',
  second: 'Car 07',
  family: 'Car 08'
}
  const optionsDetail = debugMode ? 'Debug' : CARRIAGE_NUMBERS[activeCarriage] ?? 'Car 01'

  return (
    <div className="solari-bar-anchor" data-light={night ? 'night' : 'day'}>
      {popoverSlot}

      <div className="solari-bar" role="region" aria-label="Journey Instrument Bar" data-testid="solari-bar">
        <div className="journey-sign">
          <JourneyCarousel
            station={nextStopFull.name}
            atStation={nextStopFull.atStation}
            region={regionName}
            country={currentCountry}
          />
          <SolariBlock
            id="next-station"
            flipKey={nextStopFull.name}
            iconKey={departureHeld ? 'hold' : 'next'}
            icon={departureHeld ? <IconHold size={17} /> : <IconNextStop size={17} />}
            compactValue={serviceEnded ? 'Transfer' : minutes ? `ETA ${minutes[1]}` : waitsForLeg ? 'Loading' : nextStopFull.eta}
            unit={minutes ? 'min' : undefined}
            className={departureHeld ? 'is-held' : nextStopFull.atStation ? 'is-departure' : 'is-arrival'}
            interactive
            active={activeDrawer === 'route'}
            ariaLabel={
              nextStopFull.atStation
                ? `At ${nextStopFull.name}, ${serviceEnded ? 'end of route' : nextStopFull.eta}. Open Itinerary`
                : `Next station ${nextStopFull.name}, ${nextStopFull.eta}. Open Itinerary`
            }
            ariaExpanded={activeDrawer === 'route'}
            onClick={() => onToggleDrawer('route')}
          />
        </div>

        <div className="wayfind-pill wayfind-pill-telemetry" data-testid="wayfind-pill-telemetry">
          <SolariBlock
            id="time"
            flipKey={zoneText}
            icon={<IconClock size={17} />}
            compactValue={clockText}
            expandLabel={zoneText}
            ariaLabel={`Local time ${clockText} ${zoneText}`}
            className={zoneChanged ? 'is-zone-change' : undefined}
          />

          <SolariBlock
            id="weather"
            flipKey={sky}
            icon={<WeatherIcon size={17} />}
            compactValue={roundedTemp}
            unit="°C"
            expandLabel={weatherWord}
            ariaLabel={`${weatherWord}, ${roundedTemp}°C`}
          />

          <SolariBlock
            id="speed"
            flipKey={resolveSpeedFlipKey(displaySpeed)}
            icon={<IconSpeedGauge size={17} />}
            compactValue={displaySpeed}
            unit="km/h"
            expandLabel={`${Math.round(displaySpeed / 1.609344)} mph`}
            ariaLabel={`Speed ${displaySpeed} km/h`}
          />
        </div>

        <div className="wayfind-pill wayfind-pill-controls" data-testid="wayfind-pill-controls">
          <SelectedShape value={activeDrawer === 'sound' ? 'audio' : activeDrawer === 'menu' ? 'options' : activeDrawer === 'view' ? 'view' : null} />
          <SolariBlock
            id="view"
            flipKey={`view|${cameraMode}`}
            iconKey={cameraMode}
            icon={<ViewIcon size={18} />}
            expandLabel={`View · ${viewModeLabel}`}
            interactive
            active={activeDrawer === 'view'}
            ariaLabel="View"
            ariaExpanded={activeDrawer === 'view'}
            onClick={() => onToggleDrawer('view')}
          />

          <SolariBlock
            id="audio"
            flipKey={`audio|${audioMuted ? 'off' : radioChannel ?? 'rails'}`}
            iconKey={audioMuted ? 'muted' : 'on'}
            icon={<AudioIcon size={18} />}
            expandLabel={`Audio · ${audioStateText}`}
            interactive
            active={activeDrawer === 'sound'}
            ariaLabel={audioMuted ? 'Sound (Off)' : 'Sound (Active)'}
            ariaExpanded={activeDrawer === 'sound'}
            onClick={() => onToggleDrawer('sound')}
          />

          <SolariBlock
            id="options"
            flipKey={`options|${activeCarriage}|${debugMode ? 'd' : 'n'}`}
            icon={<IconCabinMenu size={18} />}
            expandLabel={`Options · ${optionsDetail}`}
            interactive
            active={activeDrawer === 'menu'}
            ariaLabel="Options"
            ariaExpanded={activeDrawer === 'menu'}
            onClick={() => onToggleDrawer('menu')}
          />
        </div>
      </div>
    </div>
  )
}
