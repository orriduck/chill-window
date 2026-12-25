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
