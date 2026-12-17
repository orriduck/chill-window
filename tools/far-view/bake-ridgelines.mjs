#!/usr/bin/env node
// DEM ridgeline horizon for one route leg (scale-out prototype B).
// Usage: node tools/far-view/bake-ridgelines.mjs --from zurich-hb --to sargans [--step-km 2] [--near-km 5] [--far-km 60]
// Writes public/far/<from>--<to>.json: one 360-degree ridge profile per sample along the leg.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from '../station-refs/lib/paths.mjs'
import { TERRAIN_SOURCE, loadGround } from '../station-refs/lib/terrain.mjs'

const args = process.argv.slice(2)
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`)
  return i >= 0 ? args[i + 1] : d
}
const FROM = opt('from', 'zurich-hb')
const TO = opt('to', 'sargans')
const STEP_KM = Number(opt('step-km', 2))
const NEAR_M = Number(opt('near-km', 5)) * 1000
const FAR_M = Number(opt('far-km', 60)) * 1000
const ZOOM = Number(opt('zoom', 10))
const EYE_M = 4
const FINE_COLS = 3600
/** Screen-space error budget: 0.25 px at 1080 rows over the 44 degree scorer field of view. */
const ERROR_PX = 0.25
const DEG_PER_PX = 44 / 1080
const COLUMN_CHOICES = [360, 720, 1440, 2880, 3600]
const R = 6_371_008.8
const REFRACTION_K = 0.13
const toRad = Math.PI / 180

function stationLatLon(id) {
  const src = readFileSync(join(ROOT, 'src/world/GlobalRailNetwork.ts'), 'utf8')
  const m = src.match(new RegExp(`\\{ id: '${id}'[^}]*?lat: (-?[\\d.]+), lon: (-?[\\d.]+)[^}]*?elevM: (-?[\\d.]+)`))
  if (!m) throw new Error(`station ${id} not found`)
  return { lat: Number(m[1]), lon: Number(m[2]), elevM: Number(m[3]) }
}

function haversine(a, b) {
  const dLat = (b.lat - a.lat) * toRad
  const dLon = (b.lon - a.lon) * toRad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

function bearingDeg(a, b) {
  const y = Math.sin((b.lon - a.lon) * toRad) * Math.cos(b.lat * toRad)
  const x = Math.cos(a.lat * toRad) * Math.sin(b.lat * toRad) - Math.sin(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.cos((b.lon - a.lon) * toRad)
  return ((Math.atan2(y, x) / toRad) + 360) % 360
}

function offset(p, brgDeg, d) {
  const b = brgDeg * toRad
  const dn = Math.cos(b) * d
  const de = Math.sin(b) * d
  return { lat: p.lat + (dn / R) / toRad, lon: p.lon + (de / (R * Math.cos(p.lat * toRad))) / toRad }
}

/**
 * Highest elevation angle (deg) per column and the distance (m) of that ridge, curvature and refraction included.
 * The eye sits at the route's own height (station heights blended along the leg), as the in-game track does: the
 * straight leg crosses ridges the real line goes around.
 */
function ridgeProfile(ground, p) {
  const eye = p.trackM + EYE_M
  const elev = new Float32Array(FINE_COLS)
  const dist = new Float32Array(FINE_COLS)
  for (let c = 0; c < FINE_COLS; c++) {
    const brg = (c / FINE_COLS) * 360
    let best = -90
    let bestD = FAR_M
    for (let d = NEAR_M; d <= FAR_M; d += Math.max(100, d * 0.01)) {
      const q = offset(p, brg, d)
      const drop = ((1 - REFRACTION_K) * d * d) / (2 * R)
      const a = Math.atan2(ground(q.lat, q.lon) - eye - drop, d) / toRad
      if (a > best) {
        best = a
        bestD = d
      }
    }
    elev[c] = best
    dist[c] = bestD
  }
  return { elev, dist, eyeM: eye }
}

/** Largest error (deg) of a profile drawn with `cols` evenly spaced columns, linear between them. */
function columnError(elev, cols) {
  const k = FINE_COLS / cols
  let worst = 0
  for (let c = 0; c < FINE_COLS; c++) {
    const a = Math.floor(c / k)
    const t = c / k - a
    const e0 = elev[Math.round(a * k) % FINE_COLS]
    const e1 = elev[Math.round((a + 1) * k) % FINE_COLS]
    worst = Math.max(worst, Math.abs(e0 + (e1 - e0) * t - elev[c]))
  }
  return worst
}

const a = stationLatLon(FROM)
const b = stationLatLon(TO)
const legM = haversine(a, b)
const n = Math.max(1, Math.round(legM / (STEP_KM * 1000)))
const heading = bearingDeg(a, b)
const centre = { lat: (a.lat + b.lat) / 2, lon: (a.lon + b.lon) / 2 }
const t0 = Date.now()
const dem = await loadGround(centre.lat, centre.lon, legM / 2 + FAR_M + 2000, ZOOM)
if (!dem.ground) throw new Error(`DEM: ${dem.error}`)
const profiles = []
for (let i = 0; i <= n; i++) {
  const t = i / n
  const p = { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t, trackM: a.elevM + (b.elevM - a.elevM) * t }
  profiles.push({ t, ...p, ...ridgeProfile(dem.ground, p) })
}
const budgetDeg = ERROR_PX * DEG_PER_PX
const errors = COLUMN_CHOICES.map((cols) => ({ cols, deg: Math.max(...profiles.map((p) => columnError(p.elev, cols))) }))
const pick = errors.find((e) => e.deg <= budgetDeg) ?? errors[errors.length - 1]
const step = FINE_COLS / pick.cols
const enc = (arr, f) => Buffer.from(new Int16Array(Array.from({ length: pick.cols }, (_, c) => Math.round(f(arr[c * step])))).buffer).toString('base64')
const out = {
  v: 1,
  from: FROM,
  to: TO,
  headingDeg: Number(heading.toFixed(3)),
  legKm: Number((legM / 1000).toFixed(2)),
  cols: pick.cols,
  nearM: NEAR_M,
  farM: FAR_M,
  errorBudget: { px: ERROR_PX, degPerPx: DEG_PER_PX, deg: Number(budgetDeg.toFixed(5)), maxErrorDeg: Number(pick.deg.toFixed(5)), tried: errors.map((e) => ({ cols: e.cols, maxErrorDeg: Number(e.deg.toFixed(4)) })) },
  source: `${TERRAIN_SOURCE.name.replace('zoom 12', `zoom ${ZOOM}`)}; ${TERRAIN_SOURCE.attribution}`,
  /** Per sample: leg progress t, column 0 = north, clockwise; elev in millidegrees, dist in 10 m units. */
  samples: profiles.map((p) => ({ t: Number(p.t.toFixed(4)), eyeM: Math.round(p.eyeM), elev: enc(p.elev, (v) => v * 1000), dist: enc(p.dist, (v) => Math.min(32767, v / 10)) }))
}
mkdirSync(join(ROOT, 'public/far'), { recursive: true })
const file = join(ROOT, 'public/far', `${FROM}--${TO}.json`)
writeFileSync(file, JSON.stringify(out) + '\n')
console.log(JSON.stringify({ file: file.replace(ROOT + '/', ''), samples: profiles.length, legKm: out.legKm, cols: pick.cols, errorBudget: out.errorBudget, seconds: Math.round((Date.now() - t0) / 1000), bytes: JSON.stringify(out).length }))
