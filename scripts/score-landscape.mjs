/**
 * Landscape acceptance scorecard (.agents/skills/landscape-acceptance/SKILL.md). Real WebGPU renders only.
 *
 *   npm run score:landscape -- --station zurich-hb                    # capture, score, write the scorecard
 *   npm run score:landscape -- --station zurich-hb --runs 3           # shot pack runs for the performance spread
 *   npm run score:landscape -- --station zurich-hb --approach         # add the approach, dwell and departure run
 *   npm run score:landscape -- --station zurich-hb --skip-capture     # rescore .verify/landscape/<id> (e.g. after judges answered)
 *   npm run score:landscape -- --station zurich-hb --baseline <scorecard.json>   # flag regressions against a baseline
 *   npm run score:landscape -- --station zurich-hb --parts sweep,refs # recapture only these parts (runs, layout, tests, near, sweep, refs, roads)
 *   npm run score:landscape -- --train                                # the train profile (scripts/score-train.mjs)
 *
 * Writes .verify/landscape/<id>/ (evidence, judge pack, answer key) and
 * docs/landscape/stations/evidence/<version>/<id>/score/ (scorecard.json, scorecard.md, side-by-sides).
 */

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'
import { dataUrlBytes } from './lib/imageDiff.mjs'
import { compose, fetchImage, freePort, pixels, readJson, shuffle } from './lib/scoreShared.mjs'
import { classColours, readFrameClasses, readRouteFrameShare } from './lib/frameShare.mjs'
import {
  photoUsable,
  denoise,
  diffMask,
  stableDiff,
  histogramDistance,
  horizonAudit,
  sweepBins,
  colourHistogram,
  paletteRichness,
  edgeDensity,
  photoNonSkyMask,
  shotMeasures,
  skylineFromMask,
  skylineIoU,
  visibleLayerMask
} from './lib/landscapeMetrics.mjs'
import { LANDSCAPE_JUDGED as JUDGED, TARGET, scoreJudges, scoreLandscape, summariseRuns } from './lib/landscapeScore.mjs'
import { assertFrame, sameFrame } from '../tools/station-refs/lib/geo.mjs'
import { viewpointsInFrame } from '../tools/station-refs/lib/viewpoints.mjs'
import { captureRoads } from './lib/roadCapture.mjs'
import { applyShot, buildShots, pinFrames, planStation, readOsm, waitStationReady } from './verify-stations.mjs'

const ANALYSIS_W = 480
const SWEEP_STEP_DEG = 30
const SWEEP_VFOV_DEG = 30
const SWEEP_EYE_M = 25
const BAND_DIFF = 3
/** Share of a sweep frame's width that covers its own 30° step, so the strips join without overlap. */
const SWEEP_CROP = (2 * Math.tan((SWEEP_STEP_DEG / 2) * (Math.PI / 180))) / (2 * Math.tan((SWEEP_VFOV_DEG / 2) * (Math.PI / 180)) * (1440 / 900))
const NEAR_SHOTS = ['arrive', 'depart', 'exterior', 'aerial']
const JUDGE_SHOTS = ['arrive', 'depart', 'exterior', 'aerial', 'skyline']
const SIDE_W = 640
const ALL_PARTS = ['runs', 'route', 'layout', 'tests', 'near', 'sweep', 'refs', 'roads']

function parseArgs(argv) {
  const o = { station: 'zurich-hb', runs: 1, approach: false, skipCapture: false, baseline: null, earthView: null, port: 4191, outDir: null, parts: new Set(ALL_PARTS) }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--station' && argv[i + 1]) o.station = argv[++i]
    else if (a === '--runs' && argv[i + 1]) o.runs = Math.max(1, Number(argv[++i]) || 1)
    else if (a === '--approach') o.approach = true
    else if (a === '--skip-capture') o.skipCapture = true
    else if (a === '--baseline' && argv[i + 1]) o.baseline = resolve(argv[++i])
    else if (a === '--earth-view' && argv[i + 1]) o.earthView = argv[++i]
    else if (a === '--port' && argv[i + 1]) o.port = Number(argv[++i]) || o.port
    else if (a === '--out-dir' && argv[i + 1]) o.outDir = resolve(argv[++i])
    else if (a === '--parts' && argv[i + 1]) o.parts = new Set(argv[++i].split(',').map((p) => p.trim()).filter((p) => ALL_PARTS.includes(p)))
  }
  return o
}

function runNode(args, label) {
  console.log(`[score] ${label}: node ${args.join(' ')}`)
  const res = spawnSync(process.execPath, args, { stdio: 'inherit' })
  return res.status === 0
}

/** Band masks as black-on-white PNG data URLs, for checking what the sweep counted as band. */
async function bandOnly(page, frames) {
  return Promise.all(
    frames.map((f) =>
      page.evaluate(
        ({ w, h, b64 }) => {
          const m = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
          const c = document.createElement('canvas')
          c.width = w
          c.height = h
          const ctx = c.getContext('2d')
          const img = ctx.createImageData(w, h)
          for (let p = 0; p < m.length; p++) {
            const v = m[p] ? 30 : 235
            img.data.set([v, v, v, 255], p * 4)
          }
          ctx.putImageData(img, 0, 0)
          return c.toDataURL('image/png')
        },
        { w: f.w, h: f.h, b64: Buffer.from(f.band).toString('base64') }
      )
    )
  )
}

