#!/usr/bin/env node
/**
 * Chill Window 2.0 — Shared High-Resolution Seamless WebP PBR Material Library Generator
 * (`tools/asset-studio/build-pbr-library.mjs` -> `public/textures/pbr/*.webp`)
 *
 * Pure deterministic Node.js + zlib PNG + cwebp (`q=86` albedo, `q=92` normal & roughness).
 * Every noise field is strictly toroidal/periodic so all 11 material families tile seamlessly
 * with zero UV seams, crisp Sobel OpenGL tangent-space normals, and baked cavity AO.
 */

import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '../..')
const OUT_DIR = resolve(ROOT, 'public/textures/pbr')

// ---------------------------------------------------------------------------
// Minimal Pure-Node PNG Encoder (RGB 24-bit) -> cwebp
// ---------------------------------------------------------------------------
const CRC_TABLE = new Uint32Array(256)
for (let n = 0; n < 256; n++) {
  let c = n
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  CRC_TABLE[n] = c >>> 0
}

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

function encodeRgbPng(width, height, rgb) {
  const stride = width * 3 + 1
  const raw = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++) {
    const rowOff = y * stride
    raw[rowOff] = 0 // Filter type 0 (None)
    const srcOff = y * width * 3
    for (let i = 0; i < width * 3; i++) {
      raw[rowOff + 1 + i] = rgb[srcOff + i]
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // color type: Truecolor RGB
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  const idat = deflateSync(raw, { level: 3 })
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

function writeWebp(outPath, width, height, rgb, quality) {
  const tmpPng = join(tmpdir(), `cw_pbr_${process.pid}_${Math.random().toString(36).slice(2)}.png`)
  try {
    writeFileSync(tmpPng, encodeRgbPng(width, height, rgb))
    const res = spawnSync('cwebp', ['-quiet', '-q', String(quality), '-m', '6', tmpPng, '-o', outPath], {
      encoding: 'utf8'
    })
    if (res.status !== 0) {
      throw new Error(`cwebp failed for ${outPath}: ${res.stderr || res.stdout}`)
    }
  } finally {
    rmSync(tmpPng, { force: true })
  }
}

// ---------------------------------------------------------------------------
// Seamless Periodic 2D Noise Primitives (Strict Toroidal Wrapping!)
// ---------------------------------------------------------------------------
function hashInt2(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10)
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

function periodicValue2D(u, v, px, py, seed) {
  const fx = u * px
  const fy = v * py
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const tx = fade(fx - x0)
  const ty = fade(fy - y0)

  const ix0 = ((x0 % px) + px) % px
  const iy0 = ((y0 % py) + py) % py
  const ix1 = (ix0 + 1) % px
  const iy1 = (iy0 + 1) % py

  const v00 = hashInt2(ix0, iy0, seed)
  const v10 = hashInt2(ix1, iy0, seed)
  const v01 = hashInt2(ix0, iy1, seed)
  const v11 = hashInt2(ix1, iy1, seed)
  return lerp(lerp(v00, v10, tx), lerp(v01, v11, tx), ty)
}

function periodicFbm(u, v, basePx, basePy, octaves, seed, lacunarity = 2, gain = 0.5) {
  let sum = 0
  let amp = 0.5
  let norm = 0
  let px = basePx
  let py = basePy
  for (let o = 0; o < octaves; o++) {
    sum += periodicValue2D(u, v, px, py, seed + o * 97) * amp
    norm += amp
    px = Math.max(2, Math.round(px * lacunarity))
    py = Math.max(2, Math.round(py * lacunarity))
    amp *= gain
  }
  return sum / Math.max(1e-6, norm)
}

function periodicRidged(u, v, basePx, basePy, octaves, seed) {
  let sum = 0
  let amp = 0.5
  let norm = 0
  let px = basePx
  let py = basePy
  for (let o = 0; o < octaves; o++) {
    const n = periodicValue2D(u, v, px, py, seed + o * 131) * 2 - 1
    const r = 1.0 - Math.abs(n)
    sum += r * r * amp
    norm += amp
    px *= 2
    py *= 2
    amp *= 0.5
  }
  return sum / Math.max(1e-6, norm)
}

function periodicWorley(u, v, cellsX, cellsY, seed) {
  const fx = u * cellsX
  const fy = v * cellsY
  const cx = Math.floor(fx)
  const cy = Math.floor(fy)
  let d1 = 99
  let d2 = 99
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const nx = cx + ox
      const ny = cy + oy
      const wx = ((nx % cellsX) + cellsX) % cellsX
      const wy = ((ny % cellsY) + cellsY) % cellsY
      const px = nx + 0.15 + hashInt2(wx, wy, seed) * 0.7
      const py = ny + 0.15 + hashInt2(wx, wy, seed + 53) * 0.7
      const dx = px - fx
      const dy = py - fy
      const d = Math.hypot(dx, dy)
      if (d < d1) {
        d2 = d1
        d1 = d
      } else if (d < d2) {
        d2 = d
      }
    }
  }
  return { d1, edge: clamp(d2 - d1, 0, 1) }
}

