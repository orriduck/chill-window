// Facade palette measured from the matched viewpoint photos (refs/<id>.viewpoints.json) and the open-licence Commons
// photos in refs/<id>.json (the `visual` command).
// Only derived colours are stored (hex values and shares) with the photo list as attribution; no pixels.
// Written to docs/landscape/stations/palettes/<id>.json and packed into the station kit by `kit`.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { USER_AGENT, cachePath } from './http.mjs'
import { OUT_DIR, REFS_DIR } from './paths.mjs'

export const PALETTE_DIR = join(OUT_DIR, 'palettes')
const CLASSES = new Set(['street', 'exterior', 'area', 'skyline', 'landmark'])
const MAX_PHOTOS = 30
const SAMPLE_W = 160
const K = 14
const MIN_SHARE = 0.025
/** Paint, render and stone stay below this saturation; stronger clusters are signs, vehicles or sky. */
const MAX_WALL_S = 0.5
const MIN_WALL_V = 0.42
/** Exposure: each photo is scaled so the 90th percentile of its building-pixel value lands here (lit facades, not shadow). */
const P90_TARGET = 0.9

async function photoPixels(photo) {
  const path = cachePath('palette', photo.thumb, 'jpg')
  if (!existsSync(path)) {
    const res = await fetch(photo.thumb, { headers: { 'User-Agent': USER_AGENT } })
    if (!res.ok) return null
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, Buffer.from(await res.arrayBuffer()))
    await new Promise((r) => setTimeout(r, 1000))
  }
  const { data, info } = await sharp(path).resize({ width: SAMPLE_W }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  return { data, w: info.width, h: info.height }
}

function hsv(r, g, b) {
  const max = Math.max(r, g, b)
  const c = max - Math.min(r, g, b)
  let hue = 0
  if (c > 1e-6) hue = max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4
  return [hue * 60, max > 0 ? c / max : 0, max]
}

/** Building-like pixels: not sky, not vegetation, not the ground strip, not deep shadow or blown highlight. */
function facadePixels({ data, w, h }) {
  const out = []
  for (let y = 0; y < Math.floor(h * 0.8); y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3
      const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255
      const [hue, s, v] = hsv(r, g, b)
      if (v < 0.15 || v > 0.96) continue
      if (y < h * 0.6 && ((b > r + 0.04 && b >= g && v > 0.45) || (s < 0.08 && v > 0.82))) continue
      if (hue >= 60 && hue <= 170 && s > 0.18) continue
      out.push(r, g, b)
    }
  }
  return out
}

function kmeans(px, k) {
  const n = px.length / 3
  let seed = 12345
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  const cs = [px.slice(0, 3)]
  const d2 = new Float64Array(n).fill(Infinity)
  while (cs.length < k) {
    const c = cs[cs.length - 1]
    let sum = 0
    for (let i = 0; i < n; i++) {
      const d = (px[i * 3] - c[0]) ** 2 + (px[i * 3 + 1] - c[1]) ** 2 + (px[i * 3 + 2] - c[2]) ** 2
      if (d < d2[i]) d2[i] = d
      sum += d2[i]
    }
    let t = rand() * sum
    let pick = 0
    for (; pick < n - 1 && (t -= d2[pick]) > 0; pick++);
    cs.push(px.slice(pick * 3, pick * 3 + 3))
  }
  const label = new Int32Array(n)
  for (let it = 0; it < 25; it++) {
    const acc = cs.map(() => [0, 0, 0, 0])
    for (let i = 0; i < n; i++) {
      let best = 0, bd = Infinity
      for (let j = 0; j < k; j++) {
        const d = (px[i * 3] - cs[j][0]) ** 2 + (px[i * 3 + 1] - cs[j][1]) ** 2 + (px[i * 3 + 2] - cs[j][2]) ** 2
        if (d < bd) { bd = d; best = j }
      }
      label[i] = best
      const a = acc[best]
      a[0] += px[i * 3]; a[1] += px[i * 3 + 1]; a[2] += px[i * 3 + 2]; a[3]++
    }
    for (let j = 0; j < k; j++) if (acc[j][3]) cs[j] = [acc[j][0] / acc[j][3], acc[j][1] / acc[j][3], acc[j][2] / acc[j][3]]
  }
  const counts = new Array(k).fill(0)
  for (let i = 0; i < n; i++) counts[label[i]]++
  return cs.map((c, j) => ({ c, share: counts[j] / n }))
}

