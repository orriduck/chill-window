import { afterEach, describe, expect, it, vi } from 'vitest'
import { Soundscape, type TrainAudioMotion } from '../../audio/Soundscape'
import {
  MAX_AXLE_GAP_SEC,
  MIN_AXLE_GAP_SEC,
  SWITCH_AXLE_SPACING_M,
  SWITCH_GAP_SEC,
  computeAxleGapSec,
  playSwitchKnock
} from '../../audio/switchKnock'

interface FakeAudioParam {
  value: number
  history: Array<{ op: string; value: number; time: number }>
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
    setTargetAtTime(v, t) {
      param.value = v
      param.history.push({ op: 'target', value: v, time: t })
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
  }  public createPeriodicWave() {
    return {}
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
  let brown = 0
  let seed = 0x5f3759df
  for (let i = 0; i < data.length; i++) {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    const white = ((seed >>> 0) / 0xffffffff) * 2 - 1
    brown = (brown + white * 0.035) / 1.035
    data[i] = brown * 0.82 + white * 0.18
  }
  return buf as unknown as AudioBuffer
}

function biquadBP(x: Float32Array, sr: number, fc: number, Q: number): Float32Array {
  const w0 = (2 * Math.PI * fc) / sr
  const a = Math.sin(w0) / (2 * Q)
  const b0 = a
  const b2 = -a
  const a0 = 1 + a
  const a1 = -2 * Math.cos(w0)
  const a2 = 1 - a
  const y = new Float32Array(x.length)
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let i = 0; i < x.length; i++) {
    const xi = x[i]
    const yi = (b0 * xi + b2 * x2 - a1 * y1 - a2 * y2) / a0
    y[i] = yi
    x2 = x1
    x1 = xi
    y2 = y1
    y1 = yi
  }
  return y
}

