// Offline bake of a station kit's built 3D rings (Ring A, C, D, streets/ground/water/trackside/tram) and
// GPU-instanced street props (lamps, parked cars, bollards, traffic signals) into one deterministic glTF binary
// (`scene.glb`) compressed with `EXT_meshopt_compression` + `EXT_mesh_gpu_instancing` + `KHR_mesh_quantization`,
// paired with a trimmed `kit.json` (only the compact 2D footprints for live-frame Ring B/Bfar, rails, trees,
// built-up tiles and panorama) so every pack stays comfortably under 4 MB raw / 1.5 MB gzip while cutting
// runtime main-thread build work by ~60% and preserving exact near-object quality.
//
// Geometry is baked in the canonical track-local frame of `WorldSpline(stopS)` (origin at the stop, +x = flatLeft,
// +y = up, +z = forward along the straight platform). At runtime `StationSurroundings` positions `kit.group` at
// `anchor - originOffset` and sets `rotation.y = atan2(fx, fz)`.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Document, NodeIO } from '@gltf-transform/core'
import { EXTMeshGPUInstancing, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { reorder, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { compileRoadGraph, serializeRoadGraph } from '../station-refs/lib/roadGraph.mjs'
import { addShenlanApproach } from './shenlanRoad.mjs'
import { ALPINE_CLEAR_STATIONS, blockedTrees, clearProvidenceStreets, clearStationStreets, LAKE_SHORE_CLEAR_STATIONS, MEQC_CLEAR_STATIONS, NEC_CLEAR_STATIONS, streetClearance, ZEPHYR_CLEAR_STATIONS } from './streetClearance.mjs'
import { addBeijingFronts, splitBeijingRoads } from './beijingSouth.mjs'
import { addFootway } from './footway.mjs'
import { addPennPaving, pennStreetKit, pennStreetLevel } from './pennWest.mjs'
import { addProvidenceCourt, removeProvidenceRepeatBars } from './providenceCourt.mjs'
import { buildArcticStationProps, createArcticPropGeometries } from './arcticProps.mjs'
import { applyNecKitFixes, applyNecRoadGraphFixes, filterTreesOutOfParking, NEC_FIX_STATIONS, necExtraPierClearBoxes } from './necFixes.mjs'
import { addDistrictDetails } from './districtDetails.mjs'
import { packKitRows } from './kitRows.mjs'
import { yardGrassCells } from './yardGrass.mjs'
import { bakeRoadSplat } from './bakeRoadSplat.mjs'
import { checkTracks } from './trackCheck.mjs'
import { clearanceStretches, clearanceSweep, gameTracks, newClearanceHits } from './clearance.mjs'

export const BAKE_GLB_SCHEMA_VERSION = 8
/** Scale factor encoded into Int16 `_SPAN` (50 units/m = 0.02 m precision, range +-655 m). */
export const BAKED_SPAN_SCALE = 0.02

const ALPINE = new Set(['Switzerland', 'Austria', 'Germany'])
/** EU_HOUSE_REACH_M of euHousePieces.ts. */
const HOMES_WITHIN_M = 220
/** Yards reach this far from the line (EU_YARD_REACH_M), and a street this much farther still counts. */
const STREETS_WITHIN_M = 150

/** Streets beside the line as [half width, points] in decimetres: the yards of the houses keep off them. */
function streetsNearLine(kit, geom, placer) {
  const near = (a, l) => Math.abs(placer.track(placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l)[1]) < STREETS_WITHIN_M
  return kit.roads.flatMap((row) => {
    const { coordOffset, halfWidthM } = geom.decodeKitRoad(row), points = row.slice(coordOffset)
    for (let i = 0; i + 1 < points.length; i += 2) if (near(points[i] / 10, points[i + 1] / 10)) return [[Math.round(halfWidthM * 10), ...points]]
    return []
  })
}
const REPO_ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const ROAD_MAX_DIST_M = 2_000
const NEAR_STREET_RADIUS_M = 600
/** The rows of the measured ground beside a surveyed line end at 14 km. */
export const CLEARANCE_REACH_M = 14_500

/**
 * Compiles the offline Road Stage B1 graph in memory from committed `docs/landscape/stations/streets/<id>.json`
 * and `osm/<id>.json` when present (returning null to fall back cleanly to legacy `kit.roads`).
 * Raw `roadGraph` JSON is never shipped in the pack's `trimmedKit`.
 */
export function loadStationRoadGraph(id, rootDir = REPO_ROOT) {
  const streetsPath = join(rootDir, 'docs/landscape/stations/streets', `${id}.json`)
  if (!existsSync(streetsPath)) return null
  const streets = JSON.parse(readFileSync(streetsPath, 'utf8'))
  // Object-form survey notes ship the drivable polylines in kit.roads.
  if (streets.ways?.length && !Array.isArray(streets.ways[0])) return null
  if (id === 'la-malbaie') {
    // Shift the three arms of Rue du Quai together, clear of the longer
    // boarding platform. Keep the survey intact. The hero carries the
    // crossing between the two road ends, with gaps along the rails.
    for (const way of streets.ways) {
      if (way[0] === 41167952) way.splice(8, 14, -1403,145, -1270,144, -410,144, -272,160, -183,199, -105,240)
      if (way[0] === 41167790) way.splice(8, 14, -1403,-173, -1360,-205, -1280,-224)
      if (way[0] === 41168327) way.splice(-4, 4, -1660,180, -1520,151, -1403,145)
    }
    streets.junctions = streets.junctions.filter(([a, l]) => a !== -1367 || l !== 51)
    streets.joins.push([-1403,145])
    streets.ends.push([-1403,-173])
  }
  const osmPath = join(rootDir, 'docs/landscape/stations/osm', `${id}.json`)
  const osm = existsSync(osmPath) ? JSON.parse(readFileSync(osmPath, 'utf8')) : null
  const surveyPath = join(rootDir, 'docs/landscape/stations/road-heights', `${id}.json`)
  const survey = existsSync(surveyPath) ? JSON.parse(readFileSync(surveyPath, 'utf8')) : null
  const sourcePath=join(rootDir,'docs/landscape/stations/road-registration',`${id}-road-shapes.json`)
  const sourceGeometry=existsSync(sourcePath)?JSON.parse(readFileSync(sourcePath,'utf8')):undefined
  const network = compileRoadGraph({ streets, osm, sourceGeometry }, { surveyedForks: Boolean(survey) })
  if (id === 'omaha') {
    // Keep the junctions and their approach edges. Only the five ribbons
    // between setbacks are owned by the leg underpasses (omaha.py).
    for (const e of network.edges) {
      const pts = e.trimmedPts
      if (!pts?.length) continue
      const left = pts.map(p => p[1])
      if ((e.osmId === 30499783 && Math.min(...left) < 0) ||
          (e.osmId === 165687932 && Math.min(...left) < -100) ||
          [30497238, 757092965, 30495276].includes(e.osmId)) {
        e.trimmedPts = []
        e.collapsed = true
      }
    }
  }
  const graph = serializeRoadGraph(network, survey)
  if (id === 'zurich-hb') {
    // Langstrasse runs under the entire yard. Preserve its negative layer
    // at both mouths so flat terrain cannot turn it into a level crossing.
    const tunnel = streets.ways.find(([way]) => way === 4592588)
    if (tunnel && (tunnel[6] & 2) && tunnel[7] < 0) {
      for (const portal of graph.portals) {
        if ([8, tunnel.length - 2].some((i) => portal[0] === tunnel[i] && portal[1] === tunnel[i + 1])) portal[5] = tunnel[7]
      }
    }
  }
  if (id === 'providence') removeProvidenceRepeatBars(graph)
  if (NEC_FIX_STATIONS.has(id)) return applyNecRoadGraphFixes(id, graph)
  return graph
}

/** Whether a point (track-local metres) lies in the strip beside an open line whose streets are models (tools/station-refs/legroads.py). */
function modelledStreets(id, placer, stopS) {
  const dir = join(REPO_ROOT, 'tools/station-refs/lines')
  const lines = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))).filter((l) => l.roads)
  const out = lines.find((l) => l.from === id)?.roads, back = lines.find((l) => l.to === id)?.roads
  if (!out && !back) return null
  const [near, far] = [out?.reachM ?? [[0, 0]], back?.reachM.at(-1)[1] ?? 0]
  return (x, z) => {
    const past = placer.routeS(x, z) - placer.foldS, left = Math.abs(placer.track(x, z)[1])
    if (placer.routeS(x, z) < stopS) return left < far
    const i = near.findIndex(([m]) => m > past)
    if (i <= 0) return left < near.at(i)[1]
    const [a, b] = [near[i - 1], near[i]]
    return left < a[1] + ((b[1] - a[1]) * (past - a[0])) / (b[0] - a[0])
  }
}

