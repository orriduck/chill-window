#!/usr/bin/env node
/**
 * Build, bake embedded WebP PBR textures (albedo / roughness / normal + signage atlas),
 * optimize (EXT_meshopt_compression + KHR_mesh_quantization + EXT_texture_webp),
 * and optionally render 4 headless CPU Cycles preview JPEGs for Tórshavn Turf-Roof Station.
 *
 * Usage:
 *   node tools/asset-studio/build-torshavn-station.mjs [--preview <dir>]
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
const blenderBin = process.env.BLENDER_BIN || '/opt/homebrew/bin/blender'
const outGlb = join(root, 'public/models/world/torshavn_station_hero.glb')

const clamp = (x) => Math.max(0, Math.min(1, x))
const edge = (x) => Math.abs(x - Math.round(x))
const smooth = (t) => t * t * (3 - 2 * t)
const mix = (a, b, t) => a + (b - a) * t

function hashNoise(u, v, w, h = w) {
  const x = Math.floor(u * w)
  const y = Math.floor(v * h)
  const sample = (i, j) => {
    const ii = ((i % w) + w) % w
    const jj = ((j % h) + h) % h
    let n = Math.imul(ii + 19, 374761393) + Math.imul(jj + 37, 668265263)
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295
  }
  const fx = smooth(u * w - x)
  const fy = smooth(v * h - y)
  return mix(mix(sample(x, y), sample(x + 1, y), fx), mix(sample(x, y + 1), sample(x + 1, y + 1), fx), fy)
}

function fbm(u, v, baseFreqX, baseFreqY = baseFreqX) {
  return (
    hashNoise(u, v, baseFreqX, baseFreqY) * 0.56 +
    hashNoise(u, v, baseFreqX * 2, baseFreqY * 2) * 0.29 +
    hashNoise(u, v, baseFreqX * 4, baseFreqY * 4) * 0.15
  )
}

/**
 * Generate seamless tileable PBR maps (albedo, metallicRoughness, normal) for authentic Faroese finishes.
 * Returned albedo is near-neutral/textured multiplier so Blender vertex colors control exact local tones.
 */
