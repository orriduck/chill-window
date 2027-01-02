import { SOUTH, LAST, bostonStops, bostonLimit, bostonTunnel, bostonGeo, bostonPosition } from '../world/boston/BostonDeparture'
import { SOUTH_S, retiredBostonDistance } from '../world/boston/BostonService'
import { Vector3 } from 'three/webgpu'
import type { BostonProgress, StationPhase } from '../store/trainStore'
import {
  getStationDescriptor,
  type StationDescriptor
} from '../world/BiomeRegistry'
import {
  GLOBAL_LOOP_LENGTH_M,
  GLOBAL_STATION_COUNT,
  STATION_ZONE_LINE_KMH,
  findNextStationIndexAtS,
  getNearestStationAtDistance,
  stationZoneCapAtS
} from '../world/GlobalRailNetwork'
import {
  computeTunnelFactor,
  computeViaductFactor,
  createSubseaTunnelBounds,
  evaluateCurvature,
  evaluateElevation,
  sampleSubseaTunnelBounds
} from '../world/WorldSpline'
import { headingFrom } from '../world/openStations'
import { terminusDepartureS, terminusFoldForStop, terminusFoldNear } from '../world/terminus'
import {
  DEFAULT_BORDER_DECEL_MPS2,
  DEFAULT_BORDER_TARGET_KMH,
  createBorderCrossingSample,
  sampleBorderCrossingAtS,
  type BorderCrossingPhase
} from '../world/borderCrossing'
import { DEPARTURE_CALL_LEAD_SEC, DOORS_CLOSE_LEAD_SEC } from './departureTimes'
import { inPhaseBreak } from '../world/phaseBreaks'
import { DEFAULT_PLAYER_TRAIN_ID, getTrainDesignTopSpeedKmh } from '../rolling-stock/TrainModelRegistry'
import type { FleetModelId } from '../rolling-stock/TrainModelSpec'

export const DEFAULT_CRUISE_KMH = 192
export const MIN_CRUISE_KMH = 60
export const MAX_CRUISE_KMH = 200

export const APPROACH_TRIGGER_M = 3400
export const BRAKING_TRIGGER_M = 1650
export const DEFAULT_DWELL_SEC = 120
export const INITIAL_BOOT_DWELL_SEC = 120
/** The longest stand for the files of the next leg. After it the train leaves with the simple models. */
export const LEG_WAIT_LIMIT_SEC = 120
/** The countdown stands here until the leg is ready. */
export const LEG_WAIT_COUNT_SEC = 7
/** Distance from the departure platform across which traction tapers gently to give leg assets extra compile/load buffer. */
const THROAT_BUFFER_M = 400
const COMFORT_BRAKE_MPS2 = 0.52
/** Smooth kinematic deceleration (m/s^2) when stepping down from subsea design top speed before exiting a portal. */
const SUBSEA_EXIT_DECEL_MPS2 = 0.50
/** Margin before the exit portal (m) where the train finishes settling to exterior line speed. */
const SUBSEA_EXIT_MARGIN_M = 260
/** Smooth kinematic deceleration (m/s^2) from subsea design top speed into the 1,800 m border approach zone. */
const SUBSEA_BORDER_PRE_DECEL_MPS2 = 0.52
/** Entry ramp distance (m) inside a subsea portal across which target speed blends to train design top speed. */
const SUBSEA_ENTRY_RAMP_M = 180
/** High-speed aerodynamic taper threshold (200 km/h) preserving legacy drag verbatim below 200 km/h. */
const HIGH_SPEED_AERO_KNEE_MS = 200 / 3.6

export interface StationMotionEvents {
  arrivedAtStation?: StationDescriptor
  /** The door warning starts */
  departureCallFor?: StationDescriptor
  /** The doors start to close, after the warning */
  doorsClosingFor?: StationDescriptor
  departedFromStation?: StationDescriptor
  approachingStation?: StationDescriptor
}

export interface StationMotionSnapshot {
  s: number
  speedMs: number
  speedKmh: number
  accelerationMs2: number
  /** Normalized electric drive effort: `-1` full regenerative brake, `0` coasting, `+1` full traction */
  tractionEffort: number
  /** True during natural aerodynamic/rolling coast phases between traction pulls */
  isCoasting: boolean
  /** Instantaneous Davis aerodynamic + rolling resistance deceleration magnitude (m/s^2, >= 0) */
  dragDecelMps2: number
  /** Local mainline railway vertical grade in percent (`+` uphill, `-` downhill) */
  gradePct: number
  /** Track-aware target speed envelope (km/h) accounting for curves, viaducts & tunnels */
  effectiveTargetKmh: number
  /** True in a neutral section of the overhead line, at a border or at a phase break (VCB open: tractionEffort === 0) */
  inNeutralSection: boolean
  /** Border crossing power factor (`1` normal, `0` inside neutral section) */
  borderPowerFactor: number
  phase: StationPhase
  hold: boolean
  dwellRemainingSec: number
  dwellElapsedSec: number
  doorsOpen: boolean
  nextStation: StationDescriptor
  distanceToNextStationM: number
  currentStation: StationDescriptor | null
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * Compute Davis aerodynamic + rolling resistance deceleration (m/s^2) for a 16-car SBB Giruno express.
 * Includes mild tunnel aerodynamic piston resistance (+24% aero drag inside mountain tunnels).
 */
export function computeDavisDragMps2(speedMs: number, tunnelFactor = 0): number {
  const v = Math.max(0, speedMs)
  if (v < 0.01) return 0
  const tunnelAeroScale = 1 + clamp(tunnelFactor, 0, 1) * 0.24
  const v0 = HIGH_SPEED_AERO_KNEE_MS
  const aeroV2 = v <= v0 ? v * v : v0 * v0 + 0.30 * (v * v - v0 * v0)
  return 0.014 + 0.00028 * v + 0.000068 * tunnelAeroScale * aeroV2
}

/**
 * Maximum available electric EMU traction acceleration (m/s^2) as a function of speed:
 * gentle passenger-comfort launch off the platform transitioning into a high-speed constant-power curve
 * scaled to the active train's design top speed above 162 km/h.
 */
function computeMaxTractionAccelMps2(speedMs: number, designTopSpeedKmh = MAX_CRUISE_KMH): number {
  const v = Math.max(0, speedMs)
  const launchEnvelope = 0.56 + 0.44 * smoothstep(0, 10, v)
  const highSpeedBlend = smoothstep(45, 55, v)
  const kneeScale = 1 + (Math.max(1, designTopSpeedKmh / 185) - 1) * highSpeedBlend
  const powerTaper = 1.14 / (1 + Math.pow(v / (62 * kneeScale), 1.15))
  return powerTaper * launchEnvelope
}

/**
 * Deterministic SBB Giruno high-speed railway kinematics (`160–200 km/h`) with realistic
 * Davis aerodynamic/rolling drag, grade gravity, natural power -> coast -> re-power cruise cycles,
 * curve/viaduct/tunnel speed moderation, and exact S-curve regenerative braking alignment:
 * `cruising -> approaching -> braking -> dwelling -> departing -> cruising`
 */
export class StationMotion {
  public s = 220
  public speedMs = DEFAULT_CRUISE_KMH / 3.6
  public accelerationMs2 = 0
  public tractionEffort = 0
  public isCoasting = false
  public dragDecelMps2 = 0
  public gradePct = 0
  public effectiveTargetKmh = DEFAULT_CRUISE_KMH
  public inNeutralSection = false
  public borderPowerFactor = 1
  public phase: StationPhase = 'cruising'
  public hold = false
  public dwellRemainingSec = 0
  public dwellElapsedSec = 0
  public nextStationIndex = 1
  public targetCruiseKmh = DEFAULT_CRUISE_KMH
  public dwellDurationSec = DEFAULT_DWELL_SEC
  public trainModelId: FleetModelId = DEFAULT_PLAYER_TRAIN_ID

