import React, { useRef } from 'react'
import type { StationPhase } from '../store/trainStore'
import type { RegionId } from '../world/regions/RegionSpec'
import { getRegionSpec } from '../world/regions/RegionRegistry'
import { countryPlate } from './PlacePanel'
import { formatClock24, formatCompactEta, formatSolariEta } from './nordicFormat'
import { DitherBackground } from './DitherBackground'
import { FlipValue } from './FlipValue'
import { JourneyValue } from './JourneyValue'
import { useDialogFocus } from './useDialogFocus'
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
  const audible = backgroundAudioEnabled && !audioMuted
  const departureLabel = nextStop.atStation ? (stationHold ? 'At platform · Held' : 'Departs in') : 'Next station · ETA'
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
        <div className="standby-head">
          <span className="standby-icon" aria-hidden="true">
            <IconHold size={16} />
          </span>
          <h2 className="standby-title">Standby</h2>
        </div>
        <p id="standby-description" className="standby-description">The view is resting. Your journey continues.</p>

        <div className="standby-strip" role="group" aria-label="Journey status">
          <div className="standby-cell" title={`${nextStop.name} · ${nextStop.eta}`}>
            <FlipValue className="standby-cell-label" flipKey={departureLabel}>{departureLabel}</FlipValue>
            <span className="standby-cell-primary">
              <IconNextStop size={17} className="wayfind-glyph-inline" />
              <JourneyValue value={compactEta} />
            </span>
            <FlipValue className="standby-cell-secondary" flipKey={nextStop.name}>{nextStop.name}</FlipValue>
          </div>
          <div className="standby-cell" title={`${plate.name} · ${regionName}`}>
            <span className="standby-cell-label">Region</span>
            <span className="standby-cell-primary">
              <IconRegionPin size={17} className="wayfind-glyph-inline" />
              <FlipValue flipKey={plate.name}>{plate.name}</FlipValue>
            </span>
            <FlipValue className="standby-cell-secondary" flipKey={regionName}>{regionName}</FlipValue>
          </div>
          <div className="standby-cell" title={`${clockText} ${zoneText}`}>
            <span className="standby-cell-label">Local time</span>
            <span className="standby-cell-primary">
              <IconClock size={17} className="wayfind-glyph-inline" />
              <JourneyValue value={clockText} />
            </span>
            <span className="standby-cell-secondary"><JourneyValue value={zoneText} /></span>
          </div>
        </div>

        <div className="standby-actions">
          <button
            type="button"
            className={`standby-btn ${audible ? 'is-on' : ''}`}
            data-testid="standby-audio-toggle"
            aria-pressed={backgroundAudioEnabled}
            aria-label={audioAria}
            onClick={onToggleBackgroundAudio}
          >
            {audible ? <IconAudio size={17} /> : <IconAudioMuted size={17} />}
            <span>Sound {audioShort}</span>
          </button>

          <button
            type="button"
            className="standby-btn standby-btn-primary"
            data-testid="standby-resume"
            data-dialog-initial-focus
            aria-label="Resume view"
            onClick={onResume}
          >
            <IconDepart size={16} />
            <span>Resume</span>
          </button>
        </div>
        {audioMuted && <p className="standby-audio-note">Sound is muted for this ride.</p>}
      </div>
    </div>
  )
}