async function frameAt(page, shot, st, frames = 12) {
  await applyShot(page, shot, null)
  await pinFrames(page, shot, frames)
  return page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())
}

async function isolate(page, mode) {
  return page.evaluate((mode) => window.__CHILL_WINDOW_ENGINE__.setLandscapeIsolationForTest(mode), mode)
}

/** Full, sky-only (twice, to see the noise) and one-layer renders of the same camera, each after the same frames. */
async function layered(page, shot, st, layer, frames = 12) {
  const full = await frameAt(page, shot, st, frames)
  await isolate(page, 'sky')
  const sky = await frameAt(page, shot, st, frames)
  let layerPng = null
  if (await isolate(page, layer)) layerPng = await frameAt(page, shot, st, frames)
  await isolate(page, 'sky')
  const sky2 = await frameAt(page, shot, st, frames)
  await isolate(page, null)
  return { full, sky, sky2, layer: layerPng }
}

async function settle(page, shot, st) {
  await applyShot(page, shot, null)
  await waitFrames(page, 60)
  if (!(await waitStationReady(page, st.id, 60_000, st.lapStopS))) console.warn(`[score] ${shot.id}: surroundings not ready`)
  await pinFrames(page, shot, 20)
}

function viewpointShot(vp, st) {
  return {
    id: vp.id,
    camera: 'exterior',
    stationNumber: st.lapNumber,
    localHours: 14.5,
    weather: 'clear',
    wetness: 0.1,
    ext: { distanceM: 1, fov: vp.pano ? 60 : Math.min(75, vp.fovDeg ?? 65), targetAlongTrainM: vp.along, ground: { leftM: vp.left, eyeM: vp.eyeM ?? 2.2, headingRelDeg: vp.headingRelDeg, pitchDeg: 0 } }
  }
}

/** Partial runs and --skip-capture must not promote local coordinates from an older card. */
export function currentReferences(prev, target) {
  if (!prev || (prev.referenceFrame && sameFrame(prev.referenceFrame, target))) return prev
  return {
    ...prev,
    refs: [],
    missingRefs: [{ shot: 'all', how: 'Recapture photos with --parts refs in the current station frame' }],
    roads: { missing: 'IoU N/A for cached evidence without a matching station frame. Recapture with --parts roads' }
  }
}