function sampleSurface(kind, u, v, size) {
  const grit = hashNoise(u, v, size)
  const clouds = fbm(u, v, 5)
  const patch = fbm(u, v, 14)

  switch (kind) {
    case 'tarred_timber': {
      // Vertical Nordic board-and-batten timber with tar sheen and wood grain
      const boards = 6
      const bx = u * boards
      const boardIdx = Math.floor(bx)
      const boardTone = 0.90 + 0.16 * hashNoise(boardIdx / boards, 0.25, boards, 2)
      const groove = clamp(1 - edge(bx) * 26)
      const battenEdge = clamp(1 - Math.abs(((bx % 1) - 0.5)) * 14)
      const grain = Math.sin(2 * Math.PI * (34 * u + 1.4 * fbm(u, v, 4, 2))) * 0.5 + 0.5
      const streak = fbm(u, v, 24, 4)
      const base = clamp(boardTone * (0.86 + 0.12 * grain + 0.08 * streak - 0.34 * groove + 0.05 * battenEdge))
      const rough = clamp(0.64 + 0.16 * (1 - streak) + 0.12 * groove + 0.06 * grit)
      const h = 0.55 * battenEdge - 0.95 * groove + 0.18 * grain + 0.08 * grit
      return [base, base * 0.97, base * 0.93, rough, 0.0, h]
    }
    case 'living_turf': {
      // Rich Faroese living sod: dense wind-swept grass filaments, damp dark moss/peat hollows & dry straw thatch
      const fineA = fbm(u, v, 56, 18)
      const fineB = fbm(u + 0.31, v + 0.47, 22, 64)
      const fineC = fbm(u + 0.67, v + 0.13, 38, 38)
      const clump = fbm(u * 1.0 + 0.19, v * 1.0 + 0.27, 8)
      const tuft = fbm(u * 1.0 + 0.53, v * 1.0 + 0.71, 16)
      const blades = clamp(fineA * 0.42 + fineB * 0.38 + fineC * 0.20)
      const dampMoss = smooth(clamp((1 - clump) * 1.15 + (1 - patch) * 0.45 - 0.52))
      const dryThatch = smooth(clamp(clump * 1.25 + tuft * 0.65 + blades * 0.35 - 1.28))
      const peatHollow = smooth(clamp(1.0 - blades * 1.65 - tuft * 0.45))
      // Rich non-flat albedo: dark mossy peat pockets, textured olive blades, warm golden-straw dry tips
      const r = clamp(0.56 + 0.26 * blades + 0.34 * dryThatch - 0.22 * dampMoss - 0.26 * peatHollow + 0.08 * grit)
      const g = clamp(0.68 + 0.24 * blades + 0.16 * dryThatch - 0.14 * dampMoss - 0.28 * peatHollow + 0.06 * grit)
      const b = clamp(0.42 + 0.14 * blades + 0.04 * dryThatch - 0.16 * dampMoss - 0.20 * peatHollow + 0.05 * grit)
      const rough = clamp(0.82 + 0.14 * dryThatch - 0.12 * dampMoss + 0.08 * (1 - blades) + 0.04 * grit)
      const h = 1.45 * blades + 0.75 * tuft + 0.48 * clump - 0.65 * peatHollow + 0.30 * grit
      return [r, g, b, rough, 0.0, h]
    }
    case 'basalt_stone': {
      // Coursed dark Faroese volcanic basalt & fieldstone blocks with strong per-block tonal breakup & damp weathering
      const rows = 6
      const ry = v * rows
      const rowIdx = Math.floor(ry)
      const stagger = (rowIdx % 2) * 0.48 + 0.18 * hashNoise(rowIdx / rows, 0.5, rows, 2)
      const cols = 4
      const cx = u * cols + stagger
      const colIdx = Math.floor(cx)
      const blockVar = hashNoise(colIdx / cols, rowIdx / rows, cols, rows)
      const blockWarm = hashNoise((colIdx + 3) / cols, (rowIdx + 5) / rows, cols, rows)
      const hJoint = clamp(1 - edge(ry) * 24)
      const vJoint = clamp(1 - edge(cx) * 28)
      const mortar = Math.max(hJoint, vJoint)
      const chip = fbm(u, v, 18)
      const stain = smooth(clamp(fbm(u, v, 6, 3) * 1.15 - 0.45))
      const lichen = smooth(clamp(fbm(u + 0.41, v + 0.23, 28) * 1.45 - 1.05))
      const tone = 0.68 + 0.34 * blockVar + 0.14 * chip - 0.16 * stain + 0.09 * grit
      const r = clamp((tone + 0.05 * (blockWarm - 0.5) + 0.06 * lichen) * (1 - 0.46 * mortar))
      const g = clamp((tone + 0.03 * (blockWarm - 0.5) + 0.10 * lichen) * (1 - 0.46 * mortar))
      const b = clamp((tone - 0.03 * (blockWarm - 0.5) + 0.04 * lichen) * (1 - 0.44 * mortar))
      const rough = clamp(0.74 + 0.18 * mortar + 0.10 * (1 - chip) - 0.14 * stain + 0.05 * grit)
      const h = (0.85 + 0.42 * chip + 0.20 * grit) * (1 - mortar) - 0.85 * mortar
      return [r, g, b, rough, 0.0, h]
    }
    case 'basalt_paving': {
      // Cut Nordic basalt platform flagstones with damp North Atlantic patches
      const n = 4
      const seam = clamp(1 - Math.min(edge(u * n), edge(v * n)) * 44)
      const wet = smooth(clamp(clouds * 1.2 + patch * 0.45 - 0.52))
      const val = clamp(0.90 + 0.08 * grit + 0.05 * patch - 0.16 * wet - 0.34 * seam)
      const rough = clamp(0.80 - 0.42 * wet + 0.08 * grit + 0.12 * seam)
      const h = 0.22 * grit + 0.14 * patch - 0.72 * seam
      return [val, val, val * 1.02, rough, 0.0, h]
    }
    default:
      throw new Error(`Unknown surface kind: ${kind}`)
  }
}

