#!/usr/bin/env node
/**
 * Pass-1 Implementation Gate & Executable Pre-Refinement Verifier (v3).
 *
 * Catches the six recurring failure classes that previously forced new legs back into refinement:
 *   1. Pre-bake config flags missing (`roads.widths: "mapped"`, `gradeSeparatedRoadsOnly`,
 *      `buildingTags`, `mappedRiverBridges`, `skipDeadEndService`, lazy scape/profile, `BRIDGE=128`).
 *   2. Hero station GLB / Blender `.py` material names not bound in `StationBuilder.ts`
 *      (`bindHeroStationGlb`), preventing silent untextured "Play-Doh" fallbacks.
 *   3. Station kit `travelBearingDeg` reversed or inconsistent with traced `rideWays.json`,
 *      OSM/arch frames, or near-perpendicular chord traps (`±15°` of 90°).
 *   4. Station-approach tunnels `> 800 m` within `4.5 km` of an open station lacking
 *      bidirectional `isCityCover` (`WorldSpline.ts`) + `rockBoreFactor` (`UnifiedWorldSurface.ts`) guards.
 *   5. Terrain DEM voids (`voidCells > 0`), rail profile spikes (`> 45 ‰`), and windowed
 *      `suspects.mjs` defects globally (`thing-in-train`, `land-over-rail`), in 2-min
 *      departure/arrival windows (`0–5 km` & last `5 km`), AND `±1 km` around every landmark bridge.
 *   6. Static imports of line modules in `src/generated/lines/index.ts` (breaking lazy loading).
 *
 * Usage:
 *   node tools/station-refs/verifyPass1.mjs --leg galesburg-chicago-union
 *   node tools/station-refs/verifyPass1.mjs --leg galesburg-chicago-union --strict
 *   node tools/station-refs/verifyPass1.mjs --leg osceola-galesburg --station osceola --json
 *   node tools/station-refs/verifyPass1.mjs --leg galesburg-chicago-union --suspects-json /tmp/s.json
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

const LINE_MODULE_NAMES = ['profile', 'bends', 'scape', 'roads', 'towns', 'crossings', 'rivers', 'landmarks', 'ground']
const TERRAIN_VOID_M = -150
const TERRAIN_SPIKE_M = 120
const MAX_RAIL_GRADE_PER_MILLE = 45
const RAIL_PROFILE_STEP_M = 100
const LONG_TUNNEL_M = 800
const STATION_TUNNEL_REACH_M = 4_500
const MAX_BEARING_DIFF_DEG = 45
const MAX_FRAME_PARITY_DIFF_DEG = 5
const NEAR_PERP_MARGIN_DEG = 15
const DEP_WINDOW_KM = 5
const ARR_WINDOW_KM = 5
const LANDMARK_HALF_KM = 1
const HIGHWAY_HALF_KM = 0.5
const CROSSING_KINDS = ['over', 'under', 'level', 'water']
const CROSSING_HEAD_BYTES = 15
const MAX_MARKDOWN_HWY_WINDOWS = 12

export const HIGH_SEVERITY_SUSPECT_KINDS = new Set([
  'thing-in-train',
  'land-over-rail',
  'street-in-water',
  'house-in-water',
  'street-cut-by-line',
  'bridge-end-in-air',
  'street-in-air',
  'house-in-air',
  'bridge-as-bank'
])

const round1 = (v) => Math.round(v * 10) / 10
const round2 = (v) => Math.round(v * 100) / 100

function decodeBase64Bytes(b64) {
  return Uint8Array.from(Buffer.from(b64, 'base64'))
}

export function bearingDeg(lat1, lon1, lat2, lon2) {
  const rad = Math.PI / 180
  const p1 = lat1 * rad
  const p2 = lat2 * rad
  const dl = (lon2 - lon1) * rad
  const y = Math.sin(dl) * Math.cos(p2)
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)
  return (((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360
}

export function haversineM(lat1, lon1, lat2, lon2) {
  const R = 6_371_008.8
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

export function angDiffDeg(a, b) {
  return Math.abs((((a - b + 540) % 360) - 180))
}

/**
 * Parse exact material keys and suffix regex rules from `bindHeroStationGlb` in `StationBuilder.ts`.
 */
export function parseHeroMaterialRules(stationBuilderSource) {
  const start = stationBuilderSource.indexOf('bindHeroStationGlb(')
  if (start < 0) throw new Error('bindHeroStationGlb not found in StationBuilder.ts')
  const keyIdx = stationBuilderSource.indexOf('const key =', start)
  const endIdx = stationBuilderSource.indexOf('if (bound)', keyIdx > 0 ? keyIdx : start)
  const block = stationBuilderSource.slice(keyIdx > 0 ? keyIdx : start, endIdx > 0 ? endIdx : start + 4000)

  const exactKeys = new Set()
  for (const m of block.matchAll(/key\s*===\s*['"]([^'"]+)['"]/g)) {
    exactKeys.add(m[1].toLowerCase())
  }
  const patterns = []
  for (const m of block.matchAll(/\/((?:\\\/|[^/\n])+)\/([a-z]*)\.test\(key\)/g)) {
    patterns.push(new RegExp(m[1], m[2]))
  }

  return {
    exactKeys,
    patterns,
    normalize: (name) => String(name || '').toLowerCase().replace(/\.\d+$/, ''),
    isMapped(rawName) {
      const key = String(rawName || '').toLowerCase().replace(/\.\d+$/, '')
      if (!key) return false
      return exactKeys.has(key) || patterns.some((re) => re.test(key))
    }
  }
}

export function loadHeroMaterialRules(root = ROOT) {
  const path = join(root, 'src/stations/StationBuilder.ts')
  if (!existsSync(path)) {
    throw new Error(`StationBuilder.ts not found at ${path}`)
  }
  return parseHeroMaterialRules(readFileSync(path, 'utf8'))
}

/**
 * Extract material names from a GLB v2 file's JSON chunk without decoding geometry buffers.
 */
export function extractGlbMaterialNames(glbPath) {
  const buf = readFileSync(glbPath)
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67 || buf.readUInt32LE(4) !== 2) {
    throw new Error(`Invalid GLB v2 header: ${glbPath}`)
  }
  const jsonLen = buf.readUInt32LE(12)
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
  const names = new Set()
  for (const mat of gltf.materials ?? []) {
    if (mat?.name) names.add(String(mat.name))
  }
  return [...names].sort()
}

/**
 * Statically extract material names defined or bound in a Blender station `.py` script.
 */
