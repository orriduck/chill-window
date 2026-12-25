import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BACKGROUND_FADE_IN_SEC,
  BACKGROUND_FADE_OUT_SEC,
  FOCUS_SCHEDULER_INTERVAL_MS,
  Soundscape,
  type TrainAudioMotion
} from '../../audio/Soundscape'
import { resolveSpaceWeights } from '../../audio/acousticSpaces'
import { BodyCreaks, CREAK_CAUSE_GAP_SEC } from '../../audio/bodyCreaks'
import { resolveRainOnGlass } from '../../audio/rainOnGlass'
import { stationPresence } from '../../audio/stationAmbience'
import { loadPersistedJourneyProgress, savePersistedJourneyProgress } from '../../store/trainStore'

interface FakeAudioParam {
  value: number
  setValueAtTime: (v: number, t: number) => void
  linearRampToValueAtTime: (v: number, t: number) => void
  exponentialRampToValueAtTime: (v: number, t: number) => void
  setTargetAtTime: (v: number, t: number, tc: number) => void
  history: Array<{ op: string; value: number; time: number }>
}

function createFakeParam(initial = 0): FakeAudioParam {
  const param: FakeAudioParam = {
    value: initial,
    history: [],
    setValueAtTime(v: number, t: number) {
      param.value = v
      param.history.push({ op: 'set', value: v, time: t })
    },
    linearRampToValueAtTime(v: number, t: number) {
      param.value = v
      param.history.push({ op: 'linear', value: v, time: t })
    },
    exponentialRampToValueAtTime(v: number, t: number) {
      param.value = v
      param.history.push({ op: 'exp', value: v, time: t })
    },
    setTargetAtTime(v: number, t: number) {
      param.value = v
      param.history.push({ op: 'target', value: v, time: t })
    }
  }
  return param
}

class FakeAudioNode {
  public connections: FakeAudioNode[] = []
  public connect(dest: FakeAudioNode): FakeAudioNode {
    this.connections.push(dest)
    return dest
  }
}

class FakeAudioContext {
  public state: AudioContextState = 'running'
  public sampleRate = 48000
  public currentTime = 1.0
  public destination = new FakeAudioNode()
  public createdOscillators: Array<{
    type: OscillatorType
    frequency: FakeAudioParam
    detune: FakeAudioParam
    startedAt: number | null
    stoppedAt: number | null
  }> = []
  public createdBufferSources: Array<{
    buffer: unknown
    loop: boolean
    startedAt: number | null
    stoppedAt: number | null
  }> = []
  public createdCompressors: Array<{
    threshold: FakeAudioParam
    knee: FakeAudioParam
    ratio: FakeAudioParam
    attack: FakeAudioParam
    release: FakeAudioParam
  }> = []
  public closed = false

  public async resume(): Promise<void> {
    this.state = 'running'
  }

  public async close(): Promise<void> {
    this.closed = true
    this.state = 'closed'
  }

  public createGain() {
    return Object.assign(new FakeAudioNode(), { gain: createFakeParam(1) })
  }

  public createBiquadFilter() {
    return Object.assign(new FakeAudioNode(), {
      type: 'lowpass' as BiquadFilterType,
      frequency: createFakeParam(350),
      Q: createFakeParam(1)
    })
  }

  public createDelay(_maxDelayTime = 1) {
    return Object.assign(new FakeAudioNode(), {
      delayTime: createFakeParam(0.1)
    })
  }

  public createdPanners: FakeAudioNode[] = []
  public createStereoPanner() {
    const panner = Object.assign(new FakeAudioNode(), {
      pan: createFakeParam(0)
    })
    this.createdPanners.push(panner)
    return panner
  }

  public createConvolver() {
    return Object.assign(new FakeAudioNode(), { buffer: null as unknown })
  }

  public createDynamicsCompressor() {
    const comp = Object.assign(new FakeAudioNode(), {
      threshold: createFakeParam(-24),
      knee: createFakeParam(30),
      ratio: createFakeParam(12),
      attack: createFakeParam(0.003),
      release: createFakeParam(0.25)
    })
    this.createdCompressors.push(comp)
    return comp
  }

