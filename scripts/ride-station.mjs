// Run under the shared GPU lock. The output directory must be new, outside the repository.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { assertAudioMuted, launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'
import { freePort } from './lib/scoreShared.mjs'
import { loadSourceModules } from './lib/ssr.mjs'

const fixed = process.argv[2] === '--fixed'
const [out, ...ids] = process.argv.slice(fixed ? 3 : 2)
if (!out || !ids.length || existsSync(out))
  throw Error('Usage: node scripts/ride-station.mjs [--fixed] NEW_DIRECTORY station-id [...]')
const {
  server,
  modules: [net]
} = await loadSourceModules(['/src/world/GlobalRailNetwork.ts'])
const stations = []
try {
  for (const id of ids) {
    const number = net.getStationIndexById(id)
    const refs = JSON.parse(readFileSync(`docs/landscape/stations/refs/${id}.viewpoints.json`, 'utf8'))
    const vp =
      refs.viewpoints
        .filter((v) => v.source === 'panoramax')
        .sort((a, b) => Math.abs(a.headingRelDeg) - Math.abs(b.headingRelDeg))[0] ?? refs.viewpoints[0]
    if (
      !vp?.page ||
      !vp.image ||
      !vp.licence ||
      !Number.isFinite(Date.parse(vp.captured)) ||
      ![vp.lat, vp.lon, vp.along, vp.left, vp.headingRelDeg, vp.fovDeg].every(Number.isFinite)
    )
      throw Error(`${id}: no geolocated reference`)
    stations.push({ id, number, stop: net.getStationStopS(number), vp })
  }
} finally {
  await server.close()
}

// Read actual world-space, decoded GLB corners and terrain vertices through Three's scene observer.
// Meshopt may reorder triangles. Connect coincident XZ columns, without assuming vertex order.
function measureBlocks(id) {
  const name = 'StationKit_' + id + '_C'
  const scene = window.rideScenes.find((s) => s.getObjectByName(name) && s.getObjectByName('TerrainRing2_FarHorizon'))
  const mesh = scene.getObjectByName(name)
  const terrain = scene.getObjectByName('TerrainRing2_FarHorizon')
  const point = (o, i) =>
    o.position.clone().fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.matrixWorld)
  const width = Math.sqrt(terrain.geometry.attributes.position.count)
  const origin = point(terrain, 0)
  const step = point(terrain, 1).x - origin.x
  if (!Number.isInteger(width) || !(step > 0)) throw Error('Unexpected far terrain grid')
  function height({ x, z }) {
    const u = (x - origin.x) / step,
      v = (z - origin.z) / step
    const i = Math.floor(u) + width * Math.floor(v)
    const a = u % 1,
      b = v % 1
    const h = (n) => point(terrain, i + n).y
    return a + b <= 1
      ? h(0) * (1 - a - b) + h(1) * a + h(width) * b
      : h(width + 1) * (a + b - 1) + h(width) * (1 - a) + h(1) * (1 - b)
  }
  const columns = new Map()
  const keys = Array.from({ length: mesh.geometry.attributes.position.count }, (_, i) => {
    const p = point(mesh, i)
    const key = [p.x, p.z].join(',')
    if (!columns.has(key)) columns.set(key, { p, adjacent: new Set() })
    const c = columns.get(key)
    c.p.y = Math.min(c.p.y, p.y)
    return c
  })
  const index = mesh.geometry.index.array
  for (let i = 0; i < index.length; i += 3) {
    for (let j = 0; j < 3; j++) keys[index[i + j]].adjacent.add(keys[index[i + ((j + 1) % 3)]])
  }
  let checked = 0,
    excluded = 0,
    gaps = 0,
    maxGap = -Infinity
  const seen = new Set()
  for (const col of columns.values()) {
    if (seen.has(col)) continue
    const corners = new Set([col])
    for (const c of corners) {
      seen.add(c)
      for (const other of c.adjacent) corners.add(other)
    }
    const pts = [...corners].map((c) => c.p)
    if (
      pts.length !== 4 ||
      pts.some((p) => {
        const r = Math.max(Math.abs(p.x), Math.abs(p.z))
        return r < 1600 + step || r > ((width - 1) * step) / 2 - step
      })
    ) {
      excluded++
      continue
    }
    const gap = Math.min(...pts.map((p) => p.y)) - Math.max(...pts.map(height))
    maxGap = Math.max(gap, maxGap)
    checked++
    if (gap > 0) gaps++
  }
  if (!checked) throw Error('No far geometry measured')
  return { checked, excluded, gaps, maxGap, visible: mesh.visible }
}

