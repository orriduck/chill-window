import React, { useEffect, useRef, useState } from 'react'
import type { WeatherPreset } from '../store/trainStore'
import { FlipValue, useReadingChange } from './FlipValue'
import { JourneyValue } from './JourneyValue'
import { formatClock24 } from './nordicFormat'
import { IconClock, IconWeatherClear, IconWeatherMist, IconWeatherNight, IconWeatherRain, IconWeatherSnow } from './HudIcons'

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
        title={compactValue === undefined ? expandLabel ?? ariaLabel : undefined}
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

export const isNight = (daylightFactor: number) => daylightFactor < 0.25

/** Local time. The time zone shows on a press. */
export function TimeBlock({ timeOfDay, localZoneLabel }: { timeOfDay: number; localZoneLabel: string }) {
  const clockText = formatClock24(timeOfDay)
  const zoneText = localZoneLabel || 'UTC'
  const zoneChanged = useBriefly(zoneText, ZONE_CHANGE_MS)
  return (
    <SolariBlock
      id="time"
      flipKey={zoneText}
      icon={<IconClock size={17} />}
      compactValue={clockText}
      expandLabel={zoneText}
      ariaLabel={`Local time ${clockText} ${zoneText}`}
      className={zoneChanged ? 'is-zone-change' : undefined}
    />
  )
}

/** Sky and temperature. The word for the sky shows on a press. */
export function WeatherBlock({ weather, temperatureC, daylightFactor }: { weather: WeatherPreset; temperatureC: number; daylightFactor: number }) {
  const roundedTemp = Math.round(temperatureC)
  const weatherWord = WEATHER_LABELS[weather] ?? 'Clear'
  const sky = weather === 'clear' && isNight(daylightFactor) ? 'night' : weather
  const WeatherIcon = WEATHER_ICONS[sky]
  return (
    <SolariBlock
      id="weather"
      flipKey={sky}
      icon={<WeatherIcon size={17} />}
      compactValue={roundedTemp}
      unit="°C"
      expandLabel={weatherWord}
      ariaLabel={`${weatherWord}, ${roundedTemp}°C`}
    />
  )
}
