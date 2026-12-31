// After npm run build: node tools/station-packs/auditBurial.mjs [station-id ...]
// JSON lines, counts in [negative left, positive left] order, depths in metres.
// Probe the flanks in a 1 km square. Count only source features with a hit on
// a decoded roof / carriageway. A missing mesh is not evidence of burial.
import { readFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshGPUInstancing, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { loadNetworkFacts } from './bake.mjs'

await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, EXTMeshGPUInstancing, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })

// Index triangles in the station frame, x = left, z = along.
function* baked(doc, roofs) {
  for (const node of doc.getRoot().listNodes()) {
    if (!(roofs ? /_A$/ : /_roads_(near|outer|decks)$/).test(node.getName())) continue
    const [sx, sy, sz] = node.getScale(), [tx, ty, tz] = node.getTranslation()
    for (const p of node.getMesh().listPrimitives()) {
      const pos = p.getAttribute('POSITION').getArray(), tint = p.getAttribute('_TINT').getArray(), idx = p.getIndices().getArray()
      yield { pos, idx, tint, lanes: !roofs, sx, sy, sz, tx, ty, tz }
    }
  }
}

function heights(meshes) {
  const cells = new Map(), key = (x, z) => x + ',' + z
  for (const { pos, idx, tint, lanes, sx = 1, sy = 1, sz = 1, tx = 0, ty = 0, tz = 0 } of meshes) {
    for (let i = 0; i < idx.length; i += 3) {
      // Packed road material codes 0–15 are non-carriageway surfaces.
      if (lanes && tint[idx[i] * 4 + 3] < 16) continue
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3
      const x = pos[a] * sx + tx, z = pos[a + 2] * sz + tz, y = pos[a + 1] * sy + ty
      const bx = (pos[b] - pos[a]) * sx, bz = (pos[b + 2] - pos[a + 2]) * sz
      const cx = (pos[c] - pos[a]) * sx, cz = (pos[c + 2] - pos[a + 2]) * sz
      const det = bx * cz - cx * bz
      if (det >= -1e-6) continue
      const tri = { x, z, y, bx, bz, cx, cz, det, by: (pos[b + 1] - pos[a + 1]) * sy, cy: (pos[c + 1] - pos[a + 1]) * sy }
      for (let u = Math.floor((x + Math.min(0, bx, cx)) / 16); u <= (x + Math.max(0, bx, cx)) / 16; u++) {
        for (let v = Math.floor((z + Math.min(0, bz, cz)) / 16); v <= (z + Math.max(0, bz, cz)) / 16; v++) {
          const k = key(u, v)
          if (!cells.has(k)) cells.set(k, [])
          cells.get(k).push(tri)
        }
      }
    }
  }
  return (x, z) => {
    let high = -Infinity
    for (const t of cells.get(key(Math.floor(x / 16), Math.floor(z / 16))) ?? []) {
      const u = ((x - t.x) * t.cz - (z - t.z) * t.cx) / t.det
      const v = ((z - t.z) * t.bx - (x - t.x) * t.bz) / t.det
      if (u >= 0 && v >= 0 && u + v <= 1) high = Math.max(high, t.y + t.by * u + t.cy * v)
    }
    return high
  }
}

