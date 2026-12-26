/**
 * Region asset gate (docs/LANDSCAPE_PLAN.md 4.1 check 2).
 *
 * Region assets live in `public/models/regions/<region|shared>/` and `public/textures/regions/<region|shared>/`
 * and load lazily per region (`RegionAssetStreamer`), never at boot. Fails when:
 *   1. A folder is not a region id from `REGION_IDS` or `shared`.
 *   2. A region is over 90 KB GLB / 40 KB textures, or the shared kit over 1 MB / 0.5 MB, without a waiver.
 *   3. The boot manifest or any source file names a `/models/regions/` or `/textures/regions/` URL.
 *   4. A horizon band file (`public/textures/horizons/`, issue #224) is not `<id>_albedo.ktx2` /
 *      `<id>_emissive.ktx2` for an id in HorizonCatalog, is not 2048x512, is an albedo without alpha,
 *      is over its size cap, or its URL is named outside HorizonCatalog; or a band misses a file.
 *   5. A GLB name has no known kit prefix, misses its `socket_ground_*` / `socket_pier_foot_*` Empties,
 *      has footprint corners more than 5 cm apart in height or off the mesh base, is over its triangle
 *      cap, or is a building over 2k triangles without an LOD1 node.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { computeNodeWorldMatrices, readGlbJson } from './check-interiors.mjs'

const KB = 1024
export const REGION_BUDGETS = {
  regionGlbBytes: 90 * KB,
  regionTextureBytes: 40 * KB,
  sharedGlbBytes: 1024 * KB,
  sharedTextureBytes: 512 * KB
}
export const KIT_TRIANGLE_CAPS = { building: 6000, bridge: 8000, tree: 6000, skyline: 800, prop: 3000, mast: 1500 }
export const LOD1_REQUIRED_ABOVE_TRIS = 2000
export const FOOTPRINT_LEVEL_TOL_M = 0.05
export const SHARED_DIR = 'shared'
export const HORIZON_BUDGETS = { albedoBytes: 256 * KB, emissiveBytes: 128 * KB, totalBytes: 1536 * KB }
export const HORIZON_SIZE = { width: 2048, height: 512 }
const HORIZON_DIR = 'public/textures/horizons'
const HORIZON_CATALOG = 'src/world/regions/HorizonCatalog.ts'
const WAIVER_FILE = 'scripts/ci/region-budget-waivers.json'
const TEXTURE_RE = /\.(webp|png|jpe?g|ktx2)$/i

export function readRegionIds(root) {
  const text = readFileSync(join(root, 'src/world/regions/RegionSpec.ts'), 'utf8')
  const block = text.match(/export const REGION_IDS = \[([\s\S]*?)\] as const/)
  if (!block) throw new Error('REGION_IDS not found in src/world/regions/RegionSpec.ts')
  return [...block[1].matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1])
}

export function readHorizonBands(root) {
  const text = readFileSync(join(root, HORIZON_CATALOG), 'utf8')
  const ids = text.match(/export const HORIZON_BAND_IDS = \[([\s\S]*?)\] as const/)
  if (!ids) throw new Error(`HORIZON_BAND_IDS not found in ${HORIZON_CATALOG}`)
  return [...ids[1].matchAll(/'([a-z0-9-]+)'/g)].map((m) => ({
    id: m[1],
    emissive: new RegExp(`id: '${m[1]}'[^}]*?emissive: true`).test(text)
  }))
}

/** Canvas size and alpha flag of a WebP file (VP8X, VP8L or VP8 header). */
export function readWebpInfo(filepath) {
  const b = readFileSync(filepath)
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') throw new Error('not a WebP file')
  const chunk = b.toString('latin1', 12, 16)
  if (chunk === 'VP8X') {
    return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3), alpha: (b[20] & 0x10) !== 0 }
  }
  if (chunk === 'VP8L') {
    const bits = b.readUInt32LE(21)
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff), alpha: ((bits >> 28) & 1) === 1 }
  }
  return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff, alpha: false }
}

const KTX2_MAGIC = Buffer.from([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a])

