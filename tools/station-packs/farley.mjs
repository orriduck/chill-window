// Farley Building, NYC BIN 1084820. The 2024 orthophoto locates the four
// train-hall vaults, the mid-block skylight and the west plant court. See
// studies/penn-west.md for the section, survey datum and modelling limits.
export function addFarley({ solid }, top) {
  const stone = 0xc8bba4, trim = 0xe0d5bc, base = 0x998d79, glass = 0x415460
  const roof = top - 3.1 + 31.24 // 33 ft ground, 102.5 ft roof above grade
  const point = (l, y, a) => [l - (a + 300) * 0.0115, y, a + (l - 4) * 0.0115]
  const box = (x, u, z, v, low, high, color) => {
    const end = a => [point(x, low, a), point(u, low, a), point(u, high, a), point(x, high, a)]
    solid([...end(z), ...end(v)], color)
  }
  // The underground station ceiling stays intact below the street plinth.
  box(-54, 60, -411, -183, 9.4, roof, stone)
  box(-54.4, 60.4, -411.4, -182.6, 9.4, 15.2, base)
  for (const [y, h, d, color] of [[18.8, 0.48, 0.6, trim], [33, 0.52, 0.55, trim],
    [roof - 3.2, 0.95, 1.15, trim], [roof, 0.65, 0.65, base]]) {
    box(-54 - d, 60 + d, -411 - d, -183 + d, y, y + h, color)
  }
  // Recessed bays, limestone piers and the taller portals on both streets.
  for (const side of [-1, 1]) {
    const l = side < 0 ? -54 : 60
    const bay = (a, w, y, h, d, color) => box(l, l + side * d, a - w, a + w, y, y + h, color)
    for (let i = 0; i < 46; i++) {
      const a = -409.5 + i * 5
      const entry = Math.abs(a + 294.5) <= 5
      bay(a, entry ? 2.34 : 1.24, entry ? 9.55 : 15.4, entry ? 12.8 : 2.85, entry ? 0.8 : 0.24, glass)
      if (entry) bay(a, 2.5, 19, 0.5, 3.2, 0x605c56)
      for (const y of [23, 28.4, 34.2]) bay(a, 1.23, y, y === 34.2 ? 2.25 : 3.65, 0.2, glass)
      bay(a - 2.35, 0.42, 19.28, 13.72, 0.54, trim)
    }
  }
  for (let i = 0; i < 22; i++) {
    const l = -49.5 + 5 * i
    for (const y of [15.5, 21.4, 27, 34]) {
      box(l - 1.33, l + 1.33, -411.22, -410.8, y, y + 3.1, glass)
      box(l - 1.65, l + 1.65, -183.1, -182.7, y, y + 3.1, glass)
    }
    box(l - 2.4, l - 1.55, -411.7, -410.9, 19.3, 33, trim)
    if (Math.abs(l - 3) < 45) {
      box(l - 0.8, l + 0.8, -181.2, -179.6, 13.2, 32.9, trim)
      box(l - 1.1, l + 1.1, -181.5, -179.3, 32, 33.5, stone)
    }
  }
  box(-43, 49, -183.1, -178.7, 33, 34.25, trim)
  for (let i = 0; i < 19; i++) box(-43, 49, -183.1, -179 - i * 0.78 + 14.04, 9.4, 10.07 + i * 0.185, 0xb2a996)
  // The occupied roof has a continuous planted perimeter and lighter stone walks.
  box(-53, 59, -410, -184, roof + 0.6, roof + 0.83, 0x847e6b)
  box(-42, 48, -399, -196, roof + 0.8, roof + 1.12, 0xddd6c5)
  for (const x of [-51, 51]) for (let i = 0; i < 10; i++) {
    const a = -394 + i * 19.7
    box(x, x + 6, a, a + 15.8, roof + 0.81, roof + 1, i % 3 ? 0x706f4e : 0xa29974)
    box(x + 2, x + 4, a - 3.9, a + 15.8, roof + 1, roof + 1.14, 0xc8c0ad)
  }
  // Four north-south spans, each with curved glass, expressed ribs and
  // transverse trusses. The annex light above the concourse runs across them.
  const vault = (l0, l1, a0, a1, rise, across = false) => {
    const pos = (u, v, h) => point(l0 + (l1 - l0) * (across ? v : u),
      roof + 2.2 + h + rise * 4 * u * (1 - u), a0 + (a1 - a0) * (across ? u : v))
    const band = (u, v, w, t, h, tint) => {
      const end = j => [pos(u, j, -0.38), pos(w, j, -0.38), pos(w, j, h), pos(u, j, h)]
      solid([...end(v), ...end(t)], tint)
    }
    for (let i = 0; i < 10; i++) {
      const u = i / 10
      band(u, 0, u + 0.1, 1, 0, [0x465d6a, 0x577380, 0x658591, 0x7e98a0, 0x8da5aa][Math.min(i, 9 - i)])
      band(u, 0, u + 0.008, 1, 0.08, 0x32434c)
      for (let j = 0; j <= 9; j++) band(u, j / 9, u + 0.1, j / 9 + 0.005, 0.12, 0x34444e)
    }
  }
  box(-41, 47, -276, -202, roof + 1.1, roof + 2, 0xc6bfae)
  box(-35, 41, -266, -212, roof + 2, roof + 2.1, 0x303a40)
  for (let l = -30; l < 34; l += 16) vault(l, l + 15.7, -262, -216, 3.7)
  box(-24, 47, -307, -278, roof + 1.1, roof + 2, 0x414c51)
  vault(-15, 46, -304, -284, 3.2, true)
  box(-33, 39, -389, -317, roof + 1, roof + 1.6, 0x726f68)
  for (const l of [-24, 6]) box(l, l + 24, -381, -327, roof + 1.6, roof + 5, 0xd0cabc)
  box(-4, 11, -377, -337, roof + 1.6, roof + 4.6, 0x455966)
  for (let i = 0; i < 8; i++) {
    const x = -29 + i * 8.5
    box(x, x + 6, -334, -323, roof + 1.6, roof + 6, 0x96948d)
    box(x + 0.7, x + 5.3, -333, -324, roof + 6, roof + 6.3, 0x495258)
  }
}
