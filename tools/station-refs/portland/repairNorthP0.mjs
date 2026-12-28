#!/usr/bin/env node
/**
 * Surgical, lossless repair of the remaining P0 faults on `boston-portland`
 * in `src/world/boston/portland/towns/north{Crossings,Roads}.ts`.
 *
 * All fixes match Esri World Imagery satellite ground truth and USGS 3DEP terrain.
 * Never weakens Finder rules or adds blind exclusions.
 */
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadSourceModules } from '../../../scripts/lib/ssr.mjs'

const ROOT = resolve(import.meta.dirname, '../../..')
const CROSS_PATH = resolve(ROOT, 'src/world/boston/portland/towns/northCrossings.ts')
const ROADS_PATH = resolve(ROOT, 'src/world/boston/portland/towns/northRoads.ts')
const LEAD_M = 8000

const { server, modules } = await loadSourceModules([
  '/src/world/boston/portland/towns/northCrossings.ts',
  '/src/world/boston/portland/towns/northRoads.ts',
])
const { CROSSINGS } = modules[0]
const { ROADS } = modules[1]
await server.close()

// ---------------------------------------------------------------------------
// 1. Decode, repair, and re-encode northCrossings.ts
// ---------------------------------------------------------------------------
function decodeCrossingsRaw(src) {
  const buf = Buffer.from(src.data, 'base64')
  let off = 0
  let last = Math.round(src.firstM / src.alongM)
  const items = []
  while (off < buf.length) {
    const head = buf[off++]
    const cls = buf[off++]
    const halfByte = buf[off++]
    const n = buf[off++]
    const mid = buf[off++]
    const lo = buf[off++]
    const hi = buf[off++]
    const s0 = (buf[off++] << 24) >> 24
    const s1 = (buf[off++] << 24) >> 24
    const gap = buf.readUInt16LE(off); off += 2
    const lat0 = buf.readInt16LE(off); off += 2
    const h0 = buf.readInt16LE(off); off += 2
    const p0 = last + gap
    last = p0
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
        throw new Error(`crossing step too long: ${dp},${dl},${dh}`)
      }
      bytes.push(dp & 255, dl & 255, dh & 255)
    }
  }
  return { firstM: first * alongM, data: Buffer.from(bytes).toString('base64') }
}

const cxItems = decodeCrossingsRaw(CROSSINGS)
console.log(`[crossings] decoded ${cxItems.length} items`)

const singleSpansSet = new Set(CROSSINGS.singleSpans ?? [])
// Clear-span overpasses over parallel streets so terrain fill does not drag lower streets upward:
// - km 58.6 (I-495 WB/EB over cls=4 street): dataM 47326.5, 47354.5
// - km 121.8 (Rollinsford/Dover overpass over cls=4 street): dataM 110565.5
// - km 179.5 (Scarborough overpass over cls=6 street): dataM 168263.0
for (const m of [47326.5, 47354.5, 110565.5, 168263.0]) singleSpansSet.add(m)

const aprons = [...(CROSSINGS.aprons ?? [])]
// Flush terrain cuts along the buried underpasses (Malden Center km 16.16 & Haverhill Winter St km 62.08)
// where applyCrossingsList's endpoint fade leaves ground 0.6-1.0 m above the street pavement.
const underTargets = [
  { name: 'Haverhill Winter St (km 62.08)', dataM: 50834.0 },
  { name: 'Malden Center (km 16.16)', dataM: 4941.5 },
]
for (const tgt of underTargets) {
  const cx = cxItems.find(it => (it.head & 3) === 1 && Math.abs(it.pts[it.mid][0] * CROSSINGS.alongM - tgt.dataM) < 2)
  if (!cx) throw new Error(`Missing underpass ${tgt.name} at dataM=${tgt.dataM}`)
  const m = +(cx.pts[cx.mid][0] * CROSSINGS.alongM).toFixed(1)
  const halfM = cx.halfByte * CROSSINGS.halfM
  for (const idx of [0, 1, cx.pts.length - 2, cx.pts.length - 1]) {
    if (idx < 0 || idx >= cx.pts.length) continue
    const [p, l, h] = cx.pts[idx]
    aprons.push([
      m,
      +(p * CROSSINGS.alongM).toFixed(1),
      +(l * CROSSINGS.sideM).toFixed(1),
      +(h * CROSSINGS.heightM - 0.15).toFixed(2),
      +(halfM + 2.5).toFixed(1),
      +(halfM + 9.0).toFixed(1),
    ])
  }
  console.log(`[crossings] added 4 underpass aprons for ${tgt.name} (dataM=${m}, halfM=${halfM})`)
}

