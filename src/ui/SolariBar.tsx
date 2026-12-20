import React, { useEffect, useRef, useState } from 'react'
import type { ActiveDrawer, CameraMode, CarriageId, StationPhase, WeatherPreset } from '../store/trainStore'
import type { RegionId } from '../world/regions/RegionSpec'
import type { RadioChannelId } from '../audio/radioChannels'
import { getRegionSpec } from '../world/regions/RegionRegistry'
import { countryPlate } from './PlacePanel'
import { formatClock24, formatSolariEta } from './nordicFormat'
import {
  IconAudio,
  IconAudioMuted,
  IconCabinMenu,
  IconExteriorTrain,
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
 * Computes the flip key for speed so the drum ticks briskly on meaningful changes
 * without strobing on sub-km/h jitter.
 */
export function resolveSpeedFlipKey(speedKmh: number): string {
  const rounded = Math.max(0, Math.round(speedKmh))
  if (rounded === 0) return '0'
  return String(Math.floor(rounded / 5) * 5)
}

export interface SolariBlockProps {
  id: SolariBlockId
  /** Change in flipKey triggers a 3D vertical rotateX split-flap / drum roll. */
  flipKey: string
  primary: React.ReactNode
  secondary: React.ReactNode
  interactive?: boolean
  active?: boolean
  ariaLabel?: string
  ariaExpanded?: boolean
  title?: string
  onClick?: () => void
  className?: string
}

export const SolariBlock: React.FC<SolariBlockProps> = ({
  id,
  flipKey,
  primary,
  secondary,
  interactive = false,
  active = false,
  ariaLabel,
  ariaExpanded,
  title,
  onClick,
  className = ''
}) => {
  const prevKeyRef = useRef(flipKey)
  const prevSnapshotRef = useRef<{ primary: React.ReactNode; secondary: React.ReactNode }>({
    primary,
    secondary
  })
  const [flipState, setFlipState] = useState<{
    token: number
    leavingPrimary: React.ReactNode
    leavingSecondary: React.ReactNode
  } | null>(null)

  useEffect(() => {
    if (prevKeyRef.current !== flipKey) {
      const leaving = prevSnapshotRef.current
      prevKeyRef.current = flipKey
      setFlipState((prev) => ({
        token: (prev?.token ?? 0) + 1,
        leavingPrimary: leaving.primary,
        leavingSecondary: leaving.secondary
      }))
    }
    prevSnapshotRef.current = { primary, secondary }
  }, [flipKey, primary, secondary])

  useEffect(() => {
    if (!flipState) return
    const timer = window.setTimeout(() => setFlipState(null), FLIP_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [flipState])

  const isFlipping = flipState !== null

  const face = (
    <span className="solari-text-stage" aria-hidden="false">
      {flipState && (
        <span
          key={`out-${flipState.token}`}
          className="solari-text-face is-leaving"
          aria-hidden="true"
        >
          <span className="solari-primary">{flipState.leavingPrimary}</span>
          <span className="solari-secondary">{flipState.leavingSecondary}</span>
        </span>
      )}
      <span
        key={`in-${flipState?.token ?? 0}`}
        className={`solari-text-face ${isFlipping ? 'is-entering' : ''}`}
      >
        <span className="solari-primary">{primary}</span>
        <span className="solari-secondary">{secondary}</span>
      </span>
    </span>
  )

  const sharedClasses = [
    'solari-block',
    `solari-block-${id}`,
    interactive ? 'is-interactive' : '',
    active ? 'is-active' : '',
    isFlipping ? 'is-flipping' : '',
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
        data-flipping={isFlipping ? 'true' : 'false'}
        aria-label={ariaLabel}
        aria-expanded={ariaExpanded}
        title={title}
        onClick={onClick}
      >
        {face}
      </button>
    )
  }

  return (
    <div
      className={sharedClasses}
      data-solari-block={id}
      data-flipping={isFlipping ? 'true' : 'false'}
      aria-label={ariaLabel}
      title={title}
    >
      {face}
    </div>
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
  const tempText = `${roundedTemp}°C`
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

  const nextStop = formatSolariEta({
    phase: stationPhase,
    hold: stationHold,
    dwellRemainingSec,
    nextStationName,
    nextStationDistanceM,
    nextStationEtaSec,
    currentStationName
  })

  const displaySpeed = Math.max(0, Math.round(speedKmh))
  const viewModeLabel = cameraMode === 'exterior' ? 'Exterior' : 'Window'
  const ViewIcon = cameraMode === 'exterior' ? IconExteriorTrain : IconWindowView

  const audioSecondary = audioMuted
    ? 'Muted'
    : radioChannel
      ? TRACK_SHORT_LABELS[radioChannel]
      : 'Rails'
  const AudioIcon = audioMuted ? IconAudioMuted : IconAudio

  const optionsSecondary = debugMode ? 'Debug' : CARRIAGE_SHORT_CODES[activeCarriage]

  return (
    <div className="solari-bar-anchor">
      {popoverSlot}

      <div className="solari-bar" role="region" aria-label="Journey Instrument Bar" data-testid="solari-bar">
        {/* 1. Time / Timezone */}
        <SolariBlock
          id="time"
          flipKey={`${clockText}|${zoneText}`}
          primary={<span className="solari-mono-num">{clockText}</span>}
          secondary={zoneText}
          ariaLabel={`Local time ${clockText} ${zoneText}`}
          title={`Local time ${clockText} (${zoneText})`}
        />

        {/* 2. Weather / Temperature */}
        <SolariBlock
          id="weather"
          flipKey={`${weather}|${roundedTemp}|${daylightFactor < 0.25 ? 'n' : 'd'}`}
          primary={
            <span className="solari-inline-pair">
              <WeatherIcon size={13} className="solari-glyph" />
              <span className="solari-mono-num">{tempText}</span>
            </span>
          }
          secondary={weatherWord}
          ariaLabel={`${weatherWord}, ${tempText}`}
          title={`${weatherWord} · ${tempText}`}
        />

        {/* 3. Region */}
        <SolariBlock
          id="region"
          flipKey={`${currentRegionId}|${plate.code}`}
          primary={<span className="solari-ellipsis">{regionName}</span>}
          secondary={<span className="solari-ellipsis">{plate.name}</span>}
          ariaLabel={`Region ${regionName}, ${plate.name}`}
          title={`${regionName} · ${plate.name}`}
        />

        {/* 4. Next Station (ETA) */}
        <SolariBlock
          id="next-station"
          flipKey={`${nextStop.name}|${nextStop.eta}`}
          interactive
          active={activeDrawer === 'route'}
          primary={<span className="solari-ellipsis">{nextStop.name}</span>}
          secondary={<span className="solari-mono-num">{nextStop.eta}</span>}
          ariaLabel={
            nextStop.atStation
              ? `At ${nextStop.name}, ${nextStop.eta}. Open Route Atlas`
              : `Next station ${nextStop.name}, ${nextStop.eta}. Open Route Atlas`
          }
          ariaExpanded={activeDrawer === 'route'}
          title={`${nextStop.name} · ${nextStop.eta} (Open Route Atlas)`}
          onClick={() => onToggleDrawer('route')}
        />

        {/* 5. Speed */}
        <SolariBlock
          id="speed"
          flipKey={resolveSpeedFlipKey(displaySpeed)}
          primary={<span className="solari-speed-num solari-mono-num">{displaySpeed}</span>}
          secondary="km/h"
          ariaLabel={`Speed ${displaySpeed} km/h`}
          title={`${displaySpeed} km/h`}
        />

        {/* 6. View (Menu) */}
        <SolariBlock
          id="view"
          flipKey={`view|${cameraMode}`}
          interactive
          active={activeDrawer === 'view'}
          primary={
            <span className="solari-inline-pair">
              <ViewIcon size={13} className="solari-glyph" />
              <span>View</span>
            </span>
          }
          secondary={viewModeLabel}
          ariaLabel="View"
          ariaExpanded={activeDrawer === 'view'}
          title="Viewpoint menu (1 / 2)"
          onClick={() => onToggleDrawer('view')}
        />

        {/* 7. Audio / Music (Menu) */}
        <SolariBlock
          id="audio"
          flipKey={`audio|${audioMuted ? 'off' : radioChannel ?? 'rails'}`}
          interactive
          active={activeDrawer === 'sound'}
          primary={
            <span className="solari-inline-pair">
              <AudioIcon size={13} className="solari-glyph" />
              <span>Audio</span>
            </span>
          }
          secondary={audioSecondary}
          ariaLabel={audioMuted ? 'Sound (Muted)' : 'Sound (Active)'}
          ariaExpanded={activeDrawer === 'sound'}
          title={audioMuted ? 'Audio · Muted (M)' : `Audio · ${audioSecondary} (M)`}
          onClick={() => onToggleDrawer('sound')}
        />

        {/* 8. Options (Menu) */}
        <SolariBlock
          id="options"
          flipKey={`options|${activeCarriage}|${debugMode ? 'd' : 'n'}`}
          interactive
          active={activeDrawer === 'menu'}
          primary={
            <span className="solari-inline-pair">
              <IconCabinMenu size={13} className="solari-glyph" />
              <span>Options</span>
            </span>
          }
          secondary={optionsSecondary}
          ariaLabel="Options"
          ariaExpanded={activeDrawer === 'menu'}
          title="Options menu"
          onClick={() => onToggleDrawer('menu')}
        />
      </div>
    </div>
  )
}
