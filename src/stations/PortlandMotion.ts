import {
  APPROACH_TRIGGER_M,
  INITIAL_BOOT_DWELL_SEC,
  StationMotion as Regular,
  computeDavisDragMps2,
  type StationMotionEvents,
} from './StationMotion'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { OPEN_SECTIONS, headingFrom, isStationOpen } from '../world/openStations'
import { getStationDescriptor } from '../world/BiomeRegistry'
import { PORTLAND_ROUTE_ID, type BostonProgress, type PortlandStage } from '../store/trainStore'
import { BRUNSWICK, BRUNSWICK_S, FREEPORT, FREEPORT_S, PORTLAND, PORTLAND_S, SOUTH, SOUTH_S, retiredBostonDistance } from '../world/boston/BostonService'
import { registerBrunswickApproach } from '../world/boston/ProvidenceApproach'
import { PortlandRoute } from '../world/boston/portland/route'
import { LINE_BRAKE_MPS2, PORTLAND_MAX_MS, portlandLimitMs, portlandSecondsLeft } from '../world/boston/portland/speed'
import { portlandGeometry as rail } from '../world/boston/portland/geometry'
import { coastLimit, coastSeconds } from '../world/boston/portland/coastSpeed'
import { portlandStops } from '../world/boston/portlandStops'

const dt = 1 / 45,
  brake = 0.52
/** Stand at Allston while the driver walks to the other cab. */
export const TURN_SEC = 45
// The reference coach stands 20 m beyond the stop marker to keep the last
// power car of the surveyed 16-car consist clear of the southern crossing.
const freeport = rail.freeport - 20
// Place the reference coach east of the stop node so the rear power car
// of the ten-unit train clears the Union Street sidewalk.
const brunswick = rail.brunswick - 12
registerBrunswickApproach((offsetM, out) => {
  const p = rail.coastPosition(brunswick - offsetM)
  return out.set(p.x, p.y, p.z)
})
// `platformSide` is the side of the rider's car that stands at the platform of this line.
const stops = [
  { ...portlandStops[0], stopS: SOUTH_S, latDeg: 42.352271, lonDeg: -71.055242, platformSide: 1 as const },
  { ...portlandStops[1], stopS: SOUTH_S - rail.end, latDeg: 43.6533124, lonDeg: -70.2913568, platformSide: 1 as const },
  { ...portlandStops[2], stopS: SOUTH_S - freeport, latDeg: 43.8551113, lonDeg: -70.1021295, platformSide: -1 as const },
  { ...portlandStops[3], stopS: SOUTH_S - brunswick, latDeg: 43.9116329, lonDeg: -69.9653832, platformSide: 1 as const },
].map((s, i) => ({
  ...getStationDescriptor(SOUTH + i),
  ...s,
  signTitle: s.name,
  localName: s.name,
  trunkName: 'Boston–Brunswick',
}))

// The world coordinate always has the same orientation. Only the leading end changes.
export class PortlandMotion extends Regular {
  static serves(s: number) {
    const section = OPEN_SECTIONS[1]
    const first = getStationStopS(getStationIndexById(section[0]))
    const last = getStationStopS(getStationIndexById(section[section.length - 1]))
    return s >= first && s <= last
  }
  readonly portlandRoute = new PortlandRoute()
  stage: PortlandStage = 'launch'
  private d = 0
  private carry = 0
  private regularStep = false
  private announced = false
  private back = false
  constructor(s: number, kmh: number, saved?: BostonProgress, goesBack = false) {
    const branch = saved || retiredBostonDistance(s) || (s === SOUTH_S && !goesBack) || s === PORTLAND_S || s === FREEPORT_S || (s === BRUNSWICK_S && (goesBack || !isStationOpen(BRUNSWICK)))
    super(branch ? SOUTH_S : s, kmh)
    if (!branch) return
    this.startBoston()
    if (!saved && s === BRUNSWICK_S) {
      this.stage = 'brunswick'
      this.nextStationIndex = BRUNSWICK
      this.d = brunswick
      this.dwellRemainingSec = this.dwellDurationSec
    } else if (!saved && s === FREEPORT_S) {
      this.stage = 'freeport'
      this.nextStationIndex = FREEPORT
      this.d = freeport
      this.dwellRemainingSec = this.dwellDurationSec
    } else if (!saved && s === PORTLAND_S) {
      this.stage = 'end'
      this.nextStationIndex = PORTLAND
      this.d = rail.end
      this.dwellRemainingSec = this.dwellDurationSec
    } else if (saved?.route === PORTLAND_ROUTE_ID) {
      this.restore(s, saved)
    } else if (saved?.route === 'south-nec-v1' && SOUTH_S - s >= 0 && SOUTH_S - s < 850) {
      // Positions on the shared approach can continue. Beyond it the old
      // NEC ride has no corresponding location on this line.
      this.s = s
      super.startBoston(saved)
      this.d = SOUTH_S - this.s
    }
    this.publish()
  }