function biquadLP(x: Float32Array, sr: number, fc: number, Q = 0.707): Float32Array {
  const w0 = (2 * Math.PI * fc) / sr
  const a = Math.sin(w0) / (2 * Q)
  const c = Math.cos(w0)
  const b0 = (1 - c) / 2
  const b1 = 1 - c
  const b2 = (1 - c) / 2
  const a0 = 1 + a
  const a1 = -2 * c
  const a2 = 1 - a
  const y = new Float32Array(x.length)
  let x1 = 0
  let x2 = 0
  let y1 = 0
  let y2 = 0
  for (let i = 0; i < x.length; i++) {
    const xi = x[i]
    const yi = (b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
    y[i] = yi
    x2 = x1
    x1 = xi
    y2 = y1
    y1 = yi
  }
  return y
}

function rms(x: Float32Array): number {
  let sum = 0
  for (let i = 0; i < x.length; i++) sum += x[i] * x[i]
  return Math.sqrt(sum / Math.max(1, x.length))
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

afterEach(() => {
  vi.useRealTimers()
  if (origWindow === undefined) delete (globalThis as Record<string, unknown>).window
  else (globalThis as Record<string, unknown>).window = origWindow
  if (origDocument === undefined) delete (globalThis as Record<string, unknown>).document
  else (globalThis as Record<string, unknown>).document = origDocument
  if (origAudioContext === undefined) delete (globalThis as Record<string, unknown>).AudioContext
  else (globalThis as Record<string, unknown>).AudioContext = origAudioContext
})

describe('turnout / switch crossing audio (switchKnock)', () => {
  it('scales axle-to-axle gap physically down to slow yard crawl instead of clamping at 0.4 s', () => {
    expect(computeAxleGapSec(55.56)).toBeCloseTo(SWITCH_AXLE_SPACING_M / 55.56, 3) // 200 km/h -> 0.045 s
    expect(computeAxleGapSec(30)).toBeCloseTo(SWITCH_AXLE_SPACING_M / 30, 3) // 108 km/h -> 0.083 s
    expect(computeAxleGapSec(12.5)).toBeCloseTo(0.2, 3) // 45 km/h -> 0.200 s
    expect(computeAxleGapSec(5)).toBeCloseTo(0.5, 3) // 18 km/h -> 0.500 s (was wrongly 0.4 s)
    expect(computeAxleGapSec(2.8)).toBeCloseTo(SWITCH_AXLE_SPACING_M / 2.8, 3) // 10 km/h -> 0.893 s
    expect(computeAxleGapSec(100)).toBe(MIN_AXLE_GAP_SEC)
    expect(computeAxleGapSec(0)).toBe(MAX_AXLE_GAP_SEC)
    expect(computeAxleGapSec(Number.NaN)).toBe(MAX_AXLE_GAP_SEC)
  })

  it('ignores non-positive or invalid hit strengths without creating audio nodes', () => {
    const ctx = new FakeAudioContext()
    const noise = makeNoiseBuffer(ctx)
    const bus = ctx.createGain()
    playSwitchKnock(ctx as unknown as BaseAudioContext, noise, bus as unknown as AudioNode, 2, 20, 0)
    playSwitchKnock(ctx as unknown as BaseAudioContext, noise, bus as unknown as AudioNode, 2, 20, -0.5)
    playSwitchKnock(ctx as unknown as BaseAudioContext, noise, bus as unknown as AudioNode, 2, 20, Number.NaN)
    expect(ctx.oscs).toHaveLength(0)
    expect(ctx.bufSrcs).toHaveLength(0)
  })

  it('shapes distinct interior (warm low-passed) vs exterior (crisper steel edge) ba-dum hits', () => {
    const intCtx = new FakeAudioContext()
    const intNoise = makeNoiseBuffer(intCtx)
    const intBus = intCtx.createGain()
    playSwitchKnock(intCtx as unknown as BaseAudioContext, intNoise, intBus as unknown as AudioNode, 1, 15, 0.6, {
      interior: true,
      hitIndex: 3
    })

    // 2 axles: each has 1 lowpass thud + 1 bandpass clack + 1 restrained structural weight osc
    expect(intCtx.oscs).toHaveLength(2)
    expect(intCtx.bufSrcs).toHaveLength(4)
    expect(intCtx.oscs[1].startedAt! - intCtx.oscs[0].startedAt!).toBeCloseTo(SWITCH_AXLE_SPACING_M / 15, 3)
    const intBps = intCtx.filters.filter((f) => f.type === 'bandpass')
    expect(intBps).toHaveLength(2)
    // No harsh nasal 640 Hz Q=2.2 honk inside the cabin
    for (const bp of intBps) {
      expect(bp.frequency.value).toBeLessThan(500)
      expect(bp.Q.value).toBeLessThanOrEqual(1.5)
    }
    // Trailing axle is pitched lower and softer than leading axle
    expect(intBps[1].frequency.value).toBeLessThan(intBps[0].frequency.value)
    const leadWeight = intCtx.oscs[0].connections[0] as RecordedGain
    const trailWeight = intCtx.oscs[1].connections[0] as RecordedGain
    const leadPeak = Math.max(...leadWeight.gain.history.map((h) => h.value))
    const trailPeak = Math.max(...trailWeight.gain.history.map((h) => h.value))
    expect(trailPeak).toBeLessThan(leadPeak)
    // Structural weight sine must be restrained (no loud 0.11 octave-dropping drum boom)
    expect(leadPeak).toBeLessThan(0.03)
    expect(intCtx.oscs[0].frequency.history[0].value).toBeLessThan(95)
    expect(intCtx.oscs[0].frequency.history[1].value).toBeGreaterThanOrEqual(54)

    // Exterior adds an open-air steel frog-edge transient above 1.4 kHz
    const extCtx = new FakeAudioContext()
    const extNoise = makeNoiseBuffer(extCtx)
    const extBus = extCtx.createGain()
    playSwitchKnock(extCtx as unknown as BaseAudioContext, extNoise, extBus as unknown as AudioNode, 1, 15, 0.6, {
      interior: false,
      hitIndex: 3
    })
    expect(extCtx.bufSrcs).toHaveLength(6)
    const extEdgeBps = extCtx.filters.filter((f) => f.type === 'bandpass' && f.frequency.value > 1400)
    expect(extEdgeBps).toHaveLength(2)
  })

  it('balances timber thud, steel clack, and structural weight within a tight dynamic range inside the cabin', () => {
    const ctx = new FakeAudioContext()
    const sr = ctx.sampleRate
    const noise = makeNoiseBuffer(ctx, 1.5)
    const data = noise.getChannelData(0)
    const bus = ctx.createGain()
    playSwitchKnock(ctx as unknown as BaseAudioContext, noise, bus as unknown as AudioNode, 0, 27.8, 1.0, {
      interior: true,
      hitIndex: 5
    })

    // First axle layers: thudSrc (bufSrcs[0]), clackSrc (bufSrcs[1]), weightOsc (oscs[0])
    const nLen = Math.round(0.08 * sr)
    const thudSrc = ctx.bufSrcs[0]
    const clackSrc = ctx.bufSrcs[1]
    const thudLp = thudSrc.connections[0] as RecordedFilter
    const thudGain = Math.max(...(thudLp.connections[0] as RecordedGain).gain.history.map((h) => h.value))
    const clackBp = clackSrc.connections[0] as RecordedFilter
    const clackGain = Math.max(...(clackBp.connections[0] as RecordedGain).gain.history.map((h) => h.value))
    const weightGain = Math.max(...(ctx.oscs[0].connections[0] as RecordedGain).gain.history.map((h) => h.value))

    const thudStart = Math.round((thudSrc.offset ?? 0) * sr)
    const clackStart = Math.round((clackSrc.offset ?? 0) * sr)
    const thudFiltered = biquadLP(
      biquadLP(data.subarray(thudStart, thudStart + nLen), sr, thudLp.frequency.value, thudLp.Q.value),
      sr,
      840,
      0.7
    )
    const clackFiltered = biquadLP(
      biquadBP(data.subarray(clackStart, clackStart + nLen), sr, clackBp.frequency.value, clackBp.Q.value),
      sr,
      840,
      0.7
    )

    // Compare peak-scaled RMS of noise layers vs restrained sine weight (old bug: sine was +24.7 dB louder!)
    const thudRms = rms(thudFiltered) * thudGain * 0.45
    const clackRms = rms(clackFiltered) * clackGain * 0.45
    const weightRms = (weightGain / Math.SQRT2) * 0.45
    const ratioDb = 20 * Math.log10(Math.max(weightRms, clackRms) / Math.max(1e-9, Math.min(weightRms, clackRms)))
    expect(ratioDb).toBeLessThan(8)
    expect(thudRms).toBeGreaterThan(0.0005)
    expect(clackRms).toBeGreaterThan(0.0005)
  })

  it('varies noise-buffer slice offsets across switches and clamps offsets for short buffers', () => {
    const ctx = new FakeAudioContext()
    const noise = makeNoiseBuffer(ctx, 1.5)
    const bus = ctx.createGain()
    playSwitchKnock(ctx as unknown as BaseAudioContext, noise, bus as unknown as AudioNode, 1, 20, 0.8, { hitIndex: 0 })
    playSwitchKnock(ctx as unknown as BaseAudioContext, noise, bus as unknown as AudioNode, 2, 20, 0.8, { hitIndex: 1 })
    const offsetsA = ctx.bufSrcs.slice(0, 4).map((s) => s.offset ?? 0)
    const offsetsB = ctx.bufSrcs.slice(4, 8).map((s) => s.offset ?? 0)
    expect(offsetsA[0]).not.toBeCloseTo(offsetsB[0], 3)
    expect(offsetsA[1]).not.toBeCloseTo(offsetsB[1], 3)

    // Short buffer edge case: offset stays strictly >= 0 and finite
    const shortCtx = new FakeAudioContext()
    const shortNoise = makeNoiseBuffer(shortCtx, 0.05)
    const shortBus = shortCtx.createGain()
    playSwitchKnock(shortCtx as unknown as BaseAudioContext, shortNoise, shortBus as unknown as AudioNode, 0, 15, 0.7, {
      hitIndex: 2
    })
    for (const s of shortCtx.bufSrcs) {
      expect(s.offset).toBe(0)
    }
  })

  it('infers speed from speedRatio in Soundscape when speedKmh is omitted and respects camera mode & SWITCH_GAP_SEC', async () => {
    vi.useFakeTimers()
    const getLastCtx = installFakeAudio()
    const s = new Soundscape()
    await s.unlockAndUnmute(0.76, 0.56)
    const ctx = getLastCtx()!

    const base: TrainAudioMotion = {
      speedRatio: 0.54, // 108 km/h = 30 m/s
      acceleration: 0,
      weather: 'clear',
      cameraMode: 'window',
      stationPhase: 'cruising',
      doorOpenProgress: 0,
      tunnelFactor: 0,
      viaductFactor: 0,
      stationDistanceM: 5000,
      distanceToNextStationM: 5000,
      curvature: 0
    }

    const beforeOscCount = ctx.oscs.length
    s.update({ ...base, switchHit: 1 })
    const switchOscs = ctx.oscs.slice(beforeOscCount)
    expect(switchOscs).toHaveLength(2)
    // speedKmh omitted -> inferred 0.54 * 200 = 108 km/h = 30 m/s -> 2.5 / 30 = 0.0833 s (NOT 1.25 s!)
    expect(switchOscs[1].startedAt! - switchOscs[0].startedAt!).toBeCloseTo(SWITCH_AXLE_SPACING_M / 30, 3)

    // Duplicate hit inside SWITCH_GAP_SEC is gated
    ctx.currentTime += SWITCH_GAP_SEC * 0.5
    s.update({ ...base, switchHit: 1 })
    expect(s.getTopologyDiagnostics().switchCount).toBe(1)

    // Second bogie at 200 km/h (0.223 s later > SWITCH_GAP_SEC) triggers with exterior frog edge layer
    ctx.currentTime += 0.223
    const beforeExtBuf = ctx.bufSrcs.length
    s.update({ ...base, speedRatio: 1, speedKmh: 200, cameraMode: 'exterior', switchHit: 1 })
    expect(s.getTopologyDiagnostics().switchCount).toBe(2)
    expect(ctx.bufSrcs.length - beforeExtBuf).toBe(6)
    s.dispose()
  })
})
