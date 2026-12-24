import { lazy, Suspense } from 'react'
const TrainPicker = lazy(() => import('./TrainPicker').then(m => ({ default: m.TrainPicker })))
import type { RegionId } from '../world/regions/RegionSpec'
import { useReadingChange } from './FlipValue'
import { JourneyValue } from './JourneyValue'
import { PlaceLine } from './PlacePanel'
import { getRegionSpec } from '../world/regions/RegionRegistry'
import { JourneyCarousel } from './SolariBar'
import { IconClock, IconHold, IconNextStop, IconRouteAtlas, Svg } from './HudIcons'
import { formatClock24 } from './nordicFormat'
import { LoadingCell } from './LoadingCell'
import { useWidthEase } from './useWidthEase'

export interface DepartureBoardProps {
  station: string
  atStation: boolean
  country: string
  regionId: RegionId
  timing?: { event: string; countdown: string; timeOfDay: number; zone: string }
}

interface DepartureActions {
  primary: string
  onContinue: () => void
  onChooseStation?: () => void
  audio?: React.ReactNode
  loading?: number
}

export function DepartureBoard({
  station, atStation, country, regionId, timing, primary, onContinue, onChooseStation, audio, loading
}: DepartureBoardProps & DepartureActions) {
  const choice = useWidthEase<HTMLDivElement>(loading === undefined ? 'choice' : 'loading')
  const zoneText = timing?.zone || 'UTC'
  const clock = useReadingChange<HTMLElement>(zoneText)
  const localTime = timing ? formatClock24(timing.timeOfDay) : ''
  const timeLabel = `Local time ${localTime} ${zoneText}`
  const eventLabel = timing ? `${timing.event} ${timing.countdown}` : ''
  const canChooseTrain = !timing && loading === undefined
  const region = getRegionSpec(regionId)?.name ?? regionId
  const phase = atStation ? 'At platform' : 'Next station'
  return (
    <div className="solari-bar-anchor departure-anchor" data-light="day">
      <div className="solari-bar departure-board" role="group" aria-label={`${phase} · ${station}`}>
        <div className="journey-sign departure-sign">
          <div className="departure-name">
            <JourneyCarousel key={station} station={station} atStation={atStation}
              region={region} country={country} />
            {canChooseTrain && (
              <span className="departure-short" aria-hidden="true">
                <span data-long={station.length > 20 || undefined}>{station}</span>
                <span>{region}</span>
              </span>
            )}
          </div>
          <span className="journey-value-announcement">
            Current location <PlaceLine country={country} regionId={regionId} />
          </span>
          {timing && (
            <div className="departure-line">
              <div role="group" aria-label={eventLabel} title={eventLabel}>
                {timing.countdown === 'HOLD' ? <IconHold size={16} /> : <IconNextStop size={16} />}
                <strong aria-hidden="true"><JourneyValue value={timing.countdown} /></strong>
              </div>
              <div role="group" aria-label={timeLabel} title={timeLabel}>
                <IconClock size={16} />
                <strong ref={clock} aria-hidden="true"><JourneyValue value={localTime} /></strong>
              </div>
            </div>
          )}
        </div>
        {canChooseTrain && <Suspense fallback={<div className="train-picker" />}><TrainPicker /></Suspense>}
        <div className="entry-choice" ref={choice}>
          {loading !== undefined ? (
            <LoadingCell label="Preparing your ride" name="Loading progress" progress={loading} />
          ) : <>
          <button type="button" className="solari-block entry-btn-primary"
            data-entry-action={timing ? undefined : 'continue'} data-testid={timing ? 'standby-resume' : undefined}
            data-dialog-initial-focus={timing ? true : undefined} autoFocus={!timing}
            aria-label={timing ? 'Resume view' : undefined} onClick={onContinue}>
            {primary}<IconNextStop size={17} />
          </button>
          {audio}
          {onChooseStation && (
            <button type="button" className="solari-block entry-picker" data-entry-action="choose-station"
              onClick={onChooseStation} aria-label="Choose a station">
              <IconRouteAtlas size={17} /><span>Stations</span>
            </button>
          )}
          <a className="solari-block entry-about" href="/about" title="About & Licenses" aria-label="About & Licenses">
            <Svg size={16}><circle cx="10" cy="10" r="8" /><path d="M10 9v5M10 6v.3" /></Svg>
          </a>
          </>}
        </div>
      </div>
    </div>
  )
}
