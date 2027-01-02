import type { TownLook } from './StationKitGeometry'

/** The house material reads a tint as linear light. A colour from a photo must be turned into it, or a red roof looks pink. */
export const photo = (...hex: number[]) => hex.map((h) => [16, 8, 0].reduce((out, bit) => out | (Math.round(255 * Math.pow(((h >> bit) & 255) / 255, 2.2)) << bit), 0))
const GRAVEL = photo(0x8c8a85, 0x7d7b77, 0x969590), TIMBER = photo(0x6b4d33, 0x7a5a3c, 0x59402b, 0x8a6a48)

/**
 * Houses of a region beside an open line, by name in `looks` of tools/station-refs/lines/<line>.json. Roof shapes and
 * colours follow the tags of OpenStreetMap within 600 m of Innsbruck–Salzburg. Eaves, timber gables and balconies are estimated.
 */
export const TOWN_LOOKS = {
  /** Nunavik & Hudson Strait (Ungava Bay / Baffin): weathered Nordic/Arctic corrugated & timber siding (iron-oxide red, muted ochre, slate blue, grey-green, frost grey) under dark standing-seam metal roofs. */
  ungava: {
    walls: photo(0x7e3f35, 0xa3844e, 0x495f70, 0x4c6057, 0xbab6ad, 0x6f3932, 0x526776, 0x93784a, 0xa6a49d),
    industrialWalls: photo(0x526470, 0x76423a, 0x69747c, 0x937b52, 0x9e9f9a),
    roofs: photo(0x2f363d, 0x3b454f, 0x5a342e, 0x454c52, 0x565f66),
    hipped: 0.02, flat: 0.08, flatRoofs: GRAVEL, timber: TIMBER
  },
  /** Nunavut / Baffin coastal communities (Iqaluit, Pangnirtung, Qikiqtarjuaq): weathered Nordic/Arctic siding over raised permafrost pilings and standing-seam metal roofs. */
  nunavut: {
    walls: photo(0x7e3f35, 0xa3844e, 0x495f70, 0x4c6057, 0xbab6ad, 0x596c75, 0x73423a, 0x96825b),
    clapboardWalls: photo(0x7e3f35, 0xa3844e, 0x495f70, 0x4c6057, 0xbab6ad, 0x596c75),
    industrialWalls: photo(0x6e7880, 0x949690, 0x4d5b66, 0x7c5c4a),
    roofs: photo(0x343c44, 0x485159, 0x2c3844, 0x543631, 0x41464b),
    hipped: 0.04, flat: 0.18, flatRoofs: photo(0x4b5158, 0x5c6268, 0x41474e), timber: TIMBER
  },
  /** Of the tagged roofs 47 % are gables, 33 % flat, most in the city blocks, and 8 % hipped. Most are grey. */
  tirol: {
    walls: photo(0xf3f0e6, 0xf0e8d2, 0xefe2b8, 0xe9dcc0, 0xf5f2ea, 0xe4dccb, 0xdcc8a2),
    roofs: photo(0x5a5957, 0x686663, 0x4b4744, 0x5b4238, 0x6d3f31, 0x777470),
    hipped: 0.1, flat: 0.2, flatRoofs: GRAVEL, timber: TIMBER, alpine: { rise: 0.42, eavesM: 1.1, across: 0.4, timberGables: 0.5, balcony: 0.45 }
  },
  /** Rhine valley and Walgau: Swiss roofs over plaster walls, among them many flat new houses. Colours are estimated from satellite pictures. */
  vorarlberg: {
    walls: photo(0xf4f1e8, 0xf0e9d6, 0xeadfc4, 0xf5f3ee, 0xddd6c8, 0xe6d3ac, 0xd3cdc0),
    industrialWalls: photo(0xd2d2cc, 0xc6cacb, 0xb7bcbf, 0xe3e0d4),
    roofs: photo(0x6f4033, 0x7c4a3b, 0x5f3a2f, 0x5a4a42, 0x5a5957, 0x686663),
    hipped: 0.12, flat: 0.22, flatRoofs: GRAVEL, timber: TIMBER, alpine: { rise: 0.55, eavesM: 0.8, across: 0.3, timberGables: 0.3, balcony: 0.35 }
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
  },
  /** Boston and Cambridge: of 1,729 buildings with a wall material on OpenStreetMap 55 % are brick, 21 % stone or concrete, 10 % glass and 10 % metal. */
  boston_city: {
    walls: photo(0x8e473a, 0x9f5646, 0xa4664f, 0x7d3d32, 0x96604e, 0xc9bda6, 0xb8ab98, 0xd8d2c4),
    brickWalls: photo(0x8e473a, 0x9f5646, 0x7d3d32, 0x96604e, 0xa4664f),
    clapboardWalls: photo(0xe3dccb, 0xd1c8b4, 0xb9bfae, 0xa3adb0, 0x9f5646, 0xc4b08f),
    industrialWalls: photo(0x96604e, 0x8e473a, 0xa4664f, 0xc2b7a3, 0xb0a695, 0x9a958c, 0x8a6552, 0xcbc4b6),
    roofs: photo(0x3d4044, 0x4b4d51, 0x35383c, 0x57534e, 0x46484b),
    hipped: 0.14, flat: 0.6, flatRoofs: GRAVEL, timber: TIMBER
  },
  /** Great Lakes & Midwest metro approaches (Chicago western suburbs, Gary-Hammond, Toledo, Cleveland, Omaha): Chicago common red/buff brick, Bedford limestone, warm precast concrete, and dark shingle/tar roofs. */
  midwest_metro: {
    walls: photo(0x9a4b38, 0xa66449, 0x844132, 0xc8b596, 0xd4c7ad, 0xb2aba0, 0x9e9a92, 0xc2bcb2, 0x8f8c86, 0x7f5847),
    brickWalls: photo(0x9a4b38, 0xa66449, 0x844132, 0xb47b54, 0x8d523d, 0xc6ae88),
    clapboardWalls: photo(0xe4dfd3, 0xd7d0c2, 0xc8c3b6, 0xbac0ba, 0xd0c2aa, 0xa89f90),
    industrialWalls: photo(0xb4afa6, 0x9c9a95, 0xc4beb4, 0x8d9296, 0xa59a8d, 0x82868a),
    roofs: photo(0x414346, 0x4f4c48, 0x383a3d, 0x5a544d, 0x62666b),
    hipped: 0.16, flat: 0.44, flatRoofs: GRAVEL, timber: TIMBER
  },
  /** Illinois, Indiana, Ohio and eastern Iowa heartland towns (Galesburg, Aurora, Ottumwa, Burlington, Elkhart): warm terracotta/buff brick storefronts, Indiana limestone, cream/wheat/sage clapboard and weathered shingle or standing-seam metal roofs. */
  midwest_town: {
    walls: photo(0xe6e0d2, 0xd8d1c1, 0xcabfa9, 0xbec2b8, 0x9f513c, 0xb06b4c, 0xcab38c, 0xb8b2a5, 0xd9cbb1, 0x99a3a8),
    brickWalls: photo(0x9f513c, 0xb06b4c, 0x8b4433, 0xc4a47c, 0xa57154),
    clapboardWalls: photo(0xe6e0d2, 0xd8d1c1, 0xcabfa9, 0xbec2b8, 0xd9cbb1, 0xcdc7ba, 0x99a3a8, 0xdfd9ca),
    industrialWalls: photo(0xb9b8b2, 0xa5a8aa, 0xc7c4bc, 0x92989c, 0xafa79a, 0x868c90),
    roofs: photo(0x444548, 0x54504a, 0x6a6e72, 0x5e554c, 0x777c80, 0x5d453d),
    hipped: 0.22, flat: 0.16, flatRoofs: photo(0x96928a, 0x85827b, 0xa29e96), timber: TIMBER
  },
  /** Great Plains towns (Lincoln, Ashland, Plattsmouth, Red Oak, Creston, Osceola): sun-washed buff limestone, golden Prairie brick, pale linen/sand/cedar clapboard, galvanized ag-shed siding and weathered asphalt or galvanized/barn-russet metal roofs. */
  plains_town: {
    walls: photo(0xe9e3d5, 0xddd3be, 0xcfc1a6, 0xd6cdb9, 0xc5ad87, 0xa66045, 0xb57956, 0xc4c4ba, 0xb7aa94, 0xe2dac8),
    brickWalls: photo(0xa66045, 0xb57956, 0xc8ab82, 0x94523b, 0xb99469),
    clapboardWalls: photo(0xe9e3d5, 0xddd3be, 0xcfc1a6, 0xd6cdb9, 0xc4c4ba, 0xb7aa94, 0xe2dac8, 0xc2b9a5),
    industrialWalls: photo(0xc3c3be, 0xb0b3b5, 0xcbc7be, 0x9ea3a6, 0xb8b0a3, 0x92979a),
    roofs: photo(0x4c4a46, 0x5e5850, 0x797e82, 0x6b6f73, 0x67493f, 0x595e58),
    hipped: 0.24, flat: 0.14, flatRoofs: photo(0x9d988e, 0x8e8980, 0xa8a39a), timber: photo(0x78593c, 0x876747, 0x674b33, 0x947553)
  },
  /** SW Greenland coastal towns (Nuuk, Paamiut): Nordic painted clapboard (fjord red, ochre, cobalt, sea teal, off-white, moss) under dark slate/metal gabled roofs. */
  greenland: {
    walls: photo(0xb9382d, 0xe89d1c, 0x245eaa, 0x287f99, 0xe5e2da, 0x50816b, 0x9c3b2e, 0xd99e2b, 0x3b6fa0, 0xddd9cf),
    clapboardWalls: photo(0xb9382d, 0xe89d1c, 0x245eaa, 0x287f99, 0xe5e2da, 0x50816b, 0x9c3b2e, 0xd99e2b, 0x3b6fa0, 0xddd9cf),
    industrialWalls: photo(0x7d848a, 0x6c747b, 0x93999e, 0x4f6170, 0x8c4236),
    roofs: photo(0x2f343a, 0x3b4148, 0x454c54, 0x5c342e, 0x262b30),
    hipped: 0.06, flat: 0.05, flatRoofs: photo(0x454b52, 0x393f45, 0x545a61), timber: photo(0x52463a, 0x635547, 0x43392f)
  },
  /** Greenlandic painted timber clapboard towns (Tasiilaq, Nuuk, Sisimiut, Qaqortoq): iconic red, ochre, cobalt, fjord blue/teal, moss and white gabled houses on dark roofs. */
  greenland_clapboard: {
    walls: photo(0xb9382d, 0xe89d1c, 0x245eaa, 0x287f99, 0x50816b, 0xf2efe9, 0xa83228, 0xd8a832, 0x2f6885, 0xe6e1d6),
    clapboardWalls: photo(0xb9382d, 0xe89d1c, 0x245eaa, 0x287f99, 0x50816b, 0xf2efe9, 0xc44836, 0xe09624, 0x31699e, 0xdcd7cc),
    industrialWalls: photo(0x9ca3a8, 0x868e94, 0xb8b5ae, 0x287f99, 0xb9382d),
    roofs: photo(0x2f3338, 0x3b4046, 0x4a4d52, 0x272b30, 0x5b3b34),
    hipped: 0.04, flat: 0.06, flatRoofs: photo(0x6e7175, 0x5c5f63, 0x7d8084), timber: TIMBER
  },
  /** Icelandic coastal towns (Reykjavík, Höfn): colorful bárujárn corrugated-iron & painted timber facades (harbour red, cobalt, ochre, glacial white, slate teal, seafoam) under dark corrugated roofs. */
  iceland_corrugated: {
    walls: photo(0xb9382d, 0x245eaa, 0xe89d1c, 0xf2efe9, 0x287f99, 0x50816b, 0xd1d8e3, 0x3b4248),
    clapboardWalls: photo(0xb9382d, 0x245eaa, 0xe89d1c, 0xf2efe9, 0x287f99, 0x50816b, 0x8d0c0c, 0x3d6b7d),
    industrialWalls: photo(0x525860, 0x7b828a, 0xa8aeb5, 0x287f99, 0xb9382d),
    roofs: photo(0x2f343a, 0x3b4148, 0x7a2f26, 0x2c4b59, 0x464c52),
    hipped: 0.05, flat: 0.10, flatRoofs: photo(0x52565c, 0x64686e, 0x42464c), timber: TIMBER
  },
  /** Faroese towns (Tórshavn): dark tarred timber & bright painted clapboard (oxide red, Atlantic blue, ochre, white) under turf-green and dark slate gabled roofs. */
  faroe_basalt_turf: {
    walls: photo(0x232629, 0xb9382d, 0x245eaa, 0xd99b26, 0xf2efe9, 0x2f343a, 0x9c3227, 0x3b6fa0),
    clapboardWalls: photo(0x232629, 0xb9382d, 0x245eaa, 0xd99b26, 0xf2efe9),
    industrialWalls: photo(0x3a4046, 0x5c636a, 0x8f9499, 0x245eaa, 0xb9382d),
    roofs: photo(0x3b5e3c, 0x486942, 0x26292e, 0x343940, 0x4a5248),
    hipped: 0.02, flat: 0.04, flatRoofs: photo(0x3b5e3c, 0x44494f, 0x2c3035), timber: photo(0x2a2420, 0x3b3129, 0x1f1b18)
  },
  /** Shetland & Caithness Scottish towns (Lerwick, Thurso): dressed Caithness flagstone, weathered grey granite, harled off-white stone under grey Scottish slate gabled roofs. */
  scotland_stone: {
    walls: photo(0x7c7a74, 0x8f8a80, 0x6e6d68, 0xb8b2a6, 0xd2cdc2, 0x9a9284, 0x73767a, 0xc7c2b8),
    brickWalls: photo(0x7c7a74, 0x8f8a80, 0x6e6d68, 0x9a9284),
    clapboardWalls: photo(0xc7c2b8, 0xd2cdc2, 0xb8b2a6, 0x8f8a80),
    industrialWalls: photo(0x6d7278, 0x84898f, 0x9ea2a6, 0x5d6268),
    roofs: photo(0x34383e, 0x41464d, 0x2b2f35, 0x4d5259, 0x3a3f46),
    hipped: 0.06, flat: 0.06, flatRoofs: photo(0x52565c, 0x62666c, 0x464a50), timber: TIMBER
  }
} satisfies Record<string, TownLook>

export type TownLookName = keyof typeof TOWN_LOOKS
