/** The paint that the game plans for the streets of a place (src/world/stations/roadMarks.ts), in the plan of the place. */
const COLOUR = { line: '#ff3df2', stop: '#ffffff', yield: '#ffffff', crossing: '#ffe14d', arrow: '#7dff7d', hatch: '#ffb04d', dash: '#ff7de0', island: '#7db8ff' }
const MARGIN_M = 600

export function marksOf(scene, place) {
  const { m } = scene.world, { towns, baseS } = scene.laid, past = place.s - baseS, lo = past - place.reach - MARGIN_M, hi = past + place.reach + MARGIN_M
  const roads = m.roads.roadsBetween(towns.roads, lo, hi), crossings = towns.crossings.filter((c) => c.to > lo && c.from < hi), world = towns.world(baseS), country = place.countries[0], paint = m.rules.roadMarkingColours(country)
  const plan = m.marks.planRoadMarks(roads, crossings, towns.roads.markNodes, world, m.rules.roadMarkRule(country), towns.roads.photo), of = (p) => place.plan.ofWorld(p.x, p.z)
  const streets = [...roads, ...crossings.filter((c) => c.kind !== 'water')].filter((r) => r.cls <= 5).map((r) => ({ r, pts: r.points.map((q) => world(q.past ?? q[0], q.lat ?? q[1])) })).filter(({ pts }) => place.near(pts.map(of)))
  const lines = streets.flatMap(({ r, pts }) => {
    if (r.cls > 4 || r.photo) return []
    const { lanes, laneW, paved, hasCentre, centreAt } = m.rules.computeRoadMarkingLayout({ cls: r.cls, halfW: r.halfM, oneway: r.oneway, doubleCentreRule: paint.doubleCentre, known: r.lanes }), off = plan.paint.get(r) ?? []
    const rows = [[-(r.halfM - 0.45), 'edge'], [r.halfM - 0.45, 'edge'], ...Array.from({ length: Math.max(0, lanes - 1) }, (_, i) => [(i + 1) * laneW - paved, 'lane']).filter(([at]) => !hasCentre || Math.abs(at - centreAt) > 0.3), ...(hasCentre ? [[centreAt, 'centre']] : [])]
    return rows.flatMap(([at, kind]) => pieces(pts, at, off.filter((p) => p.tint === 1 || (kind === 'edge' && p.tint === (at > 0 ? m.rules.EDGE_OFF.left : m.rules.EDGE_OFF.right))), plan.tapers.get(r)).map((p) => ({ kind, points: p.map(of) })))
  })
  const marks = plan.marks.map((k) => { const all = k.pieces.map((p) => p.map(of)), flat = all.flat(); return { kind: k.kind, pieces: all, at: [0, 1].map((i) => flat.reduce((s, q) => s + q[i], 0) / flat.length) } }).filter((k) => place.near([k.at]))
  return { lines, marks, streets, known: streets.filter(({ r }) => r.lanes).length, asked: Boolean(towns.roads.markNodes), yellow: paint.doubleCentre }
}

/** The line `at` metres beside the middle of a street, without the stretches that stay bare. It moves with the lanes where they open or close. */
function pieces(pts, at, off, tapers = []) {
  const out = []
  let run = 0, open = []
  const moved = (d) => {
    const t = tapers.find((z) => d >= z.from && d <= z.to)
    if (!t) return at
    const k = (d - t.from) / (t.to - t.from), rows = t.a.map((v, i) => v + (t.b[i] - v) * k), [l, r] = [0, 1].map((i) => t.sidesA[i] + (t.sidesB[i] - t.sidesA[i]) * k), i = Math.max(1, t.across.findIndex((v) => v >= at - 1e-6)), a = t.across[i - 1]
    return (rows[i - 1] + ((rows[i] - rows[i - 1]) * (at - a)) / (t.across[i] - a || 1)) * (l + r) - r
  }
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.max(1, Math.ceil(n))
    if (!n) continue
    for (let k = i === 1 ? 0 : 1; k <= steps; k++) {
      const d = run + (n * k) / steps, left = moved(d)
      if (off.some((p) => d > p.from && d < p.to)) { if (open.length > 1) out.push(open); open = []; continue }
      open.push({ x: a.x + ((b.x - a.x) * k) / steps + ((b.z - a.z) / n) * left, z: a.z + ((b.z - a.z) * k) / steps - ((b.x - a.x) / n) * left })
    }
    run += n
  }
  return open.length > 1 ? [...out, open] : out
}

export function markLayer({ lines, marks, yellow }, px, k) {
  const pts = (p) => p.map((q) => px(q).map((v) => v.toFixed(1)).join()).join(' '), w = Math.max(1, 0.15 * k)
  return [
    ...lines.map((l) => `<polyline points="${pts(l.points)}" fill="none" stroke="${l.kind === 'centre' ? (yellow ? '#ffd21a' : '#fff') : l.kind === 'lane' ? '#8fe3ff' : '#c9c9c9'}" stroke-width="${w * (l.kind === 'centre' ? 1.8 : 1)}"${l.kind === 'lane' ? ` stroke-dasharray="${3 * k} ${4 * k}"` : ''}/>`),
    ...marks.flatMap((m) => m.pieces.map((p) => `<polygon points="${pts(p)}" fill="${COLOUR[m.kind]}" fill-opacity="${m.kind === 'crossing' ? 0.55 : 0.95}"/>`))
  ].join('')
}
