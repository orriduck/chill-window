#!/usr/bin/env node
/**
 * Reusable continuous elevation-curve smoother for crossing polylines in
 * `src/generated/lines/<LEG>/crossings.ts`.
 *
 * Eliminates midpoint-only cliff kinks, sudden 50–150% grade plunges outside
 * `lo`/`hi` (e.g. Providence I-95 idx=198 dropping 23.4 m -> 9.9 m in 24 m),
 * and jagged bare-earth approach dips/spikes while strictly preserving
 * track-crossing clearance (`|lat| <= 12 m`, >= OVER_MIN_M).
 *
 * usage:
 *   node tools/station-refs/smoothCrossingProfiles.mjs \
 *     --leg new-haven-providence \
 *     --indices 194,195,196,197,198,199,200,201,202 \
 *     [--max-grade 0.065] [--dry-run]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadSourceModules } from '../../scripts/lib/ssr.mjs'

const ROOT = resolve(import.meta.dirname, '../..')

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const legName = arg('leg')
const indicesRaw = arg('indices')
const maxGrade = Number(arg('max-grade', '0.065'))
const pinEnds = process.argv.includes('--pin-ends')
const dryRun = process.argv.includes('--dry-run')
const OVER_MIN_M = 6.75

if (!legName || !indicesRaw) {
  console.error('usage: node smoothCrossingProfiles.mjs --leg LEG --indices 194,195,... [--max-grade 0.065] [--dry-run]')
  process.exit(1)
}
const targetIndices = new Set(indicesRaw.split(',').map((s) => Number(s.trim())).filter(Number.isFinite))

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

const crossPath = resolve(ROOT, `src/generated/lines/${legName}/crossings.ts`)
const { server, modules } = await loadSourceModules([`/src/generated/lines/${legName}/crossings.ts`])
const { CROSSINGS } = modules[0]
await server.close()

const items = decodeCrossingsRaw(CROSSINGS)
const { alongM, sideM, heightM } = CROSSINGS

let changedCount = 0
for (let idx = 0; idx < items.length; idx++) {
  if (!targetIndices.has(idx)) continue
  const it = items[idx]
  if ((it.head & 3) !== 0) continue // only 'over' crossings

  const n = it.pts.length
  const run = [0]
  for (let i = 1; i < n; i++) {
    const dp = (it.pts[i][0] - it.pts[i - 1][0]) * alongM
    const dl = (it.pts[i][1] - it.pts[i - 1][1]) * sideM
    run.push(run[i - 1] + Math.hypot(dp, dl))
  }

  const origH = it.pts.map((p) => p[2] * heightM)
  const h = [...origH]
  const pinned = it.pts.map((p, i) => Math.abs(p[1] * sideM) <= 12.0 || (pinEnds && (i === 0 || i === n - 1)))

  if (pinEnds) {
    // Smooth linearly between pinned core & pinned endpoints so legRoads joins stay at exact original grade.
    let lastPin = -1
    for (let i = 0; i < n; i++) {
      if (pinned[i]) {
        if (lastPin >= 0 && i - lastPin > 1) {
          const span = run[i] - run[lastPin] || 1
          for (let k = lastPin + 1; k < i; k++) {
            const t = (run[k] - run[lastPin]) / span
            h[k] = h[lastPin] + (h[i] - h[lastPin]) * t
          }
        }
        lastPin = i
      }
    }
  } else {
    // Step 1: clamp any excessive vertical step moving OUTWARD from mid (preserves track clearance!).
    // Never allow a sudden plunge > maxGrade * ds outside the track core.
    for (let i = it.mid + 1; i < n; i++) {
      const ds = Math.max(1.0, run[i] - run[i - 1])
      const maxStep = maxGrade * ds
      if (h[i] < h[i - 1] - maxStep) h[i] = h[i - 1] - maxStep
      if (h[i] > h[i - 1] + maxStep) h[i] = h[i - 1] + maxStep
      if (pinned[i]) h[i] = Math.max(OVER_MIN_M, origH[i])
    }
    for (let i = it.mid - 1; i >= 0; i--) {
      const ds = Math.max(1.0, run[i + 1] - run[i])
      const maxStep = maxGrade * ds
      if (h[i] < h[i + 1] - maxStep) h[i] = h[i + 1] - maxStep
      if (h[i] > h[i + 1] + maxStep) h[i] = h[i + 1] + maxStep
      if (pinned[i]) h[i] = Math.max(OVER_MIN_M, origH[i])
    }
  }

  // Step 2: 6 passes of arc-length-weighted Laplacian smoothing outside pinned track core
  for (let pass = 0; pass < 6; pass++) {
    const next = [...h]
    for (let i = 1; i < n - 1; i++) {
      if (pinned[i]) continue
      const d0 = Math.max(0.5, run[i] - run[i - 1])
      const d1 = Math.max(0.5, run[i + 1] - run[i])
      const interp = (h[i - 1] * d1 + h[i + 1] * d0) / (d0 + d1)
      next[i] = 0.5 * h[i] + 0.5 * interp
    }
    for (let i = 1; i < n - 1; i++) h[i] = next[i]
  }

  // Compute max grade before/after
  const maxG = (arr) => {
    let mg = 0
    for (let i = 1; i < n; i++) {
      const ds = Math.max(0.5, run[i] - run[i - 1])
      mg = Math.max(mg, Math.abs(arr[i] - arr[i - 1]) / ds)
    }
    return mg
  }
  const gBefore = maxG(origH)
  const gAfter = maxG(h)
  const maxDiff = Math.max(...h.map((v, i) => Math.abs(v - origH[i])))
  console.log(`idx=${idx} km=${(it.pts[it.mid][0] * alongM / 1000).toFixed(3)} maxGrade: ${(gBefore * 100).toFixed(1)}% -> ${(gAfter * 100).toFixed(1)}%  maxDiff=${maxDiff.toFixed(2)}m  h=[${origH[0].toFixed(1)}..${origH[n - 1].toFixed(1)}] -> [${h[0].toFixed(1)}..${h[n - 1].toFixed(1)}]`)

  if (maxDiff >= 0.15) {
    for (let i = 0; i < n; i++) {
      it.pts[i][2] = Math.round(h[i] / heightM)
    }
    changedCount++
  }
}

if (dryRun || changedCount === 0) {
  console.log(`[dry-run=${dryRun}] changed=${changedCount}`)
  process.exit(0)
}

const enc = encodeCrossingsRaw(items, alongM)
const src = readFileSync(crossPath, 'utf8')
const nextSrc = src
  .replace(/firstM:\s*[\d.]+/, `firstM: ${enc.firstM.toFixed(1)}`)
  .replace(/data:\s*'[^']+'/, `data: '${enc.data}'`)
if (nextSrc === src) throw new Error('Failed to patch crossings.ts')
writeFileSync(crossPath, nextSrc)
console.log(`[done] smoothed ${changedCount} crossings in ${crossPath}`)
