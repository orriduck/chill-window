/**
 * Train acceptance scorecard (.agents/skills/train-acceptance/SKILL.md): the train profile of the landscape scorer.
 * Real WebGPU renders only. Run it through the landscape tool:
 *
 *   npm run score:landscape -- --train                       # capture, score, write the scorecard
 *   npm run score:landscape -- --train --runs 3              # three timing runs for the performance spread
 *   npm run score:landscape -- --train --skip-capture        # rescore .verify/train (e.g. after judges answered)
 *   npm run score:landscape -- --train --skip-capture --repack  # rewrite the judge pack (clears earlier answers)
 *   npm run score:landscape -- --train --baseline <scorecard.json>
 *   npm run score:landscape -- --train --shots seat-day,aisle # recapture only these shots (keeps the rest)
 *
 * Writes .verify/train/ (evidence, judge pack, answer key) and docs/landscape/train/evidence/<version>/score/.
 */

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { findChromeExecutable, launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'
import { colourHistogram, edgeDensity, histogramDistance, paletteRichness, shotMeasures, visibleLayerMask } from './lib/landscapeMetrics.mjs'
import { compose, fetchImage, freePort, pixels, readJson, shuffle } from './lib/scoreShared.mjs'
import { readRouteFrameShare } from './lib/frameShare.mjs'
import { captureSelfCheck } from './lib/captureCheck.mjs'
import { diffImages } from './lib/imageDiff.mjs'
import { UNCHANGED_SHOT_MAX_DIFF, carriedJudgeScores } from './lib/landscapeScore.mjs'
import { AUTO_REF_SHOTS, INTERIOR_SHOTS, JUDGED, NIGHT_SHOTS, TARGET, GPU_BUDGET_MS, TRAIN_TRIANGLES, compareParts, lightStats, sceneryOverBudget, scoreJudges, scoreTrain, summariseTrainRuns } from './lib/trainScore.mjs'
import { SEED, planStation } from './verify-stations.mjs'

const ANALYSIS_W = 480
const SIDE_W = 640
const NOW_MS = Date.UTC(2026, 5, 21, 12, 0, 0)
const SAMPLE_FRAMES = 120
/** Open line 45 km past Zürich HB: no platform, tunnel or trees between the camera and the train. */
const ROUTE = { station: 'zurich-hb', afterM: 45_000 }
const REFS = resolve('docs/landscape/train/refs/refs.json')
const STABILITY_TESTS = ['src/__tests__/renderStability.test.ts', 'src/__tests__/rollingStock.test.ts', 'src/__tests__/doubleTrackAndStations.test.ts']

const day = { localHours: 14.5 }
/** The fixed shot pack. Window shots sit in the 1st-class lounge car (the player's default car). */
export const TRAIN_SHOTS = [
  { id: 'seat-day', camera: 'window', seatIndex: 0, yawDeg: 0, pitchDeg: 0, ...day },
  { id: 'seat-dusk', camera: 'window', seatIndex: 0, yawDeg: 0, pitchDeg: 0, localHours: 20.1, lamps: true },
  { id: 'seat-night', camera: 'window', seatIndex: 0, yawDeg: 0, pitchDeg: 0, localHours: 23.0, lamps: true },
  { id: 'aisle', camera: 'window', seatIndex: 1, yawDeg: 0, pitchDeg: -10, ...day },
  { id: 'window', camera: 'window', seatIndex: 1, yawDeg: 270, pitchDeg: -5, ...day },
  { id: 'table', camera: 'window', seatIndex: 0, yawDeg: 10, pitchDeg: -40, ...day },
  { id: 'ext-front', camera: 'exterior', ext: { distanceM: 30, elevationDeg: 6, azimuthDeg: 30, side: -1, fov: 40, targetAlongTrainM: 24 }, ...day },
  { id: 'ext-side', camera: 'exterior', ext: { distanceM: 24, elevationDeg: 3, azimuthDeg: 90, side: -1, fov: 45, targetAlongTrainM: 0 }, ...day },
  { id: 'bogie', camera: 'exterior', ext: { distanceM: 7, elevationDeg: -2, azimuthDeg: 85, side: -1, fov: 45, targetAlongTrainM: 6.2, targetHeightM: 0.7 }, ...day },
  { id: 'roof', camera: 'exterior', ext: { distanceM: 26, elevationDeg: 30, azimuthDeg: 70, side: -1, fov: 40, targetAlongTrainM: 4 }, ...day },
  { id: 'passing', camera: 'exterior', passingAheadM: 25, pinFrames: 2, ext: { distanceM: 34, elevationDeg: 4, azimuthDeg: 75, side: -1, fov: 45, targetAlongTrainM: 10 }, ...day },
  ...[
    ['passing-cr220j', 'cr220j-fuxing'],
    ['passing-avelia-liberty', 'amtrak-avelia-liberty'],
    ['passing-tgv-m', 'sncf-tgv-m']
  ].map(([id, passingModel]) => ({ id, camera: 'exterior', passingAheadM: 2, passingModel, pinFrames: 2, ext: { distanceM: 22, elevationDeg: 7, azimuthDeg: 40, side: -1, fov: 45, targetAlongTrainM: -6 }, ...day }))
]
const SWEEP_M = [15, 30, 60, 120, 250, 500, 1000, 1600]

function parseArgs(argv) {
  const o = { runs: 1, skipCapture: false, baseline: null, port: 4391, outDir: null, shots: null }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--runs' && argv[i + 1]) o.runs = Math.max(1, Number(argv[++i]) || 1)
    else if (a === '--skip-capture') o.skipCapture = true
    else if (a === '--repack') o.repack = true
    else if (a === '--baseline' && argv[i + 1]) o.baseline = resolve(argv[++i])
    else if (a === '--port' && argv[i + 1]) o.port = Number(argv[++i]) || o.port
    else if (a === '--out-dir' && argv[i + 1]) o.outDir = resolve(argv[++i])
    else if (a === '--shots' && argv[i + 1]) o.shots = new Set(argv[++i].split(',').map((s) => s.trim()))
  }
  return o
}