async function generatePbrTextures(dir) {
  const specs = [
    { kind: 'tarred_timber', size: 256, qCol: 76, qMr: 66, qNrm: 78 },
    { kind: 'living_turf', size: 384, qCol: 80, qMr: 68, qNrm: 82 },
    { kind: 'basalt_stone', size: 384, qCol: 78, qMr: 68, qNrm: 80 },
    { kind: 'basalt_paving', size: 256, qCol: 74, qMr: 66, qNrm: 76 },
  ]
  const webpBuffers = new Map()
  const byte = (v) => Math.round(clamp(v) * 255)

  for (const { kind, size, qCol, qMr, qNrm } of specs) {
    const color = Buffer.alloc(size * size * 3)
    const mr = Buffer.alloc(size * size * 3)
    const normal = Buffer.alloc(size * size * 3)
    const height = new Float32Array(size * size)

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x
        const [r, g, b, rough, metal, z] = sampleSurface(kind, (x + 0.5) / size, (y + 0.5) / size, size)
        color.set([byte(r), byte(g), byte(b)], i * 3)
        // glTF 2.0 metallicRoughness: R=unused(255), G=roughness, B=metallic
        mr.set([255, byte(rough), byte(metal)], i * 3)
        height[i] = z
      }
    }

    const at = (x, y) => height[((y + size) % size) * size + ((x + size) % size)]
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (at(x - 1, y) - at(x + 1, y)) * 1.45
        const dy = (at(x, y + 1) - at(x, y - 1)) * 1.45
        const len = Math.hypot(dx, dy, 2.0)
        normal.set(
          [byte(0.5 + (0.5 * dx) / len), byte(0.5 + (0.5 * dy) / len), byte(0.5 + (0.5 * 2.0) / len)],
          (y * size + x) * 3
        )
      }
    }

    const writePair = async (suffix, raw, q) => {
      const pngPath = join(dir, `${kind}_${suffix}.png`)
      await sharp(raw, { raw: { width: size, height: size, channels: 3 } }).png().toFile(pngPath)
      const webp = await sharp(raw, { raw: { width: size, height: size, channels: 3 } })
        .webp({ quality: q, effort: 6, smartSubsample: true })
        .toBuffer()
      webpBuffers.set(`${kind}_${suffix}`, webp)
    }

    await writePair('albedo', color, qCol)
    await writePair('mr', mr, qMr)
    await writePair('normal', normal, qNrm)
  }

  return webpBuffers
}

const temp = mkdtempSync(join(tmpdir(), 'torshavn-station-'))
try {
  const atlasPng = join(temp, 'torshavn_signs.png')
  const rawGlb = join(temp, 'torshavn_raw.glb')

  execFileSync('python3', [join(import.meta.dirname, 'generate-torshavn-atlas.py'), atlasPng], { stdio: 'inherit' })
  const pbrWebp = await generatePbrTextures(temp)

  const blenderArgs = [
    '-b', '-t', '3', '--factory-startup', '--python-exit-code', '1',
    '-P', join(import.meta.dirname, 'blender/torshavn_station.py'),
    '--', rawGlb, temp,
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

  const atlasWebp = await sharp(atlasPng).webp({ quality: 72, effort: 6, smartSubsample: true }).toBuffer()

  // Replace every embedded PNG texture with compact pre-encoded WebP (preserving PBR albedo/MR/normal & signage atlas)
  let totalTexBytes = 0
  for (const tex of doc.getRoot().listTextures()) {
    const name = tex.getName() || ''
    if (/torshavn_signs/i.test(name)) {
      tex.setMimeType('image/webp').setImage(atlasWebp)
      totalTexBytes += atlasWebp.length
      continue
    }
    let matched = false
    for (const [key, buf] of pbrWebp.entries()) {
      if (name.includes(key)) {
        tex.setMimeType('image/webp').setImage(buf)
        totalTexBytes += buf.length
        matched = true
        break
      }
    }
    if (!matched) {
      const img = tex.getImage()
      if (img) {
        const enc = await sharp(Buffer.from(img)).webp({ quality: 74, effort: 6, smartSubsample: true }).toBuffer()
        tex.setMimeType('image/webp').setImage(enc)
        totalTexBytes += enc.length
      }
    }
  }

  for (const mesh of doc.getRoot().listMeshes()) {
    const keepUv = /Timber|Turf|Basalt|Platform|Signage/i.test(mesh.getName() || '')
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
  const gzBytes = gzipSync(buf, { level: 6 }).length
  console.log(
    `[torshavn-station] Optimized ${outGlb}: ${buf.length} B (${(buf.length / 1024).toFixed(1)} KB raw / ${(gzBytes / 1024).toFixed(1)} KB gzip) | ${tris} tris | ${draws} draws | ${sockets.length} sockets | ${(gltf.images ?? []).length} WebP images (${(totalTexBytes / 1024).toFixed(1)} KB)`
  )
} finally {
  rmSync(temp, { recursive: true, force: true })
}
