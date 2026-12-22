// Track-local metres. Profiles follow the station cards, including the
// opposite island. Heights and member pitches are photo-based estimates.
export function addJinghuHall(kit, source) {
  if (source.id === 'shanghai-hongqiao') hongqiao(kit, source.districtHall)
  if (source.id === 'suzhou-north') suzhou(kit, source.suzhouOutline)
}

function hongqiao({ box, member, glass }, outline) {
  // Carry the existing south return through the hall. The playable arched
  // shed remains below this deck. Neither an avenue nor a house fits here.
  const south = outline[3][0], north = outline[10][0]
  const piers = [16.15, 33.65, 55.5, 76.7, 97, 118.8, 139.1, 161.2]
  const end = 173.4
  const slab = (x0, x1, z0, z1) => box(x0, x1, z0, z1, 11.95, 13.15, 0x777e80)
  slab(-175, 15, south, north)
  slab(17.35, end, south, north)
  slab(15, 17.35, south, -16)
  slab(15, 17.35, 6.12, north)
  box(-175, 175, south - 1, north + 1, 19.45, 20.5, 0xaebdc1)
  for (const z of [south, north]) {
    const stop = z === south ? 30.5 : 175
    box(-175, stop, z - .3, z + .3, 13.15, 19.55, 0x465e68, glass)
    for (let x = -174; x < stop; x += 8) box(x, x + .36, z - .52, z + .52, 13.15, 19.55, 0xc2cdd0)
  }
  // Continue the seven islands from the canopy, with a wider landing on the
  // player side. Lowest steel at the yard is above the existing shed crown.
  // A darker joint between granite bays and a continuous warning band on
  // the far edge. End the landing at the playable platform's north ramp.
  box(7.08, 17.35, south, 33, -1.35, .895, 0x575c5e)
  for (let z = south; z < 33; z += 3) {
    for (const [a, b, colour] of [[7.08, 8.35, 0x898e8b], [8.4, 12, 0xaaaaa1], [12.05, 17.35, 0x9d9f99]])
      box(a, b, z, Math.min(z + 2.95, 33), .89, .96, colour)
  }
  box(15, 17.35, 33, north, -1.35, .96, 0x93999a)
  box(16.82, 17.06, south, -16, .96, 1, 0xd1a954)
  box(16.82, 17.06, 7, north, .96, 1, 0xd1a954)
  for (const [i, x] of piers.entries()) {
    if (i) {
      box(x - 2.72, x + 2.72, south, north, -1.25, 1.04, 0xbab9b0)
      for (const side of [-1, 1]) {
        const line = x + side * 2.28
        box(line - .13, line + .13, south, north, 1.04, 1.1, 0xdbb254)
      }
    }
    for (let z = -64; z < north; z += 24) {
      if (!i && z === -16) continue
      box(x - .78, x + .78, z - .76, z + .76, .9, 12, 0xb6b8b7)
      box(x - .85, x + .85, z - .83, z + .83, .94, 1.56, 0x565e61)
      box(x - 1.1, x + 1.1, z - 1.15, z + 1.15, 11.3, 12, 0xa0abae)
      for (const dx of [-.48, .48]) box(x - .82, x - .74, z + dx, z + dx + .06, 1.56, 11.4, 0x626d70)
    }
    for (const dx of [-2.4, 2.4]) {
      const l = x + dx
      box(l - .25, l + .25, south, north, 11.66, 12, 0xd3d1c1)
      box(l - .1, l + .1, south, north, 11.6, 11.67, 0xfff2d4)
    }
  }
  // The handrails beside the upper opening return to a post at each end.
  for (const x of [14.94, 17.41]) {
    box(x - .06, x + .06, -16, 6.12, 14.18, 14.27, 0x465357)
    for (let z = -16; z <= 6; z += 2) box(x - .05, x + .05, z - .05, z + .05, 13.1, 14.2, 0x6e8084)
  }
  // Paired flights and a glazed lift with recessed doors by the landing.
  member('flight', 16.17, -15)
  for (let i = 0; i < 66; i++) {
    const z = -15 + i * .32, y = .96 + (i + 1) * 12.19 / 66
    box(15.12, 17.22, z, z + .32, y - .64, y, 0x616970)
  }
  box(15.2, 17.1, -29, -24, .96, 11.96, 0x45606b, glass)
  for (let z = -29; z <= -24; z++) box(15.07, 17.19, z - .06, z + .06, .96, 11.97, 0xc1c8c5)
  for (const y of [1, 3.55, 6.4, 9.2]) box(15.04, 17.22, -29.1, -23.9, y, y + .14, 0x919d9e)
  for (const z of [-27.44, -26.48]) box(15.12, 15.21, z, z + .91, 1, 3.54, 0x74848a)
}

