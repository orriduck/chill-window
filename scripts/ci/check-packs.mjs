// Station pack gate: public/packs/index.json is present, every pack file matches its size and hash, each manifest
// matches its index entry, every kit in public/stations has a current pack with valid EXT_meshopt_compression +
// EXT_mesh_gpu_instancing GLB, real-track tables stay out of client JS chunks, and each pack stays under the caps.
// Part of `npm run check:budgets`. Packs are baked by `npm run packs:bake` (also predev / prebuild).

import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { PACK_FORMAT_VERSION, encodeTerrain, encodeTrack } from '../../tools/station-packs/bake.mjs'
import { unpackKitRows } from '../../tools/station-packs/kitRows.mjs'

export const PACK_LIMITS = {
  maxPackRawBytes: 8 * 1024 * 1024,
  maxPackGzipBytes: 3 * 1024 * 1024,
  maxIndexGzipBytes: 32 * 1024
}

const sha = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 12)

/** Delta-coded lines from src/generated/realTrackLines.ts (a flat generated object literal). */
export function parseRealTrackLines(source) {
  const out = {}
  for (const m of source.matchAll(/'([a-z0-9-]+)': \{ terminus: (true|false), inbound: '([-0-9,]+)', outbound: '([-0-9,]+)' \}/g)) {
    out[m[1]] = { terminus: m[2] === 'true', inbound: m[3], outbound: m[4] }
  }
  return out
}

/** Parses the JSON chunk of a GLB binary and validates header & meshopt / GPU-instancing extensions. */
export function inspectPackGlb(buf, { nearRingEmpty = false } = {}) {
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67 || buf.readUInt32LE(4) !== 2) {
    return { ok: false, reason: 'invalid GLB v2 header' }
  }
  const jsonLen = buf.readUInt32LE(12)
  const jsonType = buf.readUInt32LE(16)
  if (jsonType !== 0x4e4f534a || 20 + jsonLen > buf.length) {
    return { ok: false, reason: 'missing JSON chunk' }
  }
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
  const used = new Set(json.extensionsUsed ?? [])
  const req = new Set(json.extensionsRequired ?? [])
  const hasMeshopt = used.has('EXT_meshopt_compression') && req.has('EXT_meshopt_compression')
  const instNodes = (json.nodes ?? []).filter((n) => n.extensions?.EXT_mesh_gpu_instancing)
  const hasInstancing = used.has('EXT_mesh_gpu_instancing') && instNodes.length > 0
  const rings = new Set((json.nodes ?? []).map((n) => n.extras?.ring).filter(Boolean))
  if (!hasMeshopt) return { ok: false, reason: 'missing EXT_meshopt_compression' }
  if (!hasInstancing && !nearRingEmpty) return { ok: false, reason: 'missing EXT_mesh_gpu_instancing nodes' }
  if ((!rings.has('A') && !nearRingEmpty) || !rings.has('roads')) return { ok: false, reason: `missing baked rings (got ${[...rings].join(',')})` }
  return { ok: true, meshes: json.meshes?.length ?? 0, instNodes: instNodes.length, rings: [...rings] }
}

function listDirs(dir) {
  return existsSync(dir) ? readdirSync(dir).filter((d) => statSync(join(dir, d)).isDirectory()) : []
}

function kitMatchesSource(packKitBuf, srcKitBuf) {
  const packed = unpackKitRows(JSON.parse(packKitBuf.toString('utf8')))
  const src = JSON.parse(srcKitBuf.toString('utf8'))
  if (!Array.isArray(packed.bakedRings) || packed.bakedRings.length === 0) return packKitBuf.equals(srcKitBuf)
  const keys = packed.sourceFrame === 1
    ? ['id', 'travelBearingDeg', 'tileM', 'bt', 'lc', 'railUse', 'railM', 'ct', 'rM', 'skyline']
    : ['id', 'travelBearingDeg', 'tileM', 'b', 'bf', 'bt', 'lc', 'green', 'trees', 'c', 'd', 'rails', 'railUse', 'railM', 'e', 'ef', 'ct', 'rM', 'skyline']
  for (const key of keys) {
    if (JSON.stringify(packed[key] ?? null) !== JSON.stringify(src[key] ?? null)) return false
  }
  if (packed.sourceFrame === 1 && (packed.rails?.length ?? 0) !== (src.rails?.length ?? 0)) return false
  return true
}

