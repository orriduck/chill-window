#!/usr/bin/env node
/**
 * Build, optimize (EXT_meshopt_compression + KHR_mesh_quantization + EXT_texture_webp PBR maps),
 * and optionally render 4 headless CPU Cycles preview JPEGs per hero for Iceland stations:
 *   - `public/models/world/reykjavik_station_hero.glb`
 *   - `public/models/world/hofn_station_halt.glb`
 *
 * Usage:
 *   node tools/asset-studio/build-iceland-stations.mjs [--only reykjavik|hofn] [--preview <dir>]
 */

import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions'
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'
import { generateAssetHashesFile } from '../../scripts/generate-asset-hashes.mjs'

const root = resolve(import.meta.dirname, '../..')
const previewIdx = process.argv.indexOf('--preview')
const previewDir = previewIdx >= 0 ? resolve(process.argv[previewIdx + 1]) : null
const onlyIdx = process.argv.indexOf('--only')
const onlyTarget = onlyIdx >= 0 ? process.argv[onlyIdx + 1] : null
const blenderBin = process.env.BLENDER_BIN || '/opt/homebrew/bin/blender'

const TARGETS = [
  {
    id: 'reykjavik',
    script: 'blender/reykjavik_station.py',
    outGlb: join(root, 'public/models/world/reykjavik_station_hero.glb'),
    maxTris: 16_000,
    maxDraws: 12,
  },
  {
    id: 'hofn',
    script: 'blender/hofn_station.py',
    outGlb: join(root, 'public/models/world/hofn_station_halt.glb'),
    maxTris: 8_000,
    maxDraws: 12,
  },
].filter((t) => !onlyTarget || t.id === onlyTarget)

if (TARGETS.length === 0) {
  throw new Error(`Unknown --only target "${onlyTarget}". Expected reykjavik or hofn.`)
}

const temp = mkdtempSync(join(tmpdir(), 'iceland-stations-'))
try {
  const texDir = join(temp, 'textures')
  execFileSync('python3', [join(import.meta.dirname, 'generate-iceland-textures.py'), texDir], { stdio: 'inherit' })

  await MeshoptEncoder.ready
  await MeshoptDecoder.ready
  const io = new NodeIO()
    .registerExtensions([...ALL_EXTENSIONS])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

  for (const target of TARGETS) {
    const rawGlb = join(temp, `${target.id}_raw.glb`)
    const blenderArgs = [
      '-b', '-t', '3', '--factory-startup', '--python-exit-code', '1',
      '-P', join(import.meta.dirname, target.script),
      '--', rawGlb, texDir,
    ]
    if (previewDir) blenderArgs.push(previewDir)
    execFileSync(blenderBin, blenderArgs, { stdio: 'inherit' })

    const doc = await io.read(rawGlb)
    doc.createExtension(EXTTextureWebP).setRequired(true)

    // Convert every embedded PBR texture (albedo, metallic-roughness, normal, signage atlas) to compact WebP
    let totalTexBytes = 0
    for (const tex of doc.getRoot().listTextures()) {
      const imgBuf = tex.getImage()
      if (!imgBuf) continue
      const name = (tex.getName() || '').toLowerCase()
      const isNormal = name.includes('normal')
      const isMr = name.includes('_mr')
      const quality = isNormal ? 82 : isMr ? 72 : 76
      const webp = await sharp(Buffer.from(imgBuf))
        .webp({ quality, effort: 6, smartSubsample: true })
        .toBuffer()
      tex.setMimeType('image/webp').setImage(webp)
      totalTexBytes += webp.length
    }

    // Preserve painted vertex colors in COLOR_0 and strip unused UVs only on untextured materials
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        const painted = prim.getAttribute('COLOR_1')
        if (painted) prim.setAttribute('COLOR_0', painted).setAttribute('COLOR_1', null)
        const mat = prim.getMaterial()
        const hasTex = Boolean(
          mat && (
            mat.getBaseColorTexture() ||
            mat.getMetallicRoughnessTexture() ||
            mat.getNormalTexture() ||
            mat.getEmissiveTexture()
          )
        )
        if (!hasTex && prim.getAttribute('TEXCOORD_0')) {
          prim.setAttribute('TEXCOORD_0', null)
        }
      }
    }

    // Ensure heated glow material exports clean warm emissive factor for Three.js WebGPU
    for (const mat of doc.getRoot().listMaterials()) {
      if (mat.getName() === 'HeatedInteriorGlow') {
        mat.setEmissiveFactor([1.0, 0.72, 0.36])
      } else if (mat.getName() === 'TripleGlazing') {
        mat.setDoubleSided(true)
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
    writeFileSync(target.outGlb, buf)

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
    const gz = gzipSync(buf, { level: 6 }).length
    console.log(
      `[iceland-station:${target.id}] ${target.outGlb}: ${(buf.length / 1024).toFixed(1)} KB raw / ${(gz / 1024).toFixed(1)} KB gzip | ${tris} tris (max ${target.maxTris}) | ${draws} draws (max ${target.maxDraws}) | ${(gltf.images ?? []).length} WebP images (${(totalTexBytes / 1024).toFixed(1)} KB) | ${sockets.length} sockets`
    )
    if (tris > target.maxTris) throw new Error(`${target.id}: ${tris} tris exceeds cap ${target.maxTris}`)
    if (draws > target.maxDraws) throw new Error(`${target.id}: ${draws} draws exceeds cap ${target.maxDraws}`)
  }

  generateAssetHashesFile(root)
} finally {
  rmSync(temp, { recursive: true, force: true })
}
