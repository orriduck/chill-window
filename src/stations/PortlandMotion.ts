import {
  APPROACH_TRIGGER_M,
  StationMotion as Regular,
  computeDavisDragMps2,
  type StationMotionEvents,
} from './StationMotion'
import { getStationDescriptor } from '../world/BiomeRegistry'
import { PORTLAND_ROUTE_ID, type BostonProgress, type PortlandStage } from '../store/trainStore'
import { SOUTH, SOUTH_S } from '../world/boston/BostonService'
import { PortlandRoute } from '../world/boston/portland/route'
import { LINE_BRAKE_MPS2, PORTLAND_MAX_MS, portlandLimitMs, portlandSecondsLeft } from '../world/boston/portland/speed'
import { portlandGeometry as rail } from '../world/boston/portland/geometry'
import { portlandStops } from '../world/boston/portlandStops'

const dt = 1 / 45,
  brake = 0.52
/** Stand at Worcester while the driver walks to the other cab. */
export const TURN_SEC = 45
const stops = [
  { ...portlandStops[0], stopS: SOUTH_S, latDeg: 42.352271, lonDeg: -71.055242 },
  { ...portlandStops[1], stopS: SOUTH_S - rail.end, latDeg: 43.6533124, lonDeg: -70.2913568 },
].map((s, i) => ({
  ...getStationDescriptor(SOUTH),
  ...s,
  index: SOUTH + i,
  signTitle: s.name,
  localName: s.name,
  trunkName: 'Boston–Portland',
}))

// The world coordinate always has the same orientation. Only the leading end changes.
export class PortlandMotion extends Regular {
  readonly portlandRoute = new PortlandRoute()
  stage: PortlandStage = 'launch'
  private d = 0
  private carry = 0
  private regularStep = false
  private announced = false
  constructor(s: number, kmh: number, saved?: BostonProgress) {
    super(SOUTH_S, kmh)
    this.startFromStation(SOUTH - 1)
    if (saved?.route === PORTLAND_ROUTE_ID) {
      this.restore(s, saved)
    } else if (saved?.route === 'south-nec-v1' && SOUTH_S - s >= 0 && SOUTH_S - s < 850) {
      // Positions on the shared approach can continue. Beyond it the old
      // NEC ride has no corresponding location on the Worcester branch.
      this.s = s
      super.startBoston(saved)
      this.d = SOUTH_S - this.s
    }
    this.publish()
  }

  private restore(s: number, saved: Extract<BostonProgress, { route: typeof PORTLAND_ROUTE_ID }>): void {
    if (!Number.isFinite(saved.d) || Math.abs(s - (SOUTH_S - saved.d)) > 0.051 ||
        !(saved.carry >= 0 && saved.carry < 1) ||
        !(saved.speedMs >= 0 && saved.speedMs <= PORTLAND_MAX_MS + 1e-6) ||
        typeof saved.hold !== 'boolean' ||
        !['departing', 'approaching', 'braking', 'cruising', 'dwelling'].includes(saved.phase) ||
        !(saved.dwell >= 0 && saved.dwell <= TURN_SEC)) return
    const north = saved.stage === 'changed' || saved.stage === 'north' || saved.stage === 'end'
    if (saved.direction !== (north ? -1 : 1)) return
    if (saved.stage === 'launch') {
      if (saved.d < 0 || saved.d >= 850 || saved.next < SOUTH || saved.next > SOUTH + 1) return
      this.s = SOUTH_S - saved.d
      super.startBoston(saved)
      this.d = SOUTH_S - this.s
      if (Math.abs(this.d - saved.d) < 0.00001) this.carry = saved.carry
      return
    }
    // Rides saved before v2.4.265 can stand past the stop of today, up to the map point of the station.
    if (north && saved.d >= rail.site - 0.05 && saved.d < rail.end && saved.next > SOUTH) {
      saved = { ...saved, stage: 'end', d: rail.end, speedMs: 0, carry: 0, phase: 'dwelling', dwell: 0, hold: true }
    }
    const parked = saved.stage === 'secured' || saved.stage === 'changed' || saved.stage === 'end'
    const parkedAt = saved.stage === 'end' ? rail.end : rail.stop
    const validPosition = parked
      ? Math.abs(saved.d - parkedAt) < 0.05 && saved.speedMs === 0
      : (saved.stage === 'west' || saved.stage === 'north') &&
        saved.d < rail.stop + (saved.stage === 'north' ? 0.00001 : 0) &&
        saved.d >= (saved.stage === 'west' ? 850 : rail.end)
    // Rides saved before v2.4.273 count Worcester as a stop and wait there on hold.
    if (!validPosition || (saved.hold && !parked) || parked !== (saved.phase === 'dwelling') ||
        saved.next < SOUTH + 1 || saved.next > SOUTH + 2) return
    this.stage = saved.stage
    this.d = parked ? parkedAt : saved.d
    this.carry = saved.carry
    this.speedMs = saved.speedMs
    this.phase = saved.phase
    this.hold = saved.stage === 'end'
    this.dwellRemainingSec = saved.stage === 'secured' || saved.stage === 'changed'
      ? saved.hold ? TURN_SEC / (saved.stage === 'secured' ? 1 : 2) : saved.dwell
      : 0
    this.nextStationIndex = SOUTH + 1
  }