export function evaluatePacks(rootDir = process.cwd()) {
  const root = resolve(rootDir)
  const packsDir = join(root, 'public/packs')
  const stationsDir = join(root, 'public/stations')
  const checks = []
  const add = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail })
  const indexPath = join(packsDir, 'index.json')
  if (!existsSync(indexPath)) {
    add('Station pack index present', false, 'public/packs/index.json missing: run `npm run packs:bake`')
    return { ok: false, checks }
  }
  const indexBuf = readFileSync(indexPath)
  const index = JSON.parse(indexBuf.toString('utf8'))
  const indexGz = gzipSync(indexBuf, { level: 9 }).length
  add('Station pack index present', index.v === PACK_FORMAT_VERSION && Array.isArray(index.packs), `v${index.v}, ${index.packs?.length ?? 0} packs, ${indexBuf.length} B (${indexGz} B gzip)`)
  add('Station pack index stays small', indexGz <= PACK_LIMITS.maxIndexGzipBytes, `${indexGz} B gzip <= ${PACK_LIMITS.maxIndexGzipBytes} B`)

  const kitIds = readdirSync(stationsDir)
    .filter((f) => f.endsWith('.json') && !f.endsWith('.terrain.json'))
    .map((f) => f.slice(0, -5))
    .sort()
  const packIds = index.packs.map((p) => p.id).sort()
  add('Every kit has exactly one pack', JSON.stringify(kitIds) === JSON.stringify(packIds), `kits: ${kitIds.join(', ')}; packs: ${packIds.join(', ')}`)

  const tracksPath = join(root, 'src/generated/realTrackLines.ts')
  const tracks = existsSync(tracksPath) ? parseRealTrackLines(readFileSync(tracksPath, 'utf8')) : {}
  const fileBad = []
  const sourceBad = []
  const glbBad = []
  const capBad = []
  const sizes = []
  let instTotal = 0
  for (const p of index.packs) {
    const dir = join(packsDir, p.path)
    if (p.id === 'boston-south') {
      for (const [role, name] of Object.entries({ scene: 'district', hero: 'terminal', corridor: 'corridor' })) {
        const file = `boston-${name}.glb`
        const src = join(root, 'src/world/boston', file)
        if (p.files[role]?.file !== file || !existsSync(src) || !existsSync(join(dir, file)) ||
            !readFileSync(src).equals(readFileSync(join(dir, file)))) sourceBad.push(`${p.id}/${file}`)
      }
    }
    let gz = 0
    if (!p.files.scene) glbBad.push(`${p.id} scene.glb missing`)
    for (const [role, f] of Object.entries(p.files)) {
      const full = join(dir, f.file)
      if (!existsSync(full)) {
        fileBad.push(`${p.id}/${f.file} missing`)
        continue
      }
      const buf = readFileSync(full)
      if (buf.length !== f.bytes || sha(buf) !== f.hash) fileBad.push(`${p.id}/${f.file} size or hash`)
      gz += gzipSync(buf, { level: 6 }).length
      if (role === 'scene') {
        // A rural junction can have no mapped near buildings or street props.
        // Its streamed hero supplies the platform; do not require dummy instances.
        const sourceKit = JSON.parse(readFileSync(join(stationsDir, `${p.id}.json`), 'utf8'))
        const nearRingEmpty = Boolean(p.files.hero) && (sourceKit.a?.length ?? 0) === 0 && !sourceKit.station
        const g = inspectPackGlb(buf, { nearRingEmpty })
        if (!g.ok) glbBad.push(`${p.id}/${f.file}: ${g.reason}`)
        else instTotal += g.instNodes
      } else if (role === 'roads') {
        const isPng = buf.length >= 33 && buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71
        const validMeta =
          Number.isInteger(f.w) &&
          f.w > 0 &&
          Number.isInteger(f.h) &&
          f.h > 0 &&
          typeof f.minA === 'number' &&
          typeof f.maxA === 'number' &&
          f.maxA > f.minA &&
          typeof f.minL === 'number' &&
          typeof f.maxL === 'number' &&
          f.maxL > f.minL
        if (!isPng || !validMeta) fileBad.push(`${p.id}/${f.file} invalid road-splat PNG or bbox metadata`)
      } else if (role === 'hero' && p.id !== 'boston-south') {
        const heroSrcPath = join(stationsDir, `${p.id}.hero.glb`)
        if (!existsSync(heroSrcPath) || !readFileSync(heroSrcPath).equals(buf)) sourceBad.push(`${p.id}/${f.file}`)
      } else if (role === 'landmarks') {
        const lmSrcPath = join(stationsDir, `${p.id}.landmarks.glb`)
        if (!existsSync(lmSrcPath) || !readFileSync(lmSrcPath).equals(buf)) sourceBad.push(`${p.id}/${f.file}`)
        if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67 || buf.readUInt32LE(4) !== 2) {
          glbBad.push(`${p.id}/${f.file}: invalid GLB v2 header`)
        } else {
          const jsonLen = buf.readUInt32LE(12)
          const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
          const used = new Set(gltf.extensionsUsed ?? [])
          const req = new Set(gltf.extensionsRequired ?? [])
          if (!used.has('EXT_meshopt_compression') || !req.has('EXT_meshopt_compression')) glbBad.push(`${p.id}/${f.file}: missing EXT_meshopt_compression`)
          if ((gltf.images?.length ?? 0) > 0) glbBad.push(`${p.id}/${f.file}: contains embedded images`)
        }
      } else if (role === 'kit') {
        if (!kitMatchesSource(buf, readFileSync(join(stationsDir, `${p.id}.json`)))) sourceBad.push(`${p.id}/${f.file}`)
        if (p.id === 'boston-south' && p.files.terrain) {
          const grid = JSON.parse(readFileSync(join(stationsDir, `${p.id}.terrain.json`), 'utf8'))
          if (JSON.stringify(JSON.parse(buf.toString('utf8')).harbour) !== JSON.stringify(grid.harbour)) sourceBad.push('boston-south/harbour')
        }
      } else if (role === 'terrain') {
        const src = encodeTerrain(JSON.parse(readFileSync(join(stationsDir, `${p.id}.terrain.json`), 'utf8'))).buf
        if (!src.equals(buf)) sourceBad.push(`${p.id}/${f.file}`)
      } else if (role === 'track') {
        const src = tracks[p.id] ? encodeTrack(tracks[p.id]).buf : null
        if (!src || !src.equals(buf)) sourceBad.push(`${p.id}/${f.file}`)
      }
    }
    if (!p.files.track && tracks[p.id]) sourceBad.push(`${p.id} track missing`)
    if (!p.files.hero && existsSync(join(stationsDir, `${p.id}.hero.glb`))) sourceBad.push(`${p.id} hero-station.glb missing`)
    if (!p.files.landmarks && existsSync(join(stationsDir, `${p.id}.landmarks.glb`))) sourceBad.push(`${p.id} landmarks.glb missing`)
    if (p.hash !== sha(JSON.stringify(p.files)) || p.path !== `stations/${p.id}/${p.hash}/`) fileBad.push(`${p.id} pack hash`)
    const manifestPath = join(dir, 'manifest.json')
    const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null
    if (!manifest || JSON.stringify(manifest) !== JSON.stringify({ v: PACK_FORMAT_VERSION, id: p.id, hash: p.hash, files: p.files, shared: [] })) fileBad.push(`${p.id}/manifest.json`)
    const raw = Object.values(p.files).reduce((n, f) => n + f.bytes, 0)
    if (raw !== p.bytes) fileBad.push(`${p.id} bytes`)
    if (raw > PACK_LIMITS.maxPackRawBytes || gz > PACK_LIMITS.maxPackGzipBytes) capBad.push(`${p.id} ${raw} B raw / ${gz} B gzip`)
    sizes.push(`${p.id} ${(raw / 1024).toFixed(0)} KB (${(gz / 1024).toFixed(0)} KB gzip)`)
    const extra = listDirs(join(packsDir, 'stations', p.id)).filter((h) => h !== p.hash)
    if (extra.length) fileBad.push(`${p.id} stale folders ${extra.join(', ')}`)
  }
  add('Pack files match the index (size, hash, manifest)', fileBad.length === 0, fileBad.length ? fileBad.slice(0, 6).join('; ') : `${index.packs.length} packs consistent`)
  add(
    'Baked station GLBs use EXT_meshopt_compression and EXT_mesh_gpu_instancing',
    glbBad.length === 0,
    glbBad.length ? glbBad.slice(0, 6).join('; ') : `${index.packs.length} GLBs valid (${instTotal} GPU-instanced prop batches)`
  )
  add('Packs are current with public/stations and the real-track table', sourceBad.length === 0, sourceBad.length ? `stale: ${sourceBad.slice(0, 6).join(', ')} (run npm run packs:bake)` : 'scene, kit, terrain and track match their sources')
  add(
    `Per-pack size cap (${PACK_LIMITS.maxPackRawBytes / 1024 / 1024} MB raw, ${PACK_LIMITS.maxPackGzipBytes / 1024 / 1024} MB gzip)`,
    capBad.length === 0,
    capBad.length ? `over cap: ${capBad.join(', ')}` : sizes.join(', ')
  )
  const distAssetsDir = join(root, 'dist/assets')
  const realTrackChunks = existsSync(distAssetsDir)
    ? readdirSync(distAssetsDir).filter((f) => f.endsWith('.js') && /realTrackLines/i.test(f))
    : []
  add(
    'Real-track tables stay out of client JS chunks',
    realTrackChunks.length === 0,
    realTrackChunks.length ? `found bundled real-track chunks: ${realTrackChunks.join(', ')}` : '0 realTrackLines JS chunks in dist/assets'
  )
  return { ok: checks.every((c) => c.ok), checks }
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  const report = evaluatePacks(process.cwd())
  for (const c of report.checks) console.log(`[${c.ok ? 'PASS' : 'FAIL'}] ${c.name}: ${c.detail}`)
  if (!report.ok) process.exit(1)
}
