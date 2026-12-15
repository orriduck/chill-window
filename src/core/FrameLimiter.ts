export const TARGET_FPS = 45

// Subtracting exactly one interval per rendered frame keeps the cadence drift-free;
// on a 60 Hz screen it renders 3 of every 4 vsyncs (33.3/16.7/16.7 ms).
export class FrameLimiter {
  private intervalMs: number
  private lastTickMs: number | null = null
  private budgetMs = 0

  constructor(
    fps: number | null = TARGET_FPS,
    private readonly toleranceMs = 1.5
  ) {
    this.intervalMs = fps ? 1000 / fps : 0
  }

  setTargetFps(fps: number | null): void {
    this.intervalMs = fps ? 1000 / fps : 0
    this.reset()
  }

  get targetFps(): number | null {
    return this.intervalMs > 0 ? 1000 / this.intervalMs : null
  }

  reset(): void {
    this.lastTickMs = null
    this.budgetMs = 0
  }

  shouldRender(nowMs: number): boolean {
    if (this.lastTickMs === null || this.intervalMs <= 0) {
      this.lastTickMs = nowMs
      return true
    }
    this.budgetMs += Math.max(0, nowMs - this.lastTickMs)
    this.lastTickMs = nowMs
    if (this.budgetMs + this.toleranceMs < this.intervalMs) return false
    this.budgetMs -= this.intervalMs
    if (this.budgetMs > this.intervalMs) this.budgetMs = 0
    return true
  }
}
