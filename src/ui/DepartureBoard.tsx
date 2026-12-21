import type { RegionId } from '../world/regions/RegionSpec'
import { FlipValue } from './FlipValue'
import { JourneyValue } from './JourneyValue'
import { PlaceLine } from './PlacePanel'
import { formatClock24 } from './nordicFormat'

interface DepartureBoardProps {
  station: string
  atStation: boolean
  event: string
  countdown: string
  country: string
  regionId: RegionId
  timeOfDay: number
  zone: string
}

export function DepartureBoard({
  station, atStation, event, countdown, country, regionId, timeOfDay, zone
}: DepartureBoardProps) {
  return (
    <div className="departure-board" role="group" aria-label="Journey status">
      <div className="departure-location">
        <span className="departure-phase">{atStation ? 'At platform' : 'Next station'}</span>
        <FlipValue className="departure-name" flipKey={station}>{station}</FlipValue>
      </div>
      <div className="departure-line">
        <div className="departure-event">
          <span>{event}</span>
          <strong><JourneyValue value={countdown} /></strong>
        </div>
        <div>
          <span>Local time</span>
          <strong><JourneyValue value={formatClock24(timeOfDay)} /><small><JourneyValue value={zone || 'UTC'} /></small></strong>
        </div>
        <div className="departure-region">
          <span>Region</span>
          <PlaceLine country={country} regionId={regionId} />
        </div>
      </div>
    </div>
  )
}
