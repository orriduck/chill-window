/**
 * Station shot pack and runs (docs/landscape/stations/VERIFY.md sections 3–5).
 *
 *   npm run verify:stations -- --station zurich-hb                       # shot pack + 120-frame timing (P1)
 *   npm run verify:stations -- --station zurich-hb --rings A,B           # only these rings on (P1 per-ring cost)
 *   npm run verify:stations -- --station zurich-hb --approach            # real-time approach, dwell, departure (P2, P3); --approach-m 10000 starts 10 km out
 *   npm run verify:stations -- --station zurich-hb --layout              # scene placements vs OSM footprints (V1)
 *   npm run verify:stations -- --station zurich-hb --out-dir .verify/stations/base/zurich-hb
 *   npm run verify:stations -- --station zurich-hb --uncapped            # no frame rate step, no vsync: frame time shows the real GPU cost
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { captureSelfCheck } from './lib/captureCheck.mjs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'
import { dataUrlBytes, encodeWebp } from './lib/imageDiff.mjs'
import { loadSourceModules } from './lib/ssr.mjs'
import { compareLayout } from './lib/stationLayout.mjs'
import { buildPacks, loadNetworkFacts } from '../tools/station-packs/bake.mjs'
import { bakeStationGlb } from '../tools/station-packs/bakeGlb.mjs'

export const SEED = 20261213
const NOW_MS = Date.UTC(2026, 5, 21, 12, 0, 0)
const ELAPSED_S = 120
const LOCAL_HOURS = 14.5
const SETTLE_FRAMES = 90
const SAMPLE_FRAMES = 120
const PIN_FRAMES = 30
const PREVIEW_WIDTH = 1280
export const LIMITS = { triangles: 850_000, platformTriangles: 1_100_000, drawCalls: 220, avgMs: 24, p95Ms: 34, maxMs: 50 }
const APPROACH_M = 5_000
const DWELL_S = 180
const SLOW_FRAME_MS = 50
const RIGHT_WINDOW_YAW_DEG = 270
const TELEPORT_SKIP_S = 2

function parseArgs(argv) {
  const opts = { station: 'zurich-hb', uncapped: false, png: false, rings: null, approach: false, layout: false, shots: [], outDir: null, port: 4189, dwellSeconds: DWELL_S, earthView: null, approachM: APPROACH_M }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--station' && argv[i + 1]) opts.station = argv[++i]
    else if (a === '--rings' && argv[i + 1]) opts.rings = argv[++i].split(',').map((r) => r.trim().toUpperCase()).filter(Boolean)
    else if (a === '--approach') opts.approach = true
    else if (a === '--no-passing-train') opts.noPassingTrain = true
    else if (a === '--layout') opts.layout = true
    else if (a === '--png') opts.png = true
    else if (a === '--uncapped') opts.uncapped = true
    else if (a === '--earth-view' && argv[i + 1]) opts.earthView = argv[++i]
    else if (a === '--shot' && argv[i + 1]) opts.shots.push(argv[++i])
    else if (a === '--out-dir' && argv[i + 1]) opts.outDir = resolve(argv[++i])
    else if (a === '--port' && argv[i + 1]) opts.port = Number(argv[++i]) || opts.port
    else if (a === '--approach-m' && argv[i + 1]) opts.approachM = Number(argv[++i]) || opts.approachM
    else if (a === '--dwell-seconds' && argv[i + 1]) opts.dwellSeconds = Number(argv[++i]) || opts.dwellSeconds
  }
  opts.outDir ??= resolve('.verify/stations', opts.station + (opts.rings ? `-rings-${opts.rings.join('') || 'none'}` : ''))
  return opts
}

/** Rings A, C and D come ready made in the station pack, so the scene has no placements for them: bake the pack again and take the baker's. */
async function packLayout(id) {
  const facts = await loadNetworkFacts(resolve('.'), { withBakeModules: true })
  let out = { hasHero: false, placements: [] }
  try {
    await buildPacks({
      stationsDir: resolve('public/stations'),
      stations: facts.stations,
      tracks: facts.tracks,
      only: [id],
      bakeScene: async (opts) => {
        const baked = await bakeStationGlb({ ...opts, mods: facts.mods })
        out = { hasHero: opts.hasHero, placements: baked.placements }
        return baked
      }
    })
  } finally {
    await facts.close()
  }
  return out
}