async function applyShot(page, shot, routeS) {
  await page.evaluate(
    ({ shot, routeS, seed, nowMs }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setTerrainSeedForTest(seed)
      e.setElapsedForTest(120)
      e.setActiveDrawer('none')
      e.setRouteDistanceForTest(routeS)
      e.setClimateForTest({ localSolarTime: shot.localHours, weather: 'clear', wetness: 0.1, snowCover: 0, freezeClock: true, nowMs })
      e.setCarriage('lounge', true)
      e.setSeatIndex(shot.seatIndex ?? 0, true)
      e.setCabinState({ lamps: Boolean(shot.lamps), curtains: false })
      if (shot.camera === 'exterior') e.setExteriorZoomForTest(shot.ext)
      else e.setCameraMode(shot.camera, true)
      if (shot.camera === 'window') e.setWindowLookForTest(shot.yawDeg ?? 0, shot.pitchDeg ?? 0)
    },
    { shot, routeS, seed: SEED, nowMs: NOW_MS }
  )
}

async function pin(page, shot, routeS, frames) {
  await page.evaluate(
    ({ shot, routeS, frames }) =>
      new Promise((res) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        let i = 0
        const step = () => {
          if (shot.passingAheadM === undefined) e.setRouteDistanceForTest(routeS)
          if (shot.camera === 'exterior') e.setExteriorZoomForTest({ ...shot.ext, skipRender: true })
          if (shot.camera === 'window') e.setWindowLookForTest(shot.yawDeg ?? 0, shot.pitchDeg ?? 0)
          if (++i >= frames) res(null)
          else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
    { shot, routeS, frames }
  )
}

/** 120 drawn frames at the 45 fps cap (what the player sees), then 120 uncapped drawn frames (the real GPU cost, vsync off). */
async function timing(page) {
  const capped = await sampleFrames(page)
  await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setFrameCapForTest(null))
  const free = await sampleFrames(page)
  await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setFrameCapForTest(45))
  return { ...capped, gpuAvgMs: free.avgMs, gpuP95Ms: free.p95Ms }
}

async function sampleFrames(page) {
  return page.evaluate(
    (frames) =>
      new Promise((res) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        e.resetPerfProfile()
        const t0 = performance.now()
        const step = () => {
          const p = e.getPerfProfile()
          if (p.frameCount < frames && performance.now() - t0 < 15000) return requestAnimationFrame(step)
          const f = p.phases.frameDeltaMs
          res({ frames: p.frameCount, fps: p.realFps, avgMs: f.avg, p95Ms: f.p95, maxMs: f.max, drawCalls: p.phases.drawCalls.max, triangles: Math.round(p.phases.triangles.avg) })
        }
        requestAnimationFrame(step)
      }),
    SAMPLE_FRAMES
  )
}

/** Settle, time 120 frames, re-pose, spawn the passing train when the shot has one, pin and grab the frame. */
async function frame(page, shot, routeS, { time }) {
  await applyShot(page, shot, routeS)
  await waitFrames(page, 90)
  const stats = time ? { id: shot.id, camera: shot.camera, ...(await timing(page)) } : null
  await applyShot(page, shot, routeS)
  if (shot.passingAheadM !== undefined) {
    await page.evaluate(([m, id]) => window.__CHILL_WINDOW_ENGINE__.spawnPassingTrainForTest(m, id), [shot.passingAheadM, shot.passingModel])
    if (shot.passingModel) await page.evaluate((ext) => window.__CHILL_WINDOW_ENGINE__.setExteriorZoomForTest(ext), shot.ext)
  }
  await pin(page, shot, routeS, shot.pinFrames ?? 30)
  return { stats, png: await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame()) }
}

async function isolated(page, mode) {
  return page.evaluate((mode) => window.__CHILL_WINDOW_ENGINE__.setLandscapeIsolationForTest(mode), mode)
}

/** Full, sky-only and train-only renders of the same pinned pose (same frame count after each switch). */
async function layered(page, shot, routeS) {
  const pinOnly = shot.passingAheadM !== undefined ? 0 : 6
  const grab = async () => {
    if (pinOnly) await pin(page, shot, routeS, pinOnly)
    return page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())
  }
  await isolated(page, 'sky')
  const sky = await grab()
  await isolated(page, 'train')
  const train = await grab()
  await isolated(page, null)
  return { sky, train }
}

