import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { GLOBAL_LEGS, GLOBAL_STATIONS, LEG_GRID_M, getStationPlatformSide, getStationStopS } from '../../world/GlobalRailNetwork'
import { gamePast, surveyedLines } from '../../world/surveyedRail'
import { applyLegScape, legLakeOverStop, legScapeCover, loadScapes } from '../../world/legScape'
import { isRideOpen, sectionAhead } from '../../world/openStations'
import { WORLD_LEG_WAYPOINTS } from '../../ui/worldMapData'
import { setRealTrackLine } from '../../world/realTrack'
import { stationKitInActiveRange, STATION_KIT_LOAD_M, STATION_KIT_RELEASE_M } from '../../world/stations/stationKits'
import { evaluateElevation, WorldSpline } from '../../world/WorldSpline'

const port = GLOBAL_STATIONS.find(s => s.id === 'baie-comeau')!
const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'tadoussac')!
beforeAll(async () => { await loadScapes() })

it('boards on the north side of the port branch and offers the return to Tadoussac', () => {
  expect(port.region).toBe('maritimes')
  expect(getStationPlatformSide(port.stationNumber)).toBe(1)
  expect(leg.toStationIndex).toBe(port.index)
  expect(sectionAhead(port.index, -1)?.slice(0, 2)).toEqual([port.index, leg.fromStationIndex])
  expect(isRideOpen(getStationStopS(port.stationNumber) - 500)).toBe(true)
})

it('ends the North Shore mileage and the itinerary at the same port stop', () => {
  const survey = surveyedLines().find(l => l.line.from === 'tadoussac')!
  expect(Math.abs(leg.lengthM - 183_252)).toBeLessThanOrEqual(LEG_GRID_M / 2)
  expect(survey.startS + gamePast(survey, 183_252)).toBeCloseTo(getStationStopS(port.stationNumber), 4)
  const [lon, lat] = WORLD_LEG_WAYPOINTS[leg.index].at(-1)!
  expect(lat).toBeCloseTo(port.latDeg, 3)
  expect(lon).toBeCloseTo(port.lonDeg, 3)
})

it('keeps the inland forest opposite the estuary and carries the train above the tidal crossing', () => {
  const survey = surveyedLines().find(l => l.line.from === 'tadoussac')!
  const at = (m: number) => survey.startS + gamePast(survey, m)
  expect(legScapeCover(at(50_000), -750)?.forest).toBeGreaterThan(0.5)
  expect(legScapeCover(at(50_000), 750)?.lake).toBe(true)
  const crossing = at(65_000)
  expect(legScapeCover(crossing, 90)?.lake).toBe(true)
  const deck = evaluateElevation(crossing)
  const water = evaluateElevation(survey.stopS) + legLakeOverStop(crossing)!
  expect(deck).toBeGreaterThan(water)
  // A wet bank on either side is insufficient if a ballast ridge fills
  // the entire centre of the 3.8 km tidal span.
  expect(applyLegScape(deck - 0.6, crossing, 0, deck, 0, 0, 0)).toBeLessThan(water)
})

it('leaves the port without circling back through its approach roads after the freight branch ends', () => {
  const trace = JSON.parse(readFileSync('docs/landscape/stations/osm/baie-comeau.line.json', 'utf8'))
  setRealTrackLine(port.id, { terminus: false, inbound: trace.inbound.kappa, outbound: trace.outbound.kappa })
  try {
    const stop = getStationStopS(port.stationNumber)
    const spline = new WorldSpline(stop)
    const origin = spline.sampleLocal(stop).worldPos.clone()
    for (const past of [2500, 5000, 7500, 9500]) {
      expect(spline.sampleLocal(stop + past).worldPos.distanceTo(origin)).toBeGreaterThan(past * 0.65)
    }
  } finally {
    setRealTrackLine(port.id, null)
  }
})

it('keeps the Tadoussac waterfront at the village and off the uphill Route 138 crossing', () => {
  const stop = getStationStopS(GLOBAL_STATIONS[leg.fromStationIndex].stationNumber)
  expect(stationKitInActiveRange('tadoussac', stop, stop - 4_980, STATION_KIT_LOAD_M)).toBe(true)
  expect(stationKitInActiveRange('tadoussac', stop, stop + 900, STATION_KIT_LOAD_M)).toBe(true)
  expect(stationKitInActiveRange('tadoussac', stop, stop + 4_980, STATION_KIT_RELEASE_M)).toBe(false)
})
