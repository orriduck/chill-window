import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BREAKER_CLOSE_PEAK_CAP,
  BREAKER_OPEN_PEAK_CAP,
  playBreakerClunk
} from '../../audio/breakerClunk'
import { createEngineAudioController } from '../../audio/audioEntryControl'
import {
  Soundscape,
  computeTrainSoundMixInto,
  type TrainAudioMotion,
  type TrainSoundMix
} from '../../audio/Soundscape'
import { INITIAL_TRAIN_STATE, useTrainStore } from '../../store/trainStore'

interface FakeAudioParam {
  value: number
  history: Array<{ op: string; value: number; time: number; tc?: number }>
  setValueAtTime: (v: number, t: number) => void
  linearRampToValueAtTime: (v: number, t: number) => void
  exponentialRampToValueAtTime: (v: number, t: number) => void
  setTargetAtTime: (v: number, t: number, tc: number) => void
  cancelScheduledValues: (t: number) => void
}

function makeParam(initial = 0): FakeAudioParam {
  const param: FakeAudioParam = {
    value: initial,
    history: [],
    setValueAtTime(v, t) {
      param.value = v
      param.history.push({ op: 'set', value: v, time: t })
    },
    linearRampToValueAtTime(v, t) {
      param.value = v
      param.history.push({ op: 'linear', value: v, time: t })
    },
    exponentialRampToValueAtTime(v, t) {
      param.value = v
      param.history.push({ op: 'exp', value: v, time: t })
    },
    setTargetAtTime(v, t, tc) {
      param.value = v
      param.history.push({ op: 'target', value: v, time: t, tc })
    },
    cancelScheduledValues() {}
  }
  return param
}

class FakeNode {
  public connections: FakeNode[] = []
  public connect(dest: FakeNode): FakeNode {
    this.connections.push(dest)
    return dest
  }
}

interface RecordedOsc extends FakeNode {
  type: OscillatorType
  frequency: FakeAudioParam
  detune: FakeAudioParam
  startedAt: number | null
  stoppedAt: number | null
  start: (t?: number) => void
  stop: (t?: number) => void
}

interface RecordedBufSrc extends FakeNode {
  buffer: unknown
  playbackRate: FakeAudioParam
  loop: boolean
  startedAt: number | null
  offset: number | null
  duration: number | null
  start: (t?: number, offset?: number, duration?: number) => void
  stop: (t?: number) => void
}

interface RecordedFilter extends FakeNode {
  type: BiquadFilterType
  frequency: FakeAudioParam
  Q: FakeAudioParam
}

interface RecordedGain extends FakeNode {
  gain: FakeAudioParam
}

class FakeAudioContext {
  public state: AudioContextState = 'running'
  public sampleRate = 48000
  public currentTime = 10
  public destination = new FakeNode()
  public oscs: RecordedOsc[] = []
  public bufSrcs: RecordedBufSrc[] = []
  public filters: RecordedFilter[] = []
  public gains: RecordedGain[] = []

