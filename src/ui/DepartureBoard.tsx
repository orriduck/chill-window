import { lazy, Suspense } from 'react'
const TrainPicker = lazy(() => import('./TrainPicker').then(m => ({ default: m.TrainPicker })))
import type { RegionId } from '../world/regions/RegionSpec'
import { PlaceLine } from './PlacePanel'
import { getRegionSpec } from '../world/regions/RegionRegistry'
import { JourneyCarousel } from './JourneyCarousel'
import { IconNextStop, IconRouteAtlas, Svg } from './HudIcons'
import { LoadingCell } from './LoadingCell'
import { useWidthEase } from './useWidthEase'

export interface DepartureBoardProps {
  station: string
  atStation: boolean
  country: string
  regionId: RegionId
  timingSlot?: React.ReactNode
}

interface DepartureActions {
  primary: string
  onContinue: () => void
  onChooseStation?: () => void
  audio?: React.ReactNode
  loading?: number
}

export function DepartureBoard({
  station, atStation, country, regionId, timingSlot, primary, onContinue, onChooseStation, audio, loading
}: DepartureBoardProps & DepartureActions) {
  const choice = useWidthEase<HTMLDivElement>(loading === undefined ? 'choice' : 'loading')
  const hasTiming = Boolean(timingSlot)
  const canChooseTrain = !hasTiming && loading === undefined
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
          {timingSlot}
        </div>
        {canChooseTrain && <Suspense fallback={<div className="train-picker" />}><TrainPicker /></Suspense>}
        <div className="entry-choice" ref={choice}>
          {loading !== undefined ? (
            <LoadingCell label="Preparing your ride" name="Loading progress" progress={loading} />
          ) : <>
          <button type="button" className="solari-block entry-btn-primary"
            data-entry-action={hasTiming ? undefined : 'continue'} data-testid={hasTiming ? 'standby-resume' : undefined}
            data-dialog-initial-focus={hasTiming ? true : undefined} autoFocus={!hasTiming}
            aria-label={hasTiming ? 'Resume view' : undefined} onClick={onContinue}>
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
