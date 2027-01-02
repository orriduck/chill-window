import {
  ATTRIBUTION,
  LANDUSE_CLASS,
  MAJOR_ROADS,
  MINOR_ROADS,
  RADIUS_M,
  featureCentre,
  heightOf,
  lineLengthInsideCircle,
  makeFrame,
  NEAR_RING_M,
  FAR_RADIUS_M,
  OUTER_RADIUS_M,
  ringsArea,
  round,
  simplifyIndices,
  toFeatures,
  travelAxis,
  nameScore
} from './osm.mjs'
import { Raster } from './raster.mjs'
import { PLATFORM_SPAN_M, clipLineToCircle, clipRingToSquare, principalAxisDeg } from './geo.mjs'
import { OUTER_MIN_HEIGHT_M, analyseRings, buildingHeight, buildingsFromFeatures, farBuildings, farLandmarks, landmarksFromFeatures } from './rings.mjs'
import { deriveOuter } from './outer.mjs'
import { coastlineWaterPolygons } from './coastline.mjs'
import { overtureAttribution } from './extract.mjs'
import { YARD_RAIL_TOLERANCE_M } from './yardRails.mjs'

const LATLON_M = 300
const TALL_M = 25

export const PALETTE = {
  bg: '#f2efe9',
  outside: '#fbfaf7',
  residential: '#e0dfdf',
  commercial: '#f2dad9',
  industrial: '#e6d6e3',
  railway: '#dcd5e0',
  construction: '#d9d6bf',
  farmland: '#eef0d5',
  forest: '#a8cf98',
  cemetery: '#aacbaf',
  park: '#c8f0c4',
  scrub: '#c8d7ab',
  bare: '#ece3c8',
  civic: '#f0e8c8',
  parking: '#e8e8e8',
  water: '#9ccbe0',
  building: '#bfae9c',
  tall: '#8f7a66',
  station: '#d0402a',
  platform: '#f0a030',
  roadMinor: '#ffffff',
  roadMajor: '#f6c66e',
  roadMotor: '#e2899a',
  rail: '#3a3a3a',
  ring: '#7a7a7a',
  arrow: '#1f4fd1',
  scale: '#222222'
}
const KEYS = Object.keys(PALETTE)
const IDX = Object.fromEntries(KEYS.map((k, i) => [k, i]))

const simp = (pts, tol) => simplifyIndices(pts, tol).map((i) => pts[i])

const nearOrigin = (pts) => pts.some(([e, n]) => Math.hypot(e, n) <= LATLON_M)

function encodeLines(pts, frame, tol) {
  return clipLineToCircle(pts, RADIUS_M * 1.02).map((run) => encodeLine(run, frame, tol))
}

const GREEN_MIN_M2 = 400
const GREEN_MIN_RING_A_M2 = 150
const GREEN_RADIUS_M = 2300
const PARKING_MIN_M2 = 120
const PARKING_RADIUS_M = 1200
const FOOTWAY_RADIUS_M = 500
const TREE_RADIUS_M = 2000
export const TREE_ROW_STEP_M = 10

/** Sample points along a `natural=tree_row` polyline every `stepM` metres (~10 m intervals). */
export function interpolateTreeRow(pts, stepM = TREE_ROW_STEP_M) {
  if (!pts.length) return []
  const out = [[round(pts[0][0], 1), round(pts[0][1], 1)]]
  if (pts.length === 1) return out
  let carry = 0
  let total = 0
  for (let i = 1; i < pts.length; i++) {
    const [a0, l0] = pts[i - 1]
    const [a1, l1] = pts[i]
    const seg = Math.hypot(a1 - a0, l1 - l0)
    if (seg < 1e-6) continue
    total += seg
    let pos = stepM - carry
    while (pos <= seg + 1e-6) {
      const t = Math.min(1, pos / seg)
      out.push([round(a0 + (a1 - a0) * t, 1), round(l0 + (l1 - l0) * t, 1)])
      pos += stepM
    }
    carry = seg - (pos - stepM)
  }
  const last = pts[pts.length - 1]
  const prev = out[out.length - 1]
  const tail = Math.hypot(last[0] - prev[0], last[1] - prev[1])
  if ((out.length === 1 && total >= 2) || tail >= stepM * 0.5) {
    out.push([round(last[0], 1), round(last[1], 1)])
  }
  return out
}

function encodeLine(pts, frame, tol, withLL = nearOrigin(pts)) {
  const s = simp(pts, tol)
  const out = { local: s.map(([e, n]) => frame.enToTrack(e, n).map((v) => round(v, 1))) }
  if (withLL) out.ll = s.map(([e, n]) => frame.fromEN(e, n).map((v) => round(v, 6)))
  return out
}

function encodeRings(rings, frame, tol) {
  const withLL = rings.some(nearOrigin)
  const enc = rings
    .map((r) => clipRingToSquare(r, RADIUS_M * 1.02))
    .filter((r) => r.length >= 3)
    .map((r) => encodeLine(r, frame, tol, withLL))
    .filter((r) => r.local.length >= 3)
  return withLL ? { local: enc.map((r) => r.local), ll: enc.map((r) => r.ll) } : { local: enc.map((r) => r.local) }
}

const pickTags = (t) => {
  const o = {}
  const map = {
    b: 'building',
    h: 'height',
    lv: 'building:levels',
    rs: 'roof:shape',
    rc: 'roof:colour',
    rm: 'roof:material',
    bc: 'building:colour',
    bm: 'building:material',
    n: 'name',
    wd: 'wikidata'
  }
  for (const [k, v] of Object.entries(map)) if (t[v]) o[k] = t[v]
  return o
}

const counter = () => new Map()
const bump = (m, k, by = 1) => m.set(k, (m.get(k) ?? 0) + by)
const top = (m, n, total) =>
  [...m.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k, v]) => ({ value: k, count: v, pct: total ? round((100 * v) / total, 1) : undefined }))

