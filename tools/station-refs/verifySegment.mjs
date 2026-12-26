#!/usr/bin/env node
/**
 * Focused non-GPU verifier scoped to one 20 km x 5 km (±2.5 km lateral) corridor segment.
 * Inspects generated roads, crossings, bridges/tunnels, buildings/landmarks, terrain scape/profile,
 * and in-slice station hero/signage readiness without launching a browser.
 *
 * Usage:
 *   node tools/station-refs/verifySegment.mjs --line providence-boston --from 0 --to 20
 *   node tools/station-refs/verifySegment.mjs --segment providence-boston-s01 --json
 *   node tools/station-refs/verifySegment.mjs --line erie-buffalo --from 20 --to 40 --width-km 5
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { DEFAULT_WIDTH_KM, planCorridorSegments } from './planSegments.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

const ROAD_CLASS_BUCKETS = [
  'motorway_trunk', 'motorway_trunk',
  'primary_secondary', 'primary_secondary',
  'tertiary_residential', 'tertiary_residential', 'tertiary_residential',
  'service_path', 'service_path', 'service_path', 'service_path',
  'farm_track'
]
const CROSSING_KINDS = ['over', 'under', 'level', 'water']
const PATH_CLS = 11
const RAIL_PROFILE_STEP_M = 100
const MIN_ROAD_UNDERPASS_M = 4.6
const MIN_PATH_UNDERPASS_M = 2.4
const MIN_OVERBRIDGE_CLEAR_M = 5.65
const MAX_LEVEL_OFFSET_M = 0.6
const OVERSIZED_FOOTPRINT_M2 = 2_500
const OVERSIZED_DIM_M = 80
const OVERSIZED_HEIGHT_M = 35
/** Farther out a plain box does not show from the seat. */
const OVERSIZED_WITHIN_M = 600
const TERRAIN_VOID_M = -150
const TERRAIN_SPIKE_M = 120
const MAX_RAIL_GRADE_PER_MILLE = 45

const round1 = (v) => Math.round(v * 10) / 10
const round2 = (v) => Math.round(v * 100) / 100
const pct = (part, total) => (total > 0 ? round1((part / total) * 100) : 0)

function decodeBase64Bytes(b64) {
  return Uint8Array.from(Buffer.from(b64, 'base64'))
}

function decodeRoadsPayload(d) {
  const b = decodeBase64Bytes(d.data)
  const signed = (v, bits) => (v << (32 - bits)) >> (32 - bits)
  const roads = []
  let start = 0
  for (let i = 0; i < b.length;) {
    const head = b[i]
    const cls = head & 15
    const oneway = (head & 16) > 0
    const junction = (head & 32) > 0
    const ownWidth = (head & 64) > 0
    const bridge = (head & 128) > 0
    const halfM = ownWidth ? b[++i] / 8 : 0
    const count = b[i + 1]
    start += b[i + 2] | (b[i + 3] << 8)
    let along = start
    let side = signed(b[i + 4] | (b[i + 5] << 8), 16)
    i += 6
    const points = [[d.firstM + along * d.alongM, side * d.sideM]]
    for (let k = 1; k < count; k++, i += 2) {
      along += signed(b[i], 8)
      side += signed(b[i + 1], 8)
      points.push([d.firstM + along * d.alongM, side * d.sideM])
    }
    let minPast = Infinity, maxPast = -Infinity, minAbsLat = Infinity
    for (const [p, l] of points) {
      if (p < minPast) minPast = p
      if (p > maxPast) maxPast = p
      if (Math.abs(l) < minAbsLat) minAbsLat = Math.abs(l)
    }
    roads.push({ cls, oneway, junction, ownWidth, bridge, halfM, count, points, from: minPast, to: maxPast, minAbsLat })
  }
  return { roads, levelM: d.levelM ?? [] }
}

function decodeCrossingsPayload(d) {
  const b = decodeBase64Bytes(d.data)
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const out = []
  let start = 0
  for (let i = 0; i < b.length;) {
    const head = b[i]
    const cls = b[i + 1]
    const halfM = b[i + 2] * d.halfM
    const count = b[i + 3]
    const mid = b[i + 4]
    start += view.getUint16(i + 9, true)
    let along = start
    let side = view.getInt16(i + 11, true)
    let h = view.getInt16(i + 13, true)
    const points = [{ past: d.firstM + along * d.alongM, lat: side * d.sideM, h: h * d.heightM }]
    i += 15
    for (let k = 1; k < count; k++, i += 3) {
      along += view.getInt8(i)
      side += view.getInt8(i + 1)
      h += view.getInt8(i + 2)
      points.push({ past: d.firstM + along * d.alongM, lat: side * d.sideM, h: h * d.heightM })
    }
    const kind = CROSSING_KINDS[head & 3]
    const midPt = points[Math.min(mid, points.length - 1)]
    const from = Math.min(...points.map((p) => p.past))
    const to = Math.max(...points.map((p) => p.past))
    out.push({ kind, cls, halfM, oneway: (head & 4) > 0, midPast: midPt.past, midH: midPt.h, from, to })
  }
  return {
    crossings: out,
    mouths: d.mouths ?? [],
    wideSpans: d.wideSpans ?? [],
    piers: d.piers ?? [],
    legs: d.legs ?? [],
    yards: d.yards ?? []
  }
}

