import type { TownLookName } from './townLooks'

/** Width (gable to gable), depth and height of each model of tools/asset-studio/blender/eu_houses.py, in metres. */
export const EU_HOUSES = {
  'tirol-small': [11, 10, 8.4], 'tirol-house': [14, 12, 9.2], 'tirol-farm': [19, 13, 10.6], 'tirol-pension': [22, 14, 13.2],
  'bavaria-small': [12, 10, 8.6], 'bavaria-house': [15, 11, 9.2], 'bavaria-farm': [27, 13, 10.4],
  'swiss-small': [11, 10, 9.2], 'swiss-house': [15, 11, 9.8], 'swiss-block': [22, 12, 12.6],
  narrow: [14, 7.5, 8.2], cabin: [8, 6, 5.4], row: [27, 9.5, 8.8],
  'hip-villa': [13, 12, 9.4], 'hip-block': [20, 13, 11.4],
  'flat-villa': [14, 11, 6.6], 'flat-block': [21, 14, 10], 'flat-attic': [24, 14, 13.6], 'flat-long': [38, 13, 9.4], 'flat-shop': [22, 15, 7.2],
  'city-house': [20, 14, 18.6], 'city-flat': [26, 14, 19.4], 'city-office': [30, 16, 22],
  'barn-small': [9, 7, 5.4], 'barn-large': [20, 12, 8.8], garage: [7, 6, 3], 'hall-small': [22, 14, 6.6], 'hall-large': [36, 22, 8.6]
} as const satisfies Record<string, readonly [number, number, number]>
export type EuHouseId = keyof typeof EU_HOUSES
export type EuPartId = 'yard-hedge' | 'yard-fence' | 'yard-car' | 'yard-shed' | 'yard-wood' | 'loose-window' | 'loose-balcony'

/** The foundation of a model goes this deep. */
const FOOT_M = 3.5
/** A model is stretched at most this much to its outline, and one side at most `skew` more than the other. The second row serves the odd shapes that no model fits well. */
const FITS = [{ low: 0.66, high: 1.5, skew: 1.5, flat: 0.62, tall: 1.5 }, { low: 0.45, high: 2, skew: 2.1, flat: 0.5, tall: 1.9 }]

const TIROL: EuHouseId[] = ['tirol-small', 'tirol-house', 'tirol-farm', 'tirol-pension']
const PITCHED: Partial<Record<TownLookName, EuHouseId[]>> = {
  tirol: TIROL,
  vorarlberg: ['swiss-small', 'swiss-house', 'swiss-block', 'tirol-small', 'tirol-house', 'bavaria-farm'],
  bavaria: ['bavaria-small', 'bavaria-house', 'bavaria-farm', 'tirol-house', 'tirol-farm', 'tirol-pension'],
  zurichsee: ['swiss-small', 'swiss-house', 'swiss-block']
}
const ANY: EuHouseId[] = ['narrow', 'cabin', 'row']
const FLAT: EuHouseId[] = ['flat-villa', 'flat-block', 'flat-attic', 'flat-long'], HIP: EuHouseId[] = ['hip-villa', 'hip-block']
const CITY: EuHouseId[] = ['city-house', 'city-flat', 'city-office'], CITY_FROM_M = 14.5, FLAT_TOPS = ['flat', 'hall', 'garage', 'city-flat', 'city-office']
const HALLS: EuHouseId[] = ['hall-small', 'hall-large'], BARNS: EuHouseId[] = ['garage', 'barn-small', 'barn-large']

export interface EuHouseSlot {
  id: EuHouseId | EuPartId
  x: number
  y: number
  z: number
  /** Turn about +Y that lays the +X of the model, its front gable, along the outline. */
  turn: number
  sx: number
  sy: number
  sz: number
  seed: number
  /** The roof bits of an outline tag (1 flat, 2 gabled, 3 hipped): the plain house far away takes the same roof. */
  roofKind: 1 | 2 | 3
}