  /** False while the files of the next leg still download. */
  public legReady = true

  public bostonDeparture = false
  /** The way along the route. `-1` goes back over the same track, last car first; no car changes its place. */
  public heading: 1 | -1 = 1
  /** Metres run with `heading` -1, where `s` goes down. */
  public backM = 0
  /** Debug only: the train holds this speed and takes no notice of stops, limits and waits. */
  private fixedKmh: number | null = null
  /** The fixed speed is off, but the train still slows to the line limit or runs past a stop it cannot reach. */
  private releasing = false
  private passesStop = false
  private departedFromS: number | null = null
  private readonly localStations = new Map<number, StationDescriptor>()
  private readonly borderScratch = createBorderCrossingSample()
  private readonly subseaScratch = createSubseaTunnelBounds()

  public startBoston(saved?: BostonProgress): void {
    this.bostonDeparture = true
    const stop = saved && bostonStops[saved.next - SOUTH]
    const previous = saved && bostonStops[saved.next - SOUTH - 1]
    if (!saved || !stop || typeof saved.hold !== 'boolean' ||
        !Number.isFinite(saved.dwell) || saved.dwell < 0 || saved.dwell > Math.max(LEG_WAIT_LIMIT_SEC, this.dwellDurationSec, INITIAL_BOOT_DWELL_SEC) ||
        !Number.isFinite(saved.speedMs) || saved.speedMs < 0 || saved.speedMs > MAX_CRUISE_KMH / 3.6 ||
        (saved.phase === 'dwelling'
          ? Math.abs(this.s - stop.stopS) > 0.06 || saved.speedMs !== 0
          : !previous || this.s > previous.stopS + 0.06 || this.s < stop.stopS - 0.06 ||
            !['departing', 'approaching', 'braking', 'cruising'].includes(saved.phase))) {
      this.startAtStationDwell(SOUTH)
      return
    }
    this.phase = saved.phase
    this.nextStationIndex = saved.next
    this.speedMs = saved.speedMs
    this.dwellRemainingSec = saved.dwell
    this.hold = saved.hold || this.atServiceEnd()
    if (this.phase === 'dwelling') this.s = stop.stopS
    this.refreshTrackTelemetry()
  }

  public bostonProgress(): BostonProgress | undefined {
    if (!this.bostonDeparture) return
    return { route: 'south-nec-v1', next: this.nextStationIndex, phase: this.phase,
      speedMs: this.speedMs, dwell: this.dwellRemainingSec, hold: this.hold }
  }

  public atBostonEnd(): boolean {
    return this.bostonDeparture && this.nextStationIndex === LAST && this.phase === 'dwelling'
  }

  public atServiceEnd(): boolean {
    return this.atBostonEnd()
  }

  /** Where the train goes from the next stop, or from the platform it stands at. */
  public stopAfterNext(): number {
    return this.nextStationIndex + (this.bostonDeparture ? 1 : headingFrom(this.nextStationIndex - 1, this.heading))
  }

  /** The stop the train comes from while it runs. */
  public stopBefore(): number {
    return this.nextStationIndex - (this.bostonDeparture ? 1 : this.heading)
  }

  public waitsForLeg(): boolean {
    return this.phase === 'dwelling' && !this.legReady && this.dwellElapsedSec < LEG_WAIT_LIMIT_SEC
  }

  protected countDeparture(dt: number, events: StationMotionEvents): void {
    const before = this.dwellRemainingSec
    const now = this.dwellRemainingSec = Math.max(this.waitsForLeg() ? LEG_WAIT_COUNT_SEC : 0, before - dt)
    const passes = (sec: number) => before > sec && now <= sec
    if (passes(DEPARTURE_CALL_LEAD_SEC)) events.departureCallFor = this.getNextStation()
    if (passes(DOORS_CLOSE_LEAD_SEC)) events.doorsClosingFor = this.getNextStation()
  }

  /** The doors are open at a platform until the call ends. */
  protected atOpenDoors(): boolean {
    return this.phase === 'dwelling' && this.dwellElapsedSec >= 0.8 && (this.hold || this.dwellRemainingSec > DOORS_CLOSE_LEAD_SEC)
  }

  private stationAt(index: number): StationDescriptor {
    if (!this.bostonDeparture || index === SOUTH) return getStationDescriptor(index)
    const cached = this.localStations.get(index)
    if (cached) return cached
    const stop = bostonStops[index - SOUTH]
    const { lat, lon } = bostonGeo(bostonPosition(stop.stopS, new Vector3()))
    const station = { ...getStationDescriptor(SOUTH), ...stop, index, signTitle: stop.name, localName: stop.name,
      trunkName: 'Northeast Corridor', latDeg: lat, lonDeg: lon }
    this.localStations.set(index, station)
    return station
  }

  private approachNotifiedIdx = -1

