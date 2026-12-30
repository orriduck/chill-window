import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BACKGROUND_FADE_IN_SEC,
  BACKGROUND_FADE_OUT_SEC,
  FOCUS_SCHEDULER_INTERVAL_MS,
  MOTOR_LEVEL,
  RAIL_JOINT_LEVEL,
  Soundscape,
  WIND_LEVEL,
  computeTrainSoundMixInto,
  createEmptyMix,
  type TrainAudioMotion
} from '../../audio/Soundscape'
import { resolveSpaceWeights } from '../../audio/acousticSpaces'
import { BodyCreaks, CREAK_CAUSE_GAP_SEC } from '../../audio/bodyCreaks'
import { resolvePassingSound } from '../../audio/passingTrain'
import { resolveRainOnGlass } from '../../audio/rainOnGlass'
import { PLAYER_TRAINS } from '../../rolling-stock/playerFleet'
import { PLUG_DOOR_SEC } from '../../audio/plugDoor'
import { BELL_LEVEL, StationSignals, VOICES, bellForRoad, bellReach } from '../../audio/stationSignals'
import { stationPresence } from '../../audio/stationAmbience'
import { loadPersistedJourneyProgress, savePersistedJourneyProgress } from '../../store/trainStore'

interface FakeAudioParam {
  value: number
  setValueAtTime: (v: number, t: number) => void
  linearRampToValueAtTime: (v: number, t: number) => void
  exponentialRampToValueAtTime: (v: number, t: number) => void
  setTargetAtTime: (v: number, t: number, tc: number) => void
  cancelScheduledValues: (t: number) => void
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
    },
    cancelScheduledValues() {}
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
  public createdMediaSources: FakeAudioNode[] = []
  public createStereoPanner() {
    const panner = Object.assign(new FakeAudioNode(), {
      pan: createFakeParam(0)
    })
    this.createdPanners.push(panner)
    return panner
  }

  public createMediaElementSource(_el: unknown) {
    const src = new FakeAudioNode()
    this.createdMediaSources.push(src)
    return src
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
      playbackRate: createFakeParam(1),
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

interface FakeAudioElement {
  src: string
  loop: boolean
  preload: string
  paused: boolean
  playCalls: number
  pauseCalls: number
  play: () => Promise<void>
  pause: () => void
}

function installFakeWebAudio(): {
  getLastCtx: () => FakeAudioContext | null
  getCreatedAudioElements: () => FakeAudioElement[]
  setDocumentHidden: (hidden: boolean) => void
  getVisibilityListenersCount: () => number
} {
  let lastCtx: FakeAudioContext | null = null
  const createdAudio: FakeAudioElement[] = []
  const visListeners = new Set<() => void>()
  const fakeDoc = {
    hidden: false,
    createElement(tag: string) {
      if (tag === 'audio') {
        const el: FakeAudioElement = {
          src: '',
          loop: false,
          preload: '',
          paused: true,
          playCalls: 0,
          pauseCalls: 0,
          play: async () => {
            el.paused = false
            el.playCalls += 1
          },
          pause: () => {
            el.paused = true
            el.pauseCalls += 1
          }
        }
        createdAudio.push(el)
        return el
      }
      return {}
    },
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
    clearInterval: globalThis.clearInterval.bind(globalThis),
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis)
  }
  ;(globalThis as Record<string, unknown>).document = fakeDoc
  ;(globalThis as Record<string, unknown>).AudioContext = Ctor
  return {
    getLastCtx: () => lastCtx,
    getCreatedAudioElements: () => createdAudio,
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
  it('starts with train sound only and loads the background track on demand with calm fades', async () => {
    vi.useFakeTimers()
    const { getLastCtx, getCreatedAudioElements } = installFakeWebAudio()

    const s = new Soundscape()
    await s.unlockAndUnmute(0.76, 0.56)
    const ctx = getLastCtx()!
    const off = s.getTopologyDiagnostics()
    expect(off.muted).toBe(false)
    expect(off.radioChannel).toBeNull()
    expect(off.radioBusTargetGain).toBe(0)
    expect(off.focusMusicNoteCount).toBe(0)
    expect(off.masterTargetGain).toBeGreaterThan(0)
    expect(getCreatedAudioElements()).toHaveLength(0)

    ctx.currentTime += 3
    vi.advanceTimersByTime(FOCUS_SCHEDULER_INTERVAL_MS * 4)
    expect(getCreatedAudioElements()).toHaveLength(0)

    s.setRadioChannel('glass-and-iron')
    const on = s.getTopologyDiagnostics()
    expect(on.radioChannel).toBe('glass-and-iron')
    expect(on.radioBusTargetGain).toBeCloseTo(0.56)
    const created = getCreatedAudioElements()
    expect(created).toHaveLength(1)
    const el = created[0]
    expect(el.loop).toBe(true)
    expect(el.preload).toBe('none')
    expect(el.src).toMatch(/^\/audio\/glass-and-iron\.mp3\?h=[0-9a-f]{8}$/)
    expect(el.paused).toBe(false)
    expect(el.playCalls).toBe(1)

    const trackGain = ctx.createdMediaSources[0].connections[0] as FakeAudioNode & { gain: FakeAudioParam }
    const fadeIn = trackGain.gain.history.find((h) => h.op === 'linear')
    expect(fadeIn?.time).toBeCloseTo(ctx.currentTime + BACKGROUND_FADE_IN_SEC)

    // Toggling off fades out and pauses after BACKGROUND_FADE_OUT_SEC
    s.setRadioChannel(null)
    const offAgain = s.getTopologyDiagnostics()
    expect(offAgain.radioChannel).toBeNull()
    expect(offAgain.radioBusTargetGain).toBe(0)
    expect(el.paused).toBe(false)
    vi.advanceTimersByTime(Math.round(BACKGROUND_FADE_OUT_SEC * 1000))
    expect(el.paused).toBe(true)
    expect(el.pauseCalls).toBe(1)

    // Re-enabling before fade finishes cancels the pending pause and reuses the same element
    s.setRadioChannel('glass-and-iron')
    expect(getCreatedAudioElements()).toHaveLength(1)
    expect(el.paused).toBe(false)
    s.setRadioChannel(null)
    vi.advanceTimersByTime(Math.round(BACKGROUND_FADE_OUT_SEC * 500))
    s.setRadioChannel('glass-and-iron')
    vi.advanceTimersByTime(Math.round(BACKGROUND_FADE_OUT_SEC * 1000))
    expect(el.paused).toBe(false)

    s.dispose()
    expect(el.paused).toBe(true)
  })

  it('saves the background track with the ride, migrates retired ids, and reads it back', () => {
    const mem = new Map<string, string>()
    const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }
    savePersistedJourneyProgress({ routeDistanceM: 1200, visitedStationIds: ['zurich-hb'], backgroundTrack: 'glass-and-iron' }, storage)
    expect(loadPersistedJourneyProgress(storage)?.backgroundTrack).toBe('glass-and-iron')
    storage.setItem('chill-window:journey-progress:v2', JSON.stringify({ routeDistanceM: 1250, visitedStationIds: ['zurich-hb'], backgroundTrack: 'alpine-rhodes' }))
    expect(loadPersistedJourneyProgress(storage)?.backgroundTrack).toBe('glass-and-iron')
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

  it('hears a passing train come high from one side and go low to the other, softer behind the windows', () => {
    const at = (noseM: number, p: Partial<TrainAudioMotion> = {}) => resolvePassingSound(
      { ...cruise, trainHeadingRad: 0, viewHeadingRad: -Math.PI / 2, ...p },
      { active: true, noseM, tailM: noseM + 169, sideM: 4.2, awayM: 0, speedMs: 46, carM: 18.85 },
      { doppler: 1, roar: 0, air: 0, pan: 0, thump: 0 }
    )
    const [coming, beside, leaving] = [at(200), at(-80), at(-369)]
    // 180 against 165 km/h: (343 + 50) / (343 - 46) and (343 - 50) / (343 + 46).
    expect(coming.doppler).toBeCloseTo(1.323, 2)
    expect(beside.doppler).toBeCloseTo(1, 5)
    expect(leaving.doppler).toBeCloseTo(0.753, 2)
    expect(at(200, { speedKmh: 40 }).doppler).toBeLessThan(coming.doppler)
    expect(coming.pan).toBeLessThan(-0.5)
    expect(leaving.pan).toBeGreaterThan(0.5)
    expect(beside.roar).toBeGreaterThan(coming.roar * 3)
    expect(beside.thump).toBeLessThan(at(-80, { cameraMode: 'exterior' }).thump)
    expect(beside.thump).toBeGreaterThan(at(-80, { viewHeadingRad: Math.PI / 2 }).thump)
  })

  it('queues one group per 30 m on US ballast, with no repeats or scheduled slab joints', async () => {
    vi.useFakeTimers()
    const { getLastCtx } = installFakeWebAudio()
    const s = new Soundscape()
    await s.unlockAndUnmute()
    s.update({ ...cruise, country: 'USA', trackBed: 'ballasted' })
    const ctx = getLastCtx()!
    for (let i = 0; i <= 10; i++) {
      ctx.currentTime = 1 + i * 0.35
      s.runLookaheadScheduler()
    }
    // At 50 m/s the 3.5 s elapsed plus 2.5 s lookahead cover 300 m.
    expect(s.getTopologyDiagnostics().railPulseCount).toBe(10)
    s.update({ ...cruise, trackBed: 'slab' })
    ctx.currentTime += 5
    s.runLookaheadScheduler()
    expect(s.getTopologyDiagnostics().railPulseCount).toBe(10)
    s.dispose()
  })

  it('knocks once for each bogie that meets a switch', async () => {
    vi.useFakeTimers()
    const { getLastCtx } = installFakeWebAudio()
    const s = new Soundscape()
    await s.unlockAndUnmute(0.76, 0.56)
    for (const switchHit of [0, 1, 0, 0, 1, 0]) {
      getLastCtx()!.currentTime += 0.12
      s.update({ ...cruise, switchHit })
    }
    expect(s.getTopologyDiagnostics().switchCount).toBe(2)
    s.dispose()
  })

  it('goes silent with the rails slider: rain, platform and a passing train too', async () => {
    vi.useFakeTimers()
    const { getLastCtx } = installFakeWebAudio()
    const s = new Soundscape()
    await s.unlockAndUnmute(0, 0.56)
    s.update({ ...cruise, weather: 'rain', stationDistanceM: 0, speedKmh: 0, doorOpenProgress: 1 })
    const buses = getLastCtx()!.createdPanners.slice(-2).map((pan) => pan.connections[0] as FakeAudioNode & { gain: FakeAudioParam })
    expect(s.getTopologyDiagnostics().rainPatterGain).toBeGreaterThan(0)
    expect(buses.map((bus) => bus.gain.value)).toEqual([0, 0])
    s.dispose()
  })
})

describe('station calls', () => {
  it('warns for three seconds, closes the doors, then plays the chime of the train, once for each departure', () => {
    const chimes = new Set<string>(), doors = new Set<string>()
    for (const { id: train } of PLAYER_TRAINS) {
      const ctx = new FakeAudioContext()
      const audio = ctx as unknown as BaseAudioContext
      const signals = new StationSignals(audio, audio.destination, audio.destination, audio.createBuffer(1, 1, 8000))
      const { chime, door } = VOICES[train]
      signals.update({ ...cruise, train, country: 'USA', speedKmh: 0, stationPhase: 'dwelling', stationDistanceM: 0 }, 1)
      signals.callDeparture()
      signals.callDeparture()
      ctx.currentTime += 3.4
      signals.closeDoors()
      const tones = ctx.createdOscillators.splice(0)
      const melody = tones.splice(-chime.hz.length * chime.partials.length)
      const beeps = tones.filter(d => door.closeHz.includes(d.frequency.value))
      expect(beeps.at(-1)!.stoppedAt! - beeps[0].startedAt!).toBeGreaterThan(2.6)
      expect(melody[0].startedAt!).toBeGreaterThan(beeps.at(-1)!.stoppedAt! + PLUG_DOOR_SEC)
      chimes.add(chime.hz.join())
      doors.add(`${door.wave ?? 'sine'}:${door.closeHz.join('-')}:${door.stepSec}`)
    }
    expect(chimes.size).toBe(PLAYER_TRAINS.length)
    // The two Chinese trains have the same door buzzer.
    expect(doors.size).toBe(PLAYER_TRAINS.length - 1)
  })

  it.each(['amtrak-acela', 'amtrak-avelia-liberty'] as const)('rings the bell of the %s loud enough for the cabin', (train) => {
    const ctx = new FakeAudioContext()
    const audio = ctx as unknown as BaseAudioContext
    const signals = new StationSignals(audio, audio.destination, audio.destination, audio.createBuffer(1, 1, 8000))
    signals.update({ ...cruise, train, country: 'USA', cameraMode: 'window', speedKmh: 9, stationPhase: 'departing', stationDistanceM: 5 }, 1)
    expect(signals.bells).toBe(1)
    expect(signals.bellBus.gain.value).toBeCloseTo(BELL_LEVEL.window, 6)
    expect(signals.bellBus.gain.value).toBeGreaterThan(0.03)
    signals.update({ ...cruise, train, country: 'USA', cameraMode: 'exterior', speedKmh: 9, stationPhase: 'departing', stationDistanceM: 5 }, 1.5)
    expect(signals.bellBus.gain.value).toBeCloseTo(BELL_LEVEL.exterior, 6)
  })

  it('applies the tuned motor (-30% r2, -51% total), bell (-30%), rail-joint (+20%), and wind (-30%) gains', () => {
    expect(MOTOR_LEVEL.window).toBeCloseTo(0.0224 * 0.7, 6)
    expect(MOTOR_LEVEL.exterior).toBeCloseTo(0.0266 * 0.7, 6)
    expect(BELL_LEVEL.window).toBeCloseTo(0.095 * 0.7, 6)
    expect(BELL_LEVEL.exterior).toBeCloseTo(0.1 * 0.7, 6)
    expect(RAIL_JOINT_LEVEL.window).toBeCloseTo(0.145 * 1.2, 6)
    expect(RAIL_JOINT_LEVEL.exterior).toBeCloseTo(0.215 * 1.2, 6)
    expect(WIND_LEVEL).toBeCloseTo(0.7, 6)

    // Sanity-check the runtime mix output scales cleanly for both window and exterior views
    const base: TrainAudioMotion = {
      ...cruise,
      country: 'USA',
      trackBed: 'ballasted',
      speedKmh: 100,
      speedRatio: 0.5,
      tractionEffort: 1.0,
      distanceToNextStationM: 9000,
      viaductFactor: 0,
      tunnelFactor: 0
    }
    const winMix = computeTrainSoundMixInto({ ...base, cameraMode: 'window' }, createEmptyMix())
    const extMix = computeTrainSoundMixInto({ ...base, cameraMode: 'exterior' }, createEmptyMix())
    expect(winMix.tractionGain).toBeCloseTo(MOTOR_LEVEL.window, 6)
    expect(extMix.tractionGain).toBeCloseTo(MOTOR_LEVEL.exterior, 6)
    expect(winMix.railGain).toBeGreaterThan(0)
    expect(extMix.railGain / winMix.railGain).toBeCloseTo(RAIL_JOINT_LEVEL.exterior / RAIL_JOINT_LEVEL.window, 6)
    const expectedWind = 0.7 * (0.036 + Math.pow(0.5, 1.18) * 0.088 * 0.6)
    expect(winMix.windGain).toBeCloseTo(expectedWind, 6)
  })

  it('rings for a road from six seconds before the train until the rider is past it', () => {
    const reach = bellReach(100, 40)
    expect([341, 339, 0, -23, -25].map((ahead) => bellForRoad(ahead, reach))).toEqual([false, true, true, true, false])
  })

  it('drops the departure call when the rider goes to another station', async () => {
    const { getLastCtx } = installFakeWebAudio()
    const s = new Soundscape()
    await s.unlockAndUnmute()
    s.update({ ...cruise, train: 'amtrak-acela', speedKmh: 0, stationPhase: 'dwelling' })
    const gains = vi.spyOn(getLastCtx()!, 'createGain')
    s.playDepartureCall()
    const gate = gains.mock.results[0].value as GainNode
    expect(gate.gain.value).toBe(1)
    s.setMuted(true)
    expect(gate.gain.value).toBe(0)
    s.dispose()
  })

  it('starts the air conditioning at a platform and keeps it running when a ride goes on', async () => {
    const start = async (motion: Partial<TrainAudioMotion>) => {
      const { getLastCtx } = installFakeWebAudio()
      const s = new Soundscape()
      await s.unlockAndUnmute()
      const ctx = getLastCtx()!, clicks = () => ctx.createdBufferSources.length
      const before = clicks()
      s.update({ ...cruise, train: 'tgv-lyria', ...motion })
      const now = clicks() - before
      ctx.currentTime += 2
      s.update({ ...cruise, train: 'tgv-lyria', ...motion })
      s.dispose()
      return [now, clicks() - before]
    }
    expect(await start({ speedKmh: 0, stationPhase: 'dwelling' })).toEqual([0, 1])
    expect(await start({})).toEqual([0, 0])
  })

  it.each(['USA', 'Canada', 'Switzerland'])('gates the bell and the departure call in %s', async country => {
    vi.useFakeTimers()
    const { getLastCtx } = installFakeWebAudio()
    const s = new Soundscape()
    await s.unlockAndUnmute()
    const ctx = getLastCtx()!
    const american = country !== 'Switzerland'
    const near = { ...cruise, train: 'amtrak-acela' as const, country, stationDistanceM: 4, distanceToNextStationM: 4 }
    s.update(near)
    expect(s.getTopologyDiagnostics()).toMatchObject({ bellTriggerCount: 0, chimeTriggerCount: 0 })
    s.update({ ...near, levelCrossing: true })
    expect(s.getTopologyDiagnostics().bellTriggerCount).toBe(american ? 1 : 0)
    s.update(near)
    ctx.currentTime += 10
    for (let i = 0; i < 20; i++) {
      s.update({ ...near, speedKmh: 10, stationPhase: 'braking' })
      ctx.currentTime += 0.1
      s.runLookaheadScheduler()
    }
    // One at the crossing and four within the 2 s approach plus 400 ms lookahead.
    expect(s.getTopologyDiagnostics()).toMatchObject({ bellTriggerCount: american ? 5 : 0, chimeTriggerCount: 0 })
    s.update({ ...near, speedKmh: 0, stationPhase: 'dwelling' })
    ctx.currentTime += 20
    s.runLookaheadScheduler()
    expect(s.getTopologyDiagnostics().bellTriggerCount).toBe(american ? 5 : 0)
    s.playDepartureCall()
    ctx.currentTime += 3.4
    s.playDoorsClose()
    s.update({ ...near, speedKmh: 4, stationPhase: 'departing' })
    expect(s.getTopologyDiagnostics()).toMatchObject({ bellTriggerCount: american ? 6 : 0, chimeTriggerCount: 1 })
    s.dispose()
  })
})
