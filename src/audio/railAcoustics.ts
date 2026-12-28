import type { TrainModelId } from '../rolling-stock/TrainModelSpec'

export type TrackBed = 'ballasted' | 'slab'

// Only positive identifications. Sargans–Innsbruck survey metres from the loaded
// profile's Arlberg bore. A fast train or a tunnel alone says nothing about the bed.
// https://www.porr.at/projekte/detail/arlberg-bahntunnel
// https://www.sciencedirect.com/science/article/pii/S0950061822003890
export function trackBed(country: string, inboundTrunk: string, arlbergSurveyM?: number): TrackBed {
  if (country === 'China' && inboundTrunk.startsWith('Beijing–Shanghai HSR')) return 'slab'
  if (arlbergSurveyM !== undefined && arlbergSurveyM >= 80348 && arlbergSurveyM <= 90995) return 'slab'
  return 'ballasted'
}

// Thompson et al., Fig. 5. Slab removes the sleeper contribution and can
// increase rail radiation at 250–800 Hz. It needn't be quieter overall.
// https://eprints.soton.ac.uk/436918/1/IJRT_ballast_slab_final.pdf
// https://www.jstage.jst.go.jp/article/jsmeenv/2013.23/0/2013.23_70/_article/-char/en
// Effective repeat distances for softened impacts, not a survey of rail joints.
// On welded main lines the ballast texture is quieter than on the branch.
export function rollingProfile(bed: TrackBed | undefined, country?: string, branch?: boolean) {
  if (bed === 'slab') return SLAB
  if (branch) return BRANCH
  return country === 'USA' || country === 'Canada' ? NORTH_AMERICA : ALPINE
}

const SLAB =          { body: 0.61, sing: 1.27, lowHz: 440, highHz: 960, q: 1.6, joint: 0, spacingM: 0 }
const ALPINE =        { body: 1,    sing: 1,    lowHz: 240, highHz: 760, q: 1,   joint: 0.52, spacingM: 36 }
const NORTH_AMERICA = { body: 1.08, sing: 0.92, lowHz: 210, highHz: 680, q: 1,   joint: 0.66, spacingM: 30 }
const BRANCH =        { body: 1.14, sing: 0.87, lowHz: 190, highHz: 620, q: 0.9, joint: 1, spacingM: 24 }

export interface HvacAuxProfile {
  /** Interior cabin diffuser airflow gain multiplier (lower in quiet sleepers, higher in older express stock) */
  cabinLevel: number
  /** Warm low-mid supply-duct resonance center frequency (Hz) */
  ductHz: number
  /** Upper cabin slot-diffuser air shimmer center frequency (Hz) */
  airHz: number
  /** Relative gain of upper slot-diffuser air shimmer */
  airTrim: number
  /** Exterior roof compressor / auxiliary converter / HEP fundamental (Hz; paired with 2x harmonic) */
  auxHz: number
  /** Exterior roof compressor / auxiliary supply hum multiplier */
  auxLevel: number
  /** Exterior power-car forced-air traction cooling blower center frequency (Hz) */
  blowerHz: number
  /** Exterior forced-air cooling blower wash strength (prominent on Acela / CR220J / TGV power cars) */
  blowerLevel: number
}

// See docs/TRACTION_AUDIO.md for the measured inputs and the limits of
// the model. Speeds are voicing estimates, not OEM controller set points.
// Each band starts at its own speed in pull and regen. In asynchronous
// mode the carrier is independent of motor rotation (optionally swept).
// Synchronous PWM locks it to an odd multiple of the stator frequency.
type Band = readonly [pullKmh: number, brakeKmh: number, mode: 'async' | 'sync', hzOrPulses: number, rampHzPerKmh?: number]
export interface Drive {
  /** True when traction motors & gears sit under passenger coaches; false when concentrated in end power cars */
  distributed: boolean
  electricalHzPerKmh: number
  meshHzPerKmh: number
  /** Cabin traction transmission factor (higher on distributed EMUs, distant & muffled in unpowered trailers) */
  cabinLevel: number
  /** Open-air exterior traction transmission factor */
  exteriorLevel: number
  /** Pre-cabin traction low-pass cutoff (Hz): lower in unpowered trailers far from the power cars */
  cabinCutoffHz: number
  asyncVoice?: 'lower' | 'double'
  bands: readonly Band[]
  hvac: HvacAuxProfile
}

