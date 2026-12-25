#!/usr/bin/env node
/**
 * Fast, browser-free window-corridor alignment and LiDAR interchange level report.
 *
 * usage: node tools/station-refs/corridorCheck.mjs [LINE_ID] [--levels STATION_ID]
 *
 * Example:
 *   node tools/station-refs/corridorCheck.mjs providence-boston --levels boston-south
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const args = process.argv.slice(2)
const lineId = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--')) ?? 'providence-boston'
const levelsIdx = args.indexOf('--levels')
const levelsId = levelsIdx >= 0 ? args[levelsIdx + 1] : 'boston-south'

const STEP_WARN_M = 0.2
const ROAD_CLEAR_MIN_M = 4.6

console.log(`=== Corridor alignment check: ${lineId} ===`)
const lineDir = resolve(ROOT, `src/generated/lines/${lineId}`)
if (existsSync(lineDir)) {
  for (const name of ['profile.ts', 'crossings.ts', 'roads.ts', 'towns.ts', 'scape.ts', 'rivers.ts']) {
    const p = resolve(lineDir, name)
    if (!existsSync(p)) {
      console.log(`  missing: ${name}`)
      continue
    }
    const text = readFileSync(p, 'utf8')
    const kb = (Buffer.byteLength(text) / 1024).toFixed(1)
    console.log(`  ${name.padEnd(14)} ${kb.padStart(7)} KB`)
  }
} else {
  console.log(`  line folder not found: ${lineDir}`)
}

const levelsPath = resolve(ROOT, `tools/station-refs/levels/${levelsId}.out.json.gz`)
const terrainPath = resolve(ROOT, `public/stations/${levelsId}.terrain.json`)
console.log(`\n=== Interchange level check (LiDAR): ${levelsId} ===`)
if (!existsSync(levelsPath) || !existsSync(terrainPath)) {
  console.log(`  no LiDAR levels file for ${levelsId} (DEM trend only; marked estimated)`)
  process.exit(0)
}

const data = JSON.parse(gunzipSync(readFileSync(levelsPath)).toString('utf8'))
const roads = data.roads ?? []
let bridgeCount = 0
let stepWarns = 0
let maxStepM = 0
let worstStepAt = ''
let minRoadClearM = Infinity
let lowClearCount = 0

// Decode [class, flags(1=oneway,2=bridge), half, along, left, height, ...]
const decoded = roads.map((row) => {
  const [cls, flags, half, ...rest] = row
  const pts = []
  for (let i = 0; i + 2 < rest.length; i += 3) pts.push([rest[i], rest[i + 1], rest[i + 2]])
  const bridge = Boolean(flags & 2)
  if (bridge) bridgeCount++
  return { cls, bridge, half, pts }
})

for (const [ri, r] of decoded.entries()) {
  for (let i = 1; i < r.pts.length; i++) {
    const p = r.pts[i - 1], q = r.pts[i]
    const horiz = Math.hypot(q[0] - p[0], q[1] - p[1])
    const dy = Math.abs(q[2] - p[2])
    const grade = horiz > 0.1 ? dy / horiz : 0
    // Flag sharp vertical steps that are not normal ramps (steep jump over short span).
    if (horiz > 0.1 && horiz < 4.5 && dy > STEP_WARN_M && grade > 0.25) {
      stepWarns++
      if (dy > maxStepM) {
        maxStepM = dy
        worstStepAt = `road#${ri} cls=${r.cls} bridge=${r.bridge} at (${q[0].toFixed(1)}, ${q[1].toFixed(1)}) len=${horiz.toFixed(1)}m dy=${dy.toFixed(2)}m`
      }
    }
  }
}

// Check pairwise vertical separation where two road segments overlap horizontally.
const segs = []
for (const [ri, r] of decoded.entries()) {
  for (let i = 1; i < r.pts.length; i++) {
    const p = r.pts[i - 1], q = r.pts[i]
    segs.push({ ri, r, p, q, minA: Math.min(p[0], q[0]) - r.half, maxA: Math.max(p[0], q[0]) + r.half, minL: Math.min(p[1], q[1]) - r.half, maxL: Math.max(p[1], q[1]) + r.half })
  }
}

const cellM = 30
const grid = new Map()
for (const [idx, s] of segs.entries()) {
  const x0 = Math.floor(s.minA / cellM), x1 = Math.floor(s.maxA / cellM)
  const y0 = Math.floor(s.minL / cellM), y1 = Math.floor(s.maxL / cellM)
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    const k = `${x},${y}`
    let list = grid.get(k)
    if (!list) grid.set(k, (list = []))
    list.push(idx)
  }
}

let skippedMergePairs = 0
const checkedPairs = new Set()
for (const list of grid.values()) {
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = segs[list[i]], b = segs[list[j]]
      if (a.ri === b.ri || a.maxA < b.minA || b.maxA < a.minA || a.maxL < b.minL || b.maxL < a.minL) continue
      const pk = list[i] < list[j] ? `${list[i]}:${list[j]}` : `${list[j]}:${list[i]}`
      if (checkedPairs.has(pk)) continue
      checkedPairs.add(pk)
      const amA = (a.p[0] + a.q[0]) * 0.5, amL = (a.p[1] + a.q[1]) * 0.5, amY = (a.p[2] + a.q[2]) * 0.5
      const bmA = (b.p[0] + b.q[0]) * 0.5, bmL = (b.p[1] + b.q[1]) * 0.5, bmY = (b.p[2] + b.q[2]) * 0.5
      if (Math.hypot(amA - bmA, amL - bmL) > Math.max(a.r.half, b.r.half)) continue
      const dy = Math.abs(amY - bmY)
      if (dy < 2.0) continue
      // Exclude same-ramp merge/split transitions (shared endpoint proximity or shallow ramp angle).
      const aEnds = [a.r.pts[0], a.r.pts.at(-1)]
      const bEnds = [b.r.pts[0], b.r.pts.at(-1)]
      const nearSharedEnd = aEnds.some((ea) => bEnds.some((eb) => Math.hypot(ea[0] - eb[0], ea[1] - eb[1]) < 12 && Math.abs(ea[2] - eb[2]) < 2.5))
      const daX = a.q[0] - a.p[0], daY = a.q[1] - a.p[1], dbX = b.q[0] - b.p[0], dbY = b.q[1] - b.p[1]
      const sinCross = Math.abs(daX * dbY - daY * dbX) / Math.max(1e-6, Math.hypot(daX, daY) * Math.hypot(dbX, dbY))
      if (nearSharedEnd || (dy < 3.5 && sinCross < 0.35)) {
        skippedMergePairs++
        continue
      }
      if (dy < minRoadClearM) minRoadClearM = dy
      if (dy < ROAD_CLEAR_MIN_M) lowClearCount++
    }
  }
}

console.log(`  roads: ${roads.length} (bridges: ${bridgeCount}, walls: ${(data.walls ?? []).length}, covers: ${(data.covers ?? []).length}, mouths: ${(data.mouths ?? []).length})`)
console.log(`  raw sharp steps (> ${STEP_WARN_M} m, grade > 25%): ${stepWarns}${worstStepAt ? ` | worst: ${worstStepAt}` : ''}`)
console.log(`  stacked crossings min vertical separation: ${Number.isFinite(minRoadClearM) ? `${minRoadClearM.toFixed(2)} m` : 'none'} (below ${ROAD_CLEAR_MIN_M} m: ${lowClearCount}, merge/split pairs filtered: ${skippedMergePairs})`)