// The three branch stops stream a generated plan instead of a scene.glb.
// Mount that plan to get its actual survey transform and road grades. Stay
// inside the branch's near terrain ring and the plan's longitudinal reach.
async function branchScan(facts, id) {
  const { Group, Raycaster, Vector3 } = await import('three/webgpu')
  const { PortlandStationScenes, branchHandoffForStation } = await facts.load('/src/world/boston/portland/StationScenes.ts')
  const { PortlandRoute } = await facts.load('/src/world/boston/portland/route.ts')
  const { SOUTH_S } = await facts.load('/src/world/boston/BostonService.ts')
  const handoff = branchHandoffForStation(id)
  if (!handoff) throw new Error('Missing station scene for ' + id)
  const { site, packId } = handoff
  const plan = JSON.parse(readFileSync('src/world/boston/portland/stationPlans/' + packId + '.json'))
  const stop = SOUTH_S - site.d
  const spline = new facts.mods.splineMod.WorldSpline(stop)
  spline.bostonDeparture = true
  const route = new PortlandRoute()
  route.distance = site.d
  route.leg = site.coast ? 'west' : site.leg
  spline.portland = route
  const surface = new facts.mods.surfMod.UnifiedWorldSurface(spline)
  surface.ensureCacheAround(stop)
  const scenes = new PortlandStationScenes(), parent = new Group()
  try {
    scenes.update(parent, spline, () => () => {}, stop)
    for (let i = 0; i < 500 && !scenes.isStationReady(packId); i++) await new Promise(resolve => setTimeout(resolve, 20))
    const root = parent.getObjectByName('StationHero_' + packId)
    if (!root) throw new Error('Failed to load ' + id)
    root.updateMatrixWorld(true)
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
    return survey(id, plan.buildings, plan.roads, (row, roof, probe) => {
      const at = (x, z) => {
        const p = root.localToWorld(new Vector3(x, 0, z))
        const { nearestS, lateralM, leg } = surface.evaluateWorldSurface(p.x, p.z)
        if (Math.abs(lateralM) <= 50 || Math.abs(lateralM) > 138 || Math.abs(nearestS - stop) > 330) return
        ray.ray.origin.set(p.x, p.y + 100, p.z)
        const hit = ray.intersectObject(root, true).find(h =>
          roof ? h.point.y > p.y + 1.5 : h.object.name.endsWith('asphalt_platform'))
        probe(lateralM, hit && surface.sampleRing0TriangleHeight(nearestS, lateralM, undefined, leg).y - hit.point.y, nearestS - stop)
      }
      samplePoints(row.p, 0, 1, roof, at)
    })
  } finally {
    spline.portland = null
    scenes.update(parent, spline, null)
  }
}

// Probe footprint centres and road centrelines at intervals of at most 10 m.
function samplePoints(row, start, unit, roof, at) {
  let x = 0, z = 0
  for (let i = start; i < row.length; i += 2) {
    x += row[i]
    z += row[i + 1]
    if (roof || i + 3 >= row.length) continue
    const dx = row[i + 2] - row[i], dz = row[i + 3] - row[i + 1]
    const n = Math.ceil(Math.hypot(dx, dz) * unit / 10)
    for (let j = 0; j < n; j++) at((row[i] + dx * (j + 0.5) / n) * unit, (row[i + 1] + dz * (j + 0.5) / n) * unit)
  }
  if (roof) at(x * 2 * unit / (row.length - start), z * 2 * unit / (row.length - start))
}

// Count each source feature once per flank. An isolated 50 cm exceedance
// warrants inspection, but is not by itself proof of neighbourhood burial.
function survey(id, buildings, roads, inspect) {
  return {
    id,
    roofs: surveyRows(id, buildings, (row, probe) => inspect(row, true, probe)),
    roads: surveyRows(id, roads, (row, probe) => inspect(row, false, probe))
  }
}

function surveyRows(id, rows, inspect) {
  const hits = [0, 0], buried = [0, 0], samples = [0, 0]
  let worst = 0, worstAt
  for (const row of rows) {
    const tried = new Set(), seen = new Set(), covered = new Set()
    inspect(row, (left, depth, along) => {
      const side = Number(left > 0)
      tried.add(side)
      if (depth === undefined) return
      if (!Number.isFinite(depth)) throw new Error('Invalid elevation at ' + id)
      seen.add(side)
      if (depth > 0.5) covered.add(side)
      if (depth > worst) {
        worst = depth
        worstAt = { along: +along.toFixed(1), left: +left.toFixed(1) }
      }
    })
    for (const s of tried) samples[s]++
    for (const s of seen) hits[s]++
    for (const s of covered) buried[s]++
  }
  return { samples, hits, buried, worst: +worst.toFixed(2), worstAt }
}