/**
 * 3x3 Sobel wrap-around tangent-space normal map baker (OpenGL +X right, +Y up, +Z out).
 */
function bakeNormalRgb(height, size, strength) {
  const rgb = new Uint8Array(size * size * 3)
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size
    const yp = (y + 1) % size
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size
      const xp = (x + 1) % size

      const tl = height[ym * size + xm]
      const tc = height[ym * size + x]
      const tr = height[ym * size + xp]
      const ml = height[y * size + xm]
      const mr = height[y * size + xp]
      const bl = height[yp * size + xm]
      const bc = height[yp * size + x]
      const br = height[yp * size + xp]

      const dX = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * 0.25 * strength
      const dY = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * 0.25 * strength
      // Tangent-space OpenGL normal: (-dX, +dY, +1) because image Y grows downward while UV.y grows upward
      const nx = -dX
      const ny = dY
      const nz = 1.0
      const invLen = 1.0 / Math.hypot(nx, ny, nz)

      const off = (y * size + x) * 3
      rgb[off] = clamp(Math.round((nx * invLen * 0.5 + 0.5) * 255), 0, 255)
      rgb[off + 1] = clamp(Math.round((ny * invLen * 0.5 + 0.5) * 255), 0, 255)
      rgb[off + 2] = clamp(Math.round((nz * invLen * 0.5 + 0.5) * 255), 0, 255)
    }
  }
  return rgb
}

function bakeRoughnessRgb(rough, size) {
  const rgb = new Uint8Array(size * size * 3)
  for (let i = 0; i < size * size; i++) {
    const v = clamp(Math.round(rough[i] * 255), 0, 255)
    rgb[i * 3] = v
    rgb[i * 3 + 1] = v
    rgb[i * 3 + 2] = v
  }
  return rgb
}

function setRgb(rgb, idx, r, g, b) {
  rgb[idx] = clamp(Math.round(r * 255), 0, 255)
  rgb[idx + 1] = clamp(Math.round(g * 255), 0, 255)
  rgb[idx + 2] = clamp(Math.round(b * 255), 0, 255)
}

// ---------------------------------------------------------------------------
// 11 Canonical Seamless PBR Material Family Generators
// ---------------------------------------------------------------------------

/** 1. Pale Scandinavian Quarter-Sawn Oak Planks & Slats (neutral-warm for crisp live theme tinting) */
function genScandiOak(size) {
  const albedo = new Uint8Array(size * size * 3)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const planks = 6

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const pIdx = Math.floor(u * planks)
      const localU = (u * planks) % 1
      const plankSeed = 101 + pIdx * 37
      const plankTone = 0.92 + hashInt2(pIdx, 0, 777) * 0.14

      // Crisp micro-bevel plank groove + subtle cavity AO
      const edgeDist = Math.min(localU, 1.0 - localU)
      const bevel = smoothstep(0.012, 0.055, edgeDist)
      const grooveAo = 0.62 + 0.38 * bevel

      // Quarter-sawn longitudinal wood fibers + soft cathedral growth rings
      const warp = periodicFbm(u + pIdx * 0.17, v, 4, 4, 3, plankSeed) * 0.16
      const ringCoord = (localU * 2.6 + warp * 4.5 + Math.sin(v * Math.PI * 2 + pIdx) * 0.18) * Math.PI * 2
      const rings = Math.sin(ringCoord) * 0.5 + 0.5
      const cathedral = Math.pow(rings, 0.72)
      const fineFibers = periodicFbm(u, v, 48, 8, 3, plankSeed + 19)
      const pores = smoothstep(0.68, 0.92, periodicValue2D(u, v, 96, 16, plankSeed + 51))

      const grain = cathedral * 0.56 + fineFibers * 0.44
      const lum = (0.76 + grain * 0.22 - pores * 0.08) * plankTone * grooveAo
      // Warm quarter-sawn pale oak tint (high value so theme tint multipliers remain luminous)
      setRgb(albedo, (y * size + x) * 3, lum * 1.02, lum * 0.96, lum * 0.87)

      height[y * size + x] = bevel * (0.62 + grain * 0.30 - pores * 0.14)
      rough[y * size + x] = clamp(0.42 + (1.0 - grain) * 0.14 + (1.0 - bevel) * 0.22 + pores * 0.10, 0.42, 0.74)
    }
  }
  return { albedo, normal: bakeNormalRgb(height, size, 2.4), roughness: bakeRoughnessRgb(rough, size) }
}