async function partsSweep(page, routeS) {
  const out = { player: [], passing: [] }
  for (const [who, hours] of [['player', 14.5], ['player', 23.0]]) {
    const samples = []
    for (const d of SWEEP_M) {
      const shot = { id: 'sweep', camera: 'exterior', localHours: hours, lamps: hours > 20, ext: { distanceM: d, elevationDeg: 10, azimuthDeg: 40, side: -1, fov: 50, targetAlongTrainM: d < 100 ? 0 : -130 } }
      await applyShot(page, shot, routeS)
      await pin(page, shot, routeS, 4)
      samples.push({ label: `${hours > 20 ? 'night' : 'day'} ${d} m`, parts: (await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getTrainPartsForTest())).player })
    }
    out[who].push(...compareParts(samples))
  }
  const samples = []
  for (const d of SWEEP_M.filter((m) => m >= 30)) {
    const shot = { id: 'sweep-passing', camera: 'exterior', localHours: 14.5, passingAheadM: 400, ext: { distanceM: d, elevationDeg: 6, azimuthDeg: 70, side: -1, fov: 50, targetAlongTrainM: 300 } }
    await applyShot(page, shot, routeS)
    await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.spawnPassingTrainForTest(400))
    await pin(page, shot, routeS, 2)
    samples.push({ label: `${d} m`, parts: (await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getTrainPartsForTest())).passing })
  }
  out.passing = compareParts(samples)
  return out
}

function runTests() {
  const stab = spawnSync('npx', ['vitest', 'run', ...STABILITY_TESTS], { encoding: 'utf8' })
  const out = `${stab.stdout}\n${stab.stderr}`
  const stability = { ok: stab.status === 0, tests: STABILITY_TESTS.map((t) => t.split('/').pop()), failed: out.split('\n').find((l) => /Tests .*failed/.test(l))?.trim() ?? null }
  const interiors = spawnSync(process.execPath, ['scripts/ci/check-interiors.mjs'], { encoding: 'utf8' })
  const iOut = `${interiors.stdout}\n${interiors.stderr}`
  const budgets = spawnSync(process.execPath, ['scripts/ci/check-budgets.mjs'], { encoding: 'utf8' })
  const bOut = `${budgets.stdout}\n${budgets.stderr}`
  const gz = /initial JS[^\n]*?([\d.]+)\s*KB/i.exec(bOut)
  return {
    stability,
    interiors: { ok: interiors.status === 0, detail: iOut.split('\n').filter((l) => /fail|float|penetrat|missing|duplicate/i.test(l)).slice(0, 3).join('; ') || null },
    budgets: { ok: budgets.status === 0, detail: bOut.split('\n').filter((l) => /fail|over|exceed/i.test(l)).slice(0, 3).join('; ') || null, initialJsGzipKb: gz ? Number(gz[1]) : null }
  }
}