const hex = ([r, g, b]) => '#' + [r, g, b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')

export async function measurePalette(id) {
  const refsPath = join(REFS_DIR, `${id}.json`)
  if (!existsSync(refsPath)) throw new Error(`no refs/${id}.json: run the visual command first`)
  const refs = JSON.parse(readFileSync(refsPath, 'utf8'))
  const vpPath = join(REFS_DIR, `${id}.viewpoints.json`)
  const matched = existsSync(vpPath)
    ? (JSON.parse(readFileSync(vpPath, 'utf8')).viewpoints ?? []).filter((v) => v.image && !v.pano).map((v) => ({ title: v.id, page: v.page, licence: v.licence, shows: 'street', thumb: v.image }))
    : []
  const photos = [...matched, ...(refs.photos ?? []).filter((p) => CLASSES.has(p.shows) && p.thumb && p.open !== false)].slice(0, MAX_PHOTOS)
  const all = []
  const used = []
  for (const p of photos) {
    const img = await photoPixels(p).catch(() => null)
    if (!img) continue
    const px = facadePixels(img)
    if (px.length < 3 * 500) continue
    const vs = []
    for (let i = 0; i < px.length; i += 3) vs.push(Math.max(px[i], px[i + 1], px[i + 2]))
    vs.sort((a, b) => a - b)
    const gain = Math.min(2.2, Math.max(1, P90_TARGET / vs[Math.floor(vs.length * 0.9)]))
    for (let i = 0; i < px.length; i++) px[i] = Math.min(1, px[i] * gain)
    // Same weight per photo: keep at most 4,000 pixels from each.
    const step = Math.max(1, Math.floor(px.length / 3 / 4000))
    for (let i = 0; i < px.length / 3; i += step) all.push(px[i * 3], px[i * 3 + 1], px[i * 3 + 2])
    used.push({ title: p.title, page: p.page, licence: p.licence, shows: p.shows, author: p.author })
  }
  if (used.length < 3) throw new Error(`only ${used.length} usable photos for ${id}`)
  const clusters = kmeans(all, K).sort((a, b) => b.share - a.share)
  const wall = clusters.filter((c) => c.share >= MIN_SHARE && hsv(...c.c)[2] >= MIN_WALL_V && hsv(...c.c)[1] <= MAX_WALL_S)
  const total = wall.reduce((s, c) => s + c.share, 0)
  const out = {
    id,
    generated: new Date().toISOString().slice(0, 10),
    method: `k-means (k=${K}) over building-like pixels of up to ${MAX_PHOTOS} photos (the matched viewpoints first, then Commons classes ${[...CLASSES].join(', ')}), ${SAMPLE_W} px wide, equal weight per photo; sky, vegetation, the lowest 20 % and pixels darker than 0.15 or brighter than 0.96 dropped; each photo scaled so its 90th-percentile building value is ${P90_TARGET} (gain 1 to 2.2); wall colours are clusters with share >= ${MIN_SHARE * 100} %, value >= ${MIN_WALL_V} and saturation <= ${MAX_WALL_S}`,
    wall: wall.map((c) => ({ hex: hex(c.c), share: Math.round((1000 * c.share) / total) / 1000 })),
    clusters: clusters.map((c) => ({ hex: hex(c.c), share: Math.round(1000 * c.share) / 1000 })),
    sources: used
  }
  mkdirSync(PALETTE_DIR, { recursive: true })
  writeFileSync(join(PALETTE_DIR, `${id}.json`), JSON.stringify(out, null, 1) + '\n')
  return { id, photos: used.length, wall: out.wall.map((w) => `${w.hex} ${Math.round(w.share * 100)}%`) }
}