async function capture(opts, st, osm, work, prev) {
  const want = (p) => opts.parts.has(p)
  for (let k = 1; want('runs') && k <= opts.runs; k++) {
    const dir = resolve(work, `run-${k}`)
    runNode(['scripts/verify-stations.mjs', '--station', st.id, '--out-dir', dir, '--port', String(await freePort(opts.port + k)), ...(opts.earthView ? ['--earth-view', opts.earthView] : [])], `shot pack run ${k}/${opts.runs}`)
  }
  if (want('route')) runNode(['scripts/verify-route-stability.mjs', '--out-dir', resolve(work, 'route'), '--port', String(await freePort(opts.port + 22))], 'route stability run')
  if (want('layout')) runNode(['scripts/verify-stations.mjs', '--station', st.id, '--layout', '--out-dir', resolve(work, 'layout'), '--port', String(await freePort(opts.port + 20))], 'layout')
  if (opts.approach && want('runs')) runNode(['scripts/verify-stations.mjs', '--station', st.id, '--approach', '--out-dir', resolve(work, 'approach'), '--port', String(await freePort(opts.port + 21))], 'approach')
  let stability = prev?.stability ?? null
  let budgetsRow = prev?.budgets ?? null
  if (want('tests')) {
    const stab = spawnSync('npx', ['vitest', 'run', 'src/__tests__/renderStability.test.ts', 'src/__tests__/stationRings.test.ts'], { encoding: 'utf8' })
    const stabOut = `${stab.stdout}\n${stab.stderr}`
    const failedLine = stabOut.split('\n').find((l) => /Tests .*failed/.test(l))
    stability = { ok: stab.status === 0, tests: ['renderStability.test.ts', 'stationRings.test.ts'], failed: failedLine?.trim() ?? null }
    const budgets = spawnSync(process.execPath, ['scripts/ci/check-budgets.mjs'], { encoding: 'utf8' })
    const budgetOut = `${budgets.stdout}\n${budgets.stderr}`
    const gz = /initial JS[^\n]*?([\d.]+)\s*KB/i.exec(budgetOut)
    budgetsRow = { ok: budgets.status === 0, detail: budgetOut.split('\n').filter((l) => /fail|over|exceed/i.test(l)).slice(0, 3).join('; ') || null, initialJsGzipKb: gz ? Number(gz[1]) : null }
  }

  const imgDir = resolve(work, 'images')
  mkdirSync(imgDir, { recursive: true })
  const errors = []
  const preview = await startPreview(await freePort(opts.port))
  let browser
  const ev = { referenceFrame: osm.frame, horizonBins: prev?.horizonBins ?? null, hasKit: prev?.hasKit ?? null, near: prev?.near ?? [], refs: prev?.refs ?? [], materials: prev?.materials ?? [], horizon: prev?.horizon ?? null, missingRefs: prev?.missingRefs ?? null, groundContact: prev?.groundContact ?? null, roads: prev?.roads ?? null }
  if (!['near', 'sweep', 'refs', 'roads'].some(want)) return { ...ev, errors: prev?.errors ?? [], stability, budgets: budgetsRow }
  try {
    const launched = await launchWebGpuBrowser({ width: 1440, height: 900, dpr: 1.5 })
    browser = launched.browser
    const page = await launched.context.newPage()
    page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
    page.on('pageerror', (e) => errors.push(`page: ${e.message || e}`))
    await page.goto(preview.url, { waitUntil: 'networkidle' })
    await waitForEngine(page)
    if (!(await page.evaluate(() => typeof window.__CHILL_WINDOW_ENGINE__.setLandscapeIsolationForTest === 'function'))) throw new Error(`the preview at ${preview.url} is not this checkout's build (no landscape test hooks); run npm run build`)
    await waitFrames(page, 60)
    const shots = buildShots(st, osm)
    ev.hasKit = await page.evaluate((id) => Boolean(window.__CHILL_WINDOW_ENGINE__.hasStationKitForTest(id)), st.id)

    // Near shots: the visible station kit (or every non-sky pixel without a kit) for detail and richness.
    const materials = new Map()
    if (want('near')) ev.near = []
    for (const id of want('near') ? NEAR_SHOTS : []) {
      const shot = shots.find((s) => s.id === id)
      if (!shot) continue
      await settle(page, shot, st)
      const r = await layered(page, shot, st, 'stationKits')
      const h = Math.round((ANALYSIS_W * 900) / 1440)
      const full = await pixels(page, r.full, ANALYSIS_W, h)
      const sky = await pixels(page, r.sky, ANALYSIS_W, h)
      const kit = r.layer ? await pixels(page, r.layer, ANALYSIS_W, h) : null
      const mask = kit && ev.hasKit ? visibleLayerMask(full, kit, sky) : diffMask(full, sky)
      const m = shotMeasures(full, mask)
      const { hist, ...rest } = m
      ev.near.push({ id, maskSource: kit && ev.hasKit ? 'stationKits' : 'nonSky', ...rest })
      writeFileSync(resolve(imgDir, `${id}.webp`), await compose(page, [r.full], { width: 960 }))
      for (const row of await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getLandscapeMaterialAuditForTest())) {
        const key = `${row.layer}|${row.material}|${row.trisPerInstance}`
        const prev = materials.get(key)
        if (!prev || row.triangles > prev.triangles) materials.set(key, row)
      }
      console.log(`[score] near ${id}: mask ${rest.maskPct} % edges ${rest.edgeDensity} periodicity ${rest.periodicity} palette ${rest.paletteBins}`)
    }
    if (want('near')) ev.materials = [...materials.values()].sort((a, b) => b.triangles - a.triangles)

    // 360° horizon sweep: level camera 25 m above the stop, 30° apart (the 30° vertical field is 46° wide).
    const frames = []
    const fulls = []
    for (let az = 0; want('sweep') && az < 360; az += SWEEP_STEP_DEG) {
      const shot = { id: `sweep-${az}`, camera: 'exterior', stationNumber: st.lapNumber, localHours: 14.5, weather: 'clear', wetness: 0.1, ext: { distanceM: 1, fov: SWEEP_VFOV_DEG, targetAlongTrainM: 0, ground: { leftM: 0, eyeM: SWEEP_EYE_M, headingRelDeg: az, pitchDeg: 0 } } }
      if (az === 0) await settle(page, shot, st)
      const r = await layered(page, shot, st, 'horizon')
      const h = Math.round((ANALYSIS_W * 900) / 1440)
      const full = await pixels(page, r.full, ANALYSIS_W, h)
      const sky = await pixels(page, r.sky, ANALYSIS_W, h)
      const sky2 = await pixels(page, r.sky2, ANALYSIS_W, h)
      const band = r.layer ? denoise(stableDiff(await pixels(page, r.layer, ANALYSIS_W, h), sky, sky2, BAND_DIFF), ANALYSIS_W, h) : new Uint8Array(ANALYSIS_W * h)
      frames.push({ w: ANALYSIS_W, h, band, nonSky: denoise(stableDiff(full, sky, sky2, 6), ANALYSIS_W, h), headingDeg: (osm.frame.travelBearingDeg + az) % 360 })
      fulls.push(r.full)
    }
    if (want('sweep')) {
    const bins = sweepBins(frames, { vfovDeg: SWEEP_VFOV_DEG })
    ev.horizon = horizonAudit(bins, osm.rings?.skyline)
    ev.horizonBins = bins
    console.log(`[score] horizon: band ${ev.horizon.bandCoveragePct} % gap ${ev.horizon.visibleGapPct} % floating ${ev.horizon.floatingPct} % overshoot ${ev.horizon.overshootPct} % holes ${ev.horizon.holePct} % rms ${ev.horizon.bandRmsDeg}°`)
    const flagged = new Set(ev.horizon.profile.filter((p) => p[4]).map((p) => p[0]))
    const half = fulls.length / 2
    for (let i = 0; i < 2; i++) {
      const marks = []
      for (let j = 0; j < half; j++) {
        const f = frames[i * half + j]
        const th = Math.tan((SWEEP_VFOV_DEG / 2) * (Math.PI / 180)) * (f.w / f.h)
        let x0 = -1
        for (let x = 0; x <= f.w; x++) {
          const brg = f.headingDeg + (Math.atan((((x + 0.5) / f.w) - 0.5) * 2 * th) * 180) / Math.PI
          const on = x < f.w && flagged.has(Math.floor((((brg % 360) + 360) % 360) / 2) * 2)
          if (on && x0 < 0) x0 = x
          if (!on && x0 >= 0) {
            marks.push([j, x0, x - 1, f.w])
            x0 = -1
          }
        }
      }
      const labels = frames.slice(i * half, i * half + half).map((f) => `${Math.round(f.headingDeg)}°`)
      writeFileSync(resolve(imgDir, `horizon-sweep-${i + 1}.webp`), await compose(page, fulls.slice(i * half, i * half + half), { width: 1800, labels, marks, cropFrac: SWEEP_CROP }))
      writeFileSync(resolve(imgDir, `horizon-plain-${i + 1}.webp`), await compose(page, fulls.slice(i * half, i * half + half), { width: 1800, cropFrac: SWEEP_CROP }))
      writeFileSync(resolve(imgDir, `horizon-band-${i + 1}.webp`), await compose(page, await bandOnly(page, frames.slice(i * half, i * half + half)), { width: 1800, labels, cropFrac: SWEEP_CROP }))
    }
    }

    // Matched viewpoints: render from the photo's camera and compare.
    const vps = readJson(resolve('docs/landscape/stations/refs', `${st.id}.viewpoints.json`))
    if (want('refs')) {
      ev.missingRefs = vps?.missing ?? [{ shot: 'all', how: `npm run refs:stations -- viewpoints --only ${st.id}` }]
      ev.refs = []
    }
    for (const vp of want('refs') && vps ? viewpointsInFrame(vps, osm.frame) : []) {
      let photoUrl
      try {
        photoUrl = await fetchImage(vp.image, resolve('.cache/landscape-refs', st.id))
      } catch (err) {
        ev.refs.push({ id: vp.id, error: String(err.message ?? err) })
        continue
      }
      const shot = viewpointShot(vp, st)
      await settle(page, shot, st)
      const r = await layered(page, shot, st, 'stationKits')
      const h = Math.round((ANALYSIS_W * 900) / 1440)
      const full = await pixels(page, r.full, ANALYSIS_W, h)
      const sky = await pixels(page, r.sky, ANALYSIS_W, h)
      const crop = vp.pano ? { wFrac: 60 / 360, cxFrac: 0.5, cyFrac: 0.5 } : null
      const photo = await pixels(page, photoUrl, ANALYSIS_W, h, crop)
      const renderMask = denoise(stableDiff(full, sky, await pixels(page, r.sky2, ANALYSIS_W, h), 6), ANALYSIS_W, h)
      const classMask = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureClassMaskForTest?.())
      const byClass = classMask?.png ? classColours(full, await pixels(page, classMask.png, ANALYSIS_W, h), readFrameClasses()) : null
      const photoMask = photoNonSkyMask(photo)
      const usable = photoUsable(photo, photoMask)
      if (!usable.ok) {
        ev.refs.push({ id: vp.id, source: vp.source, page: vp.page, licence: vp.licence, captured: vp.captured, unusable: usable.why })
        console.log(`[score] ref ${vp.id}: left out, ${usable.why}`)
        continue
      }
      const rh = colourHistogram(full, renderMask)
      const ph = colourHistogram(photo, photoMask)
      const re = edgeDensity(full, renderMask)
      const pe = edgeDensity(photo, photoMask)
      const rp = paletteRichness(rh).bins
      const pp = paletteRichness(ph).bins
      const row = {
        id: vp.id,
        source: vp.source,
        page: vp.page,
        licence: vp.licence,
        captured: vp.captured,
        pano: vp.pano,
        along: vp.along,
        left: vp.left,
        headingDeg: vp.headingDeg,
        colourDist: histogramDistance(rh, ph),
        edgeRender: re,
        edgePhoto: pe,
        edgeRatio: re !== null && pe ? Math.round((re / pe) * 100) / 100 : null,
        paletteRender: rp,
        palettePhoto: pp,
        paletteRatio: pp ? Math.round((rp / pp) * 100) / 100 : null,
        renderByClass: byClass,
        skylineIoU: photoMask ? skylineIoU(skylineFromMask(renderMask, full.w, full.h), skylineFromMask(photoMask, photo.w, photo.h)) : null
      }
      ev.refs.push(row)
      const photoCrop = await page.evaluate(
        async ({ src, crop }) => {
          if (!crop) return src
          const img = await new Promise((res) => {
            const i = new Image()
            i.onload = () => res(i)
            i.src = src
          })
          const sw = img.width * crop.wFrac
          const sh = sw * (900 / 1440)
          const c = document.createElement('canvas')
          c.width = 1440
          c.height = 900
          c.getContext('2d').drawImage(img, img.width / 2 - sw / 2, img.height / 2 - sh / 2, sw, sh, 0, 0, 1440, 900)
          return c.toDataURL('image/jpeg', 0.9)
        },
        { src: photoUrl, crop }
      )
      writeFileSync(resolve(imgDir, `ref-${vp.id}.webp`), await compose(page, [r.full, photoCrop], { width: SIDE_W * 2, labels: ['render', `${vp.source} ${vp.captured ?? ''} (${vp.licence})`], quality: 0.62 }))
      writeFileSync(resolve(imgDir, `ref-${vp.id}-render.webp`), await compose(page, [r.full], { width: 960 }))
      writeFileSync(resolve(imgDir, `ref-${vp.id}-photo.webp`), await compose(page, [photoCrop], { width: 960 }))
      console.log(`[score] ref ${vp.id}: colour ${row.colourDist} edges ${row.edgeRatio}× palette ${row.paletteRatio}× skyline ${row.skylineIoU}`)
    }
    const streets = readJson(resolve('docs/landscape/stations/streets', `${st.id}.json`))
    const kit = readJson(resolve('public/stations', `${st.id}.json`))
    if (want('roads') && streets && kit && ev.hasKit) {
      ev.roads = await captureRoads(page, st, streets, osm.frame, kit, {
        frameAt,
        settle,
        isolate,
        pose: (p, shot) => frameAt(p, shot, st, 6),
        writeImage: async (name, url, recompress = false) => writeFileSync(resolve(imgDir, name), recompress ? await compose(page, [url], { width: 960 }) : dataUrlBytes(url))
      })
    } else if (want('roads')) ev.roads = { missing: !streets ? `no street channel: npm run refs:stations -- streets --only ${st.id}` : 'no station kit loaded' }
    ev.groundContact = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.auditGroundContact())
  } finally {
    await browser?.close()
    preview.stop()
  }
  ev.errors = errors
  ev.stability = stability
  ev.budgets = budgetsRow
  return ev
}