  constructor(initialS = 0, initialCruiseKmh = DEFAULT_CRUISE_KMH, savedBoston?: BostonProgress) {
    this.s = Math.max(0, initialS)
    this.targetCruiseKmh = clamp(initialCruiseKmh, MIN_CRUISE_KMH, MAX_CRUISE_KMH)
    this.speedMs = this.targetCruiseKmh / 3.6
    this.effectiveTargetKmh = this.targetCruiseKmh
    this.nextStationIndex = findNextStationIndexAtS(this.s)
    // The main line and the Boston branch overlap numerically.
    if (savedBoston || retiredBostonDistance(this.s)) this.startBoston(savedBoston)
    else if (this.s % GLOBAL_LOOP_LENGTH_M === SOUTH_S) this.startAtStationDwell(this.nextStationIndex - 1)
    else this.refreshTrackTelemetry()
  }

  private get direction(): 1 | -1 {
    return this.bostonDeparture ? -1 : this.heading
  }

  /** Runs `metres` on, the way the train goes. */
  public advance(metres: number): void {
    this.s += this.direction * metres
    if (!this.bostonDeparture && this.heading < 0) this.backM += metres
  }

  /** Metres to the stop. Back at a reversing station the train comes in on the far side of the fold. */
  public distanceToStop(): number {
    const { index, stopS } = this.getNextStation()
    const fold = !this.bostonDeparture && this.heading < 0 ? terminusFoldForStop(index, stopS) : null
    return this.direction * ((fold ? terminusDepartureS(fold) : stopS) - this.s)
  }

  /** Metres to the next stop, or since the last one if that is nearer. */
  public distanceToNearestStop(): number {
    if (this.phase === 'dwelling') return 0
    const since = this.departedFromS === null ? Infinity : Math.abs(this.s - this.departedFromS)
    return Math.min(Math.max(0, this.distanceToStop()), since)
  }

  /** `s` returns to the stop, on the same spot of the platform, and at the end of the open stations the train turns. */
  private standAtStop(): void {
    this.s = this.getNextStation().stopS
    this.phase = 'dwelling'
    // The global spline ends at South's buffer. The Portland service takes over here.
    if (!this.bostonDeparture) this.heading = (this.nextStationIndex - 1) % GLOBAL_STATION_COUNT === SOUTH - 1
      ? -1 : headingFrom(this.nextStationIndex - 1, this.heading)
  }

  protected departureLimitKmh(atS: number): number {
    return Math.min(this.targetCruiseKmh, bostonLimit(atS))
  }