  override resumeAtDistance(s: number, dwellSec?: number, heading: 1 | -1 = 1) {
    super.resumeAtDistance(s, dwellSec, heading)
    if (this.phase !== 'dwelling') return
    const dir = headingFrom(this.nextStationIndex - 1, heading)
    if (this.nextStationIndex === SOUTH && dir === 1) this.joinBranch()
    else if (this.nextStationIndex === BRUNSWICK && dir === -1) this.joinBranchAtBrunswick()
    else this.heading = dir
  }

  override startFromStation(stationZeroIndex: number, heading: 1 | -1 = 1) {
    const dir = headingFrom(stationZeroIndex, heading)
    this.bostonDeparture = false
    super.startFromStation(stationZeroIndex, dir)
    const index = this.nextStationIndex
    if (index === SOUTH && dir === 1) this.joinBranch()
    else if (index === BRUNSWICK && dir === -1) this.joinBranchAtBrunswick()
    else if (index === PORTLAND || index === FREEPORT) {
      this.bostonDeparture = true
      this.stage = index === PORTLAND ? (dir === 1 ? 'end' : 'ptcBack') : (dir === 1 ? 'freeport' : 'freBack')
      this.d = index === PORTLAND ? rail.end : freeport
      this.carry = 0
      this.announced = this.back = false
      this.publish()
    }
    return this.getNextStation()
  }

  private joinBranch() {
    this.bostonDeparture = true
    this.stage = 'launch'
    this.announced = this.back = false
    this.d = this.carry = 0
    this.publish()
  }

  private joinBranchAtBrunswick() {
    this.bostonDeparture = true
    this.stage = 'brunswick'
    this.nextStationIndex = BRUNSWICK
    this.announced = this.back = false
    this.d = brunswick
    this.carry = 0
    this.publish()
  }

