// Offline bake of station packs: one content-hashed folder per kit station under public/packs/, plus a small
// public/packs/index.json the client reads first. See .agents/skills/scale-out/SKILL.md "Station packs and streaming".
//   node tools/station-packs/bake.mjs [--out <dir>] [--report]
// Runs before `vite` and `vite build` (package.json predev / prebuild). Output is deterministic and gitignored.

import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { brotliCompressSync, constants as zc, gzipSync } from 'node:zlib'

export const PACK_FORMAT_VERSION = 1
const HASH_LEN = 12

const sha = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, HASH_LEN)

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
  const buf = Buffer.from(json.h, 'base64')
  if (buf.length !== json.n * json.n * 2) throw new Error(`terrain grid is ${buf.length} bytes, expected ${json.n * json.n * 2}`)
  return { buf, meta: { cellM: json.cellM, n: json.n } }
}

/**
 * Builds every pack in memory. `stations` maps id -> { name, lonDeg, latDeg, routeKm }; `tracks` maps id -> the
 * delta-coded real-track line. Returns { index, files } where files maps a path under the pack root to its bytes.
 */
export function buildPacks({ stationsDir, stations, tracks }) {
  const ids = readdirSync(stationsDir)
    .filter((f) => f.endsWith('.json') && !f.endsWith('.terrain.json'))
    .map((f) => f.slice(0, -5))
    .sort()
  const files = new Map()
  const packs = []
  for (const id of ids) {
    const facts = stations[id]
    if (!facts) throw new Error(`kit ${id} is not a station of the network`)
    const kit = readFileSync(join(stationsDir, `${id}.json`))
    const parts = [{ role: 'kit', name: 'kit.json', buf: kit, meta: {} }]
    const terrainPath = join(stationsDir, `${id}.terrain.json`)
    let terrainSrc = 0
    if (existsSync(terrainPath)) {
      const raw = readFileSync(terrainPath)
      terrainSrc = raw.length
      const t = encodeTerrain(JSON.parse(raw.toString('utf8')))
      parts.push({ role: 'terrain', name: 'terrain.bin', buf: t.buf, meta: t.meta })
    }
    if (tracks[id]) {
      const t = encodeTrack(tracks[id])
      parts.push({ role: 'track', name: 'track.bin', buf: t.buf, meta: t.meta })
    }
    const fileEntries = {}
    for (const p of parts) fileEntries[p.role] = { file: p.name, bytes: p.buf.length, hash: sha(p.buf), ...p.meta }
    const hash = sha(JSON.stringify(fileEntries))
    const path = `stations/${id}/${hash}/`
    const manifest = { v: PACK_FORMAT_VERSION, id, hash, files: fileEntries, shared: [] }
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
      source: { kitBytes: kit.length, terrainBytes: terrainSrc }
    })
  }
  const index = { v: PACK_FORMAT_VERSION, shared: [], packs }
  files.set('index.json', Buffer.from(JSON.stringify(index) + '\n'))
  return { index, files }
}

/** Writes the packs to `outDir`, removing any stale pack folder first. */
export function writePacks(outDir, files) {
  rmSync(outDir, { recursive: true, force: true })
  for (const [rel, buf] of files) {
    const full = join(outDir, rel)
    mkdirSync(resolve(full, '..'), { recursive: true })
    writeFileSync(full, buf)
  }
}

export async function loadNetworkFacts(root) {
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
    const [net, lines] = await Promise.all([server.ssrLoadModule('/src/world/GlobalRailNetwork.ts'), server.ssrLoadModule('/src/generated/realTrackLines.ts')])
    const stations = {}
    for (const st of net.GLOBAL_STATIONS) stations[st.id] = { name: st.name, lonDeg: st.lonDeg, latDeg: st.latDeg, routeKm: net.getStationStopS(st.stationNumber) / 1000 }
    return { stations, tracks: lines.REAL_TRACK_LINE_DELTAS }
  } finally {
    await server.close()
  }
}

export function sizeReport(index, files) {
  const rows = []
  for (const p of index.packs) {
    const kit = files.get(p.path + 'kit.json')
    const gz = (b) => gzipSync(b, { level: 9 }).length
    const br = (b) => brotliCompressSync(b, { params: { [zc.BROTLI_PARAM_QUALITY]: 9 } }).length
    const terrain = files.get(p.path + 'terrain.bin')
    const track = files.get(p.path + 'track.bin')
    rows.push({
      id: p.id,
      kitRaw: kit.length,
      kitGzip: gz(kit),
      kitBrotli: br(kit),
      terrainBefore: p.source.terrainBytes,
      terrainAfter: terrain?.length ?? 0,
      terrainAfterGzip: terrain ? gz(terrain) : 0,
      trackAfter: track?.length ?? 0,
      trackAfterGzip: track ? gz(track) : 0,
      packRaw: p.bytes
    })
  }
  return rows
}

async function main() {
  const root = process.cwd()
  const args = process.argv.slice(2)
  const outAt = args.indexOf('--out')
  const outDir = resolve(root, outAt >= 0 ? args[outAt + 1] : 'public/packs')
  const t0 = performance.now()
  const facts = await loadNetworkFacts(root)
  const { index, files } = buildPacks({ stationsDir: join(root, 'public/stations'), ...facts })
  writePacks(outDir, files)
  const total = index.packs.reduce((n, p) => n + p.bytes, 0)
  console.log(`station packs: ${index.packs.length} packs, ${(total / 1024 / 1024).toFixed(2)} MB -> ${outDir} (${Math.round(performance.now() - t0)} ms)`)
  if (args.includes('--report')) console.table(sizeReport(index, files))
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
