import { lyingSnowFraction, seasonalMeanTempC, seasonalSnowLineM, type SnowNormals } from './seasonalSnow'

/** Real place of the train: everything that the season needs besides the date. */
export interface SeasonPlace {
  latDeg: number
  elevationM: number
  normals: SnowNormals
}

export interface Season {
  /** Mean air temperature of the day at the place. */
  meanTempC: number
  snowLineM: number
  /** Share of the ground at the place under lying snow. */
  lyingSnow: number
  /** tree.js Season of the leaves. */
  leaves: number
  /** Late-summer dryness of the grass, 0 to 1. */
  grassDry: number
  /** Brown winter grass, 0 to 1. Grass stays green where the winter is mild. */
  grassDormant: number
  /** Autumn colour of shrubs, 0 to 1. */
  colour: number
  /** Fallen leaves on the forest floor, 0 to 1. */
  litter: number
  /** Fields, 0 to 1. What no crop covers is ploughed earth. */
  crops: { rootLeaf: number; grainGreen: number; grainRipe: number; stubble: number }
}

/** The mean day temperature that opens the leaves in spring and ends the growth in autumn. */
const GROWTH_C = 10
/** Days on which a place like Zürich passes GROWTH_C. The curves below use its calendar. */
const REF_SPRING = 102
const REF_AUTUMN = 296
/** Plants follow a colder or warmer place by about half of the shift in temperature. */
const SHIFT_SHARE = 0.5
const SHIFT_MAX_DAYS = 30
const YEAR = 365.25

type Curve = readonly (readonly [day: number, value: number])[]

/** tree.js year: leaf-out from 0, full leaf by 0.1, autumn colour 0.52 to 0.7, bare from 0.78, first buds from 0.96. A tree and its leaves differ by up to 0.08 (TREE_TIMING_SPREAD), so all of them are bare at 0.87. */
const LEAVES: Curve = [[0, 0.87], [100, 0.87], [105, 1], [135, 1.1], [268, 1.52], [290, 1.62], [310, 1.78], [335, 1.87], [366, 1.87]]
const GRASS_DRY: Curve = [[188, 0], [222, 1], [255, 1], [284, 0.5], [304, 0]]
const GRASS_DORMANT: Curve = [[0, 1], [92, 1], [122, 0], [282, 0], [302, 1], [366, 1]]
const COLOUR: Curve = [[262, 0], [286, 1], [298, 1], [318, 0]]
/** Maize and potatoes: up in May, off the field by mid October. */
const ROOT_LEAF: Curve = [[125, 0], [170, 0.7], [195, 1], [262, 1], [285, 0]]
/** Winter grain: sown in October, ripe in early July, cut in late July, ploughed in September. */
const GRAIN_GREEN: Curve = [[0, 0.5], [90, 0.6], [125, 1], [205, 1], [215, 0], [292, 0], [330, 0.5], [366, 0.5]]
const GRAIN_RIPE: Curve = [[160, 0], [188, 1], [206, 1], [210, 0]]
const STUBBLE: Curve = [[206, 0], [210, 1], [255, 1], [272, 0]]
const LITTER: Curve = [[0, 0.8], [60, 0.6], [125, 0], [280, 0], [312, 1], [366, 0.8]]

function at(curve: Curve, day: number): number {
  if (day <= curve[0][0]) return curve[0][1]
  for (let i = 1; i < curve.length; i++) {
    const [d1, v1] = curve[i]
    if (day < d1) {
      const [d0, v0] = curve[i - 1]
      return v0 + ((v1 - v0) * (day - d0)) / (d1 - d0)
    }
  }
  return curve[curve.length - 1][1]
}

function smoothstep(from: number, to: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** Date in the calendar of the reference place, from the days on which this place starts and ends its growth. */
function growthDay(coldC: number, warmC: number, latDeg: number, dayOfYear: number): number {
  const day = (((dayOfYear + (latDeg < 0 ? YEAR / 2 : 0)) % YEAR) + YEAR) % YEAR
  const swing = Math.max(0.1, (warmC - coldC) / 2)
  const quarter = (Math.acos(Math.max(-1, Math.min(1, ((coldC + warmC) / 2 - GROWTH_C) / swing))) * YEAR) / (2 * Math.PI)
  const shift = (days: number) => Math.max(-SHIFT_MAX_DAYS, Math.min(SHIFT_MAX_DAYS, days * SHIFT_SHARE))
  const spring = REF_SPRING + shift(16 + quarter - REF_SPRING)
  const autumn = REF_AUTUMN + shift(16 + YEAR - quarter - REF_AUTUMN)
  if (day >= spring && day <= autumn) return REF_SPRING + ((day - spring) * (REF_AUTUMN - REF_SPRING)) / (autumn - spring)
  const sinceAutumn = (((day - autumn) % YEAR) + YEAR) % YEAR
  return (REF_AUTUMN + (sinceAutumn * (REF_SPRING + YEAR - REF_AUTUMN)) / (spring + YEAR - autumn)) % YEAR
}

export function seasonAt({ latDeg, elevationM, normals }: SeasonPlace, dayOfYear: number): Season {
  const lift = seasonalMeanTempC(normals, 0, elevationM) - seasonalMeanTempC(normals, 0)
  const coldC = Math.min(normals.janMeanC, normals.julMeanC) + lift
  const warmC = Math.max(normals.janMeanC, normals.julMeanC) + lift
  const day = growthDay(coldC, warmC, latDeg, dayOfYear)
  const snowLineM = seasonalSnowLineM(normals, dayOfYear)
  return {
    meanTempC: seasonalMeanTempC(normals, dayOfYear, elevationM),
    snowLineM,
    lyingSnow: lyingSnowFraction(elevationM, snowLineM),
    leaves: at(LEAVES, day) % 1,
    grassDry: at(GRASS_DRY, day) * smoothstep(17, 23, warmC),
    grassDormant: at(GRASS_DORMANT, day) * smoothstep(2.5, -1.5, coldC),
    colour: at(COLOUR, day) * smoothstep(5, -1, coldC),
    litter: at(LITTER, day),
    crops: { rootLeaf: at(ROOT_LEAF, day), grainGreen: at(GRAIN_GREEN, day), grainRipe: at(GRAIN_RIPE, day), stubble: at(STUBBLE, day) }
  }
}
