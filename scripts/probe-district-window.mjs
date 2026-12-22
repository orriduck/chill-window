// Run under lockf with a loopback Vite dev server. Reports stay in the local output directory; share results in chat.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { launchWebGpuBrowser, waitForEngine } from './lib/browser.mjs'
import { summariseFrames } from './lib/frameStability.mjs'

const [out, ...names] = process.argv.slice(2)
const cases = {
  hall: ['shanghai', -60, 0, 15, 7],
  screen: ['suzhou', -62, 1, 282, 7],
  south: ['suzhou', -1790, 0, 8, 16],
  wing: ['suzhou', -75, 0, 18, 9],
  shanghai: ['shanghai', -258, 0, 24, 12],
  paris: ['paris', -191, 1, 280, 8],
  dyer: ['ny', -632, 0, 25, 12],
  ny: ['ny', -475, 0, 25, 12],
  station: ['ny', -138, 0, 25, 12],
  edge: ['shanghai', -1450, 0, 8, 16]
}
const records = JSON.parse(readFileSync('scripts/fixtures/district-window-controls.json'))

records.suzhou = { controls: { id: 'suzhou-north', stop: 57777637 } }
mkdirSync(out, { recursive: true })
const { browser, context } = await launchWebGpuBrowser({ width: 1200, height: 750, dpr: 1 })
const errors = []
try {
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const url = new URL('http://127.0.0.1:4512/?debugControls=1&mute=1')
  url.port = process.env.DISTRICT_PORT || '4512'
  await page.goto(url.href)
  await waitForEngine(page, 120000)
  const { packs } = await (await fetch(new URL('/packs/index.json', url))).json()
  await page.evaluate(async () => {
    const path = performance.getEntriesByType('resource').find((r) => r.name.includes('/three_webgpu.js'))?.name
    const T = await import(path)
    // Retain a read-only reference for projection and ray tests. Restore the hook on first use.
    const original = T.Scene.prototype.onBeforeRender
    T.Scene.prototype.onBeforeRender = function (renderer, scene, camera, ...args) {
      if (camera.isPerspectiveCamera && this.getObjectByName('StationSurroundings')) {
        window.sample = { scene: this, camera, T, backend: renderer.backend.constructor.name }
        T.Scene.prototype.onBeforeRender = original
      }
      original.call(this, renderer, scene, camera, ...args)
    }
  })
  for (const name of names.length ? names : Object.keys(cases)) {
    const [city, offset, seat, yaw, pitch] = cases[name]
    const { id, stop } = records[city].controls
    const controls = { id, stop, offset, seat, yaw, pitch }
    await page.evaluate(({ stop, offset, seat, yaw, pitch }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setConsistForwardForTest(true)
      e.setTerrainSeedForTest(20261213)
      e.setActiveDrawer('none')
      e.setCabinState({ lamps: false, curtains: false })
      window.__chillControls.run([
        { op: 'view', value: 'window' },
        { op: 'carriage', value: 'lounge' },
        { op: 'seat', value: seat },
        { op: 'time', value: 14.5 },
        { op: 'weather', value: 'clear' }
      ])
      e.setClimateForTest({
        localSolarTime: 14.5,
        weather: 'clear',
        wetness: 0,
        snowCover: 0,
        freezeClock: true,
        nowMs: Date.UTC(2026, 5, 21, 12)
      })
      e.jumpToS(stop + offset)
      e.setWindowLookForTest(yaw, pitch)
    }, controls)
    const pack = packs.find((p) => p.id === id)?.hash ?? null
    if (!pack && !(id === 'suzhou-north' && process.env.SUZHOU_BASE === '1')) throw new Error('Missing district ' + id)
    if (!pack) await page.waitForTimeout(3500)
    else await page.waitForFunction(
      ({ id, stop }) =>
        window.sample &&
        window.__CHILL_WINDOW_ENGINE__
          .getStationSurroundingsDiagnostics()
          .stations.some((k) => k.id === id && Math.abs(k.stopS - stop) < 1 && k.state === 'ready' && k.reveal === 1),
      controls,
      { timeout: 45000 }
    )
    const result = { controls, pack }
    for (const record of [false, true]) {
      const data = await page.evaluate(
        async ({ controls, record, pack }) => {
          const { id, stop, offset, yaw, pitch } = controls
          const e = window.__CHILL_WINDOW_ENGINE__
          e.jumpToS(stop + offset)
          e.setWindowLookForTest(yaw, pitch)
          await new Promise((resolve) => setTimeout(resolve, 400))
          const { scene, camera, T, backend } = window.sample
          const root = pack ? scene.getObjectByName('StationKit_' + id + '_Baked') : scene
          const eye = () => root.worldToLocal(camera.getWorldPosition(new T.Vector3()))
          const dir = root.worldToLocal(camera.getWorldDirection(new T.Vector3()).add(camera.position)).sub(eye())
          const start = eye().toArray()
          const frames = [],
            states = new Set()
          const landmarks = []
          // Project the actual camera through the same baked station transform as the district.
          const inspect = () => {
            const p = (x, y, z) => root.localToWorld(new T.Vector3(x, y, z))
            const ndc = (v) => v.clone().project(camera).toArray().slice(0, 2)
            if (id === 'paris-gare-de-lyon') {
              const face = p(-60.1, 48.35, -142.15)
              const ray = new T.Raycaster(
                camera.position,
                face.clone().sub(camera.position).normalize(),
                0.05,
                camera.position.distanceTo(face) - 0.65
              )
              const list = []
              scene.traverseVisible((o) => {
                if (o.isMesh && !o.isInstancedMesh && !o.material.transparent && o.material.visible) list.push(o)
              })
              const hit = ray.intersectObjects(list, false)[0]
              landmarks.push({
                dial: ndc(face),
                blocker: hit ? [hit.object.name || hit.object.parent?.name, hit.distance] : null
              })
            }
            if (offset === -1450 || (offset === -1790 && root !== scene)) {
              const target = offset === -1450 ? p(-453, 8, 175) : p(561, 20, -154)
              const roof = offset === -1450 ? p(37, 10, -217) : p(37.4, 10, -200.6)
              const meshes = root.parent.children.filter((m) => m.visible && m.name.endsWith('_B'))
              let nearest = Infinity,
                corner
              for (const m of meshes) {
                const a = m.geometry.attributes.position
                for (let i = 0; i < a.count; i++) {
                  const v = new T.Vector3().fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld)
                  if (v.distanceTo(target) < nearest) {
                    nearest = v.distanceTo(target)
                    corner = v
                  }
                }
              }
              landmarks.push({
                cornerError: nearest,
                nearB: ndc(corner),
                distance: camera.position.distanceTo(corner),
                roof: ndc(roof),
                farActive: root.parent.children.some((m) => m.visible && m.name.endsWith('_Bfar'))
              })
            }
          }
          if (record) inspect()
          let video, stream
          const blobs = []
          if (record) {
            stream = document.querySelector('canvas').captureStream(30)
            video = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 5000000 })
            video.ondataavailable = (event) => blobs.push(event.data)
            video.start()
          }
          e.takeFrameDeltasForTest()
          const t0 = performance.now()
          await new Promise((resolve) => {
            const tick = (now) => {
              const k = e.getStationSurroundingsDiagnostics().stations.find((k) => k.id === id)
              states.add([k?.state, k?.reveal, k?.rings.A.triangles].join('/'))
              frames.push(e.getMotionDiagnostics().s - stop)
              if (now - t0 < 5000) requestAnimationFrame(tick)
              else resolve()
            }
            requestAnimationFrame(tick)
          })
          const deltas = e.takeFrameDeltasForTest()
          const end = eye().toArray()
          if (video) {
            await new Promise((resolve) => {
              video.onstop = resolve
              video.stop()
            })
            stream.getTracks().forEach((t) => t.stop())
            window.clip = await new Promise((resolve) => {
              const r = new FileReader()
              r.onload = () => resolve(r.result.split(',')[1])
              r.readAsDataURL(new Blob(blobs))
            })
          }
          if (record) inspect()
          return {
            backend,
            start,
            end,
            landmarks,
            dir: dir.toArray(),
            states: [...states],
            first: frames[0],
            last: frames.at(-1),
            samples: frames.length,
            backsteps: frames.filter((v, i) => i && v < frames[i - 1]).length,
            deltas
          }
        },
        { controls, record, pack }
      )
      const { deltas, ...sample } = data
      if (!record) {
        result.timing = { ...sample, ...summariseFrames(deltas), deltas }
        console.log(name, sample, result.timing.fps)
        await page.screenshot({ path: out + '/' + name + '.png' })
      } else {
        result.clip = sample
        writeFileSync(out + '/' + name + '.webm', Buffer.from(await page.evaluate(() => window.clip), 'base64'))
      }
    }
    writeFileSync(out + '/' + name + '.json', JSON.stringify({ ...result, errors }, null, 2))
  }
  if (errors.length) throw new Error(errors.join('\n'))
} finally {
  await browser.close()
}
