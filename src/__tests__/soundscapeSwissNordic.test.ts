import { afterEach, describe, expect, it } from 'vitest'
import {
  SWISS_CHIME_FREQUENCIES,
  Soundscape,
  computeTrainSoundMix,
  type CabinFoleyKind
} from '../audio/Soundscape'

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
const origAudioContext = (globalThis as Record<string, unknown>).AudioContext

function installFakeWebAudio(): { getLastCtx: () => FakeAudioContext | null } {
  let lastCtx: FakeAudioContext | null = null
  const Ctor = function (this: unknown) {
    lastCtx = new FakeAudioContext()
    return lastCtx
  } as unknown as typeof AudioContext
  ;(globalThis as Record<string, unknown>).window = {}
  ;(globalThis as Record<string, unknown>).AudioContext = Ctor
  return { getLastCtx: () => lastCtx }
}

afterEach(() => {
  if (origWindow === undefined) {
    delete (globalThis as Record<string, unknown>).window
  } else {
    ;(globalThis as Record<string, unknown>).window = origWindow
  }
  if (origAudioContext === undefined) {
    delete (globalThis as Record<string, unknown>).AudioContext
  } else {
    ;(globalThis as Record<string, unknown>).AudioContext = origAudioContext
  }
})

describe('Swiss / Nordic High-Speed Express Cabin Soundscape', () => {
  it('sweeps traction inverter up during departing acceleration, glides regen braking down to silence at 0 km/h, and quiets on steady dwell', () => {
    const dwellStop = computeTrainSoundMix({
      speedRatio: 0,
      speedKmh: 0,
      acceleration: 0,
      weather: 'clear',
      cameraMode: 'window',
      stationPhase: 'dwelling'
    })
    expect(dwellStop.tractionGain).toBe(0)
    expect(dwellStop.brakeInverterGain).toBe(0)

    // Departing 0 -> 58 km/h smooth stepped sweep
    const dep5 = computeTrainSoundMix({
      speedRatio: 5 / 130,
      speedKmh: 5,
      acceleration: 0.72,
      weather: 'clear',
      cameraMode: 'window',
      stationPhase: 'departing'
    })
    const dep25 = computeTrainSoundMix({
      speedRatio: 25 / 130,
      speedKmh: 25,
      acceleration: 0.85,
      weather: 'clear',
      cameraMode: 'window',
      stationPhase: 'departing'
    })
    const dep58 = computeTrainSoundMix({
      speedRatio: 58 / 130,
      speedKmh: 58,
      acceleration: 0.85,
      weather: 'clear',
      cameraMode: 'window',
      stationPhase: 'departing'
    })
    expect(dep5.tractionGain).toBeGreaterThan(0)
    expect(dep25.tractionHz).toBeGreaterThan(dep5.tractionHz)
    expect(dep58.tractionHz).toBeGreaterThan(dep25.tractionHz)
    expect(dep58.tractionFifthHz).toBeCloseTo(dep58.tractionHz * 1.498, 1)
    expect(dep58.tractionOctaveHz).toBeCloseTo(dep58.tractionHz * 2.0, 1)

    // Exterior view is airier & higher gain than pressurized interior view
    const dep58Ext = computeTrainSoundMix({
      speedRatio: 58 / 130,
      speedKmh: 58,
      acceleration: 0.85,
      weather: 'clear',
      cameraMode: 'exterior',
      stationPhase: 'departing'
    })
    expect(dep58Ext.tractionGain).toBeGreaterThan(dep58.tractionGain)
    expect(dep58Ext.tractionFilterHz).toBeGreaterThan(dep58.tractionFilterHz)

    // Regenerative braking 65 -> 0 km/h descends smoothly to 0 at full stop
    const brake65 = computeTrainSoundMix({
      speedRatio: 65 / 130,
      speedKmh: 65,
      acceleration: -0.75,
      weather: 'clear',
      cameraMode: 'window',
      stationPhase: 'braking'
    })
    const brake25 = computeTrainSoundMix({
      speedRatio: 25 / 130,
      speedKmh: 25,
      acceleration: -0.65,
      weather: 'clear',
      cameraMode: 'window',
      stationPhase: 'braking'
    })
    const brake0 = computeTrainSoundMix({
      speedRatio: 0,
      speedKmh: 0,
      acceleration: -0.2,
      weather: 'clear',
      cameraMode: 'window',
      stationPhase: 'braking'
    })
    expect(brake65.brakeInverterGain).toBeGreaterThan(brake25.brakeInverterGain)
    expect(brake65.brakeHz).toBeGreaterThan(brake25.brakeHz)
    expect(brake25.brakeHz).toBeGreaterThan(brake0.brakeHz)
    expect(brake0.brakeInverterGain).toBe(0)
  })

  it('triggers authentic 3-tone Swiss / Nordic arrival (F5->A5->C6) and departure (C5->G5->E5) harmonic chimes cleanly', async () => {
    const { getLastCtx } = installFakeWebAudio()
    const s = new Soundscape()
    expect(await s.unlockAndUnmute(0.8, 0.5)).toBe(true)
    const ctx = getLastCtx()!
    const oscBefore = ctx.createdOscillators.length

    s.playStationChime('arrival')
    const afterArrival = ctx.createdOscillators.slice(oscBefore)
    // 3 tones × (fundamental + 2nd harmonic) = 6 oscillators
    expect(afterArrival).toHaveLength(6)
    const arrFundamentals = [afterArrival[0], afterArrival[2], afterArrival[4]].map((o) => o.frequency.value)
    expect(arrFundamentals).toEqual([...SWISS_CHIME_FREQUENCIES.arrival])

    const beforeDep = ctx.createdOscillators.length
    s.playStationChime('departure')
    const afterDep = ctx.createdOscillators.slice(beforeDep)
    expect(afterDep).toHaveLength(6)
    const depFundamentals = [afterDep[0], afterDep[2], afterDep[4]].map((o) => o.frequency.value)
    expect(depFundamentals).toEqual([...SWISS_CHIME_FREQUENCIES.departure])

    const diag = s.getTopologyDiagnostics()
    expect(diag.chimeTriggerCount).toBe(2)
    expect(diag.lastChimeKind).toBe('departure')
    // Headroom protection: compressor + brickwall safety limiter mounted
    expect(diag.hasCompressor).toBe(true)
    expect(diag.hasLimiter).toBe(true)
    expect(ctx.createdCompressors.length).toBe(2)
    expect(ctx.createdCompressors[1].threshold.value).toBeLessThanOrEqual(-1)

    s.dispose()
    expect(ctx.closed).toBe(true)
  })

  it('edge-detects pneumatic sliding plug-door open/close once per transition without per-frame spamming', async () => {
    installFakeWebAudio()
    const s = new Soundscape()
    await s.unlockAndUnmute()

    const baseMotion = {
      speedRatio: 0,
      speedKmh: 0,
      acceleration: 0,
      weather: 'clear' as const,
      cameraMode: 'window' as const,
      stationPhase: 'dwelling' as const
    }

    // Boot while doors are already open (doorOpenProgress = 1.0) -> seeds latch, zero false open trigger!
    s.update({ ...baseMotion, doorOpenProgress: 1.0 })
    s.update({ ...baseMotion, doorOpenProgress: 1.0 })
    expect(s.getTopologyDiagnostics().doorOpenTriggerCount).toBe(0)
    expect(s.getTopologyDiagnostics().doorCloseTriggerCount).toBe(0)

    // Doors close smoothly across 10 frames (0.95 -> 0.85 -> ... -> 0.0) -> fires close ONCE!
    for (let p = 0.95; p >= 0; p -= 0.1) {
      s.update({ ...baseMotion, doorOpenProgress: Math.max(0, p) })
    }
    expect(s.getTopologyDiagnostics().doorCloseTriggerCount).toBe(1)
    expect(s.getTopologyDiagnostics().doorOpenTriggerCount).toBe(0)

    // Staying closed across 10 more frames -> never re-fires!
    for (let i = 0; i < 10; i++) {
      s.update({ ...baseMotion, doorOpenProgress: 0 })
    }
    expect(s.getTopologyDiagnostics().doorCloseTriggerCount).toBe(1)

    // Doors open smoothly on arrival (0.05 -> 0.15 -> ... -> 1.0) -> fires open ONCE!
    for (let p = 0.05; p <= 1.01; p += 0.12) {
      s.update({ ...baseMotion, doorOpenProgress: Math.min(1, p) })
    }
    expect(s.getTopologyDiagnostics().doorOpenTriggerCount).toBe(1)
    expect(s.getTopologyDiagnostics().doorCloseTriggerCount).toBe(1)

    s.dispose()
  })

  it('provides pressurized cabin HVAC shimmer at 0 km/h, preserves interior/exterior filter split, and modulates tunnel cavity resonance', async () => {
    installFakeWebAudio()
    const s = new Soundscape()
    await s.unlockAndUnmute()

    // Stationary docked cabin (0 km/h, window) -> non-zero HVAC floor, interior presence > exterior filter
    s.update({
      speedRatio: 0,
      speedKmh: 0,
      acceleration: 0,
      weather: 'snow',
      cameraMode: 'window',
      stationPhase: 'dwelling',
      tunnelFactor: 0
    })
    const winDiag = s.getTopologyDiagnostics()
    expect(winDiag.hvacGain).toBeGreaterThan(0.02)
    expect(winDiag.interiorPresenceFilterHz).toBeGreaterThan(winDiag.exteriorFilterHz)
    expect(winDiag.hasHvacBus).toBe(true)
    expect(winDiag.hasFoleyBus).toBe(true)

    // Exterior view -> filter split reverses (exteriorFilter > interiorPresenceFilter) and HVAC turns off
    s.update({
      speedRatio: 0.6,
      speedKmh: 78,
      acceleration: 0,
      weather: 'snow',
      cameraMode: 'exterior',
      stationPhase: 'cruising',
      tunnelFactor: 0
    })
    const extDiag = s.getTopologyDiagnostics()
    expect(extDiag.hvacGain).toBe(0)
    expect(extDiag.exteriorFilterHz).toBeGreaterThan(extDiag.interiorPresenceFilterHz)

    // Tunnel entry -> triggers tunnel pressure-whoosh and non-zero cavity resonance
    s.update({
      speedRatio: 0.65,
      speedKmh: 85,
      acceleration: 0,
      weather: 'snow',
      cameraMode: 'window',
      stationPhase: 'cruising',
      tunnelFactor: 0.85
    })
    const tunDiag = s.getTopologyDiagnostics()
    expect(tunDiag.tunnelCavityGain).toBeGreaterThan(0.1)
    expect(tunDiag.tunnelWhooshCount).toBe(1)
    expect(tunDiag.clipped).toBe(false)

    s.dispose()
  })

  it('handles playInteractionFoley safely when uninitialized/muted, fires all 4 foley types when unmuted, and disposes cleanly', async () => {
    const kinds: CabinFoleyKind[] = ['shade', 'switch', 'prop', 'seat']

    // 1. Safe before AudioContext unlock (even with no Web Audio API in Node)
    const cold = new Soundscape()
    for (const k of kinds) {
      expect(() => cold.playInteractionFoley(k)).not.toThrow()
    }
    expect(cold.getTopologyDiagnostics().foleyTriggerCount).toBe(0)
    cold.dispose()

    // 2. Active when unmuted, silent when muted
    const { getLastCtx } = installFakeWebAudio()
    const s = new Soundscape()
    await s.unlockAndUnmute()
    for (const k of kinds) {
      s.playInteractionFoley(k)
    }
    expect(s.getTopologyDiagnostics().foleyTriggerCount).toBe(4)
    expect(s.getTopologyDiagnostics().lastFoleyKind).toBe('seat')

    s.setMuted(true)
    s.playInteractionFoley('switch')
    expect(s.getTopologyDiagnostics().foleyTriggerCount).toBe(4)

    s.dispose()
    expect(s.isRunning).toBe(false)
    expect(getLastCtx()!.closed).toBe(true)
    // Post-dispose calls remain completely safe
    expect(() => s.playInteractionFoley('shade')).not.toThrow()
    expect(() => s.playStationChime('arrival')).not.toThrow()
  })
})