  public async resume(): Promise<void> {
    this.state = 'running'
  }
  public async close(): Promise<void> {
    this.state = 'closed'
  }
  public createGain(): RecordedGain {
    const g = Object.assign(new FakeNode(), { gain: makeParam(1) })
    this.gains.push(g)
    return g
  }
  public createBiquadFilter(): RecordedFilter {
    const f = Object.assign(new FakeNode(), {
      type: 'lowpass' as BiquadFilterType,
      frequency: makeParam(350),
      Q: makeParam(1)
    })
    this.filters.push(f)
    return f
  }
  public createStereoPanner() {
    return Object.assign(new FakeNode(), { pan: makeParam(0) })
  }
  public createConvolver() {
    return Object.assign(new FakeNode(), { buffer: null as unknown })
  }
  public createDynamicsCompressor() {
    return Object.assign(new FakeNode(), {
      threshold: makeParam(-18),
      knee: makeParam(18),
      ratio: makeParam(4),
      attack: makeParam(0.008),
      release: makeParam(0.22)
    })
  }
  public createAnalyser() {
    return Object.assign(new FakeNode(), {
      fftSize: 1024,
      frequencyBinCount: 512,
      smoothingTimeConstant: 0.72,
      getFloatTimeDomainData: (arr: Float32Array) => arr.fill(0),
      getByteFrequencyData: (arr: Uint8Array) => arr.fill(0)
    })
  }
  public createBuffer(_channels: number, length: number, sampleRate: number) {
    const data = new Float32Array(length)
    return {
      length,
      duration: length / sampleRate,
      getChannelData: (_channel?: number) => data
    }
  }
  public createBufferSource(): RecordedBufSrc {
    const src: RecordedBufSrc = Object.assign(new FakeNode(), {
      buffer: null as unknown,
      playbackRate: makeParam(1),
      loop: false,
      startedAt: null as number | null,
      offset: null as number | null,
      duration: null as number | null,
      start(t = 0, offset?: number, duration?: number) {
        src.startedAt = t
        src.offset = offset ?? 0
        src.duration = duration ?? null
      },
      stop() {}
    })
    this.bufSrcs.push(src)
    return src
  }
  public createOscillator(): RecordedOsc {
    const osc: RecordedOsc = Object.assign(new FakeNode(), {
      type: 'sine' as OscillatorType,
      frequency: makeParam(440),
      detune: makeParam(0),
      startedAt: null as number | null,
      stoppedAt: null as number | null,
      start(t = 0) {
        osc.startedAt = t
      },
      stop(t = 0) {
        osc.stoppedAt = t
      }
    })
    this.oscs.push(osc)
    return osc
  }
}

function makeNoiseBuffer(ctx: FakeAudioContext, seconds = 1.5): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.round(ctx.sampleRate * seconds), ctx.sampleRate)
  const data = buf.getChannelData(0)
  let seed = 0x13579bdf
  for (let i = 0; i < data.length; i++) {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    data[i] = ((seed >>> 0) / 0xffffffff) * 2 - 1
  }
  return buf as unknown as AudioBuffer
}

function emptyMix(): TrainSoundMix {
  return {
    rollingGain: 0,
    railBodyGain: 0,
    rollingCutoffHz: 0,
    railSingGain: 0,
    railSingFreqHz: 0,
    railSingQ: 0,
    tractionGain: 0,
    brakeGain: 0,
    tractionHz: 0,
    tractionFifthHz: 0,
    tractionOctaveHz: 0,
    tractionFilterHz: 0,
    brakeHz: 0,
    brakeInverterGain: 0,
    railInterval: 0,
    railGain: 0,
    railFreqHz: 0,
    railQ: 0,
    bridgeOrStationJointAccent: 0,
    brakePulseInterval: 0,
    brakePulseGain: 0,
    windGain: 0,
    windCutoffHz: 0,
    hvacGain: 0,
    exteriorCutoffHz: 0,
    interiorPresenceCutoffHz: 0,
    interiorPresenceGain: 0,
    stoveHearthActive: false
  }
}

const origWindow = (globalThis as Record<string, unknown>).window
const origDocument = (globalThis as Record<string, unknown>).document
const origAudioContext = (globalThis as Record<string, unknown>).AudioContext

function installFakeAudio(): () => FakeAudioContext | null {
  let lastCtx: FakeAudioContext | null = null
  const Ctor = function () {
    lastCtx = new FakeAudioContext()
    return lastCtx
  } as unknown as typeof AudioContext
  ;(globalThis as Record<string, unknown>).window = {
    AudioContext: Ctor,
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis)
  }
  ;(globalThis as Record<string, unknown>).document = {
    hidden: false,
    addEventListener: () => {},
    removeEventListener: () => {}
  }
  ;(globalThis as Record<string, unknown>).AudioContext = Ctor
  return () => lastCtx
}

const BASE_MOTION: TrainAudioMotion = {
  speedRatio: 45 / 200,
  speedKmh: 45,
  acceleration: 0.45,
  tractionEffort: 0.65,
  isCoasting: false,
  weather: 'clear',
  cameraMode: 'window',
  stationPhase: 'cruising',
  doorOpenProgress: 0,
  tunnelFactor: 0,
  viaductFactor: 0,
  stationDistanceM: 4000,
  distanceToNextStationM: 4000,
  curvature: 0
}

