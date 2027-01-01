import { finishSteps, type Steps } from '../../core/slicedWork'
import { GLOBAL_STATIONS, getStationStopS } from '../GlobalRailNetwork'
import { clearOfTracks } from '../stations/stationKits'
import { legHousesNear } from '../stations/houseFootprints'
import { openPlace, type CatenaryLine, type CatenarySite } from './catenaryMast'

/**
 * Overhead line on beams across all tracks, on the Northeast Corridor only. Sources and coverage: docs/research/trackside-by-country.md.
 * `lattice`: the riveted structures of the New Haven Railroad (1907 to 1914), every 300 ft from the Hell Gate line to New Haven.
 * `portal`: the steel portals of the electrification of 1996 to 2000, where the map has them between New Haven and Westerly.
 */
export type BeamStyle = 'lattice' | 'portal'
export interface BeamSite extends CatenarySite { style: BeamStyle; /** Metres right of the first track. */ legs: readonly [number, number] }

/** The New Haven structures start where the Hell Gate line leaves the yards of Queens. */
const LATTICE_FROM_M = 6_000
const LATTICE_PITCH_M = 90
const PORTAL_PITCH_M = 60
const PHASE_M = 15
/** Metres east of the New Haven stop. */
const PORTALS: readonly (readonly [number, number])[] = [
  [79_192, 79_503], [80_382, 80_837], [81_149, 81_520], [81_786, 82_196], [82_574, 82_755], [84_112, 88_837], [89_093, 90_082], [111_315, 111_348], [111_763, 113_023]
]
const LEG_M = 3.5
const LEG_CLEAR_M = 2.7

const stopOf = (id: string): number => getStationStopS(GLOBAL_STATIONS.findIndex((st) => st.id === id) + 1)
let stops: readonly [number, number] | null = null

export function beamStyleAt(s: number): BeamStyle | null {
  stops ??= [stopOf('new-york-penn'), stopOf('new-haven-union')]
  if (s < stops[0] + LATTICE_FROM_M) return null
  if (s < stops[1]) return 'lattice'
  return PORTALS.some(([a, b]) => s >= stops![1] + a - PORTAL_PITCH_M / 2 && s <= stops![1] + b + PORTAL_PITCH_M / 2) ? 'portal' : null
}

function beamAt(line: CatenaryLine, s: number, style: BeamStyle): BeamSite | null {
  const place = openPlace(line, s)
  if (!place || place.smp.viaductFactor > 0.1) return null
  const legs = [clearOfTracks(s, -LEG_M, LEG_CLEAR_M), clearOfTracks(s, (place.right ?? 0) + LEG_M, LEG_CLEAR_M)]
  if (legs[0] === null || legs[1] === null) return null
  const { worldPos, flatRight } = place.smp
  if (legs.some((lat) => legHousesNear(s, s)?.near(worldPos.x + flatRight.x * lat!, worldPos.z + flatRight.z * lat!, 0.8))) return null
  return { ...place, style, legs: [legs[0], legs[1]] }
}

/** Places of the beams in [minS, maxS], in order. */
export const beamSites = (line: CatenaryLine, minS: number, maxS: number): BeamSite[] => finishSteps(beamSiteSteps(line, minS, maxS))

export function* beamSiteSteps(line: CatenaryLine, minS: number, maxS: number): Steps<BeamSite[]> {
  const out: BeamSite[] = []
  if (!beamStyleAt(minS) && !beamStyleAt(maxS) && !beamStyleAt((minS + maxS) / 2)) return out
  for (const [style, pitch] of [['lattice', LATTICE_PITCH_M], ['portal', PORTAL_PITCH_M]] as const) {
    for (let s = Math.ceil((minS - PHASE_M) / pitch) * pitch + PHASE_M; s <= maxS; s += pitch) {
      const site = beamStyleAt(s) === style ? beamAt(line, s, style) : null
      yield
      if (site) out.push(site)
    }
  }
  return out.sort((a, b) => a.s - b.s)
}