/** Canvas size, mip count, and alpha flag of a KTX2 file (header + Basic Data Format Descriptor). */
export function readKtx2Info(filepath) {
  const b = readFileSync(filepath)
  if (b.length < 80 || !b.subarray(0, 12).equals(KTX2_MAGIC)) throw new Error('not a KTX2 file')
  const width = b.readUInt32LE(20)
  const height = b.readUInt32LE(24)
  const levelCount = b.readUInt32LE(40)
  const dfdOff = b.readUInt32LE(48)
  const descSize = b.readUInt16LE(dfdOff + 10)
  const colorModel = b[dfdOff + 12]
  const sampleCount = Math.max(0, Math.floor((descSize - 24) / 16))
  const channels = []
  for (let i = 0; i < sampleCount; i++) {
    channels.push(b[dfdOff + 28 + i * 16 + 3] & 0x0f)
  }
  const alpha =
    colorModel === 163
      ? channels.includes(15) // ETC1S: KHR_DF_CHANNEL_ETC1S_AAA
      : colorModel === 166
        ? channels.includes(3) // UASTC: KHR_DF_CHANNEL_UASTC_RGBA
        : sampleCount >= 4
  return { width, height, levelCount, alpha }
}

export function evaluateHorizons(root, srcFiles) {
  if (!existsSync(join(root, HORIZON_CATALOG))) return { ok: true, detail: `no ${HORIZON_CATALOG}` }
  const problems = []
  const bands = readHorizonBands(root)
  const byId = new Map(bands.map((b) => [b.id, b]))
  const dir = join(root, HORIZON_DIR)
  const files = listFiles(dir)
  let total = 0
  for (const f of files) {
    const name = f.split('/').pop()
    const m = name.match(/^([a-z0-9-]+)_(albedo|emissive)\.ktx2$/)
    if (!m || !byId.has(m[1])) {
      problems.push(`${name}: not <id>_albedo.ktx2 / <id>_emissive.ktx2 for a HorizonCatalog id`)
      continue
    }
    const bytes = statSync(f).size
    total += bytes
    const cap = m[2] === 'albedo' ? HORIZON_BUDGETS.albedoBytes : HORIZON_BUDGETS.emissiveBytes
    if (bytes > cap) problems.push(`${name}: ${kb(bytes)} > ${kb(cap)}`)
    try {
      const info = readKtx2Info(f)
      if (info.width !== HORIZON_SIZE.width || info.height !== HORIZON_SIZE.height) problems.push(`${name}: ${info.width}x${info.height}, want ${HORIZON_SIZE.width}x${HORIZON_SIZE.height}`)
      if (m[2] === 'albedo' && !info.alpha) problems.push(`${name}: albedo has no alpha (the sky must be transparent)`)
    } catch (err) {
      problems.push(`${name}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  for (const b of bands) {
    if (!existsSync(join(dir, `${b.id}_albedo.ktx2`))) problems.push(`${b.id}: missing ${b.id}_albedo.ktx2`)
    if (b.emissive && !existsSync(join(dir, `${b.id}_emissive.ktx2`))) problems.push(`${b.id}: missing ${b.id}_emissive.ktx2`)
  }
  if (total > HORIZON_BUDGETS.totalBytes) problems.push(`horizon bands total ${kb(total)} > ${kb(HORIZON_BUDGETS.totalBytes)}`)
  const leaks = srcFiles
    .filter((f) => !f.endsWith(HORIZON_CATALOG.split('/').pop()) && /\/textures\/horizons\//.test(readFileSync(f, 'utf8')))
    .map((f) => relative(root, f))
  if (leaks.length) problems.push(`horizon URLs named in ${leaks.join(', ')} (use HorizonCatalog)`)
  return { ok: problems.length === 0, detail: problems.length ? problems.join('; ') : `${bands.length} bands, ${files.length} files, ${kb(total)}/${kb(HORIZON_BUDGETS.totalBytes)}` }
}

function listFiles(dir) {
  if (!existsSync(dir)) return []
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...listFiles(p))
    else out.push(p)
  }
  return out
}

function subdirs(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir).filter((n) => statSync(join(dir, n)).isDirectory())
}

const kb = (n) => `${(n / KB).toFixed(1)} KB`

function primitiveTriangles(gltf, prim) {
  const mode = prim.mode ?? 4
  if (mode !== 4) return 0
  const acc = gltf.accessors?.[prim.indices ?? prim.attributes?.POSITION]
  return acc ? Math.floor(acc.count / 3) : 0
}

export function inspectRegionGlb(filepath) {
  const gltf = readGlbJson(filepath)
  const nodes = gltf.nodes ?? []
  const { world } = computeNodeWorldMatrices(gltf)
  const isLod1 = (name) => /(_lod1|lod1)$/i.test(name ?? '')
  let lod0Tris = 0
  let hasLod1 = false
  let meshMinY = Infinity
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]
    if (node.mesh === undefined) continue
    const mesh = gltf.meshes?.[node.mesh]
    if (!mesh) continue
    const lod1 = isLod1(node.name) || isLod1(mesh.name)
    if (lod1) hasLod1 = true
    for (const prim of mesh.primitives ?? []) {
      if (!lod1) lod0Tris += primitiveTriangles(gltf, prim)
      const pos = gltf.accessors?.[prim.attributes?.POSITION]
      if (lod1 || !pos?.min || !pos?.max) continue
      const m = world[i]
      for (const y of [pos.min[1], pos.max[1]]) {
        for (const x of [pos.min[0], pos.max[0]]) {
          for (const z of [pos.min[2], pos.max[2]]) {
            const wy = m[1] * x + m[5] * y + m[9] * z + m[13]
            if (wy < meshMinY) meshMinY = wy
          }
        }
      }
    }
  }
  const sockets = nodes
    .map((n, i) => ({ name: n.name ?? '', y: world[i][13] }))
    .filter((s) => s.name.startsWith('socket_'))
  return { lod0Tris, hasLod1, meshMinY, sockets }
}

export function kitOf(fileName) {
  const m = fileName.match(/^([a-z]+)-/)
  return m && m[1] in KIT_TRIANGLE_CAPS ? m[1] : null
}

export function checkRegionGlb(filepath) {
  const name = filepath.split('/').pop()
  const kit = kitOf(name)
  const problems = []
  if (!kit) return [`${name}: unknown kit prefix (use ${Object.keys(KIT_TRIANGLE_CAPS).join('-, ')}-)`]
  const info = inspectRegionGlb(filepath)
  if (info.lod0Tris > KIT_TRIANGLE_CAPS[kit]) problems.push(`${name}: ${info.lod0Tris} triangles > ${kit} cap ${KIT_TRIANGLE_CAPS[kit]}`)
  if (kit === 'building') {
    const ground = info.sockets.filter((s) => s.name.startsWith('socket_ground_'))
    if (ground.length < 3) problems.push(`${name}: ${ground.length} socket_ground_* corners (need >= 3)`)
    else {
      const ys = ground.map((s) => s.y)
      const spread = Math.max(...ys) - Math.min(...ys)
      if (spread > FOOTPRINT_LEVEL_TOL_M) problems.push(`${name}: footprint corners ${spread.toFixed(3)} m apart in height (> ${FOOTPRINT_LEVEL_TOL_M})`)
      if (Number.isFinite(info.meshMinY) && Math.abs(Math.min(...ys) - info.meshMinY) > FOOTPRINT_LEVEL_TOL_M)
        problems.push(`${name}: footprint corners ${Math.abs(Math.min(...ys) - info.meshMinY).toFixed(3)} m off the mesh base`)
    }
    if (info.lod0Tris > LOD1_REQUIRED_ABOVE_TRIS && !info.hasLod1) problems.push(`${name}: ${info.lod0Tris} triangles but no LOD1 node`)
  }
  if (kit === 'bridge' && !info.sockets.some((s) => s.name.startsWith('socket_pier_foot_'))) {
    problems.push(`${name}: no socket_pier_foot_* Empties`)
  }
  return problems
}

export function evaluateRegions(rootDir = process.cwd(), { waivers } = {}) {
  const root = resolve(rootDir)
  const checks = []
  const add = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail })
  const regionIds = readRegionIds(root)
  const allowed = new Set([...regionIds, SHARED_DIR])
  const modelsRoot = join(root, 'public/models/regions')
  const texturesRoot = join(root, 'public/textures/regions')
  const waiverPath = join(root, WAIVER_FILE)
  const waiverMap = waivers ?? (existsSync(waiverPath) ? JSON.parse(readFileSync(waiverPath, 'utf8')) : {})

  const dirs = [...new Set([...subdirs(modelsRoot), ...subdirs(texturesRoot)])].sort()
  const strayFiles = [...listFiles(modelsRoot), ...listFiles(texturesRoot)].filter(
    (f) => relative(root, f).split('/').length < 5
  )
  const unknown = dirs.filter((d) => !allowed.has(d))
  add(
    'region asset folders',
    unknown.length === 0 && strayFiles.length === 0,
    unknown.length || strayFiles.length
      ? [unknown.length ? `unknown folders: ${unknown.join(', ')}` : '', strayFiles.length ? `files outside a region folder: ${strayFiles.map((f) => relative(root, f)).join(', ')}` : ''].filter(Boolean).join('; ')
      : `${dirs.length} folders, all region ids or "${SHARED_DIR}"`
  )

  const budgetIssues = []
  const rows = []
  const badWaivers = Object.entries(waiverMap).filter(([, w]) => !w || typeof w.reason !== 'string' || w.reason.trim().length < 8)
  for (const dir of dirs.filter((d) => allowed.has(d))) {
    const glbs = listFiles(join(modelsRoot, dir)).filter((f) => f.endsWith('.glb'))
    const texs = listFiles(join(texturesRoot, dir)).filter((f) => TEXTURE_RE.test(f))
    const glbBytes = glbs.reduce((a, f) => a + statSync(f).size, 0)
    const texBytes = texs.reduce((a, f) => a + statSync(f).size, 0)
    const shared = dir === SHARED_DIR
    const w = waiverMap[dir] ?? {}
    const glbLimit = w.glbBytes ?? (shared ? REGION_BUDGETS.sharedGlbBytes : REGION_BUDGETS.regionGlbBytes)
    const texLimit = w.textureBytes ?? (shared ? REGION_BUDGETS.sharedTextureBytes : REGION_BUDGETS.regionTextureBytes)
    rows.push(`${dir} ${kb(glbBytes)}/${kb(glbLimit)} GLB, ${kb(texBytes)}/${kb(texLimit)} tex`)
    if (glbBytes > glbLimit) budgetIssues.push(`${dir}: GLB ${kb(glbBytes)} > ${kb(glbLimit)}`)
    if (texBytes > texLimit) budgetIssues.push(`${dir}: textures ${kb(texBytes)} > ${kb(texLimit)}`)
  }
  add(
    'per-region asset budgets',
    budgetIssues.length === 0 && badWaivers.length === 0,
    budgetIssues.length || badWaivers.length
      ? [...budgetIssues, ...badWaivers.map(([k]) => `waiver "${k}" needs a reason`)].join('; ')
      : rows.length
        ? rows.join('; ')
        : `no region assets yet (limits ${kb(REGION_BUDGETS.regionGlbBytes)} GLB / ${kb(REGION_BUDGETS.regionTextureBytes)} textures per region, shared ${kb(REGION_BUDGETS.sharedGlbBytes)} / ${kb(REGION_BUDGETS.sharedTextureBytes)})`
  )

  const srcFiles = listFiles(join(root, 'src')).filter((f) => /\.(ts|tsx)$/.test(f) && !f.includes('__tests__') && !f.includes('/generated/'))
  const bootLeaks = []
  for (const f of srcFiles) {
    if (f.endsWith('/regions/RegionAssetStreamer.ts')) continue
    const text = readFileSync(f, 'utf8')
    if (/['"`]\/(?:models|textures)\/regions\//.test(text)) bootLeaks.push(relative(root, f))
  }
  add(
    'region assets stay out of the boot set',
    bootLeaks.length === 0,
    bootLeaks.length ? `region asset URLs named in ${bootLeaks.join(', ')} (load them through RegionAssetStreamer)` : 'no source file names a region asset URL; ASSET_MANIFEST loads none at boot'
  )

  const horizons = evaluateHorizons(root, srcFiles)
  add('horizon band files, sizes and budgets', horizons.ok, horizons.detail)

  const glbProblems = []
  let glbCount = 0
  for (const dir of dirs.filter((d) => allowed.has(d))) {
    for (const f of listFiles(join(modelsRoot, dir)).filter((p) => p.endsWith('.glb'))) {
      glbCount++
      try {
        glbProblems.push(...checkRegionGlb(f).map((p) => `${dir}/${p}`))
      } catch (err) {
        glbProblems.push(`${dir}/${f.split('/').pop()}: ${err instanceof Error ? err.message : String(err)}`)
      }
    }
  }
  add(
    'region GLB sockets, footprints and triangle caps',
    glbProblems.length === 0,
    glbProblems.length ? glbProblems.join('; ') : `${glbCount} region GLBs pass`
  )

  return { ok: checks.every((c) => c.ok), checks }
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isDirectRun) {
  const report = evaluateRegions(process.cwd())
  console.log('\nRegion asset gate')
  console.log('=================')
  for (const c of report.checks) console.log(`[${c.ok ? 'PASS' : 'FAIL'}] ${c.name}: ${c.detail}`)
  if (!report.ok) {
    console.error('\nRegion asset gate FAILED.')
    process.exit(1)
  }
}
