import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three/webgpu'
import { advanceMotionInBackground } from '../../core/backgroundAdvance'
import { PortlandMotion, TURN_SEC } from '../../stations/PortlandMotion'
import { openJourney, PORTLAND_ROUTE_ID, loadPersistedJourneyProgress, savePersistedJourneyProgress } from '../../store/trainStore'
import { sceneryShift, LEG_GRID_M, GLOBAL_STATION_COUNT, getStationIndexById, getStationPlatformSide, getStationStopS } from '../../world/GlobalRailNetwork'
import { BRUNSWICK_S, FREEPORT_S, PORTLAND_S, SOUTH, SOUTH_S } from '../../world/boston/BostonService'
import { portlandGeometry as rail } from '../../world/boston/portland/geometry'
import { PORTLAND_MAX_MS, portlandLimitMs } from '../../world/boston/portland/speed'
import { WorldSpline } from '../../world/WorldSpline'
import features from '../../world/boston/portland/coastFeatures.json'
import { nose } from '../../world/boston/portland/track'
import { TERMINUS_CAR_COUNT, TERMINUS_CAR_PITCH_M } from '../../world/terminus'
import { eastReach, westReach } from '../../world/boston/portland/track'
import coast from '../../world/boston/portland/coast.json'

function reload(motion: PortlandMotion) {
  const disk = new Map<string, string>()
  savePersistedJourneyProgress({ routeDistanceM: motion.s, boston: motion.bostonProgress(), visitedStationIds: ['boston-south'] }, {
    setItem: (key, value) => { disk.set(key, value) },
  })
  const saved = loadPersistedJourneyProgress({ getItem: key => disk.get(key) ?? null })!
  return new PortlandMotion(saved.routeDistanceM, 192, saved.boston)
}

