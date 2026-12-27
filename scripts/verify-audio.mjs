// node scripts/verify-audio.mjs. No device, audio files or saved media.
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { findChromeExecutable } from './lib/browser.mjs'

const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ executablePath: findChromeExecutable(), args: ['--mute-audio'] })
  console.log('Chrome', browser.version())
  const page = await browser.newPage()
  await page.route('**/offline.html', route => route.fulfill({ contentType: 'text/html', body: '<title>Offline</title>' }))
  await page.goto(new URL('/offline.html', server.resolvedUrls.local[0]).href)
  const scenes = [
    ['USA', 'amtrak-avelia-liberty', 'ballasted'],
    ['USA', 'amtrak-acela', 'ballasted'],
    ['Canada', 'amtrak-acela', 'ballasted'],
    ['Switzerland', 'sbb-giruno-rabe501', 'ballasted'],
    ['Austria', 'sbb-giruno-rabe501', 'slab'],
    ['France', 'sncf-tgv-m', 'ballasted'],
    ['France', 'tgv-lyria', 'ballasted'],
    ['China', 'cr220j-fuxing', 'ballasted'],
    ['China', 'cr400bf-fuxing', 'slab'],
    ['Japan', 'e5-shinkansen', 'ballasted'],
    ['USA', 'amtrak-avelia-liberty', 'ballasted', 'exterior'],
    ['USA', 'amtrak-avelia-liberty', 'ballasted', 'silent']
  ]
  for (const scene of scenes) {
    const row = await page.evaluate(render, scene)
    console.log(scene.join(' '), JSON.stringify(row))
    if (!row.pass) process.exitCode = 1
  }
} finally {
  await browser?.close()
  await server.close()
}