  public createAnalyser() {
    return Object.assign(new FakeAudioNode(), {
      fftSize: 1024,
      frequencyBinCount: 512,
      smoothingTimeConstant: 0.8,
      getFloatTimeDomainData(arr: Float32Array) {
        for (let i = 0; i < arr.length; i++) arr[i] = 0.04 * Math.sin(i * 0.1)
      },
      getByteFrequencyData(arr: Uint8Array) {
        arr.fill(0)
        arr[4] = 128
      }
    })
  }

  public createBuffer(_channels: number, length: number, _sampleRate: number) {
    const data = new Float32Array(length)
    return {
      length,
      getChannelData: () => data
    }
  }

  public createBufferSource() {
    const src = Object.assign(new FakeAudioNode(), {
      buffer: null as unknown,
      loop: false,
      startedAt: null as number | null,
      stoppedAt: null as number | null,
      start(when = 0) {
        src.startedAt = when
      },
      stop(when = 0) {
        src.stoppedAt = when
      }
    })
    this.createdBufferSources.push(src)
    return src
  }

  public createOscillator() {
    const osc = Object.assign(new FakeAudioNode(), {
      type: 'sine' as OscillatorType,
      frequency: createFakeParam(440),
      detune: createFakeParam(0),
      startedAt: null as number | null,
      stoppedAt: null as number | null,
      start(when = 0) {
        osc.startedAt = when
      },
      stop(when = 0) {
        osc.stoppedAt = when
      }
    })
    this.createdOscillators.push(osc)
    return osc
  }
}

const origWindow = (globalThis as Record<string, unknown>).window
const origDocument = (globalThis as Record<string, unknown>).document
const origAudioContext = (globalThis as Record<string, unknown>).AudioContext

function installFakeWebAudio(): {
  getLastCtx: () => FakeAudioContext | null
  setDocumentHidden: (hidden: boolean) => void
  getVisibilityListenersCount: () => number
} {
  let lastCtx: FakeAudioContext | null = null
  const visListeners = new Set<() => void>()
  const fakeDoc = {
    hidden: false,
    addEventListener(type: string, fn: () => void) {
      if (type === 'visibilitychange') visListeners.add(fn)
    },
    removeEventListener(type: string, fn: () => void) {
      if (type === 'visibilitychange') visListeners.delete(fn)
    }
  }
  const Ctor = function (this: unknown) {
    lastCtx = new FakeAudioContext()
    return lastCtx
  } as unknown as typeof AudioContext
  ;(globalThis as Record<string, unknown>).window = {
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis)
  }
  ;(globalThis as Record<string, unknown>).document = fakeDoc
  ;(globalThis as Record<string, unknown>).AudioContext = Ctor
  return {
    getLastCtx: () => lastCtx,
    setDocumentHidden(hidden: boolean) {
      fakeDoc.hidden = hidden
      for (const fn of visListeners) fn()
    },
    getVisibilityListenersCount: () => visListeners.size
  }
}

afterEach(() => {
  vi.useRealTimers()
  if (origWindow === undefined) {
    delete (globalThis as Record<string, unknown>).window
  } else {
    ;(globalThis as Record<string, unknown>).window = origWindow
  }
  if (origDocument === undefined) {
    delete (globalThis as Record<string, unknown>).document
  } else {
    ;(globalThis as Record<string, unknown>).document = origDocument
  }
  if (origAudioContext === undefined) {
    delete (globalThis as Record<string, unknown>).AudioContext
  } else {
    ;(globalThis as Record<string, unknown>).AudioContext = origAudioContext
  }
})