describe('Boston–Portland in the normal ride', () => {
  it('departs track 4, turns at Allston by itself, and ends at the mapped Portland site', () => {
    let motion = new PortlandMotion(SOUTH_S, 192)
    expect(motion.getNextStation().stationId).toBe('boston-south')
    motion.step(1)
    expect(motion.getSnapshot().doorsOpen).toBe(true)
    motion.callDeparture()
    const heard: string[] = []
    while (motion.speedMs === 0) {
      const doors = motion.getSnapshot().doorsOpen, e = motion.step(1 / 45)
      if (e.departureCallFor) heard.push(`call ${doors}`)
      if (e.doorsClosingFor) heard.push(`close ${doors}>${motion.getSnapshot().doorsOpen}`)
    }
    expect(heard).toEqual(['call true', 'close true>false'])
    motion.step(240)
    expect(motion.s).toBeLessThan(SOUTH_S)
    motion = reload(motion)
    expect(motion.bostonProgress()?.route).toBe(PORTLAND_ROUTE_ID)
    while (motion.stage !== 'secured') expect(motion.step(1).arrivedAtStation).toBeUndefined()
    motion.step(2)
    expect(motion.getSnapshot().doorsOpen).toBe(false)
    const spline = new WorldSpline(motion.s)
    spline.bostonDeparture = true
    spline.portland = motion.portlandRoute
    const carriagePoses = () => Array.from({ length: 16 }, (_, index) => [6, -6].map(bogie =>
      spline.sampleWorldPosition(motion.s + (1 - index) * TERMINUS_CAR_PITCH_M + bogie)))
    const before = carriagePoses()
    const turnS = motion.s
    expect(turnS).toBe(SOUTH_S - rail.stop)
    motion = reload(motion)
    expect(motion.stage).toBe('secured')
    motion.step(TURN_SEC * 0.6)
    expect(motion.stage).toBe('changed')
    motion = reload(motion)
    expect(motion.stage).toBe('changed')
    expect(motion.s).toBe(turnS)
    spline.portland = motion.portlandRoute
    for (const [index, car] of carriagePoses().entries()) {
      expect(car[0].distanceTo(before[index][0])).toBeLessThan(1e-8)
      expect(car[1].distanceTo(before[index][1])).toBeLessThan(1e-8)
    }
    motion.step(TURN_SEC * 0.4 + 90)
    expect(motion.stage).toBe('north')
    expect(motion.s).toBeGreaterThan(turnS)
    expect(motion.speedMs).toBeGreaterThan(12)
    expect(motion.speedMs).toBeLessThanOrEqual(portlandLimitMs('north', motion.portlandRoute.distance) + 0.05)
    motion = reload(motion)
    const visits: string[] = []
    for (let i = 0; i < 900 && !visits.length; i++) advanceMotionInBackground(motion, 10, id => visits.push(id))
    expect(visits).toEqual(['portland-me'])
    expect(motion.atServiceEnd()).toBe(false)
    expect(motion.getSnapshot().doorsOpen).toBe(true)
    expect(motion.portlandRoute.journeyDistance).toBeCloseTo(193_987.094 - 60, 2)
    const geo = motion.portlandRoute.geo(new Vector3())
    expect(Math.hypot(geo.lat - 43.6533124, (geo.lon + 70.2913568) * Math.cos(43.65 * Math.PI / 180)) * 111_195).toBeCloseTo(60, 0)
    const finalS = motion.s
    expect(motion.toggleHold()).toBe(true)
    expect(reload(motion).s).toBe(finalS)
    const roundoff = motion.bostonProgress()!
    expect(roundoff.route).toBe(PORTLAND_ROUTE_ID)
    if (roundoff.route !== PORTLAND_ROUTE_ID) throw new Error('Missing Portland save')
    // Browser and Node may round the long surveyed path at different final bits.
    const crossRuntimeSave = { ...roundoff, d: roundoff.d + 0.000001 }
    const reloaded = new PortlandMotion(finalS, 192, crossRuntimeSave)
    expect(reloaded.hold).toBe(true)
    expect(reloaded.departNow().departedFromStation?.stationId).toBe('portland-me')
    expect(reloaded.getNextStation().stationId).toBe('freeport')
    expect(reloaded.s).toBe(finalS)
  })

  it('shows one ride from Boston to Portland, at line speed, with one arrival', () => {
    const motion = new PortlandMotion(SOUTH_S, 192)
    motion.departNow()
    const total = motion.secondsToDestination()
    let seconds = 0, last = Infinity, worst = 0, arrived: string | undefined
    let fastest = 0
    const approaching: string[] = []
    while (!arrived && seconds < 5 * 3600) {
      const events = motion.step(1 / 45)
      arrived = events.arrivedAtStation?.stationId
      if (events.approachingStation) approaching.push(events.approachingStation.stationId)
      seconds += 1 / 45
      const leg = motion.portlandRoute.leg
      fastest = Math.max(fastest, motion.speedMs)
      const snap = motion.getSnapshot()
      if (!arrived && (snap.nextStation.name !== 'Portland (ME)' || snap.phase === 'dwelling' || snap.distanceToNextStationM > last)) {
        throw new Error(`Another stop is on show at ${motion.portlandRoute.distance}`)
      }
      last = snap.distanceToNextStationM
      worst = Math.max(worst, Math.abs(total - seconds - motion.secondsToDestination()))
      if (motion.stage === 'launch') continue
      if (motion.accelerationMs2 < -0.5201) throw new Error(`Hard brake at ${motion.portlandRoute.distance}`)
      if (motion.speedMs > portlandLimitMs(leg, motion.portlandRoute.distance) + 0.05) {
        throw new Error(`Over the limit at ${motion.portlandRoute.distance}`)
      }
    }
    expect(arrived).toBe('portland-me')
    expect(approaching).toEqual(['portland-me'])
    expect(last).toBe(0)
    expect(worst).toBeLessThan(180)
    expect(fastest).toBeCloseTo(PORTLAND_MAX_MS, 3)
    expect(seconds / 3600).toBeGreaterThan(1.1)
    expect(seconds / 3600).toBeLessThan(1.5)
    const kmh = (leg: 'west' | 'north', d: number) => portlandLimitMs(leg, d) * 3.6
    expect(kmh('north', -130_000)).toBeCloseTo(200, 3)
    // The streets of Cambridge and the platforms without a stop.
    expect(kmh('north', 3_000)).toBeLessThanOrEqual(50.001)
    expect(kmh('north', -132_360)).toBeCloseTo(160, 3)
  }, 30_000)

  it('moves a ride saved past the new Portland stop back to it', () => {
    for (const [stage, d, speedMs] of [['end', rail.site, 0], ['north', rail.site + 20.5, 3]] as const) {
      const motion = new PortlandMotion(SOUTH_S - d, 192, { route: PORTLAND_ROUTE_ID, stage, d, direction: -1, next: SOUTH + 2,
        carry: 0, phase: stage === 'end' ? 'dwelling' : 'braking', speedMs, dwell: 0, hold: stage === 'end' })
      expect(motion.atServiceEnd()).toBe(false)
      expect(motion.portlandRoute.distance).toBe(rail.end)
      expect(motion.speedMs).toBe(0)
      expect(reload(motion).s).toBe(motion.s)
    }
  })

  it('keeps the place of a ride saved under the old 10 mph cap', () => {
    for (const [stage, d, direction, next] of [
      ['west', 1_000.25, 1, SOUTH + 1], ['north', -100_000.5, -1, SOUTH + 2],
    ] as const) {
      const motion = new PortlandMotion(SOUTH_S - d, 192, { route: PORTLAND_ROUTE_ID, stage, d, direction, next,
        carry: 0.25, phase: 'cruising', speedMs: 10 * 0.44704, dwell: 0, hold: false })
      expect(motion.portlandRoute.distance).toBe(d)
      expect(motion.stage).toBe(stage)
      const eta = motion.secondsToDestination()
      motion.step(120)
      expect(motion.speedMs).toBeGreaterThan(10 * 0.44704)
      expect(eta - motion.secondsToDestination()).toBeGreaterThan(110)
      expect(eta - motion.secondsToDestination()).toBeLessThan(130)
    }
  })

  it('keeps the place of a ride saved by Worcester where that line goes on, and starts the others again at Boston', () => {
    const load = (stage: string, d: number, direction: 1 | -1) => {
      const saved = loadPersistedJourneyProgress({ getItem: () => JSON.stringify({ routeDistanceM: SOUTH_S - d - sceneryShift(SOUTH_S), visitedStationIds: ['boston-south'],
        boston: { route: 'worcester-barber-ptc-v1', stage, d, direction, next: SOUTH + 1, carry: 0, phase: 'cruising', speedMs: 20, dwell: 0, hold: false } }) })!
      return { saved, motion: new PortlandMotion(saved.routeDistanceM, 192, saved.boston) }
    }
    // Wells stood 116,367 m past Boston South, and stands 132,361 m past it now.
    const wells = load('north', -116_367.3, -1)
    expect(wells.motion.stage).toBe('north')
    expect(wells.motion.portlandRoute.distance).toBeCloseTo(-132_361.4, 1)
    for (const { saved, motion } of [load('west', 40_000, 1), load('north', 60_000, -1)]) {
      expect(saved.restoredAtBoston).toBe(true)
      expect(motion.s).toBe(SOUTH_S)
    }
  })

  it('restores a save on the shared approach and restarts a retired departure beyond the fork', () => {
    const old = { route: 'south-nec-v1' as const, next: SOUTH + 1, phase: 'cruising' as const,
      speedMs: 3, dwell: 0, hold: false }
    expect(new PortlandMotion(SOUTH_S - 500, 192, old).s).toBe(SOUTH_S - 500)
    expect(new PortlandMotion(SOUTH_S - 4_000, 192, old).s).toBe(SOUTH_S)
  })
})

