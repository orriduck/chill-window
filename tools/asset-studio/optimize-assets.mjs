#!/usr/bin/env node
/**
 * Chill Window 2.0 — Reproducible GLB Optimizer (`optimize-assets.mjs`)
 *
 * Performs:
 *  1. Compresses any embedded PNG/JPEG textures to compact WebP via `cwebp` (`EXT_texture_webp`).
 *  2. Deduplicates accessors/meshes/materials/samplers (`dedup`).
 *  3. Prunes unused data while strictly preserving named animated/cutaway/interactive nodes (`keepLeaves: true`).
 *  4. Applies `meshopt({ level: 'medium' })` (`EXT_meshopt_compression` + `KHR_mesh_quantization`).
 *
 * Usage:
 *   node tools/asset-studio/optimize-assets.mjs --all
 *   node tools/asset-studio/optimize-assets.mjs public/models/train/giruno-power.glb ...
 */

import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions'
import { dedup, meshopt, prune } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { generateAssetHashesFile } from '../../scripts/generate-asset-hashes.mjs'

const __dirname = resolve(fileURLToPath(new URL('.', import.meta.url)))
const ROOT = resolve(__dirname, '../..')
const MODELS_DIR = resolve(ROOT, 'public/models')

function findCwebpBin() {
  for (const cand of ['/opt/homebrew/bin/cwebp', '/usr/local/bin/cwebp', 'cwebp']) {
    const res = spawnSync(cand, ['-version'], { encoding: 'utf8' })
    if (res.status === 0) return cand
  }
  return null
}

const CWEBP_BIN = findCwebpBin()

function encodeWebpBytes(rawImageBytes, quality = 85) {
  if (!CWEBP_BIN) {
    throw new Error('cwebp binary not found; install webp (`brew install webp`).')
  }
  const workDir = mkdtempSync(join(tmpdir(), 'chill-window-webp-'))
  const inPath = join(workDir, 'in.img')
  const outPath = join(workDir, 'out.webp')
  try {
    writeFileSync(inPath, rawImageBytes)
    const res = spawnSync(
      CWEBP_BIN,
      ['-quiet', '-q', String(quality), '-m', '6', inPath, '-o', outPath],
      { encoding: 'utf8' }
    )
    if (res.status !== 0 || !existsSync(outPath)) {
      throw new Error(`cwebp failed: ${res.stderr || res.stdout}`)
    }
    return new Uint8Array(readFileSync(outPath))
  } finally {
    rmSync(workDir, { recursive: true, force: true })
  }
}

function walkGlbFiles(dir) {
  const out = []
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...walkGlbFiles(full))
    } else if (entry.isFile() && entry.name.endsWith('.glb')) {
      out.push(full)
    }
  }
  return out.sort()
}

function classifyTextureIsData(doc, tex) {
  for (const mat of doc.getRoot().listMaterials()) {
    if (
      mat.getNormalTexture() === tex ||
      mat.getMetallicRoughnessTexture() === tex ||
      mat.getOcclusionTexture() === tex
    ) {
      return true
    }
  }
  return false
}

export function injectExternalImageUrisIntoGlb(glbUint8) {
  const buf = Buffer.from(glbUint8)
  if (buf.readUInt32LE(0) !== 0x46546c67 || buf.readUInt32LE(4) !== 2) {
    throw new Error('Invalid GLB header')
  }
  const jsonLen = buf.readUInt32LE(12)
  const jsonType = buf.readUInt32LE(16)
  if (jsonType !== 0x4e4f534a) {
    throw new Error('Expected JSON chunk at offset 12')
  }
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
  const binChunk = buf.subarray(20 + jsonLen)

  let patched = false
  if (Array.isArray(json.images)) {
    for (const img of json.images) {
      const extUri = img?.extras?.externalUri
      if (typeof extUri === 'string' && extUri.length > 0) {
        img.uri = extUri
        delete img.bufferView
        delete img.extras.externalUri
        if (Object.keys(img.extras).length === 0) {
          delete img.extras
        }
        patched = true
      }
    }
  }
  if (!patched) return glbUint8

  const rawJsonBuf = Buffer.from(JSON.stringify(json), 'utf8')
  const paddedLen = (rawJsonBuf.length + 3) & ~3
  const paddedJson = Buffer.alloc(paddedLen, 0x20)
  rawJsonBuf.copy(paddedJson)

  const totalLen = 12 + 8 + paddedLen + binChunk.length
  const out = Buffer.alloc(totalLen)
  out.writeUInt32LE(0x46546c67, 0)
  out.writeUInt32LE(2, 4)
  out.writeUInt32LE(totalLen, 8)
  out.writeUInt32LE(paddedLen, 12)
  out.writeUInt32LE(0x4e4f534a, 16)
  paddedJson.copy(out, 20)
  binChunk.copy(out, 20 + paddedLen)
  return out
}