  private sampleTrackContext(atS: number): {
    grade: number
    tunnelFactor: number
    viaductFactor: number
    inSubseaTunnel: boolean
    localTargetKmh: number
    borderPhase: BorderCrossingPhase
    neutralEntryM: number
    inNeutralSection: boolean
    inPhaseBreak: boolean
    borderPowerFactor: number
    borderTargetKmh: number
  } {
    if (this.bostonDeparture) return {
      grade: 0, tunnelFactor: bostonTunnel(atS), viaductFactor: 0,
      inSubseaTunnel: false,
      localTargetKmh: this.departureLimitKmh(atS),
      borderPhase: 'none',
      neutralEntryM: Infinity,
      inNeutralSection: false,
      inPhaseBreak: false,
      borderPowerFactor: 1,
      borderTargetKmh: DEFAULT_BORDER_TARGET_KMH
    }
    const yPrev = evaluateElevation(Math.max(0, atS - 8))
    const yNext = evaluateElevation(atS + 8)
    const ahead = this.heading
    const grade = ahead * clamp((yNext - yPrev) / 16, -0.025, 0.025)

    const curCurv = Math.abs(evaluateCurvature(atS))
    const aheadCurv = Math.abs(evaluateCurvature(atS + ahead * 260))
    const absCurv = Math.max(curCurv, aheadCurv * 0.88)

    const viaductFactor = Math.max(
      computeViaductFactor(atS),
      computeViaductFactor(atS + ahead * 280) * 0.86
    )
    const tunnelFactor = Math.max(
      computeTunnelFactor(atS),
      computeTunnelFactor(atS + ahead * 320) * 0.90
    )
    const subsea = sampleSubseaTunnelBounds(atS, ahead, this.subseaScratch)

    // Open valley / straight mainline cruise targets 185–200 km/h (centered on user's targetCruiseKmh,
    // breathing naturally up to 198 km/h on straight open stretches when set near default 192 km/h).
    const openBonus = this.targetCruiseKmh >= 184 ? Math.min(6, MAX_CRUISE_KMH - this.targetCruiseKmh) : 0
    const straightFactor = 1.0 - smoothstep(0.00055, 0.00175, absCurv)
    const openMaxKmh = Math.min(MAX_CRUISE_KMH, this.targetCruiseKmh + openBonus)
    let envKmh = this.targetCruiseKmh + openBonus * straightFactor

    // Moderate curves smoothly trim open-line target into ~156–170 km/h
    const curveSlow = smoothstep(0.00075, 0.00192, absCurv)
    const curveLimitKmh = 196 - curveSlow * 34 // 196 -> 162 km/h
    envKmh = Math.min(envKmh, curveLimitKmh)

    // Viaducts & mountain tunnels smoothly moderate target into 148–168 km/h
    if (viaductFactor > 0.02) {
      const viaductLimitKmh = 196 - smoothstep(0.02, 0.55, viaductFactor) * 30 // -> 166 km/h
      envKmh = Math.min(envKmh, viaductLimitKmh)
    }

    const border = sampleBorderCrossingAtS(atS, this.heading, this.borderScratch)
    let localTargetKmh: number

    if (subsea.inSubsea) {
      // Dedicated subsea tunnel: ramp smoothly to the active selected train's real design top speed,
      // while decelerating gracefully ahead of the exit portal, border approach, tight curves, and station zones.
      const designTopKmh = getTrainDesignTopSpeedKmh(this.trainModelId)
      const entryBlend = smoothstep(0, SUBSEA_ENTRY_RAMP_M, subsea.distFromEntryM)
      const entryBaseKmh = clamp(Math.min(envKmh, openMaxKmh), MIN_CRUISE_KMH, MAX_CRUISE_KMH)
      let subseaTargetKmh = entryBaseKmh + (designTopKmh - entryBaseKmh) * entryBlend

      // Preserve curve safety if a subsea tunnel ever includes a tight turn/switch.
      if (curveSlow > 0) {
        subseaTargetKmh = Math.min(subseaTargetKmh, designTopKmh - curveSlow * Math.max(34, designTopKmh - 162))
      }

      // Smooth pre-exit deceleration back to exterior approach speed before leaving the subsea portal.
      const exitTargetKmh = clamp(Math.min(166, openMaxKmh), MIN_CRUISE_KMH, MAX_CRUISE_KMH)
      if (subseaTargetKmh > exitTargetKmh) {
        const exitDistM = Math.max(0, subsea.distToExitM - SUBSEA_EXIT_MARGIN_M)
        const vExitMs = exitTargetKmh / 3.6
        const exitEnvKmh = Math.sqrt(vExitMs * vExitMs + 2 * SUBSEA_EXIT_DECEL_MPS2 * exitDistM) * 3.6
        subseaTargetKmh = Math.min(subseaTargetKmh, exitEnvKmh)
      }

      // Smooth pre-border step-down from design top speed into the 1,800 m border approach zone so
      // 250–320 km/h trains hand off seamlessly to the 0.42 m/s^2 approach and 45 km/h neutral coast.
      if (border.crossing && border.crossing.neutralSection && border.distanceToBorderM > border.crossing.neutralHalfSpanM) {
        const approachOuterM = border.crossing.neutralHalfSpanM + border.crossing.approachLeadM
        const preDistM = border.distanceToBorderM - approachOuterM
        if (preDistM > 0) {
          const vBorderMs = border.crossing.targetSpeedKmh / 3.6
          const vApproachEntrySq = vBorderMs * vBorderMs + 2 * DEFAULT_BORDER_DECEL_MPS2 * border.crossing.approachLeadM
          const preEnvKmh = Math.sqrt(vApproachEntrySq + 2 * SUBSEA_BORDER_PRE_DECEL_MPS2 * preDistM) * 3.6
          subseaTargetKmh = Math.min(subseaTargetKmh, preEnvKmh)
        }
      }

      const zoneCeilingKmh = Math.max(STATION_ZONE_LINE_KMH, designTopKmh)
      subseaTargetKmh = Math.min(subseaTargetKmh, stationZoneCapAtS(atS, zoneCeilingKmh))
      localTargetKmh = clamp(subseaTargetKmh, MIN_CRUISE_KMH, Math.max(MAX_CRUISE_KMH, designTopKmh))
    } else {
      if (tunnelFactor > 0.02) {
        const tunnelLimitKmh = 196 - smoothstep(0.02, 0.45, tunnelFactor) * 42 // -> 154 km/h
        envKmh = Math.min(envKmh, tunnelLimitKmh)
      }
      envKmh = Math.min(envKmh, stationZoneCapAtS(atS))
      localTargetKmh = clamp(Math.min(envKmh, openMaxKmh), MIN_CRUISE_KMH, MAX_CRUISE_KMH)
    }

    const south = atS % GLOBAL_LOOP_LENGTH_M
    let cappedTargetKmh =
      south <= SOUTH_S && south > SOUTH_S - 2_000
        ? Math.min(localTargetKmh, bostonLimit(south))
        : localTargetKmh

    // Apply border crossing speed cap (40–50 km/h, default 45) AFTER the MIN_CRUISE_KMH (60) clamp.
    if (border.speedCapKmh < cappedTargetKmh) {
      cappedTargetKmh = border.speedCapKmh
    }

    const phaseBreak = inPhaseBreak(atS)

    return {
      grade,
      tunnelFactor,
      viaductFactor,
      inSubseaTunnel: subsea.inSubsea,
      localTargetKmh: cappedTargetKmh,
      borderPhase: border.phase,
      neutralEntryM: border.distanceToBorderM - (border.crossing?.neutralHalfSpanM ?? 0),
      inNeutralSection: border.inNeutralSection || phaseBreak,
      inPhaseBreak: phaseBreak,
      borderPowerFactor: phaseBreak ? 0 : border.powerFactor,
      borderTargetKmh: border.crossing?.targetSpeedKmh ?? DEFAULT_BORDER_TARGET_KMH
    }
  }

  private refreshTrackTelemetry(): void {
    const ctx = this.sampleTrackContext(this.s)
    this.gradePct = ctx.grade * 100
    this.dragDecelMps2 = computeDavisDragMps2(this.speedMs, ctx.tunnelFactor)
    this.effectiveTargetKmh = ctx.localTargetKmh
    this.inNeutralSection = this.phase === 'dwelling' ? false : ctx.inNeutralSection
    this.borderPowerFactor = this.phase === 'dwelling' ? 1 : ctx.borderPowerFactor
  }

  /** Refresh track telemetry & border neutral state after an O(1) background fast-forward jump. */
  public syncAfterFastForward(): void {
    this.refreshTrackTelemetry()
    if (this.inNeutralSection) {
      this.isCoasting = true
      this.tractionEffort = 0
      this.speedMs = Math.min(this.speedMs, this.effectiveTargetKmh / 3.6)
    } else if (this.phase === 'cruising') {
      this.speedMs = Math.min(this.speedMs, this.effectiveTargetKmh / 3.6)
    }
  }

  public getNextStation(): StationDescriptor {
    return this.stationAt(this.nextStationIndex)
  }

  public getCurrentStation(): StationDescriptor | null {
    if (this.phase === 'dwelling') return this.getNextStation()
    if (this.phase === 'departing') {
      return this.stationAt(Math.max(1, this.nextStationIndex - (this.bostonDeparture ? 1 : this.heading)))
    }
    return null
  }

  public setTargetCruiseKmh(kmh: number): void {
    this.targetCruiseKmh = clamp(kmh, MIN_CRUISE_KMH, MAX_CRUISE_KMH)
  }

  public setTrainModelId(id: FleetModelId): void {
    if (this.trainModelId === id) return
    this.trainModelId = id
    this.refreshTrackTelemetry()
  }

  public getTrainDesignTopSpeedKmh(): number {
    return getTrainDesignTopSpeedKmh(this.trainModelId)
  }

  public setHold(hold: boolean): void {
    this.hold = this.atServiceEnd() || hold
  }

  public toggleHold(): boolean {
    this.hold = this.atServiceEnd() || !this.hold
    // A stopped departure starts again with the whole call.
    if (this.hold && this.phase === 'dwelling' && this.dwellRemainingSec <= DEPARTURE_CALL_LEAD_SEC) {
      this.dwellRemainingSec = DEPARTURE_CALL_LEAD_SEC + 0.05
    }
    return this.hold
  }

