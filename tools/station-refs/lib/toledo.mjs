// The boarding platform stays straight while the Chicago Line already curves
// west. Register both sides of the yard together, including shared street
// nodes. Columns are station-local metres [survey along, left, game along,
// left]. Source sections from toledo.line.json, paired with the laid line
// using the west approach's ~30 m chainage offset at the I-75 crossings.
const sections = [
  [-1140, -280, -1140, -280], [-1010, -244, -1017, -246], [-705, -157, -714, -153],
  [-656, -143, -665, -138], [-608, -129, -611, -134],
  [-560, -116, -563, -125], [-512, -102, -525, -92], [-488, -95, -507, -76],
  [-464, -88, -489, -58], [-440, -81, -470, -42], [-416, -74, -450, -28],
  [-392, -68, -427, -17], [-368, -61, -404, -8], [-344, -54, -379, -3],
  [-320, -47, -354, -1], [-296, -40, -329, 0], [-272, -34, -304, 0],
  [-248, -27, -279, 0], [-223, -22, -254, 0], [-199, -16, -229, 0],
  [-174, -12, -204, 3], [-150, -8, -180, 3], [-125, -5, -155, 3], [-100, -2, -130, 3],
  [-50, 0, -80, 3], [0, 0, 0, 0]
]
const fade = t => 1 - t * t * (3 - 2 * t)

function register([a, l]) {
  if (a <= sections[0][0] || a >= sections.at(-1)[0]) return [a, l]
  const i = sections.findIndex(row => row[0] >= a)
  const [x, y, u, v] = sections[i - 1], [b, c, d, e] = sections[i]
  const t = (a - x) / (b - x), side = l - y - t * (c - y)
  if (Math.abs(side) >= 280) return [a, l]
  // Ease the displacement out toward the fixed boarding platform and
  // rotate the cross streets using the tangent on both sides of a section.
  const anchor = fade(Math.max(0, Math.min(1, (a + 200) / 125)))
  const share = fade(Math.max(0, (Math.abs(side) - 125) / 155)) *
    (1 - (1 - anchor) * fade(Math.min(1, Math.abs(side) / 80)))
  function angle(k) {
    const [x, y, u, v] = sections[Math.max(k - 1, 0)]
    const [b, c, d, e] = sections[Math.min(k + 1, sections.length - 1)]
    return Math.atan2(c - y, b - x) - Math.atan2(e - v, d - u)
  }
  const turn = angle(i - 1) * (1 - t) + angle(i) * t
  return [a + share * (u + t * (d - u) - a + side * Math.sin(turn)),
    l + share * (v + t * (e - v) - l + side * Math.cos(turn))]
}

// Long simplified rails and decks need intermediate sections on the bend.
function path(points) {
  const out = []
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[i + 1]
    out.push(register(p))
    if (!q || Math.min(p[0], q[0]) >= 0 || Math.max(p[0], q[0]) <= -1140 ||
      Math.min(p[1], q[1]) >= 280 || Math.max(p[1], q[1]) <= -560) continue
    const n = Math.ceil(Math.abs(q[0] - p[0]) / 10)
    for (let j = 1; j < n; j++) out.push(register(p.map((v, k) => v + j * (q[k] - v) / n)))
  }
  return out
}

export function toledoStreets({ rawWays, rails, crossings, signals }) {
  for (const way of rawWays) way.pts = path(way.pts)
  for (const [i, row] of rails.entries()) rails[i] = path(row)
  for (const c of crossings) [c.x, c.y] = register([c.x, c.y])
  for (const [i, p] of signals.entries()) signals[i] = register(p)
}

export function toledoKit(kit, osm) {
  // These walks are on the decks, never a second strip of concrete at grade.
  const raised = new Set(['way/271667767', 'way/271667783', 'way/274182363', 'way/274182440'])
  const walks = osm.footways.filter(w => w.local?.length >= 2)
  kit.footways = kit.footways.filter((_, i) => !raised.has(walks[i].id))
  // Rows begin after their metadata and use either metres or decimetres.
  for (const [key, head, unit] of [['rails', 0, 10], ['roads', 3, 10], ['footways', 0, 10],
    ['a', 5, 10], ['b', 1, 1], ['bf', 1, 1], ['parking', 0, 10], ['green', 0, 10]]) {
    kit[key] = kit[key].map(row => {
      const pts = []
      for (let i = head; i < row.length; i += 2) pts.push([row[i] / unit, row[i + 1] / unit])
      let fitted
      if (['rails', 'roads', 'footways'].includes(key)) fitted = path(pts)
      else if (['a', 'b', 'bf'].includes(key)) {
        // Keep each building rigid.
        const centre = [0, 1].map(k => pts.reduce((sum, p) => sum + p[k], 0) / pts.length)
        const [a, l] = register(centre)
        fitted = pts.map(([x, y]) => [x + a - centre[0], y + l - centre[1]])
      } else fitted = pts.map(register)
      return [...row.slice(0, head), ...fitted.flatMap(p => p.map(v => Math.round(v * unit)))]
    })
  }
  // 605022098 lies beyond the 500 m pedestrian extract. The other two
  // spans follow the same registration as their adjoining paths.
  kit.footbridges = [[-10170, -2260, -10070, -2600]]
  for (const w of walks) if (w.id === 'way/274182363' || w.id === 'way/274182440') {
    kit.footbridges.push(w.local.flatMap(p => register(p).map(v => Math.round(v * 10))))
  }
  for (let i = 0; i < kit.signals.length; i += 2) {
    const p = register([kit.signals[i] / 10, kit.signals[i + 1] / 10])
    kit.signals[i] = Math.round(p[0] * 10)
    kit.signals[i + 1] = Math.round(p[1] * 10)
  }
}