export async function planStation(id) {
  const { server, modules } = await loadSourceModules(['/src/world/GlobalRailNetwork.ts'])
  try {
    const [net] = modules
    const number = net.getStationIndexById(id)
    const station = net.GLOBAL_STATIONS[number - 1]
    if (!station || station.id !== id) throw new Error(`unknown station "${id}"`)
    const idx = number - 1
    const lapNumber = number + net.GLOBAL_STATIONS.length
    return { id, idx, number, lapNumber, name: station.name, stopS: net.getStationStopS(number), lapStopS: net.getStationStopS(lapNumber), platformSide: station.platformSide }
  } finally {
    await server.close()
  }
}

export function readOsm(id) {
  const osm = JSON.parse(readFileSync(resolve('docs/landscape/stations/osm', `${id}.json`), 'utf8'))
  const packed = (part) => {
    const file = resolve('docs/landscape/stations/osm', `${id}.${part}.json.gz`)
    return existsSync(file) ? JSON.parse(gunzipSync(readFileSync(file)).toString('utf8')) : null
  }
  return { osm, massing: packed('massing'), corridor: packed('corridor') }
}

function skylineYaw(osm) {
  const far = osm.rings?.skyline?.far ?? []
  let best = -1
  let bin = 0
  far.forEach((v, i) => {
    if (typeof v === 'number' && v > best) {
      best = v
      bin = i
    }
  })
  const bearing = bin * 2
  const rel = (((bearing - osm.frame.travelBearingDeg) % 360) + 540) % 360 - 180
  return { bearing, rel, side: rel < 0 ? 'left' : 'right' }
}

/** VERIFY.md section 3. Cameras are relative to the train at the stop; the stop is approached on lap 2 so the train arrives from the previous station. */
/**
 * A drone shot matching a Google Earth view string (`@lat,lon,<alt>a,<range>d,<fov>y,<heading>h,<tilt>t` from the
 * Earth URL), so our scene and the Earth 3D view can be compared side by side. Earth is only looked at, never copied.
 */
export function earthViewShot(view, osm, lapNumber, base) {
  const m = /@?(-?[\d.]+),(-?[\d.]+),[\d.]+a,([\d.]+)d,([\d.]+)y,(-?[\d.]+)h,([\d.]+)t/.exec(view)
  if (!m) throw new Error(`--earth-view: cannot read ${view}`)
  const [lat, lon, range, fov, heading, tilt] = m.slice(1).map(Number)
  const o = osm.resolved
  const east = (lon - o.lon) * 111320 * Math.cos((o.lat * Math.PI) / 180)
  const north = (lat - o.lat) * 110540
  const b = (osm.frame.travelBearingDeg * Math.PI) / 180
  const along = east * Math.sin(b) + north * Math.cos(b)
  const azimuthDeg = osm.frame.travelBearingDeg - (heading + 180)
  return { id: 'earth-view', camera: 'exterior', stationNumber: lapNumber, ext: { distanceM: range, elevationDeg: 90 - tilt, azimuthDeg, side: 1, fov, targetAlongTrainM: Math.round(along) }, ...base }
}

