import { GLOBAL_LEGS, GLOBAL_STATIONS, haversineDistanceKm } from '../world/GlobalRailNetwork'
import { getRegionSpec } from '../world/regions/RegionRegistry'
import { useTrainStore } from '../store/trainStore'
import sites from '../world/boston/portland/sites.json'
import { countryPlate } from './PlacePanel'

interface Place { locality: string; subdivision: string; latDeg: number; lonDeg: number }

/** Verified administrative units (county/city + state/province) of the open stations. */
export const STATION_ADMIN_BY_ID: Readonly<Record<string, { locality: string; subdivision: string }>> = {
  'zurich-hb': { locality: 'Zürich', subdivision: 'Zürich' },
  sargans: { locality: 'Sargans', subdivision: 'St. Gallen' },
  'innsbruck-hbf': { locality: 'Innsbruck', subdivision: 'Tyrol' },
  'salzburg-hbf': { locality: 'Salzburg', subdivision: 'Salzburg' },
  'denver-union': { locality: 'Denver', subdivision: 'Colorado' },
  'fort-morgan': { locality: 'Morgan County', subdivision: 'Colorado' },
  mccook: { locality: 'Red Willow County', subdivision: 'Nebraska' },
  'hastings-ne': { locality: 'Adams County', subdivision: 'Nebraska' },
  'lincoln-ne': { locality: 'Lincoln', subdivision: 'Nebraska' },
  omaha: { locality: 'Omaha', subdivision: 'Nebraska' },
  osceola: { locality: 'Clarke County', subdivision: 'Iowa' },
  galesburg: { locality: 'Knox County', subdivision: 'Illinois' },
  'chicago-union': { locality: 'Chicago', subdivision: 'Illinois' },
  'south-bend': { locality: 'South Bend', subdivision: 'Indiana' },
  toledo: { locality: 'Toledo', subdivision: 'Ohio' },
  cleveland: { locality: 'Cleveland', subdivision: 'Ohio' },
  erie: { locality: 'Erie', subdivision: 'Pennsylvania' },
  'buffalo-depew': { locality: 'Erie County', subdivision: 'New York' },
  rochester: { locality: 'Rochester', subdivision: 'New York' },
  syracuse: { locality: 'Syracuse', subdivision: 'New York' },
  'albany-rensselaer': { locality: 'Rensselaer County', subdivision: 'New York' },
  poughkeepsie: { locality: 'Poughkeepsie', subdivision: 'New York' },
  'new-york-penn': { locality: 'Manhattan', subdivision: 'New York' },
  'new-haven-union': { locality: 'New Haven', subdivision: 'Connecticut' },
  providence: { locality: 'Providence', subdivision: 'Rhode Island' },
  'boston-south': { locality: 'Boston', subdivision: 'Massachusetts' },
  'portland-me': { locality: 'Portland', subdivision: 'Maine' },
  freeport: { locality: 'Cumberland County', subdivision: 'Maine' },
  brunswick: { locality: 'Cumberland County', subdivision: 'Maine' },
  'waterville-me': { locality: 'Kennebec County', subdivision: 'Maine' },
  'jackman-me': { locality: 'Somerset County', subdivision: 'Maine' },
  'saint-georges-qc': { locality: 'Beauce-Sartigan', subdivision: 'Quebec' },
  'quebec-city': { locality: 'Québec City', subdivision: 'Quebec' },
  'la-malbaie': { locality: 'Charlevoix-Est', subdivision: 'Quebec' }
}

