import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { countryPlate } from './PlacePanel'
import { FlipValue } from './FlipValue'
import { useSignWidth } from './useSignWidth'
import { useCurrentPlace } from './currentPlace'

const stationCountries = new Map(GLOBAL_STATIONS.map(({ name, country }) => [name, country]))

/** The entry board turns between station and place every 10 s; a click turns it at once and starts the 10 s again. */
export const JOURNEY_CAROUSEL_MS = 10_000

/** Crossing into another country is announced for 10 s. */
export const JOURNEY_CROSSING_MS = 10_000

function useCrossing(nation: string) {
  const [crossing, setCrossing] = useState(false)
  const last = useRef(nation)
  useEffect(() => {
    if (last.current === nation) return
    last.current = nation
    setCrossing(true)
    const timer = window.setTimeout(() => setCrossing(false), JOURNEY_CROSSING_MS)
    return () => window.clearTimeout(timer)
  }, [nation])
  return crossing
}

function Face({ flipKey, lead, label, sizer }: { flipKey: string; lead: string | null; label: string; sizer: Ref<HTMLSpanElement> }) {
  const text: ReactNode = <>{lead && <span className="journey-next">{lead}</span>}{label}</>
  return (
    <>
      <FlipValue flipKey={flipKey} className="journey-carousel-name" fade>{text}</FlipValue>
      <span ref={sizer} className="journey-sizer" aria-hidden="true">{text}</span>
    </>
  )
}

/** The info bar tells where the train is now. */
export function PlaceSign() {
  const { label, nation } = useCurrentPlace()
  const crossing = useCrossing(nation)
  const reading = crossing ? `Entering ${label}` : label
  const { sign, sizer } = useSignWidth<HTMLDivElement>(reading)
  return (
    <div ref={sign} className="journey-carousel" role="group" aria-label={`Current location ${label}`}>
      <Face flipKey={reading} lead={crossing ? 'Entering' : null} label={label} sizer={sizer} />
    </div>
  )
}

export function JourneyCarousel({ station, atStation, country }: { station: string; atStation: boolean; country: string }) {
  const [showPlace, setShowPlace] = useState(false)
  const { label: place } = useCurrentPlace()
  useEffect(() => {
    const timer = window.setTimeout(() => setShowPlace(value => !value), JOURNEY_CAROUSEL_MS)
    return () => window.clearTimeout(timer)
  }, [showPlace])
  const stationNation = countryPlate(stationCountries.get(station) ?? country).name
  const label = showPlace ? place : [...new Set([station, stationNation].filter(Boolean))].join(', ')
  const next = !showPlace && !atStation
  const reading = next ? `Next station ${label}` : label
  const face = showPlace ? 'region' : 'station'
  const { sign, sizer } = useSignWidth<HTMLButtonElement>(reading)
  return (
    <button
      type="button"
      ref={sign}
      className="journey-carousel"
      data-face={face}
      aria-label={`${reading}. Show ${showPlace ? 'station' : 'current location'}`}
      onClick={() => setShowPlace(value => !value)}
    >
      <Face flipKey={`${face}:${reading}`} lead={next ? 'Next' : null} label={label} sizer={sizer} />
    </button>
  )
}
