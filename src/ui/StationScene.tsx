import { useState } from 'react'
import { GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import framing from './art/station-framing.json'
import { DitherBackground } from './DitherBackground'
import { JourneyHorizon } from './JourneyHorizon'

const files = import.meta.glob<string>('./art/stations/*.webp', {
  query: '?url', import: 'default', eager: true
})
const focalPoints: Readonly<Record<string, number>> = framing
const stations = new Map(GLOBAL_STATIONS.map(stop => [stop.name, stop]))

export function stationPortrait(name?: string) {
  const station = name && stations.get(name)
  if (!station) return
  const src = files[`./art/stations/${station.id}.webp`]
  return src ? { id: station.id, src, x: focalPoints[station.id] ?? 50 } : undefined
}

/** Only the visible stop requests an image. A failed image must never block boarding. */
export function StationScene({ name, standby = false, active = false }: {
  name?: string; standby?: boolean; active?: boolean
}) {
  const photo = stationPortrait(name)
  const [decoded, setDecoded] = useState<string>()
  const visible = photo && decoded === photo.src
  return (
    <>
      {!visible && <>
        <DitherBackground active={active} pixelSize={4} variant={standby ? 'standby' : 'start'} />
        <JourneyHorizon />
      </>}
      {photo && (
        <div className="station-scene" data-station={photo.id} data-ready={!!visible} aria-hidden="true">
          <img key={photo.src} src={photo.src} alt="" decoding="async"
            style={{ objectPosition: `${photo.x}% center` }}
            onLoad={() => setDecoded(photo.src)} onError={() => setDecoded(undefined)} />
        </div>
      )}
      {visible && (
        <a href={`/station-photos/#${photo.id}`} className="photo-byline" target="_blank" rel="noopener noreferrer"
          aria-label={`Art credits for ${name} (new tab)`}>Art credits ↗</a>
      )}
    </>
  )
}
