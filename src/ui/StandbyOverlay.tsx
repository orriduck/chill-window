import React from 'react'
import type { StationPhase } from '../store/trainStore'
import type { RegionId } from '../world/regions/RegionSpec'
import { getRegionSpec } from '../world/regions/RegionRegistry'
import { countryPlate } from './PlacePanel'
import { formatClock24, formatSolariEta } from './nordicFormat'
import { DitherBackground } from './DitherBackground'
import { IconAudio, IconAudioMuted, IconHold } from './HudIcons'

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
 * Renders a static single-frame Bayer ordered-dither backdrop (0 rAF loops) while the train
 * continues advancing along the global rail network via lightweight wall-clock catch-up.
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

  const audioLabel = backgroundAudioEnabled ? 'Background audio: On' : 'Background audio: Off'

  return (
    <div
      className="standby-overlay"
      role="dialog"
      aria-label="Standby — paused in background"
      data-testid="standby-overlay"
    >
      <DitherBackground active={false} pixelSize={4} />
      <div className="dither-vignette" aria-hidden="true" />

      <div className="standby-card">
        <div className="standby-head">
          <span className="standby-icon" aria-hidden="true">
            <IconHold size={13} />
          </span>
          <h2 className="standby-title">Standby</h2>
        </div>

        <p className="standby-subtitle">
          Paused in background · train continues along route
        </p>

        <div className="standby-strip" role="group" aria-label="Journey status">
          <div className="standby-cell">
            <span className="standby-cell-primary">{nextStop.name}</span>
            <span className="standby-cell-secondary">{nextStop.eta}</span>
          </div>
          <div className="standby-cell">
            <span className="standby-cell-primary">{regionName}</span>
            <span className="standby-cell-secondary">{plate.name}</span>
          </div>
          <div className="standby-cell">
            <span className="standby-cell-primary">{clockText}</span>
            <span className="standby-cell-secondary">{zoneText}</span>
          </div>
        </div>

        <div className="standby-actions">
          <button
            type="button"
            className={`standby-btn ${backgroundAudioEnabled ? 'is-on' : ''}`}
            data-testid="standby-audio-toggle"
            aria-pressed={backgroundAudioEnabled}
            aria-label={audioMuted && backgroundAudioEnabled ? 'Background audio: On (sound muted)' : audioLabel}
            onClick={onToggleBackgroundAudio}
          >
            {backgroundAudioEnabled ? <IconAudio size={14} /> : <IconAudioMuted size={14} />}
            <span>{audioLabel}</span>
          </button>

          <button
            type="button"
            className="standby-btn standby-btn-primary"
            data-testid="standby-resume"
            onClick={onResume}
          >
            Resume view
          </button>
        </div>
      </div>
    </div>
  )
}