  protected mayDepart(): boolean {
    return this.phase === 'dwelling' && !this.atServiceEnd() && !this.waitsForLeg()
  }

  public setFixedKmh(kmh: number | null): void {
    if (kmh === this.fixedKmh) return
    this.fixedKmh = kmh
    this.releasing = kmh === null && this.phase !== 'dwelling'
    this.passesStop = this.releasing && this.overrunsStop()
  }

  /** The fixed speed is on, or the train still comes down from it. */
  public get offTimetable(): boolean {
    return this.fixedKmh !== null || this.releasing
  }

  /** Seconds to the next stop at the fixed speed, 0 while that speed is 0. Null in normal driving. */
  public fixedEtaSec(): number | null {
    if (this.fixedKmh === null) return null
    return this.fixedKmh > 0 ? Math.ceil(this.getSnapshot().distanceToNextStationM / (this.fixedKmh / 3.6)) : 0
  }

  protected metresToHalt(): number {
    return this.distanceToStop()
  }

  protected lineLimitMs(_runM: number): number {
    return this.sampleTrackContext(this.s).localTargetKmh / 3.6
  }

  private overrunsStop(): boolean {
    return this.speedMs ** 2 / (2 * COMFORT_BRAKE_MPS2) + this.speedMs * 0.1 > this.metresToHalt()
  }

  /** Runs on, at most to the next halt, and leaves a halt at once. Returns the metres still to run. */
  protected runPastStops(metres: number): number {
    if (this.phase === 'dwelling') {
      this.hold = false
      this.dwellRemainingSec = this.dwellElapsedSec = 0
      this.leaveStop(this.getNextStation())
      this.departedFromS = this.s
    }
    this.phase = 'cruising'
    const left = Math.max(0, this.distanceToStop())
    this.advance(Math.min(metres, left))
    if (metres <= left) return 0
    this.standAtStop()
    return metres - left
  }

  private runAtSpeed(speedMs: number, dt: number): void {
    const before = this.speedMs
    let passed = false
    for (let left = speedMs * dt; left > 0 && !this.atServiceEnd();) {
      left = this.runPastStops(left)
      passed ||= left > 0
    }
    this.speedMs = this.atServiceEnd() ? 0 : speedMs
    if (passed) this.passesStop = this.releasing && this.overrunsStop()
    this.refreshTrackTelemetry()
    this.accelerationMs2 = this.fixedKmh === null ? (this.speedMs - before) / dt : 0
    this.tractionEffort = clamp((this.accelerationMs2 + this.dragDecelMps2) / 1.05, -1, 0)
    this.isCoasting = this.tractionEffort === 0
  }

  /** The part of a step that the fixed speed takes. Returns the seconds left for normal driving. */
  protected stepFixedSpeed(seconds: number): number {
    if (this.fixedKmh !== null) {
      if (seconds > 0) this.runAtSpeed(this.fixedKmh / 3.6, seconds)
      return 0
    }
    while (this.releasing && seconds > 0) {
      const dt = Math.min(0.1, seconds), v = this.speedMs, limit = this.lineLimitMs(v * dt)
      if (!this.passesStop && v <= limit) this.releasing = false
      else {
        this.runAtSpeed(Math.max(Math.min(v, limit), v - COMFORT_BRAKE_MPS2 * dt), dt)
        seconds -= dt
      }
    }
    return seconds
  }

  /** The rider asks to leave: the call sounds, the doors close, then the train goes. */
  public callDeparture(): boolean {
    if (!this.mayDepart() || (!this.hold && this.dwellRemainingSec <= DEPARTURE_CALL_LEAD_SEC)) return false
    this.hold = false
    this.dwellRemainingSec = Math.min(this.dwellRemainingSec, DEPARTURE_CALL_LEAD_SEC + 0.05)
    return true
  }

  /**
   * Immediately release dwell & begin smooth traction departure from the platform.
   */
  public departNow(): StationMotionEvents {
    const events: StationMotionEvents = {}
    if (!this.mayDepart()) return events
    const departingStation = this.getNextStation()
    this.hold = false
    this.dwellRemainingSec = 0
    this.dwellElapsedSec = 0
    this.phase = 'departing'
    this.isCoasting = false
    this.tractionEffort = 0.12
    this.leaveStop(departingStation)
    this.departedFromS = this.s
    events.departedFromStation = departingStation
    return events
  }

  /**
   * At a reversing station (`'terminus'` or `'through-reverse'`) the train leaves the way it came: the old tail
   * becomes the lead. `s` moves forward to the mirrored tail position past the fold (same world spot), so every
   * car stays where it is.
   */
  private leaveStop(station: StationDescriptor): void {
    this.nextStationIndex += this.bostonDeparture ? 1 : this.heading
    if (this.bostonDeparture || this.heading < 0) return
    const fold = terminusFoldForStop(station.index, station.stopS)
    if (fold && Math.abs(this.s - station.stopS) < 0.5) this.s = terminusDepartureS(fold)
  }

  /**
   * Jump cleanly onto the approach of the next station (or a specific station index)
   * at 620m before the platform so the user can watch the smooth braking glide into the stop.
   */
  public jumpToStationApproach(stationIndex?: number): StationDescriptor {
    // A local stop number must never turn into an implicit jump to Portland.
    if (stationIndex === undefined && (this.bostonDeparture || this.atServiceEnd())) return this.getNextStation()
    this.bostonDeparture = false
    this.heading = 1
    if (typeof stationIndex === 'number') {
      this.nextStationIndex = Math.max(1, Math.floor(stationIndex))
    } else if (this.phase === 'dwelling') {
      this.nextStationIndex += 1
    }
    const st = this.getNextStation()
    if (retiredBostonDistance(st.stopS - 620)) return this.jumpToStationDwell(st.index)
    this.s = st.stopS - 620
    this.speedMs = Math.min(this.sampleTrackContext(this.s).localTargetKmh, 92) / 3.6
    this.accelerationMs2 = -0.52
    this.tractionEffort = -0.42
    this.isCoasting = false
    this.phase = 'braking'
    this.hold = false
    this.dwellRemainingSec = 0
    this.approachNotifiedIdx = st.index
    this.refreshTrackTelemetry()
    return st
  }

