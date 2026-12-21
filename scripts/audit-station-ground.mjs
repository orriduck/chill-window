// Reproduce a late track.bin at an unchanged spline anchor, without a browser.
import { readFileSync } from 'node:fs'
import { loadNetworkFacts, encodeTrack } from '../tools/station-packs/bake.mjs'

const json = (path) => JSON.parse(readFileSync(path, 'utf8'))
const facts = await loadNetworkFacts(process.cwd(), { withBakeModules: true })
const { net, splineMod, surfMod, patchMod, realTrackMod, kitsMod, geomMod, surrMod } = facts.mods
const { RING2_GRID_STEP_M: step, RING1_HALF_EXTENT_M: inner, RING2_HALF_EXTENT_M: outer } = surfMod
const [mode = 'late', ...ids] = process.argv.slice(2)
if (!['late', 'preload', 'clear'].includes(mode))
  throw Error('Expected late, preload or clear followed by optional station ids')
const packs = json('public/packs/index.json').packs
const round = (x) => Math.round(x * 1000) / 1000

function scan(id) {
  const pack = packs.find((p) => p.id === id)
  if (!pack?.files.track || !pack.files.terrain || !facts.tracks[id]) throw Error(id + ': missing track or DEM pack')
  const kit = json(`public/stations/${id}.json`)
  const osm = json(`docs/landscape/stations/osm/${id}.json`)
  const terrain = json(`public/stations/${id}.terrain.json`)
  const streets = json(`docs/landscape/stations/streets/${id}.json`)
  const views = json(`docs/landscape/stations/refs/${id}.viewpoints.json`).viewpoints
  const stopS = net.getStationStopS(net.getStationIndexById(id))
  const { buf, meta } = encodeTrack(facts.tracks[id])
  const line = realTrackMod.decodeRealTrackBin(buf, meta)
  patchMod.setTerrainSessionSeed(patchMod.DETERMINISTIC_TERRAIN_SEED)
  realTrackMod.clearRealTrackLines()
  kitsMod.setStationKitTerrain(id, kitsMod.decodeStationKitTerrain(terrain))
  const spline = new splineMod.WorldSpline(0)
  const live = new surfMod.UnifiedWorldSurface(spline)
  function jump() {
    spline.rebaseToS(stopS)
    live.syncActiveRingBounds({ focusS: stopS })
  }
  if (mode === 'preload') realTrackMod.setRealTrackLine(id, line)
  jump()
  realTrackMod.setRealTrackLine(id, line)
  if (mode === 'clear') live.swapCache(null)
  jump()
  // A station baked with its real line is the control. It must agree with a late load.
  const baked = new splineMod.WorldSpline(0)
  const surface = new surfMod.UnifiedWorldSurface(baked)
  baked.rebaseToS(stopS)
  surface.syncActiveRingBounds({ focusS: stopS })
  if (spline.getAnchorS() !== baked.getAnchorS()) throw Error(id + ': displaced control origin')
  const anchor = baked.sampleLocal(stopS).worldPos.clone()
  const placer = surrMod.makePlacer(baked, surface, stopS, anchor)
  const blocks = []
  const geometry = geomMod.newAcc()
  const generator = geomMod.buildRingC(kit, placer, surrMod.stationExclusion(id, stopS), geometry, blocks)
  for (const _ of generator) {
    /* drain the incremental builder */
  }
  let maxDelta = 0,
    changed = 0,
    checked = 0
  const gaps = []
  // Four quads and a roof per box. Read the emitted foundations, never infer them from DEM heights.
  const stride = (4 * 4 + 4) * 3
  if (geometry.pos.length !== blocks.length * stride) throw Error(id + ': unrecognised Ring C geometry')
  for (const [i, { index }] of blocks.entries()) {
    const offset = i * stride
    const corners = [0, 12, 24, 36].map((j) => [geometry.pos[offset + j], geometry.pos[offset + j + 2]])
    // Do not extrapolate into the near-ring seam or past the far grid.
    if (
      corners.some(([x, z]) => {
        const r = Math.max(Math.abs(x + anchor.x), Math.abs(z + anchor.z))
        return r < inner + step || r > outer - step
      })
    )
      continue
    const cx = (corners[0][0] + corners[2][0]) / 2
    const cz = (corners[0][1] + corners[2][1]) / 2
    const bottom = geometry.pos[offset + 1] + anchor.y
    const heights = corners.map(([x, z]) => {
      const y = live.sampleGridTriangleHeight(x + anchor.x, z + anchor.z, step).y
      const ref = surface.sampleGridTriangleHeight(x + anchor.x, z + anchor.z, step).y
      maxDelta = Math.max(maxDelta, Math.abs(ref - y))
      if (ref !== y) changed++
      return y
    })
    const gap = bottom - Math.max(...heights)
    if (gap > 0) gaps.push({ index, x: round(cx), z: round(cz), gap: round(gap) })
    checked++
  }
  kitsMod.setStationKitTerrain(id, null)
  const outlines = osm.buildings.filter((b) => !['roof', 'no'].includes(b.b) && b.local?.[0]?.length >= 4)
  const mismatches = outlines.filter((b, i) => {
    const coords = b.local[0]
      .slice(0, -1)
      .flat()
      .map((x) => Math.round(x * 10))
    return coords.length !== kit.a[i]?.length - 5 || coords.some((x, j) => x !== kit.a[i][j + 5])
  }).length
  if (mismatches || outlines.length !== kit.a.length || !checked || !terrain.source || !osm.osmDataTimestamp) {
    throw Error(id + ': missing evidence or changed near outlines')
  }
  return {
    id,
    hash: pack.hash,
    source: osm.osmDataTimestamp,
    dem: terrain.source,
    packBytes: pack.bytes,
    views: views.length,
    nearOutlines: outlines.length,
    compiled: kit.a.length,
    mismatches,
    taggedPct: osm.summary.withHeightOrLevelsPct,
    roads: streets.ways.length,
    blocks: blocks.length,
    checked,
    changedCorners: changed,
    maxDelta: round(maxDelta),
    gaps: gaps.length,
    worst: gaps.sort((a, b) => b.gap - a.gap)[0] ?? null
  }
}

try {
  for (const id of ids.length ? ids : kitsMod.STATION_KIT_IDS) {
    const row = scan(id)
    console.log(JSON.stringify(row))
    if (row.changedCorners || row.gaps) process.exitCode = 1
  }
} finally {
  await facts.close()
}
