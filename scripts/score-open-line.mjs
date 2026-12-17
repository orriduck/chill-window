/**
 * Open-line scorecard (landscape-acceptance skill): near ground and trees beside the track, seen from the seat.
 * Real WebGPU renders only. Per region it renders the seat view (yaw 0) and the left-window shot, takes the
 * object-ID mask of the same pose (`captureClassMaskForTest`) and measures each class against matched photos
 * (docs/landscape/open-line/refs.json, a box per class in each photo).
 *
 *   npm run score:open-line
 *   npm run score:open-line -- --regions alps,france --baseline docs/landscape/open-line/evidence/<v>/scorecard.json
 *
 * Writes docs/landscape/open-line/evidence/<version>/{scorecard.md,scorecard.json,shots.webp} and a blind judge
 * pack under .verify/open-line/judge/pack/ (key in judge-key/).
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'
import { readFrameClasses } from './lib/frameShare.mjs'
import { edgeDensity, periodicity } from './lib/landscapeMetrics.mjs'
import { compose, fetchImage, freePort, pixels, readJson, shuffle } from './lib/scoreShared.mjs'
import { loadSourceModules } from './lib/ssr.mjs'
import { planStation, SEED } from './verify-stations.mjs'

const NOW_MS = Date.UTC(2026, 5, 21, 12, 0, 0)
const W = 480
const H = 300
const SETTLE_FRAMES = 150
const CLASSES = ['near-ground', 'trees']
const REFS = resolve('docs/landscape/open-line/refs.json')
const DEFAULT_REGIONS = ['alps', 'france', 'danube']
const SEAT = { station: 'zurich-hb', afterM: 45_000 }

/** Level per measure: render / photo ratio for detail and variation; colour is the mean-colour distance (0–1, per channel). */
export const OPEN_LINE_RULES = {
  detail: [0.35, 0.6, 0.8, 0.95],
  variation: [0.35, 0.55, 0.75, 0.9],
  colour: [0.24, 0.17, 0.11, 0.06],
  tilingCap: { periodicity: 0.5, level: 2 }
}

function parseArgs(argv) {
  const o = { regions: DEFAULT_REGIONS, port: 4397, baseline: null }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--regions' && argv[i + 1]) o.regions = argv[++i].split(',').map((s) => s.trim())
    else if (argv[i] === '--port' && argv[i + 1]) o.port = Number(argv[++i]) || o.port
    else if (argv[i] === '--baseline' && argv[i + 1]) o.baseline = resolve(argv[++i])
  }
  return o
}

const r3 = (v) => (v === null || v === undefined || !Number.isFinite(v) ? null : Math.round(v * 1000) / 1000)

export function levelUp(v, steps) {
  if (v === null) return null
  let l = 0
  for (const s of steps) if (v >= s) l++
  return l
}

export function levelDown(v, steps) {
  if (v === null) return null
  let l = 0
  for (const s of steps) if (v <= s) l++
  return l
}

/** Luma standard deviation and mean colour inside a mask. */
export function tone(img, mask) {
  let n = 0
  let s = 0
  let s2 = 0
  const rgb = [0, 0, 0]
  for (let p = 0, i = 0; p < img.w * img.h; p++, i += 4) {
    if (mask && !mask[p]) continue
    const l = 0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2]
    s += l
    s2 += l * l
    rgb[0] += img.data[i]
    rgb[1] += img.data[i + 1]
    rgb[2] += img.data[i + 2]
    n++
  }
  if (!n) return { n: 0, lumaStd: null, mean: null }
  const m = s / n
  return { n, lumaStd: r3(Math.sqrt(Math.max(0, s2 / n - m * m))), mean: rgb.map((c) => Math.round(c / n)) }
}

function measure(img, mask) {
  const t = tone(img, mask)
  if (t.n < 400) return null
  return { pixels: t.n, edge: edgeDensity(img, mask), lumaStd: t.lumaStd, mean: t.mean, periodicity: periodicity(img, mask) }
}

function boxMask(box) {
  const m = new Uint8Array(W * H)
  const [x0, y0, x1, y1] = box
  for (let y = Math.floor(y0 * H); y < Math.ceil(y1 * H); y++) for (let x = Math.floor(x0 * W); x < Math.ceil(x1 * W); x++) m[y * W + x] = 1
  return m
}