function collectEvidence(work, captured, osm) {
  const runs = readdirSync(work)
    .filter((d) => /^run-\d+$/.test(d))
    .map((d) => readJson(resolve(work, d, 'report.json')))
    .filter(Boolean)
  const layout = readJson(resolve(work, 'layout', 'report-layout.json'))?.layout?.summary ?? null
  const approach = readJson(resolve(work, 'approach', 'report-approach.json'))?.approach ?? null
  const shots = summariseRuns(runs)
  const route = readJson(resolve(work, 'route', 'report-route.json'))
  const worstGround = runs.flatMap((r) => r.shots ?? []).reduce((a, s) => ({ floatingTreeCount: Math.max(a.floatingTreeCount, s.groundContact?.floatingTreeCount ?? 0), outOfTerrainBoundsTrees: Math.max(a.outOfTerrainBoundsTrees, s.groundContact?.outOfTerrainBoundsTrees ?? 0) }), { floatingTreeCount: 0, outOfTerrainBoundsTrees: 0 })
  const shotErrors = runs.flatMap((r) => (r.failures ?? []).filter((f) => /^(console|page):/.test(f)))
  return {
    ...captured,
    horizon: captured.horizonBins ? horizonAudit(captured.horizonBins, osm.rings?.skyline) : captured.horizon,
    layout,
    groundContact: worstGround,
    perf: { runs: runs.length, shots, approach, route, budgets: captured.budgets, errors: [...(captured.errors ?? []), ...shotErrors] }
  }
}

