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

interface Drive {
  baseHz: number
  riseHz: number
  kneeKmh: number
  steps: number
  meshHzPerKmh: number
  regenRatio: number
  level: number
}

// Video descriptions and induction recordings identify drive families.
// Frequencies below are synthesis targets, not measured switching maps.
// PWM changes mode as speed rises. The gear mesh follows shaft speed independently.
// https://ietresearch.onlinelibrary.wiley.com/doi/full/10.1049/els2.12004
export const DRIVES: Record<TrainModelId, Drive> = {
  // https://www.youtube.com/watch?v=wX26nMm0vp4
  // https://tsa.at/tsa-referenzen/stadler-rail-e250-giruno-for-sbb/
  // TSA rates the motor at 95 Hz / 2830 rpm. The audible sweep represents
  // changing harmonics, not a 1:1 mapping of electrical frequency.
  'sbb-giruno-rabe501': { baseHz: 78, riseHz: 236, kneeKmh: 58, steps: 3, meshHzPerKmh: 7.6, regenRatio: 0.86, level: 1 },
  // https://www.youtube.com/watch?v=HiAJOgRqDY8 and https://www.youtube.com/watch?v=7oIcXEalaII
  'amtrak-avelia-liberty': { baseHz: 92, riseHz: 324, kneeKmh: 95, steps: 0, meshHzPerKmh: 6.5, regenRatio: 0.91, level: 0.87 },
  // https://www.youtube.com/watch?v=kg5txBL-TGw (acceleration 00:20)
  'amtrak-acela': { baseHz: 66, riseHz: 226, kneeKmh: 72, steps: 4, meshHzPerKmh: 7.1, regenRatio: 0.79, level: 1.1 },
  // https://www.youtube.com/watch?v=b0qst_9joNg
  'sncf-tgv-m': { baseHz: 84, riseHz: 307, kneeKmh: 88, steps: 0, meshHzPerKmh: 6.4, regenRatio: 0.94, level: 0.9 },
  // https://www.youtube.com/watch?v=kShk3h87QzI
  'tgv-lyria': { baseHz: 64, riseHz: 273, kneeKmh: 83, steps: 0, meshHzPerKmh: 7.4, regenRatio: 0.88, level: 0.97 },
  // The game's CR220J uses the CR200J power car as a proxy. Scale gear
  // mesh from 174.97 Hz at 20 km/h (Table 1, a Chinese locomotive, not a fleet measurement).
  // https://www.mdpi.com/2076-3417/15/19/10597
  // https://www.youtube.com/watch?v=P9la7HDBagc and https://www.china-emu.cn/Trains/Model/CR200J3-B/
  'cr220j-fuxing': { baseHz: 58, riseHz: 205, kneeKmh: 67, steps: 2, meshHzPerKmh: 8.7485, regenRatio: 0.76, level: 1.12 },
  // https://www.youtube.com/watch?v=siRVfWGOHTo
  'cr400bf-fuxing': { baseHz: 105, riseHz: 329, kneeKmh: 105, steps: 2, meshHzPerKmh: 6.8, regenRatio: 0.95, level: 0.82 },
  // https://www.youtube.com/watch?v=jDkTO_8RQ8k
  'e5-shinkansen': { baseHz: 98, riseHz: 356, kneeKmh: 114, steps: 3, meshHzPerKmh: 5.9, regenRatio: 0.89, level: 0.8 }
}

export function driveHz(drive: Drive, kmh: number): number {
  const speed = Math.min(1, kmh / drive.kneeKmh)
  const cycles = 2 * Math.PI * drive.steps
  const sweep = cycles ? speed - 0.78 * Math.sin(cycles * speed) / cycles : speed
  return drive.baseHz + drive.riseHz * sweep + Math.max(0, kmh - drive.kneeKmh) * 0.48
}