/** 2. Smoked Walnut & Japanese Cedar Architectural Timber Slats */
function genSmokedWalnut(size) {
  const albedo = new Uint8Array(size * size * 3)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const slats = 8

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const sIdx = Math.floor(u * slats)
      const localU = (u * slats) % 1
      const slatSeed = 211 + sIdx * 43
      const slatTone = 0.86 + hashInt2(sIdx, 1, 911) * 0.24

      const edgeDist = Math.min(localU, 1.0 - localU)
      const groove = smoothstep(0.025, 0.09, edgeDist)
      const ao = 0.46 + 0.54 * groove

      const warp = periodicFbm(u, v, 4, 4, 3, slatSeed) * 0.22
      const rings = Math.sin((localU * 3.2 + warp * 5.2) * Math.PI * 2) * 0.5 + 0.5
      const fibers = periodicFbm(u, v, 56, 8, 3, slatSeed + 23)
      const grain = Math.pow(rings, 0.85) * 0.62 + fibers * 0.38

      const r = (0.48 + grain * 0.28) * slatTone * ao
      const g = (0.33 + grain * 0.21) * slatTone * ao
      const b = (0.21 + grain * 0.14) * slatTone * ao
      setRgb(albedo, (y * size + x) * 3, r, g, b)

      height[y * size + x] = groove * (0.58 + grain * 0.36)
      rough[y * size + x] = clamp(0.36 + (1.0 - grain) * 0.18 + (1.0 - groove) * 0.28, 0.36, 0.78)
    }
  }
  return { albedo, normal: bakeNormalRgb(height, size, 3.2), roughness: bakeRoughnessRgb(rough, size) }
}

/** 3. Woven Nordic Wool Felt & Heavy Linen Upholstery (kills flat CG plastic!) */
function genWoolFelt(size) {
  const albedo = new Uint8Array(size * size * 3)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      // Fine 2x2 diagonal Nordic herringbone/twill weave + organic melange fuzz
      const wx = u * 96
      const wy = v * 96
      const warp = Math.sin(wx * Math.PI * 2) * 0.5 + 0.5
      const weft = Math.sin(wy * Math.PI * 2) * 0.5 + 0.5
      const twillPhase = ((Math.floor(wx) + Math.floor(wy)) & 3) < 2 ? 1.0 : 0.0
      const weave = lerp(weft, warp, twillPhase)

      const melange = periodicFbm(u, v, 16, 16, 4, 307)
      const microFuzz = periodicValue2D(u, v, 128, 128, 353)
      const val = 0.78 + weave * 0.13 + (melange - 0.5) * 0.14 + (microFuzz - 0.5) * 0.07

      setRgb(albedo, (y * size + x) * 3, val * 1.0, val * 0.99, val * 0.97)
      height[y * size + x] = weave * 0.65 + melange * 0.20 + microFuzz * 0.15
      rough[y * size + x] = clamp(0.78 + (1.0 - weave) * 0.10 + (melange - 0.5) * 0.08, 0.78, 0.93)
    }
  }
  return { albedo, normal: bakeNormalRgb(height, size, 1.9), roughness: bakeRoughnessRgb(rough, size) }
}