let ioPromise = null

async function getNodeIO() {
  ioPromise ??= (async () => {
    await MeshoptEncoder.ready
    await MeshoptDecoder.ready
    return new NodeIO()
      .registerExtensions([EXTMeshoptCompression, EXTMeshGPUInstancing, KHRMeshQuantization])
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
  })()
  return ioPromise
}

function drain(gen) {
  for (const _ of gen) {
    // run generator synchronously to completion
  }
}

function srgbHexToLinearRgb(hex) {
  const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  return [toLinear(((hex >> 16) & 255) / 255), toLinear(((hex >> 8) & 255) / 255), toLinear((hex & 255) / 255)]
}

/**
 * Loads the runtime TS modules once through an existing Vite SSR server so offline baking runs the exact same
 * spline, terrain, exclusion, and geometry builders as the client.
 */
export async function loadBakeModules(server) {
  const [net, splineMod, surfMod, patchMod, realTrackMod, kitsMod, geomMod, surrMod, propsMod, edgeMod, profileMod, viaductMod, yardMod, railMod, netMod, auditMod, levelsMod, portlandMod, southMod, secondTrackMod] = await Promise.all([
    server.ssrLoadModule('/src/world/GlobalRailNetwork.ts'),
    server.ssrLoadModule('/src/world/WorldSpline.ts'),
    server.ssrLoadModule('/src/world/UnifiedWorldSurface.ts'),
    server.ssrLoadModule('/src/world/TerrainPatchField.ts'),
    server.ssrLoadModule('/src/world/realTrack.ts'),
    server.ssrLoadModule('/src/world/stations/stationKits.ts'),
    server.ssrLoadModule('/src/world/stations/StationKitGeometry.ts'),
    server.ssrLoadModule('/src/world/stations/StationSurroundings.ts'),
    server.ssrLoadModule('/src/world/stations/streetPropGeometry.ts'),
    server.ssrLoadModule('/src/world/stations/railEdges.ts'),
    server.ssrLoadModule('/src/world/railProfile.ts'),
    server.ssrLoadModule('/src/world/stations/viaduct.ts'),
    server.ssrLoadModule('/src/world/stations/yardCatenary.ts'),
    server.ssrLoadModule('/src/world/surveyedRail.ts'),
    server.ssrLoadModule('/src/world/trackNetwork.ts'),
    server.ssrLoadModule('/src/world/trackAudit.ts'),
    server.ssrLoadModule('/src/world/stations/roadLevels.ts'),
    server.ssrLoadModule('/src/world/boston/portland/route.ts'),
    server.ssrLoadModule('/src/world/boston/ProvidenceApproach.ts'),
    server.ssrLoadModule('/src/world/secondTrack.ts')
  ])
  const { loadScapes } = await server.ssrLoadModule('/src/world/legScape.ts')
  await loadScapes()
  return { net, splineMod, surfMod, patchMod, realTrackMod, kitsMod, geomMod, surrMod, propsMod, edgeMod, profileMod, viaductMod, yardMod, railMod, netMod, auditMod, levelsMod, portlandMod, southMod, secondTrackMod }
}

/** Splits an accumulator into near (within radiusM of stop) and outer triangles so near streets keep ~1.8 cm XZ + 1 mm Y precision. */
function splitAccByRadius(acc, radiusM, newAcc) {
  const near = newAcc()
  const outer = newAcc()
  const nearMap = new Map()
  const outerMap = new Map()
  const copyVert = (dst, map, vi) => {
    let ni = map.get(vi)
    if (ni !== undefined) return ni
    ni = dst.pos.length / 3
    map.set(vi, ni)
    dst.pos.push(acc.pos[vi * 3], acc.pos[vi * 3 + 1], acc.pos[vi * 3 + 2])
    dst.nrm.push(acc.nrm[vi * 3], acc.nrm[vi * 3 + 1], acc.nrm[vi * 3 + 2])
    dst.tint.push(acc.tint[vi * 4], acc.tint[vi * 4 + 1], acc.tint[vi * 4 + 2], acc.tint[vi * 4 + 3])
    dst.span.push(acc.span[vi * 2], acc.span[vi * 2 + 1])
    return ni
  }
  const r2 = radiusM * radiusM
  for (let i = 0; i < acc.idx.length; i += 3) {
    const i0 = acc.idx[i], i1 = acc.idx[i + 1], i2 = acc.idx[i + 2]
    const cx = (acc.pos[i0 * 3] + acc.pos[i1 * 3] + acc.pos[i2 * 3]) / 3
    const cz = (acc.pos[i0 * 3 + 2] + acc.pos[i1 * 3 + 2] + acc.pos[i2 * 3 + 2]) / 3
    const isNear = cx * cx + cz * cz <= r2
    const dst = isNear ? near : outer
    const map = isNear ? nearMap : outerMap
    dst.idx.push(copyVert(dst, map, i0), copyVert(dst, map, i1), copyVert(dst, map, i2))
  }
  return { near, outer }
}

/**
 * Adds one built accumulator to `doc` with exact Int16 position quantization (uniform scale on facades so normals stay
 * unchanged; independent Y scale on flat upward-facing streets so 0.02 m ground-to-road lift keeps ~1 mm Y precision),
 * Int8 normalized normals, Uint8 normalized `_TINT`, and Int16 `_SPAN`.
 */
function addQuantizedAccNode(doc, buffer, scene, { name, ring, acc, centerY, nonUniformY = false, spanScale = BAKED_SPAN_SCALE, normalSnap = 0, fineDeck = false }) {
  if (!acc.idx.length) return
  const vc = acc.pos.length / 3
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity
  for (let i = 0; i < vc; i++) {
    const x = acc.pos[i * 3], y = acc.pos[i * 3 + 1], z = acc.pos[i * 3 + 2]
    if (x < minX) minX = x; if (x > maxX) maxX = x
    if (y < minY) minY = y; if (y > maxY) maxY = y
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z
  }
  const cx = (minX + maxX) * 0.5
  const cy = centerY ?? (minY + maxY) * 0.5
  const cz = (minZ + maxZ) * 0.5
  const hx = Math.max(0.01, (maxX - minX) * 0.5)
  const hy = centerY == null ? Math.max(0.01, (maxY - minY) * 0.5) : Math.max(0.01, maxY - cy, cy - minY)
  const hz = Math.max(0.01, (maxZ - minZ) * 0.5)

  // Uniform scale on 3D facade meshes preserves every normal direction; streets all have normal (0, 1, 0),
  // so an independent Y scale gives sub-millimetre vertical precision with zero z-fighting.
  let sx, sy, sz
  if (fineDeck) {
    // Deck joints use the road shader's signed Int16 positions. Use the
    // full range of each axis so long approaches retain lateral precision.
    sx = hx / 32767
    sy = hy / 32767
    sz = hz / 32767
  } else if (nonUniformY) {
    const hxz = Math.max(hx, hz)
    sx = hxz / 32767
    sz = hxz / 32767
    sy = hy / 32767
  } else {
    const h = Math.max(hx, hy, hz)
    sx = sy = sz = h / 32767
  }

  const posQ = new Int16Array(vc * 3)
  for (let i = 0; i < vc; i++) {
    posQ[i * 3] = Math.max(-32767, Math.min(32767, Math.round((acc.pos[i * 3] - cx) / sx)))
    posQ[i * 3 + 1] = Math.max(-32767, Math.min(32767, Math.round((acc.pos[i * 3 + 1] - cy) / sy)))
    posQ[i * 3 + 2] = Math.max(-32767, Math.min(32767, Math.round((acc.pos[i * 3 + 2] - cz) / sz)))
  }

  const isOuterRoad = name.endsWith('_roads_outer')
  const nrmQ = new Int8Array(vc * 3)
  if (normalSnap > 0) {
    for (let i = 0; i < vc; i++) {
      const rx = acc.nrm[i * 3], ry = acc.nrm[i * 3 + 1], rz = acc.nrm[i * 3 + 2]
      // On matte roads beyond 600 m, snap tiny < 8% flat-ground normal jitter to pure (0, 1, 0) for meshopt/gzip.
      if (isOuterRoad && ry > 0.99 && Math.abs(rx) < 0.08 && Math.abs(rz) < 0.08) {
        nrmQ[i * 3] = 0
        nrmQ[i * 3 + 1] = 127
        nrmQ[i * 3 + 2] = 0
        continue
      }
      const qx = Math.round(rx * normalSnap) / normalSnap
      const qy = Math.round(ry * normalSnap) / normalSnap
      const qz = Math.round(rz * normalSnap) / normalSnap
      const len = Math.hypot(qx, qy, qz) || 1
      nrmQ[i * 3] = Math.max(-127, Math.min(127, Math.round((qx / len) * 127)))
      nrmQ[i * 3 + 1] = Math.max(-127, Math.min(127, Math.round((qy / len) * 127)))
      nrmQ[i * 3 + 2] = Math.max(-127, Math.min(127, Math.round((qz / len) * 127)))
    }
  } else {
    for (let i = 0; i < vc * 3; i++) {
      nrmQ[i] = Math.max(-127, Math.min(127, Math.round(acc.nrm[i] * 127)))
    }
  }

  const tint = new Uint8Array(acc.tint.length)
  for (let i = 0; i < acc.tint.length; i++) {
    tint[i] = Math.round(Math.min(1, Math.max(0, acc.tint[i])) * 255)
  }
  if (isOuterRoad) {
    // Beyond 600 m, unmarked streets (cls >= 5 => code >= 21) have markLine=0 and sub-pixel gutter (_SPAN=0),
    // so tint.rgb is unused by StationKitMaterials; canonicalizing it lets weld() + meshopt + gzip compress cleanly.
    for (let i = 0; i < vc; i++) {
      const code = tint[i * 4 + 3]
      if (code >= 21) {
        tint[i * 4] = 64
        tint[i * 4 + 1] = 0
        tint[i * 4 + 2] = 0
      }
    }
  }

  const localSpanInv = 1 / spanScale
  const spanQ = new Int16Array(acc.span.length)
  for (let i = 0; i < vc; i++) {
    // Only rail beds (code 8), zebras (15), and marked streets (>=16) read `_SPAN` in StationKitMaterials;
    // junction fill polygons (tint.b >= 128) and unmarked streets (cls >= 5 => code >= 21) never read `_SPAN.y`
    // (and beyond 600 m unmarked kerb gutter in `_SPAN.x` is sub-pixel). Zeroing unused `_SPAN` compresses cleanly.
    const code = tint[i * 4 + 3]
    if (ring === 'roads' && code < 8 && acc.span[i * 2 + 1] !== PAD_EDGE_SPAN) continue
    if (ring === 'roads' && code >= 16 && tint[i * 4 + 2] >= 128) continue
    if (ring === 'roads' && isOuterRoad && code >= 21) continue
    const s0 = acc.span[i * 2]
    const s1 = ring === 'roads' && code >= 21 ? 0 : acc.span[i * 2 + 1]
    spanQ[i * 2] = Math.max(-32767, Math.min(32767, Math.round(s0 * localSpanInv)))
    spanQ[i * 2 + 1] = Math.max(-32767, Math.min(32767, Math.round(s1 * localSpanInv)))
  }

  const idx = vc > 65535 ? new Uint32Array(acc.idx) : new Uint16Array(acc.idx)
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(posQ).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(nrmQ).setNormalized(true).setBuffer(buffer))
    .setAttribute('_TINT', doc.createAccessor().setType('VEC4').setArray(tint).setNormalized(true).setBuffer(buffer))
    .setAttribute('_SPAN', doc.createAccessor().setType('VEC2').setArray(spanQ).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buffer))

  const mesh = doc.createMesh(name).addPrimitive(prim)
  const node = doc
    .createNode(name)
    .setMesh(mesh)
    .setTranslation([cx, cy, cz])
    .setScale([sx, sy, sz])
    .setExtras({ ring, triangles: acc.idx.length / 3, spanScale })
  scene.addChild(node)
}

