import { GLOBAL_LOOP_LENGTH_M, GLOBAL_STATIONS, GLOBAL_STATION_COUNT, getLegAtDistance, getStationStopS } from './GlobalRailNetwork'

/**
 * The finished stations, one list for each section of the route, in travel order. The train runs to and fro inside a
 * section. To open a station, add its id: it must follow or precede a station that is already in the list.
 * The Northeast Corridor starts at Penn and turns at the last open station.
 */
export const OPEN_SECTIONS: readonly (readonly string[])[] = [
  ['zurich-hb', 'sargans', 'innsbruck-hbf', 'salzburg-hbf'],
  ['denver-union', 'fort-morgan', 'mccook', 'hastings-ne', 'lincoln-ne', 'omaha', 'osceola', 'galesburg', 'chicago-union', 'south-bend', 'toledo', 'cleveland', 'erie', 'buffalo-depew', 'rochester', 'syracuse', 'albany-rensselaer', 'poughkeepsie', 'new-york-penn', 'new-haven-union', 'providence', 'boston-south', 'portland-me', 'freeport', 'brunswick', 'waterville-me', 'jackman-me', 'saint-georges-qc', 'quebec-city', 'la-malbaie', 'tadoussac', 'baie-comeau', 'port-cartier', 'sept-iles', 'oreway', 'emeril-junction', 'menihek', 'schefferville', 'kuujjuaq', 'kangirsuk', 'quaqtaq-portal', 'kimmirut', 'iqaluit', 'pangnirtung', 'qikiqtarjuaq', 'sisimiut', 'kangerlussuaq', 'maniitsoq', 'nuuk-greenland', 'paamiut', 'qaqortoq', 'prins-christian-sund', 'skjoldungen-halt', 'tasiilaq', 'reykjavik', 'hofn', 'torshavn', 'lerwick', 'thurso']
]

/** `?stations=all` opens every station and lets the train go round the world, for work on the closed ones. */
const everyStation = typeof location !== 'undefined' && new URLSearchParams(location.search).get('stations') === 'all'
const open = new Set(OPEN_SECTIONS.flat().map((id) => GLOBAL_STATIONS.findIndex((st) => st.id === id)))
const inLap = (index: number) => ((index % GLOBAL_STATION_COUNT) + GLOBAL_STATION_COUNT) % GLOBAL_STATION_COUNT

export const OPEN_STATION_COUNT = everyStation ? GLOBAL_STATION_COUNT : open.size

export function isStationOpen(stationIndex: number): boolean {
  return everyStation || open.has(inLap(stationIndex))
}

/** The way out of a station: a train at the end of its section goes back. */
export function headingFrom(stationIndex: number, heading: 1 | -1): 1 | -1 {
  if (everyStation || !open.has(inLap(stationIndex)) || open.has(inLap(stationIndex + heading))) return heading
  return open.has(inLap(stationIndex - heading)) ? (-heading as 1 | -1) : heading
}

/** On the Northeast Corridor car 10 sets out in front: the rider's window then shows the platform at most stops. */
export function setsOutTailFirst(s: number): boolean {
  const id = GLOBAL_STATIONS[getLegAtDistance(sectionStartS(s) + 1).leg.index].id
  return id === 'denver-union' || id === 'fort-morgan' || id === 'mccook' || id === 'hastings-ne' || id === 'lincoln-ne' || id === 'omaha' || id === 'osceola' || id === 'galesburg' || id === 'chicago-union' || id === 'south-bend' || id === 'toledo' || id === 'cleveland' || id === 'erie' || id === 'buffalo-depew' || id === 'rochester' || id === 'syracuse' || id === 'albany-rensselaer' || id === 'poughkeepsie' || id === 'new-york-penn'
}

/** Where the open section around `s` starts, or 0 outside the sections. */
export function sectionStartS(s: number): number {
  const { leg, lap } = getLegAtDistance(s + 1)
  if (everyStation || !open.has(leg.index)) return 0
  let first = leg.index
  while (open.has(first - 1)) first--
  return lap * GLOBAL_LOOP_LENGTH_M + getStationStopS(first + 1)
}

/** The stations still to come from here to the end of the section, this one first. Null outside the sections. */
export function sectionAhead(stationIndex: number, heading: 1 | -1): number[] | null {
  if (everyStation || !open.has(inLap(stationIndex))) return null
  const way: number[] = []
  for (let i = inLap(stationIndex); open.has(i) && !way.includes(i); i = inLap(i + heading)) way.push(i)
  return way
}

const PLATFORM_M = 26

/** False where a saved ride stands at, or runs to, a closed station. */
export function isRideOpen(s: number): boolean {
  const { leg, localS } = getLegAtDistance(s)
  return isStationOpen(leg.fromStationIndex) && (isStationOpen(leg.toStationIndex) || localS < PLATFORM_M)
}