/** 4. Fine Directional Brushed Anodized Aluminum / Titanium / Steel */
function genBrushedMetal(size) {
  const albedo = new Uint8Array(size * size * 3)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      // Anisotropic horizontal hairline brush streaks (low freq X, high freq Y)
      const streakA = periodicFbm(u, v, 4, 96, 3, 409)
      const streakB = periodicValue2D(u, v, 8, 192, 433)
      const macroSheen = periodicFbm(u, v, 4, 4, 3, 461)

      const brush = streakA * 0.65 + streakB * 0.35
      const val = 0.80 + (brush - 0.5) * 0.16 + (macroSheen - 0.5) * 0.08
      setRgb(albedo, (y * size + x) * 3, val * 0.97, val * 0.99, val * 1.02)

      height[y * size + x] = 0.5 + (brush - 0.5) * 0.38
      rough[y * size + x] = clamp(0.24 + (1.0 - brush) * 0.14 + (macroSheen - 0.5) * 0.06, 0.24, 0.42)
    }
  }
  return { albedo, normal: bakeNormalRgb(height, size, 1.45), roughness: bakeRoughnessRgb(rough, size) }
}

/** 5. Satin Architectural Train Hull Paint (faint vertical panel seams + subtle micro-coat texture) */
function genSatinTrainPaint(size) {
  const albedo = new Uint8Array(size * size * 3)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const panels = 2

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const localU = (u * panels) % 1
      const seamDist = Math.min(localU, 1.0 - localU)
      const panelSeam = smoothstep(0.005, 0.016, seamDist)
      const horizSeam = smoothstep(0.004, 0.012, Math.min(v, 1.0 - v))
      const seam = Math.min(panelSeam, 0.35 + 0.65 * horizSeam)

      // Subtle architectural satin orange-peel + faint rain-streak patina
      const orangePeel = periodicFbm(u, v, 32, 32, 3, 503)
      const sheenCloud = periodicFbm(u, v, 6, 6, 3, 521)
      const val = (0.86 + (sheenCloud - 0.5) * 0.08 + (orangePeel - 0.5) * 0.04) * (0.76 + 0.24 * seam)

      setRgb(albedo, (y * size + x) * 3, val * 0.98, val * 0.99, val * 1.01)
      height[y * size + x] = seam * (0.68 + (orangePeel - 0.5) * 0.12)
      rough[y * size + x] = clamp(0.23 + (1.0 - sheenCloud) * 0.09 + (1.0 - seam) * 0.34, 0.22, 0.58)
    }
  }
  return { albedo, normal: bakeNormalRgb(height, size, 1.8), roughness: bakeRoughnessRgb(rough, size) }
}

/** 6. Weathered European & Alpine Ashlar Stone Masonry (1024px crisp recessed mortar + dressed faces) */
function genAshlarStone(size) {
  const albedo = new Uint8Array(size * size * 3)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const rows = 8
  const cols = 4

  for (let y = 0; y < size; y++) {
    const v = y / size
    const rowF = v * rows
    const r = Math.floor(rowF)
    const ly = rowF - r
    const rowShift = (r % 2) * 0.5 + (hashInt2(0, r, 601) - 0.5) * 0.14

    for (let x = 0; x < size; x++) {
      const u = x / size
      const colF = (u * cols + rowShift + cols) % cols
      const c = Math.floor(colF)
      const lx = colF - c

      const blockSeed = 613 + r * 31 + c * 7
      const blockTone = 0.78 + hashInt2(c, r, 641) * 0.30
      const warmBias = (hashInt2(c, r, 659) - 0.45) * 0.08
      const blockHeightBias = 0.72 + hashInt2(c, r, 673) * 0.22

      // Organic weathered mortar bevel with slight jitter
      const edgeNoise = (periodicFbm(u, v, 24, 24, 2, 683) - 0.5) * 0.025
      const ex = Math.min(lx, 1.0 - lx) + edgeNoise * 0.5
      const ey = Math.min(ly, 1.0 - ly) + edgeNoise
      const mortarMask = Math.min(smoothstep(0.018, 0.052, ex), smoothstep(0.032, 0.088, ey))

      // Chisel-dressed stone surface relief + mineral speckles + faint moss in mortar joints
      const chisel = periodicFbm(u, v, 16, 16, 4, 701)
      const microPits = periodicRidged(u, v, 32, 32, 3, 719)
      const mossPatch = smoothstep(0.60, 0.88, periodicFbm(u, v, 6, 6, 3, 733)) * (1.0 - mortarMask * 0.72)

      const blockBase = (0.58 + chisel * 0.24 - (1.0 - microPits) * 0.10) * blockTone
      const mortarBase = 0.28 + chisel * 0.10
      const lum = lerp(mortarBase, blockBase, mortarMask)

      let sr = lum * (1.01 + warmBias)
      let sg = lum * (1.00 + warmBias * 0.45)
      let sb = lum * (1.03 - warmBias * 0.35)
      // Subtle moss/lichen weathering tucked into joints
      sr = lerp(sr, 0.26, mossPatch * 0.48)
      sg = lerp(sg, 0.36, mossPatch * 0.48)
      sb = lerp(sb, 0.24, mossPatch * 0.48)

      setRgb(albedo, (y * size + x) * 3, sr, sg, sb)
      height[y * size + x] = lerp(0.14, blockHeightBias * (0.76 + chisel * 0.18 + microPits * 0.08), mortarMask)
      rough[y * size + x] = clamp(lerp(0.92, 0.58 + (1.0 - chisel) * 0.24, mortarMask), 0.56, 0.94)
    }
  }
  return { albedo, normal: bakeNormalRgb(height, size, 4.4), roughness: bakeRoughnessRgb(rough, size) }
}

