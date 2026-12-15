/**
 * Prepares horizon band albedo textures (public/textures/horizons/*_albedo.webp) for linear filtering:
 * fills the colour under fully transparent texels from the nearest opaque edge (alpha bleeding), so mip
 * levels and bilinear taps along the silhouette do not pull in the near-black sky colour of the source
 * cut-out (dark fringe). Alpha and visible texels stay as they are. Idempotent; emissive maps are left alone.
 *
 *   npm run assets:horizons              # every albedo in public/textures/horizons
 *   npm run assets:horizons -- <file>    # one file
 */

import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const DIR = resolve('public/textures/horizons')
const OPAQUE_MIN = 8
const QUALITY = '90'

function tool(name) {
  for (const p of [`/opt/homebrew/bin/${name}`, `/usr/local/bin/${name}`, name]) {
    try {
      execFileSync(p, ['-version'], { stdio: 'ignore' })
      return p
    } catch {
      // next
    }
  }
  throw new Error(`${name} not found; install webp (brew install webp)`)
}

function readPam(buf) {
  let off = 0
  const header = {}
  for (;;) {
    const end = buf.indexOf(10, off)
    const line = buf.subarray(off, end).toString('latin1').trim()
    off = end + 1
    if (line === 'ENDHDR') break
    const [k, v] = line.split(/\s+/)
    header[k] = v
  }
  if (header.DEPTH !== '4') throw new Error(`expected RGBA PAM, got depth ${header.DEPTH}`)
  return { width: Number(header.WIDTH), height: Number(header.HEIGHT), data: Buffer.from(buf.subarray(off)) }
}

function writePam({ width, height, data }) {
  const head = `P7\nWIDTH ${width}\nHEIGHT ${height}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`
  return Buffer.concat([Buffer.from(head, 'latin1'), data])
}

/** Breadth-first fill: each transparent texel takes the mean colour of its already-filled 8-neighbours. */
export function bleed({ width, height, data }) {
  const n = width * height
  const filled = new Uint8Array(n)
  let frontier = []
  for (let i = 0; i < n; i++) if (data[i * 4 + 3] >= OPAQUE_MIN) filled[i] = 1
  for (let i = 0; i < n; i++) {
    if (filled[i]) continue
    const x = i % width
    const y = (i / width) | 0
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx
        const yy = y + dy
        if (xx >= 0 && yy >= 0 && xx < width && yy < height && filled[yy * width + xx]) {
          frontier.push(i)
          dy = 2
          break
        }
      }
  }
  let passes = 0
  while (frontier.length) {
    passes++
    const colours = new Float32Array(frontier.length * 3)
    frontier.forEach((i, k) => {
      const x = i % width
      const y = (i / width) | 0
      let r = 0, g = 0, b = 0, c = 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx
          const yy = y + dy
          if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue
          const j = yy * width + xx
          if (!filled[j]) continue
          r += data[j * 4]
          g += data[j * 4 + 1]
          b += data[j * 4 + 2]
          c++
        }
      colours[k * 3] = r / c
      colours[k * 3 + 1] = g / c
      colours[k * 3 + 2] = b / c
    })
    const next = new Set()
    frontier.forEach((i, k) => {
      data[i * 4] = Math.round(colours[k * 3])
      data[i * 4 + 1] = Math.round(colours[k * 3 + 1])
      data[i * 4 + 2] = Math.round(colours[k * 3 + 2])
      filled[i] = 1
    })
    for (const i of frontier) {
      const x = i % width
      const y = (i / width) | 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx
          const yy = y + dy
          if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue
          const j = yy * width + xx
          if (!filled[j]) next.add(j)
        }
    }
    frontier = [...next]
  }
  return passes
}

function prepare(file, dwebp, cwebp) {
  const tmp = mkdtempSync(join(tmpdir(), 'horizon-'))
  try {
    const pamIn = join(tmp, 'in.pam')
    const pamOut = join(tmp, 'out.pam')
    execFileSync(dwebp, [file, '-pam', '-o', pamIn], { stdio: 'ignore' })
    const img = readPam(readFileSync(pamIn))
    const passes = bleed(img)
    writeFileSync(pamOut, writePam(img))
    const before = statSync(file).size
    execFileSync(cwebp, ['-quiet', '-exact', '-q', QUALITY, '-alpha_q', '100', '-m', '6', pamOut, '-o', file])
    console.log(`${file.split('/').pop()}: ${img.width}x${img.height}, ${passes} fill passes, ${(before / 1024).toFixed(1)} -> ${(statSync(file).size / 1024).toFixed(1)} KB`)
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

const dwebp = tool('dwebp')
const cwebp = tool('cwebp')
const args = process.argv.slice(2)
const files = args.length ? args.map((a) => resolve(a)) : readdirSync(DIR).filter((f) => f.endsWith('_albedo.webp')).map((f) => join(DIR, f))
for (const f of files) prepare(f, dwebp, cwebp)
