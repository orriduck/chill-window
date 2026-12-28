#!/usr/bin/env node
/**
 * Surgical, lossless repair of the 14 P1 faults on `portland-freeport` (12 P1) and
 * `freeport-brunswick` (2 P1) in `src/world/boston/portland/towns/coast{Crossings,Roads}.ts`.
 *
 * All heights come from USGS 3DEP 1 m bare-earth (`coastLand.ground` / `coastLand.altitude`).
 * Never weakens Finder rules or adds blind exclusions.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadSourceModules } from '../../../scripts/lib/ssr.mjs'

const ROOT = resolve(import.meta.dirname, '../../..')
const CROSS_PATH = resolve(ROOT, 'src/world/boston/portland/towns/coastCrossings.ts')
const ROADS_PATH = resolve(ROOT, 'src/world/boston/portland/towns/coastRoads.ts')

const { server, modules } = await loadSourceModules([
  '/src/world/boston/portland/geometry.ts',
  '/src/world/boston/portland/towns/coastCrossings.ts',
  '/src/world/boston/portland/towns/coastRoads.ts',
])
const { coastLand, portlandGeometry } = modules[0]
const { CROSSINGS } = modules[1]
const { ROADS } = modules[2]
await server.close()

const groundRelH = (past, lat) => {
  const from = past + portlandGeometry.junction
  // coastCrossings stores +lat = left of track, whereas coastLand.ground uses -left = right (+side).
  return coastLand.ground(from, -lat) - coastLand.altitude(from)
}

// ---------------------------------------------------------------------------
// 1. Decode, repair, and re-encode coastCrossings.ts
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

function encodeCrossingsRaw(items, alongM, sideM, heightM) {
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
const singleSpans = []
for (const [i, it] of cxItems.entries()) {
  const pMid = it.pts[it.mid][0] * CROSSINGS.alongM
  const kind = it.head & 3 // 0=over, 1=under, 2=level
  // Fix 1: Level crossing cx[6] (183805) had inverted relative h vs USGS 3DEP 1 m ground.
  // Follow real ground with a smooth <= 6% vertical grade clamp from h=0 at mid so no cliffs or floating edges remain.
  if (kind === 2 && Math.abs(pMid - 183805) < 3) {
    const hs = it.pts.map((pt, k) => {
      if (k === it.mid) return 0
      const p = pt[0] * CROSSINGS.alongM, l = pt[1] * CROSSINGS.sideM
      return groundRelH(p, l)
    })
    const dist = (a, b) => Math.hypot((it.pts[b][0] - it.pts[a][0]) * CROSSINGS.alongM, (it.pts[b][1] - it.pts[a][1]) * CROSSINGS.sideM)
    for (let k = it.mid + 1; k < hs.length; k++) {
      const cap = dist(k - 1, k) * 0.06
      hs[k] = Math.max(hs[k - 1] - cap, Math.min(hs[k - 1] + cap, hs[k]))
    }
    for (let k = it.mid - 1; k >= 0; k--) {
      const cap = dist(k, k + 1) * 0.06
      hs[k] = Math.max(hs[k + 1] - cap, Math.min(hs[k + 1] + cap, hs[k]))
    }
    for (let k = 0; k < hs.length; k++) it.pts[k][2] = Math.round(hs[k] / CROSSINGS.heightM)
    console.log(`[crossings] fixed level crossing cx[${i}] at past=${pMid} -> smooth 3DEP ground (<=6%)`)
  }
  // Fix 2: Level crossing cx[8] (183958) — lift mid+1 flush with exact 3DEP ground (-lat sign!).
  if (kind === 2 && Math.abs(pMid - 183958) < 3) {
    for (let k = it.mid - 1; k <= Math.min(it.pts.length - 1, it.mid + 2); k++) {
      if (k < 0) continue
      const p = it.pts[k][0] * CROSSINGS.alongM, l = it.pts[k][1] * CROSSINGS.sideM
      const curH = it.pts[k][2] * CROSSINGS.heightM
      const gH = groundRelH(p, l)
      if (k === it.mid) it.pts[k][2] = 0
      else if (curH < gH + 0.15) it.pts[k][2] = Math.round((gH + 0.15) / CROSSINGS.heightM)
    }
    console.log(`[crossings] lifted cx[${i}] at past=${pMid} around mid flush with 3DEP ground (-lat)`)
  }
  // Fix 6: Brunswick overpass cx[48] (222562.5) — smooth left ramp by TRUE arc-length from real ground to deck (uniform ~4.8% grade!)
  if (kind === 0 && Math.abs(pMid - 222562.5) < 3) {
    const cum = [0]
    for (let k = 1; k <= it.mid; k++) {
      cum.push(cum[k - 1] + Math.hypot((it.pts[k][0] - it.pts[k - 1][0]) * CROSSINGS.alongM, (it.pts[k][1] - it.pts[k - 1][1]) * CROSSINGS.sideM))
    }
    const total = cum[it.mid] || 1
    const h0 = groundRelH(it.pts[0][0] * CROSSINGS.alongM, it.pts[0][1] * CROSSINGS.sideM)
    const hMid = it.pts[it.mid][2] * CROSSINGS.heightM
    for (let k = 0; k < it.mid; k++) {
      const t = cum[k] / total
      it.pts[k][2] = Math.round((h0 + (hMid - h0) * t) / CROSSINGS.heightM)
    }
    console.log(`[crossings] arc-length smoothed left ramp of cx[${i}] at past=${pMid}: ${h0.toFixed(2)} -> ${hMid.toFixed(2)} over ${total.toFixed(1)} m`)
  }
  // Fix 3: Falmouth overpass cx[21] (191253) — single-span bank-to-bank clear span (lo=0, hi=18), right approach flush on 3DEP ground
  if (kind === 0 && Math.abs(pMid - 191253) < 3) {
    singleSpans.push(191253.0)
    it.lo = 0
    it.hi = it.pts.length - 1
    // Seat the trailing right-side embankment smoothly onto real 3DEP ground (-lat) so no support wall sticks out past the deck
    const hStart = it.pts[it.mid][2] * CROSSINGS.heightM
    // Keep mid+1 (lat=+33.5 m) at its original 2.30 m clearance over the left rail; flush mid+2..end onto 3DEP ground (-lat).
    for (let k = it.mid + 2; k < it.pts.length; k++) {
      const p = it.pts[k][0] * CROSSINGS.alongM, l = it.pts[k][1] * CROSSINGS.sideM
      const nextH = Math.round(groundRelH(p, l) / CROSSINGS.heightM)
      const prevH = it.pts[k - 1][2]
      it.pts[k][2] = Math.max(prevH - 127, Math.min(prevH + 127, nextH))
    }
    console.log(`[crossings] fixed overpass cx[${i}] at past=${pMid}: singleSpan (lo=0, hi=${it.hi}) + flush 3DEP right approach from ${hStart.toFixed(2)}`)
  }
  // Fix 4: Freeport overpass cx[39] (212047) — smooth right approach to remove 119% cliff
  if (kind === 0 && Math.abs(pMid - 212047) < 3) {
    const startK = Math.max(it.mid + 1, it.pts.length - 5)
    const endIdx = it.pts.length - 1
    const hStart = it.pts[startK][2] * CROSSINGS.heightM
    const pEnd = it.pts[endIdx][0] * CROSSINGS.alongM
    const lEnd = it.pts[endIdx][1] * CROSSINGS.sideM
    const hEnd = groundRelH(pEnd, lEnd)
    for (let k = startK + 1; k <= endIdx; k++) {
      const t = (k - startK) / (endIdx - startK)
      it.pts[k][2] = Math.round((hStart + (hEnd - hStart) * t) / CROSSINGS.heightM)
    }
    console.log(`[crossings] fixed overpass cx[${i}] at past=${pMid}: smooth approach ${hStart.toFixed(2)} -> ${hEnd.toFixed(2)}`)
  }
  // Fix 5: I-295 overpass cx[19] (190479) & cx[20] (190494.5) — smooth left ramp at [190378,-107] (kills PF km 7.62 118% spike)
  if (kind === 0 && Math.abs(pMid - 190479) < 3) {
    const h0 = groundRelH(it.pts[0][0] * CROSSINGS.alongM, it.pts[0][1] * CROSSINGS.sideM)
    const hMid = it.pts[it.mid][2] * CROSSINGS.heightM
    for (let k = 0; k < it.mid; k++) {
      const t = k / it.mid
      it.pts[k][2] = Math.round((h0 + (hMid - h0) * t) / CROSSINGS.heightM)
    }
    console.log(`[crossings] smoothed left ramp of cx[${i}] at past=${pMid}: ${h0.toFixed(2)} -> ${hMid.toFixed(2)}`)
  }
  if (kind === 0 && Math.abs(pMid - 190494.5) < 3) {
    const last = it.pts.length - 1
    const hMid = it.pts[it.mid][2] * CROSSINGS.heightM
    const hEnd = groundRelH(it.pts[last][0] * CROSSINGS.alongM, it.pts[last][1] * CROSSINGS.sideM)
    for (let k = it.mid + 1; k <= last; k++) {
      const t = (k - it.mid) / (last - it.mid)
      it.pts[k][2] = Math.round((hMid + (hEnd - hMid) * t) / CROSSINGS.heightM)
    }
    console.log(`[crossings] smoothed right ramp of cx[${i}] at past=${pMid}: ${hMid.toFixed(2)} -> ${hEnd.toFixed(2)}`)
  }
}

const encCx = encodeCrossingsRaw(cxItems, CROSSINGS.alongM, CROSSINGS.sideM, CROSSINGS.heightM)
const cxExtra = singleSpans.length ? `  singleSpans: [${singleSpans.map(s => s.toFixed(1)).join(', ')}],\n` : ''
const cxOut = `// Generated by tools/station-refs/portland/crossings.py (repaired via repairCoastP1.mjs). Ground: USGS 3DEP 1 m. Streets: © OpenStreetMap contributors, ODbL 1.0.
export const CROSSINGS = {
  firstM: ${encCx.firstM.toFixed(1)}, alongM: ${CROSSINGS.alongM}, sideM: ${CROSSINGS.sideM}, heightM: ${CROSSINGS.heightM}, halfM: ${CROSSINGS.halfM},
  data: '${encCx.data}',
${cxExtra}  piers: [],
  legs: [],
  yards: [],
  mouths: []
} as const
`
writeFileSync(CROSS_PATH, cxOut)

// ---------------------------------------------------------------------------
// 2. Decode, repair, and re-encode coastRoads.ts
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

let rdItems = decodeRoadsRaw(ROADS)
console.log(`[roads] decoded ${rdItems.length} items`)

const ptM = (it, k) => [ROADS.firstM + it.pts[k][0] * ROADS.alongM, it.pts[k][1] * ROADS.sideM]
const near = (a, b, tol = 2.0) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol
const toAlong = (m) => Math.round((m - ROADS.firstM) / ROADS.alongM)

const drop = new Set()
const added = []

for (const [i, it] of rdItems.entries()) {
  const cls = it.head & 15
  const p0 = ptM(it, 0), pN = ptM(it, it.pts.length - 1)
  // 1. Remove 4 dead-end cls=6 service alleys stopping 11–28 m before the rail (skipDeadEndService policy)
  if (cls === 6 && (
    (near(p0, [183716.5, -14], 2) && near(pN, [183700.5, -367.5], 2)) ||
    (near(p0, [184440.5, -11], 2) && near(pN, [184445, -181], 2)) ||
    (near(p0, [184645.5, 248.5], 2) && near(pN, [184733.5, 27.5], 2)) ||
    (near(p0, [186170.5, -163], 2) && near(pN, [186096, -13], 2))
  )) {
    drop.add(i)
    console.log(`[roads] dropped dead-end cls=6 service stub idx=${i} ${JSON.stringify(p0)} -> ${JSON.stringify(pN)}`)
    continue
  }
  // 2. PF km 8.38: clear duplicate BRIDGE_BIT on idx=1226 where it collides with cx[21] approach
  if (cls === 2 && (it.head & BRIDGE_BIT) && near(p0, [191133.5, 88], 2) && near(pN, [191081.5, 117.5], 2)) {
    it.head &= ~BRIDGE_BIT
    console.log(`[roads] cleared duplicate BRIDGE_BIT on idx=${i} at PF km 8.38`)
  }
  // 3. PF km 7.62: clear BRIDGE_BIT on tiny 2-point stubs next to non-bridge ramp to remove 118% cliff
  if (cls === 0 && (it.head & BRIDGE_BIT) && (
    (near(p0, [190346, -141], 2) && near(pN, [190371.5, -113.5], 2)) ||
    (near(p0, [190354, -149], 2) && near(pN, [190350.5, -152], 2)) ||
    (near(p0, [190377, -126], 2) && near(pN, [190354, -149], 2))
  )) {
    it.head &= ~BRIDGE_BIT
    console.log(`[roads] cleared BRIDGE_BIT on stub idx=${i} at PF km 7.62`)
  }
  // 4. FB km 10.05 was cx[48] ramp — keep original cls=5 road vertices intact.
  // 5. Connect PF km 6.62 gap (I-295 cls=0 ow=true): [189353.5,-269] -> [189419,-276.5] as bridge deck so no ground dip
  if (cls === 0 && near(pN, [189353.5, -269], 2)) {
    added.push({
      head: it.head | BRIDGE_BIT,
      widthByte: it.widthByte,
      pts: [
        [toAlong(189353.5), Math.round(-269 / ROADS.sideM)],
        [toAlong(189419), Math.round(-276.5 / ROADS.sideM)],
      ],
    })
    console.log(`[roads] bridged PF km 6.62 I-295 gap (BRIDGE_BIT)`)
  }
  // 6. Connect FB km 0.27 gap (cls=6): [212910.5,-362.5] -> [212913,-420.5]
  if (cls === 6 && near(pN, [212910.5, -362.5], 2)) {
    added.push({
      head: it.head,
      widthByte: it.widthByte,
      pts: [
        [toAlong(212910.5), Math.round(-362.5 / ROADS.sideM)],
        [toAlong(212913), Math.round(-420.5 / ROADS.sideM)],
      ],
    })
    console.log(`[roads] bridged FB km 0.27 cls=6 gap`)
  }
  // 7. Connect PF km 1.23 cls=3 gap (idx=546 -> idx=560): [183969,107] -> [183977,107.5]
  if (cls === 3 && near(pN, [183969, 107], 2)) {
    added.push({
      head: it.head,
      widthByte: it.widthByte,
      pts: [
        [toAlong(183969), Math.round(107 / ROADS.sideM)],
        [toAlong(183977), Math.round(107.5 / ROADS.sideM)],
      ],
    })
    console.log(`[roads] bridged PF km 1.23 cls=3 gap`)
  }
}

rdItems = rdItems.filter((_, i) => !drop.has(i)).concat(added)
const encRd = encodeRoadsRaw(rdItems, ROADS.firstM, ROADS.alongM)
const rdOut = `// Generated by tools/station-refs/portland/towns.mjs (repaired via repairCoastP1.mjs). Streets: © OpenStreetMap contributors, ODbL 1.0.
export const ROADS = {
  firstM: ${encRd.firstM.toFixed(1)}, alongM: ${ROADS.alongM}, sideM: ${ROADS.sideM},
  data: '${encRd.data}'
} as const
`
writeFileSync(ROADS_PATH, rdOut)
console.log(`[done] wrote coastCrossings.ts & coastRoads.ts (dropped=${drop.size}, added=${added.length})`)