/** Towns on the way from Boston to Portland, in the order of the ride. A string is a stop of `sites.json`. */
const PORTLAND_TOWNS: readonly [locality: string, subdivision: string, at: string | [lat: number, lon: number]][] = [
  ['Boston', 'Massachusetts', 'Back Bay 7'],
  ['Boston', 'Massachusetts', 'Lansdowne'],
  ['Boston', 'Massachusetts', [42.3528, -71.1152]],
  ['Cambridge', 'Massachusetts', [42.3563, -71.1036]],
  ['Cambridge', 'Massachusetts', [42.3645, -71.0901]],
  ['Somerville', 'Massachusetts', [42.3775, -71.0773]],
  ['Malden', 'Massachusetts', 'Malden Center'],
  ['Melrose', 'Massachusetts', 'Wyoming Hill'],
  ['Melrose', 'Massachusetts', 'Melrose/Cedar Park'],
  ['Melrose', 'Massachusetts', 'Melrose Highlands'],
  ['Wakefield', 'Massachusetts', 'Greenwood'],
  ['Wakefield', 'Massachusetts', 'Wakefield'],
  ['Reading', 'Massachusetts', 'Reading'],
  ['Wilmington', 'Massachusetts', 'North Wilmington'],
  ['Andover', 'Massachusetts', 'Ballardvale'],
  ['Andover', 'Massachusetts', 'Andover'],
  ['Lawrence', 'Massachusetts', 'Lawrence'],
  ['Haverhill', 'Massachusetts', 'Bradford'],
  ['Haverhill', 'Massachusetts', 'Haverhill'],
  ['Exeter', 'New Hampshire', 'Exeter'],
  ['Durham', 'New Hampshire', 'Durham-UNH'],
  ['Dover', 'New Hampshire', 'Dover'],
  ['Wells', 'Maine', 'Wells'],
  ['Saco', 'Maine', 'Saco'],
  ['Old Orchard Beach', 'Maine', 'Old Orchard Beach']
]

/** Within this distance of a known point the train is in that town. */
const TOWN_REACH_M = 1_500

const stationPlaces = GLOBAL_STATIONS.map((st): Place | null => {
  const admin = STATION_ADMIN_BY_ID[st.id]
  return admin ? { ...admin, latDeg: st.latDeg, lonDeg: st.lonDeg } : null
})
const portlandPlaces = PORTLAND_TOWNS.map(([locality, subdivision, at]): Place => {
  const [latDeg, lonDeg] = typeof at === 'string' ? (({ lat, lon }) => [lat, lon])(sites.find((s) => s.name === at)!) : at
  return { locality, subdivision, latDeg, lonDeg }
})
const legPlaces = GLOBAL_LEGS.map((leg) => {
  const [from, to] = [stationPlaces[leg.fromStationIndex], stationPlaces[leg.toStationIndex]]
  return from && to ? [from, ...(leg.fromStationId === 'boston-south' ? portlandPlaces : []), to] : []
})

type Point = Pick<Place, 'latDeg' | 'lonDeg'>
const apartM = (a: Point, b: Point) => 1_000 * haversineDistanceKm(a.latDeg, a.lonDeg, b.latDeg, b.lonDeg)

export interface TrainPosition extends Point { legIndex: number; region: string; country: string }

/**
 * Where the train is, as exactly as the data tells: town, state and country near a known point, state and country
 * between two known points of one state, else the region and country.
 */
export function placeParts({ legIndex, region, country, ...here }: TrainPosition): string[] {
  const nation = countryPlate(country).name
  const places = legPlaces[legIndex] ?? []
  const nearest = [...places].sort((a, b) => apartM(here, a) - apartM(here, b))[0]
  if (nearest && apartM(here, nearest) <= TOWN_REACH_M) return distinct([nearest.locality, nearest.subdivision, nation])
  const detour = (i: number) => apartM(here, places[i - 1]) + apartM(here, places[i]) - apartM(places[i - 1], places[i])
  let k = 1
  for (let i = 2; i < places.length; i++) if (detour(i) < detour(k)) k = i
  const [before, after] = [places[k - 1], places[k]]
  return distinct([before && before.subdivision === after?.subdivision ? before.subdivision : region, nation])
}

const distinct = (parts: string[]) => [...new Set(parts.filter(Boolean))]

/** Live place of the train. The joined text keeps the sign still until the place changes. */
export function useCurrentPlace(): { label: string; nation: string } {
  const label = useTrainStore((s) => placeParts({
    latDeg: s.latitudeDeg, lonDeg: s.longitudeDeg, legIndex: s.currentLegIndex,
    region: getRegionSpec(s.currentRegionId)?.name ?? s.currentRegionId, country: s.currentCountry
  }).join(', '))
  const nation = useTrainStore((s) => countryPlate(s.currentCountry).name)
  return { label, nation }
}