/** 7. Architectural Board-Formed Concrete & Limestone Facade (1024px) */
function genArchConcrete(size) {
  const albedo = new Uint8Array(size * size * 3)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const courses = 6

  for (let y = 0; y < size; y++) {
    const v = y / size
    const cF = v * courses
    const courseIdx = Math.floor(cF)
    const lv = cF - courseIdx

    for (let x = 0; x < size; x++) {
      const u = x / size
      const panelU = (u * 2) % 1
      const hJoint = smoothstep(0.010, 0.032, Math.min(lv, 1.0 - lv))
      const vJoint = smoothstep(0.006, 0.018, Math.min(panelU, 1.0 - panelU))
      const joint = Math.min(hJoint, vJoint)

      // Subtle architectural tie-cone holes centered along formwork bands
      const tieDist = Math.hypot((panelU - 0.5) * 1.0, (lv - 0.5) / courses * 2.0)
      const tieHole = smoothstep(0.016, 0.028, tieDist)

      // Formwork wood-imprint grain + subtle mineral pores + vertical rain weathering streaks
      const formwork = periodicFbm(u, v, 8, 48, 3, 809)
      const mineral = periodicFbm(u, v, 24, 24, 4, 823)
      const streak = periodicFbm(u, v, 18, 3, 3, 839)
      const rainWash = smoothstep(0.45, 0.85, streak) * (1.0 - lv) * 0.14
      const courseTone = 0.93 + hashInt2(courseIdx, 0, 853) * 0.12

      const base = (0.72 + (mineral - 0.5) * 0.14 + (formwork - 0.5) * 0.08 - rainWash) * courseTone
      const ao = (0.64 + 0.36 * joint) * (0.58 + 0.42 * tieHole)
      const lum = base * ao

      setRgb(albedo, (y * size + x) * 3, lum * 1.02, lum * 1.00, lum * 0.97)
      height[y * size + x] = joint * tieHole * (0.68 + formwork * 0.16 + mineral * 0.14)
      rough[y * size + x] = clamp(0.62 + (1.0 - mineral) * 0.22 + (1.0 - joint) * 0.14, 0.60, 0.92)
    }
  }
  return { albedo, normal: bakeNormalRgb(height, size, 3.0), roughness: bakeRoughnessRgb(rough, size) }
}