/**
 * Boston South serves two lines from one kit: the approach from Providence and the way to Portland.
 * Both in the frame of the kit, `d` metres from the stop.
 */
export function southLines({ splineMod, portlandMod, southMod }, stopS, reachM, stepM = 2) {
  const arriving = new splineMod.WorldSpline(stopS), stop = arriving.sampleLocal(stopS), at = southMod.southOrigin(stop.worldPos, stop.flatLeft)
  const leaving = new splineMod.WorldSpline(stopS)
  leaving.bostonDeparture = true
  leaving.portland = new portlandMod.PortlandRoute()
  const datum = leaving.sampleLocal(stopS).worldPos.y, providence = [], portland = []
  for (let d = -reachM; d <= 0; d += stepM) {
    const from = arriving.sampleLocal(stopS + d), to = leaving.sampleLocal(stopS + d), p = from.worldPos.clone().sub(at)
    providence.push({ x: p.dot(stop.flatLeft), y: p.y, z: p.dot(stop.tangent), d, covered: from.tunnelFactor > 0.5 })
    portland.push({ x: to.worldPos.x, y: to.worldPos.y - datum, z: to.worldPos.z, d, covered: to.tunnelFactor > 0.5 })
  }
  return { providence, portland }
}

function southSecondTracks({ splineMod, portlandMod, southMod, secondTrackMod }, stopS, reachM, stepM = 2) {
  const arriving = new splineMod.WorldSpline(stopS), stop = arriving.sampleLocal(stopS), at = southMod.southOrigin(stop.worldPos, stop.flatLeft)
  const leaving = new splineMod.WorldSpline(stopS)
  leaving.bostonDeparture = true
  leaving.portland = new portlandMod.PortlandRoute()
  const datum = leaving.sampleLocal(stopS).worldPos.y, providenceSecond = [], portlandSecond = []
  for (let d = -reachM; d <= 0; d += stepM) {
    const from = arriving.sampleLocal(stopS + d), t2From = secondTrackMod?.secondTrackAt(arriving, stopS + d)
    if (t2From) {
      const p = from.worldPos.clone().addScaledVector(from.flatLeft, -t2From.m).sub(at)
      providenceSecond.push({ x: p.dot(stop.flatLeft), y: p.y + t2From.up, z: p.dot(stop.tangent), d })
    }
    const to = leaving.sampleLocal(stopS + d), t2To = secondTrackMod?.secondTrackAt(leaving, stopS + d)
    if (t2To) {
      const p = to.worldPos.clone().addScaledVector(to.flatLeft, -t2To.m)
      portlandSecond.push({ x: p.x, y: p.y + t2To.up - datum, z: p.z, d })
    }
  }
  return { providenceSecond, portlandSecond }
}

const OPEN_BED_HALF_M = 6, OPEN_BED_M = 0.45, OPEN_BANK = 1.5, OPEN_REACH_M = 24, LINE_HOUSE_CLEAR_M = 7

/** Nearest point of the lines in the frame of the kit: { m, y } within `reachM`, else null. */
function nearLine(lines, reachM, keep = () => true) {
  const cells = new Map(), key = (i, j) => `${i},${j}`
  for (const p of lines.flat()) if (keep(p)) {
    const at = key(Math.floor(p.x / reachM), Math.floor(p.z / reachM))
    if (!cells.has(at)) cells.set(at, [])
    cells.get(at).push(p)
  }
  return (x, z) => {
    let best = null
    const i = Math.floor(x / reachM), j = Math.floor(z / reachM)
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const p of cells.get(key(i + u, j + v)) ?? []) {
      const m = Math.hypot(p.x - x, p.z - z)
      if (m < reachM && (!best || m < best.m)) best = { m, y: p.y }
    }
    return best
  }
}

/** The ground of the kit stays under every open track of every line, also where the land lies over the cover of the other line. */
function groundUnderLines(placer, lines) {
  const open = nearLine(lines, OPEN_REACH_M, p => !p.covered)
  return { ...placer, ground(x, z) {
    const g = placer.ground(x, z), track = open(x, z)
    if (!track) return g
    const most = track.y - OPEN_BED_M + Math.max(0, track.m - OPEN_BED_HALF_M) * OPEN_BANK
    return { low: Math.min(g.low, most), mid: Math.min(g.mid, most), high: Math.min(g.high, most) }
  } }
}

/**
 * Signed `[along, left]` against the nearest track across all lines sharing one kit (e.g. Boston South's Providence
 * and Portland departures), so flat surface streets are cut from every line's ballast rather than only the primary spline.
 */
