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
import { addBeijingFronts, splitBeijingRoads } from './beijingSouth.mjs'
import { addFootway } from './footway.mjs'
import { addDistrictDetails } from './districtDetails.mjs'
import { packKitRows } from './kitRows.mjs'
import { yardGrassCells } from './yardGrass.mjs'
import { bakeRoadSplat } from './bakeRoadSplat.mjs'
import { checkTracks } from './trackCheck.mjs'
import { clearanceStretches, clearanceSweep, gameTracks, newClearanceHits } from './clearance.mjs'

export const BAKE_GLB_SCHEMA_VERSION = 8
/** Scale factor encoded into Int16 `_SPAN` (50 units/m = 0.02 m precision, range +-655 m). */
export const BAKED_SPAN_SCALE = 0.02

const REPO_ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const ROAD_MAX_DIST_M = 2_000
const NEAR_STREET_RADIUS_M = 600
/** The rows of the measured ground beside a surveyed line end at 14 km. */
const CLEARANCE_REACH_M = 14_500

/**
 * Compiles the offline Road Stage B1 graph in memory from committed `docs/landscape/stations/streets/<id>.json`
 * and `osm/<id>.json` when present (returning null to fall back cleanly to legacy `kit.roads`).
 * Raw `roadGraph` JSON is never shipped in the pack's `trimmedKit`.
 */