export function buildShots(st, osm, earthView = null) {
  const stationSide = osm.station?.building?.side === 'left' ? -1 : 1
  const sky = skylineYaw(osm)
  const platformLeft = osm.frame.platformSideInGame !== 'right'
  const seat = (left) => (left ? { seatIndex: 0, yawDeg: 0 } : { seatIndex: 1, yawDeg: RIGHT_WINDOW_YAW_DEG })
  const base = { localHours: LOCAL_HOURS, weather: 'clear', wetness: 0.1 }
  const shots = [
    { id: 'arrive', camera: 'window', routeS: st.lapStopS - 600, ...seat(platformLeft), ...base },
    { id: 'depart', camera: 'window', routeS: st.lapStopS + 600, ...seat(!platformLeft), ...base },
    { id: 'exterior', camera: 'exterior', stationNumber: st.lapNumber, ext: { distanceM: 155, elevationDeg: 15, azimuthDeg: 90, side: -stationSide, fov: 50, targetAlongTrainM: 0 }, ...base },
    { id: 'skyline', camera: 'window', stationNumber: st.lapNumber, ...seat(sky.side === 'left'), skylineBearingDeg: sky.bearing, ...base },
    { id: 'top-2km', camera: 'exterior', stationNumber: st.lapNumber, ext: { distanceM: 3700, elevationDeg: 89, azimuthDeg: 0, side: 1, fov: 30, targetAlongTrainM: 0 }, ...base },
    { id: 'aerial', camera: 'exterior', stationNumber: st.lapNumber, ext: { distanceM: 700, elevationDeg: 38, azimuthDeg: 60, side: -stationSide, fov: 50, targetAlongTrainM: 0 }, ...base }
  ]
  if (earthView) shots.push(earthViewShot(earthView, osm, st.lapNumber, base))
  for (const az of [0, 90, 180, 270]) {
    shots.push({ id: `horizon-${az}`, camera: 'exterior', stationNumber: st.lapNumber, ext: { distanceM: 420, elevationDeg: 3, azimuthDeg: az + 180, side: 1, fov: 30, targetAlongTrainM: 0 }, ...base })
  }
  return shots
}

export async function applyShot(page, shot, rings) {
  await page.evaluate(
    ({ shot, seed, nowMs, elapsedS, rings }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setConsistForwardForTest?.(true)
      e.setTerrainSeedForTest(seed)
      e.setElapsedForTest(elapsedS)
      e.setActiveDrawer('none')
      if (rings && e.setStationRingsForTest) e.setStationRingsForTest(rings)
      if (shot.stationNumber) e.jumpToStationDwell(shot.stationNumber)
      else e.setRouteDistanceForTest(shot.routeS)
      e.setClimateForTest({ localSolarTime: shot.localHours, weather: shot.weather, wetness: shot.wetness, snowCover: 0, freezeClock: true, nowMs })
      e.setCarriage('lounge', true)
      e.setSeatIndex(shot.seatIndex ?? 0, true)
      if (shot.camera === 'exterior') e.setExteriorZoomForTest(shot.ext)
      else e.setCameraMode(shot.camera, true)
      if (shot.camera === 'window') e.setWindowLookForTest(shot.yawDeg ?? 0, 0)
    },
    { shot, seed: SEED, nowMs: NOW_MS, elapsedS: ELAPSED_S, rings }
  )
}

export async function pinFrames(page, shot, frames) {
  await page.evaluate(
    ({ shot, frames }) =>
      new Promise((res) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        let i = 0
        const step = () => {
          if (!shot.stationNumber) e.setRouteDistanceForTest(shot.routeS)
          if (shot.camera === 'exterior') e.setExteriorZoomForTest({ ...shot.ext, skipRender: true })
          if (shot.camera === 'window') e.setWindowLookForTest(shot.yawDeg ?? 0, 0)
          if (++i >= frames) res(null)
          else requestAnimationFrame(step)
        }
        requestAnimationFrame(step)
      }),
    { shot, frames }
  )
}

/** Waits until the kit of `id` is ready; with `stopS`, the ready kit must be the one built for that stop (a jump to another lap rebuilds it). */
export async function waitStationReady(page, id, timeoutMs = 30_000, stopS = null) {
  const t0 = Date.now()
  while (Date.now() - t0 < timeoutMs) {
    const ready = await page.evaluate(({ id, stopS }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      const d = e.getStationSurroundingsDiagnostics?.()
      if (!d) return true
      const s = d.stations.find((x) => x.id === id)
      if (!s) return !e.hasStationKitForTest?.(id)
      return s.state === 'ready' && (stopS === null || Math.abs(s.stopS - stopS) < 1)
    }, { id, stopS })
    if (ready) return true
    await waitFrames(page, 15)
  }
  return false
}

