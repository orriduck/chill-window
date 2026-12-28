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

// See docs/TRACTION_AUDIO.md for the measured inputs and the limits of
// the model. Speeds are voicing estimates, not OEM controller set points.
// Each band starts at its own speed in pull and regen. In asynchronous
// mode the carrier is independent of motor rotation (optionally swept).
// Synchronous PWM locks it to an odd multiple of the stator frequency.
type Band = readonly [pullKmh: number, brakeKmh: number, mode: 'async' | 'sync', hzOrPulses: number, rampHzPerKmh?: number]
interface Drive {
  electricalHzPerKmh: number
  meshHzPerKmh: number
  level: number
  asyncVoice?: 'lower' | 'double'
  bands: readonly Band[]
}

const axleHz = (diameterM: number) => 1 / (3.6 * Math.PI * diameterM)
const duplex = 3793 * 3 / (60 * 320)
const acela = axleHz(1.016) * 71 / 23 * 2

export const DRIVES: Record<TrainModelId, Drive> = {
  'sbb-giruno-rabe501': {
    electricalHzPerKmh: 6076 * 2 / (60 * 250), meshHzPerKmh: 7.6, level: 1, asyncVoice: 'double',
    bands: [[0, 0, 'async', 510], [42, 36, 'sync', 15], [60, 55, 'sync', 9],
      [96, 84, 'sync', 5], [145, 130, 'sync', 1]]
  },
  'amtrak-avelia-liberty': {
    electricalHzPerKmh: acela, meshHzPerKmh: 71 * axleHz(1.016), level: 0.87, asyncVoice: 'lower',
    bands: [[0, 0, 'async', 850], [30, 24, 'async', 1000], [118, 104, 'sync', 15],
      [150, 138, 'sync', 9], [196, 182, 'sync', 1]]
  },
  'amtrak-acela': {
    electricalHzPerKmh: acela, meshHzPerKmh: 71 * axleHz(1.016), level: 1.1,
    bands: [[0, 0, 'async', 300], [28, 23, 'sync', 15], [43, 38, 'sync', 9],
      [70, 62, 'sync', 7], [92, 81, 'sync', 5], [128, 115, 'sync', 1]]
  },
  'sncf-tgv-m': {
    electricalHzPerKmh: duplex, meshHzPerKmh: 6.4, level: 0.9,
    bands: [[0, 0, 'async', 600, 3.125], [80, 76, 'async', 850], [94, 88, 'sync', 15],
      [124, 118, 'sync', 9], [180, 166, 'sync', 5], [238, 224, 'sync', 1]]
  },
  'tgv-lyria': {
    electricalHzPerKmh: duplex, meshHzPerKmh: 7.4, level: 0.97,
    bands: [[0, 0, 'async', 500], [55, 46, 'sync', 15], [74, 65, 'sync', 9],
      [118, 106, 'sync', 5], [186, 172, 'sync', 1]]
  },
  'cr220j-fuxing': {
    electricalHzPerKmh: 4.43 * 2 * axleHz(1.25), meshHzPerKmh: 174.97 / 20, level: 1.12, asyncVoice: 'double',
    bands: [[0, 0, 'async', 350], [34, 31, 'sync', 15], [46, 44, 'sync', 9],
      [74, 68, 'sync', 5], [105, 91, 'sync', 1]]
  },
  'cr400bf-fuxing': {
    electricalHzPerKmh: 5508 * 2 / (60 * 350), meshHzPerKmh: 5508 * 35 / (60 * 350), level: 0.82,
    bands: [[0, 0, 'async', 150], [8, 6, 'async', 150, 7.5], [28, 26, 'async', 300],
      [38, 33, 'sync', 15], [68, 59, 'sync', 9], [110, 99, 'sync', 5], [182, 170, 'sync', 1]]
  },
  'e5-shinkansen': {
    electricalHzPerKmh: 82 / 31 * 2 * axleHz(0.86), meshHzPerKmh: 82 * axleHz(0.86), level: 0.8,
    bands: [[0, 0, 'async', 500, 10], [50, 42, 'async', 1000],
      [125, 116, 'sync', 15], [168, 152, 'sync', 9], [225, 209, 'sync', 1]]
  }
}

interface DriveTones {
  tractionHz: number
  tractionSideHz: number
  brakeHz: number
  brakeSideHz: number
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
  if (braking) {
    out.brakeHz = main
    out.brakeSideHz = side
  } else {
    out.tractionHz = main
    out.tractionSideHz = side
  }
}

export function driveTones(drive: Drive, kmh: number, out: DriveTones): void {
  const rotor = kmh * drive.electricalHzPerKmh
  // Small opposite induction slips. The gear always follows the axle.
  inverterTones(drive, kmh, rotor * 1.01, false, out)
  inverterTones(drive, kmh, rotor * 0.99, true, out)
  out.gearHz = kmh * drive.meshHzPerKmh
}
