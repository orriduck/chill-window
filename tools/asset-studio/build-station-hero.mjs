#!/usr/bin/env node
/**
 * Chill Window 2.0 — Blender 5.3 Station Hero Builder & Meshopt Optimizer (`build-station-hero.mjs`)
 *
 * Usage:
 *   node tools/asset-studio/build-station-hero.mjs --only zurich-hb
 *   node tools/asset-studio/build-station-hero.mjs --all
 *
 * Pipeline:
 *   1. Runs `blender --background --factory-startup --python tools/asset-studio/blender/stations/<id>.py -- <tmp.glb>`
 *   2. Optimizes via `@gltf-transform` (`dedup`, `prune`, `weld`, `reorder`, `KHR_mesh_quantization`,
 *      `EXT_meshopt_compression`) into `public/stations/<id>.hero.glb` (streamed via Pack v2, NEVER in `public/models/`).
 *      Boston writes its terminal and corridor to src/world/boston for the pack builder.
 *   3. Prints raw/gzip size, triangle count, draw-call count, and socket inventory.
 */

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '../..')
const STATIONS_PY_DIR = resolve(__dirname, 'blender/stations')
const OUT_DIR = resolve(ROOT, 'public/stations')

function findBlenderBin() {
  const candidates = [
    process.env.BLENDER_BIN,
    '/opt/homebrew/bin/blender',
    '/Applications/Blender.app/Contents/MacOS/Blender',
    'blender'
  ].filter(Boolean)
  for (const bin of candidates) {
    const res = spawnSync(bin, ['--version'], { encoding: 'utf8' })
    if (res.status === 0 && res.stdout) return { bin, version: res.stdout.split('\n')[0].trim() }
  }
  throw new Error('Blender 5.x executable not found! Install Blender or set BLENDER_BIN.')
}

function stationIdToScript(id) {
  return join(STATIONS_PY_DIR, `${id.replace(/-/g, '_')}.py`)
}

function listAvailableStationIds() {
  if (!existsSync(STATIONS_PY_DIR)) return []
  return readdirSync(STATIONS_PY_DIR)
    .filter((f) => f.endsWith('.py') && !f.startsWith('_'))
    .map((f) => f.slice(0, -3).replace(/_/g, '-'))
    .sort()
}

export async function optimizeHeroGlb(rawPath, outPath, { flatFaces = false } = {}) {
  await MeshoptEncoder.ready
  await MeshoptDecoder.ready
  const io = new NodeIO()
    .registerExtensions([KHRMeshQuantization, EXTMeshoptCompression])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

  const doc = await io.read(rawPath)
  // Keep planar [0..1] TEXCOORD_0 on CanvasTexture signage/clocks; strip redundant out-of-range
  // TEXCOORD_0 from structural meshes (which use seamless TSL positionLocal metric UVs). Blender 5.3 writes an all-white COLOR_0
  // when no shader node reads the colours, and the painted ones as COLOR_1.
  for (const mesh of doc.getRoot().listMeshes()) {
    const keepUv = /sign|clock|board/i.test(mesh.getName() || '')
    for (const prim of mesh.listPrimitives()) {
      // Faceted beams share their eight corners. The glTF loader derives each
      // face normal from its triangle, with no smoothing at a box edge.
      if (flatFaces) prim.setAttribute('NORMAL', null)
      const painted = prim.getAttribute('COLOR_1')
      if (painted) prim.setAttribute('COLOR_0', painted).setAttribute('COLOR_1', null)
      if (!keepUv && prim.getAttribute('TEXCOORD_0')) prim.setAttribute('TEXCOORD_0', null)
    }
  }
  await doc.transform(
    dedup(),
    prune({ keepLeaves: true, keepAttributes: true }),
    weld({ overwrite: true }),
    quantize({
      quantizePosition: 16,
      quantizeNormal: 8,
      quantizeTexcoord: 12,
      quantizeColor: 8
    }),
    reorder({ encoder: MeshoptEncoder, target: 'size' })
  )
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })

  let outBuf = Buffer.from(await io.writeBinary(doc))
  if (outPath.endsWith('boston-terminal.glb')) {
    // Split AFTER quantization. A different bounding box would move the running rails.
    const remote = new Set(['Frontage_Road', 'NEC_Snell_screen', 'NEC_Campus_edge', 'NEC_Terrace_40', 'NEC_Lamartine_edge'])
    async function partition(corridor) {
      const part = await io.readBinary(outBuf)
      for (const node of part.getRoot().listNodes()) {
        if (node.getName() !== 'BostonSouth' && remote.has(node.getName()) !== corridor) node.dispose()
      }
      await part.transform(prune({ keepLeaves: true, keepAttributes: true }))
      part.createExtension(EXTMeshoptCompression).setRequired(true)
        .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
      return Buffer.from(await io.writeBinary(part))
    }
    const corridor = await partition(true)
    outBuf = await partition(false)
    writeFileSync(join(dirname(outPath), 'boston-corridor.glb'), corridor)
    console.log('[station-hero] Boston corridor', inspectHeroStats(corridor))
  }
  mkdirSync(dirname(outPath), { recursive: true })
  writeFileSync(outPath, outBuf)
  return outBuf
}

