/**
 * Far-horizon audit: 8 bearings round the camera at a few stations, parked and moving, with the band stats.
 * Fails when a shot has no full 360-degree ring (textured regional, procedural or the ring of a station kit) under it.
 *
 *   npm run verify:horizon -- --out-dir .verify/horizon/head [--stations zurich-hb,sargans]
 *   npm run verify:horizon -- --out-dir .verify/horizon/strip --stations zurich-hb --strip   # 360-degree strip + city ring image
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'
import { dataUrlBytes, encodeWebp } from './lib/imageDiff.mjs'
import { loadSourceModules } from './lib/ssr.mjs'

const SEED = 20261213
const NOW_MS = Date.UTC(2026, 5, 21, 12, 0, 0)
const DEFAULT_STATIONS = ['zurich-hb', 'sargans', 'shanghai-hongqiao', 'london-st-pancras', 'chicago-union']
const BEARINGS = [0, 45, 90, 135, 180, 225, 270, 315]

const args = process.argv.slice(2)
const arg = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d)
const outDir = resolve(arg('--out-dir', '.verify/horizon/head'))
const port = Number(arg('--port', '4293'))
const strip = args.includes('--strip')
const STRIP_FOV = 50
const STRIP_STEPS = 8
mkdirSync(outDir, { recursive: true })

const { server, modules: [net] } = await loadSourceModules(['src/world/GlobalRailNetwork.ts'])
const ids = arg('--stations', DEFAULT_STATIONS.join(',')).split(',').filter((id) => net.GLOBAL_STATIONS.some((s) => s.id === id))

await server.close()
const preview = await startPreview(port)
const { browser, context } = await launchWebGpuBrowser({ width: 1440, height: 900, dpr: 1 })
const report = []
const failures = []
try {
  const page = await context.newPage()
  await page.goto(preview.url, { waitUntil: 'networkidle' })
  await waitForEngine(page)
  await waitFrames(page, 60)
  for (const id of ids) {
    const n = net.getStationIndexById(id) + net.GLOBAL_STATION_COUNT
    if (strip) {
      const tiles = []
      for (let k = 0; k < STRIP_STEPS; k++) {
        const png = await page.evaluate(
          async ({ n, az, fov, seed, nowMs }) => {
            const e = window.__CHILL_WINDOW_ENGINE__
            const frames = (c) => new Promise((r) => { let i = 0; const f = () => (++i >= c ? r() : requestAnimationFrame(f)); requestAnimationFrame(f) })
            e.setConsistForwardForTest?.(true)
            e.setTerrainSeedForTest(seed)
            e.setElapsedForTest(120)
            e.setActiveDrawer('none')
            e.jumpToStationDwell(n)
            e.setClimateForTest({ localSolarTime: 14.5, weather: 'clear', wetness: 0.1, snowCover: 0, freezeClock: true, nowMs })
            const ext = { distanceM: 40, elevationDeg: 4, azimuthDeg: az, side: 1, fov, targetAlongTrainM: 0 }
            e.setExteriorZoomForTest(ext)
            await frames(az === 0 ? 400 : 60)
            for (let i = 0; i < 20; i++) { e.setExteriorZoomForTest({ ...ext, skipRender: true }); await frames(1) }
            return e.captureFrame()
          },
          { n, az: (k * 360) / STRIP_STEPS, fov: STRIP_FOV, seed: SEED, nowMs: NOW_MS }
        )
        tiles.push(png)
      }
      const stripUrl = await page.evaluate(async ({ tiles, steps, fov }) => {
        const imgs = await Promise.all(tiles.map((src) => new Promise((r) => { const im = new Image(); im.onload = () => r(im); im.src = src })))
        const w = imgs[0].width, h = imgs[0].height
        const hfov = 2 * Math.atan(Math.tan((fov * Math.PI) / 360) * (w / h))
        const keep = Math.tan(Math.PI / steps) / Math.tan(hfov / 2)
        const cw = Math.round(w * keep)
        const y0 = Math.round(h * 0.2), ch = Math.round(h * 0.45)
        const c = Object.assign(document.createElement('canvas'), { width: cw * steps, height: ch })
        const g = c.getContext('2d')
        imgs.forEach((im, k) => g.drawImage(im, (w - cw) / 2, y0, cw, ch, k * cw, 0, cw, ch))
        return c.toDataURL('image/png')
      }, { tiles, steps: STRIP_STEPS, fov: STRIP_FOV })
      writeFileSync(resolve(outDir, `${id}-strip.webp`), dataUrlBytes(await encodeWebp(page, stripUrl, { width: 2400 })))
      const pano = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getCityPanoramaForTest?.() ?? null)
      if (pano) writeFileSync(resolve(outDir, `${id}-city-ring.png`), dataUrlBytes(pano))
      console.log(`[horizon] ${id} strip${pano ? ' + city ring image' : ''}`)
      continue
    }
    for (const [mode, offset] of [['parked', 0], ['moving', 3000]]) {
      for (const az of BEARINGS) {
        const res = await page.evaluate(
          async ({ n, offset, az, seed, nowMs }) => {
            const e = window.__CHILL_WINDOW_ENGINE__
            const frames = (k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f) })
            e.setConsistForwardForTest?.(true)
            e.setTerrainSeedForTest(seed)
            e.setElapsedForTest(120)
            e.setActiveDrawer('none')
            e.jumpToStationDwell(n)
            if (offset) e.setRouteDistanceForTest(e.getMotionDiagnostics().s + offset)
            e.setClimateForTest({ localSolarTime: 14.5, weather: 'clear', wetness: 0.1, snowCover: 0, freezeClock: true, nowMs })
            const ext = { distanceM: 600, elevationDeg: 5, azimuthDeg: az, side: 1, fov: 60, targetAlongTrainM: 0 }
            e.setExteriorZoomForTest(ext)
            await frames(offset ? 240 : 150)
            for (let i = 0; i < 20; i++) { e.setExteriorZoomForTest({ ...ext, skipRender: true }); await frames(1) }
            return { png: e.captureFrame(), bands: e.getVisualDiagnostics().region?.horizonBands ?? null, region: e.getVisualDiagnostics().region?.dominant ?? null }
          },
          { n, offset, az, seed: SEED, nowMs: NOW_MS }
        )
        const file = `${id}-${mode}-${az}.webp`
        writeFileSync(resolve(outDir, file), dataUrlBytes(await encodeWebp(page, res.png, { width: 720 })))
        const ring = (res.bands ?? []).filter((b) => b.bound && (b.id.startsWith('horizon-') || b.id === 'city-ring' && b.arcDeg === 360)).reduce((a, b) => a + b.weight, 0)
        if (ring < 0.99) failures.push(`${id} ${mode} ${az}°: full-ring weight ${ring}`)
        report.push({ id, mode, az, file, region: res.region, ring, bands: res.bands })
        console.log(`[horizon] ${id} ${mode} ${String(az).padStart(3)}° region ${res.region} bands ${(res.bands ?? []).map((b) => `${b.id}:${b.bound ? "bound" : "unbound"}:${b.weight}`).join(" ") || "none"}`)
      }
    }
  }
} finally {
  writeFileSync(resolve(outDir, 'report.json'), JSON.stringify({ failures, shots: report }, null, 2))
  await browser.close()
  preview.close?.()
  preview.stop?.()
}
if (failures.length) {
  console.log(`[horizon] FAILED (${failures.length})\n  - ${failures.join('\n  - ')}`)
  process.exit(1)
}
console.log(`[horizon] PASSED -> ${outDir}`)
process.exit(0)
