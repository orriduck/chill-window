import type { StationPhase } from '../store/trainStore'
import {
  STATION_SPACING_M,
  getStationDescriptor,
  type StationDescriptor
} from '../world/BiomeRegistry'

export const APPROACH_TRIGGER_M = 850
export const BRAKING_TRIGGER_M = 360
export const DEFAULT_DWELL_SEC = 28
export const INITIAL_BOOT_DWELL_SEC = 16
export const DEPARTURE_CHIME_LEAD_SEC = 2.6

export interface StationMotionEvents {
  arrivedAtStation?: StationDescriptor
  departureChimeFor?: StationDescriptor
  departedFromStation?: StationDescriptor
  approachingStation?: StationDescriptor
}

export interface StationMotionSnapshot {
  s: number
  speedMs: number
  speedKmh: number
  accelerationMs2: number
  phase: StationPhase
  hold: boolean
  dwellRemainingSec: number
  dwellElapsedSec: number
  doorsOpen: boolean
  nextStation: StationDescriptor
  distanceToNextStationM: number
  currentStation: StationDescriptor | null
}

/**
 * Deterministic smooth S-curve railway stop-start kinematics:
 * `cruising -> approaching -> braking -> dwelling -> departing -> cruising`
 * Guarantees exact stop alignment at `s === nextStation.stopS` with zero overshoot or creep.
 */
export class StationMotion {
  public s = 220 // Start 220m into Nordic Alpine Glacier so curved track & viaduct lie ahead
  public speedMs = 85 / 3.6
  public accelerationMs2 = 0
  public phase: StationPhase = 'cruising'
  public hold = false
  public dwellRemainingSec = 0
  public dwellElapsedSec = 0
  public nextStationIndex = 1
  public targetCruiseKmh = 85
  public dwellDurationSec = DEFAULT_DWELL_SEC

  private departureChimeFired = false
  private approachNotifiedIdx = -1

  constructor(initialS = 220, initialCruiseKmh = 85) {
    this.s = Math.max(0, initialS)
    this.targetCruiseKmh = initialCruiseKmh
    this.speedMs = initialCruiseKmh / 3.6
    this.nextStationIndex = Math.max(1, Math.floor(this.s / STATION_SPACING_M) + 1)
  }

  public getNextStation(): StationDescriptor {
    return getStationDescriptor(this.nextStationIndex)
  }

  public getCurrentStation(): StationDescriptor | null {
    if (this.phase === 'dwelling') return this.getNextStation()
    if (this.phase === 'departing') {
      return getStationDescriptor(Math.max(1, this.nextStationIndex - 1))
    }
    return null
  }

  public setTargetCruiseKmh(kmh: number): void {
    this.targetCruiseKmh = Math.max(30, Math.min(140, kmh))
  }

  public setHold(hold: boolean): void {
    this.hold = hold
  }

  public toggleHold(): boolean {
    this.hold = !this.hold
    return this.hold
  }

  /**
   * Immediately release dwell & begin smooth traction departure from the platform.
   */
  public departNow(): StationMotionEvents {
    const events: StationMotionEvents = {}
    if (this.phase !== 'dwelling') return events
    const departingStation = this.getNextStation()
    this.hold = false
    this.dwellRemainingSec = 0
    this.dwellElapsedSec = 0
    this.phase = 'departing'
    this.nextStationIndex += 1
    this.departureChimeFired = false
    events.departedFromStation = departingStation
    return events
  }

  /**
   * Jump cleanly onto the approach of the next station (or a specific station index)
   * at 230m before the platform so the user can watch the smooth braking glide into the stop.
   */
  public jumpToStationApproach(stationIndex?: number): StationDescriptor {
    if (typeof stationIndex === 'number') {
      this.nextStationIndex = Math.max(1, Math.floor(stationIndex))
    } else if (this.phase === 'dwelling') {
      this.nextStationIndex += 1
    }
    const st = this.getNextStation()
    this.s = st.stopS - 230
    this.speedMs = Math.min(this.targetCruiseKmh / 3.6, 62 / 3.6)
    this.accelerationMs2 = -0.65
    this.phase = 'braking'
    this.hold = false
    this.dwellRemainingSec = 0
    this.approachNotifiedIdx = st.index
    return st
  }

