// In the station plan both coordinates and elevations are rounded to decimetres.
// Bound the *stored* drop between shared nodes. Rounding an 8% slope afterwards
// allowed 8.14% on the short inside approach to I-295.
export function limitApproachGrades(roads) {
  const heights = new Map()
  const links = []
  for (const { p, h } of roads) {
    let previous
    for (let i = 0; i < p.length; i += 2) {
      const key = p[i] + ',' + p[i + 1]
      heights.set(key, Math.max(heights.get(key) ?? 0, Math.round((h?.[i / 2] ?? 0) * 10)))
      if (i) {
        const distanceDm = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) * 10
        links.push([previous, key, Math.floor(distanceDm * 0.08 + 1e-9)])
      }
      previous = key
    }
  }
  // Raising only the lower endpoint converges at or below the highest deck.
  let changed
  do {
    changed = false
    for (const [a, b, drop] of links) {
      const x = heights.get(a), y = heights.get(b)
      if (Math.abs(x - y) <= drop) continue
      heights.set(x < y ? a : b, Math.max(x, y) - drop)
      changed = true
    }
  } while (changed)
  for (const road of roads) {
    const h = []
    for (let i = 0; i < road.p.length; i += 2) h.push(heights.get(road.p[i] + ',' + road.p[i + 1]) / 10)
    if (h.some(Boolean)) road.h = h
  }
}
