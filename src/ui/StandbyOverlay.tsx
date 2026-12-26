import React, { useRef } from 'react'
import type { StationPhase } from '../store/trainStore'
import type { RegionId } from '../world/regions/RegionSpec'
import { DepartureBoard } from './DepartureBoard'
import { useReadingChange } from './FlipValue'
import { JourneyValue } from './JourneyValue'
import { formatClock24, formatCompactEta, formatSolariEta } from './nordicFormat'
import { StationScene } from './StationScene'
import { useDialogFocus } from './useDialogFocus'
import { IconAudio, IconAudioMuted, IconClock, IconHold, IconNextStop } from './HudIcons'

export interface StandbyOverlayProps {
  visible: boolean
  timeOfDay: number
  localZoneLabel: string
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
  audioMuted: boolean
  backgroundAudioEnabled: boolean
  onToggleBackgroundAudio: () => void
  onChooseStation?: () => void
  onResume: () => void
}

export const StandbyOverlay: React.FC<StandbyOverlayProps> = ({
  visible,
  timeOfDay,
  localZoneLabel,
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
  audioMuted,
  backgroundAudioEnabled,
  onToggleBackgroundAudio,
  onChooseStation,
  onResume
}) => {
  const dialogRef = useRef<HTMLDivElement>(null)
  useDialogFocus(dialogRef, visible, onResume)
  const zoneText = localZoneLabel || 'UTC'
  const clock = useReadingChange<HTMLElement>(zoneText)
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
  const departureLabel = serviceEnded ? 'End of route' : nextStop.atStation ? (stationHold ? 'Departure' : 'Departs in') : 'ETA'
  const countdown = serviceEnded ? 'Choose station' : compactEta
  const eventLabel = `${departureLabel} ${countdown}`
  const localTime = formatClock24(timeOfDay)
  const timeLabel = `Local time ${localTime} ${zoneText}`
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
      data-testid="standby-overlay"
    >
      <StationScene name={nextStop.name} />
      <div className="standby-card">
        <header className="departure-header">
          <h2 className="standby-title">Chill Window <span>Standby</span></h2>
        </header>
        <DepartureBoard
          station={nextStop.name}
          atStation={nextStop.atStation}
          country={currentCountry}
          regionId={currentRegionId}
          timingSlot={
            <div className="departure-line">
              <div role="group" aria-label={eventLabel} title={eventLabel}>
                {countdown === 'HOLD' ? <IconHold size={16} /> : <IconNextStop size={16} />}
                <strong aria-hidden="true"><JourneyValue value={countdown} /></strong>
              </div>
              <div role="group" aria-label={timeLabel} title={timeLabel}>
                <IconClock size={16} />
                <strong ref={clock} aria-hidden="true"><JourneyValue value={localTime} /></strong>
              </div>
            </div>
          }
          primary="Resume"
          onContinue={onResume}
          onChooseStation={onChooseStation}
          audio={
            <button type="button" className="solari-block departure-audio" data-testid="standby-audio-toggle"
              aria-pressed={backgroundAudioEnabled} aria-label={audioAria} title={audioAria} onClick={onToggleBackgroundAudio}>
              {audible ? <IconAudio size={18} /> : <IconAudioMuted size={18} />}
            </button>
          }
        />
      </div>
    </div>
  )
}