  private restore(s: number, saved: Extract<BostonProgress, { route: typeof PORTLAND_ROUTE_ID }>): void {
    if (!Number.isFinite(saved.d) || Math.abs(s - (SOUTH_S - saved.d)) > 0.051 ||
        !(saved.carry >= 0 && saved.carry < 1) ||
        !(saved.speedMs >= 0 && saved.speedMs <= PORTLAND_MAX_MS + 1e-6) ||
        typeof saved.hold !== 'boolean' ||
        !['departing', 'approaching', 'braking', 'cruising', 'dwelling'].includes(saved.phase) ||
        !(saved.dwell >= 0 && saved.dwell <= Math.max(TURN_SEC, this.dwellDurationSec, INITIAL_BOOT_DWELL_SEC))) return
    if (['spur', 'coastTurn', 'coast', 'freeport', 'extension', 'brunswick', 'freBack', 'ptcBack'].includes(saved.stage)) {
      const east = saved.stage === 'extension' || saved.stage === 'brunswick' || saved.stage === 'freBack'
      const inbound = saved.next === PORTLAND
      const parked = saved.stage !== 'extension' && saved.stage !== 'coast' && saved.stage !== 'spur'
      const goal = saved.stage === 'brunswick' ? brunswick : saved.stage === 'freeport' || saved.stage === 'freBack'
        ? freeport : saved.stage === 'ptcBack' ? rail.end : rail.change
      if (parked !== (saved.phase === 'dwelling') || (saved.hold && (!parked || saved.stage === 'coastTurn')) ||
          (parked && (saved.speedMs !== 0 || Math.abs(saved.d - goal) > .05))) return
      if (east) {
        if ((saved.next !== BRUNSWICK && saved.next !== FREEPORT) ||
            (saved.stage === 'brunswick' && saved.next !== BRUNSWICK) ||
            (saved.stage === 'freBack' && saved.next !== FREEPORT) ||
            (!parked && (saved.d < brunswick || saved.d > freeport)) ||
            saved.direction !== (!parked && saved.next === BRUNSWICK ? -1 : 1)) return
      } else {
        if ((!inbound && saved.next !== FREEPORT) || (saved.stage === 'freeport' && inbound) ||
            (saved.stage === 'ptcBack' && !inbound) ||
            (!parked && (saved.d > rail.change || saved.d < (saved.stage === 'spur' ? rail.end : freeport)))) return
        // Freeport saves from when it was the terminus face back to Portland.
        if (saved.stage !== 'freeport' && saved.direction !== (parked || (saved.stage === 'spur') !== inbound ? 1 : -1)) return
        if (saved.stage === 'freeport' && saved.direction !== 1 && saved.direction !== -1) return
      }
      this.stage = saved.stage
      this.nextStationIndex = saved.next
      this.d = parked ? goal : saved.d
      this.phase = saved.phase
      this.speedMs = saved.speedMs
      this.hold = saved.hold
      this.carry = saved.carry
      this.dwellRemainingSec = saved.dwell
      return
    }
    const back = saved.next === SOUTH && saved.stage !== 'launch'
    const second = saved.stage === 'changed' || saved.stage === (back ? 'west' : 'north') || saved.stage === 'end'
    if (saved.direction !== (second ? -1 : 1)) return
    if (saved.stage === 'launch') {
      if (saved.d < 0 || saved.d >= 850 || saved.next < SOUTH || saved.next > SOUTH + 1) return
      this.s = SOUTH_S - saved.d
      super.startBoston(saved)
      this.d = SOUTH_S - this.s
      if (Math.abs(this.d - saved.d) < 0.00001) this.carry = saved.carry
      return
    }
    // Rides saved before v2.4.265 can stand past the stop of today, up to the map point of the station.
    if (second && saved.d >= rail.site - 0.05 && saved.d < rail.end && saved.next > SOUTH) {
      saved = { ...saved, stage: 'end', d: rail.end, speedMs: 0, carry: 0, phase: 'dwelling', dwell: 0, hold: true }
    }
    const parked = saved.stage === 'secured' || saved.stage === 'changed' || saved.stage === 'end'
    const parkedAt = saved.stage === 'end' ? rail.end : rail.stop
    const validPosition = parked
      ? Math.abs(saved.d - parkedAt) < 0.05 && saved.speedMs === 0
      : (saved.stage === 'west' || saved.stage === 'north') &&
        saved.d <= rail.stop + 0.00001 &&
        saved.d >= (saved.stage === 'west' ? (back ? 0 : 850) : rail.end)
    if (!validPosition || (saved.hold && saved.stage !== 'end') || parked !== (saved.phase === 'dwelling') ||
        saved.next < SOUTH || saved.next > SOUTH + 2 || (back && saved.stage === 'end')) return
    this.back = back
    this.stage = saved.stage
    this.d = parked ? parkedAt : saved.d
    this.carry = saved.carry
    this.speedMs = saved.speedMs
    this.phase = saved.phase
    this.hold = saved.hold
    this.dwellRemainingSec = saved.dwell
    this.nextStationIndex = back ? SOUTH : PORTLAND
  }

