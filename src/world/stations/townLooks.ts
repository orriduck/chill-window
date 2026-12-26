import type { TownLook } from './StationKitGeometry'

/** The house material reads a tint as linear light. A colour from a photo must be turned into it, or a red roof looks pink. */
export const photo = (...hex: number[]) => hex.map((h) => [16, 8, 0].reduce((out, bit) => out | (Math.round(255 * Math.pow(((h >> bit) & 255) / 255, 2.2)) << bit), 0))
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
  /** Left shore of Lake Zürich. Of the 481 tagged roofs within 600 m of km 8.3 to 20.5, 38 % are flat, and 13 % of the pitched ones have a hip. Colours are estimated from satellite pictures and cab views. */
  zurichsee: {
    walls: photo(0xf4f1e8, 0xefe8d6, 0xe9dcc0, 0xebe0c8, 0xf5f3ee, 0xd9d3c6, 0xdcc8a8, 0xcfcac0),
    industrialWalls: photo(0xd2d2cc, 0xc6cacb, 0xb7bcbf, 0xe3e0d4, 0xcfcac0),
    roofs: photo(0x7a3f30, 0x86493a, 0x6b3a2e, 0x8f5443, 0x5a4a42, 0x5a5957),
    hipped: 0.13, flat: 0.38, flatRoofs: GRAVEL, timber: TIMBER
  },
  /** Northeast Corridor urban approaches (NYC, New Haven, Providence, Boston): red brick, brownstone, limestone and muted concrete under dark shingle or flat tar roofs. Estimated from cab views. */
  nec_metro: {
    walls: photo(0x8e4236, 0x9c503f, 0x7c392f, 0x8a6958, 0x9b7c68, 0xb5b2ac, 0x9e9fa2, 0xc7c4bc, 0xaba8a0, 0x8c9398),
    brickWalls: photo(0x8e4236, 0x9c503f, 0x7c392f, 0x8a6958, 0x9b7c68),
    clapboardWalls: photo(0xe5e3dc, 0xd8d5cc, 0xc3c4be, 0xb5bec2, 0xc9bfa8, 0x9c503f),
    industrialWalls: photo(0xb5b2ac, 0x9e9fa2, 0xc4c1b9, 0x8c9398, 0x7f8286, 0xa89f94),
    roofs: photo(0x3e4145, 0x4c4e52, 0x34373b, 0x595550, 0x484a4d),
    hipped: 0.12, flat: 0.48, flatRoofs: GRAVEL, timber: TIMBER
  },
  /** Coastal Connecticut, Rhode Island, Massachusetts and Maine towns: painted clapboard (warm pearl, ivory, sage, slate-blue) mixed with Colonial brick under dark asphalt shingles. Estimated from cab views. */
  new_england: {
    walls: photo(0xe9e8e3, 0xdcdad2, 0xc5c3bc, 0xbcc4be, 0xa5b1b9, 0x8e473a, 0x9f5646, 0xc4b9a6, 0xb3aa9b, 0xe1dfd8),
    brickWalls: photo(0x8e473a, 0x9f5646, 0x7d3d32, 0x96604e),
    clapboardWalls: photo(0xe9e8e3, 0xdcdad2, 0xc5c3bc, 0xbcc4be, 0xa5b1b9, 0xc4b9a6, 0xb3aa9b, 0xe1dfd8),
    industrialWalls: photo(0xb4b2ab, 0x9d9fa3, 0xc2bfb7, 0x888f94, 0x7b7e82, 0xa69d92),
    roofs: photo(0x3d4044, 0x4b4d51, 0x35383c, 0x57534e, 0x46484b),
    hipped: 0.14, flat: 0.14, flatRoofs: GRAVEL, timber: TIMBER
  }
} satisfies Record<string, TownLook>

export type TownLookName = keyof typeof TOWN_LOOKS
