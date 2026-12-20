import React from 'react'
import type { StationPhase } from '../store/trainStore'
import type { RegionId } from '../world/regions/RegionSpec'
import { getRegionSpec } from '../world/regions/RegionRegistry'
import { countryPlate } from './PlacePanel'
import { formatClock24, formatCompactEta, formatSolariEta } from './nordicFormat'
import { DitherBackground } from './DitherBackground'
import {
  IconAudio,
  IconAudioMuted,
  IconClock,
  IconDepart,
  IconHold,
  IconNextStop,
  IconRegionPin
} from './HudIcons'

export interface StandbyOverlayProps {
  visible: boolean
  timeOfDay: number
  localZoneLabel: string
  currentCountry: string
  currentRegionId: RegionId
  stationPhase: StationPhase
  stationHold: boolean
  dwellRemainingSec: number
  nextStationName: string
  nextStationDistanceM: number
  nextStationEtaSec: number
  currentStationName: string | null
  audioMuted: boolean
  backgroundAudioEnabled: boolean
  onToggleBackgroundAudio: () => void
  onResume: () => void
}

/**
 * Low-CPU background standby overlay displayed while the tab is hidden (`document.hidden`).
 * Uses a static single-frame Bayer ordered-dither backdrop (0 rAF loops) and compact
 * Mijksenaar wayfinding iconography while the train keeps advancing on schedule.
 */
export const StandbyOverlay: React.FC<StandbyOverlayProps> = ({
  visible,
  timeOfDay,
  localZoneLabel,
  currentCountry,
  currentRegionId,
  stationPhase,
  stationHold,
  dwellRemainingSec,
  nextStationName,
  nextStationDistanceM,
  nextStationEtaSec,
  currentStationName,
  audioMuted,
  backgroundAudioEnabled,
  onToggleBackgroundAudio,
  onResume
}) => {
  if (!visible) return null

  const clockText = formatClock24(timeOfDay)
  const zoneText = localZoneLabel || 'UTC'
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
  const compactEta = formatCompactEta({
    phase: stationPhase,
    hold: stationHold,
    dwellRemainingSec,
    nextStationDistanceM,
    nextStationEtaSec
  })

  const audioShort = backgroundAudioEnabled ? 'On' : 'Off'
  const audioAria = audioMuted && backgroundAudioEnabled
    ? 'Background audio: On (sound muted)'
    : `Background audio: ${audioShort}`

  return (
    <div
      className="standby-overlay"
      role="dialog"
      aria-label="Standby — paused in background"
      data-testid="standby-overlay"
    >
      <DitherBackground active={false} pixelSize={4} variant="standby" />
      <div className="dither-arch-grid is-standby" aria-hidden="true" />
      <div className="dither-vignette" aria-hidden="true" />

      <div className="standby-card">
        <div className="standby-head">
          <span className="standby-icon" aria-hidden="true">
            <IconHold size={16} />
          </span>
          <h2 className="standby-title">Standby</h2>
        </div>

        <div className="standby-strip" role="group" aria-label="Journey status">
          <div className="standby-cell" title={`${nextStop.name} · ${nextStop.eta}`}>
            <span className="standby-cell-primary">
              <IconNextStop size={17} className="wayfind-glyph-inline" />
              <span>{compactEta}</span>
            </span>
            <span className="standby-cell-secondary">{nextStop.name}</span>
          </div>
          <div className="standby-cell" title={`${plate.name} · ${regionName}`}>
            <span className="standby-cell-primary">
              <IconRegionPin size={17} className="wayfind-glyph-inline" />
              <span>{plate.name}</span>
            </span>
            <span className="standby-cell-secondary">{regionName}</span>
          </div>
          <div className="standby-cell" title={`${clockText} ${zoneText}`}>
            <span className="standby-cell-primary">
              <IconClock size={17} className="wayfind-glyph-inline" />
              <span>{clockText}</span>
            </span>
            <span className="standby-cell-secondary">{zoneText}</span>
          </div>
        </div>

        <div className="standby-actions">
          <button
            type="button"
            className={`standby-btn ${backgroundAudioEnabled ? 'is-on' : ''}`}
            data-testid="standby-audio-toggle"
            aria-pressed={backgroundAudioEnabled}
            aria-label={audioAria}
            onClick={onToggleBackgroundAudio}
          >
            {backgroundAudioEnabled ? <IconAudio size={17} /> : <IconAudioMuted size={17} />}
            <span>{audioShort}</span>
          </button>

          <button
            type="button"
            className="standby-btn standby-btn-primary"
            data-testid="standby-resume"
            aria-label="Resume view"
            onClick={onResume}
          >
            <IconDepart size={16} />
            <span>Resume</span>
          </button>
        </div>
      </div>
    </div>
  )
}
