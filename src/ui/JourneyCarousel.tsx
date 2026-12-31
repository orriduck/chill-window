import { useEffect, useRef, useState } from 'react'
import { GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { countryPlate } from './PlacePanel'
import { FlipValue } from './FlipValue'
import { useSignWidth } from './useSignWidth'
import { resolveRegionParts } from './regionLabel'

const stationCountries = new Map(GLOBAL_STATIONS.map(({ name, country }) => [name, country]))

/** The place sign turns between station and region every 10 s; a click turns it at once and starts the 10 s again. */
export const JOURNEY_CAROUSEL_MS = 10_000

/** Crossing into another country or region interrupts the sign for 10 s, then the turns resume. */
export const JOURNEY_CROSSING_MS = 10_000

export function JourneyCarousel({ station, atStation, region, country }: {
  station: string
  atStation: boolean
  region: string
  country: string
}) {
  const [showRegion, setShowRegion] = useState(false)
  const [crossing, setCrossing] = useState(false)
  const placeKey = `${region}|${country}`
  const lastPlace = useRef(placeKey)
  useEffect(() => {
    if (lastPlace.current === placeKey) return
    lastPlace.current = placeKey
    setCrossing(true)
  }, [placeKey])
  useEffect(() => {
    const timer = crossing
      ? window.setTimeout(() => setCrossing(false), JOURNEY_CROSSING_MS)
      : window.setTimeout(() => setShowRegion(value => !value), JOURNEY_CAROUSEL_MS)
    return () => window.clearTimeout(timer)
  }, [showRegion, crossing, placeKey])
  const face = crossing ? 'crossing' : showRegion ? 'region' : 'station'
  const isRegionFace = crossing || showRegion
  const regionParts = resolveRegionParts({ station, region, country, atStation })
  const regionLabel = regionParts.join(' / ')
  const stationNation = countryPlate(stationCountries.get(station) ?? country).name
  const hasStationNation = Boolean(stationNation && stationNation !== station)
  const label = isRegionFace
    ? regionLabel
    : hasStationNation
      ? `${station}, ${stationNation}`
      : station
  const next = face === 'station' && !atStation
  const reading = crossing ? `Entering ${label}` : next ? `Next station ${label}` : label

  const { sign, sizer } = useSignWidth(reading)
  const text = isRegionFace ? (
    <>
      {crossing && <span className="journey-next">Entering</span>}
      {regionParts.map((part, idx) => (
        <span key={`${idx}:${part}`} className={idx === regionParts.length - 1 && regionParts.length > 1 ? 'journey-country' : undefined}>
          {idx > 0 && <span className="journey-sep"> / </span>}
          {part}
        </span>
      ))}
    </>
  ) : (
    <>
      {next && <span className="journey-next">Next</span>}
      {station}
      {hasStationNation && <> <span className="journey-country journey-station-country">{stationNation}</span></>}
    </>
  )

  return (
    <button
      type="button"
      ref={sign}
      className="journey-carousel"
      data-face={face}
      aria-label={`${reading}. Show ${showRegion === crossing ? 'region' : 'station'}`}
      onClick={() => crossing ? setCrossing(false) : setShowRegion(value => !value)}
    >
      <FlipValue flipKey={`${face}:${reading}`} className="journey-carousel-name" fade>
        {text}
      </FlipValue>
      <span ref={sizer} className="journey-sizer" aria-hidden="true">{text}</span>
    </button>
  )
}