function decodeTownsPayload(d) {
  const b = decodeBase64Bytes(d.data)
  const fl = d.flags ? decodeBase64Bytes(d.flags) : null
  const n = d.count
  const houses = []
  let along = 0
  for (let i = 0; i < n; i++) {
    along += b[i]
    houses.push({
      past: d.firstM + along * d.alongM,
      lateralM: (((b[n + i] | (b[2 * n + i] << 8)) << 16) >> 16) * d.sideM,
      lengthM: b[4 * n + i] * d.sizeM,
      widthM: b[5 * n + i] * d.sizeM,
      heightM: b[6 * n + i] * d.heightM,
      flags: fl ? fl[i] : null
    })
  }
  return { houses, hasFlagsArray: Boolean(fl) }
}

/** Parse landmark entries from `src/generated/lines/<id>/landmarks.ts` without evaluating `?url` imports. */
function readLandmarksStatic(root, lineId) {
  const file = join(root, `src/generated/lines/${lineId}/landmarks.ts`)
  if (!existsSync(file)) return []
  const text = readFileSync(file, 'utf8')
  const urlMap = new Map()
  for (const m of text.matchAll(/import\s+(\w+)\s+from\s+'([^']+?)(?:\?url)?'/g)) {
    urlMap.set(m[1], m[2])
  }
  const out = []
  for (const block of text.matchAll(/\{([^{}]+id:\s*'[^']+'[^{}]+)\}/g)) {
    const body = block[1]
    const id = /id:\s*'([^']+)'/.exec(body)?.[1]
    const pastM = Number(/pastM:\s*([-\d.]+)/.exec(body)?.[1])
    const lateralM = Number(/lateralM:\s*([-\d.]+)/.exec(body)?.[1])
    const excludeAlongHalfM = Number(/excludeAlongHalfM:\s*([-\d.]+)/.exec(body)?.[1] ?? 0)
    const excludeSideHalfM = Number(/excludeSideHalfM:\s*([-\d.]+)/.exec(body)?.[1] ?? 0)
    const urlVar = /url:\s*(\w+)/.exec(body)?.[1]
    const relGlb = urlVar ? urlMap.get(urlVar) : null
    const glbPath = relGlb ? resolve(dirname(file), relGlb) : null
    const glbExists = Boolean(glbPath && existsSync(glbPath))
    const glbBytes = glbExists ? statSync(glbPath).size : 0
    if (id && Number.isFinite(pastM)) {
      out.push({ id, pastM, lateralM, excludeAlongHalfM, excludeSideHalfM, glbExists, glbBytes })
    }
  }
  return out
}

/** Parse `OPEN_STATION_SIGNAGE` metadata from `src/stations/stationSignage.ts` statically. */
function readStationSignageStatic(root) {
  const file = join(root, 'src/stations/stationSignage.ts')
  if (!existsSync(file)) return new Map()
  const text = readFileSync(file, 'utf8')
  const start = text.indexOf('export const OPEN_STATION_SIGNAGE')
  if (start < 0) return new Map()
  const slice = text.slice(start)
  const map = new Map()
  for (const m of slice.matchAll(/id:\s*'([^']+)',[\s\S]*?style:\s*'([^']+)',[\s\S]*?primary:\s*'([^']+)',[\s\S]*?photoRef:\s*'([^']+)',[\s\S]*?verified:\s*'(photo|estimated)'/g)) {
    map.set(m[1], { id: m[1], style: m[2], primary: m[3], photoRef: m[4], verified: m[5] })
  }
  return map
}

async function loadGeneratedTs(root, relPath) {
  const abs = join(root, relPath)
  if (!existsSync(abs)) return null
  return import(pathToFileURL(abs).href)
}

function checkLazyLineImport(root, lineId) {
  const idxPath = join(root, 'src/generated/lines/index.ts')
  if (!existsSync(idxPath)) return { ok: false, reason: 'src/generated/lines/index.ts missing' }
  const text = readFileSync(idxPath, 'utf8')
  const staticRe = new RegExp(`^import\\s+.*['"]\\./${lineId}/`, 'm')
  return { ok: !staticRe.test(text), hasStaticImport: staticRe.test(text) }
}

/**
 * Run non-GPU static verification across all 6 refinement lenses for one corridor slice.
 */