export async function optimizeGlbFile(filepath, options = {}) {
  const localIo =
    options.io ??
    new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({
        'meshopt.decoder': MeshoptDecoder,
        'meshopt.encoder': MeshoptEncoder
      })

  const beforeBytes = statSync(filepath).size
  const doc = await localIo.read(filepath)

  // Preserve any pre-existing external URI textures (e.g. baked tree GLBs referencing public/textures/foliage/)
  let hasExternalTextures = false
  for (const tex of doc.getRoot().listTextures()) {
    const existingUri = tex.getURI()
    if (existingUri && !tex.getImage()) {
      tex.setExtras({ ...(tex.getExtras() || {}), externalUri: existingUri })
      hasExternalTextures = true
    }
  }

  // Compress embedded textures to WebP if any exist
  const embeddedHashToTex = new Map()
  let hasTextures = false
  for (const tex of [...doc.getRoot().listTextures()]) {
    const imgBytes = tex.getImage()
    if (!imgBytes || imgBytes.byteLength === 0) continue
    hasTextures = true

    const hash = createHash('sha256').update(imgBytes).digest('hex').slice(0, 12)
    const sameTex = embeddedHashToTex.get(hash)
    if (sameTex && sameTex !== tex) {
      for (const mat of doc.getRoot().listMaterials()) {
        if (mat.getBaseColorTexture() === tex) mat.setBaseColorTexture(sameTex)
        if (mat.getNormalTexture() === tex) mat.setNormalTexture(sameTex)
        if (mat.getMetallicRoughnessTexture() === tex) mat.setMetallicRoughnessTexture(sameTex)
        if (mat.getOcclusionTexture() === tex) mat.setOcclusionTexture(sameTex)
        if (mat.getEmissiveTexture() === tex) mat.setEmissiveTexture(sameTex)
      }
      tex.dispose()
      continue
    }

    if (tex.getMimeType() !== 'image/webp' && CWEBP_BIN) {
      const quality = classifyTextureIsData(doc, tex) ? 90 : 84
      const webp = encodeWebpBytes(imgBytes, quality)
      tex.setImage(webp)
      tex.setMimeType('image/webp')
    }
    embeddedHashToTex.set(hash, tex)
  }

  if (hasTextures || hasExternalTextures) {
    doc.createExtension(EXTTextureWebP).setRequired(false)
  }

  await doc.transform(
    dedup({ textures: false }),
    prune({ keepLeaves: true, keepAttributes: true, keepExtras: true }),
    meshopt({ encoder: MeshoptEncoder, level: options.level ?? 'medium' })
  )

  const rawGlb = await localIo.writeBinary(doc)
  const finalGlb = injectExternalImageUrisIntoGlb(rawGlb)
  writeFileSync(filepath, finalGlb)

  return {
    file: relative(MODELS_DIR, filepath),
    beforeBytes,
    afterBytes: finalGlb.byteLength
  }
}

async function main() {
  await MeshoptDecoder.ready
  await MeshoptEncoder.ready

  const args = process.argv.slice(2)
  const targets = args.includes('--all')
    ? walkGlbFiles(MODELS_DIR)
    : args.filter((a) => !a.startsWith('--')).map((a) => resolve(a))

  if (targets.length === 0) {
    console.error('Usage: node tools/asset-studio/optimize-assets.mjs [--all | <file.glb>...]')
    process.exit(1)
  }

  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'meshopt.decoder': MeshoptDecoder,
      'meshopt.encoder': MeshoptEncoder
    })

  let totalBefore = 0
  let totalAfter = 0
  for (const fp of targets) {
    const res = await optimizeGlbFile(fp, { io })
    totalBefore += res.beforeBytes
    totalAfter += res.afterBytes
    const pct = res.beforeBytes > 0 ? (100 * (1 - res.afterBytes / res.beforeBytes)).toFixed(1) : '0.0'
    console.log(
      `  [opt] ${res.file.padEnd(34)} ${(res.beforeBytes / 1024).toFixed(1).padStart(7)} KB -> ${(res.afterBytes / 1024).toFixed(1).padStart(6)} KB (-${pct}%)`
    )
  }

  console.log(
    `\nOptimized ${targets.length} GLBs: ${(totalBefore / 1048576).toFixed(2)} MB -> ${(totalAfter / 1048576).toFixed(2)} MB (-${(100 * (1 - totalAfter / Math.max(1, totalBefore))).toFixed(1)}%)`
  )
  const hashRes = generateAssetHashesFile(ROOT)
  console.log(
    `[asset-hashes] ${hashRes.changed ? 'Updated' : 'Up-to-date'}: src/generated/assetHashes.ts (${hashRes.count} assets hashed)`
  )
}

if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('[optimize-assets ERROR]', err)
    process.exit(1)
  })
}