  /**
   * Initialize the train calmly docked & dwelling at a station platform on fresh boot
   * (`speedMs = 0`, `phase = 'dwelling'`, `dwellRemainingSec = 16s`, Hold & Depart immediately active).
   */
  public startAtStationDwell(stationIndex = 1, dwellSec = INITIAL_BOOT_DWELL_SEC): StationDescriptor {
    this.nextStationIndex = Math.max(1, Math.floor(stationIndex))
    const st = this.getNextStation()
    this.s = st.stopS
    this.speedMs = 0
    this.accelerationMs2 = 0
    this.phase = 'dwelling'
    this.hold = false
    this.dwellRemainingSec = dwellSec
    this.dwellElapsedSec = 2.0 // Already settled at platform on boot so doors are invitingly open
    this.departureChimeFired = false
    this.approachNotifiedIdx = st.index
    return st
  }

  /**
   * Snap cleanly onto exact platform alignment (`s === stopS`, `v === 0`, `dwelling`).
   */
  public jumpToStationDwell(stationIndex?: number): StationDescriptor {
    if (typeof stationIndex === 'number') {
      this.nextStationIndex = Math.max(1, Math.floor(stationIndex))
    }
    const st = this.getNextStation()
    this.s = st.stopS
    this.speedMs = 0
    this.accelerationMs2 = 0
    this.phase = 'dwelling'
    this.dwellRemainingSec = this.dwellDurationSec
    this.dwellElapsedSec = 2.0
    this.departureChimeFired = false
    this.approachNotifiedIdx = st.index
    return st
  }

  /**
   * Jump to a specific cruising arc-length (e.g. Alpine or Fjord viaduct showcase).
   */
  public jumpToCruisingS(targetS: number): void {
    this.s = Math.max(0, targetS)
    this.nextStationIndex = Math.max(1, Math.floor(this.s / STATION_SPACING_M) + 1)
    this.speedMs = this.targetCruiseKmh / 3.6
    this.accelerationMs2 = 0
    this.phase = 'cruising'
    this.hold = false
    this.dwellRemainingSec = 0
    this.departureChimeFired = false
    this.approachNotifiedIdx = -1
  }

