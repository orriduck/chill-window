/** Road paint colours per country (sRGB hex): zebra crossings, the centre line, and lane and edge lines. */
export interface RoadMarkingColours {
  zebra: number
  centre: number
  lane: number
}

const WHITE = 0xe2e2da
const YELLOW = 0xe8bf2a

const DEFAULT: RoadMarkingColours = { zebra: WHITE, centre: WHITE, lane: WHITE }

/** Countries whose rule differs from all-white paint; keys match `GLOBAL_STATIONS[].country`. */
const RULES: Record<string, RoadMarkingColours> = {
  Switzerland: { zebra: YELLOW, centre: WHITE, lane: WHITE },
  USA: { zebra: WHITE, centre: YELLOW, lane: WHITE },
  Canada: { zebra: WHITE, centre: YELLOW, lane: WHITE },
  China: { zebra: WHITE, centre: YELLOW, lane: WHITE }
}

export function roadMarkingColours(country: string | undefined): RoadMarkingColours {
  return (country && RULES[country]) || DEFAULT
}
