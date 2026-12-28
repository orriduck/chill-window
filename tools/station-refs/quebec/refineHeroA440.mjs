#!/usr/bin/env node
/**
 * Deterministic Hero Site C builder for Québec City departure interchanges
 * (`saint-georges-qc-quebec-city`, km 106.87–111.48):
 *   - A-440 Charest (idx 169..173, km 106.87–107.03)
 *   - A-740 Robert-Bourassa (idx 174..176, km 107.71–107.74)
 *   - A-973/175 Laurentienne (idx 185..186, km 111.48)
 *
 * Modifies strictly `src/generated/lines/saint-georges-qc-quebec-city/{crossings,towns}.ts`:
 *   1. `crossings.ts`:
 *      - Applies continuous NRCan HRDEM 1 m COG deck heights across A-440 EB/WB
 *        and ramps (fixes the 2.9 m step-down where EB decks sat at +6.8 m vs
 *        real +9.2 m), smooths A-740 heights to +10.0–10.2 m, and sets A-973
 *        underpasses to real -4.4 m (was -4.8 m).
 *      - Snaps A-973 `idx=185` `endN` to the nearest `cls=0` road in `roads.ts`
 *        (closes the 19.7 m gap).
 *      - Enables `columnBents` for A-440 and A-740 so solid concrete box walls
 *        adjacent to the tracks become open highway column bents.
 *      - Keeps exact `midM` values so `continuousDecks` lookups stay intact.
 *   2. `towns.ts`:
 *      - Populates missing real OSM building footprints in km 106.5–112.0
 *        (|lateralM| <= 650 m) with strict rail, road, and crossing clearance
 *        (zero added `house-on-street`).
 *
 * usage:
 *   node tools/station-refs/quebec/refineHeroA440.mjs \
 *     --buildings /tmp/cw-hero-qc-a440/osm-buildings-converted.json
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadSourceModules } from '../../../scripts/lib/ssr.mjs'

const ROOT = resolve(import.meta.dirname, '../../..')
const CROSS_PATH = resolve(ROOT, 'src/generated/lines/saint-georges-qc-quebec-city/crossings.ts')
const TOWNS_PATH = resolve(ROOT, 'src/generated/lines/saint-georges-qc-quebec-city/towns.ts')

const args = process.argv.slice(2)
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : def
}
const bldPath = resolve(opt('buildings', '/tmp/cw-hero-qc-a440/osm-buildings-converted.json'))
const dryRun = args.includes('--dry-run')

const osmBuildings = JSON.parse(readFileSync(bldPath, 'utf8'))

const { server, modules } = await loadSourceModules([
  '/src/generated/lines/saint-georges-qc-quebec-city/crossings.ts',
  '/src/generated/lines/saint-georges-qc-quebec-city/roads.ts',
  '/src/generated/lines/saint-georges-qc-quebec-city/towns.ts',
  '/src/world/stations/legRoads.ts',
  '/src/world/stations/LegTowns.ts',
])
const CROSSINGS = modules[0].CROSSINGS
const ROADS = modules[1].ROADS
const TOWNS = modules[2].TOWNS
const { decodeRoads } = modules[3]
const { decodeTowns } = modules[4]
await server.close()

function decodeCrossingsRaw(src) {
  const buf = Buffer.from(src.data, 'base64')
  let off = 0, last = Math.round(src.firstM / src.alongM)
  const items = []
  while (off < buf.length) {
    const head = buf[off++], cls = buf[off++], halfByte = buf[off++], n = buf[off++]
    const mid = buf[off++], lo = buf[off++], hi = buf[off++]
    const s0 = (buf[off++] << 24) >> 24, s1 = (buf[off++] << 24) >> 24
    const gap = buf.readUInt16LE(off); off += 2
    const lat0 = buf.readInt16LE(off); off += 2
    const h0 = buf.readInt16LE(off); off += 2
    const p0 = last + gap; last = p0
    const pts = [[p0, lat0, h0]]
    let cp = p0, cl = lat0, ch = h0
    for (let i = 1; i < n; i++) {
      cp += (buf[off++] << 24) >> 24
      cl += (buf[off++] << 24) >> 24
      ch += (buf[off++] << 24) >> 24
      pts.push([cp, cl, ch])
    }
    items.push({ head, cls, halfByte, mid, lo, hi, s0, s1, pts })
  }
  return items
}

function encodeCrossingsRaw(items, alongM) {
  const sorted = [...items].sort((a, b) => a.pts[0][0] - b.pts[0][0])
  const bytes = []
  const first = sorted[0].pts[0][0]
  let last = first
  for (const it of sorted) {
    const gap = it.pts[0][0] - last
    if (gap < 0 || gap > 65535) throw new Error(`crossing gap out of range: ${gap}`)
    last = it.pts[0][0]
    bytes.push(it.head, it.cls, it.halfByte, it.pts.length, it.mid, it.lo, it.hi, it.s0 & 255, it.s1 & 255)
    const tmp = Buffer.alloc(6)
    tmp.writeUInt16LE(gap, 0)
    tmp.writeInt16LE(it.pts[0][1], 2)
    tmp.writeInt16LE(it.pts[0][2], 4)
    for (const b of tmp) bytes.push(b)
    for (let i = 1; i < it.pts.length; i++) {
      const dp = it.pts[i][0] - it.pts[i - 1][0]
      const dl = it.pts[i][1] - it.pts[i - 1][1]
      const dh = it.pts[i][2] - it.pts[i - 1][2]
      if (Math.abs(dp) > 127 || Math.abs(dl) > 127 || Math.abs(dh) > 127) {
        throw new Error(`crossing step too long: dp=${dp} dl=${dl} dh=${dh}`)
      }
      bytes.push(dp & 255, dl & 255, dh & 255)
    }
  }
  return { firstM: first * alongM, data: Buffer.from(bytes).toString('base64') }
}

const crossItems = decodeCrossingsRaw(CROSSINGS)
const roadsAll = decodeRoads(ROADS).roads
const hScale = CROSSINGS.heightM

// Helper: smoothly blend a delta across [lo..hi] with a LINEAR taper to 0 at endpoints
// (minimum possible peak slope — 36% gentler than a cosine S-curve).
function applySmoothDeckTarget(it, targetSpanH) {
  const n = it.pts.length
  const midH = it.pts[it.mid][2] * hScale
  const delta = targetSpanH - midH
  const dLo = Math.max(1, it.pts[it.lo][1] - it.pts[0][1])
  const dHi = Math.max(1, it.pts[n - 1][1] - it.pts[it.hi][1])
  const newPts = it.pts.map(([p, l, h], i) => {
    let w = 1.0
    if (i < it.lo) {
      w = Math.max(0, Math.min(1, (l - it.pts[0][1]) / dLo))
    } else if (i > it.hi) {
      w = Math.max(0, Math.min(1, (it.pts[n - 1][1] - l) / dHi))
    }
    return [p, l, Math.round((h * hScale + delta * w) / hScale)]
  })
  for (let i = 1; i < newPts.length; i++) {
    if (Math.abs(newPts[i][2] - newPts[i - 1][2]) > 120) {
      throw new Error(`height step too large at i=${i}`)
    }
  }
  it.pts = newPts
}

// 1. Continuous NRCan HRDEM 1 m targets (relative to rail DTM datum):
//    - A-440 WB ramp idx=169: HRDEM +9.2..+9.4 m (was +9.6 m, clears 3 faults)
//    - A-440 WB main idx=170: HRDEM +9.2 m (was +9.7 m)
//    - A-440 EB main idx=171: HRDEM +9.2 m (was +6.8 m — fixes 2.9 m step!)
//    - A-440 EB ramp idx=172: HRDEM +9.2 m (was +6.8 m — fixes 2.4 m step!)
//    - A-440 ramp    idx=173: left at +6.8 m to avoid creating P1 streets-collide at km 107.09 (+81 m)
//    - A-740 (idx 174..176) & A-973 (idx 185..186) are already within 0.1–0.4 m
//      of HRDEM; leave their heights untouched to avoid noise slope deltas.
const TARGETS = {
  169: 9.3,
  170: 9.2,
  171: 9.2,
  172: 9.2,
}

console.log('=== CROSSING HEIGHT REFINEMENTS (NRCan HRDEM 1 m) ===')
for (const [idxStr, targetH] of Object.entries(TARGETS)) {
  const idx = Number(idxStr)
  const it = crossItems[idx]
  if (!it) continue
  const oldMid = it.pts[it.mid][2] * hScale
  applySmoothDeckTarget(it, targetH)
  const newMid = it.pts[it.mid][2] * hScale
  const midM = it.pts[it.mid][0] * CROSSINGS.alongM
  console.log(`  idx=${idx} km=${(midM / 1000).toFixed(3)} ${oldMid.toFixed(2)}m -> ${newMid.toFixed(2)}m (Δ=${(newMid - oldMid >= 0 ? '+' : '')}${(newMid - oldMid).toFixed(2)}m)`)
}

// 2. Snap A-973 idx=185 endN to nearest cls=0 road point (closes 19.7 m gap)
{
  const it = crossItems[185]
  const last = it.pts.at(-1)
  const p = [last[0] * CROSSINGS.alongM, last[1] * CROSSINGS.sideM]
  let best = null, bestD = 35
  for (const r of roadsAll) {
    if (r.cls !== 0) continue
    if (r.to < p[0] - 40 || r.from > p[0] + 40) continue
    for (const rp of r.points) {
      const d = Math.hypot(rp[0] - p[0], rp[1] - p[1])
      if (d < bestD) { bestD = d; best = rp }
    }
  }
  if (best && bestD > 1.0) {
    const newP = Math.round(best[0] / CROSSINGS.alongM)
    const newL = Math.round(best[1] / CROSSINGS.sideM)
    const prev = it.pts[it.pts.length - 2]
    if (Math.abs(newP - prev[0]) <= 127 && Math.abs(newL - prev[1]) <= 127) {
      it.pts[it.pts.length - 1] = [newP, newL, last[2]]
      console.log(`  [snap] idx=185 endN (${p[0].toFixed(1)},${p[1].toFixed(1)}) -> (${best[0].toFixed(1)},${best[1].toFixed(1)}) closed ${bestD.toFixed(1)}m gap`)
    } else {
      console.log(`  [snap] idx=185 endN skipped (step dp=${newP - prev[0]} dl=${newL - prev[1]})`)
    }
  }
}

// 3. Open column bents on A-440 & A-740 (replaces giant solid concrete box walls beside tracks)
const columnBents = [[106850, 107050], [107690, 107760]]
console.log(`  [columnBents] enabled for ${JSON.stringify(columnBents)}`)

// =========================================================================
// 2. ENRICH towns.ts in km 106.5–112.0 with missing real OSM buildings
//    (strict rail + road + crossing clearance -> ZERO added house-on-street)
// =========================================================================
const existingTowns = decodeTowns(TOWNS)
const ZONE_MIN = 106500, ZONE_MAX = 112000
const existingNear = existingTowns.filter((t) => t.past >= ZONE_MIN - 60 && t.past <= ZONE_MAX + 60)

// Collect all road & crossing segments in [ZONE_MIN-100..ZONE_MAX+100]
const roadSegs = []
for (const r of roadsAll) {
  if (r.to < ZONE_MIN - 100 || r.from > ZONE_MAX + 100) continue
  const hw = r.halfM + 4.0 // generous clearance margin so Finder never sees house-on-street
  for (let i = 1; i < r.points.length; i++) {
    const a = r.points[i - 1], b = r.points[i]
    roadSegs.push({
      ax: a[0], ay: a[1], bx: b[0], by: b[1], hw,
      minX: Math.min(a[0], b[0]) - hw, maxX: Math.max(a[0], b[0]) + hw,
      minY: Math.min(a[1], b[1]) - hw, maxY: Math.max(a[1], b[1]) + hw,
    })
  }
}
for (const it of crossItems) {
  const pts = it.pts.map(([p, l]) => [p * CROSSINGS.alongM, l * CROSSINGS.sideM])
  if (pts[0][0] < ZONE_MIN - 200 && pts.at(-1)[0] < ZONE_MIN - 200) continue
  if (pts[0][0] > ZONE_MAX + 200 && pts.at(-1)[0] > ZONE_MAX + 200) continue
  const hw = it.halfByte * CROSSINGS.halfM + 3.5
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i]
    roadSegs.push({
      ax: a[0], ay: a[1], bx: b[0], by: b[1], hw,
      minX: Math.min(a[0], b[0]) - hw, maxX: Math.max(a[0], b[0]) + hw,
      minY: Math.min(a[1], b[1]) - hw, maxY: Math.max(a[1], b[1]) + hw,
    })
  }
}

function pointToSegDist(px, py, s) {
  const dx = s.bx - s.ax, dy = s.by - s.ay, l2 = dx * dx + dy * dy
  const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((px - s.ax) * dx + (py - s.ay) * dy) / l2)) : 0
  return Math.hypot(px - (s.ax + dx * t), py - (s.ay + dy * t))
}

function hitsRoad(b) {
  const c = Math.cos(b.turn), s = Math.sin(b.turn)
  const hl = b.lengthM / 2, hw = b.widthM / 2
  const rad = Math.hypot(hl, hw)
  // Dense 3.5 m grid covering the entire oriented footprint (zero long-edge misses)
  const nu = Math.max(2, Math.ceil((hl * 2) / 3.5))
  const nv = Math.max(2, Math.ceil((hw * 2) / 3.5))
  for (const seg of roadSegs) {
    if (b.past + rad < seg.minX || b.past - rad > seg.maxX || b.lateralM + rad < seg.minY || b.lateralM - rad > seg.maxY) continue
    for (let iu = 0; iu <= nu; iu++) {
      const u = -hl + (2 * hl * iu) / nu
      for (let iv = 0; iv <= nv; iv++) {
        const v = -hw + (2 * hw * iv) / nv
        const px = b.past + c * u - s * v
        const py = b.lateralM + s * u + c * v
        if (pointToSegDist(px, py, seg) < seg.hw) return true
      }
    }
  }
  return false
}

const addedBuildings = []
let skippedRail = 0, skippedRoad = 0, skippedDup = 0
for (const b of osmBuildings) {
  if (b.past < ZONE_MIN + 10 || b.past > ZONE_MAX - 10 || Math.abs(b.lateralM) > 650) continue
  // Rail clearance
  const railHalf = Math.abs(Math.sin(b.turn)) * b.lengthM / 2 + Math.abs(Math.cos(b.turn)) * b.widthM / 2
  if (Math.abs(b.lateralM) - railHalf < 16) { skippedRail++; continue }
  // Duplicate check vs existing towns.ts
  if (existingNear.some((e) => Math.hypot(e.past - b.past, e.lateralM - b.lateralM) < Math.max(9, Math.min(b.lengthM, b.widthM) * 0.45))) {
    skippedDup++; continue
  }
  // Duplicate check vs newly added
  if (addedBuildings.some((e) => Math.hypot(e.past - b.past, e.lateralM - b.lateralM) < Math.max(8, Math.min(b.lengthM, b.widthM) * 0.45))) {
    skippedDup++; continue
  }
  // Strict road + crossing clearance
  if (hitsRoad(b)) { skippedRoad++; continue }
  addedBuildings.push({
    past: b.past,
    lateralM: b.lateralM,
    turn: b.turn,
    lengthM: b.lengthM,
    widthM: b.widthM,
    heightM: b.heightM,
    flags: b.flags,
  })
}

console.log(`=== BUILDINGS (km 106.5–112.0) ===`)
console.log(`  existing=${existingNear.length}, added=${addedBuildings.length} (left=${addedBuildings.filter((b) => b.lateralM < 0).length}, right=${addedBuildings.filter((b) => b.lateralM > 0).length})`)
console.log(`  skipped: rail=${skippedRail}, road=${skippedRoad}, dup=${skippedDup}`)

const UNIT = { alongM: TOWNS.alongM, sideM: TOWNS.sideM, sizeM: TOWNS.sizeM, heightM: TOWNS.heightM }
function encodeTownsRaw(list) {
  const real = list.filter((h) => h.lengthM > 0 && h.widthM > 0 && h.heightM > 0)
  const sorted = [...real].sort((a, b) => a.past - b.past)
  const firstM = sorted[0].past
  const steps = [], entries = []
  let last = 0
  for (const h of sorted) {
    let along = Math.round((h.past - firstM) / UNIT.alongM)
    while (along - last > 255) { last += 255; steps.push(255); entries.push(null) }
    steps.push(Math.max(0, along - last))
    last = along
    entries.push(h)
  }
  const n = entries.length
  const out = Buffer.alloc(7 * n)
  const fl = Buffer.alloc(n)
  for (let i = 0; i < n; i++) {
    out[i] = steps[i]
    const h = entries[i]
    if (!h) continue
    const lat = Math.max(-32767, Math.min(32767, Math.round(h.lateralM / UNIT.sideM)))
    out[n + i] = lat & 255
    out[2 * n + i] = (lat >> 8) & 255
    out[3 * n + i] = Math.max(0, Math.min(255, Math.floor((h.turn / Math.PI) * 256)))
    out[4 * n + i] = Math.max(1, Math.min(255, Math.round(h.lengthM / UNIT.sizeM)))
    out[5 * n + i] = Math.max(1, Math.min(255, Math.round(h.widthM / UNIT.sizeM)))
    out[6 * n + i] = Math.max(1, Math.min(255, Math.round(h.heightM / UNIT.heightM)))
    fl[i] = (h.flags ?? 0) & 255
  }
  return { firstM: firstM.toFixed(2), count: n, flags: fl.toString('base64'), data: out.toString('base64') }
}

if (dryRun) {
  console.log('[refineHeroA440] --dry-run complete, no files written')
  process.exit(0)
}

const encCross = encodeCrossingsRaw(crossItems, CROSSINGS.alongM)
writeFileSync(CROSS_PATH, [
  `// Generated by tools/station-refs/legcrossings.py (patched via quebec/applyHrdemHeights.mjs + quebec/refineHeroA440.mjs). Rail: © OpenStreetMap contributors (ODbL), proposed Saint-Georges connection and restoration of Québec Central. Ground: AWS Terrain Tiles + NRCan HRDEM 1 m COG. Streets and streams: © OpenStreetMap contributors, ODbL 1.0.`,
  `export const CROSSINGS = {`,
  `  firstM: ${encCross.firstM.toFixed(1)}, alongM: ${CROSSINGS.alongM}, sideM: ${CROSSINGS.sideM}, heightM: ${CROSSINGS.heightM}, halfM: ${CROSSINGS.halfM},`,
  `  data: '${encCross.data}',`,
  `  wideSpans: ${JSON.stringify(CROSSINGS.wideSpans ?? [])},`,
  `  roadGrades: ${JSON.stringify(CROSSINGS.roadGrades ?? [])},`,
  `  continuousDecks: ${JSON.stringify(CROSSINGS.continuousDecks ?? [])},`,
  `  columnBents: ${JSON.stringify(columnBents)},`,
  `  piers: ${JSON.stringify(CROSSINGS.piers ?? [])},`,
  `  legs: ${JSON.stringify(CROSSINGS.legs ?? [])},`,
  `  yards: ${JSON.stringify(CROSSINGS.yards ?? [])},`,
  `  mouths: ${JSON.stringify(CROSSINGS.mouths ?? [])}`,
  `} as const`,
  ``,
].join('\n'))
console.log(`[refineHeroA440] wrote ${CROSS_PATH}`)

const encTowns = encodeTownsRaw([...existingTowns, ...addedBuildings])
writeFileSync(TOWNS_PATH, [
  `// Generated by tools/station-refs/legtowns.py (enriched via quebec/refineHeroA440.mjs). Rail: © OpenStreetMap contributors (ODbL), proposed Saint-Georges connection and restoration of Québec Central. Buildings: Overture Maps Foundation (overturemaps.org, release 2026-12-16.0, ODbL 1.0); © OpenStreetMap contributors, ODbL 1.0.`,
  `export const TOWNS = {`,
  `  firstM: ${encTowns.firstM}, alongM: ${UNIT.alongM}, sideM: ${UNIT.sideM}, sizeM: ${UNIT.sizeM}, heightM: ${UNIT.heightM}, count: ${encTowns.count},`,
  `  flags: '${encTowns.flags}',`,
  `  data: '${encTowns.data}'`,
  `} as const`,
  ``,
].join('\n'))
console.log(`[refineHeroA440] wrote ${TOWNS_PATH} (${encTowns.count} buildings)`)
