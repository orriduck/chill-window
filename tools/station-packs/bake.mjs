// Offline bake of station packs: one content-hashed folder per kit station under public/packs/, plus a small
// public/packs/index.json the client reads first. See .agents/skills/station-surroundings-10km/SKILL.md "Station packs and streaming".
//   node tools/station-packs/bake.mjs [--out <dir>] [--report] [--force] [--jobs <n>]
// `--jobs` fills the cache with n processes first: a change of shared code then takes 25 s in place of 100 s.
// Runs before `vite` and `vite build` (package.json predev / prebuild). Output is deterministic and gitignored.

import { streetClearanceStations } from './streetClearance.mjs'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { brotliCompressSync, constants as zc, gunzipSync, gzipSync } from 'node:zlib'
import { BAKE_GLB_SCHEMA_VERSION, bakeStationGlb, loadBakeModules } from './bakeGlb.mjs'

export const PACK_FORMAT_VERSION = 2
const HASH_LEN = 12
const __dirname = resolve(fileURLToPath(new URL('.', import.meta.url)))
const measuredLines = ['lines', 'stops'].map((part) => join(__dirname, '../../src/generated', part)).flatMap((dir) =>
  readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.ts') && !/(towns|roads|ground)\.ts$/.test(f)).sort().map((f) => readFileSync(join(dir, f), 'utf8'))).join('')
const roadReach = readdirSync(join(__dirname, '../station-refs/lines')).filter((f) => f.endsWith('.json')).sort()
  .map((f) => JSON.stringify(JSON.parse(readFileSync(join(__dirname, '../station-refs/lines', f), 'utf8')).roads ?? null)).join('')
const BAKE_GLB_SOURCE_HASH = createHash('sha256')
  .update(readFileSync(join(__dirname, 'bakeGlb.mjs')))
  .update(readFileSync(join(__dirname, 'bakeRoadSplat.mjs')))
  .update(readFileSync(join(__dirname, 'kitRows.mjs')))
  .update(readFileSync(join(__dirname, 'clearance.mjs')))
  .update(readFileSync(join(__dirname, 'clearanceKnown.json')))
  .update(readFileSync(join(__dirname, 'trackCheck.mjs')))
  .update(readFileSync(join(__dirname, 'trackKnown.json')))
  .update(readFileSync(join(__dirname, '../../src/world/trackNetwork.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/trackSection.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/trackAudit.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/kitTrackLay.ts')))
  .update(readFileSync(join(__dirname, 'yardGrass.mjs')))
  .update(readFileSync(join(__dirname, 'arcticProps.mjs')))
  // Shared runtime road/ring builders are also used by bakeStationGlb via loadBakeModules.
  .update(readFileSync(join(__dirname, '../../src/world/stations/StationKitGeometry.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/roadSurfaceSurvey.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/roadParapets.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/sceneryRegistration.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/legRoads.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/roadCurve.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/legCrossings.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/connectedStreetSurfaces.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/townLooks.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/streetPropGeometry.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/mappedDecks.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/kitTrackGraph.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/kitRailAlignment.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/kitSourceMapping.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/kitSourceCoordinates.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/prepareStationSource.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/terrainSourceWater.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/shoreTerrainGrid.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/shoreTerrainAttributes.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/shoreTerrainCoarsen.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/roadLevelCrossings.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/roadSupportLayout.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/roadJunctionSurface.ts')))
  .update(readFileSync(join(__dirname, '../station-refs/lib/roadGraph.mjs')))
  .update(readFileSync(join(__dirname, '../station-refs/lib/roadPolygonUnion.mjs')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/yardCatenary.ts')))
  // The ballast and yard exclusions of stationExclusion() cut the baked ground.
  .update(readFileSync(join(__dirname, '../../src/world/stations/StationSurroundings.ts')))
  // The baked ground lies on the terrain that applyStationKitFlatten() levels.
  .update(readFileSync(join(__dirname, '../../src/world/stations/stationKits.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/levelGround.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/roadLevels.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/groundCut.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/boston/SouthBayCut.ts')))
  // bakeStationGlb places geometry against the runtime spline, even with identical track.bin bytes.
  .update(readFileSync(join(__dirname, '../../src/world/realTrack.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/railProfile.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/surveyedRail.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/trackside.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/railEdges.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/stations/viaduct.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/legScape.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/crossings.ts')))
  .update(measuredLines)
  .update(roadReach)
  .update(readFileSync(join(__dirname, '../../src/world/WorldSpline.ts')))
  .update(readFileSync(join(__dirname, '../../src/world/UnifiedWorldSurface.ts')))
  .digest('hex')
  .slice(0, HASH_LEN)

const districtSource = readFileSync(join(__dirname, 'districtDetails.mjs'))

const baySource = ['districtPlatforms.mjs', 'districtBays.json'].map(file => readFileSync(join(__dirname, file)))

const sha = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, HASH_LEN)

/** Extracts track-local [along0, along1] x [left0, left1] bounds from `socket_ground_footprint_*` nodes in a hero GLB. */
export function heroFootprintBox(heroBuf) {
  if (!heroBuf || heroBuf.length < 20 || heroBuf.readUInt32LE(0) !== 0x46546c67) return null
  const jsonLen = heroBuf.readUInt32LE(12)
  const gltf = JSON.parse(heroBuf.subarray(20, 20 + jsonLen).toString('utf8'))
  let along0 = Infinity, along1 = -Infinity, left0 = Infinity, left1 = -Infinity
  let found = 0
  for (const n of gltf.nodes ?? []) {
    if (!/^socket_ground_footprint_/i.test(n.name ?? '')) continue
    const [x, , z] = n.translation ?? [0, 0, 0]
    if (z < along0) along0 = z
    if (z > along1) along1 = z
    if (x < left0) left0 = x
    if (x > left1) left1 = x
    found++
  }
  return found >= 2 ? { along0, along1, left0, left1 } : null
}

/**
 * Extracts multi-box OSM exclusion zones from grouped `socket_exclude_<group>_*` nodes when present
 * (preserving neighboring landmarks like Terminal Tower / LDZ beside multi-wing regional stations),
 * falling back to the single `heroFootprintBox()` box when absent (e.g. `zurich-hb`).
 */
export function heroFootprintBoxes(heroBuf) {
  if (!heroBuf || heroBuf.length < 20 || heroBuf.readUInt32LE(0) !== 0x46546c67) return null
  const jsonLen = heroBuf.readUInt32LE(12)
  const gltf = JSON.parse(heroBuf.subarray(20, 20 + jsonLen).toString('utf8'))
  const groups = new Map()
  for (const n of gltf.nodes ?? []) {
    const m = /^socket_exclude_(.+)_\d+$/i.exec(n.name ?? '')
    if (!m) continue
    const key = m[1]
    const [x, , z] = n.translation ?? [0, 0, 0]
    let b = groups.get(key)
    if (!b) {
      b = { along0: Infinity, along1: -Infinity, left0: Infinity, left1: -Infinity, count: 0 }
      groups.set(key, b)
    }
    if (z < b.along0) b.along0 = z
    if (z > b.along1) b.along1 = z
    if (x < b.left0) b.left0 = x
    if (x > b.left1) b.left1 = x
    b.count++
  }
  const boxes = [...groups.values()]
    .filter((b) => b.count >= 2)
    .map(({ along0, along1, left0, left1 }) => ({ along0, along1, left0, left1 }))
  if (boxes.length > 0) return boxes
  return heroFootprintBox(heroBuf)
}

function undelta(text) {
  const out = []
  let v = 0
  for (const d of text.split(',')) out.push((v += Number(d)))
  return out
}

/** Curvature table (1e-6 / m, 8 m steps) as little-endian Int16: inbound samples, then outbound samples. */
export function encodeTrack(line) {
  const inbound = undelta(line.inbound)
  const outbound = undelta(line.outbound)
  const all = [...inbound, ...outbound]
  const bad = all.find((v) => !Number.isInteger(v) || v < -32768 || v > 32767)
  if (bad !== undefined) throw new Error(`track value ${bad} does not fit Int16`)
  const buf = Buffer.alloc(all.length * 2)
  all.forEach((v, i) => buf.writeInt16LE(v, i * 2))
  return { buf, meta: { terminus: line.terminus, inbound: inbound.length, outbound: outbound.length } }
}

/** Kit terrain grid (base64 Int16 LE in public/stations/<id>.terrain.json) as raw bytes. */
export function encodeTerrain(json) {
  const grid = Buffer.from(json.h, 'base64')
  if (grid.length !== json.n * json.n * 2) throw new Error(`terrain grid is ${grid.length} bytes, expected ${json.n * json.n * 2}`)
  const { h: side, ...sideMeta } = json.trackside ?? {}
  const { h: levels, ...levelsMeta } = json.levels ?? {}
  return {
    buf: Buffer.concat([grid, ...[side, levels].filter(Boolean).map(h => Buffer.from(h, 'base64'))]),
    meta: { cellM: json.cellM, n: json.n, ...(json.trackDatum ? { trackDatum: true } : {}), ...(side ? { trackside: sideMeta } : {}), ...(levels ? { levels: levelsMeta } : {}) }
  }
}

/**
 * Builds every pack in memory. `stations` maps id -> { name, lonDeg, latDeg, routeKm }; `tracks` maps id -> the
 * delta-coded real-track line. When `bakeScene` is provided, bakes each station's built rings + GPU-instanced street
 * props into `scene.glb` (EXT_meshopt_compression + EXT_mesh_gpu_instancing) and trims `kit.json` accordingly.
 * Returns { index, files } where files maps a path under the pack root to its bytes.
 */
export async function buildPacks({ stationsDir, stations, tracks, bakeScene = null, cacheDir = null, force = false, only = null }) {
  const ids = readdirSync(stationsDir)
    .filter((f) => f.endsWith('.json') && !f.endsWith('.terrain.json'))
    .map((f) => f.slice(0, -5))
    .filter((id) => !only || only.includes(id))
    .sort()
  const files = new Map()
  const packs = []
  const used = new Set()
  for (const id of ids) {
    const facts = stations[id]
    if (!facts) throw new Error(`kit ${id} is not a station of the network`)
    const rawKitBuf = readFileSync(join(stationsDir, `${id}.json`))
    const terrainPath = join(stationsDir, `${id}.terrain.json`)
    let terrainSrc = 0
    let terrainEncoded = null
    let harbour = null
    if (existsSync(terrainPath)) {
      const raw = readFileSync(terrainPath)
      terrainSrc = raw.length
      const grid = JSON.parse(raw.toString('utf8'))
      terrainEncoded = encodeTerrain(grid)
      if (id === 'boston-south') harbour = grid.harbour
    }
    const trackEncoded = tracks[id] ? encodeTrack(tracks[id]) : null
    const boston = id === 'boston-south'
    const localDir = join(__dirname, '../../src/world/boston')
    const heroPath = boston ? join(localDir, 'boston-terminal.glb') : join(stationsDir, `${id}.hero.glb`)
    const corridor = boston ? readFileSync(join(localDir, 'boston-corridor.glb')) : null
    if (boston && !existsSync(heroPath)) throw new Error('Missing Boston terminal')
    const heroBuf = existsSync(heroPath) ? readFileSync(heroPath) : null
    const heroBounds = heroBuf ? heroFootprintBoxes(heroBuf) : null
    const landmarksPath = join(stationsDir, `${id}.landmarks.glb`)
    const landmarksBuf = existsSync(landmarksPath) ? readFileSync(landmarksPath) : null
    const landmarkBounds = landmarksBuf ? heroFootprintBoxes(landmarksBuf) : null

    const levelsPath = join(__dirname, '../station-refs/levels', `${id}.out.json.gz`)
    const levels = existsSync(levelsPath) ? readFileSync(levelsPath) : null

    const parts = []
    let kitBuf = rawKitBuf
    if (bakeScene) {
      // Reviewed traces are offline bake inputs, never part of the streamed kit.
      const path = join(__dirname, '../../docs/landscape/stations/footways', id + '.json')
      const footway = existsSync(path) ? readFileSync(path) : null
      const surveyPath = join(__dirname, '../../docs/landscape/stations/road-heights', `${id}.json`)
      const surfaceSurvey = existsSync(surveyPath) ? readFileSync(surveyPath) : null
      const sourceShapePath=join(__dirname,'../../docs/landscape/stations/road-registration',`${id}-road-shapes.json`)
      const sourceShapes=existsSync(sourceShapePath)?readFileSync(sourceShapePath):null
      const inputHash = sha(
        Buffer.concat([
          Buffer.from(`v${PACK_FORMAT_VERSION}:${BAKE_GLB_SCHEMA_VERSION}:${BAKE_GLB_SOURCE_HASH}:${id}:${facts.reversal ?? 'none'}:${terrainEncoded?.meta.trackDatum ? 'track-datum:' : ''}${terrainEncoded?.meta.trackside ? JSON.stringify(terrainEncoded.meta.trackside) : ''}`),
          ...(footway ? [footway, readFileSync(join(__dirname, 'footway.mjs')), readFileSync(join(__dirname, '../station-refs/lib/geo.mjs'))] : []),
          rawKitBuf,
          ...(surfaceSurvey ? [surfaceSurvey] : []),
          ...(sourceShapes ? [sourceShapes] : []),
          ...(levels ? [levels] : []),
          ...(boston ? [readFileSync(join(localDir, 'SouthBayCut.ts'))] : []),
          ...(id === 'shanghai-hongqiao' ? [readFileSync(join(__dirname, 'shenlanRoad.mjs')), readFileSync(join(__dirname, '../station-refs/lib/geo.mjs'))] : []),
          ...(id === 'beijing-south' ? [
            readFileSync(join(__dirname, 'beijingSouth.mjs')),
            readFileSync(join(__dirname, '../../docs/landscape/stations/studies/beijing-south-approach.json')),
            readFileSync(join(__dirname, '../station-refs/lib/roadGraph.mjs'))
          ] : []),
          ...(id === 'new-york-penn' ? [readFileSync(join(__dirname, 'pennWest.mjs')), readFileSync(join(__dirname, 'farley.mjs'))] : []),
          ...(id === 'providence' ? [readFileSync(join(__dirname, 'providenceCourt.mjs'))] : []),
          ...(['new-haven-union', 'poughkeepsie', 'albany-rensselaer'].includes(id) ? [readFileSync(join(__dirname, 'necFixes.mjs'))] : []),
          ...(streetClearanceStations.has(id) ? [readFileSync(join(__dirname, 'streetClearance.mjs'))] : []),
          ...(id === 'zurich-hb' || rawKitBuf.includes('"districtWays"') ? [districtSource] : []),
          ...(['shanghai-hongqiao', 'suzhou-north'].includes(id) ? [readFileSync(join(__dirname, 'jinghuHall.mjs'))] : []),
          ...(['shanghai-hongqiao', 'suzhou-north', 'paris-gare-de-lyon', 'new-york-penn'].includes(id) ? baySource : []),
          terrainEncoded ? terrainEncoded.buf : Buffer.alloc(0),
          trackEncoded ? trackEncoded.buf : Buffer.alloc(0),
          heroBuf ?? Buffer.alloc(0),
          landmarksBuf ?? Buffer.alloc(0)
        ])
      )
      const cacheEntryDir = cacheDir ? join(cacheDir, `${id}-${inputHash}`) : null
      used.add(`${id}-${inputHash}`)
      const cachedGlb = cacheEntryDir ? join(cacheEntryDir, 'scene.glb') : null
      const cachedKit = cacheEntryDir ? join(cacheEntryDir, 'kit.json') : null
      const cachedRoads = cacheEntryDir ? join(cacheEntryDir, 'roads.png') : null
      const cachedRoadsMeta = cacheEntryDir ? join(cacheEntryDir, 'roads.meta.json') : null
      let glbBuf
      let roadSplat = null
      if (!force && cachedGlb && cachedKit && existsSync(cachedGlb) && existsSync(cachedKit)) {
        glbBuf = readFileSync(cachedGlb)
        kitBuf = readFileSync(cachedKit)
        if (cachedRoads && cachedRoadsMeta && existsSync(cachedRoads) && existsSync(cachedRoadsMeta)) {
          roadSplat = { png: readFileSync(cachedRoads), meta: JSON.parse(readFileSync(cachedRoadsMeta, 'utf8')) }
        }
      } else {
        const baked = await bakeScene({
          id,
          kit: JSON.parse(rawKitBuf.toString('utf8')),
          ...(footway ? { footway: JSON.parse(footway.toString('utf8')) } : {}),
          ...(levels ? { levels: JSON.parse(gunzipSync(levels)) } : {}),
          hasHero: Boolean(heroBuf),
          heroBounds,
          landmarkBounds,
          terrain: terrainEncoded
            ? {
                cellM: terrainEncoded.meta.cellM,
                n: terrainEncoded.meta.n,
                ...(terrainEncoded.meta.trackDatum ? { trackDatum: true } : {}),
                h: new Int16Array(terrainEncoded.buf.buffer, terrainEncoded.buf.byteOffset, terrainEncoded.meta.n ** 2),
                ...(terrainEncoded.meta.trackside
                  ? { trackside: { meta: terrainEncoded.meta.trackside, h: new Int8Array(terrainEncoded.buf.buffer, terrainEncoded.buf.byteOffset + terrainEncoded.meta.n ** 2 * 2) } }
                  : {}),
                ...(terrainEncoded.meta.levels
                  ? { levels: { meta: terrainEncoded.meta.levels, h: new Int8Array(terrainEncoded.buf.buffer, terrainEncoded.buf.byteOffset + terrainEncoded.buf.length - terrainEncoded.meta.levels.rows * terrainEncoded.meta.levels.columns) } }
                  : {})
              }
            : null,
          track: trackEncoded
            ? {
                terminus: trackEncoded.meta.terminus,
                inbound: new Int16Array(trackEncoded.buf.buffer, trackEncoded.buf.byteOffset, trackEncoded.meta.inbound),
                outbound: new Int16Array(
                  trackEncoded.buf.buffer,
                  trackEncoded.buf.byteOffset + trackEncoded.meta.inbound * 2,
                  trackEncoded.meta.outbound
                )
              }
            : null
        })
        glbBuf = baked.glb
        kitBuf = baked.trimmedKit
        roadSplat = baked.roadSplat ?? null
        if (cacheEntryDir) {
          const tmpDir = `${cacheEntryDir}.tmp-${process.pid}`
          mkdirSync(cacheDir, { recursive: true })
          rmSync(tmpDir, { recursive: true, force: true })
          mkdirSync(tmpDir, { recursive: true })
          writeFileSync(join(tmpDir, 'scene.glb'), glbBuf)
          writeFileSync(join(tmpDir, 'kit.json'), kitBuf)
          if (roadSplat) {
            writeFileSync(join(tmpDir, 'roads.png'), roadSplat.png)
            writeFileSync(join(tmpDir, 'roads.meta.json'), JSON.stringify(roadSplat.meta))
          }
          try {
            renameSync(tmpDir, cacheEntryDir)
          } catch (err) {
            rmSync(tmpDir, { recursive: true, force: true })
            const code = err?.code
            if (code !== 'EEXIST' && code !== 'ENOTEMPTY' && code !== 'ENOENT') throw err
          }
        }
      }
      // Supplemental water is already triangulated in the DEM frame. Join it
      // after the scene cache so changing its footprint always versions the kit.
      if (harbour) kitBuf = Buffer.from(JSON.stringify({ ...JSON.parse(kitBuf.toString('utf8')), harbour }) + '\n')
      parts.push({ role: 'scene', name: boston ? 'boston-district.glb' : 'scene.glb', buf: glbBuf, meta: {} })
      if (roadSplat) {
        parts.push({ role: 'roads', name: 'roads.png', buf: roadSplat.png, meta: roadSplat.meta })
      }
    }
    if (heroBuf) {
      parts.push({ role: 'hero', name: boston ? 'boston-terminal.glb' : 'hero-station.glb', buf: heroBuf, meta: {} })
    }
    if (landmarksBuf) {
      parts.push({ role: 'landmarks', name: 'landmarks.glb', buf: landmarksBuf, meta: {} })
    }
    if (corridor) parts.push({ role: 'corridor', name: 'boston-corridor.glb', buf: corridor, meta: {} })
    parts.push({ role: 'kit', name: 'kit.json', buf: kitBuf, meta: {} })
    if (terrainEncoded) {
      parts.push({ role: 'terrain', name: 'terrain.bin', buf: terrainEncoded.buf, meta: terrainEncoded.meta })
    }
    if (trackEncoded) {
      parts.push({ role: 'track', name: 'track.bin', buf: trackEncoded.buf, meta: trackEncoded.meta })
    }

    const fileEntries = {}
    for (const p of parts) fileEntries[p.role] = { file: p.name, bytes: p.buf.length, hash: sha(p.buf), ...p.meta }
    const hash = sha(JSON.stringify(fileEntries))
    const path = `stations/${id}/${hash}/`
    const manifest = { v: PACK_FORMAT_VERSION, id, hash, files: fileEntries, shared: [] }
    const yardCeilings = JSON.parse(kitBuf.toString('utf8')).yardCeilings
    for (const p of parts) files.set(path + p.name, p.buf)
    files.set(path + 'manifest.json', Buffer.from(JSON.stringify(manifest, null, 2) + '\n'))
    packs.push({
      id,
      name: facts.name,
      lon: Math.round(facts.lonDeg * 1e5) / 1e5,
      lat: Math.round(facts.latDeg * 1e5) / 1e5,
      routeKm: Math.round(facts.routeKm * 1000) / 1000,
      path,
      hash,
      bytes: parts.reduce((n, p) => n + p.buf.length, 0),
      files: fileEntries,
      ...(yardCeilings ? { yardCeilings } : {}),
      source: { kitBytes: rawKitBuf.length, terrainBytes: terrainSrc }
    })
  }
  const index = { v: PACK_FORMAT_VERSION, shared: [], packs }
  files.set('index.json', Buffer.from(JSON.stringify(index) + '\n'))
  return { index, files, used }
}

/** Writes the packs to `outDir`. A reader at the same time always finds a complete set: new files first, then the index, then the stale ones go. */
export function writePacks(outDir, files) {
  const index = files.get('index.json')
  for (const [rel, buf] of [...[...files].filter(([rel]) => rel !== 'index.json'), ...(index ? [['index.json', index]] : [])]) {
    const full = join(outDir, rel)
    if (existsSync(full) && readFileSync(full).equals(buf)) continue
    mkdirSync(resolve(full, '..'), { recursive: true })
    const part = `${full}.${process.pid}.tmp`
    writeFileSync(part, buf)
    renameSync(part, full)
  }
  const keep = new Set()
  for (const rel of files.keys()) for (let at = rel; at !== '.'; at = dirname(at)) keep.add(at)
  const prune = (rel) => {
    for (const entry of readdirSync(join(outDir, rel), { withFileTypes: true })) {
      const at = rel ? `${rel}/${entry.name}` : entry.name
      if (!keep.has(at)) rmSync(join(outDir, at), { recursive: true, force: true })
      else if (entry.isDirectory()) prune(at)
    }
  }
  prune('')
}

export async function loadNetworkFacts(root, { withBakeModules = false } = {}) {
  const { createServer } = await import('vite')
  const server = await createServer({
    configFile: false,
    root,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
    define: { __APP_VERSION__: JSON.stringify('bake') }
  })
  try {
    const [net, lines] = await Promise.all([
      server.ssrLoadModule('/src/world/GlobalRailNetwork.ts'),
      server.ssrLoadModule('/src/generated/realTrackLines.ts')
    ])
    const stations = {}
    for (const st of net.GLOBAL_STATIONS) {
      stations[st.id] = { name: st.name, lonDeg: st.lonDeg, latDeg: st.latDeg, routeKm: net.getStationStopS(st.stationNumber) / 1000, reversal: st.reversal }
    }
    const mods = withBakeModules ? await loadBakeModules(server) : null
    return { stations, tracks: lines.REAL_TRACK_LINE_DELTAS, mods, load: (path) => server.ssrLoadModule(path), close: () => server.close() }
  } catch (err) {
    await server.close()
    throw err
  }
}

export function sizeReport(index, files) {
  const rows = []
  for (const p of index.packs) {
    const kit = files.get(p.path + 'kit.json')
    const scene = files.get(p.path + p.files.scene?.file)
    const roads = files.get(p.path + 'roads.png')
    const hero = files.get(p.path + p.files.hero?.file)
    const landmarks = files.get(p.path + p.files.landmarks?.file)
    const corridor = files.get(p.path + p.files.corridor?.file)
    const gz = (b) => gzipSync(b, { level: 6 }).length
    const br = (b) => brotliCompressSync(b, { params: { [zc.BROTLI_PARAM_QUALITY]: 9 } }).length
    const terrain = files.get(p.path + 'terrain.bin')
    const track = files.get(p.path + 'track.bin')
    const totalGz = (corridor ? gz(corridor) : 0) + (scene ? gz(scene) : 0) + (roads ? gz(roads) : 0) + (hero ? gz(hero) : 0) + (landmarks ? gz(landmarks) : 0) + gz(kit) + (terrain ? gz(terrain) : 0) + (track ? gz(track) : 0)
    rows.push({
      id: p.id,
      sceneRaw: scene?.length ?? 0,
      sceneGzip: scene ? gz(scene) : 0,
      roadsRaw: roads?.length ?? 0,
      roadsGzip: roads ? gz(roads) : 0,
      corridorRaw: corridor?.length ?? 0,
      corridorGzip: corridor ? gz(corridor) : 0,
      heroRaw: hero?.length ?? 0,
      heroGzip: hero ? gz(hero) : 0,
      sceneBrotli: scene ? br(scene) : 0,
      kitRaw: kit.length,
      kitGzip: gz(kit),
      terrainAfter: terrain?.length ?? 0,
      trackAfter: track?.length ?? 0,
      packRaw: p.bytes,
      packGzip: totalGz
    })
  }
  return rows
}

async function main() {
  const root = process.cwd()
  const args = process.argv.slice(2)
  const outAt = args.indexOf('--out')
  const outDir = resolve(root, outAt >= 0 ? args[outAt + 1] : 'public/packs')
  const force = args.includes('--force')
  const cacheDir =
    process.env.CHILL_PACK_CACHE_DIR ??
    (process.env.CI ? resolve(root, '.cache/station-packs') : join(homedir(), '.cache/chill-window/station-packs'))
  const t0 = performance.now()
  const worker = args.includes('--worker'), jobsAt = args.indexOf('--jobs')
  const jobs = jobsAt >= 0 && !force ? Number(args[jobsAt + 1]) : 1
  if (jobs > 1) {
    const ids = readdirSync(join(root, 'public/stations')).filter((f) => f.endsWith('.json') && !f.endsWith('.terrain.json')).map((f) => f.slice(0, -5)).sort()
    await Promise.all(Array.from({ length: jobs }, () => new Promise((done, fail) => {
      // Each process takes the next station when it is free: kits differ a lot in cost.
      const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--worker'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] })
      child.on('message', () => (ids.length ? child.send(ids.shift()) : child.disconnect()))
      child.on('exit', (code) => (code === 0 ? done() : fail(new Error(`bake worker exited ${code}`))))
    })))
  }
  const facts = await loadNetworkFacts(root, { withBakeModules: true })
  const build = (only) => buildPacks({
    stationsDir: join(root, 'public/stations'),
    stations: facts.stations,
    tracks: facts.tracks,
    bakeScene: (opts) => bakeStationGlb({ ...opts, mods: facts.mods }),
    cacheDir,
    force,
    only
  })
  try {
    if (worker) {
      await new Promise((done, fail) => {
        process.on('message', (id) => build([id]).then(() => process.send('next'), fail))
        process.once('disconnect', done)
        process.send('next')
      })
      return
    }
    const { index, files, used } = await build(null)
    writePacks(outDir, files)
    if (process.env.CI) for (const entry of readdirSync(cacheDir)) if (!used.has(entry)) rmSync(join(cacheDir, entry), { recursive: true, force: true })
    const total = index.packs.reduce((n, p) => n + p.bytes, 0)
    console.log(`station packs: ${index.packs.length} packs, ${(total / 1024 / 1024).toFixed(2)} MB -> ${outDir} (${Math.round(performance.now() - t0)} ms)`)
    if (args.includes('--report')) console.table(sizeReport(index, files))
  } finally {
    await facts.close()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