  get legIndex() {
    if (this.east || this.stage === 'freeport') return FREEPORT - 1
    return this.onCoast || this.stage === 'end' ? PORTLAND - 1 : SOUTH - 1
  }
  private get east(): boolean {
    return this.stage === 'extension' || this.stage === 'brunswick' || this.stage === 'freBack'
  }
  private get onCoast() {
    return this.east || this.stage === 'spur' || this.stage === 'coastTurn' || this.stage === 'coast' ||
      this.stage === 'freeport' || this.stage === 'ptcBack'
  }
  private get shoreTrack() {
    return this.east || this.stage === 'coast' || this.stage === 'freeport' ||
      (this.stage === 'coastTurn' && this.nextStationIndex === PORTLAND)
  }
  get north() {
    if (this.onCoast) return true
    return this.turning ? (this.stage === 'changed') !== this.back : this.stage === 'north' || this.stage === 'end'
  }
  private get turning() {
    return this.stage === 'secured' || this.stage === 'changed'
  }
  protected override departureLimitKmh(atS: number) {
    return portlandLimitMs('west', SOUTH_S - atS) * 3.6
  }
  private publish() {
    this.heading = this.onCoast ? (this.coastDirection === 1 ? -1 : 1) : this.stage !== 'end' && this.north !== this.back ? 1 : -1
    this.portlandRoute.leg = this.north && !this.shoreTrack ? 'north' : 'west'
    this.portlandRoute.distance = this.d
    this.s = SOUTH_S - this.d
  }
  override getNextStation() {
    if (!this.bostonDeparture || !this.stage || this.regularStep) return super.getNextStation()
    return stops[this.nextStationIndex - SOUTH]
  }
  override getCurrentStation() {
    if (!this.bostonDeparture) return super.getCurrentStation()
    if (this.phase === 'dwelling') return this.turning || this.stage === 'coastTurn' ? null : this.getNextStation()
    if (this.east) return this.phase === 'departing' ? stops[this.nextStationIndex === BRUNSWICK ? 2 : 3] : null
    if (this.onCoast) return this.phase === 'departing' && this.coastDirection === 1
      ? stops[this.nextStationIndex === FREEPORT ? 1 : 2] : null
    return this.phase === 'departing' && this.north === this.back ? stops[this.back ? 1 : 0] : null
  }
  private get coastDirection(): 1 | -1 {
    if (this.stage === 'freeport' || (this.stage === 'extension' && this.nextStationIndex === BRUNSWICK)) return -1
    return this.stage === 'coast' ? this.nextStationIndex === PORTLAND ? 1 : -1
      : this.stage === 'spur' && this.nextStationIndex === PORTLAND ? -1 : 1
  }
  private get coastGoal() { return this.nextStationIndex === PORTLAND ? rail.end : this.nextStationIndex === BRUNSWICK ? brunswick : freeport }
  private get coastRemaining() {
    if (this.east) return Math.abs(this.d - this.coastGoal)
    return this.coastDirection > 0 ? 2 * rail.change - this.d - this.coastGoal : this.d - this.coastGoal
  }
  secondsToDestination(): number {
    const fixed = this.fixedEtaSec()
    if (fixed !== null) return fixed
    if (this.onCoast) {
      if (this.phase === 'dwelling' && this.stage !== 'coastTurn') return 0
      if (this.east) return coastSeconds(this.d, this.coastGoal, true)
      const inbound = this.nextStationIndex === PORTLAND
      return this.coastDirection < 0 ? coastSeconds(this.d, this.coastGoal, !inbound) :
        coastSeconds(this.d, rail.change, inbound) + (this.stage === 'coastTurn' ? this.dwellRemainingSec : TURN_SEC) +
        coastSeconds(rail.change, this.coastGoal, !inbound)
    }
    if (this.stage === 'end') return 0
    const last = this.back ? 'west' : 'north'
    if (!this.turning && this.portlandRoute.leg === last) return portlandSecondsLeft(last, this.d, this.speedMs, this.back)
    const afterTurn = portlandSecondsLeft(last, rail.stop, 0, this.back)
    return this.turning ? this.dwellRemainingSec + afterTurn
      : portlandSecondsLeft(this.portlandRoute.leg, this.d, this.speedMs, this.back) + TURN_SEC + afterTurn
  }
  override stopBefore() {
    const next = this.nextStationIndex
    if (!this.bostonDeparture) return super.stopBefore()
    if (next === SOUTH) return PORTLAND
    if (next === PORTLAND) return this.onCoast ? FREEPORT : SOUTH
    return next === FREEPORT && this.east ? BRUNSWICK : next - 1
  }
  override stopAfterNext() {
    const next = this.nextStationIndex
    if (!this.bostonDeparture) return super.stopAfterNext()
    if (next === SOUTH) return this.stage === 'launch' ? PORTLAND : SOUTH - 1
    if (next === PORTLAND) return this.onCoast ? SOUTH : FREEPORT
    if (next === FREEPORT) return this.east ? PORTLAND : BRUNSWICK
    return this.stage === 'brunswick' || !isStationOpen(BRUNSWICK) ? FREEPORT : BRUNSWICK + 1
  }
  override atServiceEnd() {
    return false
  }
  override getSnapshot() {
    const snap = super.getSnapshot()
    if (!this.bostonDeparture) return snap
    // Reuse the published first 850 m acceleration curve without announcing a NEC stop.
    if (this.stage === 'launch' && (snap.phase === 'approaching' || snap.phase === 'braking'))
      snap.phase = 'cruising'
    // The stop at Allston is no station of the ride: for the passenger the train only stands.
    if (this.turning || this.stage === 'coastTurn') snap.phase = 'cruising'
    else snap.doorsOpen = this.atOpenDoors()
    snap.distanceToNextStationM = snap.phase === 'dwelling' ? 0
      : this.onCoast ? this.coastRemaining : this.back ? this.portlandRoute.journeyDistance : 2 * rail.stop - rail.end - this.portlandRoute.journeyDistance
    return snap
  }
  override bostonProgress(): BostonProgress | undefined {
    if (!this.bostonDeparture) return
    return {
      ...super.bostonProgress()!,
      route: PORTLAND_ROUTE_ID,
      stage: this.stage,
      d: this.d,
      direction: this.onCoast ? this.coastDirection : this.north !== this.back ? (-1 as const) : (1 as const),
      carry: this.carry,
    }
  }
  override toggleHold() {
    return !this.bostonDeparture || (!this.turning && this.stage !== 'coastTurn' && this.phase === 'dwelling') ? super.toggleHold() : this.hold
  }
  protected override mayDepart(): boolean {
    return !this.bostonDeparture || this.stage === 'launch' ? super.mayDepart()
      : this.phase === 'dwelling' && !this.turning && this.stage !== 'coastTurn' && !this.waitsForLeg()
  }
  override departNow(): StationMotionEvents {
    if (!this.bostonDeparture || this.stage === 'launch') return super.departNow()
    if (!this.mayDepart()) return {}
    return { departedFromStation: this.leavePlatform() }
  }
  private leavePlatform() {
    const from = this.getNextStation()
    this.hold = this.announced = false
    this.back = this.stage === 'ptcBack'
    if (this.stage === 'freeport' || this.stage === 'brunswick') {
      this.nextStationIndex = this.stage === 'freeport' ? BRUNSWICK : FREEPORT
      this.stage = 'extension'
    } else {
      this.nextStationIndex = this.back ? SOUTH : this.stage === 'end' ? FREEPORT : PORTLAND
      this.stage = this.back ? 'north' : this.stage === 'end' ? 'spur' : 'coast'
    }
    this.phase = 'departing'
    this.dwellRemainingSec = this.dwellElapsedSec = 0
    this.publish()
    return from
  }
  private way() {
    const shore = this.onCoast, finalLeg = shore ? this.east || this.coastDirection < 0 : (this.stage === 'north') !== this.back,
      sign = shore ? this.coastDirection : finalLeg ? -1 : 1
    const goal = shore ? (finalLeg ? this.coastGoal : rail.change) : finalLeg ? (this.back ? 0 : rail.end) : rail.stop
    return { shore, finalLeg, sign, goal }
  }
  protected override lineLimitMs(runM: number) {
    if (!this.bostonDeparture) return super.lineLimitMs(runM)
    const { shore, sign } = this.way(), leg = this.stage === 'north' ? 'north' : 'west'
    // On return, brake before entering the tighter limit at Tower 1.
    return shore ? coastLimit(this.d + sign * runM, this.shoreTrack, sign) : this.back
      ? Math.min(portlandLimitMs(leg, this.d, true), portlandLimitMs(leg, this.d + sign * runM, true))
      : portlandLimitMs(leg, this.d)
  }
  protected override metresToHalt() {
    if (!this.bostonDeparture) return super.metresToHalt()
    const { goal, sign } = this.way()
    return (goal - this.d) * sign
  }
  /** Stands at the end of this run. Returns the station there, or null where the train only turns. */
  private halt() {
    const { shore, finalLeg, sign, goal } = this.way()
    if (sign === 1) this.backM += goal - this.d
    this.d = goal
    this.speedMs =
      this.accelerationMs2 =
      this.tractionEffort =
      this.dwellElapsedSec =
        0
    this.phase = 'dwelling'
    this.dwellRemainingSec = finalLeg ? this.dwellDurationSec : TURN_SEC
    if (!finalLeg) {
      this.stage = shore ? 'coastTurn' : 'secured'
      return null
    }
    const station = this.getNextStation()
    if (shore ? this.east && this.nextStationIndex === BRUNSWICK && isStationOpen(BRUNSWICK) : this.back) {
      this.bostonDeparture = false
      super.startAtStationDwell(shore ? BRUNSWICK : SOUTH, this.dwellDurationSec)
    } else if (shore) {
      this.stage = this.east ? this.nextStationIndex === BRUNSWICK ? 'brunswick' : 'freBack'
        : this.nextStationIndex === FREEPORT ? 'freeport' : 'ptcBack'
    } else this.stage = 'end'
    return station
  }
  private leaveTurn() {
    this.stage = this.stage !== 'coastTurn' ? this.back ? 'west' : 'north' : this.nextStationIndex === FREEPORT ? 'coast' : 'spur'
    this.phase = 'departing'
  }
  protected override runPastStops(metres: number): number {
    if (!this.bostonDeparture) {
      const inbound = this.heading < 0, rest = super.runPastStops(metres)
      if (this.phase === 'dwelling') this.joinBranchHere(inbound)
      return rest
    }
    if (this.stage === 'launch') {
      this.stage = 'west'
      this.nextStationIndex = PORTLAND
      this.hold = false
      this.dwellRemainingSec = this.dwellElapsedSec = 0
    } else if (this.turning || this.stage === 'coastTurn') this.leaveTurn()
    else if (this.phase === 'dwelling') this.leavePlatform()
    this.phase = 'cruising'
    const { sign } = this.way(), left = this.metresToHalt(), run = Math.min(metres, left)
    this.d += sign * run
    if (sign === 1) this.backM += run
    if (metres > left) this.halt()
    if (this.bostonDeparture) this.publish()
    return metres - run
  }
  /** At South and at Brunswick the ride goes over to the branch. */
  private joinBranchHere(inbound: boolean) {
    const { index } = this.getNextStation()
    if (index === SOUTH) this.joinBranch()
    else if (index === BRUNSWICK && inbound) this.joinBranchAtBrunswick()
  }
  override step(seconds: number): StationMotionEvents {
    if (!this.bostonDeparture) {
      const previousS = this.s, inbound = this.heading < 0
      const events = super.step(seconds)
      // The last few centimetres snap to the platform without calling advance().
      if (events.arrivedAtStation && inbound) this.backM += previousS - this.s
      if (events.arrivedAtStation) this.joinBranchHere(inbound)
      return events
    }
    const events: StationMotionEvents = {}
    if (!Number.isFinite(seconds)) return events
    seconds = this.stepFixedSpeed(seconds)
    if (seconds <= 0) return events
    // The fixed speed can end on the other line.
    if (!this.bostonDeparture) return super.step(seconds)
    if (this.phase === 'dwelling' && this.hold) {
      this.dwellElapsedSec += seconds
      return events
    }
    const ticks = this.carry + seconds * 45
    this.carry = ticks - Math.floor(ticks)
    const wholeTicks = Math.floor(ticks)
    for (let i = 0; i < wholeTicks; i++) {
      if (this.stage === 'coastTurn') {
        this.dwellRemainingSec = Math.max(0, this.dwellRemainingSec - dt)
        if (!this.dwellRemainingSec) this.leaveTurn()
        continue
      }
      if (this.stage === 'end' || this.stage === 'freeport' || this.stage === 'ptcBack' || this.stage === 'freBack' || this.stage === 'brunswick') {
        this.dwellElapsedSec += dt
        this.countDeparture(dt, events)
        if (!this.dwellRemainingSec) Object.assign(events, this.departNow())
        continue
      }
      if (this.stage === 'launch') {
        this.regularStep = true
        try {
          Object.assign(events, super.step(dt))
        } finally {
          this.regularStep = false
        }
        delete events.approachingStation
        this.backM += SOUTH_S - this.s - this.d
        this.d = SOUTH_S - this.s
        if (this.d >= 850) this.stage = 'west'
        continue
      }
      if (this.turning) {
        this.dwellRemainingSec = Math.max(0, this.dwellRemainingSec - dt)
        this.dwellElapsedSec += dt
        if (this.dwellRemainingSec <= TURN_SEC / 2) this.stage = 'changed'
        if (this.dwellRemainingSec === 0) {
          this.leaveTurn()
          this.dwellElapsedSec = 0
        }
        continue
      }
      const { finalLeg, sign } = this.way(),
        left = this.metresToHalt(),
        h = brake * dt,
        v = this.speedMs,
        limit = this.lineLimitMs(v * dt)
      const envelope = (Math.sqrt(Math.max(0, h * h + 8 * brake * left - 4 * h * v)) - h) / 2
      if (envelope <= 0) {
        if (left > h * dt + 1e-7 || v > h + 1e-6) throw Error('Brake envelope')
        const station = this.halt()
        if (station) events.arrivedAtStation = station
        if (this.bostonDeparture) continue
        this.dwellElapsedSec = (wholeTicks - i - 1) * dt
        this.dwellRemainingSec = Math.max(0, this.dwellRemainingSec - this.dwellElapsedSec)
        return events
      }
      if (finalLeg && !this.announced && left <= APPROACH_TRIGGER_M) {
        this.announced = true
        events.approachingStation = this.getNextStation()
      }
      this.dragDecelMps2 = computeDavisDragMps2(v)
      this.speedMs = Math.min(
        Math.max(limit, v - LINE_BRAKE_MPS2 * dt),
        envelope,
        v + dt * (0.42 - this.dragDecelMps2),
      )
      this.accelerationMs2 = (this.speedMs - v) / dt
      if (this.accelerationMs2 < -brake - 0.00005) throw Error('Brake limit')
      this.effectiveTargetKmh = limit * 3.6
      this.tractionEffort = this.accelerationMs2 > 0 ? 0.42 : Math.max(-1, Math.min(0, (this.accelerationMs2 + this.dragDecelMps2) / 1.05))
      if (this.speedMs === envelope) this.phase = 'braking'
      else if (this.phase !== 'departing' || this.speedMs >= limit) this.phase = 'cruising'
      const run = (v + this.speedMs) * dt / 2
      this.d += sign * run
      if (sign === 1) this.backM += run
    }
    this.publish()
    return events
  }
}
