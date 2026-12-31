import React from 'react'
import { useTrainStore } from '../store/trainStore'
import { LEG_WAIT_COUNT_SEC } from '../stations/StationMotion'
import type { ActiveDrawer, CameraMode, CarriageId, StationPhase, WeatherPreset } from '../store/trainStore'
import { getRadioChannelShortLabel, type RadioChannelId } from '../audio/radioChannels'
import { JourneyCarousel } from './JourneyCarousel'
import { SelectedShape } from './SelectedShape'
import { isNight, SolariBlock, TimeBlock, WeatherBlock } from './SolariBlock'
import { DebugJourneyReadout } from './DebugJourneyReadout'
import { formatSolariEta } from './nordicFormat'
import {
  IconAudio,
  IconAudioMuted,
  IconCabinMenu,
  IconExteriorTrain,
  IconHold,
  IconNextStop,
  IconSpeedGauge,
  IconWindowView
} from './HudIcons'

export function resolveSpeedFlipKey(speedKmh: number): string {
  return String(Math.max(0, Math.round(speedKmh)))
}

export interface SolariBarProps {
  timeOfDay: number
  localZoneLabel: string
  daylightFactor: number
  weather: WeatherPreset
  temperatureC: number
  stationPhase: StationPhase
  serviceEnded?: boolean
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
  stationPhase,
  serviceEnded,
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
  const night = isNight(daylightFactor)

  const nextStopFull = formatSolariEta({
    phase: stationPhase,
    hold: stationHold,
    dwellRemainingSec,
    nextStationName,
    nextStationDistanceM,
    nextStationEtaSec,
    currentStationName
  })
  const minutes = /^ETA (<?\d+)m$/.exec(nextStopFull.eta)
  const departureHeld = stationPhase === 'dwelling' && stationHold
  const waitsForLeg = useTrainStore((s) => s.legLoadingPercent !== null) && !departureHeld && dwellRemainingSec <= LEG_WAIT_COUNT_SEC

  const displaySpeed = Math.max(0, Math.round(speedKmh))
  const viewModeLabel = cameraMode === 'exterior' ? 'Exterior' : 'Window'
  const ViewIcon = cameraMode === 'exterior' ? IconExteriorTrain : IconWindowView

  const audioStateText = audioMuted
    ? 'Off'
    : radioChannel
      ? getRadioChannelShortLabel(radioChannel)
      : 'On'
  const AudioIcon = audioMuted ? IconAudioMuted : IconAudio

  const CARRIAGE_NUMBERS: Record<CarriageId, string> = {
  deluxe: 'Car 01',
  sleeper: 'Car 02',
  couchette: 'Car 03',
  quiet: 'Car 04',
  bistro: 'Car 05',
  lounge: 'Car 06',
  second: 'Car 07',
  family: 'Car 08'
}
  const optionsDetail = debugMode ? 'Debug' : CARRIAGE_NUMBERS[activeCarriage] ?? 'Car 01'

  return (
    <div className={`solari-bar-anchor${debugMode ? ' is-debug' : ''}`} data-light={night ? 'night' : 'day'}>
      {popoverSlot}

      <div className="solari-bar" role="region" aria-label="Journey Instrument Bar" data-testid="solari-bar">
        {debugMode && <DebugJourneyReadout />}
        <div className="journey-sign">
          <JourneyCarousel station={nextStopFull.name} atStation={nextStopFull.atStation} />
          <SolariBlock
            id="next-station"
            flipKey={nextStopFull.name}
            iconKey={departureHeld ? 'hold' : 'next'}
            icon={departureHeld ? <IconHold size={17} /> : <IconNextStop size={17} />}
            compactValue={serviceEnded ? 'Transfer' : minutes ? `ETA ${minutes[1]}` : waitsForLeg ? 'Loading' : nextStopFull.eta}
            unit={minutes ? 'min' : undefined}
            className={departureHeld ? 'is-held' : nextStopFull.atStation ? 'is-departure' : 'is-arrival'}
            interactive
            active={activeDrawer === 'route'}
            ariaLabel={
              nextStopFull.atStation
                ? `At ${nextStopFull.name}, ${serviceEnded ? 'end of route' : nextStopFull.eta}. Open Itinerary`
                : `Next station ${nextStopFull.name}, ${nextStopFull.eta}. Open Itinerary`
            }
            ariaExpanded={activeDrawer === 'route'}
            onClick={() => onToggleDrawer('route')}
          />
        </div>

        <div className="wayfind-pill wayfind-pill-telemetry" data-testid="wayfind-pill-telemetry">
          <TimeBlock timeOfDay={timeOfDay} localZoneLabel={localZoneLabel} />
          <WeatherBlock weather={weather} temperatureC={temperatureC} daylightFactor={daylightFactor} />

          <SolariBlock
            id="speed"
            flipKey={resolveSpeedFlipKey(displaySpeed)}
            icon={<IconSpeedGauge size={17} />}
            compactValue={displaySpeed}
            unit="km/h"
            expandLabel={`${Math.round(displaySpeed / 1.609344)} mph`}
            ariaLabel={`Speed ${displaySpeed} km/h`}
          />
        </div>

        <div className="wayfind-pill wayfind-pill-controls" data-testid="wayfind-pill-controls">
          <SelectedShape value={activeDrawer === 'sound' ? 'audio' : activeDrawer === 'menu' ? 'options' : activeDrawer === 'view' ? 'view' : null} />
          <SolariBlock
            id="view"
            flipKey={`view|${cameraMode}`}
            iconKey={cameraMode}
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
            iconKey={audioMuted ? 'muted' : 'on'}
            icon={<AudioIcon size={18} />}
            expandLabel={`Audio · ${audioStateText}`}
            interactive
            active={activeDrawer === 'sound'}
            ariaLabel={audioMuted ? 'Sound (Off)' : 'Sound (Active)'}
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
