import type { CameraMode, WeatherPreset } from '../store/trainStore'

export interface TrainAudioMotion {
  speedRatio: number
  /** Physical acceleration in m/s^2 (positive = pulling, negative = braking) */
  acceleration: number
  weather: WeatherPreset
  cameraMode: CameraMode
  /** Smooth [0..1] tunnel enclosure factor for resonant tunnel acoustics */
  tunnelFactor?: number
}

export interface TrainSoundMix {
  rollingGain: number
  tractionGain: number
  brakeGain: number
  tractionHz: number
  brakeHz: number
  brakeInverterGain: number
  railInterval: number
  railGain: number
  brakePulseInterval: number
  brakePulseGain: number
  windGain: number
  cabinCutoffHz: number
}

function clamp(v: number, lo = 0, hi = 1): number {
  return Math.min(Math.max(v, lo), hi)
}

/**
 * Pure deterministic electric scenic-express acoustic mix curve.
 * Interior camera modes (`window`, `cabin`) apply warm cabin muffling via a
 * low-pass BiquadFilterNode (~780 Hz), while `exterior` and `platform` open cleanly to crisp air.
 */
export function computeTrainSoundMix(motion: TrainAudioMotion): TrainSoundMix {
  const speed = clamp(motion.speedRatio)
  const accel = clamp(motion.acceleration / 1.4, -1, 1)
  const pulling = Math.max(0, accel)
  const braking = Math.max(0, -accel)

  const tunnel = clamp(motion.tunnelFactor ?? 0)
  const isInterior = motion.cameraMode === 'window' || motion.cameraMode === 'cabin'
  const baseCutoff = isInterior ? 820 : 14500
  // Inside carved rock tunnels: deeper resonant wheel-rail roar & muffled upper harmonics!
  const cabinCutoffHz = baseCutoff * (1 - tunnel * 0.48)

  const weatherWindBase =
    (motion.weather === 'rain'
      ? 0.14
      : motion.weather === 'snow'
        ? 0.085
        : motion.weather === 'mist'
          ? 0.055
          : 0.032) * (1 - tunnel * 0.75)

  return {
    rollingGain: (0.012 + speed * 0.22) * (1 + tunnel * 0.55),
    tractionGain: pulling * (0.04 + speed * 0.18),
    brakeGain: braking * (0.028 + speed * 0.16),
    tractionHz: 46 + speed * 174 + pulling * 20,
    brakeHz: 56 + speed * 148 + braking * 18,
    brakeInverterGain: braking * (0.025 + speed * 0.075),
    railInterval: 1 / (1.0 + speed * 3.85),
    railGain: speed * 0.15,
    brakePulseInterval: 1.45 - braking * 0.55,
    brakePulseGain: braking * (0.032 + speed * 0.095),
    windGain: weatherWindBase + speed * 0.055,
    cabinCutoffHz
  }
}

/**
 * Pure native Web Audio scenic railway soundscape (zero external audio libraries).
 * Strictly muted on boot until explicitly unlocked & unmuted by user interaction.
 */
export class Soundscape {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private cabinFilter: BiquadFilterNode | null = null
  private rollingGain: GainNode | null = null
  private tractionGain: GainNode | null = null
  private brakeGain: GainNode | null = null
  private brakeInverterGain: GainNode | null = null
  private windGain: GainNode | null = null
  private tractionOsc: OscillatorNode | null = null
  private tractionHarm: OscillatorNode | null = null
  private brakeOsc: OscillatorNode | null = null
  private brakeHarm: OscillatorNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  private steadySources: AudioScheduledSourceNode[] = []

  private muted = true
  private volume = 0.72
  private running = false
  private nextRailPulseAt = 0
  private nextBrakePulseAt = 0
  private speedRatio = 0

  public get isRunning(): boolean {
    return this.running
  }

  public get isMuted(): boolean {
    return this.muted
  }

