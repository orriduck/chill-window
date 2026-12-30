// node scripts/verify-audio.mjs. No device, audio files or saved media.
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { findChromeExecutable } from './lib/browser.mjs'

const TRAINS = ['amtrak-acela', 'amtrak-avelia-liberty', 'sbb-giruno-rabe501', 'sncf-tgv-m',
  'tgv-lyria', 'cr220j-fuxing', 'crh2e-longitudinal', 'jr285-sunrise']

const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ executablePath: findChromeExecutable(), args: ['--mute-audio'] })
  console.log('Chrome', browser.version())
  const open = async () => {
    const page = await browser.newPage()
    await page.route('**/offline.html', route => route.fulfill({ contentType: 'text/html', body: '<title>Offline</title>' }))
    await page.goto(new URL('/offline.html', server.resolvedUrls.local[0]).href)
    await page.addScriptTag({ content: String(graph) })
    return page
  }
  const pages = await Promise.all([open(), open(), open()])
  const share = (items, job) => {
    const queue = [...items]
    return Promise.all(pages.map(async page => { for (let item; (item = queue.shift()) !== undefined;) await job(page, item) }))
  }
  // In the cabin, each sound against the whole ride without it, in its best third of an octave.
  await share(TRAINS, async (page, train) => {
    const row = {}
    for (const source of ['motor', 'air', 'doors', 'seal', 'chime', ...(train.startsWith('amtrak') ? ['bell'] : [])]) {
      row[source] = await page.evaluate(audible, [train, source])
      if (!(row[source] >= (source === 'air' ? 3 : 6))) process.exitCode = 1
    }
    console.log(train, 'dB over the ride', JSON.stringify(row))
  })
  if (await pages[0].evaluate(swapLeak) !== 0) throw Error('Queued bell leaked across a train change')
  const scenes = [
    ...['USA', 'Canada'].flatMap(country => TRAINS.map(train => [country, train, 'ballasted'])),
    ['France', 'amtrak-acela', 'ballasted'],
    ['Switzerland', 'sbb-giruno-rabe501', 'ballasted'],
    ['Austria', 'sbb-giruno-rabe501', 'slab'],
    ['France', 'sncf-tgv-m', 'ballasted'],
    ['France', 'tgv-lyria', 'ballasted'],
    ['China', 'cr220j-fuxing', 'ballasted'],
    ['China', 'crh2e-longitudinal', 'slab'],
    ['Japan', 'jr285-sunrise', 'ballasted'],
    ['USA', 'amtrak-avelia-liberty', 'ballasted', 'exterior'],
    ['USA', 'amtrak-avelia-liberty', 'ballasted', 'silent']
  ]
  await share(scenes, async (page, scene) => {
    const row = await page.evaluate(render, scene)
    console.log(scene.join(' '), JSON.stringify(row))
    if (!row.pass) process.exitCode = 1
  })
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
  const events = { chime: [], bell: [] }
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
    if (i === 252) s.playDepartureCall()
    if (i === 320) s.playDoorsClose()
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
        const onset = kind === 'bell' ? started.find(note => note.hz === (train === 'amtrak-acela' ? 778 : 815))?.t
          : Math.min(...started.map(note => note.t))
        if (!Number.isFinite(onset) || onset >= duration) throw Error('Missing oscillator start in render')
        events[kind].push(+onset.toFixed(3))
      }
    }
    await ctx.resume()
  }
  const result = await done
  const { creakCount, doorWarningCount } = s.getTopologyDiagnostics()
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
  const american = (train === 'amtrak-acela' || train === 'amtrak-avelia-liberty') && (country === 'USA' || country === 'Canada')
  const [strikes, sec] = train === 'amtrak-acela' ? [[10, 10], 0.689] : [[8, 9], 0.79]
  const expectedBells = american ? [1.01, ...[6.01, 17.71].flatMap((from, i) => Array.from({ length: strikes[i] }, (_, i) => from + sec * i))] : []
  const matches = (actual, planned) => actual.length === planned.length && actual.every((t, i) => Math.abs(t - planned[i]) < 0.004)
  const pass = !invalid && !clipped && peak <= 10 ** (-1.5 / 20) &&
    (mode === 'silent' ? peak === 0 : left > 0 && right > 0 && Math.abs(db(left) - db(right)) <= 1 && bands.every(Number.isFinite)) &&
    doorWarningCount >= 1 &&
    matches(events.chime, [18.05]) && matches(events.bell, expectedBells)
  return { peak: db(peak), bands, left: db(left), right: db(right), clipped, invalid, events, doorWarningCount, creakCount, pass }
}

