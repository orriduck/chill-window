#!/usr/bin/env node
/**
 * Build, optimize (EXT_meshopt_compression + KHR_mesh_quantization + EXT_texture_webp),
 * and optionally render 4 headless CPU Cycles preview JPEGs for the Thurso ground station.
 *
 * Usage:
 *   node tools/asset-studio/build-thurso-station.mjs [--preview <dir>]
 */

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization } from '@gltf-transform/extensions'
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'
import { generateAssetHashesFile } from '../../scripts/generate-asset-hashes.mjs'

const root = resolve(import.meta.dirname, '../..')
const previewIdx = process.argv.indexOf('--preview')
const previewDir = previewIdx >= 0 ? resolve(process.argv[previewIdx + 1]) : null
const blenderBin = process.env.BLENDER_BIN || '/opt/homebrew/bin/blender'
const outGlb = join(root, 'public/models/world/thurso_station_hero.glb')

const temp = mkdtempSync(join(tmpdir(), 'thurso-station-'))
try {
  const atlasPng = join(temp, 'thurso_signs.png')
  const rawGlb = join(temp, 'thurso_raw.glb')

  execFileSync('python3', [join(import.meta.dirname, 'generate-thurso-atlas.py'), atlasPng], { stdio: 'inherit' })

  const blenderArgs = [
    '-b', '-t', '3', '--factory-startup', '--python-exit-code', '1',
    '-P', join(import.meta.dirname, 'blender/thurso_station.py'),
    '--', rawGlb, atlasPng,
  ]
  if (previewDir) blenderArgs.push(previewDir)
  execFileSync(blenderBin, blenderArgs, { stdio: 'inherit' })

  await MeshoptEncoder.ready
  await MeshoptDecoder.ready
  const io = new NodeIO()
    .registerExtensions([...ALL_EXTENSIONS])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

  const doc = await io.read(rawGlb)
  doc.createExtension(EXTTextureWebP).setRequired(true)

  // Convert the crisp signage/clock atlas to compact embedded WebP so regional budget stays <= 6.00 MB
  const atlasWebp = await sharp(atlasPng).webp({ quality: 68, effort: 6, smartSubsample: true }).toBuffer()
  for (const tex of doc.getRoot().listTextures()) {
    tex.setMimeType('image/webp').setImage(atlasWebp)
  }

  for (const mesh of doc.getRoot().listMeshes()) {
    const keepUv = /sign|clock|board/i.test(mesh.getName() || '')
    for (const prim of mesh.listPrimitives()) {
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
      quantizeColor: 8,
    }),
    reorder({ encoder: MeshoptEncoder, target: 'size' })
  )
  doc.createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })

  const buf = Buffer.from(await io.writeBinary(doc))
  writeFileSync(outGlb, buf)
  generateAssetHashesFile(root)

  const jsonLen = buf.readUInt32LE(12)
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
  let tris = 0
  let draws = 0
  for (const node of gltf.nodes ?? []) {
    if (node.mesh === undefined) continue
    for (const p of gltf.meshes[node.mesh].primitives) {
      draws++
      tris += Math.floor((p.indices !== undefined ? gltf.accessors[p.indices].count : gltf.accessors[p.attributes.POSITION].count) / 3)
    }
  }
  const sockets = (gltf.nodes ?? []).filter((n) => /^socket_/i.test(n.name ?? '')).map((n) => n.name)
  console.log(
    `[thurso-station] Optimized ${outGlb}: ${buf.length} B (${(buf.length / 1024).toFixed(1)} KB raw / ${(gzipSync(buf, { level: 6 }).length / 1024).toFixed(1)} KB gzip) | ${tris} tris | ${draws} draws | ${sockets.length} sockets | atlas WebP ${atlasWebp.length} B`
  )
} finally {
  rmSync(temp, { recursive: true, force: true })
}