  get north() {
    return this.stage === 'changed' || this.stage === 'north' || this.stage === 'end'
  }
  private get turning() {
    return this.stage === 'secured' || this.stage === 'changed'
  }
  protected override departureLimitKmh(atS: number) {
    return portlandLimitMs('worcester', SOUTH_S - atS) * 3.6
  }
  private publish() {
    this.portlandRoute.leg = this.north ? 'north' : 'worcester'
    this.portlandRoute.distance = this.d
    this.s = SOUTH_S - this.d
  }
  override getNextStation() {
    if (!this.stage || this.regularStep) return super.getNextStation()
    return stops[this.nextStationIndex - SOUTH]
  }
  override getCurrentStation() {
    if (this.phase === 'dwelling') return this.turning ? null : this.getNextStation()
    return this.phase === 'departing' && !this.north ? stops[0] : null
  }
  secondsToPortland(): number {
    if (this.stage === 'end') return 0
    if (this.stage === 'north') return portlandSecondsLeft('north', this.d, this.speedMs)
    const north = portlandSecondsLeft('north', rail.stop, 0)
    return this.turning ? this.dwellRemainingSec + north
      : portlandSecondsLeft('worcester', this.d, this.speedMs) + TURN_SEC + north
  }
  override atServiceEnd() {
    return this.stage === 'end'
  }
  override getSnapshot() {
    const snap = super.getSnapshot()
    // Reuse the published first 850 m acceleration curve without announcing a NEC stop.
    if (this.stage === 'launch' && (snap.phase === 'approaching' || snap.phase === 'braking'))
      snap.phase = 'cruising'
    // The stop at Worcester is no station of the ride: for the passenger the train only stands.
    if (this.turning) snap.phase = 'cruising'
    snap.distanceToNextStationM = snap.phase === 'dwelling' ? 0
      : 2 * rail.stop - rail.end - this.portlandRoute.journeyDistance
    return snap
  }
  override bostonProgress(): BostonProgress {
    return {
      ...super.bostonProgress()!,
      route: PORTLAND_ROUTE_ID,
      stage: this.stage,
      d: this.d,
      direction: this.north ? (-1 as const) : (1 as const),
      carry: this.carry,
    }
  }
  override toggleHold() {
    return this.stage === 'launch' && this.phase === 'dwelling' ? super.toggleHold() : this.hold
  }
  override departNow(): StationMotionEvents {
    return this.stage === 'launch' ? super.departNow() : {}
  }
  override step(seconds: number): StationMotionEvents {
    const events: StationMotionEvents = {}
    if (
      !Number.isFinite(seconds) ||
      seconds <= 0 ||
      this.stage === 'end'
    )
      return events
    if (this.phase === 'dwelling' && this.hold) {
      this.dwellElapsedSec += seconds
      return events
    }
    const ticks = this.carry + seconds * 45
    this.carry = ticks - Math.floor(ticks)
    const wholeTicks = Math.floor(ticks)
    for (let i = 0; i < wholeTicks; i++) {
      if (this.stage === 'launch') {
        this.regularStep = true
        try {
          Object.assign(events, super.step(dt))
        } finally {
          this.regularStep = false
        }
        delete events.approachingStation
        this.d = SOUTH_S - this.s
        if (this.d >= 850) this.stage = 'west'
        continue
      }
      if (this.turning) {
        this.dwellRemainingSec = Math.max(0, this.dwellRemainingSec - dt)
        this.dwellElapsedSec += dt
        if (this.dwellRemainingSec <= TURN_SEC / 2) this.stage = 'changed'
        if (this.dwellRemainingSec === 0) {
          this.stage = 'north'
          this.phase = 'departing'
          this.dwellElapsedSec = 0
        }
        continue
      }
      const north: boolean = this.stage === 'north',
        sign = north ? -1 : 1
      const goal = north ? rail.end : rail.stop
      const left = (goal - this.d) * sign,
        h = brake * dt,
        v = this.speedMs,
        limit = portlandLimitMs(north ? 'north' : 'worcester', this.d)
      const envelope = (Math.sqrt(Math.max(0, h * h + 8 * brake * left - 4 * h * v)) - h) / 2
      if (envelope <= 0) {
        if (left > h * dt + 1e-7 || v > h + 1e-6) throw Error('Brake envelope')
        this.d = goal
        this.speedMs =
          this.accelerationMs2 =
          this.tractionEffort =
          this.dwellElapsedSec =
            0
        this.phase = 'dwelling'
        this.dwellRemainingSec = north ? 0 : TURN_SEC
        this.stage = north ? 'end' : 'secured'
        if (!north) continue
        this.carry = 0
        this.hold = true
        events.arrivedAtStation = this.getNextStation()
        break
      }
      if (north && !this.announced && left <= APPROACH_TRIGGER_M) {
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
      this.tractionEffort = this.accelerationMs2 > 0 ? 0.42 : 0
      if (this.speedMs === envelope) this.phase = 'braking'
      else if (this.phase !== 'departing' || this.speedMs >= limit) this.phase = 'cruising'
      this.d += (sign * (v + this.speedMs) * dt) / 2
    }
    this.publish()
    return events
  }
}
