/**
 * The built game in a muted browser, for pictures and frame rates at a place of any leg. The one page opener of the scenery
 * tools: it takes the saved ride past Boston, waits until the houses and streets stand, and frees the camera.
 *
 * A pose is { position, lookAt, fov, train } with points [ahead, left, up] in metres from the rail at the place, in the
 * direction of the leg (`own` gives a kit with a world origin of its own). `up` counts from the rail, or from the land when the point has a fourth value 'land'.
 */
import { createServer } from 'node:net'
import { enterRide, launchWebGpuBrowser, startPreview, waitFrames, withMutedQuery } from '../../scripts/lib/browser.mjs'
import { summariseFrames } from '../../scripts/lib/frameStability.mjs'

/** A saved ride holds for places this near; farther the page starts again. */
const RIDE_REACH_M = 400
const SEAT_UP_M = 2.5

export const VIEWS = {
  seat: { seat: true, seatIndex: 0, yawDeg: 0, pitchDeg: 0, train: true },
  'seat-right': { seat: true, seatIndex: 1, yawDeg: 0, pitchDeg: 0, train: true },
  left: { position: [0, 1.7, SEAT_UP_M], lookAt: [1, 40, 1.6], fov: 62 },
  right: { position: [0, -1.7, SEAT_UP_M], lookAt: [1, -40, 1.6], fov: 62 },
  front: { position: [0, 0, 2.7], lookAt: [60, 0, 1.6], fov: 62 },
  chase: { position: [-46, 16, 11], lookAt: [30, 0, 2.5], fov: 44, train: true },
  ground: { position: [40, 9, 1.7, 'land'], lookAt: [160, -6, 1.2], fov: 50, train: true },
  high: { position: [-300, 260, 220, 'land'], lookAt: [900, -400, 0], fov: 50, train: true },
  above: { position: [-30, 0, 62], lookAt: [14, 0, 0], fov: 62 },
  opposite: { position: [0, -2.6, 3.4], lookAt: [60, -4.6, 0], fov: 50, train: true }
}

/** Two agents never share a preview: it could serve the build of the other one. */
const freePort = () => new Promise((done) => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)) }) })

