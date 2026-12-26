#!/usr/bin/env node
/**
 * Builds and Meshopt-optimizes the reusable US Urban & Town Architecture GLB kit
 * into `src/world/stations/usUrbanModels/*.glb` (strictly lazy-loaded on US legs/stations;
 * 0 B in Shared boot and 0 B in Initial JS).
 *
 * Usage:
 *   node tools/asset-studio/build-us-urban-kit.mjs
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const ROOT = resolve(import.meta.dirname, '../..')
const outDir = join(ROOT, 'src/world/stations/usUrbanModels')
mkdirSync(outDir, { recursive: true })

function findBlender() {
  for (const bin of [process.env.BLENDER_BIN, '/opt/homebrew/bin/blender', '/Applications/Blender.app/Contents/MacOS/Blender', 'blender'].filter(Boolean)) {
    const r = spawnSync(bin, ['--version'], { encoding: 'utf8' })
    if (r.status === 0) return bin
  }
  throw new Error('Blender 5.3 not found')
}

const NAMES = [
  'us-apt-prewar-brick',
  'us-apt-modern-midrise',
  'us-office-curtainwall',
  'us-office-precast',
  'us-commercial-corner',
  'us-commercial-retail',
  'us-streetfront-mainst',
  'us-streetfront-brownstone'
]

execFileSync(findBlender(), [
  '--background',
  '--factory-startup',
  '--python-exit-code', '1',
  '--python', join(ROOT, 'tools/asset-studio/blender/us_urban_buildings.py'),
  '--', outDir, ...NAMES
], { stdio: 'inherit' })

await MeshoptEncoder.ready
await MeshoptDecoder.ready
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

let totalRaw = 0
let totalGz = 0
for (const name of NAMES) {
  const rawPath = join(outDir, `${name}.raw.glb`)
  const finalPath = join(outDir, `${name}.glb`)
  if (!existsSync(rawPath)) throw new Error(`Missing raw GLB: ${rawPath}`)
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
    quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }),
    reorder({ encoder: MeshoptEncoder, target: 'size' })
  )
  doc.createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  await io.write(finalPath, doc)
  unlinkSync(rawPath)
  const buf = readFileSync(finalPath)
  const gz = gzipSync(buf, { level: 6 }).length
  totalRaw += buf.length
  totalGz += gz
  const tris = doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0)
  const draws = doc.getRoot().listMeshes().reduce((n, m) => n + m.listPrimitives().length, 0)
  const imgs = doc.getRoot().listTextures().length
  console.log(`[us-urban-kit] ${name}.glb: ${(buf.length / 1024).toFixed(1)} KB raw / ${(gz / 1024).toFixed(1)} KB gz | ${Math.round(tris)} tris | ${draws} draws | ${imgs} images`)
}
console.log(`[us-urban-kit] TOTAL (${NAMES.length} models): ${(totalRaw / 1024).toFixed(1)} KB raw / ${(totalGz / 1024).toFixed(1)} KB gz`)