describe('Swiss / Nordic High-Speed Express Cabin Soundscape', () => {
  it('starts with train sound only and treats the four background tracks as exclusive toggles with calm fades', async () => {
    vi.useFakeTimers()
    const { getLastCtx } = installFakeWebAudio()

    const s = new Soundscape()
    await s.unlockAndUnmute(0.76, 0.56)
    const ctx = getLastCtx()!
    const off = s.getTopologyDiagnostics()
    expect(off.muted).toBe(false)
    expect(off.radioChannel).toBeNull()
    expect(off.radioBusTargetGain).toBe(0)
    expect(off.focusMusicNoteCount).toBe(0)
    expect(off.masterTargetGain).toBeGreaterThan(0)

    ctx.currentTime += 3
    vi.advanceTimersByTime(FOCUS_SCHEDULER_INTERVAL_MS * 4)
    expect(s.getTopologyDiagnostics().focusMusicNoteCount).toBe(0)

    const oscBeforeTrack = ctx.createdOscillators.length
    s.setRadioChannel('nocturne-strings')
    const on = s.getTopologyDiagnostics()
    expect(on.radioChannel).toBe('nocturne-strings')
    expect(on.radioBusTargetGain).toBeCloseTo(0.56)
    expect(on.focusMusicNoteCount).toBeGreaterThan(0)

    const firstNoteAt = Math.min(...ctx.createdOscillators.slice(oscBeforeTrack).map((o) => o.startedAt ?? Infinity))
    expect(firstNoteAt).toBeGreaterThanOrEqual(ctx.currentTime + BACKGROUND_FADE_IN_SEC * 0.5 - 1e-6)

    s.setRadioChannel(null)
    const offAgain = s.getTopologyDiagnostics()
    expect(offAgain.radioChannel).toBeNull()
    expect(offAgain.radioBusTargetGain).toBe(0)
    const sounding = ctx.createdOscillators.filter((o) => o.stoppedAt !== null && o.stoppedAt > ctx.currentTime)
    for (const o of sounding) expect(o.stoppedAt!).toBeLessThanOrEqual(ctx.currentTime + BACKGROUND_FADE_OUT_SEC + 1e-6)
    const notes = offAgain.focusMusicNoteCount
    ctx.currentTime += 3
    vi.advanceTimersByTime(FOCUS_SCHEDULER_INTERVAL_MS * 4)
    expect(s.getTopologyDiagnostics().focusMusicNoteCount).toBe(notes)

    s.dispose()
  })

  it('saves the background track with the ride and reads it back', () => {
    const mem = new Map<string, string>()
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }
    savePersistedJourneyProgress({ routeDistanceM: 1200, visitedStationIds: ['zurich-hb'], backgroundTrack: 'alpine-rhodes' }, storage)
    expect(loadPersistedJourneyProgress(storage)?.backgroundTrack).toBe('alpine-rhodes')
    savePersistedJourneyProgress({ routeDistanceM: 1300, visitedStationIds: ['zurich-hb'], backgroundTrack: null }, storage)
    expect(loadPersistedJourneyProgress(storage)?.backgroundTrack).toBeNull()
    savePersistedJourneyProgress({ routeDistanceM: 1400, visitedStationIds: ['zurich-hb'] }, storage)
    expect(loadPersistedJourneyProgress(storage)?.backgroundTrack).toBeNull()
  })
})

const cruise: TrainAudioMotion = {
  speedRatio: 0.9, speedKmh: 180, acceleration: 0, weather: 'clear', cameraMode: 'window', stationPhase: 'cruising',
  doorOpenProgress: 0, tunnelFactor: 0, viaductFactor: 0, stationDistanceM: 9000, distanceToNextStationM: 9000, curvature: 0
}

