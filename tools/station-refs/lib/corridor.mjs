// Corridor fill: the real map along the real line from the edge of ring B (2 km) out to the join (10 km).
// Ring B draws every building to 2 km in all directions; past that the train sees only a band along the line,
// so the corridor keeps buildings, streets, water and green within a fixed distance of the real line
// (osm/<id>.line.json, inbound and outbound). Written to osm/<id>.corridor.json.gz; `kit` merges it.
//   buildings: [heightM, x0, y0, ...] metres, track frame (same as ring B massing rows)
//   roads: { cls, bridge, local } like card roads; water: { id, local: [outer, ...holes] }; green: { id, cls, local: [outer] }
//   tiles: [i, j, count, footprintM2] 250 m tiles in the track frame, footprint of the corridor buildings
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { DEFAULT_OVERTURE_RELEASE, applyOvertureSupplement, cutStation, mergeOvertureSupplement, overtureAttribution, readElements, regionsFor } from './extract.mjs'
import { makeFrame, simplifyIndices } from './geo.mjs'
import { LANDUSE_CLASS, MAJOR_ROADS, RADIUS_M, featureCentre, ringsArea, toFeatures } from './osm.mjs'
import { buildingHeight } from './rings.mjs'
import { OSM_DIR } from './paths.mjs'
import { coastlineWaterPolygons } from './coastline.mjs'

export const CORRIDOR_LINE_M = 10_500
export const CORRIDOR_BUILDING_HALF_M = 700
export const CORRIDOR_MAJOR_ROAD_HALF_M = 700
export const CORRIDOR_MINOR_ROAD_HALF_M = 400
export const CORRIDOR_GREEN_HALF_M = 900
export const CORRIDOR_WATER_HALF_M = 1_800
/** Water stops where the kit's real terrain (STATION_KIT_TERRAIN_FULL_M) blends back to the procedural one. */
export const CORRIDOR_WATER_RADIUS_M = 10_000
export const CORRIDOR_TILE_M = 250
/** Card roads are clipped to this circle (derive.mjs encodeLines); corridor roads start where they stop. */
const CARD_ROAD_RADIUS_M = RADIUS_M * 1.02
const CELL_M = 250
const MINOR = new Set(['unclassified', 'residential', 'living_street', 'road'])
const GREEN_MIN_M2 = 3_000
const WATER_MIN_M2 = 2_000

export function lineWithin(line, maxM) {
  const out = [line[0]]
  let len = 0
  for (let i = 1; i < line.length && len < maxM; i++) {
    len += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])
    out.push(line[i])
  }
  return out
}

/** Distance to the nearest real-line segment, from a grid of segments padded by `pad`. */
export function lineIndex(lines, pad) {
  const cells = new Map()
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const [a0, l0] = line[i - 1], [a1, l1] = line[i]
      const i0 = Math.floor((Math.min(a0, a1) - pad) / CELL_M), i1 = Math.floor((Math.max(a0, a1) + pad) / CELL_M)
      const j0 = Math.floor((Math.min(l0, l1) - pad) / CELL_M), j1 = Math.floor((Math.max(l0, l1) + pad) / CELL_M)
      for (let ci = i0; ci <= i1; ci++) for (let cj = j0; cj <= j1; cj++) {
        const k = `${ci},${cj}`
        if (!cells.has(k)) cells.set(k, [])
        cells.get(k).push([a0, l0, a1, l1])
      }
    }
  }
  return (a, l) => {
    const segs = cells.get(`${Math.floor(a / CELL_M)},${Math.floor(l / CELL_M)}`)
    if (!segs) return Infinity
    let best = Infinity
    for (const [a0, l0, a1, l1] of segs) {
      const dx = a1 - a0, dy = l1 - l0
      const q = dx * dx + dy * dy
      const t = q > 0 ? Math.max(0, Math.min(1, ((a - a0) * dx + (l - l0) * dy) / q)) : 0
      best = Math.min(best, Math.hypot(a - a0 - t * dx, l - l0 - t * dy))
    }
    return best
  }
}