async function capture(opts, routeS, work, prev) {
  const imgDir = resolve(work, 'images')
  mkdirSync(imgDir, { recursive: true })
  const refs = readJson(REFS)
  const errors = []
  const selfCheck = []
  const want = (id) => !opts.shots || opts.shots.has(id)
  const keep = (list) => (opts.shots ? (list ?? []).filter((x) => !opts.shots.has(x.shot ?? x.id)) : [])
  const ev = {
    shots: keep(prev?.shots),
    refs: keep(prev?.refs),
    light: keep(prev?.light),
    viewpoints: keep(prev?.viewpoints),
    materials: opts.shots ? prev?.materials ?? [] : [],
    perfRuns: [],
    partsSweep: opts.shots ? prev?.partsSweep ?? null : null,
    refShots: Object.fromEntries(Object.entries(refs?.shots ?? {}).map(([k, v]) => [k, v.length])),
    refNoise: opts.shots ? { ...(prev?.refNoise ?? {}) } : {},
    missingRefs: refs?.missing ?? null
  }
  const materials = new Map((ev.materials ?? []).map((r) => [`${r.layer}|${r.material}|${r.trisPerInstance}`, r]))
  const preview = await startPreview(await freePort(opts.port))
  let browser
  try {
    const launched = await launchWebGpuBrowser({ width: 1440, height: 900, dpr: 1.5, unthrottled: true })
    browser = launched.browser
    const page = await launched.context.newPage()
    page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
    page.on('pageerror', (e) => errors.push(`page: ${e.message || e}`))
    await page.goto(preview.url, { waitUntil: 'networkidle' })
    await waitForEngine(page)
    if (!(await page.evaluate(() => typeof window.__CHILL_WINDOW_ENGINE__.getTrainPartsForTest === 'function'))) throw new Error(`the preview at ${preview.url} is not this checkout's build (no train test hooks); run npm run build`)
    await waitFrames(page, 60)
    const h = Math.round((ANALYSIS_W * 900) / 1440)
    for (let run = 1; run <= opts.runs; run++) {
      const stats = []
      const runCaptures = []
      for (const shot of TRAIN_SHOTS.filter((s) => want(s.id))) {
        const { stats: st, png } = await frame(page, shot, routeS, { time: true })
        stats.push(st)
        runCaptures.push({ id: shot.id, png, frames: st.frames })
        if (run > 1) continue
        const layers = await layered(page, shot, routeS)
        const full = await pixels(page, png, ANALYSIS_W, h)
        const sky = await pixels(page, layers.sky, ANALYSIS_W, h)
        const train = await pixels(page, layers.train, ANALYSIS_W, h)
        const mask = visibleLayerMask(full, train, sky)
        const { hist, ...m } = shotMeasures(full, mask)
        const audit = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getTrainMaterialAuditForTest())
        const tri = (layers) => audit.filter((r) => layers.includes(r.layer)).reduce((a, r) => a + r.triangles, 0)
        m.trainTriangles = { active: tri(['player-active']), consist: tri(['player-active', 'player']), passing: tri(['passing']), total: tri(['player-active', 'player', 'passing']) }
        ev.shots.push({ shot: shot.id, ...m })
        writeFileSync(resolve(imgDir, `${shot.id}.webp`), await compose(page, [png], { width: 1200, quality: 0.8 }))
        if (NIGHT_SHOTS.includes(shot.id) || shot.id === 'seat-day') ev.light.push({ shot: shot.id, ...lightStats(full, mask) })
        if (shot.camera === 'window') {
          const a = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.auditInteriorViewpoint(0.55))
          ev.viewpoints.push({ shot: shot.id, occluded: a.occluded, hit: a.nearOpaqueHits?.[0]?.name ?? a.centerHitName ?? null, minDistM: a.minOpaqueHitDistM })
        }
        for (const row of audit) {
          if (!INTERIOR_SHOTS.includes(shot.id) && row.layer === 'player-active') continue
          const key = `${row.layer}|${row.material}|${row.trisPerInstance}`
          const was = materials.get(key)
          if (!was || row.triangles > was.triangles) materials.set(key, row)
        }
        const photoHists = []
        for (const ref of refs?.shots?.[shot.id] ?? []) {
          let photoUrl
          try {
            photoUrl = await fetchImage(ref.image, resolve('.cache/train-refs'))
          } catch (err) {
            ev.refs.push({ shot: shot.id, title: ref.title, error: String(err.message ?? err) })
            continue
          }
          const row = { shot: shot.id, title: ref.title, page: ref.page, licence: ref.licence, author: ref.author }
          if (AUTO_REF_SHOTS.includes(shot.id)) {
            const photo = await pixels(page, photoUrl, ANALYSIS_W, h)
            const rh = colourHistogram(full, null)
            const ph = colourHistogram(photo, null)
            photoHists.push(ph)
            const re = edgeDensity(full, null)
            const pe = edgeDensity(photo, null)
            const rp = paletteRichness(rh).bins
            const pp = paletteRichness(ph).bins
            Object.assign(row, { colourDist: histogramDistance(rh, ph), edgeRender: re, edgePhoto: pe, edgeRatio: re !== null && pe ? Math.round((re / pe) * 100) / 100 : null, paletteRender: rp, palettePhoto: pp, paletteRatio: pp ? Math.round((rp / pp) * 100) / 100 : null })
          }
          ev.refs.push(row)
          const n = ev.refs.filter((r) => r.shot === shot.id && !r.error).length
          writeFileSync(resolve(imgDir, `ref-${shot.id}-${n}-photo.webp`), await compose(page, [photoUrl], { width: 1200, quality: 0.8 }))
          if (n === 1) writeFileSync(resolve(imgDir, `ref-${shot.id}.webp`), await compose(page, [png, photoUrl], { width: SIDE_W * 2, labels: ['render', `${ref.author} (${ref.licence})`], quality: 0.66 }))
        }
        const pp = []
        for (let i = 0; i < photoHists.length; i++) for (let j = i + 1; j < photoHists.length; j++) pp.push(histogramDistance(photoHists[i], photoHists[j]))
        if (pp.length) ev.refNoise[shot.id] = Math.round((pp.reduce((a, b) => a + b, 0) / pp.length) * 1000) / 1000
        console.log(`[train] ${shot.id}: mask ${m.maskPct} % edges ${m.edgeDensity} palette ${m.paletteBins} | ${st.fps} fps avg ${st.avgMs} p95 ${st.p95Ms} draws ${st.drawCalls} tris ${st.triangles}`)
      }
      ev.perfRuns.push({ shots: stats })
      selfCheck.push(...captureSelfCheck(runCaptures).map((f) => `run ${run}: ${f}`))
    }
    ev.materials = [...materials.values()].sort((a, b) => b.triangles - a.triangles)
    const noise = Object.entries(ev.refNoise).filter(([k]) => k !== 'all').map(([, v]) => v)
    if (noise.length) ev.refNoise.all = Math.round((noise.reduce((a, b) => a + b, 0) / noise.length) * 1000) / 1000
    if (!opts.shots) ev.partsSweep = await partsSweep(page, routeS)
  } finally {
    await browser?.close()
    preview.stop()
  }
  if (opts.shots && prev?.perfRuns) ev.perfRuns = prev.perfRuns.map((r, i) => ({ shots: [...r.shots.filter((s) => !opts.shots.has(s.id)), ...(ev.perfRuns[i]?.shots ?? [])] }))
  if (selfCheck.length) throw new Error(`shot pack self-check failed:\n  ${selfCheck.join('\n  ')}`)
  ev.errors = errors
  Object.assign(ev, runTests())
  return ev
}