export async function captureShot(page, shot, st, rings) {
  await applyShot(page, shot, rings)
  await waitFrames(page, SETTLE_FRAMES)
  if (!(await waitStationReady(page, st.id, 30_000, st.lapStopS))) throw new Error(`${shot.id}: station surroundings for ${st.id} never became ready`)
  await applyShot(page, shot, rings)
  await waitFrames(page, 30)
  const stats = await page.evaluate(
    ({ shot, frames }) =>
      new Promise((res) => {
        const e = window.__CHILL_WINDOW_ENGINE__
        e.resetPerfProfile()
        const t0 = performance.now()
        const step = () => {
          const p = e.getPerfProfile()
          if (p.frameCount < frames && performance.now() - t0 < 15000) return requestAnimationFrame(step)
          const d = e.getVisualDiagnostics()
          const f = p.phases.frameDeltaMs
          res({
            frames: p.frameCount,
            fps: p.realFps,
            avgMs: f.avg,
            p95Ms: f.p95,
            maxMs: f.max,
            drawCalls: p.phases.drawCalls.max,
            triangles: Math.round(p.phases.triangles.avg),
            trianglesMax: p.phases.triangles.max,
            geometries: d.geometries,
            textures: d.textures,
            trainS: Math.round(d.trainS),
            backend: d.backend,
            surroundings: e.getStationSurroundingsDiagnostics?.() ?? null,
            groundContact: e.auditGroundContact()
          })
        }
        requestAnimationFrame(step)
      }),
    { shot, frames: SAMPLE_FRAMES }
  )
  await applyShot(page, shot, rings)
  await pinFrames(page, shot, PIN_FRAMES)
  const png = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())
  if (!png) throw new Error(`${shot.id}: captureFrame returned nothing`)
  return { stats, png }
}

function checkShot(shot, s, failures) {
  if (s.triangles > LIMITS.triangles) failures.push(`${shot.id}: mean ${s.triangles} triangles > ${LIMITS.triangles}`)
  if (s.drawCalls > LIMITS.drawCalls) failures.push(`${shot.id}: max ${s.drawCalls} draw calls > ${LIMITS.drawCalls}`)
  if (s.avgMs > LIMITS.avgMs) failures.push(`${shot.id}: avg frame ${s.avgMs} ms > ${LIMITS.avgMs}`)
  if (s.p95Ms > LIMITS.p95Ms) failures.push(`${shot.id}: p95 frame ${s.p95Ms} ms > ${LIMITS.p95Ms}`)
  if (s.maxMs > LIMITS.maxMs) failures.push(`${shot.id}: frame of ${s.maxMs} ms > ${LIMITS.maxMs}`)
  const g = s.groundContact
  if (g.floatingTreeCount !== 0 || g.outOfTerrainBoundsTrees !== 0) failures.push(`${shot.id}: trees floating ${g.floatingTreeCount}, out of bounds ${g.outOfTerrainBoundsTrees}`)
}