const RUBRIC = `Score each image 0–4 on each dimension. Anchors (4 = a real photo of the place):
- fidelity: 0 not this kind of place; 1 right kind of place, wrong layout and colours; 2 layout right, buildings generic; 3 a local would recognise the spot; 4 indistinguishable from the place.
- detail: 0 placeholder shapes (boxes, diamond trees); 1 flat walls with a painted window grid; 2 some relief (window depth or cornices) on the nearest row only; 3 window depth, cornices, balconies, shopfronts and roof detail where the view distance shows them, no visible tiling; 4 photo-level surface detail.
- richness: 0 one building and one tree repeated; 1 a few colours, the same facade side by side; 2 some variety, street life missing; 3 varied facades, roofs, trees and street props as the place has them; 4 as rich as the photo.
- material: 0 everything the same plastic sheen; 1 materials only differ by colour; 2 materials read but light is flat (no contact shadow, wrong reflections); 3 materials and light read right at this size; 4 photo-real. (Checklist: /Users/chen.liang/.orca/bots/fish/skills/ground-scene-realism/SKILL.md)
- completeness: 0 large holes or missing horizon; 1 visible gaps, floating or buried objects; 2 small gaps or seams you notice; 3 none noticed at this size; 4 none even on close look.
- roads (from the window and from the air; null when no street is visible): 0 no streets or random strips; 1 patchy road pieces stitched together, gaps or overlaps, all roads one width; 2 the network reads but junctions show seams or notches, or signals, crossings and tram tracks are missing where a city has them; 3 reads as the real street network: main roads clearly wider, each junction one surface, signals, crossings and tram tracks where expected; 4 as in a photo.`

