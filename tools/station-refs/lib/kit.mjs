// Runtime station kit: the subset of osm/<id>.json and osm/<id>.massing.json.gz the scene draws, packed
// small. Written to public/stations/<id>.json and fetched only when the train nears the station.
// Format (v1), all positions in the track-local frame [along, left]:
//   a: ring A buildings  [heightDm, roof, colour (0xRRGGBB or -1), material, kind, x0, y0, x1, y1, ...] decimetres
//   b: ring B massing    [heightDm, x0, y0, ...] metres (Douglas-Peucker to RING_B_SIMPLIFY_M)
//   c: ring C tiles seen from the track [along, left, footprintM2, meanHdm, p90Hdm, maxHdm, count] (tile centre, metres)
//   d: ring D and far landmarks [along, left, heightM, footprintM2]
//   station: station building {h, pts (decimetres)}; canopies: [heightDm, x0, y0, ...] decimetres
//   roads: [class, bridge (0|1), x0, y0, ...] decimetres
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

export const KIT_VERSION = 1
export const ROOF_CODES = ['flat', 'gabled', 'hipped', 'quadruple_saltbox', 'mansard', 'gambrel', 'skillion', 'pyramidal', 'dome', 'round', 'onion', 'half-hipped']
export const MATERIAL_CODES = ['', 'plaster', 'brick', 'concrete', 'stone', 'sandstone', 'glass', 'mirror', 'metal', 'wood', 'timber_framing']
export const KIND_CODES = ['', 'commercial', 'office', 'retail', 'apartments', 'residential', 'house', 'church', 'school', 'hotel', 'train_station', 'roof', 'kiosk', 'industrial', 'public', 'civic', 'university', 'hospital', 'museum']
export const ROAD_CODES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'pedestrian', 'service', 'busway']

const NAMED_COLOURS = {
  white: 0xf2f0ea, grey: 0x9a9a96, gray: 0x9a9a96, lightgrey: 0xc4c3bf, darkgrey: 0x5f605e, beige: 0xd9cdb0, cream: 0xeee3c8,
  brown: 0x8a6448, red: 0xa8463a, yellow: 0xe0c878, black: 0x2c2c2c, blue: 0x6a7f9a, green: 0x6f8a62, sandstone: 0xc9b48a, orange: 0xd08848
}

function colourCode(v) {
  if (!v) return -1
  const s = String(v).trim().toLowerCase()
  if (/^#[0-9a-f]{6}$/.test(s)) return parseInt(s.slice(1), 16)
  if (/^#[0-9a-f]{3}$/.test(s)) return parseInt(s.slice(1).split('').map((c) => c + c).join(''), 16)
  return NAMED_COLOURS[s] ?? -1
}

const code = (list, v) => Math.max(0, list.indexOf(v ?? ''))
const dm = (v) => Math.round(v * 10)

function ringPts(ring, scale) {
  const pts = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring
  const out = []
  for (const [x, y] of pts) out.push(scale(x), scale(y))
  return out
}

function roadCode(cls) {
  const base = String(cls).replace(/_link$/, '')
  const i = ROAD_CODES.indexOf(base)
  return i >= 0 ? i : ROAD_CODES.indexOf('unclassified')
}

export const RING_B_SIMPLIFY_M = 4

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay
  const l2 = dx * dx + dy * dy
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0
  return Math.hypot(px - ax - t * dx, py - ay - t * dy)
}

function dpOpen(pts, i0, i1, tol, keep) {
  let worst = -1, at = -1
  for (let i = i0 + 1; i < i1; i++) {
    const d = segDist(pts[i * 2], pts[i * 2 + 1], pts[i0 * 2], pts[i0 * 2 + 1], pts[i1 * 2], pts[i1 * 2 + 1])
    if (d > worst) { worst = d; at = i }
  }
  if (worst > tol) {
    keep[at] = 1
    dpOpen(pts, i0, at, tol, keep)
    dpOpen(pts, at, i1, tol, keep)
  }
}

export function simplifyRing(pts, tol) {
  const n = pts.length / 2
  if (n <= 4) return pts
  let far = 0, best = -1
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(pts[i * 2] - pts[0], pts[i * 2 + 1] - pts[1])
    if (d > best) { best = d; far = i }
  }
  const loop = [...pts, pts[0], pts[1]]
  const keep = new Uint8Array(n + 1)
  keep[0] = keep[far] = keep[n] = 1
  dpOpen(loop, 0, far, tol, keep)
  dpOpen(loop, far, n, tol, keep)
  const out = []
  for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[i * 2], pts[i * 2 + 1])
  return out.length >= 6 ? out : pts
}