function median(xs) {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

function findStationBuilding(feats, st, resolved) {
  // The Tshiuetin hall beside the platform has only building=yes on the map.
  if (st.id === 'sept-iles') return feats.find((f) => f.id === 'way/72655232' && f.kind === 'area') ?? null
  // The named passenger hall, rather than the older office by the south platform.
  if (st.id === 'schefferville') return feats.find((f) => f.id === 'way/1524136341' && f.kind === 'area') ?? null
  const wanted = [st.name, st.localName, resolved.osmName].filter(Boolean)
  let best = null
  for (const f of feats) {
    if (f.kind !== 'area' || !f.tags.building) continue
    const c = featureCentre(f)
    const d = Math.hypot(c[0], c[1])
    if (d > 700) continue
    const t = f.tags
    if (t.amenity === 'bus_station' && t.building !== 'train_station' && t.railway !== 'station') continue
    let s = 0
    if (t.building === 'train_station') s += 3
    if (t.railway === 'station' || t.public_transport === 'station') s += 2
    if (t.building === 'transportation') s += 1
    s += nameScore(wanted, t) * 2
    if (s < 1.5) continue
    s += Math.min(1.5, ringsArea(f.rings) / 20000) - d / 600
    if (!best || s > best.s) best = { s, f }
  }
  return best?.f ?? null
}

/**
 * Floor-to-floor height of station buildings: median height / levels of the 122 OSM station buildings with both tags
 * in the Switzerland and Yorkshire extracts (2026-12-17; p25 2.6 m, p75 6.0 m). Houses use 3.2 m.
 */
export const STATION_LEVEL_M = 4
const STATION_KINDS = new Set(['train_station', 'transportation'])

/** Station building or part height: the height tag, else levels at the station level height, minus min_height. */
export function stationHeight(t, inStation = true) {
  const h = parseFloat(String(t.height ?? '').replace(/[^0-9.]/g, ''))
  const minH = parseFloat(String(t.min_height ?? '').replace(/[^0-9.]/g, ''))
  const minLv = parseFloat(t['building:min_level'])
  const lvH = inStation || STATION_KINDS.has(t.building) ? STATION_LEVEL_M : 3.2
  const min = Number.isFinite(minH) ? minH : Number.isFinite(minLv) ? minLv * lvH : 0
  if (Number.isFinite(h) && h > 0 && h < 400) return { h: round(h, 1), minH: round(min, 1), src: 'height' }
  const lv = parseFloat(t['building:levels'])
  if (Number.isFinite(lv) && lv > 0 && lv < 100) {
    const roof = parseFloat(t['roof:levels'])
    return { h: round(lv * lvH + (Number.isFinite(roof) ? roof * lvH * 0.5 : 0), 1), minH: round(min, 1), src: 'levels' }
  }
  return null
}

function inRing([x, y], ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** OSM building:part areas whose centre lies inside the station building: height, min height, roof shape, outline. */
function stationParts(feats, sb, frame) {
  const outer = sb.rings.reduce((x, y) => (y.length > x.length ? y : x))
  const fallback = stationHeight(sb.tags)?.h ?? 12
  const parts = []
  for (const f of feats) {
    const t = f.tags
    if (f.kind !== 'area' || !t['building:part'] || t['building:part'] === 'roof' || f === sb) continue
    if (!inRing(featureCentre(f), outer)) continue
    const hi = stationHeight(t)
    const h = hi?.h ?? fallback
    const minH = hi?.minH ?? 0
    if (h <= minH) continue
    const { ll, ...enc } = encodeRings(f.rings, frame, 0.3)
    parts.push({ id: f.id, h, minH, hSrc: hi?.src ?? 'station', rs: t['roof:shape'], areaM2: Math.round(ringsArea(f.rings)), ...enc })
  }
  return parts.length ? parts : undefined
}

const SNAP_MAX_M = 250
const SNAP_SKIP_SERVICE = ['yard', 'spur', 'crossover']
const SNAP_THROUGH_M = 300
const SNAP_THROUGH_MAX_DEG = 20

/**
 * Stops that slide along the line from the station node, in metres towards the next station. The game platform runs
 * 277 m behind the stop and 33 m ahead on straight track (`PLATFORM_LENGTH_M`, `PLATFORM_SPAN_M`), so the stop goes
 * where that span lies on the real platforms and on straight real track.
 */
const STOP_ALONG_M = {
  'salzburg-hbf': 220,
  'innsbruck-hbf': 60,
  'wien-hbf': 210,
  'budapest-keleti': 27,
  szeged: 50,
  'istanbul-marmaray': 20,
  'baku-central': -86,
  // From the headhouse centre to 32 m before the buffers on covered track 510228036.
  'quebec-city': -132
}

/**
 * Dead-end termini whose inbound direction of travel must face toward the buffers/headhouse even when the coarse
 * route bearing points outward (e.g. west-end Budapest-Keleti, arrived at from the east).
 */
const TERMINUS_IDS = new Set(['zurich-hb', 'budapest-keleti', 'szeged', 'baku-central', 'quebec-city'])

/**
 * Stations whose real through main line runs beneath a terminal or a station deck
 * (e.g. İstanbul Marmaray beneath Sirkeci Garı).
 */
const ALLOW_TUNNEL_SNAP = new Set(['istanbul-marmaray', 'providence', 'quebec-city'])

function orientTerminusAxis(feats, lat, lon, axis) {
  const frame = makeFrame(lat, lon, axis.bearingDeg)
  let ahead = 0
  let behind = 0
  for (const f of feats) {
    const t = f.tags
    if (f.kind !== 'line' || t.railway !== 'rail' || t.tunnel === 'yes' || SNAP_SKIP_SERVICE.includes(t.service)) continue
    for (const line of f.lines) {
      for (let i = 1; i < line.length; i++) {
        const [a0, l0] = frame.enToTrack(...line[i - 1])
        const [a1, l1] = frame.enToTrack(...line[i])
        const am = (a0 + a1) * 0.5
        const lm = (l0 + l1) * 0.5
        if (Math.abs(lm) > 60 || Math.abs(am) > 350) continue
        const len = Math.hypot(a1 - a0, l1 - l0)
        if (am >= 0) ahead += len
        else behind += len
      }
    }
  }
  if (ahead <= behind) return axis
  return { ...axis, bearingDeg: round((axis.bearingDeg + 180) % 360, 1), source: `${axis.source} (flipped toward dead-end terminus)` }
}

/**
 * The game line runs through the card origin. An OSM station node often sits on the station building, so the line
 * would cut the building in two. Move the origin across the travel axis onto the nearest open-air railway track
 * (station tracks are often tagged service=siding), so the stop lies on a real track and the building beside it.
 * Prefer a through track: one with rail within 20° of the axis 300 m ahead and behind. At a wedge station (Sargans)
 * the nearest track bends off onto a branch right after the platform, and the real line traced from it doubles back.
 */
export function snapToTrack(st, resolved0, raw) {
  const frameN = makeFrame(resolved0.lat, resolved0.lon, 0)
  const featsN = toFeatures(raw, frameN)
  let rawAxis = travelAxis(featsN, st)
  // The 450 m window at Providence includes both sharp curves. Use the
  // covered Amtrak track at the platforms, also the endpoint of the NEC trace.
  if (st.id === 'providence') {
    const platform = featsN.find((f) => f.id === 'way/94667142')
    if (!platform) throw new Error('Providence platform track is missing')
    const bearing = principalAxisDeg([platform.lines[0].slice(0, 4)])
    if (!Number.isFinite(bearing)) throw new Error('Providence platform bearing is missing')
    rawAxis = { ...rawAxis, bearingDeg: (bearing + 180) % 180, source: 'Amtrak platform track 94667142' }
  }
  const axis = TERMINUS_IDS.has(st.id) ? orientTerminusAxis(featsN, resolved0.lat, resolved0.lon, rawAxis) : rawAxis
  const alongM = STOP_ALONG_M[st.id] ?? 0
  const b0 = (axis.bearingDeg * Math.PI) / 180
  const [slat, slon] = alongM ? frameN.fromEN(alongM * Math.sin(b0), alongM * Math.cos(b0)).map((v) => round(v, 7)) : [resolved0.lat, resolved0.lon]
  const resolved = alongM ? { ...resolved0, lat: slat, lon: slon, stopAlongM: alongM } : resolved0
  const frame0 = makeFrame(resolved.lat, resolved.lon, 0)
  const feats = toFeatures(raw, frame0)
  const frame = makeFrame(resolved.lat, resolved.lon, axis.bearingDeg)
  const allowTunnel = ALLOW_TUNNEL_SNAP.has(st.id)
  const skipTunnel = (t) => !allowTunnel && t.tunnel === 'yes'
  const crossings = (at) => {
    const out = []
    for (const f of feats) {
      const t = f.tags
      if (f.kind !== 'line' || t.railway !== 'rail' || skipTunnel(t) || SNAP_SKIP_SERVICE.includes(t.service)) continue
      for (const line of f.lines) {
        for (let i = 1; i < line.length; i++) {
          const [a0, l0] = frame.enToTrack(...line[i - 1])
          const [a1, l1] = frame.enToTrack(...line[i])
          if (a0 === a1 || Math.min(a0, a1) > at || Math.max(a0, a1) < at) continue
          out.push({ l: l0 + ((l1 - l0) * (at - a0)) / (a1 - a0), id: f.id, service: t.service, usage: t.usage })
        }
      }
    }
    return out
  }
  const here = crossings(0).filter((c) => Math.abs(c.l) <= SNAP_MAX_M)
  const reach = SNAP_THROUGH_M * Math.tan((SNAP_THROUGH_MAX_DEG * Math.PI) / 180)
  const ahead = crossings(SNAP_THROUGH_M)
  const behind = crossings(-SNAP_THROUGH_M)
  const through = (c) => ahead.some((x) => Math.abs(x.l - c.l) <= reach) && behind.some((x) => Math.abs(x.l - c.l) <= reach)
  const nearest = (list) => list.reduce((b, c) => (!b || Math.abs(c.l) < Math.abs(b.l) ? c : b), null)
  const throughList = here.filter(through)
  const nearThrough = nearest(throughList)
  // Prefer a main through track within PLATFORM_TRACK_LEFT_M of the nearest through track so the stop
  // aligns with track.mjs stopTrackL() when a siding sits slightly closer to the station node (Plovdiv).
  const mainNear = nearThrough && nearest(throughList.filter((c) => c.usage === 'main' && Math.abs(c.l - nearThrough.l) <= PLATFORM_TRACK_LEFT_M))
  const best = st.id === 'providence' ? here.find((c) => c.id === 'way/94667142') : mainNear ?? nearThrough ?? nearest(here)
  if (!best) return resolved
  const moved = Math.abs(best.l) >= 0.5
  const b = (axis.bearingDeg * Math.PI) / 180
  const [lat, lon] = moved ? frame.fromEN(-best.l * Math.cos(b), best.l * Math.sin(b)).map((v) => round(v, 7)) : [resolved.lat, resolved.lon]
  const out = { ...resolved, lat, lon, axis: platformAxis(raw, lat, lon, axis, best.id, allowTunnel) }
  // The wider fit includes the port bend beyond the east end. Keep the
  // boarding tangent on the branch beside the mill access road.
  if (st.id === 'baie-comeau') {
    const tangent = featsN.find(f => f.id === 'way/612299865')
    const bearing = tangent && principalAxisDeg(tangent.lines)
    if (!Number.isFinite(bearing)) throw new Error('Missing SOPOR boarding tangent')
    out.axis = { ...axis, bearingDeg: round((bearing + 180) % 180, 1), source: 'SOPOR track 612299865' }
  }
  // At mile zero the branch curves into the dock yard behind the platform.
  // Keep the passenger tangent of way 768000539 for the new western approach.
  if (st.id === 'sept-iles') out.axis = { ...axis, bearingDeg: 51.3, source: 'Tshiuetin platform track 768000539' }
  // The general fit includes the bend beyond the Menihek boarding tangent.
  if (st.id === 'menihek') out.axis = { ...axis, bearingDeg: 328.6, source: 'Tshiuetin main track 189707451 beside platform 868490025' }
  if (moved) out.snap = { from: [resolved.lat, resolved.lon], leftM: round(best.l, 1), track: best.id, service: best.service, usage: best.usage, rule: st.id === 'providence' ? 'NEC trace endpoint at the covered Amtrak platform' : `nearest ${allowTunnel ? 'through (tunnel-allowed)' : 'open-air through'} rail across the travel axis within ${SNAP_MAX_M} m`, through: through(best) }
  return out
}

const PLATFORM_TRACK_LEFT_M = 12

/**
 * The game draws the platform straight along the card axis, so the axis must follow the real track under the platform,
 * not the mean of every main line within 450 m (2 degrees off at Salzburg, 20-37 m off the real track 330 m out).
 */
function platformAxis(raw, lat, lon, coarse, trackId, allowTunnel = false) {
  const frameN = makeFrame(lat, lon, 0)
  const frame = makeFrame(lat, lon, coarse.bearingDeg)
  const stop = stopTrackAxis(raw, frameN, frame, coarse, trackId, allowTunnel)
  if (stop) return stop
  const lines = []
  for (const f of toFeatures(raw, frameN)) {
    const t = f.tags
    if (f.kind !== 'line' || t.railway !== 'rail' || (!allowTunnel && t.tunnel === 'yes') || SNAP_SKIP_SERVICE.includes(t.service)) continue
    for (const line of f.lines) {
      for (let i = 1; i < line.length; i++) {
        const p = line[i - 1]
        const q = line[i]
        const [a0, l0] = frame.enToTrack(...p)
        const [a1, l1] = frame.enToTrack(...q)
        if (Math.max(a0, a1) < PLATFORM_SPAN_M[0] || Math.min(a0, a1) > PLATFORM_SPAN_M[1] || a0 === a1) continue
        const t0 = Math.max(0, Math.min(1, (PLATFORM_SPAN_M[0] - a0) / (a1 - a0)))
        const t1 = Math.max(0, Math.min(1, (PLATFORM_SPAN_M[1] - a0) / (a1 - a0)))
        const [u0, u1] = [Math.min(t0, t1), Math.max(t0, t1)]
        const lu0 = l0 + (l1 - l0) * u0
        const lu1 = l0 + (l1 - l0) * u1
        if (Math.max(Math.abs(lu0), Math.abs(lu1)) > PLATFORM_TRACK_LEFT_M || u1 - u0 < 1e-6) continue
        const at = (u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]
        lines.push([at(u0), at(u1)])
      }
    }
  }
  const deg = principalAxisDeg(lines)
  if (deg == null) return coarse
  const diff = (a, c) => Math.abs(((a - c + 540) % 360) - 180)
  const oriented = diff(deg, coarse.bearingDeg) <= 90 ? deg : (deg + 180) % 360
  return { ...coarse, bearingDeg: round(oriented, 1), source: `real track under the game platform (${PLATFORM_SPAN_M[0]} to ${PLATFORM_SPAN_M[1]} m along, within ${PLATFORM_TRACK_LEFT_M} m)`, coarseBearingDeg: coarse.bearingDeg }
}

const STOP_TRACK_MAX_TURN = Math.cos((20 * Math.PI) / 180)
const STOP_TRACK_MIN_M = 300
const STOP_TRACK_MAX_WALK_M = 1500
const STOP_TRACK_FIT_MIN_M = 200

/**
 * The stop track itself, followed from the origin through connected rail ways (straightest continuation at each
 * node) out to the ends of the platform straight, fitted where the train stands. Nearby turnouts and sidings within a
 * few metres pulled the all-tracks fit 3 degrees off at Linz Hbf.
 */
function stopTrackAxis(raw, frameN, frame, coarse, trackId, allowTunnel = false) {
  const key = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`
  const adj = new Map()
  const link = (p, q) => {
    const k = key(p)
    if (!adj.has(k)) adj.set(k, [])
    adj.get(k).push([p, q])
  }
  let start = null
  for (const f of toFeatures(raw, frameN)) {
    const t = f.tags
    if (f.kind !== 'line' || t.railway !== 'rail' || (!allowTunnel && t.tunnel === 'yes') || SNAP_SKIP_SERVICE.includes(t.service)) continue
    for (const line of f.lines) {
      for (let i = 1; i < line.length; i++) {
        const p = line[i - 1]
        const q = line[i]
        link(p, q)
        link(q, p)
        const [a0, l0] = frame.enToTrack(...p)
        const [a1, l1] = frame.enToTrack(...q)
        if (f.id !== trackId) continue
        const da = a1 - a0
        const dl = l1 - l0
        const u = Math.max(0, Math.min(1, -(a0 * da + l0 * dl) / (da * da + dl * dl || 1)))
        const d = Math.hypot(a0 + da * u, l0 + dl * u)
        if (!start || d < start.d) start = { d, p, q }
      }
    }
  }
  if (!start) return null
  const [sa0, sl0] = frame.enToTrack(...start.p)
  const [sa1, sl1] = frame.enToTrack(...start.q)
  if (Math.abs(sa1 - sa0) < Math.cos((30 * Math.PI) / 180) * Math.hypot(sa1 - sa0, sl1 - sl0)) return null
  const walk = (from, to) => {
    const pts = [from, to]
    let [p, q] = [from, to]
    let walked = Math.hypot(to[0] - from[0], to[1] - from[1])
    while (Math.abs(frame.enToTrack(...q)[0]) < -PLATFORM_SPAN_M[0] && walked < STOP_TRACK_MAX_WALK_M) {
      const d = [q[0] - p[0], q[1] - p[1]]
      const dl = Math.hypot(...d) || 1
      let next = null
      let bestCos = STOP_TRACK_MAX_TURN
      for (const [, r] of adj.get(key(q)) ?? []) {
        const e = [r[0] - q[0], r[1] - q[1]]
        const c = (d[0] * e[0] + d[1] * e[1]) / (dl * (Math.hypot(...e) || 1))
        if (c > bestCos) (bestCos = c), (next = r)
      }
      if (!next) break
      walked += Math.hypot(next[0] - q[0], next[1] - q[1])
      ;[p, q] = [q, next]
      pts.push(q)
    }
    return pts
  }
  const ahead = walk(start.p, start.q)
  const back = walk(start.q, start.p)
  const span = Math.abs(frame.enToTrack(...ahead[ahead.length - 1])[0] - frame.enToTrack(...back[back.length - 1])[0])
  if (span < STOP_TRACK_MIN_M) return null
  let fitM = 0
  const clip = (pts) => {
    const out = []
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1]
      const q = pts[i]
      const [a0, l0] = frame.enToTrack(...p)
      const [a1, l1] = frame.enToTrack(...q)
      const t0 = a1 === a0 ? 0 : Math.max(0, Math.min(1, (PLATFORM_SPAN_M[0] - a0) / (a1 - a0)))
      const t1 = a1 === a0 ? 1 : Math.max(0, Math.min(1, (PLATFORM_SPAN_M[1] - a0) / (a1 - a0)))
      const [u0, u1] = [Math.min(t0, t1), Math.max(t0, t1)]
      if (u1 - u0 < 1e-6 || Math.max(Math.abs(l0 + (l1 - l0) * u0), Math.abs(l0 + (l1 - l0) * u1)) > PLATFORM_TRACK_LEFT_M) continue
      const at = (u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]
      fitM += Math.hypot(q[0] - p[0], q[1] - p[1]) * (u1 - u0)
      out.push(at(u0), at(u1))
    }
    return out
  }
  const fit = [clip(ahead), clip(back)]
  if (fitM < STOP_TRACK_FIT_MIN_M) return null
  const deg = principalAxisDeg(fit)
  if (deg == null) return null
  const diff = (a, c) => Math.abs(((a - c + 540) % 360) - 180)
  const oriented = diff(deg, coarse.bearingDeg) <= 90 ? deg : (deg + 180) % 360
  return { ...coarse, bearingDeg: round(oriented, 1), source: `stop track under the platform (${PLATFORM_SPAN_M[0]} to ${PLATFORM_SPAN_M[1]} m along, ${Math.round(span)} m followed)`, coarseBearingDeg: coarse.bearingDeg }
}

/** Build the committed per-station JSON and the 2 km map PNG from a raw Overpass result. */
function nearBox(f, h) {
  const pts = f.kind === 'point' ? [f.pt] : f.kind === 'area' ? f.rings.flat() : f.lines.flat()
  let minE = Infinity
  let maxE = -Infinity
  let minN = Infinity
  let maxN = -Infinity
  for (const [e, n] of pts) {
    if (e < minE) minE = e
    if (e > maxE) maxE = e
    if (n < minN) minN = n
    if (n > maxN) maxN = n
  }
  return maxE >= -h && minE <= h && maxN >= -h && minN <= h
}

/**
 * src.raw: elements for the 0-2 km rings (Overpass) or the whole 10 km cut (extract, src.full = true).
 * src.farRaw: Overpass 2-5 km bounding-box result (Overpass only).
 */
export function derive(st, resolved, src, ground = null) {
  const { raw, farRaw, full } = src
  const frame0 = makeFrame(resolved.lat, resolved.lon, 0)
  const allFeats = toFeatures(raw, frame0)
  const axis = resolved.axis ?? travelAxis(allFeats, st)
  const frame = makeFrame(resolved.lat, resolved.lon, axis.bearingDeg)
  const feats = allFeats.filter((f) => nearBox(f, RADIUS_M * 1.05))
  const coastWater = coastlineWaterPolygons(allFeats, RADIUS_M * 1.02).map((p, i) => ({
    id: `coastline/${i}`,
    tags: { natural: 'water', water: 'sea' },
    kind: 'area',
    rings: p.rings
  }))
  if (coastWater.length) feats.push(...coastWater)

  const inCircle = (f) => {
    const c = featureCentre(f)
    return Math.hypot(c[0], c[1]) <= RADIUS_M
  }

  const stationBuilding = findStationBuilding(feats, st, resolved)

  const buildings = []
  const heights = []
  const levels = []
  const roofShapes = counter()
  const types = counter()
  const materials = counter()
  const colours = counter()
  let withHeight = 0
  let withLevels = 0
  let withRoof = 0
  let near500 = 0
  const occluders = []
  const massing = []
  for (const f of feats) {
    if (f.kind !== 'area' || !f.tags.building || !inCircle(f)) continue
    const t = f.tags
    if (t.building === 'no') continue
    const c = featureCentre(f)
    const d = Math.hypot(c[0], c[1])
    if (d <= 600 && (t.building === 'roof' || t.man_made === 'canopy')) continue
    if (d <= 500) near500++
    const hInfo = heightOf(t)
    if (t.height) withHeight++
    if (t['building:levels']) withLevels++
    if (hInfo) heights.push(hInfo.h)
    if (hInfo?.levels) levels.push(hInfo.levels)
    if (t['roof:shape']) {
      withRoof++
      bump(roofShapes, t['roof:shape'])
    }
    bump(types, t.building)
    if (t['building:material']) bump(materials, t['building:material'])
    if (t['building:colour']) bump(colours, t['building:colour'])
    const area = ringsArea(f.rings)
    const outer = f.rings.reduce((x, y) => (y.length > x.length ? y : x))
    const bh = buildingHeight(t)
    const ring = d <= NEAR_RING_M || f === stationBuilding ? 'A' : 'B'
    const simplified = simp(outer, 2)
    occluders.push({
      e: c[0],
      n: c[1],
      r: Math.sqrt(area) / 1.6,
      h: bh.h,
      src: bh.src,
      area,
      ring,
      verts: simp(outer, 0.5).length - 1,
      vertsSimplified: simplified.length - 1,
      pitched: t['roof:shape'] ? t['roof:shape'] !== 'flat' : ['house', 'detached', 'semidetached_house', 'farm', 'barn', 'church', 'chapel'].includes(t.building)
    })
    if (ring === 'A') {
      const { ll, ...enc } = encodeRings(f.rings, frame, 0.5)
      const [a, l] = frame.enToTrack(c[0], c[1])
      buildings.push({
        id: f.id,
        ...pickTags(t),
        hEst: round(bh.h, 1),
        hSrc: ['height', 'levels', 'default'][bh.src],
        areaM2: Math.round(area),
        distM: Math.round(d),
        side: l >= 0 ? 'left' : 'right',
        c: [round(a, 1), round(l, 1)],
        llc: frame.fromEN(...c).map((v) => round(v, 6)),
        ...(f === stationBuilding ? { ll } : {}),
        ...enc
      })
    } else {
      const clipped = clipRingToSquare(simplified, RADIUS_M * 1.02)
      if (clipped.length >= 3) massing.push([round(bh.h, 1), bh.src, ...clipped.flatMap(([e, n]) => frame.enToTrack(e, n).map((v) => Math.round(v)))])
    }
  }
  buildings.sort((x, y) => x.distM - y.distM)
  const buildingCount = types.size ? [...types.values()].reduce((a, b) => a + b, 0) : 0

  const bins = [0, 6, 12, 20, 40, 80, Infinity]
  const heightHistogram = bins.slice(0, -1).map((lo, i) => ({
    range: bins[i + 1] === Infinity ? `${lo}+ m` : `${lo}-${bins[i + 1]} m`,
    count: heights.filter((h) => h >= lo && h < bins[i + 1]).length
  }))

  const roads = []
  const footways = []
  const roadKm = counter()
  const rails = []
  const railKm = counter()
  const platforms = []
  const canopies = []
  const water = []
  const green = []
  const parking = []
  const trees = []
  const landmarks = []
  for (const f of feats) {
    const t = f.tags
    if (t.highway === 'footway' && f.kind === 'line') {
      const isTunnel = Boolean(t.tunnel && t.tunnel !== 'no')
      const isCovered = t.covered === 'yes'
      const layerNum = t.layer !== undefined && t.layer !== null && t.layer !== '' ? Number(t.layer) : NaN
      const isSubsurface = Number.isFinite(layerNum) && layerNum < 0
      if (!isTunnel && !isCovered && !isSubsurface && t.indoor !== 'yes' && t.footway !== 'crossing') {
        for (const run of f.lines.flatMap((l) => clipLineToCircle(l, FOOTWAY_RADIUS_M))) {
          let len = 0
          for (let i = 1; i < run.length; i++) len += Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1])
          if (len < 3) continue
          const enc = encodeLine(run, frame, 1.5, false)
          if (enc.local.length >= 2) {
            footways.push({
              id: f.id,
              ...(t.footway ? { fw: t.footway } : {}),
              ...(t.surface ? { surface: t.surface } : {}),
              ...enc
            })
          }
        }
      }
    }
    if (t.highway && f.kind === 'line' && !['footway', 'cycleway', 'path', 'steps', 'platform', 'elevator', 'corridor', 'bridleway'].includes(t.highway)) {
      const len = f.lines.reduce((s, l) => s + lineLengthInsideCircle(l, RADIUS_M), 0)
      if (len > 0) bump(roadKm, t.highway, len / 1000)
      const dRoad = Math.hypot(...featureCentre(f))
      const major = MAJOR_ROADS.includes(t.highway) && (!t.highway.startsWith('tertiary') || dRoad <= 1200)
      // Every drivable surface street to 2 km: exclude underground tunnels, building passages, covered ways and layer < 0.
      const minorNear = MINOR_ROADS.includes(t.highway)
      const isTunnel = Boolean(t.tunnel && t.tunnel !== 'no')
      const isCovered = t.covered === 'yes'
      const layerNum = t.layer !== undefined && t.layer !== null && t.layer !== '' ? Number(t.layer) : NaN
      const isSubsurface = Number.isFinite(layerNum) && layerNum < 0
      if ((major || minorNear) && !isTunnel && !isCovered && !isSubsurface) {
        for (const enc of f.lines.flatMap((l) => encodeLines(l, frame, major ? 4 : 2))) {
          roads.push({
            cls: t.highway,
            n: major ? t.name : undefined,
            bridge: t.bridge,
            ...(t.oneway ? { oneway: t.oneway } : {}),
            ...(t.lanes ? { lanes: t.lanes } : {}),
            ...(t.width ? { width: t.width } : {}),
            ...(t.layer ? { layer: t.layer } : {}),
            ...(t.junction === 'roundabout' ? { junction: t.junction } : {}),
            ...enc
          })
        }
      }
    }
    if (t.railway && f.kind === 'line' && ['rail', 'light_rail', 'subway', 'tram', 'narrow_gauge', 'construction', 'disused', 'preserved'].includes(t.railway)) {
      const len = f.lines.reduce((s, l) => s + lineLengthInsideCircle(l, RADIUS_M), 0)
      if (len > 0) bump(railKm, t.railway + (t.service ? `:${t.service}` : ''), len / 1000)
      if (t.tunnel === 'yes' || ['tram', 'subway'].includes(t.railway)) continue
      for (const enc of f.lines.flatMap((l) => encodeLines(l, frame, YARD_RAIL_TOLERANCE_M))) rails.push({ id: f.id, kind: t.railway, service: t.service, usage: t.usage, gauge: t.gauge, electrified: t.electrified, bridge: t.bridge, tunnel: t.tunnel, layer: t.layer, ...enc })
    }
    if (f.kind !== 'point' && (t.railway === 'platform' || (t.public_transport === 'platform' && (t.train === 'yes' || t.railway))) && Math.hypot(...featureCentre(f)) <= 800) {
      const enc = f.kind === 'area' ? encodeRings(f.rings, frame, 0.5) : encodeLine(f.lines[0], frame, 0.5)
      platforms.push({ id: f.id, form: f.kind, ref: t.ref, covered: t.covered, shelter: t.shelter, height: t.height, surface: t.surface, ...enc })
    }
    if (f.kind === 'area' && (t.building === 'roof' || t['building:part'] === 'roof' || t.man_made === 'canopy') && Math.hypot(...featureCentre(f)) <= 600) {
      canopies.push({ id: f.id, ...pickTags(t), ...encodeRings(f.rings, frame, 0.5) })
    }
    if (LANDUSE_CLASS(t) === 'water' && f.kind === 'area' && ringsArea(f.rings) >= 200) {
      water.push({ id: f.id, n: t.name, water: t.water, ...encodeRings(f.rings, frame, 5) })
    } else if (t.waterway && f.kind === 'line' && ['river', 'canal'].includes(t.waterway)) {
      for (const enc of f.lines.flatMap((l) => encodeLines(l, frame, 5))) water.push({ id: f.id, n: t.name, waterway: t.waterway, ...enc })
    }
    if (t.amenity === 'parking' && f.kind === 'area') {
      const layerNum = t.layer !== undefined && t.layer !== null && t.layer !== '' ? Number(t.layer) : NaN
      const nonSurface =
        t.parking === 'underground' ||
        t.parking === 'multi-storey' ||
        t.parking === 'rooftop' ||
        t.location === 'underground' ||
        (Number.isFinite(layerNum) && layerNum < 0)
      const area = ringsArea(f.rings)
      if (!nonSurface && area >= PARKING_MIN_M2 && Math.hypot(...featureCentre(f)) <= PARKING_RADIUS_M) {
        const { ll: _ll, ...enc } = encodeRings(f.rings, frame, 1.5)
        if (enc.local.length) {
          parking.push({
            id: f.id,
            ...(t.surface ? { surface: t.surface } : {}),
            areaM2: Math.round(area),
            ...enc
          })
        }
      }
    }
    const lc = LANDUSE_CLASS(t)
    const dGreen = ['park', 'forest', 'cemetery'].includes(lc) && f.kind === 'area' ? Math.hypot(...featureCentre(f)) : Infinity
    const greenMin = dGreen <= NEAR_RING_M ? GREEN_MIN_RING_A_M2 : GREEN_MIN_M2
    if (dGreen <= GREEN_RADIUS_M && ringsArea(f.rings) >= greenMin) {
      const greenCls = t.leisure === 'pitch' ? 'pitch' : t.leisure === 'playground' ? 'playground' : lc
      green.push({ id: f.id, cls: greenCls, ...encodeRings(f.rings, frame, 3) })
    }
    if (t.natural === 'tree' && f.kind === 'point' && Math.hypot(...f.pt) <= TREE_RADIUS_M) {
      trees.push(frame.enToTrack(...f.pt).map((v) => round(v, 1)))
    } else if (t.natural === 'tree_row' && f.kind === 'line') {
      for (const run of f.lines.flatMap((l) => clipLineToCircle(l, TREE_RADIUS_M))) {
        const local = simp(run, 1.5).map(([e, n]) => frame.enToTrack(e, n))
        for (const pt of interpolateTreeRow(local, TREE_ROW_STEP_M)) {
          if (Math.hypot(pt[0], pt[1]) <= TREE_RADIUS_M) trees.push(pt)
        }
      }
    }
    const isLandmark =
      (t.tourism && t.name && (t.tourism !== 'artwork' || t.wikidata)) ||
      (t.historic && t.name && (!['memorial'].includes(t.historic) || t.wikidata)) ||
      (t.amenity === 'place_of_worship' && (t.name || t.building)) ||
      (['tower', 'chimney', 'water_tower', 'lighthouse', 'communications_tower'].includes(t.man_made)) ||
      (t.building && t.wikidata) ||
      (t.building && (heightOf(t)?.h ?? 0) >= 60)
    if (isLandmark && inCircle(f)) {
      const c = featureCentre(f)
      const [a, l] = frame.enToTrack(...c)
      landmarks.push({
        id: f.id,
        n: t.name ?? t['name:en'],
        nEn: t['name:en'],
        kind: t.tourism ?? t.historic ?? (t.amenity === 'place_of_worship' ? `worship:${t.religion ?? '?'}` : t.man_made ?? `building:${t.building}`),
        wd: t.wikidata,
        hEst: heightOf(t) ? round(heightOf(t).h, 0) : undefined,
        distM: Math.round(Math.hypot(...c)),
        c: [round(a, 0), round(l, 0)],
        ll: frame.fromEN(...c).map((v) => round(v, 6))
      })
    }
  }
  landmarks.sort((x, y) => (x.wd ? 0 : 1) - (y.wd ? 0 : 1) || x.distM - y.distM)
  const landmarkTotal = landmarks.length
  landmarks.splice(40)
  landmarks.sort((x, y) => x.distM - y.distM)

  // Land-use mix and coverage from a 4 m raster of the circle.
  const statR = new Raster(1000, RADIUS_M, KEYS.map((k) => PALETTE[k]))
  paintLanduse(statR, feats)
  const lu = statR.histogramInCircle(RADIUS_M)
  const landuseMix = {}
  for (const [c, n] of [...lu.counts.entries()].sort((a, b) => b[1] - a[1])) {
    landuseMix[KEYS[c] === 'bg' ? 'unmapped' : KEYS[c]] = round((100 * n) / lu.total, 1)
  }
  paintBuildings(statR, feats, null)
  const bh = statR.histogramInCircle(RADIUS_M)
  const buildingCoverPct = round((100 * ((bh.counts.get(IDX.building) ?? 0) + (bh.counts.get(IDX.tall) ?? 0))) / bh.total, 1)

  const areaKm2 = (Math.PI * RADIUS_M * RADIUS_M) / 1e6
  const totalRoadKm = [...roadKm.values()].reduce((a, b) => a + b, 0)
  const majorRoadKm = MAJOR_ROADS.reduce((s, k) => s + (roadKm.get(k) ?? 0), 0)

  const gaps = []
  if (resolved.method === 'table-fallback') gaps.push('No railway station in OSM near the route-table point: the stop is a route waypoint; the card uses the table coordinate.')
  if (!stationBuilding) gaps.push('No station building found (no building=train_station or named station building within 700 m).')
  else {
    const t = stationBuilding.tags
    if (!t.height && !t['building:levels']) gaps.push('Station building has no height or levels.')
    if (!t['roof:shape']) gaps.push('Station building has no roof:shape.')
    if (!t['building:material'] && !t['building:colour']) gaps.push('Station building has no material or colour tags.')
  }
  if (!platforms.length) gaps.push('No platforms mapped within 800 m.')
  else if (!platforms.some((p) => p.covered || p.shelter) && !canopies.length) gaps.push('Platforms have no covered/shelter tags and no canopy (building=roof) is mapped.')
  const hPct = buildingCount ? (100 * heights.length) / buildingCount : 0
  if (buildingCount && hPct < 30) gaps.push(`Only ${round(hPct, 0)} % of buildings have height or levels: heights must come from photos or 3D data.`)
  if (buildingCount && (100 * withRoof) / buildingCount < 20) gaps.push(`Roof shape tagged on only ${round((100 * withRoof) / buildingCount, 0)} % of buildings.`)
  if ((landuseMix.unmapped ?? 0) > 40) gaps.push(`${landuseMix.unmapped} % of the circle has no land-use polygon.`)
  if (buildingCount < 30 && totalRoadKm > 15) gaps.push(`Only ${buildingCount} buildings mapped against ${round(totalRoadKm, 0)} km of road: buildings are likely under-mapped (check satellite / Overture).`)

  const summary = {
    buildingCount,
    buildingsWithin500m: near500,
    buildingCoverPct,
    withHeightTag: withHeight,
    withLevelsTag: withLevels,
    withHeightOrLevelsPct: buildingCount ? round(hPct, 1) : 0,
    medianLevels: median(levels),
    medianHeightM: heights.length ? round(median(heights), 1) : null,
    maxHeightM: heights.length ? round(Math.max(...heights), 1) : null,
    heightHistogram,
    roofShapes: top(roofShapes, 6, withRoof),
    roofShapeTaggedPct: buildingCount ? round((100 * withRoof) / buildingCount, 1) : 0,
    buildingTypes: top(types, 8, buildingCount),
    materials: top(materials, 5),
    colours: top(colours, 5),
    roadKmByClass: Object.fromEntries([...roadKm.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, round(v, 2)])),
    roadKm: round(totalRoadKm, 1),
    roadDensityKmPerKm2: round(totalRoadKm / areaKm2, 1),
    majorRoadDensityKmPerKm2: round(majorRoadKm / areaKm2, 2),
    railKmByKind: Object.fromEntries([...railKm.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, round(v, 2)])),
    landuseMixPct: landuseMix,
    platformCount: platforms.length,
    canopyCount: canopies.length,
    landmarkCount: landmarkTotal,
    gaps
  }

  const sb = stationBuilding
    ? (() => {
        const c = featureCentre(stationBuilding)
        const [a, l] = frame.enToTrack(...c)
        return {
          id: stationBuilding.id,
          tags: Object.fromEntries(
            Object.entries(stationBuilding.tags).filter(([k]) => /^(building|height|min_height|building:|roof:|name|wikidata|architect|start_date|heritage|operator)/.test(k) && !/^name:(?!en|de|fr|ja|zh)/.test(k))
          ),
          areaM2: Math.round(ringsArea(stationBuilding.rings)),
          hEst: stationHeight(stationBuilding.tags)?.h ?? buildingHeight(stationBuilding.tags).h,
          hSrc: stationHeight(stationBuilding.tags)?.src ?? 'default',
          side: l >= 0 ? 'left' : 'right',
          c: [round(a, 1), round(l, 1)],
          ...encodeRings(stationBuilding.rings, frame, 0.3),
          parts: stationParts(feats, stationBuilding, frame)
        }
      })()
    : null

  const railLines = feats
    .filter((f) => f.kind === 'line' && f.tags.railway === 'rail' && !f.tags.service && f.tags.tunnel !== 'yes')
    .flatMap((f) => f.lines)
  const far = farRaw ? farBuildings(farRaw, frame) : full ? buildingsFromFeatures(allFeats, RADIUS_M, FAR_RADIUS_M, 'C') : []
  const outer = full ? buildingsFromFeatures(allFeats, FAR_RADIUS_M, OUTER_RADIUS_M, 'D', OUTER_MIN_HEIGHT_M, true) : []
  const rings = analyseRings({ near: occluders, far, outer, frame, railLines, ground })
  const farMarks = farRaw ? farLandmarks(farRaw, frame) : landmarksFromFeatures(allFeats, frame, RADIUS_M, FAR_RADIUS_M)
  const ringD = full ? deriveOuter({ allFeats, frame, outer, visibleIds: new Set(rings.outerVisible), ground }) : null
  delete rings.outerVisible

  const png = renderMap(feats, stationBuilding, frame)
  const attribution = raw.buildingsSupplement?.provider === 'overture' ? overtureAttribution(raw.buildingsSupplement.release) : ATTRIBUTION

  return {
    data: {
      id: st.id,
      name: st.name,
      ...attribution,
      osmDataTimestamp: raw.osmBase,
      fetched: raw.fetchedAt,
      endpoint: raw.endpoint,
      radiusM: RADIUS_M,
      resolved,
      frame: {
        origin: [resolved.lat, resolved.lon],
        travelBearingDeg: axis.bearingDeg,
        axisSource: axis.source,
        routeBearingDeg: axis.routeBearingDeg,
        local: '[along, left] metres: along = direction of travel towards the next station, left = to the left of a passenger facing forward',
        platformSideInGame: st.platformSide
      },
      summary,
      station: { building: sb, platforms, canopies },
      rails,
      roads,
      ...(footways.length ? { footways } : {}),
      buildings,
      water,
      green,
      ...(parking.length ? { parking } : {}),
      trees,
      landmarks,
      rings: {
        definition: {
          A: `0-${NEAR_RING_M} m: per-building detail (footprint, height, roof shape, colour) in buildings[]`,
          B: `${NEAR_RING_M}-${RADIUS_M} m: per-building massing (footprint, height) in osm/<id>.massing.json.gz`,
          C: `${RADIUS_M}-${FAR_RADIUS_M} m: ${rings.farTiles.tileM} m massing tiles, far landmarks and the skyline seen from the track`,
          D: `${FAR_RADIUS_M}-${OUTER_RADIUS_M} m: landmarks, buildings of ${OUTER_MIN_HEIGHT_M} m and taller, water, main roads and rail (0-10 km), land use, skyline and terrain silhouette (rings.D; mostly for the horizon band)`
        },
        ...rings,
        farLandmarks: farMarks,
        farFetched: farRaw ? farRaw.fetchedAt : raw.fetchedAt,
        D: ringD
      }
    },
    massing: {
      id: st.id,
      ...attribution,
      ring: `B: ${NEAR_RING_M}-${RADIUS_M} m`,
      frame: { origin: [resolved.lat, resolved.lon], travelBearingDeg: axis.bearingDeg },
      columns: 'each row: [heightM, heightSource (0 height tag, 1 levels, 2 type default), along0, left0, along1, left1, ...] footprint simplified to 2 m, metres in the track-local frame',
      rows: massing
    },
    png
  }
}

function landuseFeatures(feats) {
  return feats
    .filter((f) => f.kind === 'area' && !f.tags.building && LANDUSE_CLASS(f.tags))
    .map((f) => ({ f, cls: LANDUSE_CLASS(f.tags), area: ringsArea(f.rings) }))
    .sort((a, b) => b.area - a.area)
}

export function paintLanduse(r, feats) {
  r.px.fill(IDX.bg)
  for (const { f, cls } of landuseFeatures(feats)) if (cls !== 'water') r.fillRings(f.rings, IDX[cls])
  for (const { f, cls } of landuseFeatures(feats)) if (cls === 'water') r.fillRings(f.rings, IDX.water)
  for (const f of feats) {
    if (f.kind === 'line' && ['river', 'canal'].includes(f.tags.waterway)) {
      for (const l of f.lines) r.strokeLine(l, Math.max(1, 12 / r.mpp), IDX.water)
    } else if (f.kind === 'line' && ['stream', 'ditch', 'drain'].includes(f.tags.waterway)) {
      for (const l of f.lines) r.strokeLine(l, Math.max(1, 3 / r.mpp), IDX.water)
    }
  }
}

function paintBuildings(r, feats, stationBuilding) {
  for (const f of feats) {
    if (f.kind !== 'area' || !f.tags.building || f === stationBuilding) continue
    const h = heightOf(f.tags)?.h ?? 0
    r.fillRings(f.rings, h >= TALL_M ? IDX.tall : IDX.building)
  }
}

function renderMap(feats, stationBuilding, frame) {
  const r = new Raster(512, RADIUS_M * 1.03, KEYS.map((k) => PALETTE[k]))
  paintLanduse(r, feats)
  const roadW = { motorway: 14, trunk: 13, primary: 11, secondary: 10, tertiary: 8, motorway_link: 7, trunk_link: 7, primary_link: 7, secondary_link: 6, tertiary_link: 6 }
  for (const f of feats) {
    if (f.kind !== 'line' || !f.tags.highway || f.tags.tunnel === 'yes') continue
    const cls = f.tags.highway
    if (cls === 'footway' || cls === 'cycleway') continue
    const w = roadW[cls] ?? (cls === 'service' ? 3 : 5)
    const c = cls.startsWith('motorway') || cls.startsWith('trunk') ? IDX.roadMotor : MAJOR_ROADS.includes(cls) ? IDX.roadMajor : IDX.roadMinor
    for (const l of f.lines) r.strokeLine(l, Math.max(1, w / r.mpp), c)
  }
  for (const f of feats) {
    if (f.kind === 'area' && (f.tags.railway === 'platform' || f.tags.public_transport === 'platform')) r.fillRings(f.rings, IDX.platform)
    if (f.kind === 'line' && f.tags.railway === 'platform') for (const l of f.lines) r.strokeLine(l, Math.max(1.5, 6 / r.mpp), IDX.platform)
  }
  paintBuildings(r, feats, stationBuilding)
  for (const f of feats) {
    if (f.kind !== 'line' || f.tags.tunnel === 'yes') continue
    const k = f.tags.railway
    if (!['rail', 'light_rail', 'narrow_gauge', 'tram', 'subway', 'construction', 'preserved'].includes(k)) continue
    const minor = ['yard', 'siding', 'spur'].includes(f.tags.service)
    const c = k === 'tram' || k === 'subway' || k === 'light_rail' ? IDX.ring : IDX.rail
    for (const l of f.lines) r.strokeLine(l, minor || c === IDX.ring ? 1 : 1.6, c, k === 'construction' ? 6 : 0)
  }
  if (stationBuilding) r.fillRings(stationBuilding.rings, IDX.station)
  r.maskOutsideCircle(RADIUS_M, IDX.outside)
  r.ringStroke(RADIUS_M, 1.5, IDX.ring)
  r.ringStroke(500, 1, IDX.ring, 5)
  r.dot(...r.toPx(0, 0), 3, IDX.arrow)
  const b = (frame.travelBearingDeg * Math.PI) / 180
  const tip = [Math.sin(b) * 380, Math.cos(b) * 380]
  r.strokeLine([[0, 0], tip], 2.5, IDX.arrow)
  const side = [Math.sin(b + 2.6) * 90, Math.cos(b + 2.6) * 90]
  const side2 = [Math.sin(b - 2.6) * 90, Math.cos(b - 2.6) * 90]
  r.strokeLine([tip, [tip[0] + side[0], tip[1] + side[1]]], 2.5, IDX.arrow)
  r.strokeLine([tip, [tip[0] + side2[0], tip[1] + side2[1]]], 2.5, IDX.arrow)
  const sx = -RADIUS_M * 0.98
  const sy = -RADIUS_M * 0.98
  r.strokeLine([[sx, sy], [sx + 1000, sy]], 3, IDX.scale)
  r.strokeLine([[sx, sy - 20], [sx, sy + 60]], 2, IDX.scale)
  r.strokeLine([[sx + 1000, sy - 20], [sx + 1000, sy + 60]], 2, IDX.scale)
  const nx = RADIUS_M * 0.95
  const ny = RADIUS_M * 0.8
  r.strokeLine([[nx, ny], [nx, ny + 180]], 2, IDX.scale)
  r.strokeLine([[nx, ny + 180], [nx - 50, ny + 110]], 2, IDX.scale)
  r.strokeLine([[nx, ny + 180], [nx + 50, ny + 110]], 2, IDX.scale)
  return r.toPng()
}