async function ride(page, st) {
  const { id, vp } = st
  const dir = resolve(out, id)
  mkdirSync(dir, { recursive: true })
  const save = (name, url) => writeFileSync(resolve(dir, name + '.png'), Buffer.from(url.split(',')[1], 'base64'))
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || /wgsl|validation error|shader.*error/i.test(m.text())) errors.push(m.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  if (fixed)
    await page.addInitScript(() => {
      window.rideScenes = []
      window.__THREE_DEVTOOLS__ = {
        dispatchEvent(e) {
          if (e.detail?.isScene) window.rideScenes.push(e.detail)
        }
      }
    })
  await page.goto(preview.url + '&debugCamera=1', { waitUntil: 'networkidle' })
  await waitForEngine(page, 60000, { muted: true })
  await page.addStyleTag({ content: '.hud-shell{display:none!important}' })
  await page.evaluate(({ number }) => {
    const e = window.__CHILL_WINDOW_ENGINE__
    e.setConsistForwardForTest(true)
    e.setTerrainSeedForTest(20261213)
    e.setActiveDrawer('none')
    e.setFreezeForTest({ motion: true, time: false })
    e.setElapsedForTest(120)
    e.jumpToStationDwell(number)
    e.setClimateForTest({
      localSolarTime: 14.5,
      weather: 'clear',
      wetness: 0.1,
      snowCover: 0,
      freezeClock: true,
      nowMs: Date.UTC(2026, 5, 21, 12)
    })
    e.setPassingTrainEnabledForTest(false)
    e.setCarriage('lounge', true)
    e.setSeatIndex(0, true)
    e.setCameraMode('window', true)
    e.setWindowLookForTest(0, 0)
  }, st)
  await page.waitForFunction(
    (id) =>
      window.__CHILL_WINDOW_ENGINE__
        .getStationSurroundingsDiagnostics()
        .stations.some((s) => s.id === id && s.state === 'ready' && s.reveal >= 0.99),
    id,
    { timeout: 60000 }
  )
  await waitFrames(page, 45)
  await page.evaluate(() => {
    const e = window.__CHILL_WINDOW_ENGINE__
    e.setElapsedForTest(120)
    e.setFreezeForTest({ motion: true, time: true })
  })
  const phases = []
  const frames = []
  async function shot(name, exterior) {
    const { url, cam, s } = await page.evaluate((ext) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      if (ext) e.setExteriorZoomForTest(ext)
      return { url: e.captureFrame(), cam: window.__chillDebug.camera.get(), s: e.getVisualDiagnostics().trainS }
    }, exterior)
    save(name, url)
    frames.push({ name, s, cam })
  }
  async function sample(label, until) {
    const m = await page.evaluate(
      async ({ until, stop }) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        const start = e.getVisualDiagnostics().trainS
        const t0 = performance.now()
        e.resetPerfProfile()
        do {
          await new Promise(requestAnimationFrame)
          if (performance.now() - t0 > 100000) throw Error('Train did not reach ' + until)
        } while (
          until === 'stop'
            ? e.getVisualDiagnostics().stationPhase !== 'dwelling'
            : typeof until === 'number'
              ? e.getVisualDiagnostics().trainS < stop + until
              : e.getPerfProfile().frameCount < 60
        )
        const p = e.getPerfProfile(),
          d = e.getVisualDiagnostics()
        return {
          start,
          end: d.trainS,
          n: p.frameCount,
          fps: p.realFps,
          frame: p.phases.frameDeltaMs,
          cpu: p.phases.cpuTotalMs.avg,
          draws: p.phases.drawCalls,
          tris: p.phases.triangles,
          geometries: d.geometries,
          textures: d.textures,
          backend: d.backend,
          hour: d.timeOfDay,
          weather: d.weather,
          ground: d.groundContactAudit
        }
      },
      { until, stop: st.stop }
    )
    console.log(id, label, m.start, m.end, m.n, m.fps.toFixed(1), m.frame.p95, m.draws.max)
    if (
      m.backend !== 'WebGPU' ||
      m.hour !== 14.5 ||
      m.weather !== 'clear' ||
      !m.n ||
      m.ground.floatingTreeCount ||
      m.ground.outOfTerrainBoundsTrees
    )
      errors.push(label + ' invalid render or tree contact')
    phases.push({ label, ...m })
  }
  if (fixed) {
    // Wait through the WebGPU submit and presentation queue before reading the canvas.
    for (const [name, ext] of [
      ['ridge', { distanceM: 130, elevationDeg: 15, azimuthDeg: 68, side: 1, fov: 46, targetAlongTrainM: 0 }],
      [
        'street',
        {
          distanceM: 1,
          fov: vp.fovDeg,
          targetAlongTrainM: vp.along,
          ground: { leftM: vp.left, eyeM: vp.eyeM ?? 2.2, headingRelDeg: vp.headingRelDeg, pitchDeg: 0 }
        }
      ]
    ]) {
      await page.evaluate(async (opt) => {
        for (let i = 0; i < 16; i++) {
          await new Promise(requestAnimationFrame)
          window.__CHILL_WINDOW_ENGINE__.setExteriorZoomForTest({ ...opt, skipRender: true })
        }
      }, ext)
      await shot(name, ext)
    }
    const ground = await page.evaluate(measureBlocks, id)
    for (const offset of [-300, -180, 0, 180, 300]) {
      await page.evaluate(
        ({ stop, offset, number }) => {
          const e = window.__CHILL_WINDOW_ENGINE__
          if (offset) e.setRouteDistanceForTest(stop + offset)
          else e.jumpToStationDwell(number)
          e.setCameraMode('window', true)
          e.setWindowLookForTest(0, 0)
        },
        { ...st, offset }
      )
      await waitFrames(page, 30)
      await shot('fixed' + offset)
    }
    const audio = await assertAudioMuted(page, 'fixed')
    writeFileSync(resolve(dir, 'fixed.json'), JSON.stringify({ st, frames, ground, audio, errors }, null, 2) + '\n')
    console.log(id, ground)
    if (errors.length) throw Error(JSON.stringify(errors))
    return
  }
  await shot('cold')
  for (let trial = 0; trial < 5; trial++) await sample('steady-' + trial)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('HeapProfiler.collectGarbage')
  const heap = await cdp.send('Runtime.getHeapUsage')
  await page.evaluate((stop) => {
    const e = window.__CHILL_WINDOW_ENGINE__
    e.setRouteDistanceForTest(stop - 300)
    e.setCameraMode('window', true)
    e.setWindowLookForTest(0, 0)
  }, st.stop)
  await waitFrames(page, 35)
  await shot('in300')
  await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setFreezeForTest({ motion: false, time: false }))
  for (const [label, end] of [
    ['in180', -180],
    ['in60', -60],
    ['stop', 'stop'],
    ['dwell', 'steady'],
    ['out60', 60],
    ['out180', 180],
    ['out300', 300]
  ]) {
    if (label === 'out60') await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.departNow())
    await sample(label, end)
    await shot(label)
  }
  const audio = await assertAudioMuted(page, 'end')
  const report = { st, phases, frames, heap, audio, errors }
  writeFileSync(resolve(dir, 'ride.json'), JSON.stringify(report, null, 2) + '\n')
  if (errors.length) throw Error(JSON.stringify(errors))
}

const preview = await startPreview(await freePort(4318), { muted: true })
let browser
try {
  const launched = await launchWebGpuBrowser({ width: 1280, height: 800, dpr: 1.5, muted: true })
  browser = launched.browser
  for (const st of stations) {
    const page = await launched.context.newPage()
    try {
      await ride(page, st)
    } finally {
      await page.close()
    }
  }
} finally {
  await browser?.close()
  preview.stop()
}
