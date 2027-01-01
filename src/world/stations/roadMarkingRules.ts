/** Road paint colours and dash pattern per country (sRGB hex): zebra crossings, centre line, lane/edge lines, dash pitch/duty, double centre line. */
export interface RoadMarkingColours {
  zebra: number
  centre: number
  lane: number
  dashPitch: number
  /** Lane lines of a motorway: 6 m and a gap of 12 m in Europe. */
  motorwayPitch: number
  dashDuty: number
  doubleCentre: boolean
}

const WHITE = 0xe2e2da
const YELLOW = 0xe8bf2a

const DEFAULT: RoadMarkingColours = { zebra: WHITE, centre: WHITE, lane: WHITE, dashPitch: 9, motorwayPitch: 18, dashDuty: 0.34, doubleCentre: false }

/** Countries whose rule differs from European all-white paint; keys match `GLOBAL_STATIONS[].country`. */
const RULES: Record<string, RoadMarkingColours> = {
  Switzerland: { zebra: YELLOW, centre: WHITE, lane: WHITE, dashPitch: 9, motorwayPitch: 18, dashDuty: 0.34, doubleCentre: false },
  USA: { zebra: WHITE, centre: YELLOW, lane: WHITE, dashPitch: 12.2, motorwayPitch: 12.2, dashDuty: 0.25, doubleCentre: true },
  Canada: { zebra: WHITE, centre: YELLOW, lane: WHITE, dashPitch: 12.2, motorwayPitch: 12.2, dashDuty: 0.25, doubleCentre: true },
  China: { zebra: WHITE, centre: YELLOW, lane: WHITE, dashPitch: 10, motorwayPitch: 15, dashDuty: 0.35, doubleCentre: true }
}

export function roadMarkingColours(country: string | undefined): RoadMarkingColours {
  return (country && RULES[country]) || DEFAULT
}

/** Marks at one place of a street: where traffic gives way, people cross and lanes part. Lengths in metres. */
export interface RoadMarkRule {
  /** Line across the minor street at a junction without signals. */
  minor: 'stop' | 'yield'
  /** `teeth` are triangles toward the driver, `dashes` a broken wide line. */
  yield: 'teeth' | 'dashes'
  /** The minor street gets its line where the major one is at least of this class. In Europe the right goes first between small streets. */
  minorFromCls: number
  stopM: number
  /** Crossing, along the street, and between it and the stop line. */
  crossingM: number
  stopBackM: number
  /** Broken edge line of a motorway beside a ramp: wide, painted and open. */
  rampDash: readonly [widthM: number, lineM: number, gapM: number]
  /** Bars in the wedge between a motorway and its ramp: one each so many metres, 0 for none. */
  hatchPitchM: number
  /** Yellow double line between the directions, and American lane widths on motorways. */
  doubleCentre: boolean
}

const EUROPE: RoadMarkRule = { minor: 'yield', yield: 'dashes', minorFromCls: 4, stopM: 0.5, crossingM: 4, stopBackM: 1, rampDash: [0.3, 6, 3], hatchPitchM: 3, doubleCentre: false }
const AMERICA: RoadMarkRule = { minor: 'stop', yield: 'teeth', minorFromCls: 6, stopM: 0.5, crossingM: 3, stopBackM: 1.2, rampDash: [0.2, 0.9, 2.7], hatchPitchM: 0, doubleCentre: true }
const MARKS: Record<string, RoadMarkRule> = {
  USA: AMERICA,
  Canada: AMERICA,
  Switzerland: { ...EUROPE, yield: 'teeth' }
}

/** Austria, France, Germany and the rest of Europe share one rule. */
export const roadMarkRule = (country: string | undefined): RoadMarkRule => (country && MARKS[country]) || EUROPE

/** Lanes of a street as the map gives them: with and against its direction, and a lane for turns from both sides. */
export type RoadLanes = readonly [along: number, against: number, shared: boolean]

