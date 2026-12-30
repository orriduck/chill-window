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
  /** Tones of the air conditioning as [Hz, dB]. They start and stop together. */
  tones: readonly (readonly [hz: number, db: number])[]
  /** Time constants of the fan speed (s). Estimates: no cabin recording of these trains has a full start and stop. */
  upSec: number
  downSec: number
}

// The motor tones of the approved samples. The end of the sample is the sound at line speed.
// See docs/TRACTION_AUDIO.md.
type Line = readonly [hz: number, order: number, db: number]
/** From this stator frequency on, lines at `hz + order * stator frequency`. */
type Band = readonly [fromStatorHz: number, lines: readonly Line[]]
/** One tone along the sample: shares of line speed, its frequency there and its level in dB. */
type Track = readonly [at: readonly number[], hz: readonly number[], db: readonly number[]]
export type MotorVoice =
  | { readonly statorHz: number; readonly bands: readonly Band[] }
  | { readonly tracks: readonly Track[] }

const LINE_SPEED_KMH = 192
const HUM_SLOT = 11
export const DRIVE_LINES = 13
export interface DriveLines { band: number; hz: Float64Array; level: Float64Array }
export const emptyLines = (): DriveLines => ({ band: 0, hz: new Float64Array(DRIVE_LINES), level: new Float64Array(DRIVE_LINES) })

export interface Drive {
  motor: MotorVoice
  /** Low-pass of the motor in the closed cabin (Hz) */
  cabinCutoffHz: number
  hvac: HvacAuxProfile
}

const acelaTrack = (at: readonly number[], hz: readonly number[], db: readonly number[]): Track => [at.map((t) => t / 100), hz, db]

