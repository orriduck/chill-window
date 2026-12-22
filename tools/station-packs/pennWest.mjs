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