/** P2 and P3: from `approachM` before the stop, dwell with hold, depart to `approachM` after. Samples once per second. */
async function runApproach(page, st, opts, requests) {
  const runMaxS = Math.ceil(opts.approachM / (55 / 3.6)) + 120
  await page.evaluate(
    ({ s, seed, nowMs, noPassingTrain }) => {
      const e = window.__CHILL_WINDOW_ENGINE__
      e.setConsistForwardForTest?.(true)
      e.setTerrainSeedForTest(seed)
      e.setElapsedForTest(null)
      e.setActiveDrawer('none')
      e.setClimateForTest({ localSolarTime: 14.5, weather: 'clear', wetness: 0.1, snowCover: 0, freezeClock: true, nowMs })
      e.setCarriage('lounge', true)
      e.setSeatIndex(0, true)
      e.setCameraMode('window', true)
      e.jumpToS(s)
      if (noPassingTrain) e.setPassingTrainEnabledForTest(false)
    },
    { s: st.lapStopS - opts.approachM, seed: SEED, nowMs: NOW_MS, noPassingTrain: Boolean(opts.noPassingTrain) }
  )
  requests.length = 0
  const phases = []
  const record = (label, until) =>
    page.evaluate(
      ({ label, until, slowMs, stopS, endM, skipS }) =>
        new Promise((res) => {
          const e = window.__CHILL_WINDOW_ENGINE__
          const samples = []
          const deltas = []
          const slowAt = []
          const t0 = performance.now()
          let last = t0
          let nextSample = 1
          e.resetPerfProfile()
          const done = () => {
            const m = e.getMotionDiagnostics()
            if (until.kind === 'phase') return m.phase === until.phase
            if (until.kind === 'seconds') return (performance.now() - t0) / 1000 >= until.seconds
            return m.s >= stopS + endM
          }
          const step = (now) => {
            const t = (now - t0) / 1000
            if (t > (label === 'approach' ? skipS : 0.5)) {
              deltas.push(now - last)
              if (now - last > slowMs) slowAt.push({ t: Math.round(t * 10) / 10, ms: Math.round(now - last), s: Math.round(e.getMotionDiagnostics().s - stopS) })
            }
            last = now
            if (t >= nextSample) {
              nextSample += 1
              const p = e.getPerfProfile()
              e.resetPerfProfile()
              const m = e.getMotionDiagnostics()
              const sd = e.getStationSurroundingsDiagnostics?.() ?? null
              samples.push({
                t: Math.round(t),
                s: Math.round(m.s - stopS),
                phase: m.phase,
                kmh: Math.round(m.speedMs * 3.6),
                frames: p.frameCount,
                avgMs: p.phases.frameDeltaMs?.avg ?? 0,
                p95Ms: p.phases.frameDeltaMs?.p95 ?? 0,
                maxMs: p.phases.frameDeltaMs?.max ?? 0,
                triangles: Math.round(p.phases.triangles?.avg ?? 0),
                drawCalls: p.phases.drawCalls?.max ?? 0,
                geometries: p.memEnd.geometries,
                textures: p.memEnd.textures,
                heapMb: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 10485.76) / 100 : null,
                kit: sd ? sd.stations.map((x) => `${x.id}:${x.state}:${x.worstStepMs}`).join(',') : null
              })
            }
            if (done() || t > until.maxSeconds) res({ label, samples, deltas, slowAt })
            else requestAnimationFrame(step)
          }
          requestAnimationFrame(step)
        }),
      { label, until, slowMs: SLOW_FRAME_MS, stopS: st.lapStopS, endM: opts.approachM, skipS: TELEPORT_SKIP_S }
    )
  phases.push(await record('approach', { kind: 'phase', phase: 'dwelling', maxSeconds: runMaxS }))
  const held = await page.locator('button[aria-label="Release Hold"]').count()
  if (!held) await page.locator('button[aria-label="Hold at Station"]').click({ timeout: 5000 }).catch(() => {})
  phases.push(await record('dwell', { kind: 'seconds', seconds: opts.dwellSeconds, maxSeconds: opts.dwellSeconds + 5 }))
  await page.locator('button[aria-label="Release Hold"]').click({ timeout: 5000 }).catch(() => {})
  await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.departNow())
  phases.push(await record('depart', { kind: 'distance', maxSeconds: runMaxS }))
  return { phases, requests: [...requests] }
}