function writeJudgePack(work, evidence) {
  const imgDir = resolve(work, 'images')
  const packDir = resolve(work, 'judge', 'pack')
  const keyDir = resolve(work, 'judge-key')
  rmSync(packDir, { recursive: true, force: true })
  rmSync(resolve(work, 'judge', 'answers'), { recursive: true, force: true })
  mkdirSync(packDir, { recursive: true })
  mkdirSync(keyDir, { recursive: true })
  const items = []
  for (const r of evidence.refs.filter((x) => !x.error && !x.unusable)) {
    const sides = shuffle(['render', 'photo'])
    items.push({ files: { A: `ref-${r.id}-${sides[0]}.webp`, B: `ref-${r.id}-${sides[1]}.webp` }, key: { A: sides[0], B: sides[1] } })
  }
  for (const id of JUDGE_SHOTS) if (existsSync(resolve(imgDir, `${id}.webp`))) items.push({ files: { A: `${id}.webp` }, key: { A: 'render' } })
  for (const f of ['horizon-plain-1.webp', 'horizon-plain-2.webp', 'roads-air.webp']) if (existsSync(resolve(imgDir, f))) items.push({ files: { A: f }, key: { A: 'render' } })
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
  const prompt = `# Blind scenery judge

You judge views of a place. Some items are a pair (A and B): one is a real photo, one is a 3D render from the same camera; you are not told which.
Other items are a single render (A). Use only what you see. Do not open any other file in this folder tree.

${RUBRIC}

For each pair also say which image is the real photo ("real": "A" or "B").
Write your answers as JSON to the path you were given, shaped like:
{ "judge": "<your id>", "items": { "item-01": { "real": "B", "scores": { "A": { ${JUDGED.map((d) => `"${d}": 0`).join(', ')} }, "B": { ... } }, "notes": "one line: the worst problem you see" } } }

Items (files in this folder):
${listed.map((l) => `- ${l.id}: A = ${l.A}${l.B ? `, B = ${l.B}` : ''}`).join('\n')}
`
  writeFileSync(resolve(packDir, 'PROMPT.md'), prompt)
  return { items: listed.length, packDir, keyPath: resolve(keyDir, 'key.json') }
}

function readJudges(work) {
  const key = readJson(resolve(work, 'judge-key', 'key.json'))
  const dir = resolve(work, 'judge', 'answers')
  if (!key || !existsSync(dir)) return null
  const answers = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => readJson(resolve(dir, f)))
  if (!answers.length) return null
  const scored = scoreJudges(key, answers, JUDGED)
  scored.notes = answers.flatMap((a) => Object.entries(a.items ?? {}).map(([item, v]) => (v.notes ? `${a.judge} ${item}: ${v.notes}` : null)).filter(Boolean))
  return scored
}

function roadsMarkdown(L, R, relImg) {
  L.push('## Roads (OSM street channel against top-down renders)')
  L.push('')
  if (!R || R.missing) {
    L.push(`Not measured: ${R?.missing ?? 'run with --parts roads'}.`, '')
    return
  }
  L.push('Top-down street-only renders (`stationRoads` isolation) against the OSM street graph drawn at its tagged or class width in the same screen; rules in `scripts/lib/landscapeScore.mjs` (`scoreRoads`).')
  L.push('')
  L.push('| Zone | IoU | Recall / precision | Centreline error median / p90 | Junctions matched (OSM, scene) | Gaps (on bridges) per km | Parts scene / OSM |')
  L.push('| --- | --- | --- | --- | --- | --- | --- |')
  for (const [id, z] of Object.entries(R.zones)) L.push(`| ${id} (${z.radiusM} m) | ${fmt(z.iou)} | ${fmt(z.recall)} / ${fmt(z.precision)} | ${fmt(z.centrelineErrorMedianM)} / ${fmt(z.centrelineErrorP90M)} m | ${z.junctions.matched} of ${z.junctions.osm} (scene ${z.junctions.scene}) | ${z.gaps} (${z.bridgeGaps}), ${fmt(z.gapsPerKm)} / km | ${z.sceneParts} / ${z.osmParts} |`)
  const inner = R.zones.inner
  for (const z of Object.values(R.zones)) {
    const H = z.hierarchy
    if (H) L.push('', `Width by class within ${z.radiusM} m (median per way, ${H.ways} ways): scene major ${fmt(H.sceneWidthM.major)} m, tertiary ${fmt(H.sceneWidthM.tertiary)} m, minor ${fmt(H.sceneWidthM.minor)} m; OSM ${fmt(H.osmWidthM.major)} / ${fmt(H.osmWidthM.tertiary)} / ${fmt(H.osmWidthM.minor)} m. ${H.busyGroup ?? 'Major'} to minor: scene ×${fmt(H.sceneMajorToMinor)}, OSM ×${fmt(H.osmMajorToMinor)}; median width error ${fmt(H.widthErrorMedianPct)} %.`)
  }
  if (inner?.junctionSurface) {
    const J = inner.junctionSurface
    L.push('', `Junction surfaces within ${inner.radiusM} m (${J.measured} simple junctions): notched corners ${J.notchPct} %, markings running through ${J.paintThroughPct} %, either ${J.badPct} % (median fill ${J.medianFill}).`)
  }
  const F = R.furniture
  L.push('', `Street furniture: traffic signals OSM ${F.signals.osmNodes} nodes at ${F.signals.osmJunctions} junctions, scene ${F.signals.scene}; painted crossings within 500 m OSM ${F.crossings?.osm ?? '–'}, scene ${F.crossings?.present ?? '–'}; tram OSM ${fmt(F.tram.osmKm)} km, scene covers ${fmt(F.tram.coverage === null ? null : Math.round(F.tram.coverage * 100))} %; bus stops OSM ${F.busStops.osm}, tram stops OSM ${F.tram.osmStops}. Scene street props: ${Object.entries(R.sceneProps ?? {}).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}.`)
  L.push('')
  L.push(`![roads top-down, 500 m](${relImg}/roads-topdown-inner.webp)`)
  L.push(`![roads top-down, 2 km](${relImg}/roads-topdown-outer.webp)`)
  L.push('', '_Street data © OpenStreetMap contributors, ODbL 1.0 (docs/landscape/stations/streets)._', '')
}

const fmt = (v) => (v === null || v === undefined ? '–' : String(v))

