import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BACKGROUND_FADE_IN_SEC,
  BACKGROUND_FADE_OUT_SEC,
  FOCUS_SCHEDULER_INTERVAL_MS,
  Soundscape
} from '../../audio/Soundscape'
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

  public createStereoPanner() {
    return Object.assign(new FakeAudioNode(), {
      pan: createFakeParam(0)
    })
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