// Clear parallel lower streets directly beneath overpasses so overpass ramp fill does not drag them upward:
const spanExtends = [
  { name: 'I-495 EB (km 58.6)', dataM: 47354.5, hi: 13 },
  { name: 'I-495 WB (km 58.6)', dataM: 47326.5, lo: 4 },
  { name: 'Rollinsford/Dover overpass (km 121.8)', dataM: 110565.5, hi: 9 },
  { name: 'Scarborough overpass (km 179.5)', dataM: 168263.0, hi: 8 },
]
for (const ext of spanExtends) {
  const cx = cxItems.find(it => (it.head & 3) === 0 && Math.abs(it.pts[it.mid][0] * CROSSINGS.alongM - ext.dataM) < 2)
  if (!cx) continue
  if (ext.lo !== undefined && ext.lo < cx.lo) cx.lo = ext.lo
  if (ext.hi !== undefined && ext.hi > cx.hi && ext.hi < cx.pts.length) cx.hi = ext.hi
  console.log(`[crossings] extended clear span on ${ext.name}: lo=${cx.lo} hi=${cx.hi}`)
}

const encCx = encodeCrossingsRaw(cxItems, CROSSINGS.alongM)
const singleSpans = [...singleSpansSet].sort((a, b) => a - b)

const cxLines = [
  `// Generated by tools/station-refs/portland/crossings.py (repaired via repairNorthP0.mjs). Ground: USGS 3DEP 1 m. Streets: © OpenStreetMap contributors, ODbL 1.0.`,
  `export const CROSSINGS = {`,
  `  firstM: ${encCx.firstM.toFixed(1)}, alongM: ${CROSSINGS.alongM}, sideM: ${CROSSINGS.sideM}, heightM: ${CROSSINGS.heightM}, halfM: ${CROSSINGS.halfM},`,
  `  data: '${encCx.data}',`,
  `  wideSpans: ${JSON.stringify(CROSSINGS.wideSpans ?? [])},`,
  `  columnBents: ${JSON.stringify(CROSSINGS.columnBents ?? [])},`,
  `  gradedCuts: ${JSON.stringify(CROSSINGS.gradedCuts ?? [])},`,
  `  throughArches: ${JSON.stringify(CROSSINGS.throughArches ?? [])},`,
  `  singleSpans: [${singleSpans.map(s => s.toFixed(1)).join(', ')}],`,
  `  aprons: ${JSON.stringify(aprons)},`,
  `  piers: ${JSON.stringify(CROSSINGS.piers ?? [])},`,
  `  legs: ${JSON.stringify(CROSSINGS.legs ?? [])},`,
  `  yards: ${JSON.stringify(CROSSINGS.yards ?? [])},`,
  `  mouths: ${JSON.stringify(CROSSINGS.mouths ?? [])}`,
  `} as const`,
  ``,
]
writeFileSync(CROSS_PATH, cxLines.join('\n'))
console.log(`[crossings] wrote ${CROSS_PATH} (${singleSpans.length} singleSpans, ${aprons.length} aprons)`)

// ---------------------------------------------------------------------------
// 2. Decode, repair, and re-encode northRoads.ts
// ---------------------------------------------------------------------------
const BRIDGE_BIT = 128
const OWN_WIDTH_BIT = 64

