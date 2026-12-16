#!/usr/bin/env node
/**
 * Silhouette fit of the passing-train power cars against outlines traced on Wikimedia Commons photos
 * (docs/landscape/train/refs/passing/<model>/outlines.json). Side view: orthographic (distance back from the nose tip,
 * height above the rail) at 2 cm per cell; front view: cross-section scaled to the same width, top band only.
 * Prints silhouette IoU and the largest outline error (symmetric Hausdorff distance between the two outlines, metres)
 * and writes overlays (reference photo at matched scale, red = traced outline, cyan = model outline).
 *   node tools/asset-studio/passing-fit.mjs [--out <dir>] [--json <file>]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const REFS = join(ROOT, 'docs/landscape/train/refs/passing')
const CACHE = join(ROOT, '.verify/passing-fit')
const CELL = 0.02
const PX_PER_M = 90

const argv = process.argv.slice(2)
const arg = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : null)
const outDir = resolve(arg('--out') ?? CACHE)

function rasterTris(tris, W, H, toCell) {
  const m = new Uint8Array(W * H)
  for (const t of tris) {
    const p = t.map(toCell)
    const area = (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1])
    if (Math.abs(area) < 1e-9) continue
    const x0 = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0])))
    const x1 = Math.min(W - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])))
    const y0 = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1])))
    const y1 = Math.min(H - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])))
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const cx = x + 0.5
        const cy = y + 0.5
        const w0 = (p[1][0] - cx) * (p[2][1] - cy) - (p[2][0] - cx) * (p[1][1] - cy)
        const w1 = (p[2][0] - cx) * (p[0][1] - cy) - (p[0][0] - cx) * (p[2][1] - cy)
        const w2 = (p[0][0] - cx) * (p[1][1] - cy) - (p[1][0] - cx) * (p[0][1] - cy)
        if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) m[y * W + x] = 1
      }
    }
  }
  return m
}

function rasterPoly(poly, W, H) {
  const m = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) {
    const cy = y + 0.5
    const xs = []
    for (let i = 0; i < poly.length; i++) {
      const [ax, ay] = poly[i]
      const [bx, by] = poly[(i + 1) % poly.length]
      if ((ay <= cy && by > cy) || (by <= cy && ay > cy)) xs.push(ax + ((cy - ay) / (by - ay)) * (bx - ax))
    }
    xs.sort((a, b) => a - b)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(W - 1, Math.floor(xs[k + 1] - 0.5)); x++) m[y * W + x] = 1
    }
  }
  return m
}

function boundary(m, W, H) {
  const out = []
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!m[y * W + x]) continue
      const off = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const nx = x + dx
        const ny = y + dy
        return nx < 0 || ny < 0 || nx >= W || ny >= H || !m[ny * W + nx]
      })
      if (off) out.push([x, y])
    }
  }
  return out
}

function hausdorff(a, b) {
  const G = 8
  const grid = new Map()
  for (const p of b) {
    const k = `${(p[0] / G) | 0},${(p[1] / G) | 0}`
    if (!grid.has(k)) grid.set(k, [])
    grid.get(k).push(p)
  }
  let worst = 0
  let sum = 0
  let at = null
  for (const p of a) {
    let best = Infinity
    for (let r = 0; best === Infinity || r * G <= Math.sqrt(best) + G; r++) {
      const gx = (p[0] / G) | 0
      const gy = (p[1] / G) | 0
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
          for (const q of grid.get(`${gx + dx},${gy + dy}`) ?? []) best = Math.min(best, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2)
        }
      }
      if (r > 400) break
    }
    const d = Math.sqrt(best)
    if (d > worst) at = p
    worst = Math.max(worst, d)
    sum += d
  }
  return { max: worst, mean: a.length ? sum / a.length : 0, at }
}

function compare(ref, model, W, H) {
  let inter = 0
  let uni = 0
  for (let i = 0; i < W * H; i++) {
    if (ref[i] && model[i]) inter++
    if (ref[i] || model[i]) uni++
  }
  const br = boundary(ref, W, H)
  const bm = boundary(model, W, H)
  const ab = hausdorff(br, bm)
  const ba = hausdorff(bm, br)
  return {
    iou: +(inter / Math.max(1, uni)).toFixed(3),
    maxErrorM: +(Math.max(ab.max, ba.max) * CELL).toFixed(2),
    meanErrorM: +(((ab.mean + ba.mean) / 2) * CELL).toFixed(3),
    worstAt: (ab.max > ba.max ? ab.at : ba.at)?.map((v) => +(v * CELL).toFixed(2)),
    br,
    bm
  }
}

function triangles(mb) {
  const P = mb.pos
  const out = []
  for (const list of mb.groups.values()) {
    for (let i = 0; i < list.length; i += 3) out.push([list[i], list[i + 1], list[i + 2]].map((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]))
  }
  return out
}

async function photo(file, width) {
  mkdirSync(CACHE, { recursive: true })
  const path = join(CACHE, `${file.replace(/[^\w.-]+/g, '_')}-${width}.jpg`)
  if (!existsSync(path)) {
    const url = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${width}`
    const res = await fetch(url, { headers: { 'User-Agent': 'passing-fit/1.0 (generic client)' } })
    if (!res.ok) throw new Error(`${res.status} ${url}`)
    writeFileSync(path, Buffer.from(await res.arrayBuffer()))
  }
  return path
}

async function overlay(file, refPath, crop, W, H, res, flip) {
  const scale = PX_PER_M * CELL
  const ow = Math.round(W * scale)
  const oh = Math.round(H * scale)
  const M = 2000
  const padded = await sharp(refPath).extend({ top: M, bottom: M, left: M, right: M, background: '#000000' }).toBuffer()
  let img = sharp(padded).extract({ ...crop, left: crop.left + M, top: crop.top + M }).resize(ow, oh, { fit: 'fill' })
  const raw = await img.removeAlpha().raw().toBuffer()
  const dot = (pts, rgb) => {
    for (const [x, y] of pts) {
      const X = Math.round((flip ? W - 1 - x + 0.5 : x + 0.5) * scale)
      const Y = Math.round((H - 1 - y + 0.5) * scale)
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const i = ((Y + dy) * ow + X + dx) * 3
          if (Y + dy < 0 || Y + dy >= oh || X + dx < 0 || X + dx >= ow) continue
          raw[i] = rgb[0]
          raw[i + 1] = rgb[1]
          raw[i + 2] = rgb[2]
        }
      }
    }
  }
  dot(res.br, [255, 40, 40])
  dot(res.bm, [0, 230, 255])
  await sharp(raw, { raw: { width: ow, height: oh, channels: 3 } }).webp({ quality: 82 }).toFile(file)
}

async function sideFit(id, mb, o) {
  const s = o.railY !== undefined ? (o.railY - o.roofY) / o.roofM : (o.platformY - o.roofY) / (o.roofM - o.platformM)
  const railY = o.railY ?? o.platformY + o.platformM * s
  const dir = o.facing === 'left' ? 1 : -1
  const { uMax, yMin, yMax } = o.window
  const W = Math.round(uMax / CELL)
  const H = Math.round((yMax - yMin) / CELL)
  const toUY = ([X, Y]) => [((X - o.tipX) * dir) / s, (railY - Y) / s]
  const refPoly = o.outline.map(toUY).map(([u, y]) => [u / CELL, (y - yMin) / CELL])
  const ref = rasterPoly(refPoly, W, H)
  const tris = triangles(mb)
  const zTip = tris.reduce((m, t) => Math.max(m, t[0][2], t[1][2], t[2][2]), -Infinity)
  const model = rasterTris(tris, W, H, (p) => [(zTip - p[2]) / CELL, (p[1] - yMin) / CELL])
  const res = compare(ref, model, W, H)
  const x0 = o.facing === 'left' ? o.tipX : o.tipX - uMax * s
  const crop = { left: Math.round(x0), top: Math.round(railY - yMax * s), width: Math.round(uMax * s), height: Math.round((yMax - yMin) * s) }
  return { res, W, H, crop, flip: o.facing === 'right' }
}

async function frontFit(id, mb, o, roofM) {
  const xs = o.outline.map((p) => p[0])
  const top = Math.min(...o.outline.map((p) => p[1]))
  const pxW = Math.max(...xs) - Math.min(...xs)
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2
  const tris = triangles(mb)
  const halfW = tris.reduce((m, t) => Math.max(m, ...t.map((p) => Math.abs(p[0]))), 0)
  const roof = roofM
  const s = pxW / (2 * halfW)
  const band = o.window.yMinFromRoof
  const W = Math.round((2 * halfW + 0.4) / CELL)
  const H = Math.round(band / CELL)
  const toCell = ([x, y]) => [(x + halfW + 0.2) / CELL, (y - (roof - band)) / CELL]
  const ref = rasterPoly(o.outline.map(([X, Y]) => toCell([(X - cx) / s, roof - (Y - top) / s])), W, H)
  const model = rasterTris(tris, W, H, (p) => toCell([p[0], p[1]]))
  const res = compare(ref, model, W, H)
  const crop = { left: Math.round(cx - (halfW + 0.2) * s), top: Math.round(top), width: Math.round((2 * halfW + 0.4) * s), height: Math.round(band * s) }
  return { res, W, H, crop, flip: false, roofM }
}

const { buildPowerMeshes } = await import(arg('--gen') ? resolve(arg('--gen')) : './build-passing-shapes.mjs')
const meshes = buildPowerMeshes()
mkdirSync(outDir, { recursive: true })
const report = {}
for (const id of Object.keys(meshes)) {
  const o = JSON.parse(readFileSync(join(REFS, id, 'outlines.json'), 'utf8'))
  report[id] = {}
  for (const view of ['side', 'front']) {
    if (!o[view]) continue
    const fit = view === 'side' ? await sideFit(id, meshes[id], o.side) : await frontFit(id, meshes[id], o.front, o.side.roofM)
    const ref = await photo(o[view].file, o[view].width)
    await overlay(join(outDir, `${id}-${view}.webp`), ref, fit.crop, fit.W, fit.H, fit.res, fit.flip)
    report[id][view] = { iou: fit.res.iou, maxErrorM: fit.res.maxErrorM, meanErrorM: fit.res.meanErrorM }
    console.log(`[fit] ${id.padEnd(15)} ${view.padEnd(5)} IoU ${fit.res.iou.toFixed(3)}  max outline error ${fit.res.maxErrorM.toFixed(2)} m  mean ${fit.res.meanErrorM.toFixed(3)} m  worst at ${fit.res.worstAt}`)
  }
}
if (arg('--json')) writeFileSync(resolve(arg('--json')), JSON.stringify(report, null, 1) + '\n')
