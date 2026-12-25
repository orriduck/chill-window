#!/usr/bin/env node
/**
 * Builds and Meshopt-optimizes dedicated per-station NEC landmark GLBs into `public/stations/<id>.landmarks.glb`
 * (streamed via Pack v2 as `files.landmarks` — Leg asset class, never in `public/models/` or Initial JS).
 *
 * Usage:
 *   node tools/asset-studio/build-station-landmarks.mjs
 *   node tools/asset-studio/build-station-landmarks.mjs --only providence boston-south
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const ROOT = resolve(import.meta.dirname, '../..')
const tmpDir = join(ROOT, '.cache/station-landmarks')
const outDir = join(ROOT, 'public/stations')
mkdirSync(tmpDir, { recursive: true })
mkdirSync(outDir, { recursive: true })

function findBlender() {
  for (const bin of [process.env.BLENDER_BIN, '/opt/homebrew/bin/blender', '/Applications/Blender.app/Contents/MacOS/Blender', 'blender'].filter(Boolean)) {
    const r = spawnSync(bin, ['--version'], { encoding: 'utf8' })
    if (r.status === 0) return bin
  }
  throw new Error('Blender 5.3 not found')
}

const args = process.argv.slice(2)
const onlyIdx = args.indexOf('--only')
const ids = onlyIdx >= 0 ? args.slice(onlyIdx + 1) : ['providence', 'boston-south', 'new-haven-union']

execFileSync(findBlender(), [
  '--background',
  '--factory-startup',
  '--python-exit-code', '1',
  '--python', join(ROOT, 'tools/asset-studio/blender/landmarks/nec_station_landmarks.py'),
  '--', tmpDir, ...ids
], { stdio: 'inherit' })

await MeshoptEncoder.ready
await MeshoptDecoder.ready
const io = new NodeIO()
  .registerExtensions([KHRMeshQuantization, EXTMeshoptCompression])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

for (const id of ids) {
  const rawPath = join(tmpDir, `${id}.raw.glb`)
  const outPath = join(outDir, `${id}.landmarks.glb`)
  if (!existsSync(rawPath)) throw new Error(`Missing raw landmark GLB: ${rawPath}`)
  const doc = await io.read(rawPath)
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const painted = prim.getAttribute('COLOR_1')
      if (painted) prim.setAttribute('COLOR_0', painted).setAttribute('COLOR_1', null)
      if (prim.getAttribute('TEXCOORD_0')) prim.setAttribute('TEXCOORD_0', null)
    }
  }
  await doc.transform(
    dedup(),
    prune({ keepLeaves: true, keepAttributes: true }),
    weld({ overwrite: true }),
    quantize({ quantizePosition: 16, quantizeNormal: 8, quantizeTexcoord: 12, quantizeColor: 8 }),
    reorder({ encoder: MeshoptEncoder, target: 'size' })
  )
  doc.createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  const buf = Buffer.from(await io.writeBinary(doc))
  writeFileSync(outPath, buf)
  unlinkSync(rawPath)
  const gz = gzipSync(buf, { level: 6 }).length
  const tris = doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0)
  const draws = doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().length, 0)
  const imgs = doc.getRoot().listTextures().length
  const sockets = doc.getRoot().listNodes().filter((n) => /^socket_/i.test(n.getName() || '')).length
  console.log(`[station-landmarks] ${id}.landmarks.glb: ${(buf.length / 1024).toFixed(1)} KB raw / ${(gz / 1024).toFixed(1)} KB gz | ${Math.round(tris)} tris | ${draws} draws | ${sockets} sockets | ${imgs} images`)
}