function summarisePhase(ph) {
  const r = (v) => Math.round(v * 100) / 100
  // The run starts with a teleport (jumpToS) that rebuilds the world; its first seconds are not part of the approach.
  const skip = ph.label === 'approach' ? TELEPORT_SKIP_S : 0
  const w = ph.samples.filter((s) => s.frames > 0 && s.t > skip)
  const frames = w.reduce((a, s) => a + s.frames, 0)
  const meanTris = frames ? Math.round(w.reduce((a, s) => a + s.triangles * s.frames, 0) / frames) : 0
  const maxTris = Math.max(0, ...w.map((s) => s.triangles))
  let worst120 = 0
  for (let i = 0; i < w.length; i++) {
    let f = 0
    let t = 0
    for (let j = i; j < w.length && f < 120; j++) {
      f += w[j].frames
      t += w[j].triangles * w[j].frames
    }
    if (f >= 60) worst120 = Math.max(worst120, Math.round(t / f))
  }
  const d = [...ph.deltas].sort((a, b) => a - b)
  const p95s = w.map((s) => s.p95Ms).sort((a, b) => a - b)
  return {
    label: ph.label,
    seconds: w.length,
    frames,
    fps: w.length ? r(frames / w.length) : 0,
    avgMs: frames ? r(w.reduce((a, s) => a + s.avgMs * s.frames, 0) / frames) : 0,
    p95Ms: p95s.length ? r(p95s[Math.min(p95s.length - 1, Math.floor(p95s.length * 0.95))]) : 0,
    maxMs: r(Math.max(0, ...w.map((s) => s.maxMs))),
    rafGapMaxMs: d.length ? r(d[d.length - 1]) : 0,
    slowFrames: ph.slowAt.length,
    slowAt: ph.slowAt,
    meanTriangles: meanTris,
    worst120FrameMeanTriangles: worst120,
    maxSecondMeanTriangles: maxTris,
    maxDrawCalls: Math.max(0, ...w.map((s) => s.drawCalls)),
    geometries: [w[0]?.geometries ?? null, w[w.length - 1]?.geometries ?? null],
    textures: [w[0]?.textures ?? null, w[w.length - 1]?.textures ?? null],
    heapMb: [w[0]?.heapMb ?? null, w[w.length - 1]?.heapMb ?? null]
  }
}