export async function verifySegment({
  root = ROOT,
  line = null,
  segment = null,
  fromKm = null,
  toKm = null,
  widthKm = DEFAULT_WIDTH_KM
} = {}) {
  const plan = planCorridorSegments(root, { widthKm })
  let matchedSeg = null
  let matchedLeg = null

  if (segment) {
    for (const leg of plan.legs) {
      const found = leg.segments.find((s) => s.id === segment)
      if (found) {
        matchedSeg = found
        matchedLeg = leg
        break
      }
    }
    if (!matchedLeg) throw new Error(`Unknown segment ID "${segment}". Run planSegments.mjs to list valid IDs.`)
  } else {
    if (!line) throw new Error('Specify --segment <id> or --line <lineId|fromStation> --from <km> --to <km>.')
    matchedLeg = plan.legs.find((l) => l.id === line || l.from === line)
    if (!matchedLeg) throw new Error(`Unknown open line "${line}". Known: ${plan.legs.map((l) => l.id).join(', ')}`)
  }

  const startKm = round2(fromKm != null ? Number(fromKm) : matchedSeg ? matchedSeg.startKm : 0)
  const endKm = round2(toKm != null ? Number(toKm) : matchedSeg ? matchedSeg.endKm : matchedLeg.legKm)
  if (!Number.isFinite(startKm) || !Number.isFinite(endKm) || startKm < 0 || endKm <= startKm) {
    throw new Error(`Invalid km range [${startKm}, ${endKm}] for line ${matchedLeg.id}`)
  }

  const fromM = startKm * 1000
  const toM = endKm * 1000
  const lateralHalfM = (widthKm / 2) * 1000
  const lineCfg = JSON.parse(readFileSync(join(root, matchedLeg.lineFile), 'utf8'))

  const defects = []
  const warnings = []
  const missingData = []

  // --- Lens 1: Station presence & signage ---
  const signageMap = readStationSignageStatic(root)
  const portlandSitesPath = join(root, 'src/world/boston/portland/sites.json')
  const portlandSitesText = existsSync(portlandSitesPath) ? readFileSync(portlandSitesPath, 'utf8') : ''
  const PORTLAND_PACK_ALIAS = {
    'portland-me': 'r2-portland-transportation-center',
    freeport: 'r2-freeport',
    brunswick: 'r2-brunswick'
  }
  const stationsInSlice = []
  const checkStation = (id, km, role) => {
    const heroFile = id === 'boston-south' && !existsSync(join(root, `public/stations/${id}.hero.glb`))
      ? join(root, 'src/world/boston/boston-terminal.glb')
      : join(root, `public/stations/${id}.hero.glb`)
    const kitFile = join(root, `public/stations/${id}.json`)
    const terrainFile = join(root, `public/stations/${id}.terrain.json`)
    const archFile = join(root, `docs/landscape/stations/arch/${id}.arch.json`)
    const packAlias = PORTLAND_PACK_ALIAS[id]
    const hasBranchPlan = Boolean(packAlias && portlandSitesText.includes(packAlias))
    const signage = signageMap.get(id) ?? null
    const info = {
      id,
      km: round2(km),
      role,
      hasHeroGlb: existsSync(heroFile),
      heroBytes: existsSync(heroFile) ? statSync(heroFile).size : 0,
      hasKit: existsSync(kitFile),
      hasBranchPlan,
      hasTerrain: existsSync(terrainFile),
      hasArchSpec: existsSync(archFile),
      signagePresent: Boolean(signage),
      signageVerified: signage?.verified ?? null,
      signageStyle: signage?.style ?? null
    }
    stationsInSlice.push(info)
    if (role === 'owned') {
      if (!info.hasHeroGlb && !info.hasKit && !info.hasBranchPlan) {
        defects.push(`[station] owned station "${id}" lacks hero GLB, kit JSON, and branch stationPlan entry`)
      }
      if (!info.signagePresent) defects.push(`[station] owned station "${id}" missing OPEN_STATION_SIGNAGE entry in src/stations/stationSignage.ts`)
      else if (info.signageVerified !== 'photo') warnings.push(`[station] owned station "${id}" signage is marked "${info.signageVerified}" (needs photo verification)`)
    }
  }
  if (startKm <= 0.01) checkStation(matchedLeg.from, 0, 'owned')
  if (endKm >= matchedLeg.legKm - 0.01) {
    checkStation(matchedLeg.to, matchedLeg.legKm, matchedLeg.toIsSectionEnd ? 'owned' : 'arrival-seam')
  }

  // --- Load generated line modules (or Downeaster branch modules in src/world/boston/portland/towns/) ---
  const PORTLAND_BRANCH_LEGS = {
    'boston-portland': { prefix: 'north', pastOffsetM: 0 },
    'portland-freeport': { prefix: 'coast', pastOffsetM: 182757.505 },
    'freeport-brunswick': { prefix: 'coast', pastOffsetM: 212642.414 }
  }
  const branchSpec = PORTLAND_BRANCH_LEGS[matchedLeg.id] ?? null
  const genBase = branchSpec ? 'src/world/boston/portland/towns' : `src/generated/lines/${matchedLeg.id}`
  const hasGeneratedDir = existsSync(join(root, genBase))
  const [roadsMod, crossingsMod, townsMod, scapeMod, profileMod] = hasGeneratedDir
    ? branchSpec
      ? await Promise.all([
          loadGeneratedTs(root, `${genBase}/${branchSpec.prefix}Roads.ts`),
          loadGeneratedTs(root, `${genBase}/${branchSpec.prefix}Crossings.ts`),
          loadGeneratedTs(root, `${genBase}/${branchSpec.prefix}.ts`),
          Promise.resolve(null),
          Promise.resolve(null)
        ])
      : await Promise.all([
          loadGeneratedTs(root, `${genBase}/roads.ts`),
          loadGeneratedTs(root, `${genBase}/crossings.ts`),
          loadGeneratedTs(root, `${genBase}/towns.ts`),
          loadGeneratedTs(root, `${genBase}/scape.ts`),
          loadGeneratedTs(root, `${genBase}/profile.ts`)
        ])
    : [null, null, null, null, null]

  const sliceFromM = branchSpec ? fromM + branchSpec.pastOffsetM : fromM
  const sliceToM = branchSpec ? toM + branchSpec.pastOffsetM : toM
  const legPastOffsetM = branchSpec ? branchSpec.pastOffsetM : 0

  if (!hasGeneratedDir) {
    missingData.push(`No ${genBase}/ directory (leg uses branch/alternate geometry; inspect via suspects.mjs --line ${matchedLeg.from})`)
  } else if (branchSpec) {
    if (!roadsMod?.ROADS) missingData.push(`${genBase}/${branchSpec.prefix}Roads.ts missing`)
    if (!crossingsMod?.CROSSINGS) missingData.push(`${genBase}/${branchSpec.prefix}Crossings.ts missing`)
    if (!townsMod?.TOWNS) missingData.push(`${genBase}/${branchSpec.prefix}.ts missing`)
  } else {
    if (!roadsMod?.ROADS) missingData.push(`${genBase}/roads.ts missing`)
    if (!crossingsMod?.CROSSINGS) missingData.push(`${genBase}/crossings.ts missing`)
    if (!townsMod?.TOWNS) missingData.push(`${genBase}/towns.ts missing`)
    if (!scapeMod?.SCAPE) missingData.push(`${genBase}/scape.ts missing`)
    if (!profileMod?.CM) missingData.push(`${genBase}/profile.ts missing`)
  }

  // --- Lens 2: Roads & BRIDGE=128 coverage ---
  let roadsSummary = null
  if (roadsMod?.ROADS) {
    const { roads, levelM } = decodeRoadsPayload(roadsMod.ROADS)
    const inSlice = roads.filter((r) => r.to >= sliceFromM && r.from <= sliceToM && r.minAbsLat <= lateralHalfM)
    const byBucket = { motorway_trunk: 0, primary_secondary: 0, tertiary_residential: 0, service_path: 0, farm_track: 0 }
    let ownWidthCount = 0, onewayCount = 0, junctionCount = 0, bridgeFlagCount = 0, degenerateCount = 0
    for (const r of inSlice) {
      const bucket = ROAD_CLASS_BUCKETS[r.cls] ?? 'service_path'
      byBucket[bucket]++
      if (r.ownWidth) ownWidthCount++
      if (r.oneway) onewayCount++
      if (r.junction) junctionCount++
      if (r.bridge) bridgeFlagCount++
      if (r.count < 2) degenerateCount++
    }
    const levelCrossingsInSlice = levelM.filter((m) => m >= sliceFromM && m <= sliceToM).length
    if (degenerateCount > 0) defects.push(`[roads] ${degenerateCount} degenerate (<2 pt) road entries in slice`)
    if (inSlice.length > 0 && ownWidthCount === 0 && lineCfg.roads?.widths !== 'mapped') {
      warnings.push('[roads] 0 roads have mapped OSM width/lanes bit (roads.widths not set to "mapped")')
    }
    if (byBucket.motorway_trunk > 0 && bridgeFlagCount === 0) {
      warnings.push(`[roads] ${byBucket.motorway_trunk} motorway/trunk segments in slice but 0 carry BRIDGE=128 flag`)
    }
    roadsSummary = {
      count: inSlice.length,
      byBucket,
      ownWidthCount,
      ownWidthPct: pct(ownWidthCount, inSlice.length),
      onewayCount,
      junctionNoPaintCount: junctionCount,
      bridgeFlagCount,
      bridgeFlagPct: pct(bridgeFlagCount, inSlice.length),
      levelCrossingsInSlice,
      gradeSeparatedRoadsOnly: Boolean(lineCfg.crossings?.gradeSeparatedRoadsOnly),
      degenerateCount
    }
  }

  // --- Lens 3: Bridges, Tunnels & Crossings ---
  let bridgesTunnelsSummary = null
  if (profileMod?.CM || crossingsMod?.CROSSINGS) {
    const profBridges = (profileMod?.BRIDGES ?? []).filter(([a, b]) => b >= sliceFromM && a <= sliceToM)
    const profTunnels = (profileMod?.TUNNELS ?? []).filter(([a, b]) => b >= sliceFromM && a <= sliceToM)
    const crossDecoded = crossingsMod?.CROSSINGS ? decodeCrossingsPayload(crossingsMod.CROSSINGS) : null
    const crossInSlice = crossDecoded ? crossDecoded.crossings.filter((c) => c.to >= sliceFromM && c.from <= sliceToM) : []
    const byKind = { over: 0, under: 0, level: 0, water: 0 }
    const lowOverbridges = []
    const lowUnderpasses = []
    const offLevelCrossings = []

    for (const c of crossInSlice) {
      byKind[c.kind]++
      if (c.kind === 'over' && c.midH < MIN_OVERBRIDGE_CLEAR_M) {
        lowOverbridges.push({ km: round2(c.midPast / 1000), clearanceM: round2(c.midH), cls: c.cls })
      } else if (c.kind === 'under') {
        const minClear = c.cls === PATH_CLS ? MIN_PATH_UNDERPASS_M : MIN_ROAD_UNDERPASS_M
        if (Math.abs(c.midH) < minClear) {
          lowUnderpasses.push({ km: round2(c.midPast / 1000), clearanceM: round2(Math.abs(c.midH)), minM: minClear, cls: c.cls })
        }
      } else if (c.kind === 'level' && Math.abs(c.midH) > MAX_LEVEL_OFFSET_M) {
        offLevelCrossings.push({ km: round2(c.midPast / 1000), offsetM: round2(c.midH), cls: c.cls })
      }
    }

    const greatBridges = (lineCfg.greatBridges ?? []).filter((g) => g.midM >= fromM && g.midM <= toM)
    const unbackedProfileBridges = profBridges
      .filter(([a, b]) => b - a >= 25)
      .filter(([a, b]) =>
        !crossInSlice.some((c) => c.to >= a - 25 && c.from <= b + 25) &&
        !greatBridges.some((g) => g.midM >= a - 40 && g.midM <= b + 40)
      )
      .map(([a, b]) => ({ fromKm: round2(a / 1000), toKm: round2(b / 1000), lengthM: Math.round(b - a) }))

    const mouthsInSlice = (crossDecoded?.mouths ?? []).filter((m) => m[0] >= fromM && m[0] <= toM).length
    if (lowOverbridges.length > 0) warnings.push(`[bridges] ${lowOverbridges.length} overbridges below ${MIN_OVERBRIDGE_CLEAR_M} m rail clearance (worst: ${Math.min(...lowOverbridges.map((x) => x.clearanceM))} m)`)
    if (lowUnderpasses.length > 0) warnings.push(`[bridges] ${lowUnderpasses.length} underpasses below road/path clearance`)
    if (offLevelCrossings.length > 0) warnings.push(`[bridges] ${offLevelCrossings.length} level crossings deviate > ${MAX_LEVEL_OFFSET_M} m from rail height`)
    if (unbackedProfileBridges.length > 0) warnings.push(`[bridges] ${unbackedProfileBridges.length} mapped rail bridges (>= 25 m) have no matching crossing/water opening`)

    bridgesTunnelsSummary = {
      profileBridgeCount: profBridges.length,
      profileTunnelCount: profTunnels.length,
      crossingsTotal: crossInSlice.length,
      crossingsByKind: byKind,
      tunnelMouthsInSlice: mouthsInSlice,
      lowOverbridges: lowOverbridges.slice(0, 5),
      lowUnderpasses: lowUnderpasses.slice(0, 5),
      offLevelCrossings: offLevelCrossings.slice(0, 5),
      unbackedProfileBridges: unbackedProfileBridges.slice(0, 5)
    }
  }

  // --- Lens 4 & 5: Environment (buildings, tags, oversized boxes) & Asset Hygiene ---
  const landmarksAll = readLandmarksStatic(root, matchedLeg.id)
  const landmarksInSlice = landmarksAll.filter((l) => l.pastM >= fromM && l.pastM <= toM)
  for (const lm of landmarksInSlice) {
    if (!lm.glbExists) defects.push(`[assets] landmark "${lm.id}" GLB missing on disk`)
  }
  const lazyCheck = checkLazyLineImport(root, matchedLeg.id)
  if (!lazyCheck.ok) defects.push(`[assets] static line import detected in src/generated/lines/index.ts for ${matchedLeg.id}`)

  let environmentSummary = null
  if (townsMod?.TOWNS) {
    const { houses, hasFlagsArray } = decodeTownsPayload(townsMod.TOWNS)
    const inSlice = houses.filter((h) => h.past >= sliceFromM && h.past <= sliceToM && Math.abs(h.lateralM) <= lateralHalfM)
    const nearCount = inSlice.filter((h) => Math.abs(h.lateralM) <= 600).length
    let taggedCount = 0, roofTagged = 0, kindTagged = 0, materialTagged = 0
    const oversizedCandidates = []
    for (const h of inSlice) {
      if (h.flags != null && h.flags !== 0) {
        taggedCount++
        if ((h.flags & 3) !== 0) roofTagged++
        if (((h.flags >> 2) & 7) !== 0) kindTagged++
        if (((h.flags >> 5) & 3) !== 0) materialTagged++
      }
      const areaM2 = h.lengthM * h.widthM
      const isOversized = Math.abs(h.lateralM) <= OVERSIZED_WITHIN_M && (areaM2 >= OVERSIZED_FOOTPRINT_M2 || Math.max(h.lengthM, h.widthM) >= OVERSIZED_DIM_M || h.heightM >= OVERSIZED_HEIGHT_M)
      if (isOversized) {
        const coveredByLandmark = landmarksAll.some(
          (lm) => Math.abs(h.past - lm.pastM) <= lm.excludeAlongHalfM && Math.abs(h.lateralM - lm.lateralM) <= lm.excludeSideHalfM
        )
        if (!coveredByLandmark) {
          oversizedCandidates.push({
            km: round2((h.past - legPastOffsetM) / 1000),
            lateralM: Math.round(h.lateralM),
            lengthM: round1(h.lengthM),
            widthM: round1(h.widthM),
            heightM: round1(h.heightM),
            areaM2: Math.round(areaM2)
          })
        }
      }
    }
    oversizedCandidates.sort((a, b) => b.areaM2 - a.areaM2)
    if (!hasFlagsArray && inSlice.length > 0) {
      warnings.push('[environment] towns.ts has no OSM building flags array (buildingTags not baked)')
    }
    if (oversizedCandidates.length > 0) {
      warnings.push(`[assets] ${oversizedCandidates.length} oversized generic building box(es) within ${OVERSIZED_WITHIN_M} m of the line (largest: ${oversizedCandidates[0].lengthM}x${oversizedCandidates[0].widthM}x${oversizedCandidates[0].heightM} m at km ${oversizedCandidates[0].km})`)
    }
    environmentSummary = {
      buildingsTotal: inSlice.length,
      buildingsNear600m: nearCount,
      hasBuildingFlags: hasFlagsArray,
      taggedCount,
      taggedPct: pct(taggedCount, inSlice.length),
      roofTaggedPct: pct(roofTagged, inSlice.length),
      kindTaggedPct: pct(kindTagged, inSlice.length),
      materialTaggedPct: pct(materialTagged, inSlice.length),
      oversizedGenericCount: oversizedCandidates.length,
      topOversizedGeneric: oversizedCandidates.slice(0, 5),
      dedicatedLandmarksInSlice: landmarksInSlice.length,
      lazyLineImportOk: lazyCheck.ok
    }
  }

  // --- Lens 6: Terrain Calibration (voids, cliff spikes, rail grade, datum) ---
  let terrainSummary = null
  const terrainSource = matchedLeg.terrainSource
  const isEstimatedTerrain = !['3dep', 'swissalti3d', 'massgis', '3dep (portland)'].includes(terrainSource)
  if (isEstimatedTerrain) {
    warnings.push(`[terrain] height source "${terrainSource}" is DEM-based (mark estimated in segment card)`)
  }
  // The line settings name the source of the crossings. The land beside the line has its own source, in the head of scape.ts.
  const landSource = /Heights: ([^.]+)\./.exec(scapeMod ? readFileSync(join(root, `${genBase}/scape.ts`), 'utf8').slice(0, 400) : '')?.[1] ?? null
  if (landSource === 'AWS Terrain Tiles' && !isEstimatedTerrain) {
    warnings.push(`[terrain] the land of scape.ts comes from ${landSource}: mark it estimated. Only the crossings and the measured strip beside the line use "${terrainSource}"`)
  }
  if (scapeMod?.SCAPE) {
    const s = scapeMod.SCAPE
    const heightsBytes = decodeBase64Bytes(s.heights)
    const heights = new Int16Array(heightsBytes.buffer, heightsBytes.byteOffset, heightsBytes.byteLength / 2)
    const cover = decodeBase64Bytes(s.cover)
    const nOff = s.offsets.length
    const colsPerRow = nOff * 2
    const totalRows = Math.floor(cover.length / colsPerRow)
    const maxOffsetIdx = s.offsets.reduce((acc, o, i) => (o <= lateralHalfM ? i : acc), -1)
    const tunnels = profileMod?.TUNNELS ?? []
    const inTunnel = (m) => tunnels.some(([a, b]) => m >= a - 50 && m <= b + 50)

    let rowsInSlice = 0, voidCells = 0, cliffSpikes = 0, maxJumpM = 0, lakeCells = 0, forestCells = 0, totalCells = 0
    let minRelM = Infinity, maxRelM = -Infinity
    let prevRowVals = null

    for (let r = 0; r < totalRows; r++) {
      const m = s.startM + r * s.stepM
      if (m < fromM || m > toM) continue
      rowsInSlice++
      const rowVals = []
      for (const sideBase of [0, nOff]) {
        for (let oi = 0; oi <= maxOffsetIdx; oi++) {
          const idx = r * colsPerRow + sideBase + oi
          const raw = heights[idx]
          const valM = raw * s.unitM
          const cov = cover[idx]
          totalCells++
          if (cov & 32) lakeCells++
          if ((cov & 7) > 0) forestCells++
          if (raw === -32768 || !Number.isFinite(valM) || valM < TERRAIN_VOID_M) voidCells++
          if (valM < minRelM) minRelM = valM
          if (valM > maxRelM) maxRelM = valM
          if (oi > 0) {
            const latJump = Math.abs(valM - rowVals[rowVals.length - 1])
            if (latJump > maxJumpM) maxJumpM = latJump
            if (latJump > TERRAIN_SPIKE_M && !inTunnel(m)) cliffSpikes++
          }
          rowVals.push(valM)
        }
      }
      if (prevRowVals) {
        for (let i = 0; i < rowVals.length; i++) {
          const lonJump = Math.abs(rowVals[i] - prevRowVals[i])
          if (lonJump > maxJumpM) maxJumpM = lonJump
          if (lonJump > TERRAIN_SPIKE_M && !inTunnel(m)) cliffSpikes++
        }
      }
      prevRowVals = rowVals
    }

    let maxRailGradePerMille = 0
    if (profileMod?.CM?.length > 1) {
      const i0 = Math.max(1, Math.floor(fromM / RAIL_PROFILE_STEP_M))
      const i1 = Math.min(profileMod.CM.length - 1, Math.ceil(toM / RAIL_PROFILE_STEP_M))
      for (let i = i0; i <= i1; i++) {
        const grade = Math.abs(profileMod.CM[i] - profileMod.CM[i - 1]) / (RAIL_PROFILE_STEP_M * 10) * 100
        if (grade > maxRailGradePerMille) maxRailGradePerMille = grade
      }
    }

    if (voidCells > 0) defects.push(`[terrain] ${voidCells} bathymetry/DEM void cell(s) (< ${TERRAIN_VOID_M} m) in scape.ts`)
    if (cliffSpikes > 0) warnings.push(`[terrain] ${cliffSpikes} steep height jump(s) (> ${TERRAIN_SPIKE_M} m) in ±${widthKm / 2} km scape corridor (max jump: ${round1(maxJumpM)} m)`)
    if (maxRailGradePerMille > MAX_RAIL_GRADE_PER_MILLE) {
      defects.push(`[terrain] rail profile spike: max grade ${round1(maxRailGradePerMille)} ‰ exceeds ${MAX_RAIL_GRADE_PER_MILLE} ‰`)
    }

    const groundJsonPath = join(root, 'tools/station-refs/openLegGround.json')
    let cachedGroundSamples = 0
    let cachedGroundVoids = 0
    if (existsSync(groundJsonPath)) {
      const gAll = JSON.parse(readFileSync(groundJsonPath, 'utf8'))
      const legKey = `${matchedLeg.from} – ${matchedLeg.to}`
      const samples = gAll[legKey] ?? []
      cachedGroundSamples = samples.length
      cachedGroundVoids = samples.filter((pt) => pt[2] < TERRAIN_VOID_M).length
      if (cachedGroundVoids > 0) {
        warnings.push(`[terrain] ${cachedGroundVoids} raw AWS tile bathymetry void(s) in openLegGround.json for ${legKey} (verify clamping)`)
      }
    }

    terrainSummary = {
      source: terrainSource,
      landSource,
      datum: lineCfg.heightDatum ?? 'unspecified',
      estimated: isEstimatedTerrain || landSource === 'AWS Terrain Tiles',
      rowsInSlice,
      minRelHeightM: Number.isFinite(minRelM) ? round1(minRelM) : null,
      maxRelHeightM: Number.isFinite(maxRelM) ? round1(maxRelM) : null,
      voidCells,
      cliffSpikes,
      maxHeightJumpM: round1(maxJumpM),
      lakeCells,
      forestSharePct: pct(forestCells, totalCells),
      maxRailGradePerMille: round1(maxRailGradePerMille),
      cachedGroundSamples,
      cachedGroundVoids
    }
  }

  const status = defects.length > 0 ? 'fail' : missingData.length > 0 ? 'missing-data' : warnings.length > 0 ? 'warn' : 'ok'

  return {
    segmentId: matchedSeg?.id ?? `${matchedLeg.id}@${startKm}-${endKm}km`,
    priority: matchedLeg.priority,
    lineId: matchedLeg.id,
    fromStation: matchedLeg.from,
    toStation: matchedLeg.to,
    rangeKm: [startKm, endKm],
    widthKm,
    lateralHalfKm: round2(widthKm / 2),
    status,
    defects,
    warnings,
    missingData,
    lenses: {
      station: stationsInSlice,
      roads: roadsSummary,
      bridgesTunnels: bridgesTunnelsSummary,
      environment: environmentSummary,
      assets: {
        dedicatedLandmarksInSlice: landmarksInSlice,
        lazyLineImportOk: lazyCheck.ok
      },
      terrain: terrainSummary
    }
  }
}