const RUBRIC = `Score each image 0–4 on each dimension. Anchors (4 = a real photo of this train):
- fidelity: 0 not this kind of train; 1 a train of the right kind, wrong shape, livery or cabin layout; 2 shape, livery and layout right, parts generic; 3 a rail fan would name the model and the coach class; 4 indistinguishable from the photo.
- detail: 0 boxes and placeholder shapes; 1 flat untextured surfaces, detail painted on; 2 relief on the large parts only (seats, doors, bogie frame), small parts missing; 3 seams, gaskets, grilles, fasteners, seat stitching, cables and bogie parts where the view distance shows them, no visible tiling; 4 photo-level surface detail.
- richness: 0 one material in one colour; 1 few materials, one colour family; 2 variety, but none of the small things (signs, labels, reading lights, racks, bins, buttons); 3 as many parts, signs and props as the real train; 4 as rich as the photo.
- material: 0 the same plastic sheen everywhere; 1 materials differ only by colour; 2 materials read but light is flat (no contact shadow under seats and props, glass without reflections, metal without highlights); 3 fabric, laminate, metal, rubber and glass read right at this size, light pools and shadows plausible; 4 photo-real. (Checklist: /Users/chen.liang/.orca/bots/fish/skills/ground-scene-realism/SKILL.md)
- completeness: 0 large holes or missing parts; 1 visible gaps, floating or intersecting parts, light leaking through walls; 2 small seams, flicker or z-fighting you notice; 3 none noticed at this size; 4 none even on close look.

On the outside views, compare the body with the photos line by line: panel seams, posts between windows or stripes that the real train does not have count against fidelity and detail, and so do missing ones.`

/** Mean absolute difference of each shot's render against the baseline scorecard's render of that shot. */
async function diffAgainstBaseline(imgDir, baseDir) {
  const browser = await chromium.launch({ headless: true, executablePath: findChromeExecutable(), args: ['--mute-audio'] })
  try {
    const page = await browser.newPage()
    const url = (p) => `data:image/webp;base64,${readFileSync(p).toString('base64')}`
    const diffs = {}
    for (const s of TRAIN_SHOTS) {
      const a = resolve(imgDir, `${s.id}.webp`)
      const b = resolve(baseDir, `${s.id}.webp`)
      if (existsSync(a) && existsSync(b)) diffs[s.id] = (await diffImages(page, url(a), url(b))).meanAbsDiff
    }
    return diffs
  } finally {
    await browser.close()
  }
}

function writeJudgePack(work, ev, carried = {}) {
  const imgDir = resolve(work, 'images')
  const packDir = resolve(work, 'judge', 'pack')
  const keyDir = resolve(work, 'judge-key')
  rmSync(packDir, { recursive: true, force: true })
  rmSync(resolve(work, 'judge', 'answers'), { recursive: true, force: true })
  mkdirSync(packDir, { recursive: true })
  mkdirSync(keyDir, { recursive: true })
  const items = []
  for (const s of TRAIN_SHOTS) {
    if (!existsSync(resolve(imgDir, `${s.id}.webp`)) || carried[s.id]) continue
    if (existsSync(resolve(imgDir, `ref-${s.id}-1-photo.webp`))) {
      const sides = shuffle(['render', 'photo'])
      const file = (k) => (k === 'render' ? `${s.id}.webp` : `ref-${s.id}-1-photo.webp`)
      items.push({ files: { A: file(sides[0]), B: file(sides[1]) }, key: { A: sides[0], B: sides[1], shot: s.id } })
    } else items.push({ files: { A: `${s.id}.webp` }, key: { A: 'render', shot: s.id } })
  }
  const key = {}
  const listed = []
  shuffle(items).forEach((it, n) => {
    const id = `item-${String(n + 1).padStart(2, '0')}`
    key[id] = it.key
    const sides = {}
    for (const [side, file] of Object.entries(it.files)) {
      const name = `${id}-${side}.webp`
      writeFileSync(resolve(packDir, name), readFileSync(resolve(imgDir, file)))
      sides[side] = name
    }
    listed.push({ id, ...sides })
  })
  writeFileSync(resolve(keyDir, 'key.json'), JSON.stringify(key, null, 2))
  const prompt = `# Blind train judge

You judge views of a high-speed train, inside and outside. Some items are a pair (A and B): one is a real photo of the
train, one is a 3D render of a similar view; you are not told which, and the framing differs. Other items are a single
render (A), some at dusk or night with the cabin lights on. Judge the train only (its body, bogies, roof, glass, cabin,
seats, tables, props and lighting), not the landscape behind it. Use only what you see. Do not open any other file in
this folder tree.

${RUBRIC}

For each pair also say which image is the real photo ("real": "A" or "B").
Write your answers as JSON to the path you were given, shaped like:
{ "judge": "<your id>", "items": { "item-01": { "real": "B", "scores": { "A": { ${JUDGED.map((d) => `"${d}": 0`).join(', ')} }, "B": { ... } }, "notes": "one line: the worst problem you see on the train" } } }

Items (files in this folder):
${listed.map((l) => `- ${l.id}: A = ${l.A}${l.B ? `, B = ${l.B}` : ''}`).join('\n')}
`
  writeFileSync(resolve(packDir, 'PROMPT.md'), prompt)
  return { items: listed.length, packDir }
}

