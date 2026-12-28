#!/usr/bin/env node
/**
 * Reusable 5-angle hero-interchange WebGPU + Esri satellite verification script.
 * Captures 1280x800 PNG frames + a side-by-side top-down vs Esri satellite sheet.
 *
 * Angles:
 *   01-topdown-vs-sat.jpg  North-up top-down game view vs Esri World Imagery (same scale)
 *   02-window-left.png     Train window view looking left
 *   03-window-right.png    Train window view looking right
 *   04-cab.png             Cab view approaching the interchange
 *   05-outside-fwd.png     Outside 3/4 overview (forward)
 *   06-outside-rev.png     Outside 3/4 overview (reverse)
 *   07-under-viaduct.png   Low-angle street / under-viaduct close-up
 *
 * usage:
 *   /usr/bin/lockf -k -t 600 /tmp/chill-window-gpu.lock \
 *     node tools/station-refs/captureHeroAngles.mjs \
 *     --from-station new-haven-union --km 178.85 --half 240 --out /tmp/cw-hero-pvd-i95/after
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitFrames } from '../../scripts/lib/browser.mjs'
import { openWorld, latLonOf } from './lib/openLine.mjs'

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const fromStation = arg('from-station', 'new-haven-union')
const km = Number(arg('km', '178.85'))
const halfM = Number(arg('half', '240'))
const port = Number(arg('port', '4430'))
const outDir = resolve(arg('out', '/tmp/cw-hero-angles'))
mkdirSync(outDir, { recursive: true })

const w = await openWorld()
const leg = w.legs.find((l) => l.from === fromStation)
if (!leg) throw new Error(`Leg not found for from-station: ${fromStation}`)
const targetS = leg.fromS + km * 1000
const behindS = targetS - 320
const { lat, lon, bearing } = latLonOf(w, leg, targetS, 0)
console.log(`[hero] ${leg.id} km ${km.toFixed(2)} -> ${lat.toFixed(5)}, ${lon.toFixed(5)} (bearing ${(bearing * 180 / Math.PI).toFixed(1)}°)`)

async function fetchSatellite(px) {
  const r = 6378137
  const x = (lon * Math.PI * r) / 180
  const y = Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * r
  const h = halfM / Math.cos((lat * Math.PI) / 180)
  const url = `https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${x - h},${y - h},${x + h},${y + h}&bboxSR=3857&imageSR=3857&size=${px},${px}&format=jpg&f=image`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Esri satellite fetch failed: ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

const FOV = 50
const W = 1280, H = 800
const preview = await startPreview(port)
const { browser, context } = await launchWebGpuBrowser({ width: W, height: H, dpr: 1 })
try {
  const page = await context.newPage()
  await page.addInitScript(() => localStorage.setItem('chill-window:journey-progress:v2', JSON.stringify({ routeDistanceM: 0, visitedStationIds: ['zurich-hb'], backgroundTrack: null })))
  await page.goto(`${preview.url}&debugCamera=1&stations=all`)
  await page.waitForFunction(() => Boolean(window.__CHILL_WINDOW_ENGINE__ && window.__chillDebug && document.querySelector('.hud-shell')), null, { timeout: 180_000 })
  await page.addStyleTag({ content: '.loading-screen,.hud-shell{display:none!important}' })

  // Position train 320 m behind interchange so train body never hides the decks, let world stream cleanly
  await page.evaluate(async (s) => {
    const e = window.__CHILL_WINDOW_ENGINE__
    e.setActiveDrawer('none')
    e.setFreezeForTest({ motion: true })
    e.setRouteDistanceForTest(s)
    e.setClimateForTest({ localSolarTime: 13.5, weather: 'clear', wetness: 0.08, freezeClock: true, nowMs: Date.parse('2026-07-01T12:00:00Z') })
    const t0 = performance.now()
    while (performance.now() - t0 < 40_000) {
      const kits = e.getStationSurroundingsDiagnostics?.().stations ?? []
      if (performance.now() - t0 > 5_000 && kits.every((k) => k.state === 'ready' && (k.reveal ?? 1) >= 1)) break
      await new Promise((r) => setTimeout(r, 100))
    }
  }, behindS)
  await waitFrames(page, 40)

  const shots = [
    { name: '01-topdown', mode: 'topdown', wait: 35 },
    { name: '02-window-left', mode: 'winL', wait: 22 },
    { name: '03-window-right', mode: 'winR', wait: 22 },
    { name: '04-cab', mode: 'cab', wait: 22 },
    { name: '05-outside-fwd', mode: 'outFwd', wait: 25 },
    { name: '06-outside-rev', mode: 'outRev', wait: 25 },
    { name: '07-under-viaduct', mode: 'under', wait: 25 },
  ]

  let topdownBuf = null
  for (const shot of shots) {
    await page.evaluate(({ base, bearing, half, fov, mode }) => {
      const cam = window.__chillDebug.camera
      const read = (along, left) => cam.set({ position: { along, left, up: 0 }, lookAt: { along, left, up: -1 }, fov }).position
      const o = read(base, 0), f = read(base + 1, 0), l = read(base, 1)
      const dir = (p) => { const x = p[0] - o[0], z = p[2] - o[2], n = Math.hypot(x, z); return [x / n, z / n] }
      const [fx, fz] = dir(f), [lx, lz] = dir(l)
      const [cx, cz] = [o[0], o[2]]
      const nx = fx * Math.cos(bearing) + lx * Math.sin(bearing)
      const nz = fz * Math.cos(bearing) + lz * Math.sin(bearing)
      const gy = cam.groundY([cx, 0, cz])
      const topH = half / Math.tan((fov * Math.PI) / 360)

      if (mode === 'topdown') {
        cam.set({ position: [cx - nx, gy + topH, cz - nz], lookAt: [cx, gy, cz], fov })
      } else if (mode === 'winL') {
        cam.set({ position: { along: base - 26, left: 1.5, up: 3.1 }, lookAt: { along: base + 6, left: 80, up: 10 }, fov })
      } else if (mode === 'winR') {
        cam.set({ position: { along: base + 8, left: -1.5, up: 3.1 }, lookAt: { along: base + 35, left: -85, up: 11 }, fov })
      } else if (mode === 'cab') {
        cam.set({ position: { along: base - 140, left: 0, up: 3.8 }, lookAt: { along: base + 40, left: 0, up: 7.5 }, fov })
      } else if (mode === 'outFwd') {
        cam.set({ position: { along: base - 175, left: -105, up: 62 }, lookAt: { along: base + 20, left: 10, up: 12 }, fov })
      } else if (mode === 'outRev') {
        cam.set({ position: { along: base + 175, left: 105, up: 62 }, lookAt: { along: base - 20, left: -10, up: 12 }, fov })
      } else if (mode === 'under') {
        cam.set({ position: { along: base - 45, left: 26, up: 4.5 }, lookAt: { along: base + 12, left: -14, up: 11 }, fov })
      }
    }, { base: 320, bearing, half: halfM, fov: FOV, mode: shot.mode })
    await waitFrames(page, shot.wait)
    const buf = Buffer.from((await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())).split(',')[1], 'base64')
    writeFileSync(resolve(outDir, `${shot.name}.png`), buf)
    if (shot.mode === 'topdown') topdownBuf = buf
    console.log(`[shot] ${shot.name}.png`)
  }

  // Build north-up side-by-side comparison sheet (Game top-down | Esri Satellite)
  const sharp = (await import('sharp')).default
  const sq = 640
  const gameSq = await sharp(topdownBuf).resize(sq, sq, { fit: 'cover' }).toBuffer()
  const satSq = await sharp(await fetchSatellite(sq)).resize(sq, sq, { fit: 'cover' }).toBuffer()
  const label = Buffer.from(`<svg width="${sq * 2}" height="30"><rect width="100%" height="100%" fill="#111"/><text x="12" y="20" font-size="16" font-family="sans-serif" fill="#fff">Game Top-Down (${leg.id} km ${km.toFixed(2)})</text><text x="${sq + 12}" y="20" font-size="16" font-family="sans-serif" fill="#fff">Esri World Imagery (${lat.toFixed(5)}, ${lon.toFixed(5)})</text></svg>`)
  await sharp({ create: { width: sq * 2, height: sq + 30, channels: 3, background: '#111' } })
    .composite([{ input: label, left: 0, top: 0 }, { input: gameSq, left: 0, top: 30 }, { input: satSq, left: sq, top: 30 }])
    .jpeg({ quality: 88 })
    .toFile(resolve(outDir, '01-topdown-vs-sat.jpg'))
  console.log(`[shot] 01-topdown-vs-sat.jpg`)
} finally {
  await browser.close()
  preview.stop()
}