describe('Return from Portland Transportation Center', () => {
  it('counts the full line and saves both arms from Boston even where other legs overlap', () => {
    const motion = new PortlandMotion(PORTLAND_S, 192)
    expect(Math.abs(PORTLAND_S - SOUTH_S - (2 * rail.stop - rail.end))).toBeLessThanOrEqual(LEG_GRID_M / 2)
    expect(motion.s).toBe(SOUTH_S - rail.end)
    for (const d of [rail.stop, 10_000, 0, -78_000, rail.end]) {
      const s = SOUTH_S - d
      let stored = ''
      savePersistedJourneyProgress({ routeDistanceM: s, boston: motion.bostonProgress(), visitedStationIds: [] },
        { setItem: (_, value) => { stored = value } })
      expect(JSON.parse(stored).routeDistanceM).toBeCloseTo(s - sceneryShift(SOUTH_S), 1)
      expect(loadPersistedJourneyProgress({ getItem: () => stored })?.routeDistanceM).toBeCloseTo(s, 1)
    }
  })

  it('boards Portland, changes ends twice and brakes into South before leaving for Providence', () => {
    let motion = new PortlandMotion(BRUNSWICK_S, 192, undefined, true)
    for (let i = 0; i < 3000 && motion.stage !== 'ptcBack'; i++) motion.step(1)
    expect(motion.getCurrentStation()?.stationId).toBe('portland-me')
    expect(motion.heading).toBe(-1)
    expect(motion.hold).toBe(false)
    motion = reload(motion)
    expect(motion.step(motion.dwellDurationSec + 1).departedFromStation?.stationId).toBe('portland-me')
    const eta = motion.secondsToDestination()
    const calls: string[] = [], approaches: string[] = [], stages: string[] = []
    let last = Infinity, worst = 0, sec = 0
    while (motion.bostonDeparture && sec < 12_000) {
      const event = motion.step(1 / 45)
      sec += 1 / 45
      if (event.arrivedAtStation) calls.push(event.arrivedAtStation.stationId)
      if (event.approachingStation) approaches.push(event.approachingStation.stationId)
      if (!motion.bostonDeparture) break
      const { leg, distance } = motion.portlandRoute
      if (motion.stage !== stages.at(-1)) {
        stages.push(motion.stage)
        motion = reload(motion)
        expect(motion.portlandRoute.distance).toBeCloseTo(distance, 6)
        expect(motion.getNextStation().stationId).toBe('boston-south')
        expect(motion.heading).toBe(leg === 'north' ? -1 : 1)
      }
      const snap = motion.getSnapshot()
      if (snap.distanceToNextStationM > last || snap.phase === 'dwelling') throw Error('Unexpected stop or distance')
      last = snap.distanceToNextStationM
      if (snap.accelerationMs2 < -0.5201 || snap.speedMs > portlandLimitMs(leg, distance, true) + 0.05)
        throw Error('Brake or curve limit at ' + distance)
      worst = Math.max(worst, Math.abs(eta - sec - motion.secondsToDestination()))
    }
    expect(stages).toEqual(['north', 'secured', 'changed', 'west'])
    expect(approaches).toEqual(['boston-south'])
    expect(calls).toEqual(['boston-south'])
    expect(worst).toBeLessThan(180)
    expect(motion.getSnapshot()).toMatchObject({ s: SOUTH_S, speedMs: 0, phase: 'dwelling' })
    expect(motion.bostonProgress()).toBeUndefined()
    expect(motion.heading).toBe(-1)
    const resume = new PortlandMotion(SOUTH_S, 192, undefined, true)
    resume.resumeAtDistance(SOUTH_S, 16, -1)
    for (const m of [motion, resume]) {
      expect(m.departNow().departedFromStation?.stationId).toBe('boston-south')
      expect(m.getNextStation().stationId).toBe('providence')
      m.step(0.1)
      expect(m.s).toBeLessThan(SOUTH_S)
    }
  }, 30_000)
})