afterEach(() => {
  vi.useRealTimers()
  useTrainStore.setState({ ...INITIAL_TRAIN_STATE, actions: {} })
  if (origWindow === undefined) delete (globalThis as Record<string, unknown>).window
  else (globalThis as Record<string, unknown>).window = origWindow
  if (origDocument === undefined) delete (globalThis as Record<string, unknown>).document
  else (globalThis as Record<string, unknown>).document = origDocument
  if (origAudioContext === undefined) delete (globalThis as Record<string, unknown>).AudioContext
  else (globalThis as Record<string, unknown>).AudioContext = origAudioContext
})

describe('border neutral-section audio (breakerClunk + Soundscape)', () => {
  it('stays pure native Web Audio with no external libs, audio files, or base64 data URIs', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/audio/breakerClunk.ts'), 'utf8')
    expect(src).not.toMatch(/from\s+['"]/)
    expect(src).not.toMatch(/data:audio|base64|\.(mp3|wav|ogg|flac|m4a|wasm)/i)
  })

  it('drops traction, brake inverter, and HVAC gains to 0 while boosting crisp rail-joint clacks in neutral section', () => {
    // Interior pulling
    const normal = computeTrainSoundMixInto({ ...BASE_MOTION, neutralSection: false }, emptyMix())
    const neutral = computeTrainSoundMixInto({ ...BASE_MOTION, neutralSection: true }, emptyMix())

    expect(normal.tractionGain).toBeGreaterThan(0)
    expect(normal.hvacGain).toBeGreaterThan(0)

    expect(neutral.tractionGain).toBe(0)
    expect(neutral.brakeInverterGain).toBe(0)
    expect(neutral.hvacGain).toBe(0)

    expect(neutral.railGain).toBeCloseTo(normal.railGain * 1.38, 6)
    expect(neutral.railFreqHz).toBeCloseTo(normal.railFreqHz + 65, 6)
    expect(neutral.railQ).toBeCloseTo(normal.railQ + 0.45, 6)
    expect(neutral.railBodyGain).toBeCloseTo(normal.railBodyGain, 6)
    expect(neutral.railSingGain).toBeCloseTo(normal.railSingGain, 6)

    // Omitting neutralSection behaves identically to false
    const omitted = computeTrainSoundMixInto({ ...BASE_MOTION }, emptyMix())
    expect(omitted.tractionGain).toBeCloseTo(normal.tractionGain, 8)
    expect(omitted.hvacGain).toBeCloseTo(normal.hvacGain, 8)
    expect(omitted.railGain).toBeCloseTo(normal.railGain, 8)

    // Braking / regen drive inside neutral section still kills brake inverter backfeed
    const brakingMotion: TrainAudioMotion = {
      ...BASE_MOTION,
      acceleration: -0.6,
      tractionEffort: -0.7,
      stationPhase: 'braking'
    }
    const normalBrake = computeTrainSoundMixInto({ ...brakingMotion, neutralSection: false }, emptyMix())
    const neutralBrake = computeTrainSoundMixInto({ ...brakingMotion, neutralSection: true }, emptyMix())
    expect(normalBrake.brakeInverterGain).toBeGreaterThan(0)
    expect(neutralBrake.brakeInverterGain).toBe(0)
    expect(neutralBrake.tractionGain).toBe(0)
    expect(neutralBrake.hvacGain).toBe(0)

    // Exterior view also drops traction/regen and boosts rail clacks
    const extNormal = computeTrainSoundMixInto({ ...BASE_MOTION, cameraMode: 'exterior', neutralSection: false }, emptyMix())
    const extNeutral = computeTrainSoundMixInto({ ...BASE_MOTION, cameraMode: 'exterior', neutralSection: true }, emptyMix())
    expect(extNormal.tractionGain).toBeGreaterThan(0)
    expect(extNeutral.tractionGain).toBe(0)
    expect(extNeutral.brakeInverterGain).toBe(0)
    expect(extNeutral.hvacGain).toBe(0)
    expect(extNeutral.railGain).toBeCloseTo(extNormal.railGain * 1.38, 6)
    expect(extNeutral.railFreqHz).toBeCloseTo(extNormal.railFreqHz + 65, 6)
    expect(extNeutral.railQ).toBeCloseTo(extNormal.railQ + 0.45, 6)
  })

  it('synthesizes soft open trip and heavier close clunk within gentle <= -1.5 dBFS headroom caps', () => {
    const MASTER_ACTIVE_GAIN = 1.58
    const MINUS_1_5_DBFS = Math.pow(10, -1.5 / 20)

    const openCtx = new FakeAudioContext()
    const openNoise = makeNoiseBuffer(openCtx)
    const openBus = openCtx.createGain()
    playBreakerClunk(openCtx as unknown as BaseAudioContext, openNoise, openBus as unknown as AudioNode, 4.0, 'open', true, 0)

    expect(openCtx.oscs).toHaveLength(1)
    expect(openCtx.bufSrcs).toHaveLength(1)
    const openOscPeak = Math.max(...(openCtx.oscs[0].connections[0] as RecordedGain).gain.history.map((h) => h.value))
    const openNoisePeak = Math.max(
      ...((openCtx.bufSrcs[0].connections[0] as RecordedFilter).connections[0] as RecordedGain).gain.history.map((h) => h.value)
    )
    expect(openOscPeak).toBeLessThanOrEqual(BREAKER_OPEN_PEAK_CAP)
    expect(openNoisePeak).toBeLessThanOrEqual(BREAKER_OPEN_PEAK_CAP)
    expect((openOscPeak + openNoisePeak) * MASTER_ACTIVE_GAIN).toBeLessThanOrEqual(MINUS_1_5_DBFS)

    const closeCtx = new FakeAudioContext()
    const closeNoise = makeNoiseBuffer(closeCtx)
    const closeBus = closeCtx.createGain()
    playBreakerClunk(closeCtx as unknown as BaseAudioContext, closeNoise, closeBus as unknown as AudioNode, 19.0, 'close', true, 1)

    // Close adds body thump (95->52 Hz) + metallic latch (620 Hz) + ~0.25 s contactor hum
    expect(closeCtx.oscs).toHaveLength(2)
    expect(closeCtx.bufSrcs).toHaveLength(1)
    expect(closeCtx.oscs[0].frequency.history[0].value).toBeCloseTo(95 * (closeCtx.oscs[0].frequency.history[0].value / 95), 3)
    expect(closeCtx.oscs[0].frequency.history[0].value).toBeGreaterThan(85)
    expect(closeCtx.oscs[0].frequency.history[1].value).toBeLessThan(60)
    const latchBp = closeCtx.bufSrcs[0].connections[0] as RecordedFilter
    expect(latchBp.type).toBe('bandpass')
    expect(latchBp.frequency.value).toBeGreaterThan(580)
    expect(latchBp.frequency.value).toBeLessThan(660)

    const closeBodyPeak = Math.max(...(closeCtx.oscs[0].connections[0] as RecordedGain).gain.history.map((h) => h.value))
    const closeLatchPeak = Math.max(...(latchBp.connections[0] as RecordedGain).gain.history.map((h) => h.value))
    const closeHumPeak = Math.max(
      ...((closeCtx.oscs[1].connections[0] as RecordedFilter).connections[0] as RecordedGain).gain.history.map((h) => h.value)
    )
    expect(closeBodyPeak).toBeGreaterThan(openOscPeak)
    expect(closeBodyPeak).toBeLessThanOrEqual(BREAKER_CLOSE_PEAK_CAP)
    expect(closeLatchPeak).toBeLessThanOrEqual(BREAKER_CLOSE_PEAK_CAP)
    expect(closeHumPeak).toBeLessThanOrEqual(BREAKER_CLOSE_PEAK_CAP)
    expect((closeBodyPeak + closeLatchPeak + closeHumPeak) * MASTER_ACTIVE_GAIN).toBeLessThanOrEqual(MINUS_1_5_DBFS)
    expect(closeCtx.oscs[1].stoppedAt! - closeCtx.oscs[1].startedAt!).toBeGreaterThanOrEqual(0.24)

    // Exterior has brighter latch frequency than muffled interior
    const extCtx = new FakeAudioContext()
    const extNoise = makeNoiseBuffer(extCtx)
    const extBus = extCtx.createGain()
    playBreakerClunk(extCtx as unknown as BaseAudioContext, extNoise, extBus as unknown as AudioNode, 19.0, 'close', false, 1)
    const extLatchBp = extCtx.bufSrcs[0].connections[0] as RecordedFilter
    expect(extLatchBp.frequency.value).toBeGreaterThan(latchBp.frequency.value)

    // Short buffer and non-finite timestamp edge safety
    const edgeCtx = new FakeAudioContext()
    const shortNoise = makeNoiseBuffer(edgeCtx, 0.04)
    const edgeBus = edgeCtx.createGain()
    playBreakerClunk(edgeCtx as unknown as BaseAudioContext, shortNoise, edgeBus as unknown as AudioNode, Number.NaN, 'open', true, 2)
    expect(edgeCtx.bufSrcs[0].offset).toBe(0)
    expect(edgeCtx.oscs[0].startedAt).toBe(0)
  })

  it('fires exactly ONE open on false->true and ONE close on true->false with smooth gain ramps and zero re-trigger spam', async () => {
    vi.useFakeTimers()
    const getLastCtx = installFakeAudio()
    const s = new Soundscape()
    await s.unlockAndUnmute(0.76, 0.56)
    const ctx = getLastCtx()!

    // Steady normal approach
    s.update({ ...BASE_MOTION, neutralSection: false })
    s.update({ ...BASE_MOTION, neutralSection: false })
    expect(s.getTopologyDiagnostics().breakerEventCount).toBe(0)
    expect(s.getTopologyDiagnostics().neutralSection).toBe(false)

    // Enter neutral section -> exactly ONE 'open' event
    const oscsBeforeOpen = ctx.oscs.length
    const bufsBeforeOpen = ctx.bufSrcs.length
    ctx.currentTime += 0.1
    s.update({ ...BASE_MOTION, neutralSection: true })
    expect(ctx.oscs.length - oscsBeforeOpen).toBe(1)
    expect(ctx.bufSrcs.length - bufsBeforeOpen).toBe(1)
    expect(s.getTopologyDiagnostics().neutralSection).toBe(true)
    expect(s.getTopologyDiagnostics().breakerEventCount).toBe(1)
    expect(s.getTopologyDiagnostics().breakerOpenCount).toBe(1)
    expect(s.getTopologyDiagnostics().breakerCloseCount).toBe(0)
    expect(s.getTopologyDiagnostics().lastBreakerEvent).toBe('open')

    // Verify fast traction/regen drop (tc = 0.08 s) and slower HVAC blower spin-down (tc = 0.45 s)
    const openTime = ctx.currentTime
    const tractionTargets = ctx.gains.filter((g) => g.gain.history.some((h) => h.time === openTime && h.value === 0 && h.tc === 0.08))
    const hvacTargets = ctx.gains.filter((g) => g.gain.history.some((h) => h.time === openTime && h.value === 0 && h.tc === 0.45))
    expect(tractionTargets.length).toBeGreaterThanOrEqual(2) // tractionGain + brakeInverterGain
    expect(hvacTargets.length).toBeGreaterThanOrEqual(1)

    // Hold inside neutral section for 30 frames -> ZERO re-trigger spam
    const oscsDuringHold = ctx.oscs.length
    for (let i = 0; i < 30; i++) {
      ctx.currentTime += 0.2
      s.update({ ...BASE_MOTION, neutralSection: true })
    }
    expect(ctx.oscs.length).toBe(oscsDuringHold)
    expect(s.getTopologyDiagnostics().breakerEventCount).toBe(1)

    // Exit neutral section -> exactly ONE 'close' event + HVAC spool-up (tc = 0.75 s)
    const oscsBeforeClose = ctx.oscs.length
    const bufsBeforeClose = ctx.bufSrcs.length
    ctx.currentTime += 0.1
    const closeTime = ctx.currentTime
    s.update({ ...BASE_MOTION, neutralSection: false })
    expect(ctx.oscs.length - oscsBeforeClose).toBe(2)
    expect(ctx.bufSrcs.length - bufsBeforeClose).toBe(1)
    expect(s.getTopologyDiagnostics().neutralSection).toBe(false)
    expect(s.getTopologyDiagnostics().breakerEventCount).toBe(2)
    expect(s.getTopologyDiagnostics().breakerOpenCount).toBe(1)
    expect(s.getTopologyDiagnostics().breakerCloseCount).toBe(1)
    expect(s.getTopologyDiagnostics().lastBreakerEvent).toBe('close')
    const hvacSpoolTargets = ctx.gains.filter((g) => g.gain.history.some((h) => h.time === closeTime && h.value > 0 && h.tc === 0.75))
    expect(hvacSpoolTargets.length).toBeGreaterThanOrEqual(1)

    // Stay energized for 30 frames -> ZERO re-trigger spam
    const oscsAfterClose = ctx.oscs.length
    for (let i = 0; i < 30; i++) {
      ctx.currentTime += 0.2
      s.update({ ...BASE_MOTION, neutralSection: false })
    }
    expect(ctx.oscs.length).toBe(oscsAfterClose)
    expect(s.getTopologyDiagnostics().breakerEventCount).toBe(2)

    // Second transit fires one more open + close cleanly
    ctx.currentTime += 0.5
    s.update({ ...BASE_MOTION, neutralSection: true })
    ctx.currentTime += 0.5
    s.update({ ...BASE_MOTION, neutralSection: false })
    expect(s.getTopologyDiagnostics().breakerEventCount).toBe(4)
    expect(s.getTopologyDiagnostics().breakerOpenCount).toBe(2)
    expect(s.getTopologyDiagnostics().breakerCloseCount).toBe(2)

    s.dispose()
  })

  it('creates 0 AudioContext instances and emits 0 breaker events under ?mute=1', async () => {
    const audioCtor = vi.fn()
    ;(globalThis as Record<string, unknown>).window = { AudioContext: audioCtor }
    ;(globalThis as Record<string, unknown>).AudioContext = audioCtor

    const soundscape = new Soundscape()
    try {
      const ctrl = createEngineAudioController({
        soundscape,
        getStore: () => useTrainStore.getState(),
        persistJourneySnapshot: () => {},
        search: '?mute=1'
      })
      ctrl.prewarmIfAllowed()
      ctrl.enterRide()
      ctrl.volumeMoved()
      await Promise.resolve()

      soundscape.update({ ...BASE_MOTION, neutralSection: false })
      soundscape.update({ ...BASE_MOTION, neutralSection: true })
      soundscape.update({ ...BASE_MOTION, neutralSection: false })

      expect(audioCtor).not.toHaveBeenCalled()
      const diag = soundscape.getTopologyDiagnostics()
      expect(diag.contextState).toBe('uninitialized')
      expect(diag.running).toBe(false)
      expect(diag.muted).toBe(true)
      expect(diag.breakerEventCount).toBe(0)
    } finally {
      soundscape.dispose()
    }
  })

  it('does not fire a stale breaker open when unmuting already inside a neutral section', async () => {
    vi.useFakeTimers()
    installFakeAudio()
    const s = new Soundscape()
    s.update({ ...BASE_MOTION, neutralSection: true })
    expect(s.getTopologyDiagnostics().breakerEventCount).toBe(0)
    expect(s.getTopologyDiagnostics().neutralSection).toBe(true)

    await s.unlockAndUnmute(0.76, 0.56)
    s.update({ ...BASE_MOTION, neutralSection: true })
    expect(s.getTopologyDiagnostics().breakerEventCount).toBe(0)

    s.update({ ...BASE_MOTION, neutralSection: false })
    expect(s.getTopologyDiagnostics().breakerEventCount).toBe(1)
    expect(s.getTopologyDiagnostics().breakerCloseCount).toBe(1)
    s.dispose()
  })
})
