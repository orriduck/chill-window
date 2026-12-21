import type { RegionId } from '../world/regions/RegionSpec'
import { FlipValue, useReadingChange } from './FlipValue'
import { JourneyValue } from './JourneyValue'
import { PlaceLine } from './PlacePanel'
import { formatClock24 } from './nordicFormat'

interface DepartureBoardProps {
  station: string
  atStation: boolean
  country: string
  regionId: RegionId
  timing?: { event: string; countdown: string; timeOfDay: number; zone: string }
}

export function DepartureBoard({
  station, atStation, country, regionId, timing
}: DepartureBoardProps) {
  const zoneText = timing?.zone || 'UTC'
  const clock = useReadingChange<HTMLElement>(zoneText)
  return (
    <div className="departure-board" role="group" aria-label={atStation ? `At platform · ${station}` : `Next station · ${station}`}>
      {atStation ? (
        <PlaceLine country={country} regionId={regionId} />
      ) : (
        <span className="departure-phase">Next station</span>
      )}
      <FlipValue className="departure-name" flipKey={station}>{station}</FlipValue>
      {timing && (
        <div className="departure-line">
          <div className="departure-event">
            <span>{timing.event}</span>
            <strong><JourneyValue value={timing.countdown} /></strong>
          </div>
          <div>
            <span>Local time</span>
            <strong ref={clock}>
              <JourneyValue value={formatClock24(timing.timeOfDay)} />
              <small><JourneyValue value={zoneText} /></small>
            </strong>
          </div>
        </div>
      )}
      {!atStation && <PlaceLine country={country} regionId={regionId} />}
    </div>
  )
}