function readJudges(work) {
  const key = readJson(resolve(work, 'judge-key', 'key.json'))
  const dir = resolve(work, 'judge', 'answers')
  const carry = readJson(resolve(work, 'judge-key', 'carried.json'))
  const carried = Object.fromEntries(Object.entries(carry?.shots ?? {}).map(([shot, c]) => [shot, c.dims]))
  if (!key) return null
  let answers = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => readJson(resolve(dir, f))) : []
  if (!answers.length && Object.keys(key).length) return null
  if (!answers.length && !Object.keys(carried).length) return null
  if (!answers.length) answers = [{ judge: 'carried', items: {} }]
  const scored = scoreJudges(key, answers, JUDGED, { carried })
  scored.notes = [
    ...answers.flatMap((a) => Object.entries(a.items ?? {}).map(([item, v]) => (v.notes ? `${a.judge} ${key[item]?.shot ?? item}: ${v.notes}` : null)).filter(Boolean)),
    ...(carry?.notes ?? [])
  ]
  if (carry && Object.keys(carried).length) scored.carried = { from: carry.from, maxDiff: carry.maxDiff, diffs: Object.fromEntries(Object.entries(carry.shots).map(([shot, c]) => [shot, c.diff])) }
  return scored
}

const fmt = (v) => (v === null || v === undefined ? '–' : String(v))

