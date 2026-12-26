#!/usr/bin/env node
/**
 * Chill Window 2.0 — KTX2 Texture Encoder (`public/textures/{pbr,foliage,horizons}/*.ktx2`)
 *
 * Encodes PNG/WebP source textures into GPU-compressed Basis Universal KTX2 textures with
 * full baked mipmap chains (`--genmipmap`, top-down rows matching Three.js `flipY = false`):
 *   - High-detail close-up interior normal maps (`kvadrat-wool`, `sbb-dotted-fabric`,
 *     `perforated-ceiling`, `scandi-oak`, `smoked-walnut`): linear UASTC q=2 + RDO 2.5 + Zstd 19.
 *   - Alpha-cutout foliage albedos (`foliage_*_albedo`): sRGB UASTC q=2 + RDO 2.0 + Zstd 19.
 *   - Other normal maps: linear ETC1S clevel=3 qlevel=255 (matches `public/textures/ground/*_normal.ktx2`).
 *   - Roughness maps: linear ETC1S clevel=3 qlevel=160 (45+ dB PSNR on scalar roughness).
 *   - Opaque albedo maps: sRGB ETC1S clevel=3 qlevel=180 (39–41 dB PSNR).
 *   - Horizon panorama bands (`2048x512`): sRGB ETC1S clevel=3 qlevel=220 (fits `check-regions` caps).
 *
 * Usage:
 *   TOKTX=/path/to/toktx node tools/asset-studio/encode-ktx2.mjs [dir-or-file ...]
 *   (defaults to converting any `.webp` under `public/textures/{pbr,foliage,horizons}`)
 */

import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { tmpdir } from 'node:os'

const ROOT = resolve(dirname(new URL(import.meta.url).pathname), '../..')
const TEX_ROOT = join(ROOT, 'public/textures')

const UASTC_INTERIOR_NORMALS = new Set([
  'kvadrat-wool_normal',
  'sbb-dotted-fabric_normal',
  'perforated-ceiling_normal',
  'scandi-oak_normal',
  'smoked-walnut_normal'
])

const UASTC_FOLIAGE_ALPHA = new Set([
  'foliage_birch_albedo',
  'foliage_conifer_albedo',
  'foliage_maple_albedo'
])

function resolveBinary(envKey, candidates) {
  const fromEnv = process.env[envKey]
  if (fromEnv && existsSync(fromEnv)) return fromEnv
  for (const cand of candidates) {
    try {
      execFileSync(cand, ['--version'], { stdio: 'ignore' })
      return cand
    } catch {
      // try next
    }
  }
  throw new Error(`Could not locate ${envKey} (${candidates.join(', ')})`)
}

function walkWebp(dir) {
  const out = []
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkWebp(full))
    else if (entry.isFile() && entry.name.endsWith('.webp')) out.push(full)
  }
  return out.sort()
}

export function encodingProfileFor(relPath) {
  const parts = relPath.split('/')
  const group = parts[0]
  const stem = basename(relPath).replace(/\.(webp|png|ktx2)$/i, '')

  if (group === 'horizons') {
    return {
      label: 'etc1s-q220-srgb',
      args: ['--t2', '--genmipmap', '--encode', 'etc1s', '--clevel', '3', '--qlevel', '220', '--assign_oetf', 'srgb']
    }
  }
  if (UASTC_INTERIOR_NORMALS.has(stem)) {
    return {
      label: 'uastc-rdo2.5-z19-linear',
      args: ['--t2', '--genmipmap', '--encode', 'uastc', '--uastc_quality', '2', '--uastc_rdo_l', '2.5', '--zcmp', '19', '--assign_oetf', 'linear']
    }
  }
  if (UASTC_FOLIAGE_ALPHA.has(stem)) {
    return {
      label: 'uastc-rdo2.0-z19-srgb',
      args: ['--t2', '--genmipmap', '--encode', 'uastc', '--uastc_quality', '2', '--uastc_rdo_l', '2.0', '--zcmp', '19', '--assign_oetf', 'srgb']
    }
  }
  if (stem.endsWith('_normal')) {
    return {
      label: 'etc1s-q255-linear',
      args: ['--t2', '--genmipmap', '--encode', 'etc1s', '--clevel', '3', '--qlevel', '255', '--assign_oetf', 'linear']
    }
  }
  if (stem.endsWith('_roughness')) {
    return {
      label: 'etc1s-q160-linear',
      args: ['--t2', '--genmipmap', '--encode', 'etc1s', '--clevel', '3', '--qlevel', '160', '--assign_oetf', 'linear']
    }
  }
  return {
    label: 'etc1s-q180-srgb',
    args: ['--t2', '--genmipmap', '--encode', 'etc1s', '--clevel', '3', '--qlevel', '180', '--assign_oetf', 'srgb']
  }
}

function main() {
  const toktx = resolveBinary('TOKTX', ['/tmp/ktx-tools/usr/local/bin/toktx', '/usr/local/bin/toktx', '/opt/homebrew/bin/toktx', 'toktx'])
  const inputs = process.argv.slice(2).length
    ? process.argv.slice(2).flatMap((p) => {
        const full = resolve(p)
        return statSync(full).isDirectory() ? walkWebp(full) : [full]
      })
    : ['pbr', 'foliage', 'horizons'].flatMap((sub) => walkWebp(join(TEX_ROOT, sub)))

  const tmpDir = mkdtempSync(join(tmpdir(), 'cw-ktx2-'))
  let totalIn = 0
  let totalOut = 0

  try {
    for (const srcPath of inputs) {
      const rel = relative(TEX_ROOT, srcPath).split('\\').join('/')
      const outPath = srcPath.replace(/\.(webp|png)$/i, '.ktx2')
      const profile = encodingProfileFor(rel)

      let pngPath = srcPath
      if (srcPath.endsWith('.webp')) {
        pngPath = join(tmpDir, rel.replace(/\//g, '_').replace(/\.webp$/i, '.png'))
        execFileSync('python3', ['-c', `from PIL import Image; Image.open(${JSON.stringify(srcPath)}).save(${JSON.stringify(pngPath)})`], {
          stdio: 'inherit'
        })
      }

      execFileSync(toktx, [...profile.args, outPath, pngPath], { stdio: 'inherit' })
      const inBytes = statSync(srcPath).size
      const outBytes = statSync(outPath).size
      totalIn += inBytes
      totalOut += outBytes
      console.log(`[ktx2] ${rel.padEnd(46)} ${profile.label.padEnd(24)} ${(inBytes / 1024).toFixed(1).padStart(6)} KB -> ${(outBytes / 1024).toFixed(1).padStart(6)} KB`)
    }
    console.log(`\nEncoded ${inputs.length} textures: ${(totalIn / 1024).toFixed(1)} KB -> ${(totalOut / 1024).toFixed(1)} KB (${(totalOut / (1024 * 1024)).toFixed(2)} MB)`)
  } finally {
    rmSync(tmpDir, { recursive: true, force: true })
  }
}

main()