function markdown(card, ev, st, version, relImg) {
  const L = []
  L.push(`# Landscape scorecard: ${st.name} (\`${st.id}\`), v${version}`)
  L.push('')
  L.push(`Rules: [landscape-acceptance skill](../../../../../../../.agents/skills/landscape-acceptance/SKILL.md), numbers in \`scripts/lib/landscapeScore.mjs\`. Target ${TARGET} on every dimension; 4 = a real photo.`)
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
  if (rest.length) {
    L.push('')
    L.push('Other causes: ' + rest.map((c) => `${c.dimension} ≤ ${c.level}: ${c.cause}`).join('; '))
  }
  L.push('')
  L.push('## Horizon sweep (completeness)')
  L.push('')
  const H = ev.horizon
  if (H) {
    L.push(`Level camera ${SWEEP_EYE_M} m above the stop, 12 headings, compared with the card's OSM skyline (\`rings.skyline\`, 2° bins). Band present in ${H.bandCoveragePct} % of bearings; open sky where OSM has hills or a skyline ${H.visibleGapPct} %; band standing ≥ 1.5° above the OSM skyline ${H.overshootPct} %; band hanging ≥ 1° above the ground line ${H.floatingPct} %; holes ${H.holePct} %; band profile RMS ${fmt(H.bandRmsDeg)}° from OSM. Red marks under the strip: flagged bearings. Each frame shows its own 30° step, so the strip runs on without overlap. Band rows: what the sweep counted as band. OSM profiles stop at 10 km; band content farther away (a skyline at 20 km) cannot be checked and reads as overshoot.`)
    L.push('')
    L.push(`![horizon sweep 1](${relImg}/horizon-sweep-1.webp)`)
    L.push(`![horizon band 1](${relImg}/horizon-band-1.webp)`)
    L.push(`![horizon sweep 2](${relImg}/horizon-sweep-2.webp)`)
    L.push(`![horizon band 2](${relImg}/horizon-band-2.webp)`)
    if (H.worst?.length) L.push('', 'Largest runs: ' + H.worst.map((w) => `${w.kind} ${w.from}–${w.to}°${w.worstDeg ? ` (${w.worstDeg}°)` : ''}`).join('; '))
  }
  L.push('')
  roadsMarkdown(L, ev.roads, relImg)
  L.push('## Matched viewpoints (fidelity, detail, richness)')
  L.push('')
  if (ev.refs.length) {
    L.push('| Viewpoint | Licence | Colour distance | Edge density render / photo | Palette bins render / photo | Skyline IoU |')
    L.push('| --- | --- | --- | --- | --- | --- |')
    for (const r of ev.refs) {
      if (r.error) L.push(`| ${r.id} | – | fetch failed: ${r.error} | | | |`)
      else if (r.unusable) L.push(`| [${r.id}](${r.page}) | ${r.licence} | left out: ${r.unusable} | | | |`)
      else L.push(`| [${r.id}](${r.page}) | ${r.licence} | ${r.colourDist} | ${r.edgeRender} / ${r.edgePhoto} (${r.edgeRatio}×) | ${r.paletteRender} / ${r.palettePhoto} | ${fmt(r.skylineIoU)} |`)
    }
    L.push('')
    for (const r of ev.refs.filter((x) => !x.error && !x.unusable).slice(0, 4)) L.push(`![${r.id}](${relImg}/ref-${r.id}.webp)`)
    L.push('', '_Photos: Panoramax contributors, licence per row (link). Renders and photos are cropped to the same frame; poses are approximate (station frame, 2.2 m eye)._')
  } else L.push('No matched viewpoint yet.')
  L.push('')
  L.push('Missing references: ' + (ev.missingRefs ?? []).map((m) => `**${m.shot}**: ${m.how}`).join('; '))
  L.push('')
  L.push('## Near shots (station kit pixels)')
  L.push('')
  L.push('| Shot | Mask % | Edge density | Row periodicity | Palette bins |')
  L.push('| --- | --- | --- | --- | --- |')
  for (const n of ev.near) L.push(`| ${n.id} (${n.maskSource}) | ${n.maskPct} | ${n.edgeDensity} | ${n.periodicity} | ${n.paletteBins} |`)
  L.push('')
  L.push('Materials in the scene near the stop (largest first): ' + ev.materials.slice(0, 8).map((m) => `${m.layer}/${m.material} ${Math.round(m.triangles / 1000)}k tris, ${m.trisPerInstance} per instance × ${m.instances}, maps: ${m.maps.join(', ') || 'none'}`).join('; '))
  L.push('')
  L.push('## Performance: frame-time stability on the route run')
  L.push('')
  if (ev.perf.route?.segments?.length) {
    L.push(`Each segment rides ${ev.perf.route.segmentSeconds} s in real time at the 45 fps cap after a rebuild (approach segments ride to the stop). Held = share of 1 s windows at >= ${ev.perf.route.rules.heldFps} fps; hitch = a frame over ${ev.perf.route.rules.hitchMs} ms.`)
    L.push('')
    L.push('| Segment | Station | Country | fps | Held | p95 ms | p99 ms | max ms | Hitches | Level | Max tris / draws (diagnostic) |')
    L.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
    for (const s of ev.perf.route.segments) L.push(`| ${s.label} | ${s.station} | ${s.country} | ${s.fps} | ${Math.round(s.heldShare * 100)} % | ${s.p95Ms} | ${s.p99Ms} | ${s.maxMs} | ${s.hitches} | ${s.level} | ${Math.round(s.diagnostics.maxTriangles / 1000)}k / ${s.diagnostics.maxDrawCalls} |`)
  } else L.push('Route run not measured.')
  L.push('')
  L.push(`### Render load at the station shots (diagnostic, not scored; ${ev.perf.runs} run${ev.perf.runs === 1 ? '' : 's'}, mean ± spread)`)
  L.push('')
  L.push('| Shot | Triangles (mean, max) | Draw calls max | fps | avg ms | p95 ms | max ms |')
  L.push('| --- | --- | --- | --- | --- | --- | --- |')
  for (const s of ev.perf.shots) L.push(`| ${s.id} | ${Math.round(s.triangles.mean / 1000)}k ± ${Math.round((s.triangles.spread ?? 0) / 1000)}k (${Math.round(s.triangles.max / 1000)}k) | ${s.drawCalls.max} | ${s.fps.mean} | ${s.avgMs.mean} ± ${s.avgMs.spread} | ${s.p95Ms.mean} ± ${s.p95Ms.spread} | ${s.maxMs.max} |`)
  if (ev.perf.approach) L.push('', 'Approach: ' + ev.perf.approach.map((p) => `${p.label} worst120 ${p.worst120FrameMeanTriangles}, mean ${p.meanTriangles}, ${p.fps} fps, slow ${p.slowFrames}, draws ${p.maxDrawCalls}`).join('; '))
  L.push('', `Budgets: ${ev.perf.budgets?.ok ? 'pass' : 'fail'}${ev.perf.budgets?.initialJsGzipKb ? `, initial JS ${ev.perf.budgets.initialJsGzipKb} KB gzip` : ''}. Console/page errors: ${ev.perf.errors.length}. Stability tests: ${ev.stability?.ok ? 'pass' : 'fail'}.`)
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
  }
  return L.join('\n') + '\n'
}