  /**
   * Initialize the train calmly docked & dwelling at a station platform on fresh boot
   * (`speedMs = 0`, `phase = 'dwelling'`, `dwellRemainingSec = 120s`, Hold & Depart immediately active).
   */
  public startAtStationDwell(stationIndex = 1, dwellSec = INITIAL_BOOT_DWELL_SEC, heading: 1 | -1 = 1): StationDescriptor {
    const index = Math.max(1, Math.floor(stationIndex))
    this.bostonDeparture = this.bostonDeparture && (index - 1) % GLOBAL_STATION_COUNT === SOUTH - 1
    this.nextStationIndex = this.bostonDeparture ? SOUTH : index
    const st = this.getNextStation()
    this.heading = heading
    this.standAtStop()
    this.speedMs = 0
    this.accelerationMs2 = 0
    this.tractionEffort = 0
    this.isCoasting = false
    this.hold = this.atServiceEnd()
    this.dwellRemainingSec = dwellSec
    this.dwellElapsedSec = 2.0 // Already settled at platform on boot so doors are invitingly open
    this.departedFromS = null
    this.approachNotifiedIdx = st.index
    this.refreshTrackTelemetry()
    return st
  }

  /**
   * Snap cleanly onto exact platform alignment (`s === stopS`, `v === 0`, `dwelling`).
   */
  public jumpToStationDwell(stationIndex?: number): StationDescriptor {
    if (stationIndex === undefined && this.bostonDeparture) return this.getNextStation()
    return this.startAtStationDwell(stationIndex ?? this.nextStationIndex, this.dwellDurationSec)
  }

  /**
   * Board at a station picked on the Itinerary (`stationZeroIndex` = `GLOBAL_STATIONS[i].index`):
   * docked and dwelling at its first-lap platform exactly as after a normal arrival.
   */
  public startFromStation(stationZeroIndex: number, heading: 1 | -1 = 1): StationDescriptor {
    const index = Math.max(0, Math.floor(stationZeroIndex)) + 1
    return this.startAtStationDwell(index, index === SOUTH ? INITIAL_BOOT_DWELL_SEC : this.dwellDurationSec, heading)
  }

  /**
   * Jump to a specific cruising arc-length (e.g. Alpine or Fjord viaduct showcase).
   */
  public jumpToCruisingS(targetS: number, heading: 1 | -1 = 1): void {
    this.bostonDeparture = false
    if (retiredBostonDistance(targetS)) return this.startBoston()
    this.s = Math.max(0, targetS)
    this.heading = heading
    this.nextStationIndex = findNextStationIndexAtS(this.s) - (heading < 0 ? 1 : 0)
    if (this.s % GLOBAL_LOOP_LENGTH_M === SOUTH_S) {
      this.startAtStationDwell(findNextStationIndexAtS(this.s) - 1)
      return
    }
    const ctx = this.sampleTrackContext(this.s)
    const startKmh = ctx.inSubseaTunnel ? ctx.localTargetKmh : Math.min(this.targetCruiseKmh, ctx.localTargetKmh)
    this.speedMs = startKmh / 3.6
    this.accelerationMs2 = 0
    this.tractionEffort = ctx.inNeutralSection ? 0 : 0.25
    this.isCoasting = ctx.inNeutralSection
    this.phase = 'cruising'
    this.hold = false
    this.dwellRemainingSec = 0
    this.approachNotifiedIdx = -1
    this.refreshTrackTelemetry()
  }

  /**
   * Resume a persisted real-world journey smoothly at `savedS`:
   * docks peacefully if within 25 m of a station platform, otherwise resumes cruising cleanly.
   */
  public resumeAtDistance(savedS: number, bootDwellSec = INITIAL_BOOT_DWELL_SEC, heading: 1 | -1 = 1): void {
    this.bostonDeparture = false
    const safeS = Math.max(0, Number.isFinite(savedS) ? savedS : 0)
    if (retiredBostonDistance(safeS)) return this.startBoston()
    const nearest = getNearestStationAtDistance(safeS)
    const fold = terminusFoldNear(safeS, 0)
    if (fold && Math.abs(safeS - terminusDepartureS(fold)) <= 25) {
      this.startAtStationDwell(fold.stationIndex1Based + Math.floor(fold.stopS / GLOBAL_LOOP_LENGTH_M) * GLOBAL_STATION_COUNT, bootDwellSec, heading)
      return
    }
    if (nearest.distanceM <= 25) {
      this.startAtStationDwell(nearest.stationIndex1Based, bootDwellSec, heading)
      return
    }
    this.jumpToCruisingS(safeS, heading)
  }

  private slewEffort(desired: number, dt: number, slewRate = 0.72): number {
    const maxStep = slewRate * dt
    const next = this.tractionEffort + clamp(desired - this.tractionEffort, -maxStep, maxStep)
    this.tractionEffort = clamp(next, -1, 1)
    return this.tractionEffort
  }

