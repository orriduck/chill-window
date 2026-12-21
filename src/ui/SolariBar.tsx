import React, { useEffect, useRef, useState } from 'react'
import type { ActiveDrawer, CameraMode, CarriageId, StationPhase, WeatherPreset } from '../store/trainStore'
import type { RegionId } from '../world/regions/RegionSpec'
import type { RadioChannelId } from '../audio/radioChannels'
import { getRegionSpec } from '../world/regions/RegionRegistry'
import { countryPlate } from './PlacePanel'
import { FlipValue, useReadingChange } from './FlipValue'
import { JourneyValue } from './JourneyValue'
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

const CARRIAGE_SHORT_CODES: Record<CarriageId, string> = {
  lounge: 'Car 02',
  sleeper: 'Car 04',
  deluxe: 'Car 05',
  bistro: 'Car 07'
}

export function resolveSpeedFlipKey(speedKmh: number): string {
  return String(Math.max(0, Math.round(speedKmh)))
}

export interface SolariBlockProps {
  id: SolariBlockId
  /** Semantic face, independent of numeric ticks. */
  flipKey: string
  icon: React.ReactNode
  /** Compact resting value (number or 2-char code), or omitted for pure icon menu slots. */
  compactValue?: React.ReactNode
  /** Optional extra detail shown on disclosure. */
  expandLabel?: React.ReactNode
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
  compactValue,
  expandLabel,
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
      <span className="wayfind-icon" aria-hidden="true">{icon}</span>
      {compactValue !== undefined && (
        typeof compactValue === 'string' || typeof compactValue === 'number' ? (
          <span className="wayfind-value-wrap wayfind-value solari-mono-num">
            <JourneyValue value={compactValue} />
          </span>
        ) : (
          <FlipValue flipKey={flipKey} className="wayfind-value-wrap">
            <span className="wayfind-value solari-mono-num">{compactValue}</span>
          </FlipValue>
        )
      )}
      {expandLabel !== undefined && <span className="wayfind-expand" hidden>{expandLabel}</span>}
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
      aria-label={ariaLabel}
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
        {detailsOpen && ariaLabel && <span ref={detail} className="wayfind-detail-reading"><JourneyValue value={ariaLabel} /></span>}
      </span>
    </button>
  )
}

function JourneyCarousel({ station, location }: { station: string; location: string }) {
  const [showLocation, setShowLocation] = useState(false)
  const face = showLocation ? 'region' : 'station'
  const label = showLocation ? location : station
  return (
    <button
      type="button"
      className="journey-carousel"
      data-face={face}
      aria-label={`${label}. Show ${showLocation ? 'station' : 'region'}`}
      onClick={() => setShowLocation((show) => !show)}
    >
      <FlipValue flipKey={`${face}:${label}`} className="journey-carousel-name">{label}</FlipValue>
      <span className="journey-carousel-pages" aria-hidden="true">
        <i />
      </span>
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
  const roundedTemp = Math.round(temperatureC)
  const tempShort = `${roundedTemp}°`
  const weatherWord = WEATHER_LABELS[weather] ?? 'Clear'

  const sky = weather === 'clear' && daylightFactor < 0.25 ? 'night' : weather
  const WeatherIcon = WEATHER_ICONS[sky]

  const plate = countryPlate(currentCountry)
  const regionName = getRegionSpec(currentRegionId)?.name ?? currentRegionId
  const location = plate.name === regionName ? regionName : `${plate.name} · ${regionName}`

  const nextStopFull = formatSolariEta({
    phase: stationPhase,
    hold: stationHold,
    dwellRemainingSec,
    nextStationName,
    nextStationDistanceM,
    nextStationEtaSec,
    currentStationName
  })
  const departureHeld = stationPhase === 'dwelling' && stationHold

  const displaySpeed = Math.max(0, Math.round(speedKmh))
  const viewModeLabel = cameraMode === 'exterior' ? 'Exterior' : 'Window'
  const ViewIcon = cameraMode === 'exterior' ? IconExteriorTrain : IconWindowView

  const audioStateText = audioMuted
    ? 'Muted'
    : radioChannel
      ? TRACK_SHORT_LABELS[radioChannel]
      : 'On'
  const AudioIcon = audioMuted ? IconAudioMuted : IconAudio

  const optionsDetail = debugMode ? 'Debug' : CARRIAGE_SHORT_CODES[activeCarriage]

  return (
    <div className="solari-bar-anchor">
      {popoverSlot}

      <div className="solari-bar" role="region" aria-label="Journey Instrument Bar" data-testid="solari-bar">
        <div className="journey-sign">
          <JourneyCarousel station={nextStopFull.name} location={location} />
          <SolariBlock
            id="next-station"
            flipKey={nextStopFull.name}
            icon={departureHeld ? <IconHold size={17} /> : <IconNextStop size={17} />}
            compactValue={nextStopFull.eta}
            className={departureHeld ? 'is-held' : nextStopFull.atStation ? 'is-departure' : 'is-arrival'}
            interactive
            active={activeDrawer === 'route'}
            ariaLabel={
              nextStopFull.atStation
                ? `At ${nextStopFull.name}, ${nextStopFull.eta}. Open Route Atlas`
                : `Next station ${nextStopFull.name}, ${nextStopFull.eta}. Open Route Atlas`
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
          />

          <SolariBlock
            id="weather"
            flipKey={sky}
            icon={<WeatherIcon size={17} />}
            compactValue={tempShort}
            expandLabel={weatherWord}
            ariaLabel={`${weatherWord}, ${roundedTemp}°C`}
          />

          <SolariBlock
            id="speed"
            flipKey={resolveSpeedFlipKey(displaySpeed)}
            icon={<IconSpeedGauge size={17} />}
            compactValue={displaySpeed}
            expandLabel="km/h"
            ariaLabel={`Speed ${displaySpeed} km/h`}
          />
        </div>

        <div className="wayfind-pill wayfind-pill-controls" data-testid="wayfind-pill-controls">
          <SolariBlock
            id="view"
            flipKey={`view|${cameraMode}`}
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
            icon={<AudioIcon size={18} />}
            expandLabel={`Audio · ${audioStateText}`}
            interactive
            active={activeDrawer === 'sound'}
            ariaLabel={audioMuted ? 'Sound (Muted)' : 'Sound (Active)'}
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