export function loadStationRoadGraph(id, rootDir = REPO_ROOT) {
  const streetsPath = join(rootDir, 'docs/landscape/stations/streets', `${id}.json`)
  if (!existsSync(streetsPath)) return null
  const streets = JSON.parse(readFileSync(streetsPath, 'utf8'))
  const osmPath = join(rootDir, 'docs/landscape/stations/osm', `${id}.json`)
  const osm = existsSync(osmPath) ? JSON.parse(readFileSync(osmPath, 'utf8')) : null
  return serializeRoadGraph(compileRoadGraph({ streets, osm }))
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
  const [net, splineMod, surfMod, patchMod, realTrackMod, kitsMod, geomMod, surrMod, propsMod, edgeMod, profileMod, viaductMod, yardMod, railMod, netMod, auditMod] = await Promise.all([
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
    server.ssrLoadModule('/src/world/trackAudit.ts')
  ])
  const { loadScapes } = await server.ssrLoadModule('/src/world/legScape.ts')
  await loadScapes()
  return { net, splineMod, surfMod, patchMod, realTrackMod, kitsMod, geomMod, surrMod, propsMod, edgeMod, profileMod, viaductMod, yardMod, railMod, netMod, auditMod }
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
function addQuantizedAccNode(doc, buffer, scene, { name, ring, acc, centerY, nonUniformY = false, wrapSpanY = false, spanScale = BAKED_SPAN_SCALE, normalSnap = 0 }) {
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
  if (nonUniformY) {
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
    if (ring === 'roads' && code < 8) continue
    if (ring === 'roads' && code >= 16 && tint[i * 4 + 2] >= 128) continue
    if (ring === 'roads' && isOuterRoad && code >= 21) continue
    const s0 = acc.span[i * 2]
    const s1 = ring === 'roads' && code >= 21 ? 0 : wrapSpanY ? (((acc.span[i * 2 + 1] % 9) + 9) % 9) : acc.span[i * 2 + 1]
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
 * Bakes one station kit into `{ glb: Buffer, trimmedKit: Buffer, stats }`.
 * - `glb`: Ring A, C, D, near/outer streets (water, trackside, ground, roads, tram) compressed with
 *   `EXT_meshopt_compression` + `KHR_mesh_quantization`, plus street props (lamps, cars, bollards, signals)
 *   with `EXT_mesh_gpu_instancing`.
 * - `trimmedKit`: compact kit JSON keeping only the data still built in the live spline frame (Ring B/Bfar,
 *   3D rails/turnouts, street trees, built-up/land-cover tiles, and panorama inputs).
 */
export async function bakeStationGlb({ id, kit, terrain, track, hasHero = false, heroBounds = null, roadGraph = undefined, footway, checkClearance = true, mods }) {
  let roadKit = kit
  let belowGradeRoads
  const bostonDeparture = id === 'boston-south'
  if (bostonDeparture) {
    // Preserve the previous Frontage Road exclusions and the source kit.
    const match = new Set(['-6861,1075,-2841,422', '-7283,1293,-6861,1075', '-2841,422,-1967,469'])
    const roads = kit.roads.filter(row =>
      !match.delete([row[3], row[4], ...row.slice(-2)].join(',')))
    if (match.size) throw new Error('Review Frontage Road joins after the district refresh')
    // Keep prop seeds stable. The Blender spans replace only the pavement
    // ribbons. Mark their approaches as elevated for the ground-prop pass.
    const spans = new Set([
      '-7283,1293,-6828,1151', '-6828,1151,-6125,933', '-6125,933,-4197,740', '-4197,740,-3430,702',
      '-13198,1767,-4206,843', '-4206,843,-3124,655'
    ])
    const owned = new Set(roads.filter(row => spans.delete([row[3], row[4], ...row.slice(-2)].join(','))))
    const approach = roads.find(row => row[3] === -17436 && row.at(-2) === -13198 && row.at(-1) === 1767)
    const fork = roads.find(row => row[3] === -8163 && row[4] === 1528 && row.at(-2) === -7283 && row.at(-1) === 1293)
    // Eastbound I-90 descends well below the flat kit surface. Omit only
    // its spurious asphalt strip, keeping the ramp at the shared fork and
    // the ground beside the tracks. Never punch a hole through that ground.
    const recessed = roads.filter(row => row.join(',') === '0,0,55,-5642,3384,-5535,2247,-5361,1461')
    if (recessed.length !== 1) throw new Error('Review the I-90 eastbound approach after the district refresh')
    belowGradeRoads = new Set(recessed)
    if (spans.size || !approach || !fork || roadGraph) throw new Error('Review South Bay joins after the district refresh')
    kit = { ...kit, roads: roads.map(row => owned.has(row) ? [row[0], row[1] | mods.geomMod.KIT_ROAD_FLAG_BRIDGE, ...row.slice(2)] : row) }
    roadKit = { ...kit, roads: roads.filter(row => !owned.has(row)).map(row => {
      if (row === approach) return [...row.slice(0, -2), -14100, 1785]
      if (row === fork) return [...row.slice(0, -2), -8000, 1484]
      return row
    }) }
  }
  const { net, splineMod, surfMod, patchMod, realTrackMod, kitsMod, geomMod, surrMod, propsMod, edgeMod, profileMod, viaductMod, yardMod, railMod } = mods
  const stationIdx = net.getStationIndexById(id)
  if (!stationIdx || stationIdx < 1) throw new Error(`station ${id} not found in GlobalRailNetwork`)
  const stopS = net.getStationStopS(stationIdx)

  patchMod.setTerrainSessionSeed(patchMod.DETERMINISTIC_TERRAIN_SEED)
  realTrackMod.clearRealTrackLines()
  if (track) realTrackMod.setRealTrackLine(id, track)
  kitsMod.setBakePreviewKitId?.(id)
  const side = terrain?.trackside, beside = side ? kitsMod.makeTrackside(side.meta, side.h) : null
  kitsMod.setStationKitTerrain(id, terrain ? { ...terrain, ...(beside ? { trackside: beside } : {}) } : null)

  const spline = new splineMod.WorldSpline(stopS)
  spline.bostonDeparture = bostonDeparture
  const surface = new surfMod.UnifiedWorldSurface(spline)
  const anchor = spline.sampleLocal(stopS).worldPos.clone()
  if (bostonDeparture) anchor.set(0, anchor.y, 0)
  const placer = surrMod.makePlacer(spline, surface, stopS, anchor)
  if (beside?.rivers) placer.waterY = (a, l) => {
    const river = kitsMod.riverAt(beside, a, l)
    return river ? -kitsMod.STATION_KIT_GROUND_BELOW_RAIL_M + river.level : undefined
  }
  const ex = surrMod.stationExclusion(id, stopS)
  const below = beside ? viaductMod.openUnderViaduct(ex, beside) : ex

  const placements = []
  const ledger = [], drawn = new Map()
  const record = (name, acc) => {
    const from = drawn.get(acc) ?? 0
    if (acc.idx.length > from) ledger.push({ name, acc, from, to: acc.idx.length })
    drawn.set(acc, acc.idx.length)
  }
  const ringA = geomMod.newAcc()
  drain(
    geomMod.buildRingA(kit, placer, ex, ringA, placements, {
      stationBuilding: !hasHero,
      ...(heroBounds ? { skipCanopiesInBox: heroBounds } : {})
    })
  )

  addDistrictDetails(kit, placements, placer, geomMod, ringA)
  record('ring A', ringA)
  const modelled = modelledStreets(id, placer, stopS)
  const streets = geomMod.newAcc()
  const water = geomMod.kitWater(kit)
  const reachM = Math.max(ROAD_MAX_DIST_M, kit.rM ?? 0)
  const cityTiles = new Set(
    (kit.ct ?? [])
      .filter(([, , pct]) => pct / 100 >= kitsMod.STATION_KIT_CITY_TILE_COVER)
      .map(([i, j]) => kitsMod.builtUpTileKey(i, j))
  )
  const tileM = kit.tileM
  // The ground raster over the Woonasquatucket contains the bridge deck.
  // The adjacent USGS 1 m cells put the river 2.5 m below the approach.
  const waterPlacer = id === 'providence' ? { ...placer, waterY: (a, l) =>
    a > -390 && a < -220 && l > -87 && l < 115 ? -2.5 : undefined } : placer
  drain(geomMod.buildWater(kit, waterPlacer, streets, reachM))
  record('water', streets)
  const classOf = geomMod.groundClasses(kit)
  drain(geomMod.buildTrackside(placer, below, streets, ROAD_MAX_DIST_M, water, classOf))
  record('trackside ground', streets)
  drain(
    geomMod.buildGround(placer, below, streets, ROAD_MAX_DIST_M, water, classOf, {
      radiusM: reachM,
      // Square paving with cut edges filled the gaps between painted streets. The modelled ones need none.
      keep: (al, lf) => !modelled?.(placer.fx * al + placer.lx * lf, placer.fz * al + placer.lz * lf) && cityTiles.has(kitsMod.builtUpTileKey(Math.floor(al / tileM), Math.floor(lf / tileM)))
    })
  )
  record('city ground', streets)
  const compiledRoadGraph = roadGraph === undefined ? loadStationRoadGraph(id) : roadGraph
  const rampSides = []
  const farCrossings = geomMod.newAcc()
  const roadSplat = bakeRoadSplat({ kit, placer, ex: below, modelled })
  const approach = id === 'beijing-south' && !compiledRoadGraph ? splitBeijingRoads(kit) : null
  if (approach) {
    drain(geomMod.buildRoads(kit, placer, ex, streets, reachM, { roadGraph: approach.roadGraph, omitCorridorRoads: true }))
    addBeijingFronts(approach.input, placements, placer, geomMod, ringA, streets)
  }
  drain(
    geomMod.buildRoads(approach?.remainder ?? roadKit, placer, below, streets, reachM, {
      roadGraph: compiledRoadGraph,
      belowGradeRoads,
      surveyedCutting: beside ? along => kitsMod.hasTrackside(beside, along) : undefined,
      rampSides,
      farCrossings,
      omitCorridorRoads: Boolean(roadSplat),
      modelledStreets: modelled ?? undefined
    })
  )
  record('roads', streets)
  record('far crossings', farCrossings)
  const edges = new Map(farCrossings.idx.length ? [['far', farCrossings]] : [])
  if (beside) {
    const fold = placer.foldS
    const chunkOf = k => { if (!edges.has(k)) edges.set(k, geomMod.newAcc()); return edges.get(k) }
    const rimTrees = edgeMod.buildRailEdges(kit, placer, beside, past => splineMod.isSurveyedCover(fold + past), chunkOf, edgeMod.edgeStyleOf(net.GLOBAL_STATIONS[stationIdx - 1].country), past => profileMod.openSideAt(id, past))
    for (const opening of beside.openings ?? []) geomMod.buildLineBridges(placer, chunkOf(Math.floor((opening[0] - beside.startM) / edgeMod.EDGE_CHUNK_M)), [opening], kit.rails)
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

  const props = { lamps: [], cars: [], bollards: [], signals: [] }
  drain(geomMod.buildStreetProps(kit, placer, below, props, { roadGraph: compiledRoadGraph }))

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
  const sweep = clearanceSweep(gameTracks(spline, splineMod.evaluateTrack2LateralOffset, stopS, anchor, CLEARANCE_REACH_M, 2, railMod.surveyedSecondTrackDrop))
  const clearance = bostonDeparture ? [] : ledger.flatMap(({ name, acc, from, to }) => clearanceStretches(sweep(acc, from, to)).map((hit) => ({ name, ...hit })))
  const fouled = checkClearance ? newClearanceHits(id, clearance) : []
  if (fouled.length) throw new Error(`${id}: baked objects inside the clearance of the train:\n${fouled.join('\n')}`)

  if (checkClearance && kit.rails?.length) checkTracks(mods, id, kit, placer, ex)

  kitsMod.setStationKitTerrain(id, null)
  kitsMod.setBakePreviewKitId?.(null)
  realTrackMod.setRealTrackLine(id, null)

  const doc = new Document()
  doc.getRoot().getAsset().generator = 'chill-window-station-pack-bake'
  doc.createExtension(KHRMeshQuantization).setRequired(true)
  const buffer = doc.createBuffer()
  const scene = doc.createScene(`StationKit_${id}`)

  addQuantizedAccNode(doc, buffer, scene, { name: `StationKit_${id}_A`, ring: 'A', acc: ringA })
  const { near: streetsNear, outer: streetsOuter } = splitAccByRadius(streets, NEAR_STREET_RADIUS_M, geomMod.newAcc)
  addQuantizedAccNode(doc, buffer, scene, { name: `StationKit_${id}_roads_near`, ring: 'roads', acc: streetsNear, nonUniformY: true, wrapSpanY: true })
  addQuantizedAccNode(doc, buffer, scene, { name: `StationKit_${id}_roads_outer`, ring: 'roads', acc: streetsOuter, nonUniformY: true, wrapSpanY: true, spanScale: 0.1, normalSnap: 8 })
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
    ['signals', geos.signal, props.signals]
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
    scene.addChild(node)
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
  })
  const trimmed = {
    v: kit.v,
    id: kit.id,
    name: kit.name,
    attribution: kit.attribution,
    license: kit.license,
    travelBearingDeg: kit.travelBearingDeg,
    platformSideInGame: kit.platformSideInGame,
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
    ...(kit.rimTrees ? { rimTrees: kit.rimTrees } : {}),
    c: kit.c ?? [],
    d: kit.d ?? [],
    roads: [],
    ...(kit.rails ? { rails: kit.rails } : {}),
    ...(kit.railUse ? { railUse: kit.railUse } : {}),
    ...(kit.railMouths ? { railMouths: kit.railMouths } : {}),
    ...(kit.railDecks ? { railDecks: kit.railDecks } : {}),
    ...(kit.railM ? { railM: kit.railM } : {}),
    ...(grass ? { grass } : {}),
    ...(kit.e ? { e: kit.e } : {}),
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
    stats: {
      clearance,
      bakedBuildings,
      propCounts,
      roadSplat: roadSplat?.stats ?? null,
      triangles: {
        A: ringA.idx.length / 3,
        roadsNear: streetsNear.idx.length / 3,
        roadsOuter: streetsOuter.idx.length / 3,
        C: ringC.idx.length / 3,
        D: ringD.idx.length / 3
      }
    }
  }
}