function markdown(card, ev, version) {
  const L = []
  L.push(`# Train scorecard: SBB Giruno RABe 501 (player's train), v${version}`)
  L.push('')
  L.push(`Rules: [train-acceptance skill](../../../../../../.agents/skills/train-acceptance/SKILL.md), numbers in \`scripts/lib/trainScore.mjs\`. Target ${TARGET} on every dimension; 4 = a real photo.`)
  L.push(`Verdict: **${card.accepted ? 'accepted' : 'not accepted'}**; total gap ${card.totalGap} levels; merge blocked by: ${card.mergeBlockedBy.length ? card.mergeBlockedBy.join(', ') : 'nothing'}.`)
  L.push('')
  L.push('| Dimension | Score | Gap to 3 | Measured | Judges (median, agreement) | Binding cause |')
  L.push('| --- | --- | --- | --- | --- | --- |')
  for (const d of card.dimensions) {
    const j = ev.judges?.dims?.[d.id]
    L.push(`| ${d.name}${d.blocksMerge ? ' (blocks merge)' : ''} | **${fmt(d.score)}** | ${d.gap} | ${fmt(d.measured)} | ${j ? `${fmt(j.median)} (${fmt(j.agreement)})` : '–'} | ${d.binding.map((c) => c.cause).join('; ') || '–'} |`)
  }
  L.push('')
  L.push(card.frameShareVersion ? `## Top causes (route frame share × gap first; shares from \`docs/landscape/frame-share/route.json\`, v${card.frameShareVersion})` : '## Top causes (largest gap first)')
  L.push('')
  card.topCauses.forEach((c, i) => L.push(`${i + 1}. **${c.dimension}** (caps at ${c.level}, −${c.lost}${c.rank !== undefined && c.rank !== null ? `; ${c.classes.join(' + ')}: route ${Math.round(c.routeShare * 100)} %, seat ${Math.round(c.seatShare * 100)} %, rank ${c.rank}` : ''}): ${c.cause}`))
  const rest = card.allCauses.slice(3)
  if (rest.length) L.push('', 'Other causes: ' + rest.map((c) => `${c.dimension} ≤ ${c.level}: ${c.cause}`).join('; '))
  L.push('')
  L.push('## Shots')
  L.push('')
  L.push('| Shot | Train pixels % | Edge density | Palette bins | fps (capped) | uncapped avg ms | uncapped p95 ms | draws | frame triangles | train triangles |')
  L.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const s of TRAIN_SHOTS) {
    const m = ev.shots.find((x) => x.shot === s.id)
    const p = ev.perf.shots.find((x) => x.id === s.id)
    if (!m) continue
    L.push(`| ${s.id} | ${m.maskPct} | ${m.edgeDensity} | ${m.paletteBins} | ${p ? `${p.fps.mean}` : '–'} | ${p ? `${p.gpuAvgMs.mean} ± ${p.gpuAvgMs.spread}` : '–'} | ${p ? `${p.gpuP95Ms.mean} ± ${p.gpuP95Ms.spread}` : '–'} | ${p?.drawCalls.max ?? '–'} | ${p ? `${Math.round(p.triangles.mean / 1000)}k` : '–'} | ${m.trainTriangles ? `${Math.round(m.trainTriangles.total / 1000)}k` : '–'} |`)
  }
  L.push('')
  for (const s of TRAIN_SHOTS) if (ev.shots.some((x) => x.shot === s.id)) L.push(`![${s.id}](./${s.id}.webp)`)
  L.push('')
  L.push('## Reference photos (SBB RABe 501 Giruno, Wikimedia Commons)')
  L.push('')
  L.push('| Shot | Photo | Author, licence | Colour distance | Edge density render / photo | Palette bins render / photo |')
  L.push('| --- | --- | --- | --- | --- | --- |')
  for (const r of ev.refs) {
    if (r.error) L.push(`| ${r.shot} | ${r.title} | – | fetch failed: ${r.error} | | |`)
    else L.push(`| ${r.shot} | [${r.title}](${r.page}) | ${r.author}, ${r.licence} | ${fmt(r.colourDist)} | ${r.edgeRatio !== undefined ? `${r.edgeRender} / ${r.edgePhoto} (${r.edgeRatio}×)` : '–'} | ${r.paletteRatio !== undefined ? `${r.paletteRender} / ${r.palettePhoto}` : '–'} |`)
  }
  L.push('', `Colour, edge and palette numbers compare whole frames for ${AUTO_REF_SHOTS.join(', ')} only (cabin fills both frames). Photo-to-photo colour distance (the noise floor fidelity is measured against): ${Object.entries(ev.refNoise ?? {}).map(([k, v]) => `${k} ${v}`).join(', ') || '–'}. Missing references: ${(ev.missingRefs ?? []).join(', ') || 'none'}.`)
  L.push('')
  for (const s of TRAIN_SHOTS) if (ev.refs.some((r) => r.shot === s.id && !r.error)) L.push(`![${s.id} vs photo](./ref-${s.id}.webp)`)
  L.push('')
  L.push('## Material and light (cabin of the car the player sits in)')
  L.push('')
  L.push('| Material | Triangles | Maps | Roughness | Receives shadow |')
  L.push('| --- | --- | --- | --- | --- |')
  for (const m of ev.materials.filter((r) => r.layer === 'player-active').slice(0, 16)) L.push(`| ${m.material} | ${Math.round(m.triangles / 100) / 10}k | ${m.maps.join(', ') || 'none'} | ${fmt(m.roughness)} | ${Math.round(((m.receiveShadowTriangles ?? 0) / m.triangles) * 100)} % |`)
  L.push('')
  L.push('Light: ' + (ev.light ?? []).map((l) => `${l.shot} mean luma ${l.meanLuma}, crushed ${l.crushedPct} %, blown ${l.blownPct} %`).join('; '))
  L.push('')
  L.push('## Completeness and stability')
  L.push('')
  L.push(`Static interior gate: ${ev.interiors?.ok ? 'pass' : `fail (${ev.interiors?.detail ?? 'not run'})`}. Camera clearance (0.55 m) in window shots: ${(ev.viewpoints ?? []).map((v) => `${v.shot} ${v.occluded ? `blocked by ${v.hit}` : 'clear'}`).join(', ')}.`)
  L.push(`Stability tests (${ev.stability?.tests?.join(', ')}): ${ev.stability?.ok ? 'pass' : `fail (${ev.stability?.failed})`}.`)
  for (const [who, rows] of Object.entries(ev.partsSweep ?? {})) L.push(`Live LOD sweep, ${who} train: ${rows.map((r) => `${r.label} ${r.parts} parts${r.changed ? ' (changed)' : ''}`).join(', ')}.`)
  L.push('')
  L.push(`## Performance (${ev.perf.runs} run${ev.perf.runs === 1 ? '' : 's'}; mean ± spread = max − min over runs)`)
  L.push('')
  L.push(`Cost is measured, not estimated: uncapped frame time (vsync off, no 45 fps cap) must stay under ${GPU_BUDGET_MS} ms, the 45 fps frame. Train triangles are reported, not capped (proxy only; ${TRAIN_TRIANGLES / 1000}k is the note level). Scenery over its own 850k frame limit (landscape scorecard, not a train cap): ${sceneryOverBudget(ev).map((x) => `${x.shot} ${Math.round(x.triangles / 1000)}k (${x.ratio}×)`).join(', ') || 'none'}.`)
  L.push('')
  L.push(`Budgets: ${ev.perf.budgets?.ok ? 'pass' : 'fail'}${ev.perf.budgets?.initialJsGzipKb ? `, initial JS ${ev.perf.budgets.initialJsGzipKb} KB gzip` : ''}. Console/page errors: ${ev.perf.errors.length}.`)
  if (ev.judges) {
    L.push('')
    L.push(`## Blind judges (${ev.judges.judges} kept, ${ev.judges.dropped.length} dropped for scoring photos below 3)`)
    L.push('')
    L.push(`Real photo spotted in ${fmt(ev.judges.photoSpotted === null ? null : Math.round(ev.judges.photoSpotted * 100))} % of pairs.`)
    L.push('')
    L.push('| Dimension | Median of shot medians | Per judge (mean) | Photo median | Agreement (pairs within 1) |')
    L.push('| --- | --- | --- | --- | --- |')
    for (const d of JUDGED) {
      const j = ev.judges.dims[d]
      L.push(`| ${d} | ${fmt(j.median)} | ${j.perJudge.join(', ')} | ${fmt(j.photoMedian)} | ${fmt(j.agreement)} |`)
    }
    L.push('')
    if (ev.judges.carried) L.push(`Not judged again (render within ${ev.judges.carried.maxDiff}/255 mean difference of v${ev.judges.carried.from}, earlier score kept): ${Object.entries(ev.judges.carried.diffs).map(([shot, d]) => `${shot} (${d})`).join(', ')}.`, '')
    L.push('Judge notes: ' + ev.judges.notes.slice(0, 40).join(' · '))
  }
  return L.join('\n') + '\n'
}

