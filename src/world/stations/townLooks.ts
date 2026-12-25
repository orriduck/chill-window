import type { TownLook } from './StationKitGeometry'

/** The house material reads a tint as linear light. A colour from a photo must be turned into it, or a red roof looks pink. */
const photo = (...hex: number[]) => hex.map((h) => [16, 8, 0].reduce((out, bit) => out | (Math.round(255 * Math.pow(((h >> bit) & 255) / 255, 2.2)) << bit), 0))
const GRAVEL = photo(0x8c8a85, 0x7d7b77, 0x969590), TIMBER = photo(0x6b4d33, 0x7a5a3c, 0x59402b, 0x8a6a48)

/**
 * Houses of a region beside an open line, by name in `looks` of tools/station-refs/lines/<line>.json. Roof shapes and
 * colours follow the tags of OpenStreetMap within 600 m of Innsbruck–Salzburg. Eaves, timber gables and balconies are estimated.
 */
export const TOWN_LOOKS = {
  /** Of the tagged roofs 47 % are gables, 33 % flat, most in the city blocks, and 8 % hipped. Most are grey. */
  tirol: {
    walls: photo(0xf3f0e6, 0xf0e8d2, 0xefe2b8, 0xe9dcc0, 0xf5f2ea, 0xe4dccb, 0xdcc8a2),
    roofs: photo(0x5a5957, 0x686663, 0x4b4744, 0x5b4238, 0x6d3f31, 0x777470),
    hipped: 0.1, flat: 0.2, flatRoofs: GRAVEL, timber: TIMBER, alpine: { rise: 0.42, eavesM: 1.1, across: 0.4, timberGables: 0.5, balcony: 0.45 }
  },
  /** 83 % gables, 5 % hipped, 4 % flat. Most are red. */
  bavaria: {
    walls: photo(0xf6f4ec, 0xf4f0e2, 0xf1e9cf, 0xefe3bd, 0xf5f3ee, 0xe9e3d3),
    roofs: photo(0x7f3527, 0x8a3e2d, 0x71301f, 0x94482f, 0x693527, 0x5b4238),
    hipped: 0.06, flat: 0.05, flatRoofs: GRAVEL, timber: TIMBER, alpine: { rise: 0.45, eavesM: 1, across: 0.4, timberGables: 0.45, balcony: 0.4 }
  },
  /** Northeast Corridor urban approaches (NYC, New Haven, Providence, Boston): red brick, brownstone, limestone and muted concrete under dark shingle or flat tar roofs. Estimated from cab views. */
  nec_metro: {
    walls: photo(0x8e4236, 0x9c503f, 0x7c392f, 0x8a6958, 0x9b7c68, 0xb5b2ac, 0x9e9fa2, 0xc7c4bc, 0xaba8a0, 0x8c9398),
    roofs: photo(0x3e4145, 0x4c4e52, 0x34373b, 0x595550, 0x484a4d),
    hipped: 0.1, flat: 0.48, flatRoofs: GRAVEL
  },
  /** Coastal Connecticut, Rhode Island, Massachusetts and Maine towns: painted clapboard (warm pearl, ivory, sage, slate-blue) mixed with Colonial brick under dark asphalt shingles. Estimated from cab views. */
  new_england: {
    walls: photo(0xe9e8e3, 0xdcdad2, 0xc5c3bc, 0xbcc4be, 0xa5b1b9, 0x8e473a, 0x9f5646, 0xc4b9a6, 0xb3aa9b, 0xe1dfd8),
    roofs: photo(0x3d4044, 0x4b4d51, 0x35383c, 0x57534e, 0x46484b),
    hipped: 0.14, flat: 0.14, flatRoofs: GRAVEL
  }
} satisfies Record<string, TownLook>

export type TownLookName = keyof typeof TOWN_LOOKS
