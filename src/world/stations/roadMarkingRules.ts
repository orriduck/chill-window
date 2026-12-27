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
}): RoadMarkingSample {
  const { cls, halfW, oneway, doubleCentreRule } = params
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
  const lanes = hardShoulder ? mwLanes : streetLanes
  const usMwLaneW = Math.max(2.8, Math.min(3.75, (w - 0.9) / lanes))
  const laneW = usMotorway ? usMwLaneW : euMotorway ? EU_MW_LANE_W_M : w / lanes
  const paved = laneW * lanes * 0.5
  const arterialTwoWay = cls <= US_DOUBLE_CENTRE_MAX_CLS && halfW >= US_DOUBLE_CENTRE_MIN_HALF_M && lanes >= 1.5 && doubleCentreRule
  const hasCentre = !oneway && (lanes >= 3.5 || arterialTwoWay)
  return {
    lanes,
    laneW,
    paved,
    hasCentre,
    doubleCentre: hasCentre && doubleCentreRule,
    leftEdgeUsesCentreColour: oneway && doubleCentreRule,
    laneDashAtCentreSuppressed: hasCentre
  }
}
