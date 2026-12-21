import React, { useEffect, useRef, useState } from 'react'
import type { ActiveDrawer, CameraMode, CarriageId, StationPhase, WeatherPreset } from '../store/trainStore'
import type { RegionId } from '../world/regions/RegionSpec'
import type { RadioChannelId } from '../audio/radioChannels'
import { getRegionSpec } from '../world/regions/RegionRegistry'
import { countryPlate } from './PlacePanel'
import { formatClock24, formatCompactEta, formatSolariEta } from './nordicFormat'
import {
  IconAudio,
  IconAudioMuted,
  IconCabinMenu,
  IconClock,
  IconExteriorTrain,
  IconNextStop,
  IconRegionPin,
  IconSpeedGauge,
  IconWeatherClear,
  IconWeatherMist,
  IconWeatherNight,
  IconWeatherRain,
  IconWeatherSnow,
  IconWindowView
} from './HudIcons'

export const SOLARI_BLOCK_ORDER = [
  'time',
  'weather',
  'region',
  'next-station',
  'speed',
  'view',
  'audio',
  'options'
] as const

export type SolariBlockId = (typeof SOLARI_BLOCK_ORDER)[number]

const FLIP_DURATION_MS = 280

const WEATHER_LABELS: Record<WeatherPreset, string> = {
  clear: 'Clear',
  snow: 'Snow',
  rain: 'Rain',
  mist: 'Mist'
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

/**
 * Computes the flip key for speed so digits roll briskly on meaningful changes
 * without strobing on sub-km/h jitter.
 */
export function resolveSpeedFlipKey(speedKmh: number): string {
  const rounded = Math.max(0, Math.round(speedKmh))
  if (rounded === 0) return '0'
  return String(Math.floor(rounded / 5) * 5)
}

interface FlipValueProps {
  flipKey: string
  children: React.ReactNode
  className?: string
}

/** Text-only vertical flip/roll transition bound strictly to real value changes (settle once, zero bounce). */
const FlipValue: React.FC<FlipValueProps> = ({ flipKey, children, className = '' }) => {
  const prevKeyRef = useRef(flipKey)
  const prevNodeRef = useRef<React.ReactNode>(children)
  const [flipState, setFlipState] = useState<{ token: number; leaving: React.ReactNode } | null>(null)

  useEffect(() => {
    if (prevKeyRef.current !== flipKey) {
      const leaving = prevNodeRef.current
      prevKeyRef.current = flipKey
      setFlipState((prev) => ({
        token: (prev?.token ?? 0) + 1,
        leaving
      }))
    }
    prevNodeRef.current = children
  }, [flipKey, children])

  useEffect(() => {
    if (!flipState) return
    const timer = window.setTimeout(() => setFlipState(null), FLIP_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [flipState])

  const isFlipping = flipState !== null

  return (
    <span className={`solari-text-stage ${className}`} data-flipping={isFlipping ? 'true' : 'false'}>
      {flipState && (
        <span key={`out-${flipState.token}`} className="solari-text-face is-leaving" aria-hidden="true">
          {flipState.leaving}
        </span>
      )}
      <span key={`in-${flipState?.token ?? 0}`} className={`solari-text-face ${isFlipping ? 'is-entering' : ''}`}>
        {children}
      </span>
    </span>
  )
}

export interface SolariBlockProps {
  id: SolariBlockId
  /** Change in flipKey triggers a smooth text-only vertical flip on the value token. */
  flipKey: string
  icon: React.ReactNode
  /** Compact resting value (number or 2-char code), or omitted for pure icon menu slots. */
  compactValue?: React.ReactNode
  /** Label revealed inline on hover or keyboard focus (optional when resting value is already complete). */
  expandLabel?: React.ReactNode
  interactive?: boolean
  active?: boolean
  ariaLabel?: string
  ariaExpanded?: boolean
  onClick?: () => void
  className?: string
  controlLabel?: string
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
  className = '',
  controlLabel
}) => {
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
    <span className="wayfind-slot-core">
      <span className="wayfind-icon" aria-hidden="true">
        {icon}
      </span>
      {controlLabel && <span className="wayfind-control-label" aria-hidden="true">{controlLabel}</span>}
      {compactValue !== undefined && (
        <FlipValue flipKey={flipKey} className="wayfind-value-wrap">
          <span className="wayfind-value solari-mono-num">{compactValue}</span>
        </FlipValue>
      )}
      {expandLabel !== undefined && (
        <span className="wayfind-expand">
          <span className="wayfind-expand-inner">
            <span className="wayfind-expand-text">{expandLabel}</span>
          </span>
        </span>
      )}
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
      aria-label={ariaLabel}
      aria-expanded={detailsOpen}
      aria-controls={`wayfind-detail-${id}`}
      onFocus={(event) => {
        if (event.currentTarget.matches(':focus-visible')) setDetailsOpen(true)
      }}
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
      <span id={`wayfind-detail-${id}`} className="wayfind-detail" aria-hidden="true">{ariaLabel}</span>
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

  const WeatherIcon =
    weather === 'snow'
      ? IconWeatherSnow
      : weather === 'rain'
        ? IconWeatherRain
        : weather === 'mist'
          ? IconWeatherMist
          : daylightFactor < 0.25
            ? IconWeatherNight
            : IconWeatherClear

  const plate = countryPlate(currentCountry)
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
  const compactEta = formatCompactEta({
    phase: stationPhase,
    hold: stationHold,
    dwellRemainingSec,
    nextStationDistanceM,
    nextStationEtaSec
  })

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
        {/* Badge 1: Live Journey Telemetry (5 Icon + Number Slots) */}
        <div className="wayfind-pill wayfind-pill-telemetry" data-testid="wayfind-pill-telemetry">
          {/* 1. Time / Timezone */}
          <SolariBlock
            id="time"
            flipKey={`${clockText}|${zoneText}`}
            icon={<IconClock size={17} />}
            compactValue={clockText}
            expandLabel={zoneText}
            ariaLabel={`Local time ${clockText} ${zoneText}`}
          />

          {/* 2. Weather / Temperature */}
          <SolariBlock
            id="weather"
            flipKey={`${weather}|${roundedTemp}|${daylightFactor < 0.25 ? 'n' : 'd'}`}
            icon={<WeatherIcon size={17} />}
            compactValue={tempShort}
            expandLabel={weatherWord}
            ariaLabel={`${weatherWord}, ${roundedTemp}°C`}
          />

          {/* 3. Region (Full Country Name + Region Name cleanly at rest) */}
          <SolariBlock
            id="region"
            flipKey={`${currentRegionId}|${plate.name}`}
            icon={<IconRegionPin size={17} />}
            compactValue={
              <span className="wayfind-region-pair">
                <span className="wayfind-region-country">{plate.name}</span>
                <span className="wayfind-region-sep" aria-hidden="true">·</span>
                <span className="wayfind-region-sub">{regionName}</span>
              </span>
            }
            ariaLabel={`Region ${plate.name}, ${regionName}`}
          />

          {/* 4. Next Station (ETA) */}
          <SolariBlock
            id="next-station"
            flipKey={`${nextStopFull.name}|${compactEta}`}
            icon={<IconNextStop size={17} />}
            compactValue={compactEta}
            controlLabel={nextStopFull.atStation ? (stationHold ? 'Held' : 'Dep') : 'ETA'}
            expandLabel={nextStopFull.name}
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

          {/* 5. Speed */}
          <SolariBlock
            id="speed"
            flipKey={resolveSpeedFlipKey(displaySpeed)}
            icon={<IconSpeedGauge size={17} />}
            compactValue={displaySpeed}
            expandLabel="km/h"
            ariaLabel={`Speed ${displaySpeed} km/h`}
          />
        </div>

        {/* Badge 2: Interactive Controls (3 Icon Menu Slots) */}
        <div className="wayfind-pill wayfind-pill-controls" data-testid="wayfind-pill-controls">
          {/* 6. View (Menu) */}
          <SolariBlock
            id="view"
            flipKey={`view|${cameraMode}`}
            icon={<ViewIcon size={18} />}
            expandLabel={`View · ${viewModeLabel}`}
            controlLabel="View"
            interactive
            active={activeDrawer === 'view'}
            ariaLabel="View"
            ariaExpanded={activeDrawer === 'view'}
            onClick={() => onToggleDrawer('view')}
          />

          {/* 7. Audio / Music (Menu) */}
          <SolariBlock
            id="audio"
            flipKey={`audio|${audioMuted ? 'off' : radioChannel ?? 'rails'}`}
            icon={<AudioIcon size={18} />}
            expandLabel={`Audio · ${audioStateText}`}
            controlLabel="Music"
            interactive
            active={activeDrawer === 'sound'}
            ariaLabel={audioMuted ? 'Sound (Muted)' : 'Sound (Active)'}
            ariaExpanded={activeDrawer === 'sound'}
            onClick={() => onToggleDrawer('sound')}
          />

          {/* 8. Options (Menu) */}
          <SolariBlock
            id="options"
            flipKey={`options|${activeCarriage}|${debugMode ? 'd' : 'n'}`}
            icon={<IconCabinMenu size={18} />}
            expandLabel={`Options · ${optionsDetail}`}
            controlLabel="Options"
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