async function render([country, train, trackBed, mode]) {
  const { Soundscape, FOCUS_SCHEDULER_INTERVAL_MS } = await import('/src/audio/Soundscape.ts')
  const rate = 48000, duration = 24.4
  const ctx = new OfflineAudioContext(2, rate * duration, rate)
  // Only the device handshake is simulated. Capture the timer and advance
  // it in audio time, so machine speed cannot change the strike cadence.
  let tick
  const nativeInterval = window.setInterval
  window.setInterval = (callback, ms) => {
    if (ms !== FOCUS_SCHEDULER_INTERVAL_MS) throw Error('Unexpected timer')
    tick = callback
    return 0
  }
  window.AudioContext = function () { return ctx }
  Object.defineProperty(ctx, 'state', { value: 'running' })
  ctx.close = async () => {}
  const s = new Soundscape()
  if (!await s.unlockAndUnmute(mode === 'silent' ? 0 : 1, 0)) throw Error('Audio graph did not start')
  window.setInterval = nativeInterval
  const events = { horn: [], chime: [], bell: [] }
  const started = []
  const oscillator = ctx.createOscillator.bind(ctx)
  ctx.createOscillator = () => {
    const node = oscillator()
    const start = node.start.bind(node)
    node.start = t => { started.push({ hz: node.frequency.value, t }); start(t) }
    return node
  }
  // Queue all suspensions before rendering. A fast render can outrun
  // the next JavaScript turn between resume() and suspend().
  const pauses = Array.from({ length: duration * 20 }, (_, i) => ctx.suspend(i / 20))
  const done = ctx.startRendering()
  for (let i = 0; i < pauses.length; i++) {
    const t = i / 20
    await pauses[i]
    // Compressed scene changes, not a timetable. A six-second constant
    // deceleration ends at 12 s. The doors close before launch at 17.6 s.
    const brake = t >= 6 && t < 12, dwell = t >= 12 && t < 17.6, depart = t >= 17.6
    const v = brake ? 12 - t : dwell ? 0 : depart ? (t - 17.6) * 0.85 : 50
    const distance = brake ? v * v / 2 : dwell ? 0 : depart ? v * (t - 17.6) / 2 : 1000
    started.length = 0
    if (i === 240) s.playStationChime('arrival', country)
    if (i === 300) s.playStationChime('departure', country)
    s.update({
      country, train, trackBed, speedKmh: v * 3.6, speedRatio: v * 3.6 / 200,
      stationPhase: brake ? 'braking' : dwell ? 'dwelling' : depart ? 'departing' : 'cruising',
      distanceToNextStationM: depart ? 9000 : distance, stationDistanceM: distance,
      acceleration: brake ? -1 : depart ? 0.85 : 0, tractionEffort: brake ? -0.88 : dwell ? 0 : depart ? 0.8 : 0.3,
      cameraMode: mode === 'exterior' ? 'exterior' : 'window', stoveLit: false, weather: 'clear',
      doorOpenProgress: t >= 12.5 && t < 16 ? 1 : 0, levelCrossing: t >= 1 && t < 1.4,
      viaductFactor: t >= 2 && t < 4 ? 1 : 0, tunnelFactor: t >= 4 && t < 6 ? 1 : 0
    })
    if (i % (FOCUS_SCHEDULER_INTERVAL_MS / 50) === 0) tick()
    const d = s.getTopologyDiagnostics()
    for (const kind of Object.keys(events)) {
      if (d[kind + 'TriggerCount'] > events[kind].length) {
        const onset = kind === 'bell' ? started.find(note => note.hz === 412)?.t
          : Math.min(...started.map(note => note.t))
        if (!Number.isFinite(onset) || onset >= duration) throw Error('Missing oscillator start in render')
        events[kind].push(+onset.toFixed(3))
      }
    }
    await ctx.resume()
  }
  const result = await done
  const { creakCount } = s.getTopologyDiagnostics()
  s.dispose()
  let peak = 0, clipped = 0, invalid = 0
  const db = x => x === 0 ? null : +(20 * Math.log10(x)).toFixed(3)
  const rms = (buffer, channel) => {
    const samples = buffer.getChannelData(channel)
    let sum = 0
    for (const x of samples) {
      if (buffer === result) {
        if (!Number.isFinite(x)) invalid++
        if (Math.abs(x) >= 1) clipped++
        peak = Math.max(peak, Math.abs(x))
      }
      sum += x * x
    }
    return Math.sqrt(sum / samples.length)
  }
  const left = rms(result, 0), right = rms(result, 1)
  // Stereo power mean after native second-order Butterworth high/low
  // passes. Band edges overlap, so the columns do not sum to total RMS.
  const bands = []
  for (const [low, high] of [[20, 125], [125, 500], [500, 2000], [2000, 12000]]) {
    const filter = new OfflineAudioContext(2, result.length, rate)
    const src = filter.createBufferSource()
    src.buffer = result
    const hp = filter.createBiquadFilter(), lp = filter.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = low
    lp.frequency.value = high
    hp.Q.value = lp.Q.value = -3.0103
    src.connect(hp).connect(lp).connect(filter.destination)
    src.start()
    const output = await filter.startRendering()
    bands.push(db(Math.hypot(rms(output, 0), rms(output, 1)) / Math.SQRT2))
  }
  const american = country === 'USA' || country === 'Canada'
  const expectedBells = american ? [1.01, ...Array.from({ length: 7 }, (_, i) => 6.01 + 0.9 * i),
    ...Array.from({ length: 8 }, (_, i) => 17.71 + 0.9 * i)] : []
  const matches = (actual, planned) => actual.length === planned.length && actual.every((t, i) => Math.abs(t - planned[i]) < 0.004)
  const pass = !invalid && !clipped && peak <= 10 ** (-1.5 / 20) &&
    (mode === 'silent' ? peak === 0 : left > 0 && right > 0 && Math.abs(db(left) - db(right)) <= 1 && bands.every(Number.isFinite)) &&
    matches(events.horn, [6, 17.7]) && matches(events.chime, [8.4, 15]) && matches(events.bell, expectedBells)
  return { peak: db(peak), bands, left: db(left), right: db(right), clipped, invalid, events, creakCount, pass }
}
