import type { TrainModelId } from '../rolling-stock/TrainModelSpec'
import type { TrainAudioMotion } from './Soundscape'

type Call = 'arrival' | 'departure'

// Nathan K5LA nominal pitches, 0/3/5/8/12 semitones. EN 15153-2 §5.2.1
// low/high pair, about ten semitones. Brief station calls are artistic timings.
// https://www.vibrationdata.com/Newsletters/June2003_NL.pdf#page=7
// https://preview.sist.si/sist-preview/60709/5c9b4872fa8b453ba8a76e30561c4610/SIST-EN-15153-2-2020.pdf#page=9
// https://www.youtube.com/watch?v=AbsHd2xqEaU
const K5LA = [311, 370, 415, 494, 622]
const EUROPE = [370, 660]
const northAmerican = (country?: string) => country === 'USA' || country === 'Canada'

// Original PA cues. A single US ping, a Canadian fourth, a three-tone
// European cue. The references establish the setting, not operator melodies.
// https://community.sbb.ch/en/d/13457-wie-kommen-die-ansagen-der-sbb-in-den-zug
// https://www.youtube.com/watch?v=-M0kAhh2SDI
// https://www.youtube.com/watch?v=QTYSiyZA178
// Each PA has its own resonator, note spacing and ring-down. Horn valve
// timing (seconds) and octave strength are design values. The recordings
// document the use of these signals, not measured envelopes or PA pitches.
interface Voice {
  attack: number
  hold: number
  octave: number
  paHz: number[]
  gap: number
  decay: number
}
const VOICES: Record<TrainModelId, Voice> = {
  // https://www.youtube.com/watch?v=R1y4ir-lekw (Giruno at Zürich)
  'sbb-giruno-rabe501': { attack: 0.065, hold: 0.22, octave: 0.27, paHz: [554, 659, 831], gap: 0.26, decay: 1.05 },
  // https://www.youtube.com/watch?v=OadUjBkliNo (low-high-low test call)
  'amtrak-avelia-liberty': { attack: 0.04, hold: 0.16, octave: 0.19, paHz: [740, 880], gap: 0.21, decay: 0.88 },
  // https://www.youtube.com/watch?v=OuzCEoGhhLg (Acela 2173 K5LA)
  'amtrak-acela': { attack: 0.085, hold: 0.28, octave: 0.37, paHz: [660, 825], gap: 0.31, decay: 1.18 },
  // TGV family horn and on-board PA proxies for both Duplex variants.
  // https://www.youtube.com/watch?v=uQlJZrDLvJ4 and https://www.youtube.com/watch?v=2gbTONnjoDM
  'sncf-tgv-m': { attack: 0.045, hold: 0.18, octave: 0.22, paHz: [622, 831], gap: 0.23, decay: 0.93 },
  'tgv-lyria': { attack: 0.075, hold: 0.24, octave: 0.32, paHz: [587, 698, 784], gap: 0.29, decay: 1.12 },
  // Chinese low air whistle. Use the low pipe as a proxy on home territory.
  // https://m.thepaper.cn/newsDetail_forward_15455034
  'cr220j-fuxing': { attack: 0.095, hold: 0.32, octave: 0.41, paHz: [523, 784], gap: 0.34, decay: 1.23 },
  'cr400bf-fuxing': { attack: 0.055, hold: 0.20, octave: 0.24, paHz: [698, 831, 932], gap: 0.24, decay: 0.97 },
  // https://katomodels.net/soundbox/lineup/e5e6/ (horn and departure buzzer)
  'e5-shinkansen': { attack: 0.035, hold: 0.15, octave: 0.15, paHz: [784, 988], gap: 0.19, decay: 0.76 }
}
const LIBERTY = [370, 660, 370], LOW = [370], HIGH = [660]

// Graham-White 373 demo, first eight strikes, cross-checked against
// Amtrak 2159 at BWI. Match the early balance of the MBTA arrival at
// North Leominster after the exterior filter. See docs/TRACTION_AUDIO.md.
// [Hz, relative level, seconds to lose 20 dB]. Shorten the recorded room
// tails. Add quiet hum, tierce and quint from Taylor bronze ratios.
const BELL_SEC = 0.689
const BELL = [
  [389, 0.09, 0.68], [778, 0.33, 0.62], [920, 0.08, 0.29], [1171, 0.07, 0.19],
  [1274, 0.16, 0.14], [1388, 0.18, 0.13], [1547, 0.445, 0.51], [1727, 1, 0.46],
  [2391, 0.07, 0.16], [2802, 0.16, 0.21], [2844, 0.487, 0.28],
  [4050, 0.1, 0.12], [4118, 0.322, 0.18], [5485, 0.08, 0.08]
]

function clapperNoise(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.016), ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  let seed = 373
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const t = i / ctx.sampleRate
    samples[i] = (seed / 2147483648 - 1) * Math.min(t / 0.0005, 1) * Math.exp(-t / 0.0025)
  }
  return buffer
}

/** One ring per strike and one horn call per stop movement, even across speed jitter. */
export class StationSignals {
  horns = 0
  bells = 0
  chimes = 0
  lastChime: Call | null = null
  private train: TrainModelId = 'sbb-giruno-rabe501'
  private lastHorn: Call | null = null
  private hornAt = -Infinity
  private chimeAt = -Infinity
  private nextBell = -Infinity
  private bellLevel = 0
  private bellAllowed = false
  private lastMotionAt = -Infinity
  private readonly bellBus: GainNode
  private readonly clapper: AudioBuffer

  constructor(private ctx: BaseAudioContext, private outside: AudioNode, private cabin: AudioNode) {
    this.clapper = clapperNoise(ctx)
    this.bellBus = ctx.createGain()
    this.bellBus.gain.value = 0
    this.bellBus.connect(outside)
  }

