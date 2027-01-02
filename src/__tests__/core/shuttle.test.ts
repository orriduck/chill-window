import { describe, expect, it } from 'vitest'
import { advanceMotionInBackground } from '../../core/backgroundAdvance'
import { PortlandMotion } from '../../stations/PortlandMotion'
import { StationMotion } from '../../stations/StationMotion'
import { openJourney } from '../../store/trainStore'
import { TrainConsist, CAR_COUNT } from '../../train/TrainConsist'
import { WorldSpline } from '../../world/WorldSpline'
import { GLOBAL_STATIONS, getStationStopS } from '../../world/GlobalRailNetwork'
import { terminusDepartureS, terminusFoldForStop } from '../../world/terminus'

describe('Shuttle between the open stations', () => {
  it('runs from Zürich to Salzburg and back, and then goes out again', () => {
    const motion = new StationMotion(0)
    motion.startFromStation(0)
    const calls: string[] = []
    for (let i = 0; i < 12_000 && calls.length < 7; i++) advanceMotionInBackground(motion, 10, (id) => calls.push(id))
    expect(calls).toEqual(['sargans', 'innsbruck-hbf', 'salzburg-hbf', 'innsbruck-hbf', 'sargans', 'zurich-hb', 'sargans'])
  })

  it('runs Penn to Thurso via South, Brunswick, Waterville and Jackman, returns via Penn, Poughkeepsie, Albany, Syracuse, Rochester, Buffalo-Depew, Erie and Cleveland to McCook and keeps going without calling at Allston', () => {
    const from = GLOBAL_STATIONS.findIndex((st) => st.id === 'new-york-penn')
    const motion = new PortlandMotion(getStationStopS(from + 1), 192)
    motion.startFromStation(from)
    const calls: string[] = []
    // A single elapsed interval must cross both service boundaries, even after many stops.
    const day = advanceMotionInBackground(motion, 24 * 3600, id => calls.push(id))
    expect(day.stationsPassed).toBe(calls.length)
    // By the end of the first day the train has reached Tadoussac.
    expect(calls.at(-1)).toBe('tadoussac')
    expect(motion.heading).toBe(1)
    const returnTrip = advanceMotionInBackground(motion, 24 * 3600, id => calls.push(id))
    expect(day.movedM + returnTrip.movedM).toBeGreaterThan(2_000_000)
    advanceMotionInBackground(motion, 24 * 3600, id => calls.push(id))
    advanceMotionInBackground(motion, 24 * 3600, id => calls.push(id))
    for (let day = 0; day < 14 && calls.length < 80; day++) {
      advanceMotionInBackground(motion, 24 * 3600, id => calls.push(id))
    }
    expect(calls.slice(0, 80)).toEqual(['new-haven-union', 'providence', 'boston-south', 'portland-me', 'freeport', 'brunswick', 'waterville-me', 'jackman-me', 'saint-georges-qc', 'quebec-city', 'la-malbaie', 'tadoussac', 'baie-comeau', 'port-cartier', 'sept-iles', 'oreway', 'emeril-junction', 'menihek', 'schefferville', 'kuujjuaq', 'kangirsuk', 'quaqtaq-portal', 'kimmirut', 'iqaluit', 'pangnirtung', 'qikiqtarjuaq', 'sisimiut', 'kangerlussuaq', 'maniitsoq', 'nuuk-greenland', 'paamiut', 'qaqortoq', 'prins-christian-sund', 'skjoldungen-halt', 'tasiilaq', 'reykjavik', 'hofn', 'torshavn', 'lerwick', 'thurso', 'lerwick', 'torshavn', 'hofn', 'reykjavik', 'tasiilaq', 'skjoldungen-halt', 'prins-christian-sund', 'qaqortoq', 'paamiut', 'nuuk-greenland', 'maniitsoq', 'kangerlussuaq', 'sisimiut', 'qikiqtarjuaq', 'pangnirtung', 'iqaluit', 'kimmirut', 'quaqtaq-portal', 'kangirsuk', 'kuujjuaq', 'schefferville', 'menihek', 'emeril-junction', 'oreway', 'sept-iles', 'port-cartier', 'baie-comeau', 'tadoussac', 'la-malbaie', 'quebec-city', 'saint-georges-qc', 'jackman-me', 'waterville-me', 'brunswick', 'freeport', 'portland-me', 'boston-south', 'providence', 'new-haven-union', 'new-york-penn'])
    advanceMotionInBackground(motion, 24 * 3600, id => calls.push(id))
    advanceMotionInBackground(motion, 14 * 3600, id => calls.push(id))
    expect(calls.slice(80, 90)).toEqual(['poughkeepsie', 'albany-rensselaer', 'syracuse', 'rochester', 'buffalo-depew', 'erie', 'cleveland', 'toledo', 'south-bend', 'chicago-union'])
    advanceMotionInBackground(motion, 24 * 3600, id => calls.push(id))
    advanceMotionInBackground(motion, 16 * 3600, id => calls.push(id))
    expect(calls.slice(90, 98)).toEqual(['galesburg', 'osceola', 'omaha', 'lincoln-ne', 'hastings-ne', 'mccook', 'fort-morgan', 'denver-union'])
  }, 30_000)

  it('goes on the same way when a ride back is loaded again', () => {
    const motion = new StationMotion(0)
    motion.resumeAtDistance(getStationStopS(3) + 20_000, 16, -1)
    expect(motion.getNextStation().stationId).toBe('innsbruck-hbf')
    const { distanceToNextStationM } = motion.getSnapshot()
    expect(distanceToNextStationM).toBeCloseTo(20_000, 0)
    motion.step(0.1)
    expect(motion.getSnapshot().distanceToNextStationM).toBeLessThan(distanceToNextStationM)
  })

  it('leaves every car in its place when the train comes to rest at Zürich and turns', () => {
    const consist = new TrainConsist(null), spline = new WorldSpline(0)
    const at = (s: number, heading: 1 | -1) => {
      spline.heading = heading
      consist.update(spline, s, { dt: 0, elapsed: 0, speedMs: 0, accelerationMs2: 0, daylightFactor: 1, weather: 'clear', skyHorizon: { } as never,
        cameraMode: 'exterior', cameraWorldPos: spline.sampleLocal(0).pos, activeCarriage: 'lounge', cabinLampsOn: true, stoveLit: false, curtainsClosed: false })
      return { cars: Array.from({ length: CAR_COUNT }, (_, i) => consist.getCarWorldPose(i).position), tailLeads: consist.reversed }
    }
    const incoming = at(terminusDepartureS(terminusFoldForStop(1, 0)!), -1), standing = at(0, 1)
    incoming.cars.forEach((p, i) => expect(p.distanceTo(standing.cars[i])).toBeLessThan(0.05))
    expect(incoming.tailLeads).toBe(false)
    expect(at(getStationStopS(2), 1).tailLeads).toBe(true)
  })

  it('starts a saved ride at a closed station again at Zürich, with its stamps', () => {
    const linz = GLOBAL_STATIONS.findIndex((st) => st.id === 'linz-hbf')
    const saved = (s: number) => openJourney({ routeDistanceM: s, visitedStationIds: ['zurich-hb', 'linz-hbf'] })
    expect(saved(getStationStopS(linz + 1))).toMatchObject({ routeDistanceM: 0, visitedStationIds: ['zurich-hb', 'linz-hbf'] })
    expect(saved(getStationStopS(linz))).toMatchObject({ routeDistanceM: getStationStopS(linz) })
  })
})