function classMask(img, rgb, maxDist = 40) {
  const m = new Uint8Array(img.w * img.h)
  for (let p = 0, i = 0; p < m.length; p++, i += 4) m[p] = (Math.abs(img.data[i] - rgb[0]) + Math.abs(img.data[i + 1] - rgb[1]) + Math.abs(img.data[i + 2] - rgb[2])) / 3 <= maxDist ? 1 : 0
  return m
}

async function rawPixels(page, src) {
  const b64 = await page.evaluate(
    async ({ src, w, h }) => {
      const img = await new Promise((res, rej) => {
        const i = new Image()
        i.onload = () => res(i)
        i.onerror = rej
        i.src = src
      })
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const ctx = c.getContext('2d', { willReadFrequently: true })
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(img, 0, 0, w, h)
      const d = ctx.getImageData(0, 0, w, h).data
      let s = ''
      for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000))
      return btoa(s)
    },
    { src, w: W, h: H }
  )
  return { w: W, h: H, data: new Uint8ClampedArray(Buffer.from(b64, 'base64')) }
}

async function poses(regions) {
  const { server, modules } = await loadSourceModules(['/src/world/regions/RegionShots.ts'])
  const st = await planStation(SEAT.station)
  try {
    const out = [{ region: 'seat-day', id: 'seat-day-seat', routeS: st.lapStopS + SEAT.afterM, seatIndex: 0, yawDeg: 0, pitchDeg: 0 }]
    for (const r of regions) {
      const s = modules[0].buildRegionShotPlan(r).find((x) => x.id === 'window-left')
      out.push({ region: r, id: `${r}-seat`, routeS: s.routeS, seatIndex: 0, yawDeg: 0, pitchDeg: 0 })
      out.push({ region: r, id: `${r}-window`, routeS: s.routeS, seatIndex: 1, yawDeg: 270, pitchDeg: -12 })
    }
    return out
  } finally {
    await server.close()
  }
}

async function shoot(page, p, i) {
  const set = ({ p, seed, nowMs, elapsed }) => {
    const e = window.__CHILL_WINDOW_ENGINE__
    e.setConsistForwardForTest?.(true)
    e.setTerrainSeedForTest(seed)
    if (elapsed !== null) e.setElapsedForTest(elapsed)
    e.setActiveDrawer('none')
    e.setRouteDistanceForTest(p.routeS)
    e.setClimateForTest({ localSolarTime: 14.5, weather: 'clear', wetness: 0.1, snowCover: 0, freezeClock: true, nowMs })
    e.setCarriage('lounge', true)
    e.setSeatIndex(p.seatIndex, true)
    e.setCabinState({ lamps: false, curtains: false })
    e.setCameraMode('window', true)
    e.setWindowLookForTest(p.yawDeg, p.pitchDeg)
  }
  await page.evaluate(set, { p, seed: SEED, nowMs: NOW_MS, elapsed: 120 + i * 60 })
  await waitFrames(page, SETTLE_FRAMES)
  await page.evaluate(set, { p, seed: SEED, nowMs: NOW_MS, elapsed: null })
  await waitFrames(page, 4)
  const frame = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())
  const mask = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureClassMaskForTest())
  return { frame, mask: mask.png }
}

