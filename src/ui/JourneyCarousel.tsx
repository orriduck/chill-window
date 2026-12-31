import { useEffect, useRef, useState } from 'react'
import { GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { countryPlate } from './PlacePanel'
import { FlipValue } from './FlipValue'
import { useSignWidth } from './useSignWidth'
import { useCurrentPlace } from './currentPlace'

const stationCountries = new Map(GLOBAL_STATIONS.map(({ name, country }) => [name, country]))

/** The sign turns between the station and the place of the train every 10 s; a click turns it at once and starts the 10 s again. */
export const JOURNEY_CAROUSEL_MS = 10_000

/** Crossing into another country interrupts the sign for 10 s, then the turns resume. */
export const JOURNEY_CROSSING_MS = 10_000

export function JourneyCarousel({ station, atStation }: { station: string; atStation: boolean }) {
  const { label: place, nation } = useCurrentPlace()
  const [showPlace, setShowPlace] = useState(false)
  const [crossing, setCrossing] = useState(false)
  const lastNation = useRef(nation)
  useEffect(() => {
    if (lastNation.current === nation) return
    lastNation.current = nation
    setCrossing(true)
  }, [nation])
  useEffect(() => {
    const timer = crossing
      ? window.setTimeout(() => setCrossing(false), JOURNEY_CROSSING_MS)
      : window.setTimeout(() => setShowPlace(value => !value), JOURNEY_CAROUSEL_MS)
    return () => window.clearTimeout(timer)
  }, [showPlace, crossing, nation])

  const face = crossing ? 'crossing' : showPlace ? 'region' : 'station'
  const stationCountry = stationCountries.get(station)
  const stationNation = stationCountry ? countryPlate(stationCountry).name : nation
  const label = face === 'station' ? [...new Set([station, stationNation].filter(Boolean))].join(', ') : place
  const next = face === 'station' && !atStation
  const reading = crossing ? `Entering ${label}` : next ? `Next station ${label}` : label
  const lead = crossing ? 'Entering' : next ? 'Next' : null
  const { sign, sizer } = useSignWidth<HTMLButtonElement>(reading)
  const text = <>{lead && <span className="journey-next">{lead}</span>}{label}</>

  return (
    <button
      type="button"
      ref={sign}
      className="journey-carousel"
      data-face={face}
      aria-label={`${reading}. Show ${showPlace === crossing ? 'current location' : 'station'}`}
      onClick={() => crossing ? setCrossing(false) : setShowPlace(value => !value)}
    >
      <FlipValue flipKey={`${face}:${reading}`} className="journey-carousel-name" fade>{text}</FlipValue>
      <span ref={sizer} className="journey-sizer" aria-hidden="true">{text}</span>
    </button>
  )
}
