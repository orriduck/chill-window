import React, { useRef } from 'react'
import type { StationPhase } from '../store/trainStore'
import type { RegionId } from '../world/regions/RegionSpec'
import { DepartureBoard } from './DepartureBoard'
import { formatCompactEta, formatSolariEta } from './nordicFormat'
import { StationScene } from './StationScene'
import { useDialogFocus } from './useDialogFocus'
import { IconAudio, IconAudioMuted } from './HudIcons'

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
          timing={{ event: departureLabel, countdown: serviceEnded ? 'Choose station' : compactEta, timeOfDay, zone: localZoneLabel }}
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
