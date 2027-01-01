import type { TravelDirection } from '../core/travelDirection'
import { stationDirections } from '../core/travelDirection'
import './StationDirectionPicker.css'

export function StationDirectionPicker({ stationIndex, heading, onChange }: {
  stationIndex: number
  heading: TravelDirection
  onChange: (heading: TravelDirection) => void
}) {
  const ways = stationDirections(stationIndex)
  return (
    <div className="station-directions" role="group" aria-label="Travel direction">
      {ways.map(way => (
        <button key={way.heading} type="button" className="station-direction" data-direction={way.heading}
          aria-pressed={heading === way.heading} onClick={() => onChange(way.heading)}>
          <span className="station-direction-lead">Toward</span>
          <span className="station-direction-stop"><span aria-hidden="true">→ </span>{way.station.name}</span>
        </button>
      ))}
    </div>
  )
}