export function formatReportMarkdown(report) {
  const { lenses } = report
  const lines = [
    `# Segment Verification: \`${report.segmentId}\` (${report.priority})`,
    `- **Line:** \`${report.lineId}\` (\`${report.fromStation}\` → \`${report.toStation}\`)`,
    `- **Slice:** ${report.rangeKm[0]}–${report.rangeKm[1]} km × ±${report.lateralHalfKm} km (${report.widthKm} km corridor)`,
    `- **Status:** \`${report.status}\` (defects: ${report.defects.length}, warnings: ${report.warnings.length}, missing data: ${report.missingData.length})`,
    ''
  ]

  lines.push('## 1. Station & Signage')
  if (!lenses.station.length) {
    lines.push('- No station stop inside this 20 km slice (open-line segment).')
  } else {
    for (const s of lenses.station) {
      lines.push(`- \`${s.id}\` (${s.role}, km ${s.km}): hero=${s.hasHeroGlb ? `${Math.round(s.heroBytes / 1024)} KB` : 'missing'}, kit=${s.hasKit}, arch=${s.hasArchSpec}, signage=${s.signagePresent ? `${s.signageStyle} (${s.signageVerified})` : 'MISSING'}`)
    }
  }

  lines.push('', '## 2. Roads & BRIDGE=128')
  if (!lenses.roads) {
    lines.push('- Missing `roads.ts` data for this leg.')
  } else {
    const r = lenses.roads
    lines.push(`- Roads in slice: **${r.count}** (own OSM width: ${r.ownWidthCount} / ${r.ownWidthPct}%, oneway: ${r.onewayCount}, \`BRIDGE=128\`: ${r.bridgeFlagCount} / ${r.bridgeFlagPct}%, level crossings: ${r.levelCrossingsInSlice}, gradeSeparatedRoadsOnly: ${r.gradeSeparatedRoadsOnly})`)
  }

  lines.push('', '## 3. Bridges, Tunnels & Crossings')
  if (!lenses.bridgesTunnels) {
    lines.push('- Missing `profile.ts` / `crossings.ts` data for this leg.')
  } else {
    const b = lenses.bridgesTunnels
    lines.push(`- Profile bridges: **${b.profileBridgeCount}**, profile tunnels: **${b.profileTunnelCount}**, crossings: **${b.crossingsTotal}** (over=${b.crossingsByKind.over}, under=${b.crossingsByKind.under}, level=${b.crossingsByKind.level}, water=${b.crossingsByKind.water}), tunnel mouths: ${b.tunnelMouthsInSlice}`)
  }

  lines.push('', '## 4 & 5. Environment Detail & Asset Hygiene')
  if (!lenses.environment) {
    lines.push(`- Missing \`towns.ts\` data for this leg. Lazy line import ok: ${lenses.assets.lazyLineImportOk}.`)
  } else {
    const e = lenses.environment
    lines.push(`- Buildings: **${e.buildingsTotal}** (within 600 m: ${e.buildingsNear600m}), OSM tags: ${e.taggedCount} (${e.taggedPct}% · roof ${e.roofTaggedPct}%, material ${e.materialTaggedPct}%), oversized generic boxes: **${e.oversizedGenericCount}**, dedicated landmarks: ${e.dedicatedLandmarksInSlice}, lazy import ok: ${e.lazyLineImportOk}`)
  }

  lines.push('', '## 6. Terrain Calibration')
  if (!lenses.terrain) {
    lines.push('- Missing `scape.ts` data for this leg.')
  } else {
    const t = lenses.terrain
    lines.push(`- Source: crossings \`${t.source}\`, land \`${t.landSource}\` (datum: ${t.datum}, estimated: ${t.estimated}), rows: ${t.rowsInSlice}, rel height: [${t.minRelHeightM}, ${t.maxRelHeightM}] m, voids: **${t.voidCells}**, cliff spikes: **${t.cliffSpikes}** (max jump ${t.maxHeightJumpM} m), max rail grade: ${t.maxRailGradePerMille} ‰`)
  }

  if (report.defects.length) {
    lines.push('', '## Defects', ...report.defects.map((d) => `- ${d}`))
  }
  if (report.warnings.length) {
    lines.push('', '## Warnings', ...report.warnings.map((w) => `- ${w}`))
  }
  if (report.missingData.length) {
    lines.push('', '## Missing Data', ...report.missingData.map((m) => `- ${m}`))
  }
  return `${lines.join('\n')}\n`
}

function parseArgs(argv) {
  const opts = { line: null, segment: null, fromKm: null, toKm: null, widthKm: DEFAULT_WIDTH_KM, json: false, help: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--help' || a === '-h') opts.help = true
    else if (a === '--json') opts.json = true
    else if (a === '--line') opts.line = argv[++i] ?? null
    else if (a === '--segment') opts.segment = argv[++i] ?? null
    else if (a === '--from') opts.fromKm = Number(argv[++i])
    else if (a === '--to') opts.toKm = Number(argv[++i])
    else if (a === '--width-km') opts.widthKm = Number(argv[++i])
    else throw new Error(`Unknown option: ${a}`)
  }
  return opts
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    console.log('Usage: node tools/station-refs/verifySegment.mjs (--segment <segId> | --line <lineId|fromStation> --from <km> --to <km>) [--width-km 5] [--json]')
    process.exit(0)
  }
  const report = await verifySegment(opts)
  if (opts.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  else process.stdout.write(formatReportMarkdown(report))
  if (report.defects.length > 0) process.exit(1)
}
