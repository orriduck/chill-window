// Providence station forecourt, track-local metres. See the Esri and 3DEP entry in REFERENCES.md.
// The two planted islands sit between the passenger loop and the footway.
// Their curb datum follows the baked service lane at -0.22 m, not the USGS vertical datum.
export function addProvidenceCourt(placer, geom, acc) {
  const point = (a, l, y, color, na = 0, nl = 0, ny = 1) =>
    geom.pushVert(acc, placer.fx * a + placer.lx * l, y, placer.fz * a + placer.lz * l,
      placer.fx * na + placer.lx * nl, ny, placer.fz * na + placer.lz * nl, geom.rgb(color), geom.SURF_PLAIN)
  const panel = (a, l, halfA, halfL, y, color) => {
    const i = point(a - halfA, l - halfL, y, color)
    point(a + halfA, l - halfL, y, color)
    point(a + halfA, l + halfL, y, color)
    point(a - halfA, l + halfL, y, color)
    acc.idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  // Low clipped shrubs, tapered from a shaded base to a broad sunlit crown.
  function shrub(a, l, r, height, tint) {
    const top = point(a, l, height, tint)
    for (let i = 0; i < 7; i++) {
      const t = i * 2 * Math.PI / 7 + a
      const u = Math.cos(t), v = Math.sin(t)
      point(a + r * u, l + r * v, -0.11, 0x354829, u, v, 0)
      point(a + r * u * 0.78, l + r * v * 0.78, height * 0.78, tint, u * 0.8, v * 0.8, 0.6)
    }
    for (let i = 0; i < 7; i++) {
      const j = top + 1 + i * 2, k = top + 1 + ((i + 1) % 7) * 2
      acc.idx.push(j, k, k + 1, j, k + 1, j + 1, top, j + 1, k + 1)
    }
  }
  function island(a, l, length, width) {
    const edge = (x, z, w, d) => geom.box(acc, placer.fx * x + placer.lx * z, placer.fz * x + placer.lz * z,
      placer.fx, placer.fz, w / 2, d / 2, -0.52, -0.055, geom.rgb(0xbaafa0), geom.SURF_PLAIN)
    geom.box(acc, placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l,
      placer.fx, placer.fz, length / 2, width / 2 + 0.64, -0.52, -0.205, geom.rgb(0x716961), geom.SURF_PLAIN)
    for (const sign of [-1, 1]) {
      edge(a, l + sign * (width / 2 - 0.1), length, 0.2)
      edge(a + sign * (length / 2 - 0.1), l, 0.2, width - 0.4)
    }
    panel(a, l, length / 2 - 0.19, width / 2 - 0.19, -0.105, 0x674932)
    for (let i = 0; i < length - 1; i++) {
      const t = Math.sin(i * 2.4 + a)
      shrub(a - length / 2 + 1 + i, l + 0.23 * t, 0.64 + 0.08 * t, 0.52 + 0.12 * t, i % 3 ? 0x55722d : 0x69833b)
    }
    // Granite margins with visible joints. Keep the ends of the walk clear.
    const shades = [0xb8ad9e, 0xc3b6a6, 0xbeb3a5, 0xc8bbab]
    for (let i = 0; i < length; i++) for (const sign of [-1, 1]) {
      panel(a - length / 2 + 0.5 + i, l + sign * (width / 2 + 0.32), 0.48, 0.32, -0.172, shades[(i + sign + 1) % 4])
    }
  }
  // The mapped walk dips to -0.36 under the plaza and exposes grass through
  // the paving. Join the service loop to the sidewalk above that surface.
  geom.box(acc, placer.fx * -9 - placer.lx * 58.5, placer.fz * -9 - placer.lz * 58.5,
    placer.fx, placer.fz, 41, 9, -0.55, -0.18, geom.rgb(0x3e3933), geom.SURF_PLAIN)
  const paving = [0x6f665d, 0x837568, 0x766c60, 0x7a7067]
  for (let i = 0; i < 41; i++) for (let j = 0; j < 9; j++) {
    const lane = -50.5 - 2 * j
    const wave = -56 - 4 * Math.sin(Math.abs(i - 20) * Math.PI / 21)
    const tint = Math.abs(lane - wave) < 2.5 ? 0xa18e79 : paving[(i + j * j) % 4]
    panel(-49 + 2 * i, lane, 0.972, 0.972, -0.157, tint)
  }
  // The walks bow around planted strips on both sides of the entrance.
  // Leave a gap at the centre and at each street corner.
  function bed(start, length, l, spread, bend) {
    let previous
    for (let i = 0; i <= length; i++) {
      const t = i / length, a = start + i
      const width = 0.18 + spread * Math.sin(Math.PI * t)
      const mid = l + bend * Math.sin(2 * Math.PI * t)
      const height = i === 0 || i === length ? -0.2 : -0.095
      const edge = point(a, mid - width - 0.14, -0.21, 0x4d3827)
      point(a, mid - width, height, 0x35451e)
      point(a, mid + width, height, 0x516325)
      point(a, mid + width + 0.14, -0.21, 0x4d3827)
      if (i) for (let k = 0; k < 3; k++) {
        const p = previous + k, q = edge + k
        acc.idx.push(p, q, q + 1, p, q + 1, p + 1)
      }
      previous = edge
      if (i > 1 && i < length - 1 && i % 3 !== 0) {
        const v = Math.sin(i * 4.3)
        shrub(a, mid + v * width * 0.4, 0.77 + v * 0.16, 0.66 + v * 0.21, i % 2 ? 0x3a591e : 0x5c7629)
      }
    }
  }
  bed(-48, 29, -53, 2.4, 0.95)
  bed(1, 29, -53, 2.7, -0.95)
  bed(-46, 28, -63.4, 2.1, -0.85)
  bed(0, 28, -63.4, 2.1, 0.85)
  // Circular gathering space on the station entrance axis with a contrasting border.
  const centre = point(-9, -54, -0.13, 0x9d8975)
  for (let i = 0; i <= 32; i++) {
    const t = Math.PI * i / 16
    for (const r of [5.3, 5.9]) point(-9 + r * Math.cos(t), -54 + r * Math.sin(t),
      -0.13, r < 5.5 ? 0x9d8975 : 0x674433)
    const k = centre + 2 * i + 1
    if (i) acc.idx.push(centre, k - 2, k, k - 2, k - 1, k + 1, k - 2, k + 1, k)
  }
  island(-32, -38.75, 12, 2.3)
  island(18, -46.5, 18, 4.4)
}

// These signal setbacks land behind a second crossing at the two ends of
// the triangular block. Keep the actual crossing, including the tagged zebra.
export function removeProvidenceRepeatBars(graph) {
  const repeats = new Set(['1682,-5086', '1779,-4870', '1918,-4423'])
  graph.crossings = graph.crossings.filter(([a, l, , , kind]) => kind !== 4 || !repeats.has(a + ',' + l))
}
