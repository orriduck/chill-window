import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { computeAssetHashes } from './generate-asset-hashes.mjs'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'

const YAWS_DEG = [0, 45, 90, 135, 180, 225, 270, 315]
const LENS_OCCLUSION_M = 0.55
const EXTERIOR_LENS_CLEAR_M = 1.5
const MAX_DRAW_CALLS = 220
const PLATFORM_STATIONS = [1, 2]

function parseArgs(argv) {
  const opts = { outDir: resolve('.verify/player-baseline'), port: 4196 }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out-dir' && argv[i + 1]) opts.outDir = resolve(argv[++i])
    else if (argv[i] === '--port' && argv[i + 1]) opts.port = Number(argv[++i]) || opts.port
  }
  return opts
}

async function run() {
  const opts = parseArgs(process.argv.slice(2))
  mkdirSync(opts.outDir, { recursive: true })
  const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8'))
  const expectedHashes = computeAssetHashes(process.cwd())
  const failures = []
  const consoleErrors = []
  const pageErrors = []
  const assetRequests = []

  const preview = await startPreview(opts.port)
  let browser
  try {
    const launched = await launchWebGpuBrowser({ extraArgs: ['--mute-audio'] })
    browser = launched.browser
    const page = await launched.context.newPage()
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })
    page.on('pageerror', (err) => pageErrors.push(err.message || String(err)))
    page.on('response', (res) => {
      let u
      try {
        u = new URL(res.url())
      } catch {
        return
      }
      if (!u.pathname.startsWith('/models/') && !u.pathname.startsWith('/textures/')) return
      const h = u.searchParams.get('h')
      const expected = expectedHashes[u.pathname]
      assetRequests.push({ path: u.pathname, status: res.status(), ok: res.status() === 200 && Boolean(expected) && h === expected })
    })

    await page.goto(preview.url, { waitUntil: 'networkidle' })
    await waitForEngine(page)
    await page.waitForSelector('.loading-screen', { state: 'detached', timeout: 20000 })

    const versionTag = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="app-version"]')
      if (!el) return null
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      const probe = document.createElement('style')
      probe.textContent = '* { pointer-events: auto !important; }'
      document.head.appendChild(probe)
      const stack = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      probe.remove()
      const effectiveOpacity = (node) => {
        let o = 1
        for (let cur = node; cur && cur instanceof Element; cur = cur.parentElement) o *= Number(getComputedStyle(cur).opacity)
        return o
      }
      const paints = (node) => {
        const st = getComputedStyle(node)
        const bgAlpha = Number((st.backgroundColor.match(/[\d.]+/g) ?? [0, 0, 0, 0])[3] ?? 1)
        return st.visibility === 'visible' && effectiveOpacity(node) > 0.05 && (bgAlpha > 0.05 || st.backgroundImage !== 'none' || st.backdropFilter !== 'none')
      }
      const cover = stack.slice(0, Math.max(0, stack.indexOf(el))).find((n) => !el.contains(n) && !n.contains(el) && paints(n))
      return {
        text: el.textContent?.trim() ?? '',
        width: r.width,
        height: r.height,
        centerY: r.top + r.height / 2,
        viewportH: window.innerHeight,
        opacity: Number(cs.opacity),
        visibility: cs.visibility,
        uncovered: stack.includes(el) && !cover,
        coveredBy: cover ? `${cover.tagName.toLowerCase()}.${[...cover.classList].join('.')}` : null
      }
    })
    if (!versionTag) failures.push('version tag [data-testid=app-version] not rendered')
    else {
      if (versionTag.text !== `v${pkg.version}`) failures.push(`version tag shows "${versionTag.text}", expected "v${pkg.version}"`)
      if (versionTag.width < 8 || versionTag.height < 6 || versionTag.opacity < 0.3 || versionTag.visibility !== 'visible')
        failures.push(`version tag not visible: ${JSON.stringify(versionTag)}`)
      if (versionTag.centerY < versionTag.viewportH * 0.8) failures.push(`version tag not at the bottom of the UI (y=${versionTag.centerY})`)
      if (!versionTag.uncovered) failures.push(`version tag is covered by ${versionTag.coveredBy ?? 'another element'}`)
    }

    await page.evaluate(() => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setTerrainSeedForTest(20261213)
      e.jumpToBiome('nordic-alpine', false)
      e.setClimateForTest({ localSolarTime: 10.65, weather: 'clear', wetness: 0.06, snowCover: 0.28, freezeClock: true })
      e.setActiveDrawer('none')
    })

    const viewpoints = []
    const carriages = ['lounge', 'sleeper', 'deluxe', 'bistro']
    for (const carId of carriages) {
      await page.evaluate((id) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        e.setCameraMode('window', true)
        e.setCarriage(id, true)
        e.setCabinState({ lamps: true, stove: true, curtains: false, berthCurtains: false, compartmentDoorOpen: false })
        e.setEnabledProps(['gramophone', 'sketchbook', 'blanket', 'lantern', 'fern', 'spyglass'])
      }, carId)
      await waitFrames(page, 4)
      const seatCount = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.auditInteriorViewpoint().seatCount)
      for (let seat = 0; seat < seatCount; seat++) {
        for (const yaw of YAWS_DEG) {
          await page.evaluate(
            ({ seat, yaw }) => {
              const e = window.__CHILL_WINDOW_ENGINE__
              e.setSeatIndex(seat, true)
              e.setWindowLookForTest(yaw, 0)
            },
            { seat, yaw }
          )
          await waitFrames(page, 3)
          const r = await page.evaluate((maxD) => {
            const e = window.__CHILL_WINDOW_ENGINE__
            const vp = e.auditInteriorViewpoint(maxD)
            const d = e.getVisualDiagnostics()
            return { ...vp, drawCalls: d.drawCalls, audit: d.groundContactAudit }
          }, LENS_OCCLUSION_M)
          const id = `${carId} seat ${seat} (${r.seatLabel}) yaw ${yaw}°`
          viewpoints.push({ id, kind: 'interior', ...r })
          if (r.occluded) failures.push(`${id}: lens blocked by '${r.centerHitName}' at ${r.centerHitDistM} m`)
          if (r.duplicatePropIds.length) failures.push(`${id}: duplicate props ${r.duplicatePropIds.join(', ')}`)
          if (r.teaServiceCount !== 1 || r.journalCount !== 1) failures.push(`${id}: tea=${r.teaServiceCount} journal=${r.journalCount}`)
          if (r.glbSocketPropsCount !== r.totalMountedProps)
            failures.push(`${id}: ${r.totalMountedProps - r.glbSocketPropsCount} props not mounted on GLB sockets`)
          if (r.audit.floatingTreeCount !== 0 || r.audit.outOfTerrainBoundsTrees !== 0) failures.push(`${id}: floating trees ${JSON.stringify(r.audit)}`)
          if (r.drawCalls > MAX_DRAW_CALLS) failures.push(`${id}: ${r.drawCalls} draw calls > ${MAX_DRAW_CALLS}`)
        }
      }
      await page.screenshot({ path: resolve(opts.outDir, `interior-${carId}.png`) })
    }

    const { carCount, totalLengthM: consistLength } = await page.evaluate(
      () => window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics().consistMetrics
    )
    const pitch = consistLength / carCount
    const exteriorS = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getMotionDiagnostics().s)
    await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setCameraMode('exterior', true))
    await waitFrames(page, 6)
    for (let car = 0; car < carCount; car++) {
      for (const side of [1, -1]) {
        await page.evaluate(
          ({ along, side, s }) => {
            const e = window.__CHILL_WINDOW_ENGINE__
            e.setRouteDistanceForTest(s)
            e.setExteriorZoomForTest({ distanceM: 26, elevationDeg: 14, azimuthDeg: 90, side, targetAlongTrainM: along })
          },
          { along: -(car + 0.5) * pitch, side, s: exteriorS }
        )
        await waitFrames(page, 3)
        const lens = await page.evaluate((m) => window.__CHILL_WINDOW_ENGINE__.auditCameraLens(m), EXTERIOR_LENS_CLEAR_M)
        const id = `exterior car ${String(car + 1).padStart(2, '0')} side ${side > 0 ? 'R' : 'L'}`
        viewpoints.push({ id, kind: 'exterior', ...lens })
        if (lens.blocked) failures.push(`${id}: lens blocked by '${lens.nearestHitName}' at ${lens.nearestHitM} m`)
        if (lens.clearanceM < 0) failures.push(`${id}: camera below terrain (clearance ${lens.clearanceM} m)`)
      }
      if (car === 0 || car === carCount - 1) await page.screenshot({ path: resolve(opts.outDir, `exterior-car${car + 1}.png`) })
    }

    for (const stationIndex of PLATFORM_STATIONS) {
      await page.evaluate((idx) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        e.jumpToStationDwell(idx)
        e.setCameraMode('platform', true)
      }, stationIndex)
      await waitFrames(page, 10)
      const lens = await page.evaluate((m) => window.__CHILL_WINDOW_ENGINE__.auditCameraLens(m), EXTERIOR_LENS_CLEAR_M)
      const id = `platform station ${stationIndex}`
      viewpoints.push({ id, kind: 'platform', ...lens })
      if (lens.blocked) failures.push(`${id}: lens blocked by '${lens.nearestHitName}' at ${lens.nearestHitM} m`)
      await page.screenshot({ path: resolve(opts.outDir, `platform-${stationIndex}.png`) })
    }

    const badAssets = assetRequests.filter((r) => !r.ok)
    if (assetRequests.length === 0) failures.push('no /models/* or /textures/* requests observed')
    if (badAssets.length) failures.push(`${badAssets.length} asset responses without the current ?h= hash or not 200: ${JSON.stringify(badAssets.slice(0, 5))}`)
    if (consoleErrors.length) failures.push(`${consoleErrors.length} console errors: ${consoleErrors.slice(0, 3).join(' | ')}`)
    if (pageErrors.length) failures.push(`${pageErrors.length} page errors: ${pageErrors.slice(0, 3).join(' | ')}`)

    const report = {
      timestamp: new Date().toISOString(),
      version: pkg.version,
      versionTag,
      viewpointsChecked: viewpoints.length,
      assetRequests: assetRequests.length,
      badAssets: badAssets.length,
      failures,
      viewpoints
    }
    writeFileSync(resolve(opts.outDir, 'player-baseline.json'), JSON.stringify(report, null, 2))
    console.log(
      `[player-baseline] ${viewpoints.length} viewpoints, ${assetRequests.length} asset requests, version ${versionTag?.text ?? 'missing'} -> ${opts.outDir}`
    )
    if (failures.length) {
      console.error(`[player-baseline] FAILED (${failures.length}):\n  - ${failures.join('\n  - ')}`)
      process.exitCode = 1
    } else {
      console.log('[player-baseline] PASSED')
    }
  } finally {
    await browser?.close()
    preview.stop()
  }
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
