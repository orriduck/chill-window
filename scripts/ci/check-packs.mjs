// Station pack gate: public/packs/index.json is present, every pack file matches its size and hash, each manifest
// matches its index entry, every kit in public/stations has a current pack, and each pack stays under the caps.
// Part of `npm run check:budgets`. Packs are baked by `npm run packs:bake` (also predev / prebuild).

import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gzipSync } from 'node:zlib'
import { PACK_FORMAT_VERSION, encodeTerrain, encodeTrack } from '../../tools/station-packs/bake.mjs'

export const PACK_LIMITS = {
  maxPackRawBytes: 4 * 1024 * 1024,
  maxPackGzipBytes: 1.5 * 1024 * 1024,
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

function listDirs(dir) {
  return existsSync(dir) ? readdirSync(dir).filter((d) => statSync(join(dir, d)).isDirectory()) : []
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
  const capBad = []
  const sizes = []
  for (const p of index.packs) {
    const dir = join(packsDir, p.path)
    let gz = 0
    for (const [role, f] of Object.entries(p.files)) {
      const full = join(dir, f.file)
      if (!existsSync(full)) {
        fileBad.push(`${p.id}/${f.file} missing`)
        continue
      }
      const buf = readFileSync(full)
      if (buf.length !== f.bytes || sha(buf) !== f.hash) fileBad.push(`${p.id}/${f.file} size or hash`)
      gz += gzipSync(buf, { level: 6 }).length
      const src =
        role === 'kit'
          ? readFileSync(join(stationsDir, `${p.id}.json`))
          : role === 'terrain'
            ? encodeTerrain(JSON.parse(readFileSync(join(stationsDir, `${p.id}.terrain.json`), 'utf8'))).buf
            : tracks[p.id]
              ? encodeTrack(tracks[p.id]).buf
              : null
      if (!src || !src.equals(buf)) sourceBad.push(`${p.id}/${f.file}`)
    }
    if (!p.files.track && tracks[p.id]) sourceBad.push(`${p.id} track missing`)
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
  add('Packs are current with public/stations and the real-track table', sourceBad.length === 0, sourceBad.length ? `stale: ${sourceBad.slice(0, 6).join(', ')} (run npm run packs:bake)` : 'kit, terrain and track bytes match their sources')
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