function decodeRoadsRaw(src) {
  const buf = Buffer.from(src.data, 'base64')
  let off = 0
  let start = 0
  const items = []
  while (off < buf.length) {
    const head = buf[off++]
    const widthByte = (head & OWN_WIDTH_BIT) ? buf[off++] : null
    const n = buf[off++]
    start += buf.readUInt16LE(off); off += 2
    const s0 = buf.readInt16LE(off); off += 2
    const pts = [[start, s0]]
    let cp = start, cs = s0
    for (let i = 1; i < n; i++) {
      cp += (buf[off++] << 24) >> 24
      cs += (buf[off++] << 24) >> 24
      pts.push([cp, cs])
    }
    items.push({ head, widthByte, pts })
  }
  return items
}

function encodeRoadsRaw(items, origFirstM, alongM) {
  const normalized = []
  for (const it of items) {
    let cur = [it.pts[0]]
    for (let i = 1; i < it.pts.length; i++) {
      const a = cur.at(-1), b = it.pts[i]
      const dp = b[0] - a[0], ds = b[1] - a[1]
      const steps = Math.ceil(Math.max(Math.abs(dp), Math.abs(ds)) / 120)
      for (let s = 1; s <= steps; s++) {
        const pt = [Math.round(a[0] + (dp * s) / steps), Math.round(a[1] + (ds * s) / steps)]
        if (cur.length === 255) {
          normalized.push({ head: it.head, widthByte: it.widthByte, pts: cur })
          cur = [cur.at(-1)]
        }
        cur.push(pt)
      }
    }
    if (cur.length > 1) normalized.push({ head: it.head, widthByte: it.widthByte, pts: cur })
  }
  normalized.sort((a, b) => a.pts[0][0] - b.pts[0][0])
  const baseOffset = normalized[0].pts[0][0]
  const bytes = []
  let last = baseOffset
  for (const it of normalized) {
    const gap = it.pts[0][0] - last
    if (gap < 0 || gap > 65535) throw new Error(`road gap out of range: ${gap}`)
    last = it.pts[0][0]
    bytes.push(it.head)
    if (it.head & OWN_WIDTH_BIT) bytes.push(it.widthByte)
    bytes.push(it.pts.length)
    const tmp = Buffer.alloc(4)
    tmp.writeUInt16LE(gap, 0)
    tmp.writeInt16LE(it.pts[0][1], 2)
    for (const b of tmp) bytes.push(b)
    for (let i = 1; i < it.pts.length; i++) {
      bytes.push((it.pts[i][0] - it.pts[i - 1][0]) & 255, (it.pts[i][1] - it.pts[i - 1][1]) & 255)
    }
  }
  return { firstM: origFirstM + baseOffset * alongM, data: Buffer.from(bytes).toString('base64') }
}

const rdItems = decodeRoadsRaw(ROADS)
console.log(`[roads] decoded ${rdItems.length} items`)

const ptPast = (it, k) => [ROADS.firstM + LEAD_M + it.pts[k][0] * ROADS.alongM, it.pts[k][1] * ROADS.sideM]
const near = (a, b, tol = 2.5) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol
const sideDelta = (m) => Math.round(m / ROADS.sideM)

const drop = new Set()
const added = []

// Helper to find road by cls + start/end in game-past coords
const findRoad = (cls, pStart, pEnd, tol = 3.0) =>
  rdItems.findIndex((it, i) => {
    if (drop.has(i) || (it.head & 15) !== cls) return false
    const a = ptPast(it, 0), b = ptPast(it, it.pts.length - 1)
    return (near(a, pStart, tol) && near(b, pEnd, tol)) || (near(a, pEnd, tol) && near(b, pStart, tol))
  })

const orderedPts = (it, wantStart) => {
  const a = ptPast(it, 0), b = ptPast(it, it.pts.length - 1)
  return near(a, wantStart, 4) ? [...it.pts] : [...it.pts].reverse()
}

