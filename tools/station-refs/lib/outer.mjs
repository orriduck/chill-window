import { clipLineToCircle, clipRingToSquare, simplifyIndices } from './geo.mjs'
import { FAR_RADIUS_M, LANDUSE_CLASS, OUTER_RADIUS_M, lineLengthInsideCircle, ringsArea, round } from './osm.mjs'
import { landmarksFromFeatures } from './rings.mjs'
import { PALETTE, paintLanduse } from './derive.mjs'
import { Raster } from './raster.mjs'

const TOL_M = 50
const UNIT_M = 10

const ints = (pts, frame) => simplifyIndices(pts, TOL_M).map((i) => frame.enToTrack(...pts[i]).map((v) => Math.round(v / UNIT_M)))

const clipRuns = (f) => f.lines.flatMap((l) => clipLineToCircle(l, OUTER_RADIUS_M * 1.02))

function lines(f, frame) {
  return clipRuns(f).map((run) => ints(run, frame)).filter((r) => r.length >= 2)
}

/** Join runs that share end points into long chains (fewer, longer lines simplify much better). */
function chain(runs) {
  const key = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`
  const pool = runs.map((r) => r.slice())
  const out = []
  const byEnd = new Map()
  pool.forEach((r, i) => {
    for (const p of [r[0], r[r.length - 1]]) byEnd.set(key(p), [...(byEnd.get(key(p)) ?? []), i])
  })
  const used = new Uint8Array(pool.length)
  for (let i = 0; i < pool.length; i++) {
    if (used[i]) continue
    used[i] = 1
    let line = pool[i]
    for (let grow = true; grow; ) {
      grow = false
      for (const end of ['tail', 'head']) {
        const p = end === 'tail' ? line[line.length - 1] : line[0]
        const j = (byEnd.get(key(p)) ?? []).find((k) => !used[k])
        if (j == null) continue
        used[j] = 1
        let r = pool[j]
        if (end === 'tail') line = line.concat(key(r[0]) === key(p) ? r.slice(1) : r.slice(0, -1).reverse())
        else line = (key(r[r.length - 1]) === key(p) ? r.slice(0, -1) : r.slice(1).reverse()).concat(line)
        grow = true
      }
    }
    out.push(line)
  }
  return out
}

/** Ring D (5-10 km): compact data for the horizon band and the far skyline. */
export function deriveOuter({ allFeats, frame, outer, visibleIds }) {
  const tall = [...outer]
    .sort((a, b) => b.h - a.h)
    .slice(0, 80)
    .map((b) => {
      const [a, l] = frame.enToTrack(b.e, b.n)
      return {
        id: b.id,
        n: b.tags.name,
        h: round(b.h, 1),
        hSrc: b.src === 0 ? 'height' : 'levels',
        areaM2: Math.round(b.area),
        distM: Math.round(b.d),
        bearingDeg: Math.round(((Math.atan2(b.e, b.n) * 180) / Math.PI + 360) % 360),
        seen: visibleIds.has(b.id),
        c: [Math.round(a), Math.round(l)],
        llc: frame.fromEN(b.e, b.n).map((v) => round(v, 6))
      }
    })

  const water = []
  const roadRuns = new Map()
  const railRuns = []
  let roadKm = 0
  let railKm = 0
  for (const f of allFeats) {
    const t = f.tags
    if (f.kind === 'area' && LANDUSE_CLASS(t) === 'water' && ringsArea(f.rings) >= 100000) {
      const rings = f.rings.map((r) => clipRingToSquare(r, OUTER_RADIUS_M * 1.02)).filter((r) => r.length >= 3).map((r) => ints(r, frame)).filter((r) => r.length >= 3)
      if (rings.length) water.push({ n: t.name, local: rings })
    } else if (f.kind === 'line' && ['river', 'canal'].includes(t.waterway)) {
      const l = lines(f, frame)
      if (l.length) water.push({ n: t.name, waterway: t.waterway, local: l })
    } else if (f.kind === 'line' && ['motorway', 'trunk', 'primary'].includes(t.highway)) {
      roadKm += f.lines.reduce((s, l) => s + lineLengthInsideCircle(l, OUTER_RADIUS_M), 0) / 1000
      const k = t.highway === 'primary' ? 'primary' : `${t.highway}|${t.ref ?? t.name ?? ''}`
      roadRuns.set(k, (roadRuns.get(k) ?? []).concat(clipRuns(f)))
    } else if (f.kind === 'line' && t.railway === 'rail' && !t.service) {
      railKm += f.lines.reduce((s, l) => s + lineLengthInsideCircle(l, OUTER_RADIUS_M), 0) / 1000
      railRuns.push(...clipRuns(f))
    }
  }

  const roads = [...roadRuns.entries()].map(([k, runs]) => {
    const [cls, n] = k.split('|')
    return { cls, n: n || undefined, local: chain(runs).map((r) => ints(r, frame)).filter((r) => r.length >= 2) }
  })
  const rails = [{ kind: 'rail', local: chain(railRuns).map((r) => ints(r, frame)).filter((r) => r.length >= 2) }]
  const KEYS = Object.keys(PALETTE)
  const r = new Raster(1000, OUTER_RADIUS_M, KEYS.map((k) => PALETTE[k]))
  paintLanduse(r, allFeats)
  const counts = new Map()
  let total = 0
  const mid = r.size / 2
  for (let y = 0; y < r.size; y++) {
    for (let x = 0; x < r.size; x++) {
      const d = Math.hypot(x + 0.5 - mid, y + 0.5 - mid) * r.mpp
      if (d <= FAR_RADIUS_M || d > OUTER_RADIUS_M) continue
      const c = KEYS[r.px[y * r.size + x]]
      counts.set(c, (counts.get(c) ?? 0) + 1)
      total++
    }
  }
  const landuseMixPct = Object.fromEntries(
    [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k === 'bg' ? 'unmapped' : k, round((100 * v) / total, 1)])
  )

  return {
    summary: {
      tallBuildings: outer.length,
      tallSeenFromTrack: outer.filter((b) => visibleIds.has(b.id)).length,
      majorRoadKm: round(roadKm, 1),
      railKm: round(railKm, 1),
      waterFeatures: water.length,
      landuseMixPct
    },
    note: `water, roads and rails: track-local frame in units of ${UNIT_M} m (multiply by ${UNIT_M}), simplified to ${TOL_M} m; roads and rail cover 0-10 km; lakes under 0.1 km² dropped`,
    unitM: UNIT_M,
    tall,
    landmarks: landmarksFromFeatures(allFeats, frame, FAR_RADIUS_M, OUTER_RADIUS_M, 40),
    water,
    roads,
    rails
  }
}