describe('what the rider hears of the place', () => {
  it('gives a tunnel, a bridge and a platform an echo of their own, and open land none', () => {
    const at = (p: Partial<TrainAudioMotion>) => resolveSpaceWeights({ ...cruise, ...p }, { tunnel: 0, viaduct: 0, canopy: 0 })
    expect(at({})).toEqual({ tunnel: 0, viaduct: 0, canopy: 0 })
    expect(at({ viaductFactor: 1 }).viaduct).toBe(1)
    expect(at({ stationDistanceM: 20 }).canopy).toBe(1)
    // A bridge that runs into a tunnel: the two trade places and never add up.
    for (let t = 0; t <= 1; t += 0.1) {
      const w = at({ tunnelFactor: t, viaductFactor: 1, stationDistanceM: 100 })
      expect(w.tunnel + w.viaduct + w.canopy).toBeLessThanOrEqual(1 + 1e-9)
    }
    expect(at({ tunnelFactor: 1, viaductFactor: 1 })).toEqual({ tunnel: 1, viaduct: 0, canopy: 0 })
  })

  it('creaks when a curve begins, stays silent in a long even curve and never creaks often', () => {
    const ride = (curvatureAt: (t: number) => number) => {
      const creaks = new BodyCreaks()
      const at: number[] = []
      for (let t = 0; t < 600; t += 0.022) if (creaks.step({ ...cruise, curvature: curvatureAt(t) }, t)) at.push(t)
      return at
    }
    expect(ride((t) => (t < 10 ? 0 : 0.0008))).toHaveLength(1)
    const winding = ride((t) => (Math.floor(t / 6) % 2 ? 0.0009 : -0.0009))
    expect(winding.length).toBeGreaterThan(3)
    for (let i = 1; i < winding.length; i++) expect(winding[i] - winding[i - 1]).toBeGreaterThanOrEqual(CREAK_CAUSE_GAP_SEC.curve - 0.1)
  })

  it('makes rain brighter and louder with speed and at the windward window, and takes it away in a tunnel', () => {
    const rain = (p: Partial<TrainAudioMotion>) =>
      resolveRainOnGlass({ ...cruise, weather: 'rain', trainHeadingRad: 2.4, ...p }, { gain: 0, brightHz: 0, pan: 0, dropGapSec: 0 })
    const [one, other] = [rain({ viewHeadingRad: 2.4 + Math.PI / 2 }), rain({ viewHeadingRad: 2.4 - Math.PI / 2 })]
    const [lee, windward] = one.gain < other.gain ? [one, other] : [other, one]
    expect(windward.brightHz).toBeGreaterThan(lee.brightHz * 1.2)
    expect(windward.dropGapSec).toBeLessThan(lee.dropGapSec)
    expect(rain({ speedKmh: 180 }).brightHz).toBeGreaterThan(rain({ speedKmh: 20 }).brightHz)
    // The rider who looks back has the windward side at the other ear.
    expect(rain({ viewHeadingRad: 2.4 }).pan).toBeCloseTo(-rain({ viewHeadingRad: 2.4 + Math.PI }).pan)
    expect(rain({ tunnelFactor: 1 }).gain).toBe(0)
    expect(rain({ weather: 'clear' }).gain).toBe(0)
  })

  it('lets the platform in while the train stops, more through open doors, and shuts it out after departure', () => {
    const closed = stationPresence({ ...cruise, stationDistanceM: 0, speedKmh: 0 })
    expect(closed).toBeGreaterThan(0)
    expect(stationPresence({ ...cruise, stationDistanceM: 0, speedKmh: 0, doorOpenProgress: 1 })).toBeGreaterThan(closed * 2)
    expect(stationPresence({ ...cruise, stationDistanceM: 30, speedKmh: 120 })).toBe(0)
    expect(stationPresence({ ...cruise, stationDistanceM: 500, speedKmh: 40 })).toBe(0)
  })

  it('goes silent with the rails slider: rain and platform too', async () => {
    vi.useFakeTimers()
    const { getLastCtx } = installFakeWebAudio()
    const s = new Soundscape()
    await s.unlockAndUnmute(0, 0.56)
    s.update({ ...cruise, weather: 'rain', stationDistanceM: 0, speedKmh: 0, doorOpenProgress: 1 })
    const rain = getLastCtx()!.createdPanners.at(-1)!
    const bus = rain.connections[0] as FakeAudioNode & { gain: FakeAudioParam }
    expect(s.getTopologyDiagnostics().rainPatterGain).toBeGreaterThan(0)
    expect(bus.gain.value).toBe(0)
    s.dispose()
  })
})