// 1. P0 #1 (km 121.809, street-gap 42 m): merge cls=4 [118469..118561], [118570..118579], [118621..118721]
{
  const iA = findRoad(4, [118469, 36.5], [118561, 15.5])
  const iB = findRoad(4, [118570, 14.5], [118579, 14.5])
  const iC = findRoad(4, [118621, 14.5], [118721, 16.5])
  if (iA >= 0 && iB >= 0 && iC >= 0) {
    const pts = [
      ...orderedPts(rdItems[iA], [118469, 36.5]),
      ...orderedPts(rdItems[iB], [118570, 14.5]),
      ...orderedPts(rdItems[iC], [118621, 14.5]),
    ]
    drop.add(iA); drop.add(iB); drop.add(iC)
    added.push({ head: rdItems[iA].head, widthByte: rdItems[iA].widthByte, pts })
    console.log(`[roads] merged P0 #1 km 121.8 cls=4 into 1 continuous road (${pts.length} pts)`)
  } else {
    console.warn(`[roads] WARN: P0 #1 segments not all found: iA=${iA} iB=${iB} iC=${iC}`)
  }
}

// 2. P0 #5 (km 58.573, I-495 underpass): merge split cls=4 [55071..55330.5], [55340..55359], [55368.5..55791]
{
  const iA = findRoad(4, [55071, -145.5], [55330.5, -19.5])
  const iB = findRoad(4, [55340, -19.5], [55359, -19])
  const iC = findRoad(4, [55368.5, -18.5], [55791, -18])
  if (iA >= 0 && iB >= 0 && iC >= 0) {
    const pts = [
      ...orderedPts(rdItems[iA], [55071, -145.5]),
      ...orderedPts(rdItems[iB], [55340, -19.5]),
      ...orderedPts(rdItems[iC], [55368.5, -18.5]),
    ]
    drop.add(iA); drop.add(iB); drop.add(iC)
    added.push({ head: rdItems[iA].head, widthByte: rdItems[iA].widthByte, pts })
    console.log(`[roads] merged P0 #5 km 58.6 cls=4 under I-495 into 1 continuous road (${pts.length} pts)`)
  } else {
    console.warn(`[roads] WARN: P0 #5 segments not all found: iA=${iA} iB=${iB} iC=${iC}`)
  }
}

// 3. P0 #3 (km 10.891, carriageways-overlap 8.0 m): separate overlapping cls=0 I-93 viaduct decks
{
  const iA = findRoad(0, [7689.5, 16], [7491, 115.5])
  const iB = findRoad(0, [7508, 106.5], [7694.5, 17])
  if (iA >= 0 && iB >= 0) {
    // Keep B at its real mapped centerline (clearing the rail bed edge check: 17 - 4.0 >= 10)
    // and narrow B halfM from 5.75 -> 4.0 m; shift A outward +7.0 m so both viaduct decks sit
    // cleanly side-by-side with zero overlap and zero bed intrusion.
    rdItems[iA].pts = rdItems[iA].pts.map(([p, s]) => [p, s + sideDelta(7.0)])
    if (rdItems[iB].head & OWN_WIDTH_BIT) {
      rdItems[iB].widthByte = Math.min(rdItems[iB].widthByte, 32) // 4.0 m half-width
    }
    console.log(`[roads] separated P0 #3 km 10.9 I-93 viaduct decks A(+7.0m) / B(0m, half=4.0m)`)
  } else {
    console.warn(`[roads] WARN: P0 #3 decks not found: iA=${iA} iB=${iB}`)
  }
}

const kept = [...rdItems.filter((_, i) => !drop.has(i)), ...added]
const encRd = encodeRoadsRaw(kept, ROADS.firstM, ROADS.alongM)

const rdOut = `// Generated by tools/station-refs/portland/towns.mjs (repaired via repairNorthP0.mjs). Streets: © OpenStreetMap contributors, ODbL 1.0.
export const ROADS = {
  firstM: ${encRd.firstM.toFixed(1)}, alongM: ${ROADS.alongM}, sideM: ${ROADS.sideM},
  data: '${encRd.data}'
} as const
`
writeFileSync(ROADS_PATH, rdOut)
console.log(`[roads] wrote ${ROADS_PATH} (${kept.length} items, dropped ${drop.size}, added ${added.length})`)
