import React, { useRef } from 'react'
import type { StationPhase } from '../store/trainStore'
import type { RegionId } from '../world/regions/RegionSpec'
import { DepartureBoard } from './DepartureBoard'
import { formatCompactEta, formatSolariEta } from './nordicFormat'
import { DitherBackground } from './DitherBackground'
import { useDialogFocus } from './useDialogFocus'
import { IconAudio, IconAudioMuted, IconHold, IconNextStop } from './HudIcons'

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
 * Standby overlay for a resting view or hidden tab.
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
  const dialogRef = useRef<HTMLDivElement>(null)
  useDialogFocus(dialogRef, visible, onResume)
  if (!visible) return null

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
  const audible = backgroundAudioEnabled && !audioMuted
  const departureLabel = nextStop.atStation ? (stationHold ? 'Departure' : 'Departs in') : 'ETA'
  const audioAria = audioMuted && backgroundAudioEnabled
    ? 'Background audio: On (sound muted)'
    : `Background audio: ${audioShort}`

  return (
    <div
      className="standby-overlay"
      ref={dialogRef}
      onKeyDown={(event) => event.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-label="Standby view"
      aria-describedby="standby-description"
      data-testid="standby-overlay"
    >
      <DitherBackground active={false} pixelSize={4} variant="standby" />
      <div className="dither-arch-grid is-standby" aria-hidden="true" />
      <div className="dither-vignette" aria-hidden="true" />

      <div className="standby-card">
        <header className="departure-header">
          <span className="sign-category"><IconHold size={28} /></span>
          <div>
            <h2 className="standby-title">Standby</h2>
            <p id="standby-description" className="standby-description">Your journey continues.</p>
          </div>
        </header>
        <DepartureBoard
          station={nextStop.name}
          atStation={nextStop.atStation}
          event={departureLabel}
          countdown={compactEta}
          country={currentCountry}
          regionId={currentRegionId}
          timeOfDay={timeOfDay}
          zone={localZoneLabel}
        />
        <div className="standby-actions">
          <button
            type="button"
            className={`standby-btn ${audible ? 'is-on' : ''}`}
            data-testid="standby-audio-toggle"
            aria-pressed={backgroundAudioEnabled}
            aria-label={audioAria}
            onClick={onToggleBackgroundAudio}
          >
            <span>Sound {audioShort}
              {audioMuted && <small className="standby-audio-note">Ride muted</small>}
            </span>
            {audible ? <IconAudio size={24} /> : <IconAudioMuted size={24} />}
          </button>

          <button
            type="button"
            className="standby-btn standby-btn-primary"
            data-testid="standby-resume"
            data-dialog-initial-focus
            aria-label="Resume view"
            onClick={onResume}
          >
            <span>Resume</span>
            <IconNextStop size={32} />
          </button>
        </div>
      </div>
    </div>
  )
}