/** Sutherland-Hodgman clip of a ring against a circle drawn as a 64-gon (convex). */
export function clipRingToCircle(ring, r) {
  const n = 64
  let out = ring
  for (let k = 0; k < n && out.length; k++) {
    const t0 = (k / n) * Math.PI * 2, t1 = ((k + 1) / n) * Math.PI * 2
    const ax = Math.cos(t0) * r, ay = Math.sin(t0) * r, bx = Math.cos(t1) * r, by = Math.sin(t1) * r
    const side = ([x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax)
    const cut = (p, q) => {
      const sp = side(p), sq = side(q)
      const t = sp / (sp - sq)
      return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
    }
    const inp = out
    out = []
    for (let i = 0; i < inp.length; i++) {
      const p = inp[i], q = inp[(i + 1) % inp.length]
      const ip = side(p) >= 0, iq = side(q) >= 0
      if (ip) out.push(p)
      if (ip !== iq) out.push(cut(p, q))
    }
  }
  return out
}

const r1 = (v) => Math.round(v * 10) / 10
const simp = (pts, tol) => simplifyIndices(pts, tol).map((i) => pts[i])

function openRing(ring) {
  const n = ring.length
  return n > 1 && ring[0][0] === ring[n - 1][0] && ring[0][1] === ring[n - 1][1] ? ring.slice(0, -1) : ring
}

export async function deriveCorridor(st, { elements = null, buildingsSupplement = null, overtureRelease = DEFAULT_OVERTURE_RELEASE, overtureSupplement = null, refresh = false } = {}) {
  const linePath = join(OSM_DIR, `${st.id}.line.json`)
  if (!existsSync(linePath)) throw new Error(`${st.id}: no real line (run refs:stations -- track first)`)
  const real = JSON.parse(readFileSync(linePath, 'utf8'))
  const [lat0, lon0] = real.frame.origin
  const frame = makeFrame(lat0, lon0, real.frame.travelBearingDeg)
  // A tangent for a future connection is not an alignment for surveying its surroundings.
  const lines = ['inbound', 'outbound'].filter(leg => !real[leg].provisional).map((leg) => lineWithin(real[leg].line, CORRIDOR_LINE_M))
  const dist = lineIndex(lines, CORRIDOR_WATER_HALF_M)
  let els = elements ?? (await readElements(cutStation(st, regionsFor(st))))
  if (overtureSupplement) {
    els = mergeOvertureSupplement(els, overtureSupplement.elements ?? [], overtureSupplement.osmHeights ?? {}).elements
  } else if (buildingsSupplement === 'overture' && elements === null) {
    els = (await applyOvertureSupplement(st, els, { release: overtureRelease, refresh })).elements
  }
  const overtureMeta = buildingsSupplement === 'overture' || overtureSupplement ? overtureAttribution(overtureRelease) : null
  const feats = toFeatures({ elements: els }, frame)
  const coastCorridor = coastlineWaterPolygons(feats, CORRIDOR_WATER_RADIUS_M + 100).map((p, i) => ({
    id: `coastline/${i}`,
    tags: { natural: 'water', water: 'sea' },
    kind: 'area',
    rings: p.rings
  }))
  if (coastCorridor.length) feats.push(...coastCorridor)
  const toTrack = (pts) => pts.map(([e, n]) => frame.enToTrack(e, n))
  // Ring B (massing) holds every building whose centre is within RADIUS_M (derive.mjs inCircle).
  const inRingB = (f) => Math.hypot(...featureCentre(f)) <= RADIUS_M
  const linePts = lines.flatMap((l) => l.filter((_, i) => i % 12 === 0))

  const buildings = []
  const tiles = new Map()
  const roads = []
  const water = []
  const green = []
  for (const f of feats) {
    const t = f.tags
    if (f.kind === 'area' && t.building && t.building !== 'no' && t.building !== 'roof') {
      const outer = openRing(f.rings.reduce((x, y) => (y.length > x.length ? y : x)))
      if (outer.length < 3 || inRingB(f)) continue
      const local = toTrack(outer)
      const c = local.reduce((s, p) => [s[0] + p[0] / local.length, s[1] + p[1] / local.length], [0, 0])
      if (dist(c[0], c[1]) > CORRIDOR_BUILDING_HALF_M) continue
      const area = ringsArea([outer])
      if (area < 12) continue
      const h = buildingHeight(t).h
      const s = simp([...local, local[0]], 1.5).slice(0, -1)
      if (s.length < 3) continue
      buildings.push([r1(h), ...s.flatMap(([a, l]) => [Math.round(a), Math.round(l)])])
      const k = `${Math.floor(c[0] / CORRIDOR_TILE_M)},${Math.floor(c[1] / CORRIDOR_TILE_M)}`
      const cur = tiles.get(k) ?? [0, 0]
      tiles.set(k, [cur[0] + 1, cur[1] + area])
      continue
    }
    if (f.kind === 'line' && t.highway && (MAJOR_ROADS.includes(t.highway) || MINOR.has(t.highway)) && (!t.tunnel || t.tunnel === 'no') && t.covered !== 'yes' && !(Number(t.layer) < 0) && t.area !== 'yes') {
      const half = MAJOR_ROADS.includes(t.highway) ? CORRIDOR_MAJOR_ROAD_HALF_M : CORRIDOR_MINOR_ROAD_HALF_M
      for (const ln of f.lines) {
        let run = []
        const flush = () => {
          if (run.length >= 2) {
            roads.push({
              cls: t.highway,
              bridge: t.bridge,
              ...(t.oneway ? { oneway: t.oneway } : {}),
              ...(t.lanes ? { lanes: t.lanes } : {}),
              ...(t.width ? { width: t.width } : {}),
              ...(t.layer ? { layer: t.layer } : {}),
              ...(t.junction === 'roundabout' ? { junction: t.junction } : {}),
              local: toTrack(simp(run, 2)).map(([a, l]) => [r1(a), r1(l)])
            })
          }
          run = []
        }
        for (const p of ln) {
          const r = Math.hypot(p[0], p[1])
          const [a, l] = frame.enToTrack(p[0], p[1])
          if (r > CARD_ROAD_RADIUS_M && r <= CORRIDOR_LINE_M && dist(a, l) <= half) run.push(p)
          else flush()
        }
        flush()
      }
      continue
    }
    if (f.kind !== 'area') continue
    const lc = LANDUSE_CLASS(t)
    if (lc === 'water' || ['park', 'forest', 'cemetery'].includes(lc)) {
      const isWater = lc === 'water'
      const half = isWater ? CORRIDOR_WATER_HALF_M : CORRIDOR_GREEN_HALF_M
      const area = ringsArea(f.rings)
      if (area < (isWater ? WATER_MIN_M2 : GREEN_MIN_M2)) continue
      const rings = f.rings.map((r) => toTrack(openRing(r)))
      const outerIdx = rings.reduce((bi, r, i) => (r.length > rings[bi].length ? i : bi), 0)
      const near = rings[outerIdx].some(([a, l]) => dist(a, l) <= half) || linePts.some((p) => pointIn(p, rings[outerIdx]))
      if (!near) continue
      const limit = isWater ? CORRIDOR_WATER_RADIUS_M : CORRIDOR_LINE_M
      const clipped = rings.map((r) => clipRingToCircle(r, limit)).filter((r) => r.length >= 3)
      if (!clipped.length) continue
      const enc = clipped.map((r) => simp([...r, r[0]], isWater ? 5 : 6).slice(0, -1).map(([a, l]) => [r1(a), r1(l)])).filter((r) => r.length >= 3)
      if (!enc.length) continue
      if (isWater) water.push({ id: f.id, n: t.name, local: enc })
      else {
        green.push({ id: f.id, cls: lc, local: [enc.reduce((x, y) => (y.length > x.length ? y : x))] })
      }
    }
  }
  return {
    id: st.id,
    ...(overtureMeta ? { source: overtureMeta.source, attribution: overtureMeta.attribution, license: overtureMeta.license, overtureRelease: overtureMeta.overtureRelease } : { attribution: real.attribution, license: real.license }),
    frame: real.frame,
    params: { lineM: CORRIDOR_LINE_M, buildingHalfM: CORRIDOR_BUILDING_HALF_M, majorRoadHalfM: CORRIDOR_MAJOR_ROAD_HALF_M, minorRoadHalfM: CORRIDOR_MINOR_ROAD_HALF_M, greenHalfM: CORRIDOR_GREEN_HALF_M, waterHalfM: CORRIDOR_WATER_HALF_M, waterRadiusM: CORRIDOR_WATER_RADIUS_M, tileM: CORRIDOR_TILE_M },
    buildings,
    tiles: [...tiles].map(([k, [count, foot]]) => [...k.split(',').map(Number), count, Math.round(foot)]),
    roads,
    water,
    green
  }
}

function pointIn([x, y], ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export async function writeCorridor(st, opts) {
  const c = await deriveCorridor(st, opts)
  const path = join(OSM_DIR, `${st.id}.corridor.json.gz`)
  writeFileSync(path, gzipSync(JSON.stringify(c)))
  return { id: st.id, buildings: c.buildings.length, tiles: c.tiles.length, roads: c.roads.length, water: c.water.length, green: c.green.length, path }
}