  public async unlockAndUnmute(volume = 0.72): Promise<boolean> {
    this.volume = clamp(volume)
    this.muted = false
    if (!this.running) {
      this.startGraph()
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume()
      } catch {
        return false
      }
    }
    this.applyMasterGain(0.45)
    return true
  }

  public setMuted(muted: boolean): void {
    this.muted = muted
    if (this.running) {
      this.applyMasterGain(0.28)
    }
  }

  public setMasterVolume(volume: number): void {
    this.volume = clamp(volume)
    if (this.running && !this.muted) {
      this.applyMasterGain(0.18)
    }
  }

  private applyMasterGain(timeConstant: number): void {
    if (!this.ctx || !this.masterGain) return
    const target = this.muted ? 0 : this.volume * 0.54
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, timeConstant)
  }

  private startGraph(): void {
    if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return
    if (this.running) return

    const ctx = new AudioContext()
    const master = ctx.createGain()
    master.gain.value = 0
    master.connect(ctx.destination)

    // Smooth cabin-acoustics low-pass filter (muffled warm refuge inside vs crisp air outside)
    const cabinFilter = ctx.createBiquadFilter()
    cabinFilter.type = 'lowpass'
    cabinFilter.frequency.value = 820
    cabinFilter.Q.value = 0.7
    cabinFilter.connect(master)

    this.ctx = ctx
    this.masterGain = master
    this.cabinFilter = cabinFilter
    this.noiseBuffer = this.createNoiseBuffer(ctx)

    const rollingGain = ctx.createGain()
    const tractionGain = ctx.createGain()
    const brakeGain = ctx.createGain()
    const windGain = ctx.createGain()
    rollingGain.gain.value = 0
    tractionGain.gain.value = 0
    brakeGain.gain.value = 0
    windGain.gain.value = 0

    rollingGain.connect(cabinFilter)
    tractionGain.connect(cabinFilter)
    brakeGain.connect(cabinFilter)
    windGain.connect(cabinFilter)

    this.rollingGain = rollingGain
    this.tractionGain = tractionGain
    this.brakeGain = brakeGain
    this.windGain = windGain

    // Steady noise source feeding rolling rail bed, brake friction & ambient weather wind
    const noise = ctx.createBufferSource()
    noise.buffer = this.noiseBuffer
    noise.loop = true

    const rollingLp = ctx.createBiquadFilter()
    rollingLp.type = 'lowpass'
    rollingLp.frequency.value = 230

    const brakeHp = ctx.createBiquadFilter()
    brakeHp.type = 'highpass'
    brakeHp.frequency.value = 380
    const brakeLp = ctx.createBiquadFilter()
    brakeLp.type = 'lowpass'
    brakeLp.frequency.value = 1480

    const windBp = ctx.createBiquadFilter()
    windBp.type = 'bandpass'
    windBp.frequency.value = 540
    windBp.Q.value = 0.65

    noise.connect(rollingLp).connect(rollingGain)
    noise.connect(brakeHp).connect(brakeLp).connect(brakeGain)
    noise.connect(windBp).connect(windGain)
    noise.start()
    this.steadySources.push(noise)

    // VVVF electric traction hum
    const tractionOsc = ctx.createOscillator()
    tractionOsc.type = 'sine'
    tractionOsc.frequency.value = 46
    tractionOsc.connect(tractionGain)
    tractionOsc.start()

    const tractionHarm = ctx.createOscillator()
    tractionHarm.type = 'triangle'
    tractionHarm.detune.value = 6
    tractionHarm.frequency.value = 92
    const harmGain = ctx.createGain()
    harmGain.gain.value = 0.32
    tractionHarm.connect(harmGain).connect(tractionGain)
    tractionHarm.start()

    this.tractionOsc = tractionOsc
    this.tractionHarm = tractionHarm
    this.steadySources.push(tractionOsc, tractionHarm)

    // Separate regenerative braking inverter layer
    const brakeInvGain = ctx.createGain()
    brakeInvGain.gain.value = 0
    brakeInvGain.connect(brakeGain)
    const brakeOsc = ctx.createOscillator()
    brakeOsc.type = 'triangle'
    brakeOsc.frequency.value = 56
    brakeOsc.connect(brakeInvGain)
    brakeOsc.start()

    const brakeHarm = ctx.createOscillator()
    brakeHarm.type = 'sine'
    brakeHarm.frequency.value = 112
    const brakeHarmGain = ctx.createGain()
    brakeHarmGain.gain.value = 0.2
    brakeHarm.connect(brakeHarmGain).connect(brakeInvGain)
    brakeHarm.start()

    this.brakeInverterGain = brakeInvGain
    this.brakeOsc = brakeOsc
    this.brakeHarm = brakeHarm
    this.steadySources.push(brakeOsc, brakeHarm)

    this.running = true
    this.nextRailPulseAt = ctx.currentTime + 0.5
    this.nextBrakePulseAt = ctx.currentTime + 0.5
  }

  public update(motion: TrainAudioMotion): void {
    if (!this.running || !this.ctx || this.muted) return
    const mix = computeTrainSoundMix(motion)
    const now = this.ctx.currentTime
    this.speedRatio = clamp(motion.speedRatio)

    this.cabinFilter?.frequency.setTargetAtTime(mix.cabinCutoffHz, now, 0.24)
    this.rollingGain?.gain.setTargetAtTime(mix.rollingGain, now, 0.26)
    this.tractionGain?.gain.setTargetAtTime(mix.tractionGain, now, 0.16)
    this.brakeGain?.gain.setTargetAtTime(mix.brakeGain, now, 0.12)
    this.brakeInverterGain?.gain.setTargetAtTime(mix.brakeInverterGain, now, 0.12)
    this.windGain?.gain.setTargetAtTime(mix.windGain, now, 0.35)

    this.tractionOsc?.frequency.setTargetAtTime(mix.tractionHz, now, 0.18)
    this.tractionHarm?.frequency.setTargetAtTime(mix.tractionHz * 2.02, now, 0.18)
    this.brakeOsc?.frequency.setTargetAtTime(mix.brakeHz, now, 0.16)
    this.brakeHarm?.frequency.setTargetAtTime(mix.brakeHz * 2.01, now, 0.16)

    if (this.speedRatio < 0.05) {
      this.nextRailPulseAt = now + 0.3
      this.nextBrakePulseAt = now + 0.3
      return
    }

    if (now >= this.nextRailPulseAt) {
      this.emitRailClack(mix, now)
      this.nextRailPulseAt = now + mix.railInterval
    }

    if (mix.brakePulseGain > 0.005 && now >= this.nextBrakePulseAt) {
      this.emitAirBrakeHiss(mix.brakePulseGain, now)
      this.nextBrakePulseAt = now + mix.brakePulseInterval
    }
  }

  /** Warm two-tone Nordic station arrival or departure chime */
  public playStationChime(kind: 'arrival' | 'departure' = 'arrival'): void {
    if (!this.running || !this.ctx || !this.masterGain || this.muted) return
    const notes = kind === 'arrival' ? [659.25, 880.0] : [880.0, 659.25]
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      const t = this.ctx.currentTime + idx * 0.34
      gain.gain.setValueAtTime(0.0001, t)
      gain.gain.linearRampToValueAtTime(0.15, t + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 1.05)
      osc.connect(gain).connect(this.masterGain)
      osc.start(t)
      osc.stop(t + 1.15)
    })
  }

  /** Pneumatic stop/release air-brake hiss */
  public playAirBrakeRelease(strength = 0.08): void {
    if (!this.running || !this.ctx || this.muted) return
    this.emitAirBrakeHiss(strength, this.ctx.currentTime)
  }

  private emitRailClack(mix: TrainSoundMix, time: number): void {
    if (!this.ctx || !this.cabinFilter || !this.noiseBuffer) return
    // Classic twin-axle bogie double-beat ("ba-dum")
    for (const offset of [0, 0.11]) {
      const t = time + offset
      const src = this.ctx.createBufferSource()
      src.buffer = this.noiseBuffer
      const bp = this.ctx.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 390 + this.speedRatio * 260
      bp.Q.value = 1.6
      const g = this.ctx.createGain()
      g.gain.setValueAtTime(0.001, t)
      g.gain.exponentialRampToValueAtTime(Math.max(0.002, mix.railGain * (offset === 0 ? 1 : 0.72)), t + 0.008)
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.075)
      src.connect(bp).connect(g).connect(this.cabinFilter)
      src.start(t)
      src.stop(t + 0.085)
    }
  }

  private emitAirBrakeHiss(gainVal: number, time: number): void {
    if (!this.ctx || !this.cabinFilter || !this.noiseBuffer) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const hp = this.ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 680
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 2150
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.001, time)
    g.gain.linearRampToValueAtTime(Math.max(0.002, gainVal), time + 0.04)
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.36)
    src.connect(hp).connect(lp).connect(g).connect(this.cabinFilter)
    src.start(time)
    src.stop(time + 0.4)
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 3
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let brown = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      brown = (brown + white * 0.035) / 1.035
      data[i] = brown * 0.82 + white * 0.18
    }
    return buffer
  }

  public dispose(): void {
    if (!this.running || !this.ctx) return
    const ctx = this.ctx
    for (const s of this.steadySources) {
      try {
        s.stop()
      } catch {
        // already stopped
      }
    }
    this.steadySources = []
    this.running = false
    this.ctx = null
    this.masterGain = null
    this.cabinFilter = null
    void ctx.close()
  }
}
