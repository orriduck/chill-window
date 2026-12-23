// Structure gauge of the game line: no baked triangle may enter the box around either running track.

import { readFileSync } from 'node:fs'

export const CLEARANCE_HALF_M = 1.62
export const CLEARANCE_LOW_M = 0.12
export const CLEARANCE_HIGH_M = 5.6

const CELL_M = 6

function clip(poly, f) {
  const out = []
  let a = poly[poly.length - 1], da = f(a)
  for (const b of poly) {
    const db = f(b)
    if (da >= 0 !== db >= 0) out.push(a.map((v, i) => v + ((b[i] - v) * da) / (da - db)))
    if (db >= 0) out.push(b)
    a = b
    da = db
  }
  return out
}

/**
 * `tracks` maps a name to rail points `{ x, y, z, d }` in metres. Returns a function that adds every triangle of
 * an accumulator inside the gauge to `hits` as `{ track, d, y0, y1, x0, x1 }`.
 */
export function clearanceSweep(tracks) {
  const grid = new Map()
  for (const [track, pts] of Object.entries(tracks)) {
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z)
      if (len < 0.05 || len > 20) continue
      const key = `${Math.floor((a.x + b.x) / 2 / CELL_M)},${Math.floor((a.z + b.z) / 2 / CELL_M)}`
      if (!grid.has(key)) grid.set(key, [])
      grid.get(key).push({ track, d: a.d, x: a.x, y: a.y, z: a.z, tx: (b.x - a.x) / len, tz: (b.z - a.z) / len, grade: (b.y - a.y) / len, len })
    }
  }
  return (acc, from = 0, to = acc.idx.length) => {
    const hits = new Map(), p = acc.pos
    const vert = (i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]
    for (let t = from; t < to; t += 3) {
      const tri = [vert(acc.idx[t]), vert(acc.idx[t + 1]), vert(acc.idx[t + 2])]
      const [xs, ys, zs] = [0, 1, 2].map((k) => tri.map((v) => v[k]))
      const y0 = Math.min(...ys), y1 = Math.max(...ys)
      const i1 = Math.floor((Math.max(...xs) + 3) / CELL_M), j1 = Math.floor((Math.max(...zs) + 3) / CELL_M)
      for (let i = Math.floor((Math.min(...xs) - 3) / CELL_M); i <= i1; i++) for (let j = Math.floor((Math.min(...zs) - 3) / CELL_M); j <= j1; j++) {
        for (const c of grid.get(`${i},${j}`) ?? []) {
          if (y1 < c.y + CLEARANCE_LOW_M - 0.5 || y0 > c.y + CLEARANCE_HIGH_M + 0.5) continue
          let poly = tri.map(([x, y, z]) => {
            const along = (x - c.x) * c.tx + (z - c.z) * c.tz
            return [along, (x - c.x) * c.tz - (z - c.z) * c.tx, y - c.y - c.grade * along]
          })
          for (const f of [(v) => v[0], (v) => c.len - v[0], (v) => v[1] + CLEARANCE_HALF_M, (v) => CLEARANCE_HALF_M - v[1], (v) => v[2] - CLEARANCE_LOW_M, (v) => CLEARANCE_HIGH_M - v[2]]) {
            poly = clip(poly, f)
            if (!poly.length) break
          }
          if (!poly.length) continue
          const key = `${c.track}|${c.d}`
          const h = hits.get(key) ?? { track: c.track, d: c.d, y0: Infinity, y1: -Infinity, x0: Infinity, x1: -Infinity }
          for (const [, x, y] of poly) Object.assign(h, { y0: Math.min(h.y0, y), y1: Math.max(h.y1, y), x0: Math.min(h.x0, x), x1: Math.max(h.x1, x) })
          hits.set(key, h)
        }
      }
    }
    return [...hits.values()].sort((a, b) => a.d - b.d)
  }
}

/** Hits closer together than `gapM` along one track as one stretch. */
export function clearanceStretches(hits, gapM = 12) {
  const out = []
  for (const track of new Set(hits.map((h) => h.track))) {
    let run = null
    for (const h of hits.filter((o) => o.track === track)) {
      if (run && h.d - run.to <= gapM) Object.assign(run, { to: h.d, y0: Math.min(run.y0, h.y0), y1: Math.max(run.y1, h.y1), x0: Math.min(run.x0, h.x0), x1: Math.max(run.x1, h.x1) })
      else out.push((run = { track, from: h.d, to: h.d, y0: h.y0, y1: h.y1, x0: h.x0, x1: h.x1 }))
    }
  }
  return out
}

/** Both running tracks of the game line around a stop, in the frame of a kit placer; `d` is the distance from the stop. */
/** `hiddenAt(s)` is above 0 where the second track is in a tunnel of its own. */
export function gameTracks(spline, track2At, stopS, anchor, reachM, stepM = 2, hiddenAt = () => 0) {
  const main = [], second = []
  for (let d = -reachM; d <= reachM; d += stepM) {
    const p = spline.sampleLocal(stopS + d), off = track2At(stopS + d)
    const at = (right) => ({ x: p.worldPos.x - anchor.x - p.flatLeft.x * right, y: p.worldPos.y - anchor.y, z: p.worldPos.z - anchor.z - p.flatLeft.z * right, d })
    main.push(at(0))
    if (!hiddenAt(stopS + d)) second.push(at(off))
  }
  return { main, second }
}

/** Faults that stood before the check: by station, [object, first and last metre from the stop]. Remove a row when its fault is fixed. */
const KNOWN = JSON.parse(readFileSync(new URL('./clearanceKnown.json', import.meta.url), 'utf8'))
const KNOWN_SLACK_M = 10

/** One line for each stretch that is not a known fault. */
export function newClearanceHits(id, stretches) {
  return stretches
    .filter((h) => !(KNOWN[id] ?? []).some(([name, from, to]) => name === h.name && h.from >= from - KNOWN_SLACK_M && h.to <= to + KNOWN_SLACK_M))
    .map((h) => `  ${h.name} on the ${h.track} track, ${h.from} to ${h.to} m from the stop, ${h.y0.toFixed(1)} to ${h.y1.toFixed(1)} m over the rail`)
}