function trackAcrossLines(placer, lines, reachM = 48) {
  const cells = new Map(), key = (i, j) => `${i},${j}`
  for (const line of lines) for (let i = 1; i < line.length; i++) {
    const p = line[i - 1], q = line[i]
    const dx = q.x - p.x, dz = q.z - p.z, len = Math.hypot(dx, dz)
    if (len < 1e-4) continue
    const seg = { p, dx, dz, lenSq: dx * dx + dz * dz, ux: dx / len, uz: dz / len, dd: q.d - p.d }
    const x0 = Math.floor((Math.min(p.x, q.x) - reachM) / reachM), x1 = Math.floor((Math.max(p.x, q.x) + reachM) / reachM)
    const z0 = Math.floor((Math.min(p.z, q.z) - reachM) / reachM), z1 = Math.floor((Math.max(p.z, q.z) + reachM) / reachM)
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const k = key(cx, cz)
      if (!cells.has(k)) cells.set(k, [])
      cells.get(k).push(seg)
    }
  }
  return {
    ...placer,
    track(x, z) {
      let best = placer.track(x, z)
      let bestAbs = Math.abs(best[1])
      for (const s of cells.get(key(Math.floor(x / reachM), Math.floor(z / reachM))) ?? []) {
        const f = Math.min(1, Math.max(0, ((x - s.p.x) * s.dx + (z - s.p.z) * s.dz) / s.lenSq))
        const rx = x - s.p.x - s.dx * f, rz = z - s.p.z - s.dz * f
        const dist = Math.hypot(rx, rz)
        if (dist < bestAbs && dist < reachM) {
          const left = rx * s.uz - rz * s.ux
          best = [s.p.d + s.dd * f, left]
          bestAbs = Math.abs(left)
        }
      }
      return best
    }
  }
}

/** Houses that keep off every line; a kit is built once and serves them all. */
export function housesClearOf(rows, lines) {
  const near = nearLine(lines, 12)
  return rows.filter(row => {
    for (let i = 1; i + 1 < row.length; i += 2) {
      const last = i + 3 >= row.length, a0 = row[i], l0 = row[i + 1], a1 = last ? row[1] : row[i + 2], l1 = last ? row[2] : row[i + 3]
      const n = Math.max(1, Math.ceil(Math.hypot(a1 - a0, l1 - l0) / 2))
      for (let k = 0; k < n; k++) if ((near(l0 + ((l1 - l0) * k) / n, a0 + ((a1 - a0) * k) / n)?.m ?? Infinity) < LINE_HOUSE_CLEAR_M) return false
    }
    return true
  })
}

/**
 * Bakes one station kit into `{ glb: Buffer, trimmedKit: Buffer, stats }`.
 * - `glb`: Ring A, C, D, near/outer streets (water, trackside, ground, roads, tram) compressed with
 *   `EXT_meshopt_compression` + `KHR_mesh_quantization`, plus street props (lamps, cars, bollards, signals)
 *   with `EXT_mesh_gpu_instancing`.
 * - `trimmedKit`: compact kit JSON keeping only the data still built in the live spline frame (Ring B/Bfar,
 *   3D rails/turnouts, street trees, built-up/land-cover tiles, and panorama inputs).
 */
const WALK_MARGIN_M = 45
const PAST_BUFFERS_M = 900
const SEA_PROBE_M = 30
const PAD_EDGE_SPAN = 300

/** Scene corners turned back into the straight frame of the stop, for `verify:stations --layout`. The anchor is the stop. */
function trackLocal(xz, { fx, fz, lx, lz }) {
  const local = []
  for (let i = 0; i < xz.length; i += 2) local.push([xz[i] * fx + xz[i + 1] * fz, xz[i] * lx + xz[i + 1] * lz])
  return local
}

const DETAILED_DECK_ROAD_STATIONS = new Set(['boston-south', 'quebec-city', 'saint-georges-qc', 'jackman-me', 'syracuse', 'cleveland', 'toledo', 'south-bend'])

/** Selects compact road centre-line rows retained in packed `trimmedKit.deckRoads` for runtime greenery clearance. */
export function selectDeckRoads(id, roads, decodeKitRoad) {
  if (!Array.isArray(roads) || !roads.length) return []
  const maxSurfaceCls = DETAILED_DECK_ROAD_STATIONS.has(id) ? 4 : 1
  return roads.filter((row) => {
    const road = decodeKitRoad(row)
    return road.layer > 0 || (road.layer === 0 && (road.bridge || road.cls <= maxSurfaceCls))
  })
}