const axleHz = (diameterM: number) => 1 / (3.6 * Math.PI * diameterM)
const duplex = 3793 * 3 / (60 * 320)
const acela = axleHz(1.016) * 71 / 23 * 2

export const DRIVES: Record<TrainModelId, Drive> = {
  'sbb-giruno-rabe501': {
    distributed: true,
    electricalHzPerKmh: 6076 * 2 / (60 * 250),
    meshHzPerKmh: 7.6,
    cabinLevel: 0.25,
    exteriorLevel: 0.62,
    cabinCutoffHz: 980,
    asyncVoice: 'double',
    bands: [[0, 0, 'async', 510], [42, 36, 'sync', 15], [60, 55, 'sync', 9],
      [96, 84, 'sync', 5], [145, 130, 'sync', 1]],
    hvac: { cabinLevel: 0.94, ductHz: 235, airHz: 790, airTrim: 0.13, auxHz: 66.8, auxLevel: 0.92, blowerHz: 390, blowerLevel: 0.22 }
  },
  'amtrak-avelia-liberty': {
    distributed: false,
    electricalHzPerKmh: acela,
    meshHzPerKmh: 71 * axleHz(1.016),
    cabinLevel: 0.145,
    exteriorLevel: 0.64,
    cabinCutoffHz: 780,
    asyncVoice: 'lower',
    bands: [[0, 0, 'async', 850], [30, 24, 'async', 1000], [118, 104, 'sync', 15],
      [150, 138, 'sync', 9], [196, 182, 'sync', 1]],
    hvac: { cabinLevel: 0.92, ductHz: 240, airHz: 810, airTrim: 0.125, auxHz: 60, auxLevel: 1.0, blowerHz: 430, blowerLevel: 0.58 }
  },
  'amtrak-acela': {
    distributed: false,
    electricalHzPerKmh: acela,
    meshHzPerKmh: 71 * axleHz(1.016),
    cabinLevel: 0.165,
    exteriorLevel: 0.74,
    cabinCutoffHz: 730,
    bands: [[0, 0, 'async', 300], [28, 23, 'sync', 15], [43, 38, 'sync', 9],
      [70, 62, 'sync', 7], [92, 81, 'sync', 5], [128, 115, 'sync', 1]],
    hvac: { cabinLevel: 1.14, ductHz: 268, airHz: 910, airTrim: 0.155, auxHz: 60, auxLevel: 1.25, blowerHz: 355, blowerLevel: 1.0 }
  },
  'sncf-tgv-m': {
    distributed: false,
    electricalHzPerKmh: duplex,
    meshHzPerKmh: 6.4,
    cabinLevel: 0.125,
    exteriorLevel: 0.62,
    cabinCutoffHz: 740,
    bands: [[0, 0, 'async', 600, 3.125], [80, 76, 'async', 850], [94, 88, 'sync', 15],
      [124, 118, 'sync', 9], [180, 166, 'sync', 5], [238, 224, 'sync', 1]],
    hvac: { cabinLevel: 0.88, ductHz: 228, airHz: 760, airTrim: 0.115, auxHz: 50, auxLevel: 0.86, blowerHz: 410, blowerLevel: 0.48 }
  },
  'tgv-lyria': {
    distributed: false,
    electricalHzPerKmh: duplex,
    meshHzPerKmh: 7.4,
    cabinLevel: 0.145,
    exteriorLevel: 0.68,
    cabinCutoffHz: 730,
    bands: [[0, 0, 'async', 500], [55, 46, 'sync', 15], [74, 65, 'sync', 9],
      [118, 106, 'sync', 5], [186, 172, 'sync', 1]],
    hvac: { cabinLevel: 1.02, ductHz: 252, airHz: 850, airTrim: 0.14, auxHz: 50, auxLevel: 1.04, blowerHz: 375, blowerLevel: 0.72 }
  },
  'cr220j-fuxing': {
    distributed: false,
    electricalHzPerKmh: 4.43 * 2 * axleHz(1.25),
    meshHzPerKmh: 174.97 / 20,
    cabinLevel: 0.15,
    exteriorLevel: 0.76,
    cabinCutoffHz: 710,
    asyncVoice: 'double',
    bands: [[0, 0, 'async', 350], [34, 31, 'sync', 15], [46, 44, 'sync', 9],
      [74, 68, 'sync', 5], [105, 91, 'sync', 1]],
    hvac: { cabinLevel: 1.10, ductHz: 262, airHz: 885, airTrim: 0.148, auxHz: 50, auxLevel: 1.18, blowerHz: 335, blowerLevel: 0.94 }
  },
  'crh2e-longitudinal': {
    distributed: true,
    electricalHzPerKmh: 85 / 28 * 2 * axleHz(0.86),
    meshHzPerKmh: 85 * axleHz(0.86),
    cabinLevel: 0.22,
    exteriorLevel: 0.58,
    cabinCutoffHz: 880,
    bands: [[0, 0, 'async', 400], [18, 14, 'async', 400, 9.5], [58, 50, 'sync', 9],
      [92, 82, 'sync', 5], [134, 120, 'sync', 3], [172, 158, 'sync', 1]],
    hvac: { cabinLevel: 0.78, ductHz: 205, airHz: 640, airTrim: 0.10, auxHz: 50, auxLevel: 0.78, blowerHz: 360, blowerLevel: 0.18 }
  },
  'jr285-sunrise': {
    distributed: true,
    electricalHzPerKmh: 96 / 17 * 2 * axleHz(0.86),
    meshHzPerKmh: 96 * axleHz(0.86),
    cabinLevel: 0.24,
    exteriorLevel: 0.60,
    cabinCutoffHz: 920,
    bands: [[0, 0, 'async', 330], [14, 11, 'async', 330, 18.5], [44, 38, 'sync', 11],
      [62, 54, 'sync', 7], [84, 74, 'sync', 3], [104, 93, 'sync', 1]],
    hvac: { cabinLevel: 0.74, ductHz: 195, airHz: 610, airTrim: 0.095, auxHz: 60, auxLevel: 0.75, blowerHz: 340, blowerLevel: 0.16 }
  }
}