export interface EuHouseOutline {
  seed: number
  look: TownLookName | undefined
  /** Share of flat and of hipped roofs of the region. */
  flat: number
  hipped: number
  x: number
  z: number
  ux: number
  uz: number
  lengthM: number
  widthM: number
  heightM: number
  /** Lowest corner of the land, and the ground at the door. */
  baseY: number
  groundY: number
  flags: number
  /** Unit vector to the line: the front of the house looks at the rider. */
  toLine: readonly [number, number]
}

const hash = (n: number): number => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

function candidates(h: EuHouseOutline): EuHouseId[] {
  const roof = h.flags & 3, kind = (h.flags >> 2) & 7, material = (h.flags >> 5) & 3, area = h.lengthM * h.widthM
  if (kind === 6) return []
  if (kind === 4 || material === 3) return HALLS
  if (kind === 5 || h.heightM < 4.2) return area > 60 || roof === 2 ? ['barn-small', 'barn-large'] : BARNS
  if (h.heightM > CITY_FROM_M) return roof === 1 ? ['city-flat', 'city-office', 'flat-attic'] : area > 500 ? CITY : [...CITY, ...FLAT, ...(PITCHED[h.look!] ?? [])]
  if (kind === 3) return roof >= 2 ? [...(PITCHED[h.look!] ?? []), ...ANY, ...HIP] : ['flat-shop', ...HALLS]
  if (area > 420) return roof >= 2 ? [...(PITCHED[h.look!] ?? PITCHED.zurichsee!), ...ANY, ...HIP] : h.heightM < 9.5 ? [...HALLS, 'flat-shop', 'flat-long'] : FLAT
  const pick = roof || (hash(h.seed * 1.31 + 5) < (area > 260 ? Math.min(1, h.flat * 1.8) : h.flat * 0.7) ? 1 : hash(h.seed * 2.7 + 1) < h.hipped ? 3 : 2)
  return pick === 1 ? FLAT : pick === 3 ? [...HIP, ...ANY] : [...(PITCHED[h.look!] ?? PITCHED.zurichsee!), ...ANY]
}

/** The model for a house on the map, or null when none fits without a visible stretch. */
export function matchEuHouse(h: EuHouseOutline): EuHouseSlot | null {
  const models = candidates(h)
  if (!models.length) return null
  return fit(h, models, FITS[0]) ?? fit(h, models, FITS[1]) ?? fit(h, [...ANY, ...FLAT, ...BARNS], FITS[1])
}

function fit(h: EuHouseOutline, models: EuHouseId[], FIT: (typeof FITS)[number]): EuHouseSlot | null {
  let best: EuHouseSlot | null = null, least = Infinity
  for (const [k, id] of models.entries()) {
    const [w, d, tall] = EU_HOUSES[id], sy = h.heightM / tall
    if (sy < FIT.flat || sy > FIT.tall) continue
    for (const across of [false, true]) {
      const sx = (across ? h.widthM : h.lengthM) / w, sz = (across ? h.lengthM : h.widthM) / d
      if (Math.min(sx, sz) < FIT.low || Math.max(sx, sz) > FIT.high || Math.max(sx / sz, sz / sx) > FIT.skew) continue
      const cost = Math.abs(Math.log(sx)) + Math.abs(Math.log(sz)) + Math.abs(Math.log(sx / sz)) + 1.2 * Math.abs(Math.log(sy)) + 0.35 * hash(h.seed * 3.3 + k * 1.7)
      if (cost >= least) continue
      least = cost
      let ax = across ? -h.uz : h.ux, az = across ? h.ux : h.uz
      if (ax * h.toLine[0] + az * h.toLine[1] < 0) [ax, az] = [-ax, -az]
      best = {
        id, sx, sy, sz, x: h.x, z: h.z, turn: Math.atan2(-az, ax), seed: h.seed,
        y: Math.min(h.groundY, h.baseY + FOOT_M * sy * 0.85),
        roofKind: FLAT_TOPS.some((t) => id.startsWith(t)) ? 1 : id.startsWith('hip') ? 3 : 2
      }
    }
  }
  return best
}