async function run() {
  const opts = parseArgs(process.argv.slice(2))
  const st = await planStation(opts.station)
  const { osm, massing, corridor } = readOsm(opts.station)
  mkdirSync(opts.outDir, { recursive: true })
  const ringFlags = opts.rings ? { A: opts.rings.includes('A'), B: opts.rings.includes('B'), C: opts.rings.includes('C'), D: opts.rings.includes('D') } : null
  const report = { version: JSON.parse(readFileSync('package.json', 'utf8')).version, station: st, seed: SEED, rings: ringFlags, limits: LIMITS }
  const failures = []
  const errors = []
  const requests = []
  const preview = await startPreview(opts.port)
  let browser
  try {
    const launched = await launchWebGpuBrowser({ width: 1440, height: 900, dpr: 1.5, unthrottled: opts.uncapped, extraArgs: ['--enable-precise-memory-info'] })
    browser = launched.browser
    const page = await launched.context.newPage()
    page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
    page.on('pageerror', (e) => errors.push(`page: ${e.message || e}`))
    page.on('request', (req) => {
      const u = new URL(req.url())
      if (u.pathname.startsWith('/packs/')) requests.push({ url: u.pathname + u.search, atMs: Date.now() })
    })
    await page.goto(preview.url, { waitUntil: 'networkidle' })
    await waitForEngine(page)
    if (opts.uncapped) await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setFrameCapForTest?.(null))
    await waitFrames(page, 60)
    report.bootRequests = [...requests]

    if (opts.layout) {
      await applyShot(page, buildShots(st, osm)[0], null)
      await waitFrames(page, 30)
      const ready = await waitStationReady(page, st.id, 60_000, st.lapStopS)
      const exported = await page.evaluate((id) => window.__CHILL_WINDOW_ENGINE__.getStationLayoutForTest?.(id) ?? null, st.id)
      if (!exported) failures.push(`layout: no scene placements for ${st.id} (ready ${ready})`)
      if (exported) {
        const pack = await packLayout(st.id)
        report.layout = compareLayout(osm, massing, { hasHero: pack.hasHero, placements: [...pack.placements, ...exported.placements] }, corridor)
      } else report.layout = null
      if (report.layout) {
        writeFileSync(resolve(opts.outDir, 'layout.json'), JSON.stringify(report.layout, null, 2))
        for (const f of report.layout.failures) failures.push(`layout: ${f}`)
        console.log(`[layout] ${JSON.stringify(report.layout.summary)}`)
      }
    } else if (opts.approach) {
      const res = await runApproach(page, st, opts, requests)
      report.approach = res.phases.map(summarisePhase)
      report.approachSamples = res.phases.map((p) => ({ label: p.label, samples: p.samples }))
      report.requests = res.requests
      for (const p of report.approach) {
        console.log(
          `[approach] ${p.label.padEnd(8)} ${p.seconds}s ${p.fps} fps avg ${p.avgMs} p95 ${p.p95Ms} max ${p.maxMs} ms slow ${p.slowFrames} | tris mean ${p.meanTriangles} worst120 ${p.worst120FrameMeanTriangles} | draws max ${p.maxDrawCalls} | geo ${p.geometries.join('→')} tex ${p.textures.join('→')} heap ${p.heapMb.join('→')}`
        )
        const lim = p.label === 'dwell' ? LIMITS.platformTriangles : LIMITS.triangles
        if (p.worst120FrameMeanTriangles > lim) failures.push(`approach ${p.label}: 120-frame mean ${p.worst120FrameMeanTriangles} triangles > ${lim}`)
        if (p.maxDrawCalls > LIMITS.drawCalls) failures.push(`approach ${p.label}: ${p.maxDrawCalls} draw calls > ${LIMITS.drawCalls}`)
        if (p.p95Ms > LIMITS.p95Ms) failures.push(`approach ${p.label}: p95 ${p.p95Ms} ms > ${LIMITS.p95Ms}`)
        if (p.slowFrames > 0) failures.push(`approach ${p.label}: ${p.slowFrames} frames over ${SLOW_FRAME_MS} ms`)
      }
    } else {
      const shots = buildShots(st, osm, opts.earthView).filter((s) => !opts.shots.length || opts.shots.includes(s.id))
      report.shots = []
      const captured = []
      for (const shot of shots) {
        const { stats, png } = await captureShot(page, shot, st, ringFlags)
        captured.push({ id: shot.id, png, frames: stats.frames })
        checkShot(shot, stats, failures)
        if (opts.png) writeFileSync(resolve(opts.outDir, `${shot.id}.png`), dataUrlBytes(png))
        writeFileSync(resolve(opts.outDir, `${shot.id}.webp`), dataUrlBytes(await encodeWebp(page, png, { width: PREVIEW_WIDTH })))
        report.shots.push({ ...shot, ...stats })
        console.log(
          `[shot] ${st.id}/${shot.id.padEnd(11)} draws ${stats.drawCalls} tris ${stats.triangles} (max ${stats.trianglesMax}) | ${stats.fps} fps avg ${stats.avgMs} p95 ${stats.p95Ms} max ${stats.maxMs} ms | s ${stats.trainS}`
        )
      }
      failures.push(...captureSelfCheck(captured))
    }
  } finally {
    await browser?.close()
    preview.stop()
  }
  failures.push(...errors)
  report.failures = failures
  const name = opts.layout ? 'report-layout.json' : opts.approach ? 'report-approach.json' : 'report.json'
  writeFileSync(resolve(opts.outDir, name), JSON.stringify(report, null, 2))
  if (failures.length) {
    console.error(`[stations] FAILED (${failures.length})`)
    for (const f of failures) console.error(`  - ${f}`)
    process.exit(1)
  }
  console.log(`[stations] PASSED -> ${opts.outDir}`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  run().catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