export interface DriveTones {
  tractionHz: number
  tractionSideHz: number
  tractionMotorHz: number
  brakeHz: number
  brakeSideHz: number
  brakeMotorHz: number
  gearHz: number
}

function inverterTones(drive: Drive, kmh: number, stator: number, braking: boolean, out: DriveTones): void {
  const index = braking ? 1 : 0
  let i = drive.bands.length - 1
  while (i > 0 && kmh < drive.bands[i][index]) i--
  const band = drive.bands[i]
  const async = band[2] === 'async'
  const carrier = async ? band[3] + (kmh - band[index]) * (band[4] ?? 0) : band[3] * stator
  const single = !async && band[3] === 1
  const offset = async && drive.asyncVoice === 'lower' ? -3 * stator : 3 * stator
  const main = single ? 6 * stator : carrier + offset
  // Reinforce the measured ~1 kHz and ~700 Hz regions on the Giruno and
  // Chinese power car. Single-pulse operation has no separate carrier.
  const side = single ? 12 * stator : async && drive.asyncVoice === 'double' ? 2 * carrier : carrier - offset
  const motorBody = Math.max(42, Math.min(340, 52 + 2 * stator))
  if (braking) {
    out.brakeHz = main
    out.brakeSideHz = side
    out.brakeMotorHz = motorBody
  } else {
    out.tractionHz = main
    out.tractionSideHz = side
    out.tractionMotorHz = motorBody
  }
}

export function driveTones(drive: Drive, kmh: number, out: DriveTones): void {
  const rotor = kmh * drive.electricalHzPerKmh
  // Small opposite induction slips. The gear always follows the axle.
  inverterTones(drive, kmh, rotor * 1.01, false, out)
  inverterTones(drive, kmh, rotor * 0.99, true, out)
  out.gearHz = kmh * drive.meshHzPerKmh
}