  update(m: TrainAudioMotion, now: number): void {
    this.lastMotionAt = now
    this.train = m.train ?? 'sbb-giruno-rabe501'
    const speed = m.speedKmh ?? m.speedRatio * 200
    const toStop = m.distanceToNextStationM ?? Infinity
    const approach = (m.stationPhase === 'approaching' || m.stationPhase === 'braking') && toStop <= 140
    const depart = m.stationPhase === 'departing' && (m.stationDistanceM ?? Infinity) <= 140
    const moving = speed > 0.2
    const atPlatform = moving && speed <= 30 && (approach || depart)
    const equipped = this.train === 'amtrak-acela' || this.train === 'amtrak-avelia-liberty'
    const allowed = equipped && northAmerican(m.country)
    const ring = allowed && (atPlatform || (moving && m.levelCrossing === true))
    // Distant power car, with another 7 dB behind closed glass. Track the
    // view even mid-strike. Cut queued strikes and release tails on a swap.
    const level = ring ? (m.cameraMode === 'window' ? 0.048 : 0.108) : 0
    if (!allowed && this.bellAllowed) {
      this.bellBus.gain.setValueAtTime(0, now)
    } else if (level !== this.bellLevel) {
      this.bellBus.gain.setTargetAtTime(level, now, level ? 0.005 : 0.075)
    }
    const onset = level && !this.bellLevel
    this.bellAllowed = allowed
    this.bellLevel = level
    if (onset) this.scheduleBell(now)

    if (m.stationPhase === 'cruising' && toStop > 420) this.lastHorn = null
    const kind = approach ? 'arrival' : 'departure'
    if (atPlatform && kind !== this.lastHorn && now - this.hornAt > 4) {
      this.hornAt = now
      this.lastHorn = kind
      this.horns++
      const voice = VOICES[this.train]
      const pipes = northAmerican(m.country) ? (this.train === 'amtrak-avelia-liberty' ? LIBERTY : K5LA)
        : m.country === 'China' ? LOW : m.country === 'Japan' ? HIGH : EUROPE
      const chord = pipes === K5LA
      const hold = voice.hold * (chord ? 2 : 1) * (approach ? 1.12 : 0.88)
      const gap = chord ? 0.004 : hold + voice.attack + 0.045
      const level = chord ? 0.007 : 0.016
      for (let i = 0; i < pipes.length; i++) {
        const t = now + gap * i
        const hz = pipes[approach && !chord ? pipes.length - 1 - i : i]
        this.tone(this.outside, t, hz, level, voice.attack, hold, 0.28)
        this.tone(this.outside, t, hz * 2, level * voice.octave, voice.attack * 0.65, hold, 0.17)
      }
    }
    // Constant braking gives time to rest ~2d/v. The arrival event covers
    // jumps over this window. Departures use StationMotion's 2.6 s lead.
    if (approach && moving && toStop <= speed / 3.6 * 1.8) this.chime('arrival', m.country)
  }

  scheduleBell(now: number): void {
    // One 350 ms scheduler tick ahead. Never catch up missed strikes on resume.
    if (!this.bellLevel || now - this.lastMotionAt > 1.2 || this.nextBell > now + 0.4) return
    const t = Math.max(now + 0.01, this.nextBell)
    this.nextBell = t + BELL_SEC
    this.bells++
    const pan = this.ctx.createStereoPanner()
    pan.pan.value = 0.06 * Math.sin(this.bells * 2.1)
    pan.connect(this.bellBus)
    const cents = 1.8 * Math.sin(this.bells * 3.7)
    for (const [hz, weight, fall] of BELL) {
      const osc = this.ctx.createOscillator()
      osc.frequency.value = hz
      osc.detune.value = cents
      const env = this.ctx.createGain()
      const peak = weight * 0.003
      const attack = t + (hz >= 4000 ? 0.004 : 0.002)
      const end = attack + 3 * fall
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(peak, attack)
      env.gain.exponentialRampToValueAtTime(peak * 0.001, end)
      osc.connect(env).connect(pan)
      osc.start(t)
      osc.stop(end)
    }
    const hit = this.ctx.createBufferSource()
    hit.buffer = this.clapper
    const band = this.ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 3600
    band.Q.value = 0.75
    const gain = this.ctx.createGain()
    gain.gain.value = 0.012
    hit.connect(band).connect(gain).connect(pan)
    hit.start(t)
  }

  chime(kind: Call, country?: string): void {
    const now = this.ctx.currentTime
    if (this.lastChime === kind && now - this.chimeAt < 12) return
    this.lastChime = kind
    this.chimeAt = now
    this.chimes++
    const { paHz, gap, decay } = VOICES[this.train]
    const count = country === 'USA' ? 1 : country === 'Canada' ? 2 : paHz.length
    for (let i = 0; i < count; i++) {
      const index = kind === 'arrival' ? i : count - 1 - i
      const hz = country === 'Canada' && index === 1 ? paHz[0] * 4 / 3 : paHz[index]
      const t = now + i * gap
      this.tone(this.cabin, t, hz, 0.023, 0.025, 0, decay)
      this.tone(this.cabin, t, hz * 2, 0.004, 0.015, 0, 0.31)
    }
  }

  private tone(bus: AudioNode, t: number, hz: number, level: number, attack: number, hold: number, decay: number): void {
    const osc = this.ctx.createOscillator()
    const env = this.ctx.createGain()
    const end = t + attack + hold
    osc.frequency.value = hz
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(level, t + attack)
    if (hold) env.gain.linearRampToValueAtTime(level * 0.88, end)
    env.gain.exponentialRampToValueAtTime(0.00001, end + decay)
    osc.connect(env).connect(bus)
    osc.start(t)
    osc.stop(end + decay)
  }
}
