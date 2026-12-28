#!/usr/bin/env node
/**
 * Deterministic, reproducible USGS 3DEP EPT LiDAR bridge-height patcher for
 * `new-haven-providence` (CT + RI NEC corridor, km 0–182.02).
 *
 * Reads a JSON report emitted by `tools/station-refs/lidarBridgeAudit.py` and
 * smoothly updates high-confidence overpasses & underpasses in
 * `src/generated/lines/new-haven-providence/crossings.ts`.
 *
 * Safety gates:
 *   - Only patches crossings with |delta_m| > 0.75 m.
 *   - c17: requires n_points >= 30 and iqr_m <= 1.5 m.
 *   - c1_masked: requires n_points >= 25 and iqr_m <= 1.2 m (rejects tree canopy).
 *   - Keeps overpasses >= OVER_MIN_M (6.75 m) and underpasses <= UNDER_MAX_M (-4.3 m).
 *   - Validates int8 height-step deltas on re-encoding.
 *
 * usage:
 *   node tools/station-refs/nec/applyNhvPvdLidarHeights.mjs --audit /tmp/cw-lidar-nhp-verify/audit-before.json --dry-run
 *   node tools/station-refs/nec/applyNhvPvdLidarHeights.mjs --audit /tmp/cw-lidar-nhp-verify/audit-before.json
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadSourceModules } from '../../../scripts/lib/ssr.mjs'

const ROOT = resolve(import.meta.dirname, '../../..')
const CROSS_PATH = resolve(ROOT, 'src/generated/lines/new-haven-providence/crossings.ts')

const args = process.argv.slice(2)
const auditIdx = args.indexOf('--audit')
if (auditIdx < 0 || !args[auditIdx + 1]) {
  console.error('usage: node applyNhvPvdLidarHeights.mjs --audit PATH [--dry-run] [--min-delta 0.75] [--skip 1,2]')
  process.exit(1)
}
const auditPath = resolve(args[auditIdx + 1])
const dryRun = args.includes('--dry-run')
const minDeltaIdx = args.indexOf('--min-delta')
const MIN_DELTA_M = minDeltaIdx >= 0 ? Number(args[minDeltaIdx + 1]) : 0.75
const OVER_MIN_M = 6.75
const UNDER_MAX_M = -4.3

// Crossings skipped to avoid false embankment/deck bare-earth reference heights
// (g_p50 sampled elevated highway approach or lower deck instead of rail bed)
// or un-graded adjacent road P0s (verified via runLeg.mjs new-haven-providence):
//   idx=15  (km 9.47):  g=[16.66..16.83], d50=16.44 (real=-0.31 m — flat hill/embankment)
//   idx=146 (km 155.66): g=[18.73,29.53,30.42], d50=29.86 (real vs p10 = +11.13 m ≈ game +11.50 m)
//   idx=164 (km 165.46): g=[9.63,18.20,18.71], d50=18.77 (real vs p10 = +9.14 m ≈ game +8.80 m)
//   idx=191 (km 177.67): g=[14.91,15.61,20.77], d50=24.30 (stacked viaduct deck contamination)
//   idx=193 (km 177.70): g=[19.40,21.70,21.84], d50=28.57 (g_p50 on lower deck; track at 14.9 m -> +13.7 m)
//   idx=9   (km 3.55):   taller pier hits lower cls=2 street at km 3.59 (support-in-street P1→P0)
//   idx=149 (km 157.02): raised c1_masked deck end hangs 5.5 m over un-graded approach (bridge-end-in-air P0)
const SKIP_IDX = new Set([9, 15, 146, 149, 164, 191, 193])
const skipIdxArg = args.indexOf('--skip')
if (skipIdxArg >= 0 && args[skipIdxArg + 1]) {
  for (const s of args[skipIdxArg + 1].split(',')) {
    if (s.trim()) SKIP_IDX.add(Number(s.trim()))
  }
}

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
        throw new Error(`crossing step too long: dp=${dp} dl=${dl} dh=${dh}`)
      }
      bytes.push(dp & 255, dl & 255, dh & 255)
    }
  }
  return { firstM: first * alongM, data: Buffer.from(bytes).toString('base64') }
}

const audit = JSON.parse(readFileSync(auditPath, 'utf8'))
const byIdx = new Map()
for (const r of audit.results) {
  if (r.idx === null || r.idx === undefined) continue
  byIdx.set(r.idx, r)
}

const { server, modules } = await loadSourceModules(['/src/generated/lines/new-haven-providence/crossings.ts'])
const { CROSSINGS } = modules[0]
await server.close()

const items = decodeCrossingsRaw(CROSSINGS)

function isHighConfidence(r) {
  if (r.real_height_m === null || r.delta_m === null) return false
  if (Math.abs(r.delta_m) <= MIN_DELTA_M) return false
  if (r.kind === 'over' && r.real_height_m < 5.0) return false
  if (r.kind === 'under' && r.real_height_m > -3.5) return false
  // Guard against lowering an overpass when bare-earth p50 sits above rail bed (p90 - p10 large)
  if (r.kind === 'over' && r.real_height_m < r.game_height_m) {
    const g = r.ground_m
    if (g && g.p90 !== null && g.p10 !== null && g.p90 - g.p10 > 4.0) return false
  }
  if (r.method === 'c17') return r.n_points >= 30 && (r.iqr_m ?? 99) <= 1.5
  if (r.method === 'c1_masked') return r.n_points >= 25 && (r.iqr_m ?? 99) <= 1.2
  return false
}

let patchedCount = 0
const patchedSummary = []
const byState = { CT: 0, RI: 0 }

for (let idx = 0; idx < items.length; idx++) {
  if (SKIP_IDX.has(idx)) continue
  const r = byIdx.get(idx)
  if (!r || !isHighConfidence(r)) continue
  const it = items[idx]
  const kindNum = it.head & 3
  const expectedKind = r.kind === 'under' ? 1 : 0
  if (kindNum !== expectedKind) {
    console.warn(`[skip] idx=${idx} kind mismatch (crossing=${kindNum}, audit=${r.kind})`)
    continue
  }

  const hScale = CROSSINGS.heightM
  const midH = it.pts[it.mid][2] * hScale
  const targetMid = r.kind === 'over'
    ? Math.max(OVER_MIN_M, r.real_height_m)
    : Math.min(UNDER_MAX_M, r.real_height_m)
  const delta = targetMid - midH
  if (Math.abs(delta) <= MIN_DELTA_M) continue

  const n = it.pts.length
  const hStart = it.pts[0][2] * hScale
  const hEnd = it.pts[n - 1][2] * hScale
  const isViaductEndStart = r.kind === 'over' && Math.abs(hStart - midH) < 2.0
  const isViaductEndEnd = r.kind === 'over' && Math.abs(hEnd - midH) < 2.0

  // Smoothly apply delta across [lo..hi] with cosine ramp on grounded approaches.
  const newPts = it.pts.map(([p, l, h], i) => {
    let w = 1.0
    if (i < it.lo && !isViaductEndStart) {
      const t = it.lo > 0 ? i / it.lo : 1
      w = 0.5 - 0.5 * Math.cos(Math.PI * t)
    } else if (i > it.hi && !isViaductEndEnd) {
      const denom = n - 1 - it.hi
      const t = denom > 0 ? (n - 1 - i) / denom : 1
      w = 0.5 - 0.5 * Math.cos(Math.PI * t)
    }
    const nextH = h * hScale + delta * w
    return [p, l, Math.round(nextH / hScale)]
  })

  // Guard against int8 overflow between consecutive points.
  let stepOk = true
  for (let i = 1; i < newPts.length; i++) {
    if (Math.abs(newPts[i][2] - newPts[i - 1][2]) > 120) {
      stepOk = false
      break
    }
  }
  if (!stepOk) {
    console.warn(`[skip] idx=${idx} step delta exceeds int8 limit`)
    continue
  }

  it.pts = newPts
  patchedCount++
  if (r.state && byState[r.state] !== undefined) byState[r.state]++
  patchedSummary.push({
    idx,
    state: r.state,
    km: r.km,
    kind: r.kind,
    method: r.method,
    from: +midH.toFixed(2),
    to: +(it.pts[it.mid][2] * hScale).toFixed(2),
    real: r.real_height_m,
    iqr: r.iqr_m,
    n: r.n_points,
    deltaApplied: +delta.toFixed(2),
  })
}

console.log(`[applyNhvPvdLidarHeights] patched ${patchedCount} crossings (CT=${byState.CT}, RI=${byState.RI})`)
for (const s of patchedSummary.sort((a, b) => Math.abs(b.deltaApplied) - Math.abs(a.deltaApplied))) {
  console.log(`  [${s.state}] idx=${String(s.idx).padStart(3)} km=${s.km.toFixed(2).padStart(6)} ${s.kind.padEnd(5)} ${s.method.padEnd(9)} n=${String(s.n).padStart(4)} iqr=${s.iqr?.toFixed(2)} ${s.from.toFixed(2).padStart(6)} -> ${s.to.toFixed(2).padStart(6)} (real ${s.real.toFixed(2).padStart(6)}, Δ=${s.deltaApplied >= 0 ? '+' : ''}${s.deltaApplied.toFixed(2)})`)
}

if (dryRun) {
  console.log('[applyNhvPvdLidarHeights] --dry-run: no file written')
  process.exit(0)
}

const enc = encodeCrossingsRaw(items, CROSSINGS.alongM)
const out = [
  `// Generated by tools/station-refs/legcrossings.py (patched via nec/applyNhvPvdLidarHeights.mjs). Rail: © OpenStreetMap contributors (ODbL), relief estimated from AWS Terrain Tiles. Ground: USGS 3DEP 1 m, NAVD88 (CT_Statewide_B1/B2_2016 + RI_Statewide_1_D22 EPT LiDAR). Streets and streams: © OpenStreetMap contributors, ODbL 1.0.`,
  `export const CROSSINGS = {`,
  `  firstM: ${enc.firstM.toFixed(1)}, alongM: ${CROSSINGS.alongM}, sideM: ${CROSSINGS.sideM}, heightM: ${CROSSINGS.heightM}, halfM: ${CROSSINGS.halfM},`,
  `  columnBents: ${JSON.stringify(CROSSINGS.columnBents ?? [])},`,
  `  skewPierClearance: ${JSON.stringify(CROSSINGS.skewPierClearance ?? [])},`,
  `  continuousDecks: ${JSON.stringify(CROSSINGS.continuousDecks ?? [])},`,
  `  roadGrades: ${JSON.stringify(CROSSINGS.roadGrades ?? [])},`,
  `  data: '${enc.data}',`,
  `  wideSpans: ${JSON.stringify(CROSSINGS.wideSpans ?? [])},`,
  `  piers: ${JSON.stringify(CROSSINGS.piers ?? [])},`,
  `  legs: ${JSON.stringify(CROSSINGS.legs ?? [])},`,
  `  yards: ${JSON.stringify(CROSSINGS.yards ?? [])},`,
  `  mouths: ${JSON.stringify(CROSSINGS.mouths ?? [])}`,
  `} as const`,
  ``,
]
writeFileSync(CROSS_PATH, out.join('\n'))
console.log(`[applyNhvPvdLidarHeights] wrote ${CROSS_PATH}`)