export async function openGame({ url, port, width = 960, height = 540, dpr = 1, headless = true } = {}) {
  const preview = url ? null : await startPreview(port ?? await freePort()), base = withMutedQuery(url ?? preview.url)
  const { browser, context } = await launchWebGpuBrowser({ width, height, dpr, headless })
  let page = null, at = null
  const errors = []

  async function start(spot) {
    await page?.close()
    page = await context.newPage()
    page.on('pageerror', (e) => errors.push(String(e)))
    const { routeM, ...boston } = spot.ride ?? {}
    const save = spot.ride ? { routeDistanceM: routeM, visitedStationIds: ['boston-south'], backgroundTrack: null, boston } : { routeDistanceM: 0, visitedStationIds: ['zurich-hb'], backgroundTrack: null }
    await page.addInitScript((ride) => localStorage.setItem('chill-window:journey-progress:v2', ride), JSON.stringify(save))
    await page.goto(`${base}${base.includes('?') ? '&' : '?'}debugCamera=1&stations=all`)
    await page.waitForFunction(() => Boolean(window.__CHILL_WINDOW_ENGINE__ && window.__chillDebug && document.querySelector('.hud-shell')), null, { timeout: 180_000 })
    if (spot.ride) await enterRide(page, 60_000)
    await page.addStyleTag({ content: '.loading-screen,.hud-shell{display:none!important}' })
  }

  /** Puts the train at a spot of place.mjs and waits for the scenery. */
  async function stand(spot, { hour = 13, weather = 'clear', date = '2026-07-01' } = {}) {
    if (!page || (spot.ride && !(at?.ride && Math.abs(at.trainS - spot.trainS) < RIDE_REACH_M))) { await start(spot); at = spot }
    const s = await page.evaluate(async ({ s, ride, hour, weather, nowMs }) => {
      const e = window.__CHILL_WINDOW_ENGINE__, wait = (ms) => new Promise((r) => setTimeout(r, ms)), t0 = performance.now()
      e.setActiveDrawer('none')
      e.setFreezeForTest({ motion: true })
      if (!ride) e.setRouteDistanceForTest(s)
      e.setClimateForTest({ localSolarTime: hour, weather, wetness: weather === 'clear' ? 0.1 : 0.8, freezeClock: true, nowMs })
      let calm = 0
      while (calm < 5) {
        if (performance.now() - t0 > 90_000) throw new Error('The scenery did not finish in 90 s')
        await wait(150)
        const kits = e.getStationSurroundingsDiagnostics?.()?.stations ?? []
        calm = !e.isSceneryPendingForTest() && kits.every((k) => k.state === 'ready' && (k.reveal ?? 1) >= 1) ? calm + 1 : 0
      }
      return e.getMotionDiagnostics().s
    }, { s: spot.trainS, ride: Boolean(spot.ride), hour, weather, nowMs: Date.parse(`${date}T12:00:00Z`) })
    if (Math.abs(s - spot.trainS) > (spot.ride ? RIDE_REACH_M + 100 : 5)) throw new Error(`The game stands ${Math.round(s - spot.trainS)} m from km ${spot.km}`)
    at = { ...spot, trainS: spot.ride ? s : spot.trainS }
    await waitFrames(page, 20)
    return { ...spot, base: spot.s - at.trainS }
  }

  /** One picture (PNG) from a pose, at a spot that `stand` gave back. */
  async function shoot(spot, pose, frames = 8, [w, h] = [width, height]) {
    if (page.viewportSize().width !== w || page.viewportSize().height !== h) { await page.setViewportSize({ width: w, height: h }); await waitFrames(page, 20) }
    await page.evaluate(({ base, way, own, pose }) => {
      const e = window.__CHILL_WINDOW_ENGINE__, cam = window.__chillDebug.camera
      if (pose.seat) {
        e.setDebugIsolation({ train: true, forest: !pose.bare, groundCover: !pose.bare })
        cam.window()
        e.setCarriage('lounge', true)
        e.setCameraMode('window', true)
        if (typeof pose.seatIndex === 'number') e.setSeatIndex(pose.seatIndex, true)
        if (pose.yawDeg || pose.pitchDeg) e.setWindowLookForTest(pose.yawDeg ?? 0, pose.pitchDeg ?? 0)
        return
      }
      e.setDebugIsolation({ train: Boolean(pose.train), forest: !pose.bare, groundCover: !pose.bare })
      const read = (along, left) => cam.set({ position: { along, left, up: 0 }, lookAt: { along, left, up: -1 }, fov: 50 }).position
      const o = read(base, 0), dir = (p) => { const x = p[0] - o[0], z = p[2] - o[2], n = Math.hypot(x, z); return [x / n, z / n] }
      const f = own ? [0, 1] : dir(read(base + 10 * way, 0)), l = own ? [1, 0] : dir(read(base, 10 * way))
      if (own) [o[0], o[2]] = own
      const point = ([a, b, up, from]) => { const x = o[0] + f[0] * a + l[0] * b, z = o[2] + f[1] * a + l[1] * b; return [x, (from === 'land' ? cam.groundY([x, 0, z]) : o[1]) + up, z] }
      cam.set({ position: point(pose.position), lookAt: point(pose.lookAt), fov: pose.fov })
    }, { base: spot.base, way: spot.way, own: spot.own ?? null, pose })
    await waitFrames(page, frames)
    const url = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())
    return Buffer.from(url.split(',')[1], 'base64')
  }

  /** The square of `half` metres round a point, from straight above, `bare` without trees. The left of the line is left, ahead is up. */
  async function above(spot, half, left = 0, size = 1000, { fov = 30, bare = false } = {}) {
    const up = half / Math.tan((fov * Math.PI) / 360)
    return shoot(spot, { position: [-0.5, left, up, 'land'], lookAt: [0, left, 0, 'land'], fov, bare }, 30, [size, size])
  }

  /** Every surface that the game draws in the square of `half` metres round `[0, left]`, in cells of `step` metres: `{ side, surfaces, hits, railY }`. */
  async function surfaces(spot, half, left = 0, step = 1.5) {
    return page.evaluate(async ({ base, way, half, left, step }) => {
      const cam = window.__chillDebug.camera, read = (along, aside) => cam.set({ position: { along, left: aside, up: 0 }, lookAt: { along, left: aside, up: -1 }, fov: 50 }).position
      const o = read(base, 0), dir = (p) => { const x = p[0] - o[0], z = p[2] - o[2], n = Math.hypot(x, z); return [x / n, z / n] }, ahead = dir(read(base + 10 * way, 0)), side = dir(read(base, 10 * way))
      const got = await window.__CHILL_WINDOW_ENGINE__.getSurfacesForTest({ at: [o[0] + side[0] * left, o[2] + side[1] * left], ahead, left: side, half, step })
      return { ...got, railY: o[1] }
    }, { base: spot.base, way: spot.way, half, left, step })
  }

  /** Placed game trees inside the square of `half` metres round `[0, left]` at `spot`: `[along, left, radiusM, kind][]`. */
  async function trees(spot, half, left = 0) {
    return page.evaluate(({ s, way, left, half }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      return e.getTreesForTest ? e.getTreesForTest(s, way, left, half) : []
    }, { s: spot.s, way: spot.way, left, half })
  }

  /** Rides on at the frame cap and measures it: from the seat, or from a free camera that goes with the train. */
  async function ride(view, seconds) {
    const r = await page.evaluate(async ({ pose, seconds }) => {
      const e = window.__CHILL_WINDOW_ENGINE__, wait = (ms) => new Promise((r) => setTimeout(r, ms)), deltas = [], draws = [], triangles = [], point = ([along, left, up, from]) => ({ along, left, up, aboveGround: from === 'land' })
      e.setDebugIsolation({ train: true })
      if (pose) window.__chillDebug.camera.set({ position: point(pose.position), lookAt: point(pose.lookAt), fov: pose.fov, follow: true })
      else { window.__chillDebug.camera.window(); e.setCarriage('lounge', true); e.setCameraMode('window', true) }
      e.setFreezeForTest({ motion: false })
      await wait(5_000)
      const from = e.getMotionDiagnostics().s
      e.takeFrameDeltasForTest()
      for (let i = 0; i < seconds; i++) {
        await wait(1_000)
        const { phases } = e.getPerfProfile()
        deltas.push(...e.takeFrameDeltasForTest())
        draws.push(phases.drawCalls?.max ?? 0)
        triangles.push(phases.triangles?.max ?? 0)
      }
      e.setFreezeForTest({ motion: true })
      return { deltas, draws: Math.max(...draws), triangles: Math.max(...triangles), from, to: e.getMotionDiagnostics().s }
    }, { pose: view === 'seat' ? null : VIEWS[view], seconds })
    return { ...summariseFrames(r.deltas), draws: r.draws, triangles: r.triangles, fromS: r.from, toS: r.to }
  }

  return {
    stand, shoot, above, surfaces, trees, ride, errors, url: url ?? preview.url, get page() { return page },
    async close() { await browser.close(); preview?.stop() }
  }
}