export const DRIVES: Record<TrainModelId, Drive> = {
  'sbb-giruno-rabe501': {
    cabinCutoffHz: 1200,
    motor: {
      statorHz: 82,
      bands: [
        [0, [[1000, 0, 0], [1000, 2, -5], [1000, -2, -5], [2000, 1, -3], [2000, -1, -3], [2500, 0, -8], [3000, 1, -9], [3000, -1, -9], [0, 7.1, -3]]],
        [62, [[0, 5, 0], [0, 7, -3], [0, 11, -6], [0, 4.05, -4]]]
      ]
    },
    hvac: {
      cabinLevel: 1.25, ductHz: 110, airHz: 975, airTrim: 0.02, auxHz: 66.8, auxLevel: 0.92, blowerHz: 390, blowerLevel: 0.22,
      tones: [[110, -8], [57, -16], [219, -18]], upSec: 1.5, downSec: 1.7
    }
  },
  'amtrak-avelia-liberty': {
    cabinCutoffHz: 1300,
    motor: {
      statorHz: 97,
      bands: [
        [0, [[1000, -1, 0], [1000, 1, -1], [2000, -1, -3], [2000, 1, -3], [3000, -1, -6], [3000, 1, -6]]],
        [22.5, [[1400, 1, 0], [1400, -1, -3], [2800, -1, -6], [2800, 1, -8], [2100, 2, -9], [2100, -2, -9]]],
        [46, [[0, 31, 0], [0, 29, -2], [0, 43, -7], [0, 47, -7]]],
        [54, [[0, 19, 0], [0, 23, -9], [0, 17, -12], [0, 35, -10], [0, 37, -11], [0, 41, -10]]],
        [72, [[0, 17, -1], [0, 13, -2], [0, 11, -10], [0, 29, -9], [0, 31, -7], [0, 47, -9]]],
        [95, [[0, 5, -2], [0, 7, -4], [0, 11, -2], [0, 13, -4], [0, 17, -6], [0, 23, -9]]]
      ]
    },
    hvac: {
      cabinLevel: 0.77, ductHz: 162, airHz: 1041, airTrim: 0.65, auxHz: 60, auxLevel: 1.0, blowerHz: 430, blowerLevel: 0.58,
      tones: [[90, -4.4], [118, -9.4], [296, -11.4], [180, -13.4], [888, -24.4]], upSec: 1.5, downSec: 1.7
    }
  },
  'amtrak-acela': {
    cabinCutoffHz: 1200,
    motor: {
      tracks: [
        acelaTrack([0, 19, 20], [600, 600, 600], [-6, -6, -90]),
        acelaTrack([0, 19, 20], [1188, 1172, 1170], [0, 0, -90]),
        acelaTrack([0, 19, 20], [1212, 1228, 1230], [0, 0, -90]),
        acelaTrack([0, 19, 20], [1800, 1800, 1800], [-9, -9, -90]),
        acelaTrack([19, 20, 27, 39, 40], [455, 462, 560, 528, 528], [-90, -3, -6, -3, -90]),
        acelaTrack([19, 20, 27, 39, 40], [483, 490, 700, 559, 559], [-90, -2, -4, -2, -90]),
        acelaTrack([39, 40, 48, 64, 71, 72], [528, 528, 625, 832, 868, 870], [-90, -2, -1, -3, -3, -90]),
        acelaTrack([39, 40, 48, 64, 71, 72], [559, 559, 698, 860, 900, 900], [-90, -4, -4, -8, -8, -90]),
        acelaTrack([71, 72, 80, 100], [376, 376, 456, 518], [-90, -2, -2, -2]),
        acelaTrack([71, 72, 80, 100], [400, 400, 484, 540], [-90, -4, -4, -3])
      ]
    },
    hvac: {
      cabinLevel: 1.04, ductHz: 172, airHz: 760, airTrim: 0.4, auxHz: 60, auxLevel: 1.25, blowerHz: 355, blowerLevel: 1.0,
      tones: [[120, -10], [209, -9], [180, -13], [294, -14], [360, -15], [480, -17]], upSec: 1.5, downSec: 1.7
    }
  },
  'sncf-tgv-m': {
    cabinCutoffHz: 1200,
    motor: {
      tracks: [
        [[0, 0.03846, 0.1923, 1], [701, 720, 1464, 1464], [-20, -8, -2, -3]],
        [[0, 0.03846, 0.1923, 1], [1402, 1440, 2928, 2928], [-25, -14, -7, -7]],
        [[0.1154, 0.1923, 1], [3500, 4392, 4392], [-60, -13, -12]],
        [[0.03846, 0.07692, 0.5385, 1], [90, 100, 340, 470], [-60, -4, 0, -3]],
        [[0.3846, 0.4615, 1], [640, 760, 1180], [-60, -8, -6]]
      ]
    },
    hvac: {
      cabinLevel: 1.2, ductHz: 110, airHz: 1313, airTrim: 0.053, auxHz: 50, auxLevel: 0.86, blowerHz: 410, blowerLevel: 0.48,
      tones: [[98, -9], [110, -11], [144, -12]], upSec: 1.2, downSec: 1.5
    }
  },
  'tgv-lyria': {
    cabinCutoffHz: 1200,
    motor: {
      tracks: [
        [[0, 1], [1012, 1012], [-13, -13]],
        [[0, 1], [2024, 2024], [-15, -15]],
        [[0, 1], [3036, 3036], [-18, -18]],
        [[0, 1], [813, 813], [-16, -16]],
        [[0.03846, 0.1154, 0.5, 0.6538, 0.6923], [90, 150, 318, 449, 470], [-60, -8, 0, 0, -60]],
        [[0.5769, 0.6538, 1], [240, 270, 420], [-60, -5, -1]],
        [[0.5769, 0.6538, 1], [288, 324, 504], [-60, -8, -5]],
        [[0.5, 0.6538, 1], [1060, 1250, 1620], [-60, -14, -12]]
      ]
    },
    hvac: {
      cabinLevel: 0.42, ductHz: 155, airHz: 841, airTrim: 2.19, auxHz: 50, auxLevel: 1.04, blowerHz: 375, blowerLevel: 0.72,
      tones: [[100, -1.4], [150, -5.4], [300, -7.4]], upSec: 1.7, downSec: 2.0
    }
  },
  'cr220j-fuxing': {
    cabinCutoffHz: 1200,
    motor: {
      statorHz: 60,
      bands: [
        [0, [[1391.25, 1, -1], [1391.25, -1, -1], [695.625, 0, -5], [695.625, 2, -5], [695.625, -2, -5], [2087, 0, -8], [2087, 2, -9], [2782.5, 0, -2], [2782.5, 1, -6], [3478, 0, -9], [0, 6, -6]]]
      ]
    },
    hvac: {
      cabinLevel: 1.09, ductHz: 110, airHz: 1700, airTrim: 0.4, auxHz: 50, auxLevel: 1.18, blowerHz: 335, blowerLevel: 0.94,
      tones: [[100, -6], [149, -10], [187, -17]], upSec: 1.5, downSec: 1.7
    }
  },
  'crh2e-longitudinal': {
    cabinCutoffHz: 1200,
    motor: {
      statorHz: 128,
      bands: [
        [0, [[1000, 1, -2], [1000, -1, -2], [500, 2, -6], [500, -2, -6], [1500, 2, -8], [1500, -2, -8], [2000, 1, -6], [2000, -1, -6]]],
        [37, [[-923.1, 40.46, -2], [-923.1, 36.46, -2], [-1846.2, 77.92, -5], [-1846.2, 75.92, -5]]],
        [50, [[1000, 2, 0], [1000, -2, 0], [1000, 4, -9], [1000, -4, -9], [2000, 1, -6], [2000, -1, -6]]],
        [77, [[0, 11, 0], [0, 13, -4], [0, 5, -6], [0, 17, -7]]],
        [112, [[0, 5, 0], [0, 7, -3], [0, 11, -6], [0, 13, -7]]]
      ]
    },
    hvac: {
      cabinLevel: 0.95, ductHz: 110, airHz: 571, airTrim: 0.34, auxHz: 50, auxLevel: 0.78, blowerHz: 360, blowerLevel: 0.18,
      tones: [[67, -10], [95, -12], [145, -12], [297, -20]], upSec: 1.6, downSec: 1.9
    }
  },
  'jr285-sunrise': {
    cabinCutoffHz: 1200,
    motor: {
      tracks: [
        [[0, 0.01667, 0.2, 0.2333], [590, 600, 1700, 1800], [-60, -3, -6, -60]],
        [[0.1667, 0.2167, 0.4, 0.6667, 0.7], [480, 500, 756, 1300, 1340], [-60, -1, 0, -6, -60]],
        [[0.2667, 0.4, 0.6667, 0.7], [440, 644, 1080, 1100], [-60, -7, -8, -60]],
        [[0.6333, 0.7, 1], [640, 666, 964], [-60, -1, 0]],
        [[0.6333, 0.7, 1], [2880, 2900, 3000], [-60, -13, -12]],
        [[0, 1], [493, 493], [-20, -20]],
        [[0, 1], [1876, 1876], [-24, -24]]
      ]
    },
    hvac: {
      cabinLevel: 0.7, ductHz: 110, airHz: 681, airTrim: 0.5, auxHz: 60, auxLevel: 0.75, blowerHz: 340, blowerLevel: 0.16,
      tones: [[99, -12], [127, -12], [291, -13], [323, -13], [493, -13], [381, -16]], upSec: 1.5, downSec: 1.7
    }
  }
}