/** 8. Weathered Grooved Nordic Platform Timber & Damp-Reflective Deck (1024px) */
function genPlatformDeck(size) {
  const albedo = new Uint8Array(size * size * 3)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const planks = 10

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const pIdx = Math.floor(u * planks)
      const lu = (u * planks) % 1
      const pSeed = 907 + pIdx * 29
      const plankTone = 0.80 + hashInt2(pIdx, 2, 929) * 0.34

      // Deep grooved deck seam + anti-slip micro-fluting
      const edge = Math.min(lu, 1.0 - lu)
      const seam = smoothstep(0.025, 0.085, edge)
      const buttShift = hashInt2(pIdx, 5, 941)
      const buttV = (v + buttShift) % 1
      const buttSeam = smoothstep(0.005, 0.015, Math.min(buttV, 1.0 - buttV))
      const groove = Math.min(seam, buttSeam)

      const grain = periodicFbm(u, v, 64, 6, 4, pSeed)
      const knot = periodicFbm(u, v, 10, 10, 3, pSeed + 17)
      // Realistic damp/worn foot-traffic gloss patches vs dry rough timber grain (0.22..0.72)
      const dampPatch = smoothstep(0.42, 0.74, periodicFbm(u, v, 4, 4, 3, 971))

      const ao = 0.34 + 0.66 * groove
      const baseLum = (0.52 + grain * 0.26 + (knot - 0.5) * 0.14) * plankTone * ao
      const dampDark = lerp(1.0, 0.72, dampPatch)
      setRgb(albedo, (y * size + x) * 3, baseLum * 1.12 * dampDark, baseLum * 0.86 * dampDark, baseLum * 0.65 * dampDark)

      height[y * size + x] = groove * (0.64 + grain * 0.26 + knot * 0.08)
      rough[y * size + x] = clamp(lerp(0.72 - grain * 0.14, 0.22 + grain * 0.12, dampPatch) + (1.0 - groove) * 0.26, 0.22, 0.94)
    }
  }
  return { albedo, normal: bakeNormalRgb(height, size, 4.0), roughness: bakeRoughnessRgb(rough, size) }
}

/** 9. Fractured Stratified Alpine Cliff Granite (1024px — bound triplanar in Concentric Terrain TSL!) */
function genAlpineGranite(size) {
  const albedo = new Uint8Array(size * size * 3)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      // Domain-warped stratified bedding planes + Worley angular rock fractures
      const wU = u + (periodicFbm(u, v, 4, 4, 3, 1009) - 0.5) * 0.16
      const wV = v + (periodicFbm(u, v, 4, 4, 3, 1021) - 0.5) * 0.12

      const strata = Math.sin((wV * 10.0 + periodicFbm(wU, wV, 6, 12, 3, 1033) * 1.8) * Math.PI * 2) * 0.5 + 0.5
      const worleyA = periodicWorley(u, v, 8, 8, 1049)
      const worleyB = periodicWorley(u, v, 16, 16, 1061)
      const crackA = smoothstep(0.015, 0.095, worleyA.edge)
      const crackB = smoothstep(0.02, 0.12, worleyB.edge)
      const crackMask = crackA * (0.55 + 0.45 * crackB)

      const ridged = periodicRidged(u, v, 8, 8, 4, 1087)
      const grit = periodicFbm(u, v, 32, 32, 3, 1097)

      const h = clamp(crackMask * (0.42 + strata * 0.26 + ridged * 0.24 + grit * 0.08), 0, 1)
      const shade = (0.34 + h * 0.46 + (strata - 0.5) * 0.10) * (0.45 + 0.55 * crackMask)

      setRgb(albedo, (y * size + x) * 3, shade * 0.94, shade * 0.98, shade * 1.06)
      height[y * size + x] = h
      rough[y * size + x] = clamp(0.64 + (1.0 - ridged) * 0.22 + (1.0 - crackMask) * 0.14, 0.62, 0.96)
    }
  }
  return { albedo, normal: bakeNormalRgb(height, size, 5.2), roughness: bakeRoughnessRgb(rough, size) }
}

/** 10. Wind-Sculpted Snow Sastrugi Micro-Normal & Crystal Sparkle Roughness */
function genSnowSastrugi(size) {
  const albedo = new Uint8Array(size * size * 3)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      // Wind-carved directional sastrugi drifts + fine powder micro-granules
      const warp = periodicFbm(u, v, 4, 4, 3, 1103) * 0.25
      const drift = Math.sin(((u * 3 + v * 1) + warp * 2.2) * Math.PI * 2) * 0.5 + 0.5
      const sastrugi = Math.pow(drift, 1.35) * 0.55 + periodicFbm(u, v, 6, 12, 4, 1117) * 0.45
      const powder = periodicValue2D(u, v, 128, 128, 1129)
      const sparkle = hashInt2(x, y, 1151) > 0.988 ? 1.0 : 0.0

      const lum = 0.89 + sastrugi * 0.09 + (powder - 0.5) * 0.03 + sparkle * 0.04
      setRgb(albedo, (y * size + x) * 3, lum * 0.98, lum * 0.995, Math.min(1.0, lum * 1.02))
      height[y * size + x] = sastrugi * 0.82 + powder * 0.18
      rough[y * size + x] = sparkle > 0.5 ? 0.10 : clamp(0.58 + (1.0 - sastrugi) * 0.22 + (powder - 0.5) * 0.08, 0.50, 0.84)
    }
  }
  return { albedo, normal: bakeNormalRgb(height, size, 2.2), roughness: bakeRoughnessRgb(rough, size) }
}