async function graph(sec) {
  const { Soundscape } = await import('/src/audio/Soundscape.ts')
  const ctx = new OfflineAudioContext(1, sec * 24000, 24000)
  window.AudioContext = function () { return ctx }
  Object.defineProperty(ctx, 'state', { value: 'running' })
  ctx.close = async () => {}
  const interval = window.setInterval
  window.setInterval = () => 0
  const s = new Soundscape()
  if (!await s.unlockAndUnmute(0.76, 0)) throw Error('No audio graph')
  window.setInterval = interval
  return { s, ctx }
}

/** Renders the same ride with and without one sound. Returns its lead over the ride in dB in its best band. */
async function audible([train, source]) {
  // Air conditioning: rolling at line speed without power. Motor: the pull at 40 km/h.
  const speedKmh = { air: 190, motor: 40, chime: 0, doors: 0, seal: 0 }[source] ?? 20
  const call = { doors: [2, 5], seal: [5.4, 7.1], chime: [7.2, 9] }[source]
  const [from, to] = call ?? [2, 3.5]
  const rail = { country: train.startsWith('amtrak') ? 'USA' : 'France', train, trackBed: 'ballasted', cameraMode: 'window', weather: 'clear', stoveLit: false,
    speedKmh, speedRatio: speedKmh / 200, acceleration: 0, tractionEffort: source === 'motor' ? 0.7 : 0, isCoasting: source !== 'motor',
    stationPhase: call ? 'dwelling' : 'cruising', distanceToNextStationM: 9000, stationDistanceM: 9000 }
  const takes = []
  for (const on of [true, false]) {
    const { s, ctx } = await graph(to)
    if (!on) ({ motor: s.motor.level, air: s.hvacBus, doors: s.clearBus, seal: s.clearBus, bell: s.signals.bellBus, chime: s.foleyBus })[source].disconnect()
    s.update(rail)
    const cue = ctx.suspend(2), close = to > 5.4 && ctx.suspend(5.4)
    const done = ctx.startRendering()
    await cue
    if (call) s.playDepartureCall()
    s.update({ ...rail, levelCrossing: source === 'bell' })
    await ctx.resume()
    if (close) {
      await close
      s.playDoorsClose()
      await ctx.resume()
    }
    takes.push((await done).getChannelData(0).subarray(from * 24000))
    s.dispose()
  }
  const power = async (samples, hz) => {
    const ctx = new OfflineAudioContext(1, samples.length, 24000), src = ctx.createBufferSource(), band = ctx.createBiquadFilter()
    src.buffer = ctx.createBuffer(1, samples.length, 24000)
    src.buffer.copyToChannel(samples, 0)
    band.type = 'bandpass'
    band.frequency.value = hz
    band.Q.value = 4.3
    src.connect(band).connect(ctx.destination)
    src.start()
    return (await ctx.startRendering()).getChannelData(0).reduce((sum, x) => sum + x * x, 0)
  }
  // The air conditioning is a wide sound: compare the whole of it as the ear and a small speaker give it.
  const ear = hz => (12194 ** 2 * hz ** 4 / ((hz ** 2 + 20.6 ** 2) * Math.sqrt((hz ** 2 + 107.7 ** 2) * (hz ** 2 + 737.9 ** 2)) * (hz ** 2 + 12194 ** 2))) ** 2
  let best = -Infinity, all = 0, rest = 0
  for (let hz = 200; hz < 5000; hz *= 2 ** (1 / 3)) {
    const [a, b] = [await power(takes[0], hz), await power(takes[1], hz)]
    best = Math.max(best, a / b - 1)
    all += a * ear(hz)
    rest += b * ear(hz)
  }
  if (source === 'air') best = all / rest - 1
  return best > 0 ? +(10 * Math.log10(best)).toFixed(1) : -99
}

/** A strike in the queue must not sound after the change to a train without a bell. */
async function swapLeak() {
  const { s, ctx } = await graph(3)
  for (const node of s.steadySources) node.disconnect()
  const motion = { country: 'USA', train: 'amtrak-acela', cameraMode: 'exterior', weather: 'clear', stoveLit: false,
    speedKmh: 20, speedRatio: 0.1, acceleration: 0, tractionEffort: 0, stationPhase: 'cruising', distanceToNextStationM: 9000, levelCrossing: true }
  s.update({ ...motion, levelCrossing: false })
  const queue = ctx.suspend(1.7), swap = ctx.suspend(1.9)
  s.signals.update(motion, 1.31)
  const done = ctx.startRendering()
  await queue
  s.signals.scheduleBell(ctx.currentTime)
  if (s.getTopologyDiagnostics().bellTriggerCount !== 2) throw Error('Strike did not queue')
  await ctx.resume()
  await swap
  s.update({ ...motion, train: 'sbb-giruno-rabe501' })
  await ctx.resume()
  const result = await done
  s.dispose()
  return result.getChannelData(0).subarray(2 * 24000, 2.9 * 24000).reduce((peak, x) => Math.max(peak, Math.abs(x)), 0)
}