const ONE_WAY_CODE = 128
/** Green of the tint of a street, 0 to 1: one way or not, and the lanes where the map has them. The road material reads the same code. */
export function laneTint(oneway: boolean, lanes?: RoadLanes): number {
  if (!lanes) return oneway ? 1 : 0
  return (oneway ? ONE_WAY_CODE + Math.min(8, lanes[0]) : 1 + (Math.min(5, lanes[0]) - 1) * 10 + (Math.min(5, lanes[1]) - 1) * 2 + (lanes[2] ? 1 : 0)) / 255
}
/** Blue of the tint: 1 for a surface without lines, or a street without the edge line on its right or its left. */
/** Blue of the tint of a street whose paint lies on it as marks: no line of the material, but its kerb. */
export const PHOTO_TINT = 120 / 255
export const EDGE_OFF = { right: 51 / 255, left: 102 / 255 } as const

/** Shared road-marking geometry constants (mirrored verbatim in StationKitMaterials.ts TSL shader). */
export const TWO_WAY_LANE_PAIR_M = 6.4
export const ONE_WAY_STREET_LANE_M = 3.2
export const EU_MW_SHOULDER_M = 3.0
export const EU_MW_LANE_DIV_M = 3.6
export const EU_MW_LANE_W_M = 3.75
export const US_MW_SHOULDER_M = 1.0
export const US_MW_LANE_M = 3.5
export const CENTRE_CLEAR_M = 0.35
export const US_DOUBLE_CENTRE_MAX_CLS = 3.5
export const US_DOUBLE_CENTRE_MIN_HALF_M = 2.8

export interface RoadMarkingSample {
  lanes: number
  laneW: number
  paved: number
  hasCentre: boolean
  doubleCentre: boolean
  leftEdgeUsesCentreColour: boolean
  laneDashAtCentreSuppressed: boolean
  /** Where the two directions part, in metres left of the middle. */
  centreAt: number
}

/**
 * Pure CPU mirror of the `StationKitRoad` TSL lane-marking math for deterministic unit testing.
 * Keeps two-way roads on even lane counts, separates EU hard-shoulder motorways from US separated
 * carriageways, suppresses dashed lane bleed inside double-yellow gaps, and colours US one-way
 * left edge lines yellow (`uCentreColour`).
 */
export function computeRoadMarkingLayout(params: {
  cls: number
  halfW: number
  oneway: boolean
  doubleCentreRule: boolean
  known?: RoadLanes
}): RoadMarkingSample {
  const { cls, halfW, oneway, doubleCentreRule, known } = params
  const w = halfW * 2
  const hardShoulder = cls <= 0.5 && oneway
  const usMotorway = hardShoulder && doubleCentreRule
  const euMotorway = hardShoulder && !doubleCentreRule
  const twoWayLanes = Math.max(2, Math.floor(w / TWO_WAY_LANE_PAIR_M) * 2)
  const oneWayStreetLanes = Math.max(1, Math.floor(w / ONE_WAY_STREET_LANE_M))
  const streetLanes = oneway ? oneWayStreetLanes : twoWayLanes
  const euMwLanes = Math.max(1, Math.floor((w - EU_MW_SHOULDER_M) / EU_MW_LANE_DIV_M))
  const usMwLanes = Math.max(1, Math.floor((w - US_MW_SHOULDER_M) / US_MW_LANE_M + 0.5))
  const mwLanes = doubleCentreRule ? usMwLanes : euMwLanes
  const lanes = known ? known[0] + known[1] + (known[2] ? 1 : 0) : hardShoulder ? mwLanes : streetLanes
  const usMwLaneW = Math.max(2.8, Math.min(3.75, (w - 0.9) / lanes))
  const laneW = usMotorway ? usMwLaneW : euMotorway ? EU_MW_LANE_W_M : w / lanes
  const paved = laneW * lanes * 0.5
  const arterialTwoWay = cls <= US_DOUBLE_CENTRE_MAX_CLS && halfW >= US_DOUBLE_CENTRE_MIN_HALF_M && lanes >= 1.5 && doubleCentreRule
  const hasCentre = !oneway && (lanes >= (known ? 2.5 : 3.5) || arterialTwoWay)
  return {
    lanes,
    laneW,
    paved,
    hasCentre,
    doubleCentre: hasCentre && doubleCentreRule,
    leftEdgeUsesCentreColour: oneway && doubleCentreRule,
    laneDashAtCentreSuppressed: hasCentre,
    centreAt: known && !oneway ? known[0] * laneW - paved : 0
  }
}
