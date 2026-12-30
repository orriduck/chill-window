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
  /** Tones of the air conditioning as [Hz, dB]. The first is the compressor, the others are fans. */
  tones: readonly (readonly [hz: number, db: number])[]
  /** Time constants of the fan speed (s). Estimates: no cabin recording of these trains has a full start and stop. */
  upSec: number
  downSec: number
}

// See docs/TRACTION_AUDIO.md for the measured inputs and the limits of
// the model. Speeds are voicing estimates, not OEM controller set points.
// Each band starts at its own speed in pull and regen. Its tones are
// lines at `hz + order * stator frequency`: a fixed carrier with side lines
// in asynchronous mode, multiples of the stator frequency in synchronous
// mode, or a carrier that slides with speed. The strongest line comes first.
type Line = readonly [hz: number, order: number, db: number]
type Band = readonly [pullKmh: number, brakeKmh: number, lines: readonly Line[]]
export const DRIVE_LINES = 8
export interface DriveLines { hz: Float64Array; level: Float64Array }
export const emptyLines = (): DriveLines => ({ hz: new Float64Array(DRIVE_LINES), level: new Float64Array(DRIVE_LINES) })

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
    bands: [
      [0, 0, [[1000, 0, 0], [2000, 1, -3], [2000, -1, -3], [0, 7.1, -3], [1000, 2, -5], [1000, -2, -5], [2500, 0, -8], [3000, 1, -9]]],
      [76, 68, [[0, 5, 0], [0, 7, -3], [0, 4.05, -4], [0, 11, -6]]]
    ],
    hvac: {
      cabinLevel: 1.02, ductHz: 110, airHz: 975, airTrim: 0.02, auxHz: 66.8, auxLevel: 0.92, blowerHz: 390, blowerLevel: 0.22,
      tones: [[110, -8], [57, -16], [219, -18]], upSec: 1.5, downSec: 1.7
    }
  },
  'amtrak-avelia-liberty': {
    distributed: false,
    electricalHzPerKmh: acela,
    meshHzPerKmh: 71 * axleHz(1.016),
    cabinLevel: 0.145,
    exteriorLevel: 0.64,
    cabinCutoffHz: 780,
    bands: [
      [0, 0, [[1000, -1, 0], [1000, 1, -1], [2000, -1, -3], [2000, 1, -3], [3000, -1, -6], [3000, 1, -6]]],
      [42, 37, [[1400, 1, 0], [1400, -1, -3], [2800, -1, -6], [2800, 1, -8], [2100, 2, -9], [2100, -2, -9]]],
      [86, 77, [[0, 31, 0], [0, 29, -2], [0, 43, -7], [0, 47, -7]]],
      [100, 90, [[0, 19, 0], [0, 23, -9], [0, 35, -10], [0, 41, -10], [0, 37, -11], [0, 17, -12]]],
      [134, 120, [[0, 17, -1], [0, 13, -2], [0, 31, -7], [0, 29, -9], [0, 47, -9], [0, 11, -10]]],
      [177, 160, [[0, 5, -2], [0, 11, -2], [0, 7, -4], [0, 13, -4], [0, 17, -6], [0, 23, -9]]]
    ],
    hvac: {
      cabinLevel: 0.77, ductHz: 162, airHz: 1041, airTrim: 0.65, auxHz: 60, auxLevel: 1.0, blowerHz: 430, blowerLevel: 0.58,
      tones: [[90, -4.4], [118, -9.4], [296, -11.4], [180, -13.4], [888, -24.4]], upSec: 1.5, downSec: 1.7
    }
  },
  'amtrak-acela': {
    distributed: false,
    electricalHzPerKmh: acela,
    meshHzPerKmh: 71 * axleHz(1.016),
    cabinLevel: 0.165,
    exteriorLevel: 0.74,
    cabinCutoffHz: 730,
    bands: [
      [0, 0, [[1200, 1, 0], [1200, -1, 0], [600, 0, -6], [1800, 0, -9]]],
      [53, 47, [[-16, 16.6, -2], [-535, 35.6, -2]]],
      [65, 58, [[-68, 13.1, -1], [-45, 13.4, -4]]],
      [134, 120, [[-62, 6.04, -2], [-32, 5.96, -3]]]
    ],
    hvac: {
      cabinLevel: 1.04, ductHz: 172, airHz: 760, airTrim: 0.4, auxHz: 60, auxLevel: 1.25, blowerHz: 355, blowerLevel: 1.0,
      tones: [[120, -10], [209, -9], [180, -13], [294, -14], [360, -15], [480, -17]], upSec: 1.5, downSec: 1.7
    }
  },
  'sncf-tgv-m': {
    distributed: false,
    electricalHzPerKmh: duplex,
    meshHzPerKmh: 6.4,
    cabinLevel: 0.125,
    exteriorLevel: 0.62,
    cabinCutoffHz: 740,
    bands: [
      [0, 0, [[701, 107.3, 0], [1402, 214.6, -6]]],
      [12, 10, [[0, 15, 0], [1464, 0, -2], [2928, 0, -7], [4392, 0, -12]]],
      [60, 53, [[0, 9, 0], [1464, 0, -2], [0, 11, -4], [2928, 0, -7], [4392, 0, -12]]],
      [124, 112, [[0, 7, 0], [0, 5, -2], [1464, 0, -2], [2928, 0, -7], [4392, 0, -12]]]
    ],
    hvac: {
      cabinLevel: 0.95, ductHz: 110, airHz: 1313, airTrim: 0.053, auxHz: 50, auxLevel: 0.86, blowerHz: 410, blowerLevel: 0.48,
      tones: [[98, -9], [110, -11], [144, -12]], upSec: 1.2, downSec: 1.5
    }
  },
  'tgv-lyria': {
    distributed: false,
    electricalHzPerKmh: duplex,
    meshHzPerKmh: 7.4,
    cabinLevel: 0.145,
    exteriorLevel: 0.68,
    cabinCutoffHz: 730,
    bands: [
      [0, 0, [[1012, 0, 0], [2024, 0, -2], [3036, 0, -5], [813, 0, -3]]],
      [28, 24, [[0, 15, 0], [1012, 0, -13], [2024, 0, -15], [813, 0, -16]]],
      [52, 46, [[0, 9, -1], [0, 11, -5], [0, 47, -12], [1012, 0, -13], [2024, 0, -15]]],
      [118, 106, [[0, 5, 0], [0, 7, -3], [1012, 0, -13]]]
    ],
    hvac: {
      cabinLevel: 0.42, ductHz: 155, airHz: 841, airTrim: 2.19, auxHz: 50, auxLevel: 1.04, blowerHz: 375, blowerLevel: 0.72,
      tones: [[100, -1.4], [150, -5.4], [300, -7.4]], upSec: 1.7, downSec: 2.0
    }
  },
  'cr220j-fuxing': {
    distributed: false,
    electricalHzPerKmh: 4.43 * 2 * axleHz(1.25),
    meshHzPerKmh: 174.97 / 20,
    cabinLevel: 0.15,
    exteriorLevel: 0.76,
    cabinCutoffHz: 710,
    bands: [
      [0, 0, [[1391.25, 1, -1], [1391.25, -1, -1], [2782.5, 0, -2], [695.625, 0, -5], [695.625, 2, -5], [695.625, -2, -5], [0, 6, -6], [2087, 0, -8]]]
    ],
    hvac: {
      cabinLevel: 1.09, ductHz: 110, airHz: 1700, airTrim: 0.4, auxHz: 50, auxLevel: 1.18, blowerHz: 335, blowerLevel: 0.94,
      tones: [[100, -6], [149, -10], [187, -17]], upSec: 1.5, downSec: 1.7
    }
  },
  'crh2e-longitudinal': {
    distributed: true,
    electricalHzPerKmh: 85 / 28 * 2 * axleHz(0.86),
    meshHzPerKmh: 85 * axleHz(0.86),
    cabinLevel: 0.22,
    exteriorLevel: 0.58,
    cabinCutoffHz: 880,
    bands: [
      [0, 0, [[1000, 1, -2], [1000, -1, -2], [500, 2, -6], [500, -2, -6], [2000, 1, -6], [2000, -1, -6], [1500, 2, -8], [1500, -2, -8]]],
      [59, 53, [[-923.1, 40.46, -2], [-923.1, 36.46, -2], [-1846.2, 77.92, -5], [-1846.2, 75.92, -5]]],
      [80, 71, [[1000, 2, 0], [1000, -2, 0], [2000, 1, -6], [2000, -1, -6], [1000, 4, -9], [1000, -4, -9]]],
      [123, 110, [[0, 11, 0], [0, 13, -4], [0, 5, -6], [0, 17, -7]]],
      [179, 162, [[0, 5, 0], [0, 7, -3], [0, 11, -6], [0, 13, -7]]]
    ],
    hvac: {
      cabinLevel: 0.79, ductHz: 110, airHz: 571, airTrim: 0.34, auxHz: 50, auxLevel: 0.78, blowerHz: 360, blowerLevel: 0.18,
      tones: [[67, -10], [95, -12], [145, -12], [297, -20]], upSec: 1.6, downSec: 1.9
    }
  },
  'jr285-sunrise': {
    distributed: true,
    electricalHzPerKmh: 96 / 17 * 2 * axleHz(0.86),
    meshHzPerKmh: 96 * axleHz(0.86),
    cabinLevel: 0.24,
    exteriorLevel: 0.60,
    cabinCutoffHz: 920,
    bands: [
      [0, 0, [[600, 73.6, -3]]],
      [14, 11, [[0, 27, 0], [0, 23, -7]]],
      [44, 38, [[0, 8.5, 0], [2614, 3.4, -13]]]
    ],
    hvac: {
      cabinLevel: 0.7, ductHz: 110, airHz: 681, airTrim: 0.5, auxHz: 60, auxLevel: 0.75, blowerHz: 340, blowerLevel: 0.16,
      tones: [[99, -12], [127, -12], [291, -13], [323, -13], [493, -13], [381, -16]], upSec: 1.5, downSec: 1.7
    }
  }
}