export function meanColourDistance(a, b) {
  return (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / (3 * 255)
}

function ratio(a, b) {
  return a === null || b === null || !b ? null : r3(a / b)
}

/** Score one class: the lowest level of detail, variation and colour, capped when it repeats one pattern. */
export function scoreClass(render, photos) {
  if (!render || !photos.length) return null
  const edge = photos.reduce((s, p) => s + p.edge, 0) / photos.length
  const std = photos.reduce((s, p) => s + p.lumaStd, 0) / photos.length
  const detail = ratio(render.edge, edge)
  const variation = ratio(render.lumaStd, std)
  const colour = r3(Math.min(...photos.map((p) => meanColourDistance(render.mean, p.mean))))
  const levels = { detail: Math.min(4, levelUp(detail, OPEN_LINE_RULES.detail)), variation: Math.min(4, levelUp(variation, OPEN_LINE_RULES.variation)), colour: levelDown(colour, OPEN_LINE_RULES.colour) }
  let level = Math.min(...Object.values(levels))
  const tiled = render.periodicity !== null && render.periodicity >= OPEN_LINE_RULES.tilingCap.periodicity
  if (tiled) level = Math.min(level, OPEN_LINE_RULES.tilingCap.level)
  return { level, levels, detail, variation, colour, periodicity: render.periodicity, tiled, renderMean: render.mean, photoMean: photos[0].mean, share: null }
}

export async function main(argv) {
  const opts = parseArgs(argv)
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version
  const refs = readJson(REFS)
  const classes = readFrameClasses()
  const rgbOf = Object.fromEntries(classes.map((c) => [c.id, c.rgb]))
  const plan = await poses(opts.regions)
  const outDir = resolve(`docs/landscape/open-line/evidence/${version}`)
  const work = resolve('.verify/open-line')
  mkdirSync(outDir, { recursive: true })
  mkdirSync(resolve(work, 'judge/pack'), { recursive: true })
  mkdirSync(resolve(work, 'judge-key'), { recursive: true })
  const preview = await startPreview(await freePort(opts.port))
  let browser
  const shots = []
  const errors = []
  const frames = []
  const photoMeasures = {}
  const photoUrls = {}
  try {
    const launched = await launchWebGpuBrowser({ width: 1440, height: 900, dpr: 1.5, unthrottled: true })
    browser = launched.browser
    const page = await launched.context.newPage()
    page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
    page.on('pageerror', (e) => errors.push(`page: ${e.message || e}`))
    await page.goto(preview.url, { waitUntil: 'networkidle' })
    await waitForEngine(page)
    await waitFrames(page, 60)
    for (const region of new Set(plan.map((p) => p.region))) {
      photoMeasures[region] = { 'near-ground': [], trees: [] }
      photoUrls[region] = []
      for (const ref of refs.regions[region] ?? []) {
        const src = await fetchImage(ref.image, resolve(work, 'ref-cache'))
        photoUrls[region].push({ src, ref })
        const img = await pixels(page, src, W, H)
        for (const c of CLASSES) {
          const m = measure(img, boxMask(ref.boxes[c]))
          if (m) photoMeasures[region][c].push(m)
        }
      }
    }
    for (const [i, p] of plan.entries()) {
      const r = await shoot(page, p, i)
      const img = await pixels(page, r.frame, W, H)
      const ids = await rawPixels(page, r.mask)
      const perClass = {}
      for (const c of CLASSES) {
        const mask = classMask(ids, rgbOf[c])
        const share = r3(mask.reduce((s, v) => s + v, 0) / mask.length)
        const s = scoreClass(measure(img, mask), photoMeasures[p.region][c])
        perClass[c] = s ? { ...s, share } : { level: null, share }
      }
      shots.push({ ...p, classes: perClass })
      frames.push({ id: p.id, region: p.region, frame: r.frame })
      writeFileSync(resolve(work, `${p.id}.png`), Buffer.from(r.frame.split(',')[1], 'base64'))
      console.log(`[open-line] ${p.id}: ${CLASSES.map((c) => `${c} ${perClass[c].level ?? '–'} (share ${Math.round((perClass[c].share ?? 0) * 100)} %, detail ${perClass[c].detail ?? '–'}, var ${perClass[c].variation ?? '–'}, colour ${perClass[c].colour ?? '–'})`).join('; ')}`)
    }
    writeFileSync(resolve(outDir, 'shots.webp'), await compose(page, frames.map((f) => f.frame), { width: 1440, quality: 0.72, labels: frames.map((f) => f.id) }))
    const pack = shuffle([
      ...frames.map((f) => ({ kind: 'render', id: f.id, region: f.region, src: f.frame })),
      ...Object.entries(photoUrls).flatMap(([region, list]) => list.map((x, j) => ({ kind: 'photo', id: `${region}-photo-${j}`, region, src: x.src, ref: x.ref.title })))
    ])
    const key = []
    for (const [j, item] of pack.entries()) {
      const name = `img-${String(j + 1).padStart(2, '0')}`
      const b = Buffer.from(item.src.split(',')[1], 'base64')
      writeFileSync(resolve(work, 'judge/pack', `${name}.${item.kind === 'photo' ? 'jpg' : 'png'}`), b)
      key.push({ name, kind: item.kind, id: item.id, region: item.region, ref: item.ref })
    }
    writeFileSync(resolve(work, 'judge-key/key.json'), JSON.stringify(key, null, 1))
    writeFileSync(
      resolve(work, 'judge/pack/PROMPT.md'),
      [
        '# Open-line judge',
        '',
        'Each image is a view from a train seat or window, or a real photo near a railway line. Some are renders, some are photos; you are not told which.',
        'For each image score two things 0–4, where 4 means "as real as a photo" and 3 means "reads right at this size, a viewer would not notice":',
        '',
        '- `ground`: the near ground beside the track (grass, soil, ballast edge): texture detail, variation, no visible tiling, how grass meets ballast.',
        '- `trees`: trees and bushes: shape, density, colour, shading, contact with the ground.',
        '',
        'Write `answers/<your-name>.json` as `{ "img-01": { "ground": n, "trees": n, "note": "..." }, ... }`. Use null when the image shows no ground or no trees.'
      ].join('\n') + '\n'
    )
  } finally {
    await browser?.close()
    preview.stop()
  }
  const summary = {}
  for (const c of CLASSES) {
    const levels = shots.map((s) => s.classes[c].level).filter((l) => l !== null)
    summary[c] = { median: levels.length ? levels.sort((a, b) => a - b)[Math.floor(levels.length / 2)] : null, min: levels.length ? Math.min(...levels) : null }
  }
  const base = opts.baseline ? readJson(opts.baseline) : null
  const card = { version, generated: new Date().toISOString(), rules: OPEN_LINE_RULES, regions: opts.regions, summary, baseline: base ? { version: base.version, summary: base.summary } : null, shots, errors }
  writeFileSync(resolve(outDir, 'scorecard.json'), JSON.stringify(card, null, 1) + '\n')
  const L = [`# Open-line scorecard v${version}`, '', `Seat view (Zürich HB +45 km) and the seat and left-window shots of ${opts.regions.join(', ')}. Real WebGPU renders; classes from the object-ID mask of the same pose; photos and boxes in \`docs/landscape/open-line/refs.json\`.`, '']
  L.push('| Class | Median level | Lowest | Baseline median |', '| --- | --- | --- | --- |')
  for (const c of CLASSES) L.push(`| ${c} | ${summary[c].median ?? '–'} | ${summary[c].min ?? '–'} | ${base?.summary?.[c]?.median ?? '–'} |`)
  L.push('', '| Shot | Class | Share | Level | Detail (edge ratio) | Variation (luma std ratio) | Colour distance (mean RGB) | Periodicity | Render mean RGB | Photo mean RGB |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const s of shots) for (const c of CLASSES) { const x = s.classes[c]; L.push(`| ${s.id} | ${c} | ${Math.round((x.share ?? 0) * 1000) / 10} % | ${x.level ?? '–'} | ${x.detail ?? '–'} | ${x.variation ?? '–'} | ${x.colour ?? '–'} | ${x.periodicity ?? '–'}${x.tiled ? ' (tiled)' : ''} | ${x.renderMean?.join(',') ?? '–'} | ${x.photoMean?.join(',') ?? '–'} |`) }
  L.push('', `Levels: detail ≥ ${OPEN_LINE_RULES.detail.join(' / ')}, variation ≥ ${OPEN_LINE_RULES.variation.join(' / ')}, colour distance ≤ ${OPEN_LINE_RULES.colour.join(' / ')} for levels 1–4; periodicity ≥ ${OPEN_LINE_RULES.tilingCap.periodicity} caps at ${OPEN_LINE_RULES.tilingCap.level}.`, '', '![shots](./shots.webp)')
  if (errors.length) L.push('', '## Errors', '', ...errors.slice(0, 10).map((e) => `- ${e}`))
  writeFileSync(resolve(outDir, 'scorecard.md'), L.join('\n') + '\n')
  console.log(`[open-line] -> ${resolve(outDir, 'scorecard.md')}`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