export function buildKit(osm, massing) {
  const a = []
  for (const b of osm.buildings ?? []) {
    const outer = b.local?.[0]
    if (!outer || outer.length < 4) continue
    const h = b.h ?? b.hEst ?? 8
    a.push([dm(h), code(ROOF_CODES, b.rs), colourCode(b.bc), code(MATERIAL_CODES, b.bm), code(KIND_CODES, b.b), ...ringPts(outer, dm)])
  }
  const bRows = []
  for (const row of massing?.rows ?? []) {
    const [h, , ...pts] = row
    if (pts.length < 6) continue
    bRows.push([dm(h), ...simplifyRing(pts, RING_B_SIMPLIFY_M)])
  }
  const tiles = osm.rings?.farTiles
  const c = []
  if (tiles) {
    const half = tiles.tileM / 2
    for (const [i, j, count, foot, meanH, p90H, maxH, seen] of tiles.rows) {
      if (!seen) continue
      c.push([i * tiles.tileM + half, j * tiles.tileM + half, Math.round(foot), dm(meanH), dm(p90H), dm(maxH), count])
    }
  }
  const d = []
  const seenIds = new Set()
  const pushD = (x) => {
    const h = x.h ?? x.hEst
    if (!h || !x.c || seenIds.has(x.id)) return
    seenIds.add(x.id)
    d.push([Math.round(x.c[0]), Math.round(x.c[1]), Math.round(h), Math.round(x.areaM2 ?? 0)])
  }
  for (const x of osm.rings?.D?.tall ?? []) pushD(x)
  for (const x of osm.rings?.D?.landmarks ?? []) pushD(x)
  for (const x of osm.rings?.farLandmarks ?? []) pushD(x)
  const sb = osm.station?.building
  const station = sb?.local?.[0] ? { h: Number(sb.tags?.height) || sb.hEst || 20, pts: ringPts(sb.local[0], dm) } : null
  const canopies = []
  for (const cn of osm.station?.canopies ?? []) {
    const outer = cn.local?.[0]
    if (!outer || outer.length < 4) continue
    canopies.push([dm(Number(cn.h) || 7), ...ringPts(outer, dm)])
  }
  const roads = []
  for (const r of osm.roads ?? []) {
    if (!r.local || r.local.length < 2) continue
    roads.push([roadCode(r.cls), r.bridge ? 1 : 0, ...r.local.flatMap(([x, y]) => [dm(x), dm(y)])])
  }
  return {
    v: KIT_VERSION,
    id: osm.id,
    name: osm.name,
    attribution: osm.attribution,
    license: osm.license,
    osmDataTimestamp: osm.osmDataTimestamp,
    travelBearingDeg: osm.frame.travelBearingDeg,
    platformSideInGame: osm.frame.platformSideInGame,
    tileM: tiles?.tileM ?? 250,
    station,
    canopies,
    a,
    b: bRows,
    c,
    d,
    roads,
    skyline: { far: osm.rings?.skyline?.far ?? [], outer: osm.rings?.skyline?.outer ?? [], terrain: osm.rings?.skyline?.terrain ?? [] }
  }
}

export function writeKit(id, osmDir, outDir) {
  const osm = JSON.parse(readFileSync(join(osmDir, `${id}.json`), 'utf8'))
  const mPath = join(osmDir, `${id}.massing.json.gz`)
  const massing = existsSync(mPath) ? JSON.parse(gunzipSync(readFileSync(mPath)).toString('utf8')) : null
  const kit = buildKit(osm, massing)
  mkdirSync(outDir, { recursive: true })
  const body = JSON.stringify(kit)
  writeFileSync(join(outDir, `${id}.json`), body + '\n')
  return { id, bytes: body.length + 1, a: kit.a.length, b: kit.b.length, c: kit.c.length, d: kit.d.length, roads: kit.roads.length, canopies: kit.canopies.length }
}