function inspectHeroStats(buf) {
  const jsonLen = buf.readUInt32LE(12)
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
  const accessors = gltf.accessors ?? []
  const meshes = gltf.meshes ?? []
  const nodes = gltf.nodes ?? []
  let triangles = 0
  let drawCalls = 0
  for (const node of nodes) {
    if (node.mesh === undefined) continue
    const mesh = meshes[node.mesh]
    for (const prim of mesh?.primitives ?? []) {
      drawCalls++
      if ((prim.mode ?? 4) !== 4) continue
      if (prim.indices !== undefined) triangles += Math.floor((accessors[prim.indices]?.count ?? 0) / 3)
      else if (prim.attributes?.POSITION !== undefined) triangles += Math.floor((accessors[prim.attributes.POSITION]?.count ?? 0) / 3)
    }
  }
  const sockets = nodes.filter((n) => /^socket_/i.test(n.name ?? '')).map((n) => n.name)
  const images = gltf.images?.length ?? 0
  const gzBytes = gzipSync(buf, { level: 6 }).length
  return { rawBytes: buf.length, gzBytes, triangles, drawCalls, sockets, images }
}

async function buildOne(blenderBin, id) {
  const pyPath = stationIdToScript(id)
  if (!existsSync(pyPath)) throw new Error(`No Blender hero script for station '${id}': expected ${pyPath}`)
  const tmpDir = resolve(ROOT, '.cache/station-hero')
  mkdirSync(tmpDir, { recursive: true })
  const rawPath = join(tmpDir, `${id}.raw.glb`)
  const outPath = id === 'boston-south'
    ? join(ROOT, 'src/world/boston/boston-terminal.glb')
    : join(OUT_DIR, `${id}.hero.glb`)

  console.log(`\n[station-hero] Building ${id} via ${pyPath} ...`)
  const res = spawnSync(blenderBin, ['--background', '--factory-startup', '--python', pyPath, '--', rawPath], {
    stdio: 'inherit'
  })
  if (res.status !== 0 || !existsSync(rawPath)) {
    throw new Error(`Blender build failed for ${id} (exit=${res.status})`)
  }
  const rawSize = statSync(rawPath).size
  const optBuf = await optimizeHeroGlb(rawPath, outPath)
  rmSync(rawPath, { force: true })

  const stats = inspectHeroStats(optBuf)
  console.log(
    `[station-hero] ${outPath}: ${(rawSize / 1024).toFixed(1)} KB raw -> ${(stats.rawBytes / 1024).toFixed(1)} KB meshopt / ${(stats.gzBytes / 1024).toFixed(1)} KB gzip | ${stats.triangles.toLocaleString()} tris | ${stats.drawCalls} draw calls | ${stats.sockets.length} sockets | ${stats.images} images`
  )
  return stats
}

async function main() {
  const args = process.argv.slice(2)
  const onlyIdx = args.indexOf('--only')
  const ids = onlyIdx >= 0 ? [args[onlyIdx + 1]] : args.includes('--all') ? listAvailableStationIds() : listAvailableStationIds()
  if (ids.length === 0) {
    console.log('[station-hero] No station scripts found.')
    return
  }
  const { bin, version } = findBlenderBin()
  console.log(`[station-hero] Using ${version} (${bin})`)
  for (const id of ids) {
    await buildOne(bin, id)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((err) => {
  console.error(err)
  process.exit(1)
})