async function main() {
  if (process.argv.includes('--train')) return (await import('./score-train.mjs')).main(process.argv.slice(2).filter((a) => a !== '--train'))
  const opts = parseArgs(process.argv.slice(2))
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version
  const st = await planStation(opts.station)
  const { osm } = readOsm(opts.station)
  assertFrame(osm.frame)
  const work = resolve('.verify/landscape', st.id)
  mkdirSync(work, { recursive: true })
  const evPath = resolve(work, 'evidence.json')
  let captured
  if (opts.skipCapture) {
    captured = readJson(evPath)?.captured
    if (!captured) throw new Error(`no captured evidence at ${evPath}; run without --skip-capture`)
  } else {
    captured = await capture(opts, st, osm, work, currentReferences(readJson(evPath)?.captured, osm.frame))
  }
  const ev = collectEvidence(work, currentReferences(captured, osm.frame), osm)
  ev.judges = readJudges(work)
  ev.frameShare = readRouteFrameShare()
  writeFileSync(evPath, JSON.stringify({ captured, scored: { ...ev, captured: undefined } }, null, 1))
  const baseline = opts.baseline ? readJson(opts.baseline) : null
  const card = scoreLandscape(ev, { baseline })
  const outDir = opts.outDir ?? resolve('docs/landscape/stations/evidence', version, st.id, 'score')
  rmSync(outDir, { recursive: true, force: true })
  mkdirSync(outDir, { recursive: true })
  const imgDir = resolve(work, 'images')
  const keep = ['horizon-sweep-1.webp', 'horizon-sweep-2.webp', 'horizon-band-1.webp', 'horizon-band-2.webp', 'roads-topdown-inner.webp', 'roads-topdown-outer.webp', ...ev.refs.filter((r) => !r.error && !r.unusable).slice(0, 4).map((r) => `ref-${r.id}.webp`)]
  for (const f of keep) if (existsSync(resolve(imgDir, f))) writeFileSync(resolve(outDir, f), readFileSync(resolve(imgDir, f)))
  const pack = opts.skipCapture ? null : writeJudgePack(work, ev)
  const scorecard = {
    station: st.id,
    version,
    commit: spawnSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).stdout.trim(),
    generated: new Date().toISOString(),
    ...card,
    evidence: { horizon: ev.horizon, refs: ev.refs, near: ev.near, layout: ev.layout, groundContact: ev.groundContact, perf: ev.perf, stability: ev.stability, judges: ev.judges, materials: ev.materials.slice(0, 20), missingRefs: ev.missingRefs, roads: ev.roads }
  }
  writeFileSync(resolve(outDir, 'scorecard.json'), JSON.stringify(scorecard, null, 1) + '\n')
  writeFileSync(resolve(outDir, 'scorecard.md'), markdown(card, ev, st, version, '.'))
  console.log(`[score] ${st.id}: ${card.dimensions.map((d) => `${d.id} ${fmt(d.score)}`).join(', ')}; ${card.accepted ? 'ACCEPTED' : 'NOT ACCEPTED'}; merge blocked by ${card.mergeBlockedBy.join(', ') || 'nothing'}`)
  card.topCauses.forEach((c, i) => console.log(`  ${i + 1}. ${c.dimension} ≤ ${c.level}: ${c.cause}`))
  console.log(`[score] scorecard -> ${outDir}`)
  if (pack) console.log(`[score] judge pack (${pack.items} items) -> ${pack.packDir}; put answers in ${resolve(work, 'judge', 'answers')} and rerun with --skip-capture`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
