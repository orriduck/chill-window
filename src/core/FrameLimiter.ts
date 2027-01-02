/** The most frames a second that the ride draws. */
export const TARGET_FPS = 60
const SLOWEST_FPS = 29
const SCREENS_HZ = [30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 180, 240]

/** Less than one refresh of a fast screen: a slow machine may not have seen yet how fast its screen is. */
const LATE = 1.2
const EARLY = 0.9
const LATE_SHARE = 0.1
/** Down after this many bad seconds of the last six: one stop of the picture is one bad second. */
const BAD_SECONDS = 4
const CALM_SECONDS = 30
const CALM_SECONDS_MAX = 600
/** The work must fit in this share of the next faster step. */
const CPU_ROOM = 0.7
const GPU_ROOM = 0.8

/** Screen refreshes per frame, fastest step first: 60, 40 and 30 frames a second at 120 Hz, 60 and 30 at 60 Hz. */
export function frameSteps(screenHz: number): number[] {
  const first = Math.max(1, Math.ceil(screenHz / (TARGET_FPS + 1))), out = [first]
  for (let n = first + 1; screenHz / n >= SLOWEST_FPS; n++) out.push(n)
  return out
}

const share = (values: number[], q: number): number => values.length ? [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * q))] : 0

/**
 * Draws one frame in every `n` refreshes of the screen, so that all frames stand equally long. `n` comes only from what this
 * machine does: the time between screen callbacks and the work of its own frames.
 */
export class FrameLimiter {
  private hz = 60
  private step = 0
  private pinned: number | null | undefined
  private lastTickMs: number | null = null
  private lastFrameMs = 0
  private gaps: number[] = []
  private otherHz = 0
  private work: number[] = []
  private gpuMs: number | null = null
  private frames = 0
  private late = 0
  private secondMs = 0
  private skipped = false
  private bad: boolean[] = []
  private calm = 0
  private calmNeeded = CALM_SECONDS
  private sinceUp = Infinity
  private shownFps = 0

  /** For tests and measuring: the fastest step up to `fps`, or every refresh with null. `undefined` gives the choice back. */
  pin(fps: number | null | undefined): void {
    this.pinned = fps
    this.reset()
  }

  /** Nothing before this moment counts: a hidden page, a loading screen. */
  reset(): void {
    this.lastTickMs = null
    this.gaps = []
    this.startSecond()
    this.bad = []
    this.calm = 0
  }

  get frameMs(): number {
    return (this.refreshes * 1000) / this.hz
  }

  /** The step in use, the rate of the screen and the frames that were drawn in the last second. */
  get state(): { stepFps: number | null; screenHz: number; realFps: number } {
    return { stepFps: this.pinned === null ? null : Math.round(1000 / this.frameMs), screenHz: this.hz, realFps: this.shownFps }
  }

  private get refreshes(): number {
    const steps = frameSteps(this.hz)
    if (this.pinned === null) return 1
    if (this.pinned !== undefined) return steps.find((n) => this.hz / n <= this.pinned! + 1) ?? steps[steps.length - 1]
    return steps[Math.min(this.step, steps.length - 1)]
  }

  shouldRender(nowMs: number): boolean {
    if (this.lastTickMs === null) {
      this.lastTickMs = this.lastFrameMs = nowMs
      return true
    }
    this.gaps.push(nowMs - this.lastTickMs)
    this.lastTickMs = nowMs
    if (this.pinned === null) return true
    return nowMs - this.lastFrameMs >= this.frameMs * EARLY
  }

  /** GPU time of one frame, where the browser gives it. */
  noteGpu(ms: number): void {
    this.gpuMs = this.gpuMs === null ? ms : this.gpuMs * 0.8 + ms * 0.2
  }

  /** After each drawn frame. `counts` is false while a place loads. */
  noteFrame(nowMs: number, workMs: number, counts: boolean): void {
    const deltaMs = nowMs - this.lastFrameMs
    this.lastFrameMs = nowMs
    if (deltaMs <= 0) return
    this.frames++
    this.secondMs += deltaMs
    this.work.push(workMs)
    if (deltaMs > this.frameMs * LATE) this.late++
    if (!counts) this.skipped = true
    if (this.secondMs < 1000) return
    this.shownFps = Math.round((this.frames * 1000) / this.secondMs)
    this.measureScreen()
    if (this.skipped) {
      this.bad = []
      this.calm = 0
    } else if (this.pinned === undefined) this.judgeSecond()
    this.startSecond()
  }

  private startSecond(): void {
    this.frames = this.late = this.secondMs = 0
    this.skipped = false
    this.work = []
  }

  private measureScreen(): void {
    // The callbacks come up to 1 ms early or late, so one short gap says little: take the mean of all single refreshes.
    const shortest = share(this.gaps.filter((ms) => ms > 2), 0.1), single = this.gaps.filter((ms) => ms > shortest * 0.8 && ms < shortest * 1.4)
    const gap = single.length < 5 ? 0 : single.reduce((a, b) => a + b, 0) / single.length
    this.gaps = []
    const near = SCREENS_HZ.reduce((a, b) => (Math.abs(gap * b - 1000) < Math.abs(gap * a - 1000) ? b : a))
    const hz = Math.abs(gap * near - 1000) < 60 ? near : 0
    // Long gaps mean a slow screen only if this machine had nothing to do in them.
    const idle = this.gpuMs !== null && Math.max(share(this.work, 0.5), this.gpuMs) < 500 / this.hz
    if (!hz || hz === this.hz || (hz < this.hz && !idle)) {
      this.otherHz = 0
      return
    }
    if (this.otherHz !== hz) {
      this.otherHz = hz
      return
    }
    const fps = 1000 / this.frameMs, steps = frameSteps(hz), same = steps.findIndex((n) => hz / n <= fps + 1)
    // The step was chosen for a slower screen than this one: choose again from the top.
    this.step = hz > this.hz ? 0 : same < 0 ? steps.length - 1 : same
    this.hz = hz
    this.otherHz = 0
    this.bad = []
    this.calm = 0
  }

  private judgeSecond(): void {
    const steps = frameSteps(this.hz), bad = this.late > this.frames * LATE_SHARE
    this.sinceUp++
    this.bad = [...this.bad.slice(-5), bad]
    if (this.step < steps.length - 1 && this.bad.filter(Boolean).length >= BAD_SECONDS) {
      // A faster step that did not last is tried again only after twice the time.
      if (this.sinceUp < CALM_SECONDS * 2) this.calmNeeded = Math.min(CALM_SECONDS_MAX, this.calmNeeded * 2)
      this.step++
      this.bad = []
      this.calm = 0
      return
    }
    const nextMs = this.step > 0 ? (steps[this.step - 1] * 1000) / this.hz : 0
    const room = !bad && share(this.work, 0.95) < nextMs * CPU_ROOM && (this.gpuMs ?? 0) < nextMs * GPU_ROOM
    this.calm = room ? this.calm + 1 : 0
    if (this.step === 0 || this.calm < this.calmNeeded) return
    this.step--
    this.sinceUp = 0
    this.bad = []
    this.calm = 0
  }
}