export function extractBlenderPyMaterialNames(pySource) {
  const names = new Set()
  for (const m of pySource.matchAll(/make_pbr_material\(\s*["']([^"']+)["']/g)) names.add(m[1])
  for (const m of pySource.matchAll(/bpy\.data\.materials\.new\(\s*(?:name\s*=\s*)?["']([^"']+)["']/g)) names.add(m[1])
  for (const m of pySource.matchAll(/\bmats\[\s*["']([^"']+)["']\s*\]/g)) names.add(m[1])
  for (const m of pySource.matchAll(/\bmats\.get\(\s*["']([^"']+)["']/g)) names.add(m[1])
  return [...names].sort()
}

/**
 * Audit a single station's `.hero.glb` and/or Blender `.py` material names against `bindHeroStationGlb`.
 */
export function auditHeroMaterials({ root = ROOT, stationId, glbPath = null, pyPath = null, rules = null } = {}) {
  const matRules = rules ?? loadHeroMaterialRules(root)
  const resolvedGlb = glbPath ?? (
    stationId === 'boston-south' && !existsSync(join(root, `public/stations/${stationId}.hero.glb`))
      ? join(root, 'src/world/boston/boston-terminal.glb')
      : join(root, `public/stations/${stationId}.hero.glb`)
  )
  const resolvedPy = pyPath ?? join(root, `tools/asset-studio/blender/stations/${stationId.replace(/-/g, '_')}.py`)

  const hasGlb = Boolean(resolvedGlb && existsSync(resolvedGlb))
  const hasPy = Boolean(resolvedPy && existsSync(resolvedPy))

  if (!hasGlb && !hasPy) {
    return {
      stationId,
      status: 'WARN',
      hasGlb: false,
      hasPy: false,
      glbMaterials: [],
      pyMaterials: [],
      unmappedGlb: [],
      unmappedPy: [],
      unmapped: [],
      summary: `${stationId}: no .hero.glb or Blender .py found`
    }
  }

  const glbMaterials = hasGlb ? extractGlbMaterialNames(resolvedGlb) : []
  const pyMaterials = hasPy ? extractBlenderPyMaterialNames(readFileSync(resolvedPy, 'utf8')) : []
  const unmappedGlb = glbMaterials.filter((name) => !matRules.isMapped(name))
  const unmappedPy = pyMaterials.filter((name) => !matRules.isMapped(name))
  const unmapped = [...new Set([...unmappedGlb, ...unmappedPy])].sort()
  const totalChecked = new Set([...glbMaterials, ...pyMaterials]).size

  return {
    stationId,
    status: unmapped.length > 0 ? 'FAIL' : 'PASS',
    hasGlb,
    hasPy,
    glbMaterials,
    pyMaterials,
    unmappedGlb,
    unmappedPy,
    unmapped,
    summary: unmapped.length > 0
      ? `${stationId}: ${unmapped.length}/${totalChecked} unmapped material(s) [${unmapped.join(', ')}]`
      : `${stationId}: ${totalChecked}/${totalChecked} material key(s) bound (${hasGlb ? 'GLB' : ''}${hasGlb && hasPy ? '+' : ''}${hasPy ? 'PY' : ''})`
  }
}

function scanRoadsBridgeBit(roadsMod) {
  if (!roadsMod?.ROADS?.data) return null
  const b = decodeBase64Bytes(roadsMod.ROADS.data)
  let total = 0
  let motorwayTrunk = 0
  let bridgeFlagCount = 0
  for (let i = 0; i < b.length;) {
    const head = b[i]
    const cls = head & 15
    const ownWidth = (head & 64) > 0
    const bridge = (head & 128) > 0
    if (ownWidth) i++
    const count = b[i + 1]
    i += 6 + Math.max(0, count - 1) * 2
    total++
    if (cls <= 1) motorwayTrunk++
    if (bridge) bridgeFlagCount++
  }
  return { total, motorwayTrunk, bridgeFlagCount }
}

/**
 * Validate Pass-1 v3 pre-bake flags in `tools/station-refs/lines/<leg>.json` and baked `BRIDGE=128` coverage.
 */
export function checkPass1Config({ root = ROOT, legId, lineCfg = null, strict = false, roadsMod = null } = {}) {
  const cfgPath = join(root, `tools/station-refs/lines/${legId}.json`)
  const cfg = lineCfg ?? (existsSync(cfgPath) ? JSON.parse(readFileSync(cfgPath, 'utf8')) : null)
  if (!cfg) {
    return {
      status: 'FAIL',
      failures: [`Missing line config tools/station-refs/lines/${legId}.json`],
      warnings: [],
      flags: {},
      bridgeStats: null,
      summary: `missing tools/station-refs/lines/${legId}.json`
    }
  }

  const failures = []
  const warnings = []
  const flags = {
    roadsWidthsMapped: cfg.roads?.widths === 'mapped',
    gradeSeparatedRoadsOnly: cfg.crossings?.gradeSeparatedRoadsOnly === true,
    townsBuildingTags: cfg.towns?.buildingTags === true,
    mappedRiverBridges: cfg.crossings?.mappedRiverBridges === true,
    skipDeadEndService: cfg.roads?.skipDeadEndService === true,
    profileLazy: cfg.profile ? cfg.profile.lazy === true : null,
    scapeLazy: cfg.scape ? cfg.scape.lazy === true : null
  }

  if (!flags.roadsWidthsMapped) failures.push('roads.widths must be "mapped" (real OSM widths + BRIDGE=128)')
  if (!flags.gradeSeparatedRoadsOnly) failures.push('crossings.gradeSeparatedRoadsOnly must be true')
  if (!flags.townsBuildingTags) failures.push('towns.buildingTags must be true')
  if (!flags.mappedRiverBridges) failures.push('crossings.mappedRiverBridges must be true')
  if (!flags.skipDeadEndService) {
    const msg = 'roads.skipDeadEndService is not true (recommended/required on new US legs to eliminate dead-end service stubs)'
    if (strict) failures.push(msg)
    else warnings.push(msg)
  }
  if (flags.scapeLazy === false) warnings.push('scape.lazy is not true (inflates initial JS bundle)')
  if (flags.profileLazy === false) warnings.push('profile.lazy is not true (inflates initial JS bundle)')

  const bridgeStats = scanRoadsBridgeBit(roadsMod)
  if (bridgeStats && bridgeStats.motorwayTrunk > 0 && bridgeStats.bridgeFlagCount === 0) {
    warnings.push(`roads.ts has ${bridgeStats.motorwayTrunk} motorway/trunk segments but 0 carry BRIDGE=128`)
  }

  const status = failures.length > 0 ? 'FAIL' : warnings.length > 0 ? 'WARN' : 'PASS'
  const bridgeNote = bridgeStats ? `, BRIDGE=128: ${bridgeStats.bridgeFlagCount}/${bridgeStats.total}` : ''
  const summary = failures.length > 0
    ? `${failures.length} missing required flag(s)${bridgeNote}`
    : warnings.length > 0
      ? `core flags ok, ${warnings.length} advisory warning(s)${bridgeNote}`
      : `all Pass-1 v3 flags set (mapped widths, gradeSep, buildingTags, mappedRivers, skipDeadEndService${bridgeNote})`

  return { status, failures, warnings, flags, bridgeStats, summary }
}

/**
 * Parse urban cover guards from `WorldSpline.ts`, `UnifiedWorldSurface.ts`, and terminus stops from `GlobalRailNetwork.ts`.
 */
export function parseUrbanCoverGuards({
  root = ROOT,
  worldSplineSource = null,
  unifiedSurfaceSource = null,
  railNetworkSource = null
} = {}) {
  const wsPath = join(root, 'src/world/WorldSpline.ts')
  const usPath = join(root, 'src/world/UnifiedWorldSurface.ts')
  const rnPath = join(root, 'src/world/GlobalRailNetwork.ts')
  const ws = worldSplineSource ?? (existsSync(wsPath) ? readFileSync(wsPath, 'utf8') : '')
  const us = unifiedSurfaceSource ?? (existsSync(usPath) ? readFileSync(usPath, 'utf8') : '')
  const rn = railNetworkSource ?? (existsSync(rnPath) ? readFileSync(rnPath, 'utf8') : '')

  const reachMatch = /const\s+CITY_COVER_REACH_M\s*=\s*([\d_]+)/.exec(ws)
  const cityCoverReachM = reachMatch ? Number(reachMatch[1].replace(/_/g, '')) : 4_500

  const isCityCoverBody = /export\s+function\s+isCityCover\([^)]*\)[^{]*\{([\s\S]*?)\n\}/.exec(ws)?.[1] ?? ''
  const rockBoreBody = /rockBoreFactor\([^)]*\)[^{]*\{([\s\S]*?)\n\s*\}/.exec(us)?.[1] ?? ''

  const guards = []
  const fnRe = /export\s+function\s+(on\w+Approach)\s*\([^)]*\)[^{]*\{([\s\S]*?)\n\}/g
  for (const m of ws.matchAll(fnRe)) {
    const fnName = m[1]
    const body = m[2]
    let stationId = /getStationIndexById\(\s*['"]([^'"]+)['"]\s*\)/.exec(body)?.[1] ?? null
    if (!stationId && /\bSOUTH_S\b/.test(body)) stationId = 'boston-south'
    if (!stationId) continue

    const isArrival = /\b(?:SOUTH_S|\w+StopS)\s*-\s*(?:s\b|\()/.test(body)
    const isDeparture = /\(\s*\(\(\s*s\s*-\s*\w+StopS|\(\s*s\s*-\s*\w+StopS/.test(body)
    const side = isArrival ? 'arrival' : isDeparture ? 'departure' : 'unknown'

    let reachM = cityCoverReachM
    const numReach = /<\s*([\d_]+)\b/.exec(body)
    if (numReach) reachM = Number(numReach[1].replace(/_/g, ''))
    else if (/<\s*CITY_COVER_REACH_M\b/.test(body)) reachM = cityCoverReachM

    guards.push({
      fnName,
      stationId,
      side,
      reachM,
      inIsCityCover: new RegExp(`\\b${fnName}\\s*\\(`).test(isCityCoverBody),
      inRockBoreFactor: new RegExp(`\\b${fnName}\\s*\\(`).test(rockBoreBody)
    })
  }

  const terminusStations = new Set()
  const reversalStations = new Set()
  for (const m of rn.matchAll(/id:\s*['"]([^'"]+)['"][^}\n]*reversal:\s*['"](terminus|through-reverse)['"]/g)) {
    reversalStations.add(m[1])
    if (m[2] === 'terminus') terminusStations.add(m[1])
  }

  return { cityCoverReachM, guards, terminusStations, reversalStations }
}

/**
 * Flag any `TUNNELS` span > 800 m within 4.5 km of an open station lacking bidirectional
 * `isCityCover` + `rockBoreFactor` urban cover guards.
 */
export function checkApproachTunnels({
  root = ROOT,
  legId,
  fromStation,
  toStation,
  legM,
  tunnels = null,
  urbanGuards = null
} = {}) {
  const guardsInfo = urbanGuards ?? parseUrbanCoverGuards({ root })
  let spans = tunnels
  if (!spans) {
    const profilePath = join(root, `src/generated/lines/${legId}/profile.ts`)
    if (existsSync(profilePath)) {
      const text = readFileSync(profilePath, 'utf8')
      const m = /export\s+const\s+TUNNELS[^=]*=\s*(\[[^\n]*\])/.exec(text)
      spans = m ? JSON.parse(m[1]) : []
    } else {
      spans = []
    }
  }

  const nearStationTunnels = []
  const longNearTunnels = []
  const guarded = []
  const unguarded = []

  for (const [a, b] of spans) {
    const lenM = Math.round(b - a)
    const distFromStartM = a
    const distFromEndM = Number.isFinite(legM) ? legM - b : Infinity
    const nearFrom = distFromStartM < STATION_TUNNEL_REACH_M
    const nearTo = distFromEndM < STATION_TUNNEL_REACH_M
    if (!nearFrom && !nearTo) continue

    const entry = { startM: a, endM: b, lengthM: lenM, nearFrom, nearTo }
    nearStationTunnels.push(entry)
    if (lenM <= LONG_TUNNEL_M) continue

    longNearTunnels.push(entry)
    const checks = []
    if (nearFrom) checks.push({ stationId: fromStation, side: 'departure', neededReachM: b })
    if (nearTo) checks.push({ stationId: toStation, side: 'arrival', neededReachM: legM - a })

    let allGuarded = true
    const missingDetails = []
    for (const c of checks) {
      const terminusCovered = c.side === 'departure' && guardsInfo.terminusStations.has(c.stationId) && c.neededReachM <= guardsInfo.cityCoverReachM
      const matching = guardsInfo.guards.find(
        (g) => g.stationId === c.stationId && g.side === c.side && g.reachM >= c.neededReachM
      )
      if (terminusCovered) continue
      if (!matching) {
        allGuarded = false
        missingDetails.push(`${c.stationId} ${c.side} lacks urban cover guard covering ${Math.round(c.neededReachM)} m`)
      } else if (!matching.inIsCityCover || !matching.inRockBoreFactor) {
        allGuarded = false
        const where = [!matching.inIsCityCover ? 'isCityCover (WorldSpline.ts)' : null, !matching.inRockBoreFactor ? 'rockBoreFactor (UnifiedWorldSurface.ts)' : null].filter(Boolean)
        missingDetails.push(`${matching.fnName} missing from ${where.join(' & ')}`)
      }
    }

    if (allGuarded) guarded.push(entry)
    else unguarded.push({ ...entry, reason: missingDetails.join('; ') })
  }

  const status = unguarded.length > 0 ? 'FAIL' : 'PASS'
  const summary = unguarded.length > 0
    ? `${unguarded.length} unguarded >${LONG_TUNNEL_M}m approach tunnel(s): ${unguarded.map((u) => `[${u.startM}..${u.endM}m] (${u.reason})`).join('; ')}`
    : longNearTunnels.length > 0
      ? `${longNearTunnels.length} long approach tunnel(s), all guarded in isCityCover + rockBoreFactor`
      : `0 tunnels >${LONG_TUNNEL_M}m within ${STATION_TUNNEL_REACH_M / 1000} km of endpoints (${spans.length} total)`

  return {
    status,
    totalTunnels: spans.length,
    nearStationTunnels,
    longNearTunnels,
    guarded,
    unguarded,
    summary
  }
}

function readJsonIfExists(p) {
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null
}

function tracedEndBearings(pts, departureReachM = 200) {
  if (!pts || pts.length < 2) return null
  let i = 1
  while (i < pts.length - 1 && haversineM(pts[0][0], pts[0][1], pts[i][0], pts[i][1]) < departureReachM) i++
  const depB = bearingDeg(pts[0][0], pts[0][1], pts[i][0], pts[i][1])

  let j = pts.length - 2
  while (j > 0 && haversineM(pts[pts.length - 1][0], pts[pts.length - 1][1], pts[j][0], pts[j][1]) < 200) j--
  const arrB = bearingDeg(pts[j][0], pts[j][1], pts[pts.length - 1][0], pts[pts.length - 1][1])
  return { depB, arrB }
}

function findOutboundLegKey(root, stationId, rw) {
  const linesDir = join(root, 'tools/station-refs/lines')
  if (existsSync(linesDir)) {
    for (const file of readdirSync(linesDir)) {
      if (!file.endsWith('.json')) continue
      const key = file.replace(/\.json$/, '')
      if (!rw[key]) continue
      const cfg = readJsonIfExists(join(linesDir, file))
      if (cfg?.from === stationId) return key
    }
  }
  return Object.keys(rw).find((k) => k.startsWith(`${stationId}-`)) ?? null
}

/**
 * Check `travelBearingDeg` against traced `rideWays.json` heading (< 45°), OSM/arch parity,
 * and near-perpendicular chord traps (`±15°` of 90°).
 */
export function checkStationBearings({
  root = ROOT,
  legId = null,
  fromStation = null,
  toStation = null,
  extraStations = [],
  rideWays = null,
  reversalStations = null
} = {}) {
  const rw = rideWays ?? readJsonIfExists(join(root, 'tools/station-refs/rideWays.json')) ?? {}
  const revSet = reversalStations ?? parseUrbanCoverGuards({ root }).reversalStations
  const failures = []
  const warnings = []
  const stations = []

  const pts = legId ? rw[legId] : null
  // At Sargans the trace doubles back onto the Buchs branch after the
  // platform. The first 148 m follow the kit, the 200 m chord crosses the turn.
  const traced = tracedEndBearings(pts, legId === 'sargans-innsbruck' ? 100 : 200)
  if (legId && !traced) {
    warnings.push(`rideWays.json has no traced polyline for "${legId}" (run rideways.py to verify heading)`)
  }

  const targets = []
  if (fromStation) targets.push({ id: fromStation, role: 'from', targetB: traced?.depB ?? null })
  if (toStation) targets.push({ id: toStation, role: 'to', targetB: traced?.arrB ?? null })
  for (const id of extraStations) {
    if (id && !targets.some((t) => t.id === id)) targets.push({ id, role: 'explicit', targetB: null })
  }

  for (const target of targets) {
    const kit = readJsonIfExists(join(root, `public/stations/${target.id}.json`))
    const osm = readJsonIfExists(join(root, `docs/landscape/stations/osm/${target.id}.json`))
    const arch = readJsonIfExists(join(root, `docs/landscape/stations/arch/${target.id}.arch.json`))

    const rec = {
      stationId: target.id,
      role: target.role,
      kitBearingDeg: kit?.travelBearingDeg ?? null,
      tracedBearingDeg: target.targetB != null ? round1(target.targetB) : null,
      bearingDiffDeg: null,
      perpMarginDeg: null,
      parityOk: true
    }

    if (!kit) {
      warnings.push(`${target.id} (${target.role}): public/stations/${target.id}.json not found`)
      stations.push(rec)
      continue
    }

    if (osm?.frame?.travelBearingDeg != null) {
      const d = angDiffDeg(kit.travelBearingDeg, osm.frame.travelBearingDeg)
      if (d > MAX_FRAME_PARITY_DIFF_DEG) {
        rec.parityOk = false
        failures.push(`${target.id}: kit travelBearingDeg (${kit.travelBearingDeg}°) differs from OSM frame (${osm.frame.travelBearingDeg}°) by ${round1(d)}°`)
      }
    }
    if (arch?.travelBearingDeg != null) {
      const d = angDiffDeg(kit.travelBearingDeg, arch.travelBearingDeg)
      if (d > MAX_FRAME_PARITY_DIFF_DEG) {
        rec.parityOk = false
        failures.push(`${target.id}: kit travelBearingDeg (${kit.travelBearingDeg}°) differs from arch (${arch.travelBearingDeg}°) by ${round1(d)}°`)
      }
    }
    if (arch?.platformSideInGame != null && kit.platformSideInGame != null) {
      const expectedSide = kit.platformSideInGame === 'left' ? 1 : -1
      if (arch.platformSideInGame !== expectedSide) {
        rec.parityOk = false
        failures.push(`${target.id}: kit platformSideInGame (${kit.platformSideInGame} => ${expectedSide}) disagrees with arch (${arch.platformSideInGame})`)
      }
    }

    if (osm?.frame?.routeBearingDeg != null) {
      const dChord = angDiffDeg(kit.travelBearingDeg, osm.frame.routeBearingDeg)
      const perpMargin = Math.abs(90 - Math.min(dChord, 180 - dChord))
      rec.perpMarginDeg = round1(perpMargin)
      if (perpMargin <= NEAR_PERP_MARGIN_DEG) {
        warnings.push(`${target.id}: track axis (${kit.travelBearingDeg}°) is within ${round1(perpMargin)}° of perpendicular to route chord (${osm.frame.routeBearingDeg}°) — chord dot-product flips risk 180° reversal; verify against traced rail & satellite`)
      }
    }

    if (target.targetB != null) {
      const diff = angDiffDeg(kit.travelBearingDeg, target.targetB)
      rec.bearingDiffDeg = round1(diff)
      if (diff >= MAX_BEARING_DIFF_DEG) {
        const oppDiff = angDiffDeg((kit.travelBearingDeg + 180) % 360, target.targetB)
        let excused = false
        if (target.role === 'from' && revSet.has(target.id) && oppDiff < MAX_BEARING_DIFF_DEG) {
          excused = true
          warnings.push(`${target.id} (from): reversal station departs ${round1(diff)}° opposite its inbound kit frame (${kit.travelBearingDeg}° vs ${round1(target.targetB)}°)`)
        } else if (target.role === 'to' && oppDiff < MAX_BEARING_DIFF_DEG) {
          // Check if the arrival hub is a stub-end station aligned to its outbound leg (e.g. chicago-union -> chicago-south-bend).
          const outboundKey = findOutboundLegKey(root, target.id, rw)
          const outTraced = outboundKey ? tracedEndBearings(rw[outboundKey]) : null
          if (outTraced && angDiffDeg(kit.travelBearingDeg, outTraced.depB) < MAX_BEARING_DIFF_DEG) {
            excused = true
            warnings.push(`${target.id} (to): stub-end arrival (${round1(target.targetB)}°) is ~180° opposite kit (${kit.travelBearingDeg}°), which matches outbound ${outboundKey} (${round1(outTraced.depB)}°)`)
          }
        }
        if (!excused) {
          failures.push(`${target.id} (${target.role}): kit travelBearingDeg ${kit.travelBearingDeg}° diverges ${round1(diff)}° from traced ${legId} heading ${round1(target.targetB)}° (limit < ${MAX_BEARING_DIFF_DEG}°)`)
        }
      }
    }

    stations.push(rec)
  }

  const status = failures.length > 0 ? 'FAIL' : warnings.length > 0 ? 'WARN' : 'PASS'
  const summary = failures.length > 0
    ? failures[0]
    : stations.map((s) => `${s.stationId}:${s.kitBearingDeg != null ? round1(s.kitBearingDeg) : '-'}°${s.bearingDiffDeg != null ? ` (Δ${s.bearingDiffDeg}°)` : ''}`).join(', ')

  return { status, failures, warnings, stations, summary }
}

/**
 * Parse dedicated landmarks from `src/generated/lines/<leg>/landmarks.ts` without evaluating `?url` imports.
 */
export function readLandmarksStatic(root, legId) {
  const file = join(root, `src/generated/lines/${legId}/landmarks.ts`)
  if (!existsSync(file)) return []
  const text = readFileSync(file, 'utf8')
  const urlMap = new Map()
  for (const m of text.matchAll(/import\s+(\w+)\s+from\s+['"]([^'"]+?)(?:\?url)?['"]/g)) {
    urlMap.set(m[1], m[2])
  }
  const out = []
  for (const block of text.matchAll(/\{([^{}]+id:\s*['"][^'"]+['"][^{}]+)\}/g)) {
    const body = block[1]
    const id = /id:\s*['"]([^'"]+)['"]/.exec(body)?.[1]
    const pastM = Number(/pastM:\s*([-\d.]+)/.exec(body)?.[1])
    const lateralM = Number(/lateralM:\s*([-\d.]+)/.exec(body)?.[1] ?? 0)
    const urlVar = /url:\s*(\w+)/.exec(body)?.[1]
    const relGlb = urlVar ? urlMap.get(urlVar) : null
    const glbPath = relGlb ? resolve(dirname(file), relGlb) : null
    const glbExists = Boolean(glbPath && existsSync(glbPath))
    const glbBytes = glbExists ? statSync(glbPath).size : 0
    if (id && Number.isFinite(pastM)) {
      out.push({ id, pastM, lateralM, glbExists, glbBytes })
    }
  }
  return out
}

/**
 * Check `scape.ts` for DEM/bathymetry voids & cliff spikes and `profile.ts` for rail grade spikes.
 */
export async function checkTerrainVoids({ root = ROOT, legId, fromStation, toStation, legM, scapeMod = null, profileMod = null } = {}) {
  const genDir = join(root, `src/generated/lines/${legId}`)
  const load = async (name) => {
    const p = join(genDir, `${name}.ts`)
    return existsSync(p) ? import(pathToFileURL(p).href) : null
  }
  const scape = scapeMod ?? await load('scape')
  const profile = profileMod ?? await load('profile')

  const failures = []
  const warnings = []
  let voidCells = 0
  let cliffSpikes = 0
  let maxHeightJumpM = 0
  let maxRailGradePerMille = 0
  let cachedGroundVoids = 0

  if (scape?.SCAPE) {
    const s = scape.SCAPE
    const heightsBytes = decodeBase64Bytes(s.heights)
    const heights = new Int16Array(heightsBytes.buffer, heightsBytes.byteOffset, heightsBytes.byteLength / 2)
    const cover = decodeBase64Bytes(s.cover)
    const nOff = s.offsets.length
    const colsPerRow = nOff * 2
    const totalRows = Math.floor(cover.length / colsPerRow)
    const tunnels = profile?.TUNNELS ?? []
    const inTunnel = (m) => tunnels.some(([a, b]) => m >= a - 50 && m <= b + 50)

    let prevRowVals = null
    for (let r = 0; r < totalRows; r++) {
      const m = s.startM + r * s.stepM
      if (Number.isFinite(legM) && (m < 0 || m > legM)) continue
      const rowVals = []
      for (const sideBase of [0, nOff]) {
        for (let oi = 0; oi < nOff; oi++) {
          const idx = r * colsPerRow + sideBase + oi
          const raw = heights[idx]
          const valM = raw * s.unitM
          if (raw === -32768 || !Number.isFinite(valM) || valM < TERRAIN_VOID_M) voidCells++
          if (oi > 0) {
            const latJump = Math.abs(valM - rowVals[rowVals.length - 1])
            if (latJump > maxHeightJumpM) maxHeightJumpM = latJump
            if (latJump > TERRAIN_SPIKE_M && !inTunnel(m)) cliffSpikes++
          }
          rowVals.push(valM)
        }
      }
      if (prevRowVals) {
        for (let i = 0; i < rowVals.length; i++) {
          const lonJump = Math.abs(rowVals[i] - prevRowVals[i])
          if (lonJump > maxHeightJumpM) maxHeightJumpM = lonJump
          if (lonJump > TERRAIN_SPIKE_M && !inTunnel(m)) cliffSpikes++
        }
      }
      prevRowVals = rowVals
    }
  } else {
    warnings.push(`src/generated/lines/${legId}/scape.ts not found`)
  }

  if (profile?.CM?.length > 1) {
    for (let i = 1; i < profile.CM.length; i++) {
      const grade = Math.abs(profile.CM[i] - profile.CM[i - 1]) / (RAIL_PROFILE_STEP_M * 10) * 100
      if (grade > maxRailGradePerMille) maxRailGradePerMille = grade
    }
  }

  const groundJsonPath = join(root, 'tools/station-refs/openLegGround.json')
  if (existsSync(groundJsonPath) && fromStation && toStation) {
    const gAll = JSON.parse(readFileSync(groundJsonPath, 'utf8'))
    const samples = gAll[`${fromStation} – ${toStation}`] ?? []
    cachedGroundVoids = samples.filter((pt) => pt[2] < TERRAIN_VOID_M).length
    if (cachedGroundVoids > 0) {
      warnings.push(`${cachedGroundVoids} raw bathymetry void(s) in openLegGround.json (verify clamping)`)
    }
  }

  if (voidCells > 0) failures.push(`${voidCells} DEM void cell(s) (< ${TERRAIN_VOID_M} m) in scape.ts`)
  if (maxRailGradePerMille > MAX_RAIL_GRADE_PER_MILLE) {
    failures.push(`rail profile spike: max grade ${round1(maxRailGradePerMille)} ‰ > ${MAX_RAIL_GRADE_PER_MILLE} ‰`)
  }
  if (cliffSpikes > 0) warnings.push(`${cliffSpikes} steep height jump(s) (> ${TERRAIN_SPIKE_M} m, max ${round1(maxHeightJumpM)} m) in scape.ts`)

  const status = failures.length > 0 ? 'FAIL' : warnings.length > 0 ? 'WARN' : 'PASS'
  const summary = `voidCells=${voidCells}, cliffSpikes=${cliffSpikes}, maxGrade=${round1(maxRailGradePerMille)} ‰`
  return { status, failures, warnings, voidCells, cliffSpikes, maxHeightJumpM: round1(maxHeightJumpM), maxRailGradePerMille: round1(maxRailGradePerMille), cachedGroundVoids, summary }
}

function summarizeWindow(id, label, fromKm, toKm, rows) {
  const inWin = rows.filter((r) => r.km >= fromKm && r.km <= toKm)
  const byKind = {}
  let highSeverityCount = 0
  for (const r of inWin) {
    byKind[r.kind] = (byKind[r.kind] ?? 0) + 1
    if (HIGH_SEVERITY_SUSPECT_KINDS.has(r.kind)) highSeverityCount++
  }
  return {
    id,
    label,
    fromKm: round2(fromKm),
    toKm: round2(toKm),
    total: inWin.length,
    highSeverityCount,
    byKind,
    topSamples: inWin.slice(0, 3).map((r) => ({
      km: round2(r.km),
      rightM: Math.round(r.right ?? 0),
      kind: r.kind,
      size: round1(r.size ?? 0),
      what: r.what ?? ''
    }))
  }
}

/**
 * Decode major grade-separated highway crossings (`cls <= 1`, `over` | `under`) from `CROSSINGS` data.
 * Matches binary layout in `src/world/crossings.ts` `decodeCrossings`.
 */
export function extractHighwayCrossings(crossingData) {
  if (!crossingData?.data) return []
  const b = decodeBase64Bytes(crossingData.data)
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const out = []
  let start = 0
  for (let i = 0; i < b.length;) {
    const head = b[i]
    const cls = b[i + 1]
    const halfM = b[i + 2] * crossingData.halfM
    const count = b[i + 3]
    const mid = b[i + 4]
    start += view.getUint16(i + 9, true)
    let along = start
    let side = view.getInt16(i + 11, true)
    let h = view.getInt16(i + 13, true)
    const pts = [{
      past: crossingData.firstM + along * crossingData.alongM,
      lat: side * crossingData.sideM,
      h: h * crossingData.heightM
    }]
    i += CROSSING_HEAD_BYTES
    for (let k = 1; k < count; k++, i += 3) {
      along += view.getInt8(i)
      side += view.getInt8(i + 1)
      h += view.getInt8(i + 2)
      pts.push({
        past: crossingData.firstM + along * crossingData.alongM,
        lat: side * crossingData.sideM,
        h: h * crossingData.heightM
      })
    }
    const kind = CROSSING_KINDS[head & 3]
    if (cls <= 1 && (kind === 'over' || kind === 'under')) {
      const mp = pts[Math.min(mid, pts.length - 1)]
      out.push({
        kind,
        cls,
        halfM: round2(halfM),
        oneway: (head & 4) > 0,
        pastM: mp.past,
        km: round2(mp.past / 1000),
        hM: round1(mp.h)
      })
    }
  }
  return out
}

/**
 * Merge overlapping `±halfKm` windows around major highway crossings so divided carriageways collapse cleanly.
 */
export function mergeHighwayCrossingWindows(crossings = [], { legKm, halfKm = HIGHWAY_HALF_KM } = {}) {
  if (!crossings.length) return []
  const raw = crossings
    .map((c) => {
      const centerKm = c.km ?? c.pastM / 1000
      const fromKm = Math.max(0, centerKm - halfKm)
      const toKm = Number.isFinite(legKm) ? Math.min(legKm, centerKm + halfKm) : centerKm + halfKm
      return { centerKm, fromKm, toKm, cls: c.cls, kind: c.kind }
    })
    .sort((a, b) => a.fromKm - b.fromKm || a.toKm - b.toKm)

  const merged = []
  for (const w of raw) {
    const prev = merged[merged.length - 1]
    if (prev && w.fromKm <= prev.toKm) {
      prev.toKm = Math.max(prev.toKm, w.toKm)
      prev.centers.push(w.centerKm)
      prev.minCls = Math.min(prev.minCls, w.cls)
      prev.kinds.add(w.kind)
    } else {
      merged.push({
        fromKm: w.fromKm,
        toKm: w.toKm,
        centers: [w.centerKm],
        minCls: w.cls,
        kinds: new Set([w.kind])
      })
    }
  }

  return merged.map((m) => {
    const avgCenter = m.centers.reduce((s, v) => s + v, 0) / m.centers.length
    const kindLabel = [...m.kinds].sort().join('/')
    const count = m.centers.length
    const spanStr = m.toKm - m.fromKm > halfKm * 2 + 0.05
      ? `${round2(m.fromKm)}–${round2(m.toKm)} km`
      : `${round2(avgCenter)} ± ${halfKm} km`
    return {
      id: `hwy:${round2(avgCenter)}`,
      label: `Highway cls${m.minCls} ${kindLabel} (${spanStr}, ${count}x)`,
      fromKm: round2(m.fromKm),
      toKm: round2(m.toKm),
      centerKm: round2(avgCenter),
      minCls: m.minCls,
      kinds: [...m.kinds].sort(),
      count
    }
  })
}

/**
 * Pure aggregation of open-line suspects globally, in 2-min dep/arr windows (`0–5 km` & last `5 km`),
 * `±1 km` around every landmark bridge, AND `±0.5 km` around every major highway crossing (`cls <= 1`).
 */
export function aggregateSuspectWindows({
  suspects = [],
  legKm,
  landmarks = [],
  highwayWindows = [],
  depWindowKm = DEP_WINDOW_KM,
  arrWindowKm = ARR_WINDOW_KM,
  landmarkHalfKm = LANDMARK_HALF_KM
} = {}) {
  const byKind = {}
  for (const s of suspects) byKind[s.kind] = (byKind[s.kind] ?? 0) + 1

  const thingInTrain = byKind['thing-in-train'] ?? 0
  const landOverRail = byKind['land-over-rail'] ?? 0
  const missingLandmarkGlbs = landmarks.filter((lm) => lm.glbExists === false).map((lm) => lm.id)

  const depEnd = Math.min(depWindowKm, legKm)
  const arrStart = Math.max(0, legKm - arrWindowKm)
  const windows = [
    summarizeWindow('dep-2min', `Departure (0–${round1(depEnd)} km)`, 0, depEnd, suspects),
    summarizeWindow('arr-2min', `Arrival (${round1(arrStart)}–${round1(legKm)} km)`, arrStart, legKm, suspects),
    ...landmarks.map((lm) => {
      const centerKm = lm.pastM / 1000
      const a = Math.max(0, centerKm - landmarkHalfKm)
      const b = Math.min(legKm, centerKm + landmarkHalfKm)
      return summarizeWindow(`lm:${lm.id}`, `Landmark ${lm.id} (${round1(centerKm)} ± ${landmarkHalfKm} km)`, a, b, suspects)
    }),
    ...highwayWindows.map((hw) =>
      summarizeWindow(hw.id, hw.label, hw.fromKm, hw.toKm, suspects)
    )
  ]

  const failures = []
  const warnings = []
  if (thingInTrain > 0) failures.push(`${thingInTrain} thing-in-train suspect(s) on leg (must be 0)`)
  if (landOverRail > 0) failures.push(`${landOverRail} land-over-rail suspect(s) on leg (must be 0)`)
  if (missingLandmarkGlbs.length > 0) failures.push(`missing landmark GLB(s): ${missingLandmarkGlbs.join(', ')}`)

  for (const w of windows) {
    if (w.highSeverityCount > 0) {
      const hiKinds = Object.entries(w.byKind)
        .filter(([k]) => HIGH_SEVERITY_SUSPECT_KINDS.has(k))
        .map(([k, v]) => `${k}:${v}`)
        .join(', ')
      warnings.push(`${w.label}: ${w.highSeverityCount} high-severity suspect(s) [${hiKinds}] (${w.total} total) — verify & fix before Pass-1 signoff`)
    } else if (w.total > 0) {
      warnings.push(`${w.label}: ${w.total} suspect(s) [${Object.entries(w.byKind).map(([k, v]) => `${k}:${v}`).join(', ')}]`)
    }
  }

  const windowedTotal = windows.reduce((sum, w) => sum + w.total, 0)
  const windowedHighSev = windows.reduce((sum, w) => sum + w.highSeverityCount, 0)
  const status = failures.length > 0 ? 'FAIL' : warnings.length > 0 ? 'WARN' : 'PASS'
  const hwyNote = highwayWindows.length > 0 ? `, hwy=${highwayWindows.length}` : ''
  const summary = `global=${suspects.length} (thing-in-train=${thingInTrain}, land-over-rail=${landOverRail}); windows=${windows.length} (${windowedTotal} hits, ${windowedHighSev} high-sev${hwyNote})`

  return {
    status,
    failures,
    warnings,
    totalSuspects: suspects.length,
    thingInTrain,
    landOverRail,
    byKind,
    missingLandmarkGlbs,
    highwayWindowCount: highwayWindows.length,
    windows,
    summary
  }
}

/**
 * Verify that `src/generated/lines/index.ts` does not statically import any line module.
 */
export function checkLazyLineImports({ root = ROOT, legId, indexSource = null, presentModules = null } = {}) {
  const idxPath = join(root, 'src/generated/lines/index.ts')
  const text = indexSource ?? (existsSync(idxPath) ? readFileSync(idxPath, 'utf8') : null)
  if (text == null) {
    return {
      status: 'FAIL',
      failures: ['src/generated/lines/index.ts is missing'],
      warnings: [],
      staticImports: [],
      unwiredModules: [],
      summary: 'src/generated/lines/index.ts missing'
    }
  }

  const failures = []
  const warnings = []
  const staticImports = []
  const moduleAlternation = LINE_MODULE_NAMES.join('|')
  const legStaticRe = new RegExp(`^\\s*import\\s+(?!type\\b)[^;\\n]*['"]\\./${legId}/(?:${moduleAlternation})(?:\\.ts)?['"]`, 'gm')
  for (const m of text.matchAll(legStaticRe)) staticImports.push(m[0].trim())

  if (staticImports.length > 0) {
    failures.push(`Static import(s) found for "${legId}" in src/generated/lines/index.ts: ${staticImports.join(' | ')}`)
  }

  const genDir = join(root, `src/generated/lines/${legId}`)
  const mods = presentModules ?? (existsSync(genDir)
    ? LINE_MODULE_NAMES.filter((m) => existsSync(join(genDir, `${m}.ts`)))
    : [])
  const unwiredModules = []
  for (const mod of mods) {
    const dynRe = new RegExp(`import\\(\\s*['"]\\./${legId}/${mod}['"]\\s*\\)`)
    if (!dynRe.test(text)) unwiredModules.push(mod)
  }
  if (unwiredModules.length > 0) {
    warnings.push(`Generated module(s) for "${legId}" not dynamically imported in index.ts: ${unwiredModules.join(', ')}`)
  }

  const status = failures.length > 0 ? 'FAIL' : warnings.length > 0 ? 'WARN' : 'PASS'
  const summary = failures.length > 0
    ? `${staticImports.length} static import(s) detected`
    : unwiredModules.length > 0
      ? `0 static imports; ${unwiredModules.length} module(s) not wired in index.ts`
      : `0 static imports (${mods.length} lazy dynamic import(s) verified)`

  return { status, failures, warnings, staticImports, unwiredModules, summary }
}

function runSuspectsSubprocess(root, fromStation) {
  const dir = mkdtempSync(join(tmpdir(), 'cw-pass1-'))
  const outFile = join(dir, 'suspects.json')
  try {
    const res = spawnSync(
      process.execPath,
      [join(root, 'tools/station-refs/suspects.mjs'), '--line', fromStation, '--json', outFile, '--limit', '0'],
      { cwd: root, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 }
    )
    if (res.status !== 0 || !existsSync(outFile)) {
      const errMsg = (res.stderr || res.stdout || '').trim().split('\n').slice(-4).join(' | ')
      return { ok: false, error: errMsg || `suspects.mjs exited with ${res.status}`, suspects: [] }
    }
    const suspects = JSON.parse(readFileSync(outFile, 'utf8'))
    return { ok: true, suspects }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * Run the complete Pass-1 v3 gate for a leg and/or station.
 */
export async function verifyPass1({
  root = ROOT,
  leg = null,
  station = null,
  strict = false,
  suspectsJson = null,
  suspectsRows = null,
  skipSuspects = false
} = {}) {
  if (!leg && !station) {
    throw new Error('Specify --leg <west>-<east> and/or --station <id>.')
  }

  const lineCfg = leg && existsSync(join(root, `tools/station-refs/lines/${leg}.json`))
    ? JSON.parse(readFileSync(join(root, `tools/station-refs/lines/${leg}.json`), 'utf8'))
    : null
  const fromStation = lineCfg?.from ?? null
  const toStation = lineCfg?.to ?? null
  const legM = lineCfg?.legM ?? null
  const legKm = Number.isFinite(legM) ? round2(legM / 1000) : null

  const genDir = leg ? join(root, `src/generated/lines/${leg}`) : null
  const loadGen = async (name) => {
    if (!genDir) return null
    const p = join(genDir, `${name}.ts`)
    return existsSync(p) ? import(pathToFileURL(p).href) : null
  }
  const [roadsMod, scapeMod, profileMod, crossingsMod] = leg
    ? await Promise.all([loadGen('roads'), loadGen('scape'), loadGen('profile'), loadGen('crossings')])
    : [null, null, null, null]

  const rows = []
  const failures = []
  const warnings = []
  const record = (check, result) => {
    rows.push({ check, status: result.status, summary: result.summary })
    for (const f of result.failures ?? []) failures.push(`[${check}] ${f}`)
    for (const w of result.warnings ?? []) warnings.push(`[${check}] ${w}`)
  }

  // 1. Pre-bake config check
  let configResult = null
  if (leg) {
    configResult = checkPass1Config({ root, legId: leg, lineCfg, strict, roadsMod })
    record('Pre-bake config', configResult)
  }

  // 2. Hero GLB / Blender material-key audit
  const matRules = loadHeroMaterialRules(root)
  const heroAudits = []
  const heroTargets = []
  if (station) heroTargets.push({ id: station, owned: true })
  if (fromStation && !heroTargets.some((t) => t.id === fromStation)) heroTargets.push({ id: fromStation, owned: true })
  if (toStation && !heroTargets.some((t) => t.id === toStation)) heroTargets.push({ id: toStation, owned: false })

  const heroFailures = []
  const heroWarnings = []
  for (const t of heroTargets) {
    const res = auditHeroMaterials({ root, stationId: t.id, rules: matRules })
    heroAudits.push({ ...res, owned: t.owned })
    if (res.status === 'FAIL') {
      if (t.owned) heroFailures.push(res.summary)
      else heroWarnings.push(`arrival hub (non-owned) ${res.summary}`)
    } else if (res.status === 'WARN') {
      heroWarnings.push(res.summary)
    }
  }
  const heroResult = {
    status: heroFailures.length > 0 ? 'FAIL' : heroWarnings.length > 0 ? 'WARN' : 'PASS',
    failures: heroFailures,
    warnings: heroWarnings,
    audits: heroAudits,
    summary: heroAudits.map((a) => a.summary).join('; ')
  }
  record('Hero GLB materials', heroResult)

  // 3. Station bearing & frame parity
  const urbanGuards = parseUrbanCoverGuards({ root })
  const bearingResult = checkStationBearings({
    root,
    legId: leg,
    fromStation,
    toStation,
    extraStations: station ? [station] : [],
    reversalStations: urbanGuards.reversalStations
  })
  record('Station bearings', bearingResult)

  // 4. Station-approach urban tunnel cover guard
  let tunnelResult = null
  if (leg) {
    tunnelResult = checkApproachTunnels({
      root,
      legId: leg,
      fromStation,
      toStation,
      legM,
      tunnels: profileMod?.TUNNELS ?? null,
      urbanGuards
    })
    record('Urban tunnel cover', {
      ...tunnelResult,
      failures: tunnelResult.unguarded.map((u) => `[${u.startM}..${u.endM}m] (${u.lengthM} m): ${u.reason}`),
      warnings: []
    })
  }

  // 5. Terrain voids & rail profile grade
  let terrainResult = null
  if (leg) {
    terrainResult = await checkTerrainVoids({ root, legId: leg, fromStation, toStation, legM, scapeMod, profileMod })
    record('Terrain voids/grade', terrainResult)
  }

  // 6. Windowed suspects aggregation (global + dep/arr 5 km + landmark ±1 km + highway cls<=1 ±0.5 km)
  let suspectsResult = null
  const highwayCrossings = crossingsMod?.CROSSINGS ? extractHighwayCrossings(crossingsMod.CROSSINGS) : []
  const highwayWindows = mergeHighwayCrossingWindows(highwayCrossings, { legKm: legKm ?? undefined })
  if (leg) {
    const landmarks = readLandmarksStatic(root, leg)
    if (suspectsRows !== null) {
      if (!Array.isArray(suspectsRows)) throw new Error('suspectsRows must be the full-leg rows array')
      suspectsResult = aggregateSuspectWindows({ suspects: suspectsRows, legKm: legKm ?? 0, landmarks, highwayWindows })
    } else if (skipSuspects) {
      suspectsResult = {
        status: 'WARN',
        failures: [],
        warnings: ['skipped suspects run (--skip-suspects)'],
        totalSuspects: null,
        thingInTrain: null,
        landOverRail: null,
        byKind: {},
        missingLandmarkGlbs: landmarks.filter((l) => !l.glbExists).map((l) => l.id),
        highwayWindowCount: highwayWindows.length,
        windows: [],
        summary: `skipped (--skip-suspects)${highwayWindows.length > 0 ? `; hwyWindows=${highwayWindows.length}` : ''}`
      }
      if (suspectsResult.missingLandmarkGlbs.length > 0) {
        suspectsResult.status = 'FAIL'
        suspectsResult.failures.push(`missing landmark GLB(s): ${suspectsResult.missingLandmarkGlbs.join(', ')}`)
      }
    } else if (suspectsJson) {
      const loaded = JSON.parse(readFileSync(resolve(suspectsJson), 'utf8'))
      suspectsResult = aggregateSuspectWindows({ suspects: loaded, legKm: legKm ?? 0, landmarks, highwayWindows })
    } else if (fromStation) {
      const sub = runSuspectsSubprocess(root, fromStation)
      if (!sub.ok) {
        suspectsResult = {
          status: 'WARN',
          failures: [],
          warnings: [`suspects.mjs unavailable for "${fromStation}" (add station to openStations.ts first): ${sub.error}`],
          totalSuspects: null,
          thingInTrain: null,
          landOverRail: null,
          byKind: {},
          missingLandmarkGlbs: landmarks.filter((l) => !l.glbExists).map((l) => l.id),
          highwayWindowCount: highwayWindows.length,
          windows: [],
          summary: `not yet open in openStations.ts (${sub.error.slice(0, 72)})`
        }
        if (suspectsResult.missingLandmarkGlbs.length > 0) {
          suspectsResult.status = 'FAIL'
          suspectsResult.failures.push(`missing landmark GLB(s): ${suspectsResult.missingLandmarkGlbs.join(', ')}`)
        }
      } else {
        suspectsResult = aggregateSuspectWindows({ suspects: sub.suspects, legKm: legKm ?? 0, landmarks, highwayWindows })
      }
    }
    if (suspectsResult) record('Windowed suspects', suspectsResult)
  }

  // 7. Lazy-loading check
  let lazyResult = null
  if (leg) {
    lazyResult = checkLazyLineImports({ root, legId: leg })
    record('Lazy line imports', lazyResult)
  }

  const overallStatus = failures.length > 0 ? 'FAIL' : warnings.length > 0 ? 'WARN' : 'PASS'

  return {
    leg,
    station,
    fromStation,
    toStation,
    legKm,
    strict,
    overallStatus,
    rows,
    failures,
    warnings,
    checks: {
      config: configResult,
      heroMaterials: heroResult,
      bearings: bearingResult,
      tunnels: tunnelResult,
      terrain: terrainResult,
      suspects: suspectsResult,
      lazyImports: lazyResult
    }
  }
}

export function formatPass1Report(report) {
  const lines = [
    `# Pass-1 Readiness Report: \`${report.leg ?? report.station}\``,
    `- **Scope:** ${report.leg ? `leg \`${report.leg}\` (\`${report.fromStation ?? '?'}\` -> \`${report.toStation ?? '?'}\`, ${report.legKm ?? '?'} km)` : `station \`${report.station}\``}${report.strict ? ' · `--strict`' : ''}`,
    `- **Overall:** **${report.overallStatus}** (failures: ${report.failures.length}, warnings: ${report.warnings.length})`,
    '',
    '## Pass-1 Readiness Table',
    '| Check | Status | Summary |',
    '| --- | :---: | --- |',
    ...report.rows.map((r) => `| ${r.check} | **${r.status}** | ${r.summary} |`)
  ]

  const windows = report.checks.suspects?.windows ?? []
  if (windows.length > 0) {
    const coreWins = windows.filter((w) => !w.id.startsWith('hwy:'))
    const hwyWins = windows.filter((w) => w.id.startsWith('hwy:'))
    const rankedHwy = [...hwyWins].sort((a, b) =>
      b.highSeverityCount - a.highSeverityCount || b.total - a.total || a.fromKm - b.fromKm
    )
    const shownHwy = rankedHwy.slice(0, MAX_MARKDOWN_HWY_WINDOWS)
    const shown = [...coreWins, ...shownHwy]
    const omittedHwy = hwyWins.length - shownHwy.length
    lines.push(
      '',
      '## Windowed Suspect Breakdown (2-min Dep/Arr + Landmark ±1 km + Highway cls<=1 ±0.5 km)',
      '| Window | Range (km) | Total | High-Sev | Breakdown |',
      '| --- | --- | ---: | ---: | --- |',
      ...shown.map((w) => {
        const kinds = Object.entries(w.byKind).map(([k, v]) => `${k}:${v}`).join(', ') || 'clean'
        return `| ${w.label} | ${w.fromKm}–${w.toKm} | ${w.total} | ${w.highSeverityCount} | ${kinds} |`
      })
    )
    if (omittedHwy > 0) {
      lines.push(`- _+${omittedHwy} additional lower-severity highway crossing window(s) omitted; run with \`--json\` for full list._`)
    }
  }

  const hwyCount = report.checks.suspects?.highwayWindowCount ?? 0
  lines.push(
    '',
    '## Visual Capture Checklist',
    '- **Real-world reference BEFORE fixing:** verify satellite/aerial layout and photo references (flat traffic circle vs grade-separated deck vs retaining wall) before editing or rebaking any road, highway, bridgehead, ramp, or interchange — never patch blind from `suspects` counts alone.',
    `- **Dual angles for interchanges & bridgeheads:** capture BOTH **(a) a bird's-eye top-down overview** (ramp/deck connectivity) AND **(b) a tight road-level close-up** for every \`cls <= 1\` highway overpass/interchange (${hwyCount} merged window(s) on this leg), traffic circle, or bridge approach touched, plus **1–2 dense town/station road intersections** (missing ramps, twisted decks, floating guardrails, broken curbs, buried signal poles).`,
    '- Capture **moving `INTERIOR` / seated `WINDOW` progression** (not static exterior stills only) through **dep/arr 2-min windows**, **every landmark bridge**, and **`cls <= 1` highway crossings** — checking pop-ins, window shadows/spills, eye-height clipping/floating, and smooth motion.',
    '- **NO "better than before" PASS:** improvement over a prior screenshot never passes review. Any visible **stub road plunging into a wall, kinked/floating guardrail, colliding/stacked masonry retaining walls, hollow tented deck, or unnatural roller-coaster hump** is an automatic **FAIL**, even if pre-existing or `suspects` counts dropped.'
  )

  if (report.failures.length > 0) {
    lines.push('', '## Failures', ...report.failures.map((f) => `- ${f}`))
  }
  if (report.warnings.length > 0) {
    lines.push('', '## Warnings', ...report.warnings.map((w) => `- ${w}`))
  }

  return `${lines.join('\n')}\n`
}

function parseArgs(argv) {
  const opts = { leg: null, station: null, json: false, strict: false, suspectsJson: null, skipSuspects: false, help: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--help' || a === '-h') opts.help = true
    else if (a === '--json') opts.json = true
    else if (a === '--strict') opts.strict = true
    else if (a === '--skip-suspects') opts.skipSuspects = true
    else if (a === '--leg') opts.leg = argv[++i] ?? null
    else if (a === '--station') opts.station = argv[++i] ?? null
    else if (a === '--suspects-json') opts.suspectsJson = argv[++i] ?? null
    else throw new Error(`Unknown option: ${a}`)
  }
  return opts
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    console.log('Usage: node tools/station-refs/verifyPass1.mjs --leg <west>-<east> [--station <id>] [--strict] [--json] [--suspects-json <file>] [--skip-suspects]')
    process.exit(0)
  }
  const report = await verifyPass1(opts)
  if (opts.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  else process.stdout.write(formatPass1Report(report))
  if (opts.strict && report.overallStatus === 'FAIL') process.exit(1)
}