/** `hz` and level of every tone of the motor at this speed, as in the sample. */
function sampleLines(motor: MotorVoice, kmh: number, out: DriveLines): void {
  const run = kmh / LINE_SPEED_KMH
  out.level.fill(0)
  if ('tracks' in motor) {
    motor.tracks.forEach(([at, hz, db], k) => {
      const x = Math.min(1, run)
      if (x < at[0] || x > at[at.length - 1]) return
      let i = 1
      while (i < at.length - 1 && x > at[i]) i++
      const t = (x - at[i - 1]) / (at[i] - at[i - 1])
      out.hz[k] = hz[i - 1] + (hz[i] - hz[i - 1]) * t
      out.level[k] = 10 ** ((db[i - 1] + (db[i] - db[i - 1]) * t) / 20)
    })
    return
  }
  const stator = run * motor.statorHz
  let band = motor.bands.length - 1
  while (band > 0 && stator < motor.bands[band][0]) band--
  out.band = band
  motor.bands[band][1].forEach(([carrier, order, db], k) => {
    const hz = Math.max(20, carrier + order * stator)
    out.hz[k] = hz
    // High lines lose level on the way out of the motor case.
    out.level[k] = 0.5 * 10 ** (db / 20) * Math.min(1, Math.max(0.25, 1500 / hz))
  })
  out.hz[HUM_SLOT] = 2 * stator
  out.level[HUM_SLOT] = 0.35 * Math.min(1, stator / 25)
  out.hz[HUM_SLOT + 1] = 6 * stator
  out.level[HUM_SLOT + 1] = 0.12 * stator / 100
}

/** Power of the tones that a rider hears through the wall of the cabin. */
function heardPower(drive: Drive, lines: DriveLines): number {
  let power = 0
  for (let k = 0; k < DRIVE_LINES; k++) power += lines.level[k] ** 2 / (2 + 2 * (lines.hz[k] / drive.cabinCutoffHz) ** 8)
  return power
}

/** Mean over the way to line speed, so that every train is equally loud. */
const meanPower = new Map<Drive, number>()
for (const drive of Object.values(DRIVES)) {
  const lines = emptyLines()
  let power = 0
  for (let i = 1; i <= 24; i++) {
    sampleLines(drive.motor, LINE_SPEED_KMH * i / 24, lines)
    power += heardPower(drive, lines) / 24
  }
  meanPower.set(drive, power)
}

/** Fills the tones of the motor. Returns the frequency of the loudest one. */
export function motorLines(drive: Drive, kmh: number, out: DriveLines): number {
  sampleLines(drive.motor, kmh, out)
  // Halve the level changes along the way: the weak start of a sample must still pass the wheels.
  const mean = meanPower.get(drive)!
  const here = Math.min(4 * mean, Math.max(0.05 * mean, heardPower(drive, out)))
  const scale = (mean * here) ** -0.25
  let loudest = 0
  for (let k = 0; k < DRIVE_LINES; k++) {
    out.level[k] *= scale
    if (out.level[k] > out.level[loudest]) loudest = k
  }
  return out.hz[loudest]
}