  public step(rawDt: number): StationMotionEvents {
    const events: StationMotionEvents = {}
    const dt = Math.min(0.1, this.stepFixedSpeed(Math.max(0, rawDt)))
    if (dt <= 0) return events

    const prevSpeed = this.speedMs
    // Only a fixed speed of almost 0 can leave the train slower than this on the open line.
    const rollMs = Math.min(4, prevSpeed + 0.35 * dt), glideMs = Math.min(3, prevSpeed + 0.35 * dt)
    const nextSt = this.getNextStation()
    const dist = this.distanceToStop()
    const ctx = this.sampleTrackContext(this.s)
    const localTargetMs = ctx.localTargetKmh / 3.6
    const dragMps2 = computeDavisDragMps2(this.speedMs, ctx.tunnelFactor)
    const gradeMps2 = 9.81 * ctx.grade

    this.gradePct = ctx.grade * 100
    this.dragDecelMps2 = dragMps2
    this.effectiveTargetKmh = ctx.localTargetKmh
    this.inNeutralSection = this.phase === 'dwelling' ? false : ctx.inNeutralSection
    this.borderPowerFactor = this.phase === 'dwelling' ? 1 : ctx.borderPowerFactor

    if (this.phase === 'dwelling') {
      this.s = nextSt.stopS
      this.speedMs = 0
      this.accelerationMs2 = 0
      this.tractionEffort = 0
      this.isCoasting = false
      this.dragDecelMps2 = 0
      this.inNeutralSection = false
      this.borderPowerFactor = 1
      this.dwellElapsedSec += dt

      if (this.atServiceEnd()) this.hold = true
      if (!this.hold) {
        this.countDeparture(dt, events)
        if (this.dwellRemainingSec <= 0) {
          this.phase = 'departing'
          this.isCoasting = false
          this.tractionEffort = 0.12
          this.leaveStop(nextSt)
          this.departedFromS = this.s
          this.dwellElapsedSec = 0
          events.departedFromStation = nextSt
        }
      }
      return events
    }

    // A phase break is passed at line speed: the train only rolls. The brake to a platform still works on air.
    if (ctx.inPhaseBreak && dist > BRAKING_TRIGGER_M) {
      this.isCoasting = true
      this.tractionEffort = 0
      this.speedMs = Math.max(4, this.speedMs - (dragMps2 + gradeMps2) * dt)
      this.advance(this.speedMs * dt)
      this.accelerationMs2 = (this.speedMs - prevSpeed) / dt
      return events
    }

    const designTopKmh = getTrainDesignTopSpeedKmh(this.trainModelId)

    if (this.phase === 'departing') {
      // Progressive electric EMU launch curve with a gentle 0-400 m throat-exit ramp for preload/compile buffer.
      const maxTraction = computeMaxTractionAccelMps2(this.speedMs, designTopKmh)
      const departRunM = this.departedFromS === null ? THROAT_BUFFER_M : Math.abs(this.s - this.departedFromS)
      const throatBlend = smoothstep(0, THROAT_BUFFER_M, departRunM)
      const throatCapMs = (35 / 3.6) + (localTargetMs * 0.88 - 35 / 3.6) * throatBlend
      const speedTargetMs = Math.min(localTargetMs, departRunM >= THROAT_BUFFER_M ? localTargetMs : throatCapMs)
      const speedFrac = clamp(this.speedMs / Math.max(8, localTargetMs), 0, 1)
      const effortScale = 0.72 + 0.28 * throatBlend
      const desiredEffort = clamp((0.45 + 0.50 * smoothstep(0, 0.14, speedFrac) * (1 - 0.20 * speedFrac)) * effortScale, 0.30, 0.96)
      const effort = this.slewEffort(desiredEffort, dt, 0.65)
      this.isCoasting = false

      const netAccel = effort * maxTraction - dragMps2 - gradeMps2
      const safeAccel = Math.max(0.18, netAccel)
      this.speedMs = Math.min(speedTargetMs, this.speedMs + safeAccel * dt)
      this.advance(this.speedMs * dt)
      this.accelerationMs2 = (this.speedMs - prevSpeed) / dt
      this.dragDecelMps2 = computeDavisDragMps2(this.speedMs, ctx.tunnelFactor)

      if (this.speedMs >= localTargetMs * 0.88) {
        this.phase = 'cruising'
      }
      return events
    }

    // Check transitions into approaching / braking
    if (dist <= BRAKING_TRIGGER_M) {
      this.phase = 'braking'
      this.isCoasting = false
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
      if (ctx.inNeutralSection) {
        // VCB open inside border neutral section: zero traction pull, zero regen backfeed, pure Davis drag + grade coast.
        this.isCoasting = true
        this.tractionEffort = 0
        const netAccel = -dragMps2 - gradeMps2
        this.speedMs = clamp(this.speedMs + netAccel * dt, rollMs, localTargetMs)
      } else {
        // Authentic power -> coast -> re-power high-speed cruising cycle!
        const inBorderApproach = ctx.borderPhase === 'approach'
        const upperCoastMs = localTargetMs - 0.18
        const coastBandKmh = inBorderApproach ? 3.0 : (ctx.grade > 0.005 ? 10.5 : 14.5)
        const coastFloorMs = inBorderApproach
          ? Math.max(4.0, (ctx.borderTargetKmh - 3.0) / 3.6)
          : MIN_CRUISE_KMH / 3.6
        const lowerCoastMs = Math.max(coastFloorMs, localTargetMs - coastBandKmh / 3.6)

        if (!this.isCoasting && this.speedMs >= upperCoastMs) {
          this.isCoasting = true
        } else if (this.isCoasting && this.speedMs <= lowerCoastMs) {
          this.isCoasting = false
        }

        const maxTraction = computeMaxTractionAccelMps2(this.speedMs, designTopKmh)
        const maxRegenDecel = inBorderApproach ? 0.98 : 0.82
        const overspeedMarginMs = inBorderApproach ? 0 : 2.4 / 3.6
        const borderApproachEffort = (overspeed: number): number => {
          // Track the 0.42 m/s^2 border approach envelope smoothly with feedforward + proportional regen trim.
          const neededRegen = clamp(0.42 + overspeed * 0.65 - dragMps2 - gradeMps2, 0.06, maxRegenDecel)
          return -clamp(neededRegen / maxRegenDecel, 0.08, 0.98)
        }

        if (this.isCoasting) {
          // Pure coasting under Davis aero/rolling drag + grade; gently feather regen brake ONLY if overspeeding!
          const overspeedMs = this.speedMs - (localTargetMs + overspeedMarginMs)
          const desiredEffort =
            overspeedMs > 0
              ? inBorderApproach
                ? borderApproachEffort(overspeedMs)
                : -clamp(0.10 + overspeedMs * 0.10, 0.10, 0.78)
              : 0
          const effort = this.slewEffort(desiredEffort, dt, inBorderApproach ? 1.15 : 0.88)
          const driveAccel = effort >= 0 ? effort * maxTraction : effort * maxRegenDecel
          const netAccel = driveAccel - dragMps2 - gradeMps2
          this.speedMs = Math.max(rollMs, this.speedMs + netAccel * dt)
        } else {
          const deficitMs = localTargetMs - this.speedMs
          if (deficitMs < -overspeedMarginMs) {
            // Entered a lower-speed curve, viaduct, tunnel, or border approach: ease into coast / regen trim
            this.isCoasting = true
            const desiredEffort = inBorderApproach
              ? borderApproachEffort(-deficitMs)
              : -clamp(0.12 + (-deficitMs) * 0.10, 0.12, 0.78)
            const effort = this.slewEffort(desiredEffort, dt, inBorderApproach ? 1.15 : 0.85)
            const netAccel = effort * maxRegenDecel - dragMps2 - gradeMps2
            this.speedMs = Math.max(rollMs, this.speedMs + netAccel * dt)
          } else {
            // Smooth electric traction pull with drag+grade feedforward to climb cleanly up to localTargetMs
            const gradeComp = Math.max(0, ctx.grade) * 22
            const cruiseHoldEffort = (dragMps2 + Math.max(0, gradeMps2)) / Math.max(0.25, maxTraction)
            const baseEffort = Math.max(0.42, cruiseHoldEffort + 0.08)
            const desiredEffort = clamp(baseEffort + Math.max(0, deficitMs) * 0.095 + gradeComp * 0.5, 0.36, 0.98)
            const effort = this.slewEffort(desiredEffort, dt, 0.62)
            const netAccel = effort * maxTraction - dragMps2 - gradeMps2
            this.speedMs = Math.max(rollMs, Math.min(localTargetMs + 0.15, this.speedMs + netAccel * dt))
          }
        }
        // Context is sampled before moving. The last approach tick can already cross the power-off board.
        if (inBorderApproach && this.speedMs * dt >= ctx.neutralEntryM) {
          this.speedMs = Math.min(this.speedMs, ctx.borderTargetKmh / 3.6)
        }
      }

      this.advance(this.speedMs * dt)
    } else if (this.phase === 'approaching') {
      // Smooth pre-station glide (3,400m -> 1,650m): bleed speed gracefully toward ~106 km/h before final braking curve
      const approachCapMs = Math.min(localTargetMs, 106 / 3.6)
      const t = clamp(
        (APPROACH_TRIGGER_M - dist) / Math.max(1, APPROACH_TRIGGER_M - BRAKING_TRIGGER_M),
        0,
        1
      )
      const targetV = localTargetMs + (approachCapMs - localTargetMs) * (t * t * (3 - 2 * t))
      const diff = targetV - this.speedMs

      if (diff >= -0.35 && diff <= 0.35) {
        this.isCoasting = true
        this.slewEffort(0, dt, 0.75)
        this.speedMs = Math.max(glideMs, this.speedMs + (-dragMps2 - gradeMps2) * dt)
      } else if (diff < 0) {
        this.isCoasting = false
        const desiredEffort = -clamp(Math.abs(diff) * 0.16, 0.08, 0.62)
        const effort = this.slewEffort(desiredEffort, dt, 0.75)
        const brakeAccel = effort * 0.85 - dragMps2 - gradeMps2
        this.speedMs = Math.max(approachCapMs * 0.85, this.speedMs + brakeAccel * dt)
      } else {
        this.isCoasting = false
        const desiredEffort = clamp(diff * 0.18, 0.12, 0.55)
        const effort = this.slewEffort(desiredEffort, dt, 0.7)
        const pullAccel = effort * computeMaxTractionAccelMps2(this.speedMs, designTopKmh) - dragMps2 - gradeMps2
        this.speedMs = Math.min(targetV, Math.max(glideMs, this.speedMs + pullAccel * dt))
      }
      this.advance(this.speedMs * dt)
    } else if (this.phase === 'braking') {
      this.isCoasting = false
      // Exact S-curve regenerative braking envelope targeting v = 0 at exact dist = 0 with zero overshoot!
      if (dist <= this.speedMs * dt) {
        this.standAtStop()
        this.speedMs = 0
        this.accelerationMs2 = 0
        this.tractionEffort = 0
        this.dragDecelMps2 = 0
        this.dwellRemainingSec = this.dwellDurationSec
        this.dwellElapsedSec = 0
        if (this.atServiceEnd()) this.hold = true
        events.arrivedAtStation = nextSt
        return events
      }

      // Comfortable high-speed regenerative braking envelope v_env = sqrt(2 * a_comfort * dist)
      const aComfort = 0.52
      const rawEnv = Math.sqrt(2 * aComfort * Math.max(0, dist))
      const feather = dist < 28 ? 0.58 + 0.42 * (dist / 28) : 1.0
      const desiredV = Math.min(localTargetMs, Math.max(0.42, rawEnv * feather))

      const maxBrakeRate = 1.18
      if (this.speedMs > desiredV) {
        const neededDecel = Math.min(maxBrakeRate, (this.speedMs - desiredV) / dt)
        const desiredEffort = -clamp((neededDecel - dragMps2) / 1.05, 0.08, 1.0)
        this.slewEffort(desiredEffort, dt, 1.4)
        this.speedMs = Math.max(desiredV, this.speedMs - maxBrakeRate * dt)
      } else {
        this.slewEffort(0.08, dt, 0.9)
        this.speedMs = Math.min(desiredV, this.speedMs + 0.35 * dt)
      }

      const stepDist = this.speedMs * dt
      if (stepDist >= dist) {
        this.standAtStop()
        this.speedMs = 0
        this.accelerationMs2 = -prevSpeed / dt
        this.tractionEffort = 0
        this.dragDecelMps2 = 0
        this.dwellRemainingSec = this.dwellDurationSec
        this.dwellElapsedSec = 0
        if (this.atServiceEnd()) this.hold = true
        events.arrivedAtStation = nextSt
        return events
      }

      this.advance(stepDist)
    }

    this.accelerationMs2 = (this.speedMs - prevSpeed) / dt
    this.dragDecelMps2 = computeDavisDragMps2(this.speedMs, ctx.tunnelFactor)
    return events
  }

  public getSnapshot(): StationMotionSnapshot {
    const nextStation = this.getNextStation()
    const doorsOpen = !this.bostonDeparture && this.atOpenDoors()
    return {
      s: this.s,
      speedMs: this.speedMs,
      speedKmh: this.speedMs * 3.6,
      accelerationMs2: this.accelerationMs2,
      tractionEffort: this.tractionEffort,
      isCoasting: this.isCoasting,
      dragDecelMps2: this.dragDecelMps2,
      gradePct: this.gradePct,
      effectiveTargetKmh: this.effectiveTargetKmh,
      inNeutralSection: this.inNeutralSection,
      borderPowerFactor: this.borderPowerFactor,
      phase: this.phase,
      hold: this.hold,
      dwellRemainingSec: this.dwellRemainingSec,
      dwellElapsedSec: this.dwellElapsedSec,
      doorsOpen,
      nextStation,
      distanceToNextStationM: Math.max(0, this.phase === 'dwelling' ? 0 : this.distanceToStop()),
      currentStation: this.getCurrentStation()
    }
  }
}
