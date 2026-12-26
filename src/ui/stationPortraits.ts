import { GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import framing from './art/station-framing.json'

const files = import.meta.glob<string>('./art/stations/*.webp', {
  query: '?url', import: 'default', eager: true
})
const focalPoints: Readonly<Record<string, number>> = framing
const stations = new Map(GLOBAL_STATIONS.map(stop => [stop.name, stop]))

export interface StationPortrait {
  id: string
  src: string
  x: number
}

export function stationPortrait(name?: string): StationPortrait | undefined {
  const station = name && stations.get(name)
  if (!station) return
  const src = files[`./art/stations/${station.id}.webp`]
  return src ? { id: station.id, src, x: focalPoints[station.id] ?? 50 } : undefined
}