const facts = await loadNetworkFacts(process.cwd(), { withBakeModules: true })
try {
  const { net, splineMod, surfMod, patchMod, geomMod, surrMod } = facts.mods
  const { StationPackLoader } = await facts.load('/src/world/stations/StationPackLoader.ts')
  const { OPEN_SECTIONS } = await facts.load('/src/world/openStations.ts')
  const loader = new StationPackLoader(async url => new Response(readFileSync('dist' + url)), null)
  await loader.init()
  patchMod.setTerrainSessionSeed(patchMod.DETERMINISTIC_TERRAIN_SEED)
  for (const id of process.argv.length > 2 ? process.argv.slice(2) : OPEN_SECTIONS.flat()) {
    const stop = net.getStationStopS(net.getStationIndexById(id))
    await loader.ensureWindow(stop)
    const scene = await loader.kitScene(id)
    if (!scene) {
      console.log(JSON.stringify(await branchScan(facts, id)))
      continue
    }
    const doc = await io.readBinary(new Uint8Array(scene))
    const kit = JSON.parse(readFileSync('public/stations/' + id + '.json'))
    const spline = new splineMod.WorldSpline(stop)
    spline.bostonDeparture = id === 'boston-south'
    const surface = new surfMod.UnifiedWorldSurface(spline)
    surface.ensureCacheAround(stop)
    const anchor = spline.sampleLocal(stop).worldPos.clone()
    if (spline.bostonDeparture) anchor.set(0, anchor.y, 0)
    const placer = surrMod.makePlacer(spline, surface, stop, anchor)
    for (const _ of surrMod.prepareKitSourceFrame(kit, placer)) { /* drain */ }
    const ground = (x, z) => placer.openGround(placer.fx * z + placer.lx * x, placer.fz * z + placer.lz * x).high
    const roofHeight = heights(baked(doc, true)), roadHeight = heights(baked(doc, false))
    const result = survey(id, kit.a, kit.roads, (row, roof, probe) => {
      const road = roof ? null : geomMod.decodeKitRoad(row)
      if (road?.layer < 0) return
      // Kit arrays store along, left in decimetres, opposite to plan x, z.
      samplePoints(row, road?.coordOffset ?? 5, 0.1, roof, (z, x) => {
        if (Math.abs(x) <= 50 || Math.max(Math.abs(x), Math.abs(z)) > 500) return
        const y = (roof ? roofHeight : roadHeight)(x, z)
        probe(x, y === -Infinity ? undefined : ground(x, z) - y, z)
      })
    })
    // Ring B uses metre coordinates and is built at runtime. Generate the
    // procedural roofs with original row seeds, before optional facade swaps.
    const ex = surrMod.stationExclusion(id, stop, spline)
    const country = net.GLOBAL_STATIONS[net.getStationIndexById(id) - 1].country
    const chunks = new Map()
    const centres = []
    for (const [i, row] of kit.b.entries()) {
      samplePoints(row, 1, 1, true, (z, x) => {
        if (Math.abs(x) <= 50 || Math.max(Math.abs(x), Math.abs(z)) > 500) return
        centres.push([x, z])
        const steps = geomMod.buildRingB(kit, placer, ex, surrMod.RING_B_CHUNK_M, chunks, [], [row], i, country)
        for (const _ of steps) { /* drain */ }
      })
    }
    const ringB = heights(chunks.values())
    result.ringB = surveyRows(id, centres, ([x, z], probe) => {
      const y = ringB(placer.fx * z + placer.lx * x, placer.fz * z + placer.lz * x)
      probe(x, y === -Infinity ? undefined : ground(x, z) - y, z)
    })
    console.log(JSON.stringify(result))
  }
} finally { await facts.close() }