export async function bakeStationGlb({ id, kit, terrain, track, hasHero = false, heroBounds = null, landmarkBounds = null, roadGraph = undefined, footway, levels = null, checkClearance = true, mods }) {
  if (NEC_FIX_STATIONS.has(id)) kit = applyNecKitFixes(id, kit)
  const bostonDeparture = id === 'boston-south'
  const { net, splineMod, surfMod, patchMod, realTrackMod, kitsMod, geomMod, surrMod, propsMod, edgeMod, profileMod, viaductMod, yardMod, railMod, levelsMod } = mods
  const stationIdx = net.getStationIndexById(id)
  if (!stationIdx || stationIdx < 1) throw new Error(`station ${id} not found in GlobalRailNetwork`)
  const stopS = net.getStationStopS(stationIdx)

  patchMod.setTerrainSessionSeed(patchMod.DETERMINISTIC_TERRAIN_SEED)
  realTrackMod.clearRealTrackLines()
  if (track) realTrackMod.setRealTrackLine(id, track)
  kitsMod.setBakePreviewKitId?.(id)
  const side = terrain?.trackside, beside = side ? kitsMod.makeTrackside(side.meta, side.h) : null
  const levelGround = terrain?.levels ? kitsMod.makeLevelGround(terrain.levels.meta, terrain.levels.h) : null
  if (Boolean(levels) !== Boolean(levelGround)) throw new Error(`${id}: run tools/station-refs/roadlevels.py, the levels and their ground grid belong together`)
  // Keep compact centre lines before surveyed pavement replaces the source roads
  // and `trimmedKit.roads` is cleared so runtime forest clearance blocks trees on
  // elevated/bridge decks and major arterials across all stations.
  const deckRoads = selectDeckRoads(id, kit.roads, geomMod.decodeKitRoad)
  // The flat streets stop where the surveyed ones begin.
  if (levels) kit = { ...kit, roads: levelsMod.streetsOutside(kit.roads, levelGround) }
  kitsMod.setStationKitTerrain(id, terrain ? { ...terrain, ...(beside ? { trackside: beside } : {}), ...(levelGround ? { levels: levelGround } : {}) } : null)

  const spline = new splineMod.WorldSpline(stopS)
  spline.bostonDeparture = bostonDeparture
  const surface = new surfMod.UnifiedWorldSurface(spline)
  const anchor = spline.sampleLocal(stopS).worldPos.clone()
  if (bostonDeparture) anchor.set(0, anchor.y, 0)
  const lines = bostonDeparture ? southLines(mods, stopS, CLEARANCE_REACH_M) : null
  let placer = surrMod.makePlacer(spline, surface, stopS, anchor)
  drain(surrMod.prepareKitSourceFrame(kit, placer))
  if (lines) {
    placer = groundUnderLines(placer, Object.values(lines))
    if (housesClearOf(kit.b, Object.values(lines)).length !== kit.b.length) throw new Error(`${id}: a house stands on a line, run tools/station-refs/portland/cropCorridor.mjs`)
  }
  if (beside?.rivers) placer.waterY = (a, l) => {
    const river = kitsMod.riverAt(beside, a, l)
    return river ? -kitsMod.STATION_KIT_GROUND_BELOW_RAIL_M + river.level : undefined
  }
  // The sea and Emeril's mapped plateau ponds stay level across coarse DEM banks.
  // The pond levels are DEM estimates, not surveyed water levels.
  if (bostonDeparture || id === 'emeril-junction') placer.waterLevel = (w) => {
    let low = Infinity
    for (let a = w.a0; a <= w.a1; a += SEA_PROBE_M) for (let l = w.l0; l <= w.l1; l += SEA_PROBE_M) {
      if (geomMod.ringContains(w.rings[0], a, l)) low = Math.min(low, placer.openGround(placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l).low)
    }
    return Number.isFinite(low) ? low + 0.02 : undefined
  }
  // Beyond the station's flat apron, tidal estuaries and large lakes lie flat at true water level
  // rather than climbing up the steep 75 m bluff cells along their shore.
  // Copernicus GLO-30 plateaus on opposite sides of the spillway.
  if (id === 'menihek') placer.waterLevel = (w) => {
    if (geomMod.ringContains(w.rings[0], 1650, 200)) return 484.5 - 489
    if (geomMod.ringContains(w.rings[0], 1650, 40)) return 466 - 489
    return undefined
  }
  const lakeClamp = id === 'poughkeepsie' ? { thresh: -10, level: -12.18, rMin: 2_800 }
    : id === 'albany-rensselaer' ? { thresh: -6.5, level: -8.35, rMin: 2_800 }
    : id === 'syracuse' ? { thresh: -3.5, level: -5.84, rMin: 1_200 }
    : id === 'rochester' ? { thresh: 1.5, level: -1.65, rMin: 2_800, keepLower: true }
    : id === 'jackman-me' ? { thresh: 15, level: -17.0, rMin: 1_200, keepLower: true }
    : null
  if (lakeClamp) placer.waterLevel = (w) => {
    const rMin = Math.hypot(w.a0 > 0 ? w.a0 : w.a1 < 0 ? w.a1 : 0, w.l0 > 0 ? w.l0 : w.l1 < 0 ? w.l1 : 0)
    if (rMin < lakeClamp.rMin) return undefined
    // OSM 2223411 crosses the Jackman approach at (1517, 2758) in the
    // stop frame. Here the banks climb above the pond. Fit the narrow
    // channel to those banks or the lake plane leaves a hole at the crossing.
    if (id === 'jackman-me' && geomMod.ringContains(w.rings[0], 1517, 2758)) return undefined
    let low = Infinity
    for (let a = w.a0; a <= w.a1; a += SEA_PROBE_M * 2) for (let l = w.l0; l <= w.l1; l += SEA_PROBE_M * 2) {
      if (geomMod.ringContains(w.rings[0], a, l)) low = Math.min(low, placer.openGround(placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l).low)
    }
    const ring = w.rings[0], step = Math.max(1, Math.floor(ring.length / 64))
    for (let i = 0; i < ring.length; i += step) {
      const [a, l] = ring[i]
      low = Math.min(low, placer.openGround(placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l).low)
    }
    if (low > lakeClamp.thresh) return undefined
    return lakeClamp.keepLower ? Math.min(low + 0.02, lakeClamp.level) : lakeClamp.level
  }
  // Keep the Arnaud estuary on the same sea plane as the surveyed deck.
  // The inland ponds retain their own levels.
  if (id === 'kangirsuk') placer.waterLevel = w =>
    geomMod.ringContains(w.rings[0], -2500, 0) ? -45 : undefined
  // The inlet beyond the Quaqtaq ridge is at sea zero, 32 m below the stop.
  if (id === 'quaqtaq-portal') placer.waterLevel = w =>
    geomMod.ringContains(w.rings[0], 1600, 0) ? -32 : undefined
  // Kimmirut's three coastal polygons share sea zero. The inland lake
  // (OSM 22175653) sits on a separate 45.1 m shelf above the halt.
  if (id === 'kimmirut') placer.waterLevel = w => {
    if (geomMod.ringContains(w.rings[0], -8918, 2103) ||
        geomMod.ringContains(w.rings[0], -8704, -2564) ||
        geomMod.ringContains(w.rings[0], -900, 0)) return -35
    // Pond 1582220546 below the northern approach deck.
    if (geomMod.ringContains(w.rings[0], -7707, -1007)) return 33.1 - 35
    if (geomMod.ringContains(w.rings[0], 2700, 0)) return 45.1 - 35
    return undefined
  }
  // The bay and its tidal pool meet the same sea plane. The two approach
  // ponds are separate basins on the shelf above it (GLO-30, project metres).
  if (id === 'iqaluit') placer.waterLevel = w => {
    if (geomMod.ringContains(w.rings[0], -5923, -1248) ||
        geomMod.ringContains(w.rings[0], -1452, 163)) return -34
    if (geomMod.ringContains(w.rings[0], -401, 251)) return 26.9 - 34
    if (geomMod.ringContains(w.rings[0], -377, -123)) return 26.5 - 34
    return undefined
  }
  // The large coastal rings and the small southeast inlet at Sisimiut share
  // the Davis Strait sea plane. Pin the inland basin east of the stop to its
  // flat -0.3 m level so shore vertices beside the east tunnel portal do not
  // climb onto the synthetic tunnel overburden and slice through the bore.
  if (id === 'sisimiut' || id === 'qikiqtarjuaq') {
    const tide = -net.GLOBAL_STATIONS[stationIdx - 1].elevationM
    placer.waterLevel = w => {
      if (w.a1 - w.a0 > 4000 || (id === 'sisimiut' && w.l1 < -2100)) return tide
      if (id === 'sisimiut' && geomMod.ringContains(w.rings[0], 1150, -230)) return -0.3
      return undefined
    }
  }
  // Keep Pangnirtung Fjord at project sea zero below the +25 m halt.
  if (id === 'pangnirtung') placer.waterLevel = w => w.a1 - w.a0 > 10_000 ? -25 : undefined
  // The Saguenay and St Lawrence share a tide datum. Lac de l’Anse à l’Eau
  // (OSM way 105660023) sits on a separate 25 m shelf above the approach bore.
  if (id === 'tadoussac') placer.waterLevel = (w) => {
    if (w.a1 - w.a0 > 10_000) return -23.1
    if (geomMod.ringContains(w.rings[0], -1050, 0)) return 25 - 23.1
    return undefined
  }
  // Both river polygons meet under the Saint-Charles truss. Their baked Y
  // is the top of the quay, not sea level. Match the flat station apron
  // (−0.40 m plus the 2 cm water lift). ShoreMap drops the water another 1.1 m.
  if (id === 'quebec-city') placer.waterLevel = w =>
    Math.max(w.a1 - w.a0, w.l1 - w.l0) > 2_800 ? -0.38 : undefined
  // Both channels of the tidal Koksoak share the line's sea-level datum.
  // Inland ponds on the plateau still take their own local terrain levels.
  if (id === 'kuujjuaq') placer.waterLevel = w =>
    geomMod.ringContains(w.rings[0], -2500, 0) ? -39 : undefined
  // At the port the 18 km St Lawrence polygon meets a 21.4 m shelf.
  // Its sea level is independent of the inland lakes on the mill plateau.
  if (id === 'baie-comeau') placer.waterLevel = w =>
    w.a1 - w.a0 > 10_000 ? -21.4 : undefined
  // Pointe-au-Pic. Keep the tide level at the quay. The 150 m bluff samples
  // also lift the Malbaie through the Clermont railway bridge at (6044, 7149).
  if (id === 'la-malbaie') placer.waterLevel = w => {
    if (geomMod.ringContains(w.rings[0], 6044, 7149)) return -3.5
    if (w.a1 - w.a0 > 10_000) return -0.38
    return undefined
  }
  const ex = surrMod.stationExclusion(id, stopS, spline)
  const below = beside ? viaductMod.openUnderViaduct(ex, beside) : ex

  // The Penn street terrace carries the buildings, roads and street furniture.
  // The railway and underlying ground stay on the unmodified terrain.
  const terrainPlacer = placer
  if (id === 'new-york-penn') {
    kit = pennStreetKit(kit, geomMod.KIT_ROAD_FLAG_NO_BALLAST_CUT)
    placer = pennStreetLevel(placer)
  }
  const placements = []
  const ledger = [], drawn = new Map()
  const record = (name, acc) => {
    const from = drawn.get(acc) ?? 0
    if (acc.idx.length > from) ledger.push({ name, acc, from, to: acc.idx.length })
    drawn.set(acc, acc.idx.length)
  }
  const ringA = geomMod.newAcc()
  const stationCountry = net.GLOBAL_STATIONS[stationIdx - 1]?.country
  // The runtime draws the ordinary houses near an alpine line as models, so the pack leaves them out.
  const homeRows = [], withYards = ALPINE.has(stationCountry), withHomes = withYards && id !== 'zurich-hb' && !kit.districtWays
  drain(
    geomMod.buildRingA(kit, placer, ex, ringA, placements, {
      stationBuilding: !hasHero,
      country: stationCountry,
      ...(withHomes ? { homes: (h) => { if (Math.abs(placer.track(h.cx, h.cz)[1]) > HOMES_WITHIN_M) return null; homeRows.push(h.seed); return geomMod.newAcc() } } : {}),
      ...(bostonDeparture ? {} : { covered: (along) => splineMod.computeTunnelFactor(stopS + along) > 0 }),
      ...(heroBounds ? { skipCanopiesInBox: heroBounds } : {}),
      ...(landmarkBounds ? { skipLandmarksInBox: landmarkBounds } : {})
    })
  )

  addDistrictDetails(kit, placements, placer, geomMod, ringA)
  if (id === 'providence') addProvidenceCourt(placer, geomMod, ringA)
  record('ring A', ringA)
  const modelled = modelledStreets(id, placer, stopS)
  const streets = geomMod.newAcc(), decks = geomMod.newAcc()
  const water = geomMod.kitWater(kit)
  const reachM = Math.max(ROAD_MAX_DIST_M, kit.rM ?? 0)
  const cityTiles = new Set(
    (kit.ct ?? [])
      .filter(([, , pct]) => pct / 100 >= kitsMod.STATION_KIT_CITY_TILE_COVER)
      .map(([i, j]) => kitsMod.builtUpTileKey(i, j))
  )
  const tileM = kit.tileM
  const waterPlacer = levels ? { ...placer, ground: placer.openGround } : placer
  // One mesh for all water: the game takes each open edge of it for a shore, so a cut through a river would get walls.
  const water3d = geomMod.newAcc()
  drain(geomMod.buildWater(kit, waterPlacer, water3d, reachM))
  record('water', water3d)
  const walk = footway?.rangeM ?? (footway?.sections ? [footway.sections[0][0], footway.sections.at(-1)[0]] : null)
  // Past the buffer stops the game has no land of its own.
  const landless = (a) => a > ex.trackEndAlong && a < PAST_BUFFERS_M
  const classOf = geomMod.groundClasses(kit, (a) => landless(a) || (walk !== null && a > walk[0] - WALK_MARGIN_M && a < walk[1] + WALK_MARGIN_M))
  const flatFrom = streets.idx.length
  // At Gare du Palais the exact fold samples the return tangent. Joining
  // that row to the incoming one crosses the paving triangles over the
  // rails. Finish the last strip in the straight shed's incoming frame.
  const yard = id === 'quebec-city' ? {
    ...placer,
    line(along) {
      const row = placer.line(along)
      return along === below.trackEndAlong ? { ...row, lx: placer.lx, lz: placer.lz } : row
    }
  } : terrainPlacer
  drain(geomMod.buildTrackside(yard, below, streets, ROAD_MAX_DIST_M, water, classOf))
  record('trackside ground', streets)
  drain(
    geomMod.buildGround(terrainPlacer, below, streets, ROAD_MAX_DIST_M, water, classOf, {
      radiusM: reachM,
      // Square paving with cut edges filled the gaps between painted streets. The modelled ones need none.
      keep: (al, lf) => !modelled?.(placer.fx * al + placer.lx * lf, placer.fz * al + placer.lz * lf) && cityTiles.has(kitsMod.builtUpTileKey(Math.floor(al / tileM), Math.floor(lf / tileM)))
    })
  )
  if (id === 'new-york-penn') addPennPaving(kit, placer, geomMod, streets)
  record('city ground', streets)
  drain(geomMod.buildSurfacePads(kit, placer, below, streets, water))
  record('surface pads', streets)
  let groundEnd = streets.idx.length
  if (levels) {
    const yard = lines ? JSON.parse(readFileSync(join(REPO_ROOT, 'src/world/boston/terminalTracks.json'), 'utf8')).map(t => t.map(([left, y, along]) => [along, left, y])) : []
    const toFrame = rows => rows.map(p => [placer.fx * p.x + placer.fz * p.z, placer.lx * p.x + placer.lz * p.z, p.y])
    const levelTracks = [
      ...Object.values(lines ?? gameTracks(spline, splineMod.evaluateTrack2LateralOffset, stopS, anchor, ROAD_MAX_DIST_M)).map(toFrame),
      ...(lines ? Object.values(southSecondTracks(mods, stopS, ROAD_MAX_DIST_M)).map(toFrame) : []),
      ...yard
    ]
    levelsMod.dropInsideLevels(streets, flatFrom, placer, levelGround)
    // Surveyed land is the first batch in buildRoadLevels, before structures.
    groundEnd = streets.idx.length + levels.ground.t.length
    drain(levelsMod.buildRoadLevels(levels, placer, levelGround, levelTracks, streets, decks))
    record('road levels', decks)
    record('road levels', streets)
  }
  const compiledRoadGraph = roadGraph === undefined ? loadStationRoadGraph(id) : roadGraph
  const rampSides = []
  const farCrossings = geomMod.newAcc()
  const roadSplat = bakeRoadSplat({ kit, placer, ex: below, modelled })
  const approach = id === 'beijing-south' && !compiledRoadGraph ? splitBeijingRoads(kit) : null
  if (approach) {
    drain(geomMod.buildRoads(kit, placer, ex, streets, reachM, { roadGraph: approach.roadGraph, omitCorridorRoads: true }))
    addBeijingFronts(approach.input, placements, placer, geomMod, ringA, streets)
  }
  const roadPlacer = lines ? trackAcrossLines(placer, Object.values(lines)) : placer
  drain(
    geomMod.buildRoads(approach?.remainder ?? kit, roadPlacer, below, streets, reachM, {
      roadGraph: compiledRoadGraph,
      surveyedCutting: beside ? along => kitsMod.hasTrackside(beside, along) : undefined,
      rampSides,
      farCrossings,
      omitCorridorRoads: Boolean(roadSplat),
      modelledStreets: modelled ?? undefined,
      skipServiceAprons: walk !== null ? (a) => a > walk[0] - WALK_MARGIN_M && a < walk[1] + WALK_MARGIN_M : undefined,
      pierExcludeBoxes: necExtraPierClearBoxes(id) ?? undefined
    })
  )
  if (bostonDeparture) levelsMod.clearJunctionGround(streets, flatFrom, groundEnd)
  record('roads', streets)
  const yardCeilings = []
  if (id === 'quebec-city') for (let i = 0; i < streets.idx.length; i += 3) {
    const ids = streets.idx.slice(i, i + 3)
    if (!ids.every(v => streets.nrm[v * 3 + 1] < -0.5)) continue
    const points = ids.map(v => {
      const x = streets.pos[v * 3], z = streets.pos[v * 3 + 2]
      return [placer.lx * x + placer.lz * z, streets.pos[v * 3 + 1], placer.fx * x + placer.fz * z]
    })
    if (Math.max(...points.map(p => p[2])) < -650 || Math.min(...points.map(p => p[2])) > 40 || Math.min(...points.map(p => p[0])) > 12 || Math.max(...points.map(p => p[0])) < -65) continue
    yardCeilings.push(points.flat().map(n => Math.round(n * 1000) / 1000))
  }
  record('far crossings', farCrossings)
  const edges = new Map(farCrossings.idx.length ? [['far', farCrossings]] : [])
  if (beside) {
    const fold = placer.foldS
    const chunkOf = k => { if (!edges.has(k)) edges.set(k, geomMod.newAcc()); return edges.get(k) }
    const rimTrees = edgeMod.buildRailEdges(kit, placer, beside, past => splineMod.isSurveyedCover(fold + past), chunkOf, edgeMod.edgeStyleOf(net.GLOBAL_STATIONS[stationIdx - 1].country), past => profileMod.openSideAt(id, past))
    for (const opening of beside.openings ?? []) geomMod.buildLineBridges(placer, chunkOf(Math.floor((opening[0] - beside.startM) / edgeMod.EDGE_CHUNK_M)), [opening], kit.rails, beside.openingSlabM)
    viaductMod.buildViaduct(placer, beside, (along) => chunkOf(Math.floor((along - beside.startM) / edgeMod.EDGE_CHUNK_M)), edgeMod.EDGE_CHUNK_M)
    for (const { a, b, y } of rampSides) edgeMod.railing(chunkOf(-1), a, b, y, 0x565c60)
    kit = { ...kit, rimTrees }
  }
  if (!compiledRoadGraph) addShenlanApproach(kit, placer, ex, geomMod, streets)
  for (const acc of edges.values()) record('rail edges', acc)
  drain(geomMod.buildTram(kit, placer, below, streets, ROAD_MAX_DIST_M))
  record('tram', streets)

  if (footway) {
    const reserve = { ...ex, boxes: [...ex.boxes, ...ex.ballast, ...(Array.isArray(heroBounds) ? heroBounds : heroBounds ? [heroBounds] : [])] }
    const blocked = poly => {
      const xs = poly.map(p => p[1]), zs = poly.map(p => p[0])
      return geomMod.placedBlocked(placer, xs, zs, (xs[0] + xs[2]) / 2, (zs[0] + zs[2]) / 2, reserve)
    }
    if (!addFootway(footway, kit, streets, placements, blocked)) throw new Error('Review stale or obstructed footway for ' + id)
  }

  const ringC = geomMod.newAcc()
  drain(geomMod.buildRingC(kit, placer, ex, ringC, placements))
  const ringD = geomMod.newAcc()
  drain(geomMod.buildRingD(kit, placer, ex, ringD, placements))
  record('footway', streets)
  record('ring C', ringC)
  record('ring D', ringD)
  // The runtime builds these from the mapped tracks, so they are swept here and not written.
  if (kit.railMouths) {
    const graph = { runs: [], buffers: [], stats: null }, works = geomMod.newAcc(), masts = geomMod.newAcc()
    drain(geomMod.buildRails(kit, placer, ex, geomMod.newAcc(), kit.railM ?? ROAD_MAX_DIST_M, undefined, graph))
    drain(geomMod.buildRailWorks(graph, placer, ex, works))
    // The rows keep their phase on the route, and the loop is no multiple of their pitch: they stand elsewhere on each lap.
    for (const phase of [0, 10, 20, 30, 40, 50]) drain(yardMod.buildYardCatenary(graph, { ...placer, rows: (first, pitch) => placer.rows(first + phase, pitch) }, ex, masts, yardMod.newYardWires(), new Set()))
    record('rail works', works)
    record('yard masts', masts)
  }
  const rawTracks = lines ?? gameTracks(spline, splineMod.evaluateTrack2LateralOffset, stopS, anchor, CLEARANCE_REACH_M, 2, railMod.surveyedSecondTrackDrop)
  const sweepTracks = ex.nativeBranches && !ex.nativeBranches.includes(1)
    ? { main: rawTracks.main.filter((p) => p.d <= ex.trackEndAlong) }
    : rawTracks
  const sweep = clearanceSweep(sweepTracks)
  const clearance = ledger.flatMap(({ name, acc, from, to }) => clearanceStretches(sweep(acc, from, to)).map((hit) => ({ name, ...hit })))
  const fouled = checkClearance ? newClearanceHits(id, clearance) : []
  if (fouled.length) throw new Error(`${id}: baked objects inside the clearance of the train:\n${fouled.join('\n')}`)

  if (checkClearance && kit.rails?.length) checkTracks(mods, id, kit, placer, ex)

  const doc = new Document()
  doc.getRoot().getAsset().generator = 'chill-window-station-pack-bake'
  doc.createExtension(KHRMeshQuantization).setRequired(true)
  const buffer = doc.createBuffer()
  const scene = doc.createScene(`StationKit_${id}`)

  addQuantizedAccNode(doc, buffer, scene, { name: `StationKit_${id}_A`, ring: 'A', acc: ringA })
  const { near: streetsNear, outer: streetsOuter } = splitAccByRadius(streets, NEAR_STREET_RADIUS_M, geomMod.newAcc)
  addQuantizedAccNode(doc, buffer, scene, { name: `StationKit_${id}_roads_near`, ring: 'roads', acc: streetsNear, nonUniformY: true })
  addQuantizedAccNode(doc, buffer, scene, { name: `StationKit_${id}_roads_outer`, ring: 'roads', acc: streetsOuter, nonUniformY: true, spanScale: 0.1, normalSnap: 8 })
  addQuantizedAccNode(doc, buffer, scene, { name: `StationKit_${id}_roads_decks`, ring: 'roads', acc: decks, fineDeck: true })
  addQuantizedAccNode(doc, buffer, scene, { name: `StationKit_${id}_water`, ring: 'roads', acc: water3d, nonUniformY: true, spanScale: 0.1, normalSnap: 8 })
  for (const [k, acc] of edges) addQuantizedAccNode(doc, buffer, scene, { name: `StationKit_${id}_edges_${k}`, ring: 'roads', acc, spanScale: 0.04 })
  // Preserve each original Ring C lattice (33ce2a44, Hongqiao f92a885e2086,
  // Beijing South 1f1084505a4d) when extending the terrain disk.
  // A changed distant ground extreme otherwise moves buildings inside the preserved city.
  addQuantizedAccNode(doc, buffer, scene, {
    name: `StationKit_${id}_C`, ring: 'C', acc: ringC,
    centerY: id === 'shanghai-hongqiao' ? 24.409829745518763
      : id === 'beijing-south' && terrain?.n === 155 ? 97.14039081610598 : undefined
  })
  addQuantizedAccNode(doc, buffer, scene, { name: `StationKit_${id}_D`, ring: 'D', acc: ringD })

  // Check the quantized road, including junction flares, while the placer still has its terrain.
  const blocked = NEC_CLEAR_STATIONS.has(id) || ALPINE_CLEAR_STATIONS.has(id) ? streetClearance(scene, geomMod.ROAD_MARK_CODE, id) : undefined
  const props = { lamps: [], cars: [], bollards: [], signals: [], signalMasts: [] }
  drain(geomMod.buildStreetProps(kit, placer, below, props, {
    roadGraph: compiledRoadGraph,
    poleBlocked: blocked
  }))
  // Providence and Zephyr filter after placement, using their own kerb margins.
  // The NEC can retry its signals at the next clear position during placement.
  let excludedTreeIndices = []
  if (blocked) excludedTreeIndices = blockedTrees(kit.trees ?? [], placer, blocked)
  else if (id === 'providence') excludedTreeIndices = clearProvidenceStreets(scene, kit, placer, props, geomMod.ROAD_MARK_CODE)
  else if (ZEPHYR_CLEAR_STATIONS.has(id) || MEQC_CLEAR_STATIONS.has(id) || LAKE_SHORE_CLEAR_STATIONS.has(id)) {
    excludedTreeIndices = clearStationStreets(scene, kit, placer, props, geomMod.ROAD_MARK_CODE, {
      propMargin: 0,
      lampMargin: ZEPHYR_CLEAR_STATIONS.has(id) ? 0.85 : 0,
      id
    })
  }
  if (id === 'quebec-city') {
    // The source-frame street clearance follows the VIA approach. At the fork
    // a crown can also reach across the independently curved Charlevoix lead.
    const rows = placer.rows(stopS, 4).filter(p => p.branch === 1 && p.s - stopS < 2_000)
    const excluded = new Set(excludedTreeIndices)
    for (let i = 0; i < kit.trees.length; i += 2) {
      const a = kit.trees[i] / 10, l = kit.trees[i + 1] / 10
      const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
      if (rows.some(p => Math.hypot(p.x - x, p.z - z) < 9 ||
        Math.hypot(p.x - p.lx * p.secondTrackM - x, p.z - p.lz * p.secondTrackM - z) < 9)) excluded.add(i / 2)
    }
    excludedTreeIndices = [...excluded]
  }
  const arcticSet = buildArcticStationProps(id, kit, placer, ex)
  kitsMod.setStationKitTerrain(id, null)
  kitsMod.setBakePreviewKitId?.(null)
  realTrackMod.setRealTrackLine(id, null)

  await MeshoptEncoder.ready
  await doc.transform(weld({ overwrite: true }), reorder({ encoder: MeshoptEncoder, target: 'size' }))

  // GPU-instanced street props via EXT_mesh_gpu_instancing
  const instExt = doc.createExtension(EXTMeshGPUInstancing)
  const geos = propsMod.createStreetPropGeometries()
  const propCounts = {}
  for (const [kind, geo, list] of [
    ['lamps', geos.lamp, props.lamps],
    ['cars', geos.car, props.cars],
    ['bollards', geos.bollard, props.bollards],
    ['signals', geos.signal, props.signals],
    ['signalMasts', geos.signalMast, props.signalMasts]
  ]) {
    const n = list.length / 4
    propCounts[kind] = n
    if (!n) {
      geo.dispose()
      continue
    }
    const posAttr = geo.getAttribute('position')
    const nrmAttr = geo.getAttribute('normal')
    const colAttr = geo.getAttribute('color')
    const prim = doc
      .createPrimitive()
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(posAttr.array)).setBuffer(buffer))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(nrmAttr.array)).setBuffer(buffer))
    if (colAttr) {
      prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(new Float32Array(colAttr.array)).setBuffer(buffer))
    }
    if (geo.index) {
      const arr = geo.index.array
      prim.setIndices(
        doc
          .createAccessor()
          .setType('SCALAR')
          .setArray(arr instanceof Uint32Array ? new Uint32Array(arr) : new Uint16Array(arr))
          .setBuffer(buffer)
      )
    }
    geo.dispose()

    const translations = new Float32Array(n * 3)
    const rotations = new Float32Array(n * 4)
    const colors = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      translations[i * 3] = list[i * 4]
      translations[i * 3 + 1] = list[i * 4 + 1]
      translations[i * 3 + 2] = list[i * 4 + 2]
      const half = list[i * 4 + 3] * 0.5
      rotations[i * 4] = 0
      rotations[i * 4 + 1] = Math.sin(half)
      rotations[i * 4 + 2] = 0
      rotations[i * 4 + 3] = Math.cos(half)
      const [r, g, b] = srgbHexToLinearRgb(propsMod.streetPropColourHex(kind, i))
      colors[i * 3] = r
      colors[i * 3 + 1] = g
      colors[i * 3 + 2] = b
    }

    const batch = instExt
      .createInstancedMesh()
      .setAttribute('TRANSLATION', doc.createAccessor().setType('VEC3').setArray(translations).setBuffer(buffer))
      .setAttribute('ROTATION', doc.createAccessor().setType('VEC4').setArray(rotations).setBuffer(buffer))
      .setAttribute('_COLOR_0', doc.createAccessor().setType('VEC3').setArray(colors).setBuffer(buffer))

    const name = `StationKit_${id}_${kind}`
    const mesh = doc.createMesh(name).addPrimitive(prim)
    const node = doc
      .createNode(name)
      .setMesh(mesh)
      .setExtension('EXT_mesh_gpu_instancing', batch)
      .setExtras({ ring: 'roads', prop: kind, instances: n })
    if (kind === 'lamps' && blocked) {
      const excludedFurniture = []
      for (const { i, planter, x, z } of propsMod.lampFurniture(n)) {
        const yaw = list[i * 4 + 3], c = Math.cos(yaw), s = Math.sin(yaw)
        // Check the corners, edge midpoints and centre in the lamp frame.
        const width = planter ? 1.16 : 0.32, depth = planter ? 0.66 : 0.93
        const hits = (dx, dz) => blocked(translations[i * 3] + c * dx + s * dz,
          translations[i * 3 + 2] - s * dx + c * dz, translations[i * 3 + 1])
        if ([-width, 0, width].some(u => [-depth, 0, depth].some(v => hits(x + u, z + v)))) excludedFurniture.push(i)
      }
      if (excludedFurniture.length) node.setExtras({ ...node.getExtras(), excludedFurniture })
    }
    scene.addChild(node)
  }

  // Northern Canada GPU-instanced Arctic prop kit (containers, fuel tanks, utility poles, porches, pickups, boulders, snowdrifts)
  if (arcticSet) {
    const aGeos = createArcticPropGeometries()
    const aMap = [
      ['arcticContainers', aGeos.container],
      ['arcticFuelTanks', aGeos.fuelTank],
      ['arcticPoles', aGeos.utilityPole],
      ['arcticPorches', aGeos.porch],
      ['arcticPickups', aGeos.pickup],
      ['arcticBoulders', aGeos.boulder],
      ['arcticDrifts', aGeos.snowdrift]
    ]
    for (const [kind, geo] of aMap) {
      const { list, colors: hexes } = arcticSet[kind]
      const n = list.length / 4
      propCounts[kind] = n
      if (!n) {
        geo.dispose()
        continue
      }
      const posAttr = geo.getAttribute('position')
      const nrmAttr = geo.getAttribute('normal')
      const colAttr = geo.getAttribute('color')
      const prim = doc
        .createPrimitive()
        .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(posAttr.array)).setBuffer(buffer))
        .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(nrmAttr.array)).setBuffer(buffer))
      if (colAttr) prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(new Float32Array(colAttr.array)).setBuffer(buffer))
      geo.dispose()
      const translations = new Float32Array(n * 3)
      const rotations = new Float32Array(n * 4)
      const colors = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) {
        translations[i * 3] = list[i * 4]
        translations[i * 3 + 1] = list[i * 4 + 1]
        translations[i * 3 + 2] = list[i * 4 + 2]
        const half = list[i * 4 + 3] * 0.5
        rotations[i * 4] = 0
        rotations[i * 4 + 1] = Math.sin(half)
        rotations[i * 4 + 2] = 0
        rotations[i * 4 + 3] = Math.cos(half)
        const [r, g, b] = srgbHexToLinearRgb(hexes[i] ?? 0xffffff)
        colors[i * 3] = r
        colors[i * 3 + 1] = g
        colors[i * 3 + 2] = b
      }
      const batch = instExt
        .createInstancedMesh()
        .setAttribute('TRANSLATION', doc.createAccessor().setType('VEC3').setArray(translations).setBuffer(buffer))
        .setAttribute('ROTATION', doc.createAccessor().setType('VEC4').setArray(rotations).setBuffer(buffer))
        .setAttribute('_COLOR_0', doc.createAccessor().setType('VEC3').setArray(colors).setBuffer(buffer))
      const name = `StationKit_${id}_${kind}`
      const mesh = doc.createMesh(name).addPrimitive(prim)
      const node = doc
        .createNode(name)
        .setMesh(mesh)
        .setExtension('EXT_mesh_gpu_instancing', batch)
        .setExtras({ ring: 'roads', prop: kind, instances: n })
      scene.addChild(node)
    }
  }

  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })

  const io = await getNodeIO()
  const glb = Buffer.from(await io.writeBinary(doc))

  const bakedBuildings = { A: 0, C: 0, D: 0 }
  for (const p of placements) {
    if (p.ring === 'A' && p.index >= 0) bakedBuildings.A++
    else if (p.ring === 'C') bakedBuildings.C++
    else if (p.ring === 'D') bakedBuildings.D++
  }

  // Trimmed kit JSON: omits station/canopies/a/roads/tram/water/signals (all baked in scene.glb),
  // keeping compact 2D footprints for live-frame Ring B/Bfar, 3D rails, trees, built-up/land-cover and panorama.
  const grass = yardGrassCells(kit, geomMod, (a, l) => {
    // Beside the departure line of a terminus buildGround stops short and buildTrackside does not run.
    const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
    return placer.routeS(x, z) > stopS + ex.trackEndAlong && Math.abs(placer.track(x, z)[1]) < geomMod.TRACKSIDE_HALF_M - 4
  }, placer)
  let vergeTrees =
    Math.floor((kit.trees?.length ?? 0) / 2) < geomMod.STREET_TREE_SYNTH_MAX_OSM
      ? geomMod.synthesizeVergeStreetTrees(kit, placer, below)
      : []
  if (blocked && vergeTrees.length) {
    const excluded = new Set(blockedTrees(vergeTrees, placer, blocked))
    vergeTrees = vergeTrees.filter((_, i) => !excluded.has(i >> 1))
  }
  if (NEC_FIX_STATIONS.has(id) && vergeTrees.length) {
    vergeTrees = filterTreesOutOfParking(vergeTrees, kit, geomMod, 4.5)
  }
  const trimmed = {
    v: kit.v,
    id: kit.id,
    name: kit.name,
    attribution: kit.attribution,
    license: kit.license,
    travelBearingDeg: kit.travelBearingDeg,
    platformSideInGame: kit.platformSideInGame,
    ...(kit.sourceFrame ? { sourceFrame: kit.sourceFrame, sourceWater: kit.sourceWater } : {}),
    tileM: kit.tileM,
    station: null,
    ...(kit.pal ? { pal: kit.pal } : {}),
    canopies: [],
    a: [],
    b: kit.b ?? [],
    ...(kit.bf ? { bf: kit.bf } : {}),
    ...(kit.bt ? { bt: kit.bt } : {}),
    ...(kit.lc ? { lc: kit.lc } : {}),
    ...(kit.green ? { green: kit.green } : {}),
    ...(kit.trees ? { trees: kit.trees } : {}),
    ...(excludedTreeIndices.length ? { excludedTreeIndices } : {}),
    ...(kit.rimTrees ? { rimTrees: kit.rimTrees } : {}),
    ...(vergeTrees.length ? { vergeTrees } : {}),
    c: kit.c ?? [],
    d: kit.d ?? [],
    // Baked pavement is already drawn. The live greenery pass still needs the lane widths.
    roads: id === 'providence' ? kit.roads.filter(row => geomMod.decodeKitRoad(row).cls <= 6) : [],
    ...(deckRoads.length ? { deckRoads } : {}),
    ...(yardCeilings.length ? { yardCeilings } : {}),
    ...(kit.rails ? { rails: kit.rails } : {}),
    ...(kit.railUse ? { railUse: kit.railUse } : {}),
    ...(kit.railMouths ? { railMouths: kit.railMouths } : {}),
    ...(kit.railDecks ? { railDecks: kit.railDecks } : {}),
    ...(kit.railGuide ? { railGuide: kit.railGuide } : {}),
    ...(kit.railMain ? { railMain: kit.railMain } : {}),
    ...(kit.railJoins ? { railJoins: kit.railJoins } : {}),
    ...(kit.railM ? { railM: kit.railM } : {}),
    ...(grass ? { grass } : {}),
    ...(kit.e ? { e: kit.e } : {}),
    ...(homeRows.length ? { ha: homeRows.map((i) => kit.a[i]) } : {}),
    ...(withYards ? { hr: streetsNearLine(kit, geomMod, placer) } : {}),
    ...(kit.ef ? { ef: kit.ef } : {}),
    ...(kit.ct ? { ct: kit.ct } : {}),
    ...(kit.rM ? { rM: kit.rM } : {}),
    skyline: kit.skyline,
    bakedRings: ['A', 'C', 'D', 'streets', 'props'],
    bakedBuildings
  }

  return {
    glb,
    trimmedKit: Buffer.from(JSON.stringify(packKitRows(trimmed))),
    roadSplat: roadSplat ? { png: roadSplat.png, meta: roadSplat.meta } : null,
    placements: placements.map(({ xz, ...p }) => ({ ...p, local: trackLocal(xz, placer) })),
    stats: {
      clearance,
      bakedBuildings,
      propCounts,
      roadSplat: roadSplat?.stats ?? null,
      triangles: {
        A: ringA.idx.length / 3,
        roadsNear: streetsNear.idx.length / 3,
        roadsOuter: streetsOuter.idx.length / 3,
        roadsDecks: decks.idx.length / 3,
        C: ringC.idx.length / 3,
        D: ringD.idx.length / 3
      }
    }
  }
}