describe('Downeaster', () => {
  it('uses the same surveyed track under every car when changing ends at Portland', () => {
    const m = new PortlandMotion(PORTLAND_S, 192)
    for (let i = 0; i < 300 && m.stage !== 'coastTurn'; i++) m.step(1)
    expect(m.stage).toBe('coastTurn')
    const route = m.portlandRoute
    expect(route.nearFork()).toBe(true)
    expect(route.forkS).toBeCloseTo(SOUTH_S - rail.junction, 5)
    const ptc = route.position(SOUTH_S - rail.end, new Vector3())
    const shore = route.onLeg('west', () => route.position(SOUTH_S - rail.end, new Vector3()))
    expect(ptc.distanceTo(shore)).toBeGreaterThan(100)
    m.step(TURN_SEC + 1)
    expect(m.portlandRoute).toBe(route)
    expect(route.coast).toBe(true)
    expect(route.position(SOUTH_S - rail.end, new Vector3())).toEqual(shore)
    expect(rail.change - rail.junction - eastReach).toBeGreaterThan(26)
    for (let i = -eastReach; i <= westReach; i += 0.5) {
      const d = rail.change + i
      expect(rail.position('north', d).distanceTo(rail.coastPosition(d))).toBeLessThan(1e-5)
    }
  })

  it('keeps both ends off the road while standing at Freeport', () => {
    const d = new PortlandMotion(FREEPORT_S, 192).portlandRoute.distance
    expect(rail.freeport - d).toBeCloseTo(20)
    const offsets = coast.crossings.map(([, s]) => s + d - rail.junction)
    expect(-Math.max(...offsets.filter(x => x < 0)) - westReach).toBeGreaterThan(27)
    expect(Math.min(...offsets.filter(x => x > 0)) - eastReach).toBeGreaterThan(131)
  })

  it('clears both Brunswick pedestrian crossings with the playable train and flags the longer survey envelope', () => {
    const m = new PortlandMotion(BRUNSWICK_S, 192, undefined, true)
    const at = rail.junction - m.portlandRoute.distance
    const edge = (id: number) => {
      const f = features.find(f => f.node === id)!
      return Math.abs(f.at - at) - f.width! / 2
    }
    const west = edge(13064520343), east = edge(7118363306)
    const station = m.getCurrentStation()!
    expect(station).toMatchObject({ stationId: 'brunswick', platformSide: 1, operator: 'Amtrak Downeaster' })
    for (const i of [1, station.index - 1, station.index, station.index + 1, GLOBAL_STATION_COUNT]) {
      expect(getStationPlatformSide(i + GLOBAL_STATION_COUNT)).toBe(getStationPlatformSide(i))
    }
    expect(m.heading).toBe(-1)
    expect(west - ((TERMINUS_CAR_COUNT - 2) * TERMINUS_CAR_PITCH_M + nose)).toBeGreaterThan(6)
    expect(east - eastReach).toBeGreaterThan(99)
    expect(west + east).toBeLessThan(westReach + eastReach)
    expect(m.departNow().departedFromStation?.stationId).toBe('brunswick')
    expect(m.getNextStation().stationId).toBe('freeport')
    expect(m.getSnapshot().distanceToNextStationM).toBeCloseTo(13854.292, 2)
  })

  it('recovers untagged rides on the former line without awarding a replacement stamp or clobbering rides north of Brunswick', () => {
    const saved = loadPersistedJourneyProgress({ getItem: () => JSON.stringify({
      routeDistanceM: (PORTLAND_S + 500) - sceneryShift(PORTLAND_S),
      visitedStationIds: ['portland-me', 'bangor', 'moncton', 'st-johns'],
    }) })
    expect(openJourney({ routeDistanceM: BRUNSWICK_S - 1, visitedStationIds: [] })?.routeDistanceM).toBe(PORTLAND_S)
    expect(openJourney(saved)).toMatchObject({ routeDistanceM: PORTLAND_S, visitedStationIds: ['portland-me'] })
    const watervilleS = getStationStopS(getStationIndexById('waterville-me'))
    expect(openJourney({ routeDistanceM: BRUNSWICK_S, visitedStationIds: ['brunswick'] })?.routeDistanceM).toBe(BRUNSWICK_S)
    expect(openJourney({ routeDistanceM: BRUNSWICK_S + 10_000, visitedStationIds: ['brunswick'] })?.routeDistanceM).toBe(BRUNSWICK_S + 10_000)
    expect(openJourney({ routeDistanceM: watervilleS, visitedStationIds: ['waterville-me'] })?.routeDistanceM).toBe(watervilleS)
  })

  it('hands off symmetrically between the Portland branch and mainline at Brunswick and serves OPEN_SECTIONS[1] dynamically', () => {
    const watervilleS = getStationStopS(getStationIndexById('waterville-me'))
    const jackmanS = getStationStopS(getStationIndexById('jackman-me'))
    const saintGeorgesS = getStationStopS(getStationIndexById('saint-georges-qc'))
    expect(PortlandMotion.serves(BRUNSWICK_S)).toBe(true)
    expect(PortlandMotion.serves(watervilleS)).toBe(true)
    expect(PortlandMotion.serves(jackmanS)).toBe(true)
    expect(PortlandMotion.serves(saintGeorgesS)).toBe(true)
    const quebecS = getStationStopS(getStationIndexById('quebec-city'))
    expect(PortlandMotion.serves(quebecS)).toBe(true)
    expect(PortlandMotion.serves(quebecS + 10)).toBe(true)
    const coastS = getStationStopS(getStationIndexById('la-malbaie'))
    expect(PortlandMotion.serves(coastS)).toBe(true)
    expect(PortlandMotion.serves(coastS + 10)).toBe(true)
    const portStopS = getStationStopS(getStationIndexById('thurso'))
    expect(PortlandMotion.serves(portStopS)).toBe(true)
    expect(PortlandMotion.serves(portStopS + 10)).toBe(false)

    // Boarding Brunswick forward departs on the mainline toward Waterville.
    const fwd = new PortlandMotion(BRUNSWICK_S, 192)
    fwd.resumeAtDistance(BRUNSWICK_S)
    expect(fwd.bostonDeparture).toBe(false)
    expect(fwd.heading).toBe(1)
    expect(fwd.departNow().departedFromStation?.stationId).toBe('brunswick')
    expect(fwd.getNextStation().stationId).toBe('waterville-me')

    // Arriving at Brunswick from Freeport hands off to mainline heading north to Waterville, Jackman & Saint-Georges,
    // and returning from Thurso hands off back to the Portland branch heading south to Freeport.
    const m = new PortlandMotion(FREEPORT_S, 192)
    const calls: string[] = []
    for (let i = 0; i < 160_000 && calls.length < 70; i++) {
      advanceMotionInBackground(m, 10, (id) => calls.push(id))
    }
    expect(calls).toEqual(['brunswick', 'waterville-me', 'jackman-me', 'saint-georges-qc', 'quebec-city', 'la-malbaie', 'tadoussac', 'baie-comeau', 'port-cartier', 'sept-iles', 'oreway', 'emeril-junction', 'menihek', 'schefferville', 'kuujjuaq', 'kangirsuk', 'quaqtaq-portal', 'kimmirut', 'iqaluit', 'pangnirtung', 'qikiqtarjuaq', 'sisimiut', 'kangerlussuaq', 'maniitsoq', 'nuuk-greenland', 'paamiut', 'qaqortoq', 'prins-christian-sund', 'skjoldungen-halt', 'tasiilaq', 'reykjavik', 'hofn', 'torshavn', 'lerwick', 'thurso', 'lerwick', 'torshavn', 'hofn', 'reykjavik', 'tasiilaq', 'skjoldungen-halt', 'prins-christian-sund', 'qaqortoq', 'paamiut', 'nuuk-greenland', 'maniitsoq', 'kangerlussuaq', 'sisimiut', 'qikiqtarjuaq', 'pangnirtung', 'iqaluit', 'kimmirut', 'quaqtaq-portal', 'kangirsuk', 'kuujjuaq', 'schefferville', 'menihek', 'emeril-junction', 'oreway', 'sept-iles', 'port-cartier', 'baie-comeau', 'tadoussac', 'la-malbaie', 'quebec-city', 'saint-georges-qc', 'jackman-me', 'waterville-me', 'brunswick', 'freeport'])
  }, 60_000)

  it('runs both ways, resumes each move and turns without a passenger stop at the junction', () => {
    let m = new PortlandMotion(PORTLAND_S, 192), distance = 0, last = Infinity
    const calls: string[] = [], steps: string[] = []
    for (let i = 0; i < 45 * 160_000 && m.stage !== 'north'; i++) {
      if (m.bostonDeparture && m.stage !== steps.at(-1)) {
        steps.push(m.stage)
        const before = m
        m = reload(m)
        expect(m.stage).toBe(before.stage)
        expect(m.s).toBeCloseTo(before.s, 5)
        expect(m.heading).toBe(before.heading)
        expect(m.getNextStation().stationId).toBe(before.getNextStation().stationId)
      }
      const s = m.s, wasBranch = m.bostonDeparture, event = m.step(wasBranch ? 1 / 45 : 0.25), snap = m.getSnapshot()
      if (wasBranch && m.bostonDeparture) {
        const run = Math.abs(m.s - s)
        if (run > 1 || snap.accelerationMs2 < -0.5201) throw Error('Jump or hard brake at ' + s)
        distance += run
        if (snap.distanceToNextStationM > last + 1e-5 && !event.departedFromStation) throw Error('Distance increased at ' + s)
      }
      if (event.arrivedAtStation) calls.push(event.arrivedAtStation.stationId)
      last = snap.distanceToNextStationM
    }
    expect(calls).toEqual(['freeport', 'brunswick', 'waterville-me', 'jackman-me', 'saint-georges-qc', 'quebec-city', 'la-malbaie', 'tadoussac', 'baie-comeau', 'port-cartier', 'sept-iles', 'oreway', 'emeril-junction', 'menihek', 'schefferville', 'kuujjuaq', 'kangirsuk', 'quaqtaq-portal', 'kimmirut', 'iqaluit', 'pangnirtung', 'qikiqtarjuaq', 'sisimiut', 'kangerlussuaq', 'maniitsoq', 'nuuk-greenland', 'paamiut', 'qaqortoq', 'prins-christian-sund', 'skjoldungen-halt', 'tasiilaq', 'reykjavik', 'hofn', 'torshavn', 'lerwick', 'thurso', 'lerwick', 'torshavn', 'hofn', 'reykjavik', 'tasiilaq', 'skjoldungen-halt', 'prins-christian-sund', 'qaqortoq', 'paamiut', 'nuuk-greenland', 'maniitsoq', 'kangerlussuaq', 'sisimiut', 'qikiqtarjuaq', 'pangnirtung', 'iqaluit', 'kimmirut', 'quaqtaq-portal', 'kangirsuk', 'kuujjuaq', 'schefferville', 'menihek', 'emeril-junction', 'oreway', 'sept-iles', 'port-cartier', 'baie-comeau', 'tadoussac', 'la-malbaie', 'quebec-city', 'saint-georges-qc', 'jackman-me', 'waterville-me', 'brunswick', 'freeport', 'portland-me'])
    expect(steps).toEqual(['end', 'spur', 'coastTurn', 'coast', 'freeport', 'extension', 'brunswick', 'extension', 'freBack', 'coast', 'coastTurn', 'spur', 'ptcBack'])
    expect(distance / 2).toBeCloseTo(46141.225, 2)
    expect(m.getNextStation().stationId).toBe('boston-south')
  }, 240_000)
})