  public step(rawDt: number): StationMotionEvents {
    const dt = Math.max(0, Math.min(0.1, rawDt))
    const events: StationMotionEvents = {}
    if (dt <= 0) return events

    const prevSpeed = this.speedMs
    const cruiseMs = this.targetCruiseKmh / 3.6
    const nextSt = this.getNextStation()
    const dist = nextSt.stopS - this.s

    if (this.phase === 'dwelling') {
      this.s = nextSt.stopS
      this.speedMs = 0
      this.accelerationMs2 = 0
      this.dwellElapsedSec += dt

      if (!this.hold) {
        this.dwellRemainingSec = Math.max(0, this.dwellRemainingSec - dt)
        if (!this.departureChimeFired && this.dwellRemainingSec <= DEPARTURE_CHIME_LEAD_SEC) {
          this.departureChimeFired = true
          events.departureChimeFor = nextSt
        }
        if (this.dwellRemainingSec <= 0) {
          this.phase = 'departing'
          this.nextStationIndex += 1
          this.dwellElapsedSec = 0
          this.departureChimeFired = false
          events.departedFromStation = nextSt
        }
      }
      return events
    }

    if (this.phase === 'departing') {
      // Smooth electric EMU traction curve (0 -> cruiseMs)
      const accel = 0.52 + 0.35 * Math.min(1, this.speedMs / 6.0)
      this.speedMs = Math.min(cruiseMs, this.speedMs + accel * dt)
      this.s += this.speedMs * dt
      this.accelerationMs2 = (this.speedMs - prevSpeed) / dt

      if (this.speedMs >= cruiseMs * 0.72) {
        this.phase = 'cruising'
      }
      return events
    }

    // Check transitions into approaching / braking
    if (dist <= BRAKING_TRIGGER_M) {
      this.phase = 'braking'
      if (this.approachNotifiedIdx !== nextSt.index) {
        this.approachNotifiedIdx = nextSt.index
        events.approachingStation = nextSt
      }
    } else if (dist <= APPROACH_TRIGGER_M) {
      this.phase = 'approaching'
      if (this.approachNotifiedIdx !== nextSt.index) {
        this.approachNotifiedIdx = nextSt.index
        events.approachingStation = nextSt
      }
    } else {
      this.phase = 'cruising'
    }

    if (this.phase === 'cruising') {
      const diff = cruiseMs - this.speedMs
      const maxAccel = diff >= 0 ? 0.75 : 1.05
      const delta = Math.max(-maxAccel * dt, Math.min(maxAccel * dt, diff))
      this.speedMs = Math.max(0, this.speedMs + delta)
      this.s += this.speedMs * dt
    } else if (this.phase === 'approaching') {
      // Gently bleed down toward 75% cruise or 66 km/h before final braking curve
      const approachCap = Math.min(cruiseMs, 66 / 3.6)
      const t = Math.max(0, Math.min(1, (APPROACH_TRIGGER_M - dist) / (APPROACH_TRIGGER_M - BRAKING_TRIGGER_M)))
      const targetV = cruiseMs + (approachCap - cruiseMs) * (t * t * (3 - 2 * t))
      const diff = targetV - this.speedMs
      const maxDelta = 1.15 * dt
      this.speedMs = Math.max(2.0, this.speedMs + Math.max(-maxDelta, Math.min(maxDelta, diff)))
      this.s += this.speedMs * dt
    } else if (this.phase === 'braking') {
      // Exact S-curve braking envelope targeting v = 0 at exact dist = 0 with zero overshoot!
      if (dist <= 0.12) {
        this.s = nextSt.stopS
        this.speedMs = 0
        this.accelerationMs2 = 0
        this.phase = 'dwelling'
        this.dwellRemainingSec = this.dwellDurationSec
        this.dwellElapsedSec = 0
        this.departureChimeFired = false
        events.arrivedAtStation = nextSt
        return events
      }

      // Kinematical envelope v_env = sqrt(2 * a_comfort * dist) with soft final feathering
      const aComfort = 0.62
      const rawEnv = Math.sqrt(2 * aComfort * Math.max(0, dist))
      const feather = dist < 18 ? 0.62 + 0.38 * (dist / 18) : 1.0
      const desiredV = Math.min(cruiseMs, Math.max(0.45, rawEnv * feather))

      const maxBrakeRate = 1.45
      if (this.speedMs > desiredV) {
        this.speedMs = Math.max(desiredV, this.speedMs - maxBrakeRate * dt)
      } else {
        this.speedMs = Math.min(desiredV, this.speedMs + 0.45 * dt)
      }

      const stepDist = this.speedMs * dt
      if (stepDist >= dist) {
        this.s = nextSt.stopS
        this.speedMs = 0
        this.accelerationMs2 = -prevSpeed / dt
        this.phase = 'dwelling'
        this.dwellRemainingSec = this.dwellDurationSec
        this.dwellElapsedSec = 0
        this.departureChimeFired = false
        events.arrivedAtStation = nextSt
        return events
      }

      this.s += stepDist
    }

    this.accelerationMs2 = (this.speedMs - prevSpeed) / dt
    return events
  }

  public getSnapshot(): StationMotionSnapshot {
    const nextStation = this.getNextStation()
    const doorsOpen =
      this.phase === 'dwelling' &&
      this.dwellElapsedSec >= 0.8 &&
      (this.hold || this.dwellRemainingSec > DEPARTURE_CHIME_LEAD_SEC)
    return {
      s: this.s,
      speedMs: this.speedMs,
      speedKmh: this.speedMs * 3.6,
      accelerationMs2: this.accelerationMs2,
      phase: this.phase,
      hold: this.hold,
      dwellRemainingSec: this.dwellRemainingSec,
      dwellElapsedSec: this.dwellElapsedSec,
      doorsOpen,
      nextStation,
      distanceToNextStationM: Math.max(0, nextStation.stopS - this.s),
      currentStation: this.getCurrentStation()
    }
  }
}
