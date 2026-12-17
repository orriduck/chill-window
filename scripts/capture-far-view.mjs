#!/usr/bin/env node
// Before/after shots of the far view along one leg (scale-out prototype B).
// Usage: node scripts/capture-far-view.mjs --out-dir <dir> [--station zurich-hb] [--km 2,10,30]
// Each position is shot twice (left and right of the train), once without and once with ?far=dem.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'
import { freePort } from './lib/scoreShared.mjs'
import { RIGHT_WINDOW_YAW_DEG, applyShot, pinFrames, planStation } from './verify-stations.mjs'

const args = process.argv.slice(2)
const opt = (n, d) => {
  const i = args.indexOf(`--${n}`)
  return i >= 0 ? args[i + 1] : d
}
const outDir = resolve(opt('out-dir', '.verify/far-view'))
const station = opt('station', 'zurich-hb')
const kms = opt('km', '2,10,30').split(',').map(Number)
mkdirSync(outDir, { recursive: true })

const st = await planStation(station)
const base = { localHours: 13, weather: 'clear', wetness: 0.1 }
const shots = kms.flatMap((km) => {
  const routeS = st.lapStopS + km * 1000
  return [
    { id: `${km}km-window-left`, camera: 'window', routeS, seatIndex: 0, yawDeg: 0, ...base },
    { id: `${km}km-window-right`, camera: 'window', routeS, seatIndex: 1, yawDeg: RIGHT_WINDOW_YAW_DEG, ...base },
    { id: `${km}km-high-left`, camera: 'exterior', routeS, ext: { distanceM: 260, elevationDeg: 9, azimuthDeg: -90, side: 1, fov: 44, targetAlongTrainM: 0 }, ...base },
    { id: `${km}km-high-right`, camera: 'exterior', routeS, ext: { distanceM: 260, elevationDeg: 9, azimuthDeg: 90, side: 1, fov: 44, targetAlongTrainM: 0 }, ...base }
  ]
})

const preview = await startPreview(await freePort(4231))
const report = []
try {
  for (const mode of ['before', 'after']) {
    const launched = await launchWebGpuBrowser({ width: 1440, height: 900, dpr: 1 })
    try {
      const page = await launched.context.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(String(e.message || e)))
      await page.goto(mode === 'after' ? `${preview.url}${preview.url.includes('?') ? '&' : '?'}far=dem` : preview.url, { waitUntil: 'networkidle' })
      await waitForEngine(page)
      await waitFrames(page, 60)
      for (const shot of shots) {
        await applyShot(page, shot, null)
        await waitFrames(page, 90)
        await pinFrames(page, shot, 20)
        const png = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())
        const bands = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics?.()?.region?.horizonBands ?? null)
        writeFileSync(join(outDir, `${mode}-${shot.id}.png`), Buffer.from(png.split(',')[1], 'base64'))
        report.push({ mode, shot: shot.id, routeS: shot.routeS, visibleBands: bands?.filter((b) => b.weight > 0.01).map((b) => `${b.id}:${b.weight.toFixed(2)}`) ?? null })
        console.log(`[far] ${mode} ${shot.id}`)
      }
      if (errors.length) report.push({ mode, errors })
    } finally {
      await launched.browser.close()
    }
  }
} finally {
  preview.stop()
}
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 1) + '\n')
console.log(`[far] ${report.length} entries -> ${outDir}`)