export async function main(argv) {
  const opts = parseArgs(argv)
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version
  const st = await planStation(ROUTE.station)
  const routeS = st.lapStopS + ROUTE.afterM
  const work = resolve('.verify/train')
  mkdirSync(work, { recursive: true })
  const evPath = resolve(work, 'evidence.json')
  let captured
  if (opts.skipCapture) {
    captured = readJson(evPath)?.captured
    if (!captured) throw new Error(`no captured evidence at ${evPath}; run without --skip-capture`)
  } else captured = await capture(opts, routeS, work, readJson(evPath)?.captured ?? null)
  const ev = { ...captured, perf: { runs: captured.perfRuns.length, shots: summariseTrainRuns(captured.perfRuns), budgets: captured.budgets, errors: captured.errors ?? [] } }
  ev.judges = readJudges(work)
  ev.frameShare = readRouteFrameShare()
  writeFileSync(evPath, JSON.stringify({ captured }, null, 1))
  const baseline = opts.baseline ? readJson(opts.baseline) : null
  let carried = {}
  if (!(opts.skipCapture && !opts.repack)) {
    rmSync(resolve(work, 'judge-key', 'carried.json'), { force: true })
    if (baseline?.evidence?.judges) {
      const diffs = await diffAgainstBaseline(resolve(work, 'images'), dirname(opts.baseline))
      carried = carriedJudgeScores(baseline.evidence.judges, diffs)
      const shotOf = (note) => note.split(' ')[1]?.replace(/:$/, '')
      mkdirSync(resolve(work, 'judge-key'), { recursive: true })
      writeFileSync(resolve(work, 'judge-key', 'carried.json'), JSON.stringify({
        from: baseline.version,
        maxDiff: UNCHANGED_SHOT_MAX_DIFF,
        shots: Object.fromEntries(Object.entries(carried).map(([shot, dims]) => [shot, { diff: diffs[shot], dims }])),
        notes: (baseline.evidence.judges.notes ?? []).filter((n) => carried[shotOf(n)])
      }, null, 2))
      console.log(`[train] render diff against v${baseline.version}: ${Object.entries(diffs).map(([s, d]) => `${s} ${d}`).join(', ')}; kept earlier judged score for ${Object.keys(carried).join(', ') || 'no shot'}`)
    }
  }
  const card = scoreTrain(ev, { baseline })
  const outDir = opts.outDir ?? resolve('docs/landscape/train/evidence', version, 'score')
  rmSync(outDir, { recursive: true, force: true })
  mkdirSync(outDir, { recursive: true })
  const imgDir = resolve(work, 'images')
  const keepImgs = [...TRAIN_SHOTS.map((s) => `${s.id}.webp`), ...TRAIN_SHOTS.map((s) => `ref-${s.id}.webp`)]
  for (const f of keepImgs) if (existsSync(resolve(imgDir, f))) writeFileSync(resolve(outDir, f), readFileSync(resolve(imgDir, f)))
  const pack = opts.skipCapture && !opts.repack ? null : writeJudgePack(work, ev, carried)
  const scorecard = {
    profile: 'train',
    model: 'sbb-giruno-rabe501',
    version,
    commit: spawnSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).stdout.trim(),
    generated: new Date().toISOString(),
    route: { ...ROUTE, routeS },
    ...card,
    evidence: { shots: ev.shots, refs: ev.refs, refNoise: ev.refNoise, light: ev.light, viewpoints: ev.viewpoints, partsSweep: ev.partsSweep, perf: ev.perf, stability: ev.stability, interiors: ev.interiors, judges: ev.judges, materials: ev.materials.slice(0, 40), missingRefs: ev.missingRefs }
  }
  writeFileSync(resolve(outDir, 'scorecard.json'), JSON.stringify(scorecard, null, 1) + '\n')
  writeFileSync(resolve(outDir, 'scorecard.md'), markdown(card, ev, version))
  console.log(`[train] ${card.dimensions.map((d) => `${d.id} ${fmt(d.score)}`).join(', ')}; ${card.accepted ? 'ACCEPTED' : 'NOT ACCEPTED'}; merge blocked by ${card.mergeBlockedBy.join(', ') || 'nothing'}`)
  card.topCauses.forEach((c, i) => console.log(`  ${i + 1}. ${c.dimension} ≤ ${c.level}: ${c.cause}`))
  console.log(`[train] scorecard -> ${outDir}`)
  if (pack) console.log(`[train] judge pack (${pack.items} items) -> ${pack.packDir}; put answers in ${resolve(work, 'judge', 'answers')} and rerun with --skip-capture`)
}
