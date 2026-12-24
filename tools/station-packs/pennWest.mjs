// A separate, load-bearing surface above the running railway. Use the same
// facade generator as the surrounding district, with the plaza as its ground.
export function addPennWest({ box, solid }, deck, world, geom, acc, ground) {
  const top = 13
  const [fx, fz] = world([1, 0]), [lx, lz] = world([0, 1])
  const plaza = { fx, fz, lx, lz, ground: () => ({ low: top, mid: top }), track: (x, z) => [x * fx + z * fz, x * lx + z * lz] }
  const upper = { a: deck.buildings, canopies: [] }
  const start = acc.pos.length
  for (const _ of geom.buildRingA(upper, plaza, { trackEndAlong: -Infinity, boxes: [] }, acc, [], { stationBuilding: false })) {}
  for (let i = start + 1; i < acc.pos.length; i += 3)
    if (acc.pos[i] < top - 1.21) throw new Error('Penn plaza foundation below deck')

  box(-68, 81, -600, -437, 11.5, top, 0x99948c)
  box(-46, 46, -437, -430, 11.5, top, 0x99948c)
  // The reversed lounge looks towards this return on departure. Carry the
  // existing wall services past the last passenger bay to the Ninth join.
  box(-44, -40.6, -430, -306, -1.7, 0.74, 0x33383a)
  box(-44, -40.5, -430, -306, 0.74, 0.86, 0x807769)
  for (let a = -426; a < -306; a += 12) {
    for (const z of [a - 0.45, a + 0.45]) box(-39.72, -38.28, z - 0.08, z + 0.08, 1.04, 8.32, 0x525b5c)
    box(-39.75, -38.25, a - 0.55, a + 0.55, 1.13, 1.48, 0xb49152)
    for (const z of [a + 1, a + 6]) box(-41.12, -40.98, z - 0.08, z + 0.08, 4.52, 9.16, 0x37444a)
    box(-41.36, -40.74, a + 0.7, a + 6.3, 4.49, 4.69, 0x22282c)
    box(-41.29, -40.81, a + 0.82, a + 6.18, 4.34, 4.5, 0xffefd2)
  }
  // Seventh Avenue to the last mapped JO connection. The open sides
  // continue the station grid without assigning a tube or inventing a portal.
  const steel = 0x0c0f11, concrete = 0x201e1c
  box(-44, 14, 120.94, 320, 9.15, 9.65, concrete)
  box(-14, 14, 320, 371.1, 9.15, 9.65, concrete)
  for (let a = 126; a < 371.1; a += 12) {
    const right = a < 320 ? -42 : -12.8
    box(right - 1, 13, a - 0.43, a + 0.43, 8.32, 9.16, steel)
    box(right - 1, 13, a - 0.57, a + 0.57, 8.18, 8.38, concrete)
    for (const l of [right, 12]) {
      box(l - 0.78, l + 0.78, a - 0.78, a + 0.78, -1.6, 1.05, concrete)
      box(l - 0.48, l + 0.48, a - 0.48, a + 0.48, 1.05, 8.32, steel)
    }
  }
  const [, , halfDm, a0, l0, a1, l1] = deck.ninth
  // Compress the tie-ins outside the railway. The surrounding street grid
  // still uses the original terrain surface at both ends of way 350726030.
  const section = (l, h) => {
    const a = (a0 + (a1 - a0) * (l * 10 - l0) / (l1 - l0)) / 10
    const y = h ?? ground(world([a, l])) + 0.08
    const half = halfDm / 10
    return [[l, y - 1.7, a - half], [l, y - 1.7, a + half], [l, y, a + half], [l, y, a - half]]
  }
  const road = [section(l0 / 10), section(46, top + 0.08), section(-46, top + 0.08), section(l1 / 10)]
  for (let i = 1; i < road.length; i++) solid([...road[i - 1], ...road[i]], 0x505254)
  for (const [aDm, lDm] of deck.trees) {
    const a = aDm / 10, l = lDm / 10
    const height = 4.5 + Math.abs(aDm + lDm) % 17 / 10
    box(l - 0.12, l + 0.12, a - 0.12, a + 0.12, top, top + height * 0.72, 0x50443a)
    const crown = (h, r) => [[l - r, h, a], [l, h, a - r], [l + r, h, a], [l, h, a + r]]
    const mid = crown(top + height * 0.72, height * 0.36)
    solid([...crown(top + height * 0.41, 0.6), ...mid], 0x344638)
    solid([...mid, ...crown(top + height, 0.55)], 0x59704d)
  }

  // Sixteen transverse box girders. The west opening flares to clear the
  // different approach curves on successive laps. No pier between tracks.
  const west = -600, east = -430, pitch = (east - west) / 16
  const width = a => 44 + 42 * ((east - a) / (east - west)) ** 2
  for (let i = 0; i < 16; i++) {
    const a = west + i * pitch, b = a + pitch
    const w = width(a), v = width(b)
    const shade = [0x726f67, 0x585754, 0x464748, 0x393c3e][Math.min(i, 3)]
    const soffit = 9.15 + 1.65 * (east - a) / (east - west)
    box(-w, w, a, b, soffit, 11.55, 0x262a2d)
    box(-w, w, a + 0.12, b - 0.12, soffit - 0.46, soffit + 0.04, shade)
    for (const side of [-1, 1]) {
      const panel = (z, x, offset, depth, low, high) => [
        [side * (x + offset), low, z], [side * (x + offset + depth), low, z],
        [side * (x + offset + depth), high, z], [side * (x + offset), high, z]
      ]
      const run = (offset, depth, low, high, color) =>
        solid([...panel(a, w, offset, depth, low, high), ...panel(b, v, offset, depth, low, high)], color)
      run(0, 1.2, -2.5, 11.55, shade)
      run(-2.8, 2.9, -2.5, 0.68, 0x373939)
      run(-2.84, 2.9, 0.68, 0.86, 0x807769)
      for (const y of [1.8, 2.2, 2.5, 6.5]) run(-0.48, 0.52, y, y + 0.18, 0x1b2023)
      const x = side * (w - 0.5)
      box(x - 0.8, x + 0.8, a - 0.4, a + 0.4, -2.5, soffit, 0x4d5153)
      box(x - 1.3, x + 1.3, a - 0.66, a + 0.66, soffit - 1.4, soffit, 0x666769)
      box(x - 0.84, x + 0.84, a - 0.44, a + 0.44, 1.12, 1.58, 0xb49152)
    }
  }
}
