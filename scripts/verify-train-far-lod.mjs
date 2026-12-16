#!/usr/bin/env node
/**
 * Proves the far coach model is invisible where it is used: renders the same pinned pose with every coach
 * forced onto the full model and then onto the far model, at the swap distance the screen-size rule picks,
 * and compares the frames pixel by pixel against the frame-to-frame noise of two full-model renders.
 *   node scripts/verify-train-far-lod.mjs [--out-dir <dir>]
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'
import { compose, freePort, pixels } from './lib/scoreShared.mjs'
import { SEED, planStation } from './verify-stations.mjs'

const W = 2160
const H = 1350
const NOW_MS = Date.UTC(2026, 5, 15, 12)
const VISIBLE_STEP = 8
const MAX_CHANGED_SHARE = 0.0005
const argv = process.argv.slice(2)
const outDir = resolve(argv.includes('--out-dir') ? argv[argv.indexOf('--out-dir') + 1] : '.verify/train-far-lod')

const CASES = [
  { id: 'side-fov30', localHours: 14.5, ext: { elevationDeg: 3, azimuthDeg: 90, side: -1, fov: 30, targetAlongTrainM: -130 } },
  { id: 'aerial-fov50', localHours: 14.5, ext: { elevationDeg: 38, azimuthDeg: 60, side: -1, fov: 50, targetAlongTrainM: -130 } },
  { id: 'night-fov45', localHours: 23, lamps: true, ext: { elevationDeg: 6, azimuthDeg: 70, side: -1, fov: 45, targetAlongTrainM: -130 } }
]

async function pose(page, c, routeS, ext) {
  await page.evaluate(
    ({ c, routeS, ext, seed, nowMs }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setTerrainSeedForTest(seed)
      e.setElapsedForTest(120)
      e.setActiveDrawer('none')
      e.setRouteDistanceForTest(routeS)
      e.setClimateForTest({ localSolarTime: c.localHours, weather: 'clear', wetness: 0.1, snowCover: 0, freezeClock: true, nowMs })
      e.setCarriage('lounge', true)
      e.setCabinState({ lamps: Boolean(c.lamps), curtains: false })
      e.setExteriorZoomForTest(ext)
    },
    { c, routeS, ext, seed: SEED, nowMs: NOW_MS }
  )
}

async function grab(page, c, routeS, ext, mode) {
  await page.evaluate((m) => window.__CHILL_WINDOW_ENGINE__.setFarCoachLodForTest(m), mode)
  await pose(page, c, routeS, ext)
  await waitFrames(page, 30)
  const shoot = () => page.evaluate(
    ({ c, routeS, ext, seed, nowMs }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setLandscapeIsolationForTest('train')
      e.setTerrainSeedForTest(seed)
      e.setElapsedForTest(120)
      e.setRouteDistanceForTest(routeS)
      e.setClimateForTest({ localSolarTime: c.localHours, weather: 'clear', wetness: 0.1, snowCover: 0, freezeClock: true, nowMs })
      e.setExteriorZoomForTest({ ...ext, skipRender: true })
      const png = e.captureFrame()
      e.setLandscapeIsolationForTest(null)
      return png
    },
    { c, routeS, ext, seed: SEED, nowMs: NOW_MS }
  )
  await shoot()
  await waitFrames(page, 2)
  await shoot()
  return shoot()
}

function diff(a, b) {
  let changed = 0
  let max = 0
  let sum = 0
  for (let i = 0; i < a.length; i += 4) {
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]))
    if (d > max) max = d
    sum += d
    if (d > VISIBLE_STEP) changed++
  }
  const n = a.length / 4
  return { changedShare: changed / n, maxStep: max, meanStep: sum / n }
}

async function main() {
  mkdirSync(outDir, { recursive: true })
  const st = await planStation('zurich-hb')
  const routeS = st.lapStopS + 45_000
  const preview = await startPreview(await freePort(4620))
  const { browser, context } = await launchWebGpuBrowser({ width: 1440, height: 900, dpr: 1.5, unthrottled: true })
  const rows = []
  try {
    const page = await context.newPage()
    await page.goto(preview.url, { waitUntil: 'networkidle' })
    await waitForEngine(page)
    if (!(await page.evaluate(() => typeof window.__CHILL_WINDOW_ENGINE__.setFarCoachLodForTest === 'function'))) throw new Error('preview is not this build; run npm run build')
    await waitFrames(page, 60)
    for (const c of CASES) {
      await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setFarCoachLodForTest('auto'))
      await pose(page, c, routeS, { ...c.ext, distanceM: 200 })
      await waitFrames(page, 4)
      const swapM = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getFarCoachSwapDistanceForTest())
      const ext = { ...c.ext, distanceM: Math.ceil(swapM + 12.5) }
      const nearA = await grab(page, c, routeS, ext, 'near')
      const nearB = await grab(page, c, routeS, ext, 'near')
      const far = await grab(page, c, routeS, ext, 'far')
      await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setFarCoachLodForTest('auto'))
      const [pa, pb, pf] = [(await pixels(page, nearA, W, H)).data, (await pixels(page, nearB, W, H)).data, (await pixels(page, far, W, H)).data]
      const noise = diff(pa, pb)
      const lod = diff(pa, pf)
      const pass = lod.changedShare <= Math.max(MAX_CHANGED_SHARE, noise.changedShare * 2)
      rows.push({ id: c.id, swapDistanceM: Math.round(swapM), cameraDistanceM: ext.distanceM, noise, lod, pass })
      writeFileSync(resolve(outDir, `${c.id}.webp`), await compose(page, [nearA, far], { width: 1800, labels: ['full model', 'far model'] }))
      console.log(`[far-lod] ${c.id}: swap ${Math.round(swapM)} m, camera ${ext.distanceM} m | far vs full: ${(lod.changedShare * 100).toFixed(4)} % px > ${VISIBLE_STEP}/255, max ${lod.maxStep} | full vs full: ${(noise.changedShare * 100).toFixed(4)} %, max ${noise.maxStep} | ${pass ? 'PASS' : 'FAIL'}`)
    }
  } finally {
    await browser.close()
    preview.stop()
  }
  writeFileSync(resolve(outDir, 'far-lod.json'), `${JSON.stringify({ visibleStep: VISIBLE_STEP, maxChangedShare: MAX_CHANGED_SHARE, rows }, null, 2)}\n`)
  if (rows.some((r) => !r.pass)) process.exitCode = 1
}

await main()