export interface DriveTones {
  pullLines: DriveLines
  brakeLines: DriveLines
  /** The strongest line, for the diagnostics. */
  tractionHz: number
  tractionMotorHz: number
  brakeHz: number
  brakeMotorHz: number
  gearHz: number
}

/** Power of all lines of a band together, the same for every band: a band change moves the pitch, not the level. */
const BAND_LEVEL = 0.79
const levels = new Map<Band, readonly number[]>()
for (const { bands } of Object.values(DRIVES)) {
  for (const band of bands) {
    const raw = band[2].map(([, , db]) => 10 ** (db / 20))
    const norm = BAND_LEVEL / Math.hypot(...raw)
    levels.set(band, raw.map((level) => level * norm))
  }
}

function inverterTones(drive: Drive, kmh: number, stator: number, braking: boolean, out: DriveLines): number {
  const index = braking ? 1 : 0
  let i = drive.bands.length - 1
  while (i > 0 && kmh < drive.bands[i][index]) i--
  const band = drive.bands[i], lines = band[2], level = levels.get(band)!
  for (let k = 0; k < DRIVE_LINES; k++) {
    if (k >= lines.length) {
      out.level[k] = 0
      continue
    }
    const hz = Math.max(20, lines[k][0] + lines[k][1] * stator)
    out.hz[k] = hz
    // High lines lose level on the way out of the motor case.
    out.level[k] = level[k] * Math.min(1, Math.max(0.25, 1500 / hz))
  }
  return out.hz[0]
}

const motorBody = (stator: number) => Math.max(42, Math.min(340, 52 + 2 * stator))

export function driveTones(drive: Drive, kmh: number, out: DriveTones): void {
  const rotor = kmh * drive.electricalHzPerKmh
  // Small opposite induction slips. The gear always follows the axle.
  const pull = rotor * 1.01, regen = rotor * 0.99
  out.tractionHz = inverterTones(drive, kmh, pull, false, out.pullLines)
  out.brakeHz = inverterTones(drive, kmh, regen, true, out.brakeLines)
  out.tractionMotorHz = motorBody(pull)
  out.brakeMotorHz = motorBody(regen)
  out.gearHz = kmh * drive.meshHzPerKmh
}