function suzhou({ solid, box, member, glass }, { hall, island }) {
  // OSM 476958170, including the slight skew and the exposed ends beyond
  // the roof. Use shared end sections for coping, tactile strips and slab.
  const edgeAt = (p, q, z) => p[1] + (q[1] - p[1]) * (z - p[0]) / (q[0] - p[0])
  const islandStrip = (lo, hi, bottom, top, colour, from, to) => {
    const section = (z, p, q) => {
      const a = z === undefined ? p[1] : edgeAt(island[2], island[3], z)
      const b = z === undefined ? q[1] : edgeAt(island[1], island[0], z)
      const v = (t, h) => [t > 1 ? t : a + t * (b - a), h, z ?? (p[0] + t * (q[0] - p[0]))]
      return [v(lo, bottom), v(hi, bottom), v(hi, top), v(lo, top)]
    }
    solid([...section(from, island[2], island[1]), ...section(to, island[3], island[0])], colour)
  }
  // Cut through both slab and coping. Stop at the existing terrain level.
  for (const [lo, hi, from, to] of [[0, 1, undefined, -28], [0, 14.6, -28, -7], [17.9, 1, -28, -7], [0, 1, -7, undefined]]) {
    islandStrip(lo, hi, -1.35, .79, 0x686d70, from, to)
    islandStrip(lo, hi, .79, .96, 0xc5c5bb, from, to)
  }
  for (const t of [.065, .905]) islandStrip(t, t + .03, .96, .99, 0xeac35c)
  for (let i = 0; i < 7; i++) box(14.6, 17.9, -7 - (i + 1) * .32, -7 - i * .32, -.55, .8 - i * .16, 0x62686b)
  box(14.6, 17.9, -28, -9.24, -.55, -.29, 0x364046)

  // Glazed protection around the stair access on the opposite island.
  for (const x of [14.6, 17.9]) {
    box(x - .05, x + .05, -28, -7, .98, 1.95, 0x50717a, glass)
    box(x - .08, x + .08, -28, -7, 1.95, 2.04, 0xb7c1c1)
    for (let z = -28; z <= -7; z += 1.5) box(x - .07, x + .07, z - .05, z + .05, .94, 2, 0x73818a)
  }
  box(14.6, 17.9, -28, -27.9, .96, 2, 0x68757b)
  // The platform-level screen is straight. The entrance glazing beyond
  // it follows the flared and recessed returns of way 476958172.
  const south = hall[0][1], north = hall[14][1]
  const start = hall[13][0], finish = hall[0][0]
  const height = x => 11.8 - 2.15 * ((x - 6) / 31.4) ** 2
  const span = (x0, x1, a, b, lo, hi, colour, surface) => {
    const end = z => [[x0, height(x0) + lo, z], [x1, height(x1) + lo, z],
      [x1, height(x1) + hi, z], [x0, height(x0) + hi, z]]
    solid([...end(a), ...end(b)], colour, surface)
  }
  const xs = [north, -18, -10, -2, 2, 10, 14, 22, 30, south]
  for (let i = 1; i < xs.length; i++) {
    const a = xs[i - 1], b = xs[i], light = a === 2
    span(a, b, start, finish, 0, .48, light ? 0xc3d7d9 : 0xadb7ba, light ? glass : undefined)
    span(a, a + .18, start, finish, -.36, .06, 0x707e82)
    for (let z = -198; z <= 198; z += 12) span(a, b, z - .2, z + .2, -.63, .01, 0x889598)
  }
  for (const [x, sign] of [[south, -1], [north, 1]]) {
    const band = (d, thickness, y0, y1, a, b, tint) =>
      box(x + sign * d - thickness / 2, x + sign * d + thickness / 2, a, b, y0, y1, tint)
    band(0, .3, -1.4, 1.18, start, finish, 0x747d81)
    // Leave the ends open under the fins, as in the platform-end photo.
    band(0, .14, 1.18, 9.69, -132, 132, 0x35444a)
    for (const [a, b] of [[start, -132], [132, finish]]) band(0, .14, 3.35, 9.69, a, b, 0x35444a)
    // The light fins stand proud of the darker recessed acoustic lining.
    for (let i = 0; i < 27; i++) {
      const y = 1.2 + i * .31
      band(.18, .25, y, y + .17, y < 3.35 ? -132 : start, y < 3.35 ? 132 : finish, 0xb5bfbe)
    }
    for (let z = -192; z <= 192; z += 24) {
      member('screenBrace', x + sign * .61, z)
      band(.61, .82, -.95, 1.15, z - 1.18, z + 1.18, 0x7c8689)
      if (z + 12 < finish) band(.3, .22, 1, 9.6, z + 11.9, z + 12.1, 0x77868a)
    }
  }
  // Drop rails for the existing bilingual board and live departure display.
  for (const z of [-5.8, .6]) {
    box(-5.5, -2.2, z - .11, z + .11, 9.68, 9.83, 0x526066)
    for (const x of [-5.35, -2.35]) box(x - .07, x + .07, z - .08, z + .08, 9.8, 11.72, 0x748085)
  }
  // Cap the wings between the polygon and the arch springing line.
  for (const [first, last, inner] of [[1, 13, south - .1], [15, 28, north + .65]]) {
    for (let i = first; i < last; i++) {
      const section = ([z, x], y, top, edge) =>
        [[edge, y, z], [x, y, z], [x, top, z], [edge, top, z]]
      const ends = [hall[i], hall[i + 1]]
      solid(ends.flatMap(p => section(p, 8.95, 9.68, inner)), 0xc3cccb)
      solid(ends.flatMap(([z, x]) => section([z, x], -1.2, 9, x - Math.sign(x) * .38)), 0x567681, glass)
      const [z, x] = hall[i]
      box(x - .28, x + .28, z - .28, z + .28, -1.2, 9.25, 0xb3baba)
    }
  }
}