/** 11. Boreal Forest Duff, Moss, Leaf-Litter & Crushed Gravel Ballast Micro-Detail */
function genForestDuff(size) {
  const albedo = new Uint8Array(size * size * 3)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const pebbleA = periodicWorley(u, v, 24, 24, 1201)
      const pebbleB = periodicWorley(u, v, 48, 48, 1213)
      const humus = periodicFbm(u, v, 12, 12, 4, 1229)
      const needles = periodicFbm(u, v, 48, 48, 3, 1249)

      const grain = clamp((1.0 - pebbleA.d1) * 0.45 + (1.0 - pebbleB.d1) * 0.30 + needles * 0.25, 0, 1)
      const h = clamp(grain * 0.72 + humus * 0.28, 0, 1)

      // Neutral-warm high-contrast organic detail so terrain TSL biome colors & gravel ballast tint cleanly!
      const lum = 0.56 + h * 0.42 - (1.0 - smoothstep(0.02, 0.14, pebbleA.edge)) * 0.16
      setRgb(albedo, (y * size + x) * 3, lum * 1.01, lum * 0.99, lum * 0.94)
      height[y * size + x] = h
      rough[y * size + x] = clamp(0.72 + (1.0 - h) * 0.22, 0.68, 0.96)
    }
  }
  return { albedo, normal: bakeNormalRgb(height, size, 3.6), roughness: bakeRoughnessRgb(rough, size) }
}

const FAMILIES = [
  { id: 'scandi-oak', size: 512, gen: genScandiOak },
  { id: 'smoked-walnut', size: 512, gen: genSmokedWalnut },
  { id: 'wool-felt', size: 512, gen: genWoolFelt },
  { id: 'brushed-metal', size: 512, gen: genBrushedMetal },
  { id: 'satin-train-paint', size: 512, gen: genSatinTrainPaint },
  { id: 'ashlar-stone', size: 1024, gen: genAshlarStone },
  { id: 'arch-concrete', size: 1024, gen: genArchConcrete },
  { id: 'platform-deck', size: 1024, gen: genPlatformDeck },
  { id: 'alpine-granite', size: 1024, gen: genAlpineGranite },
  { id: 'snow-sastrugi', size: 512, gen: genSnowSastrugi },
  { id: 'forest-duff', size: 512, gen: genForestDuff }
]

export function buildPbrLibrary() {
  mkdirSync(OUT_DIR, { recursive: true })
  const t0 = Date.now()
  let totalBytes = 0
  let fileCount = 0

  console.log(`\n==> Generating ${FAMILIES.length} shared tileable WebP PBR material families -> public/textures/pbr/`)
  for (const fam of FAMILIES) {
    const maps = fam.gen(fam.size)
    const specs = [
      ['albedo', maps.albedo, 86],
      ['normal', maps.normal, 92],
      ['roughness', maps.roughness, 92]
    ]
    let famBytes = 0
    for (const [suffix, buf, q] of specs) {
      const outPath = join(OUT_DIR, `${fam.id}_${suffix}.webp`)
      writeWebp(outPath, fam.size, fam.size, buf, q)
      const sz = statSync(outPath).size
      famBytes += sz
      totalBytes += sz
      fileCount++
    }
    console.log(
      `  [pbr] ${fam.id.padEnd(20)} ${String(fam.size).padStart(4)}px | ${(famBytes / 1024).toFixed(1).padStart(6)} KB (albedo+normal+roughness)`
    )
  }

  const elapsedSec = ((Date.now() - t0) / 1000).toFixed(2)
  console.log(
    `PBR Library complete: ${fileCount} WebP maps totaling ${(totalBytes / (1024 * 1024)).toFixed(2)} MB in ${elapsedSec}s`
  )
  return { fileCount, totalBytes }
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === `file://${resolve(process.argv[1])}`

if (isDirectRun) {
  buildPbrLibrary()
}
