import { afterEach, describe, expect, it, vi } from 'vitest'
import { runPipelineWarmup, type WarmupBatch, type WarmupTick } from '../core/pipelineWarmup'

const steady = (name: string, items: number, stepMs: number): WarmupBatch => ({
  name,
  compile: async (onItem) => {
    for (let i = 1; i <= items; i++) {
      await new Promise((r) => setTimeout(r, stepMs))
      onItem(i, items)
    }
  }
})

describe('runPipelineWarmup', () => {
  afterEach(() => vi.useRealTimers())

  it('logs a batch that makes no progress for the stall time and moves on to the next batch', async () => {
    vi.useFakeTimers()
    const hung: WarmupBatch = {
      name: 'WorldStreamer',
      compile: (onItem) => {
        onItem(1, 3)
        return new Promise(() => {})
      }
    }
    const stalls: string[] = []
    const run = runPipelineWarmup([hung, steady('TrainConsist', 2, 100)], {
      stallMs: 10_000,
      now: () => Date.now(),
      onStall: (r) => stalls.push(`${r.name} ${r.items}/${r.total}`)
    })
    await vi.advanceTimersByTimeAsync(9_999)
    expect(stalls).toEqual([])
    await vi.advanceTimersByTimeAsync(1 + 200)
    const records = await run
    expect(stalls).toEqual(['WorldStreamer 1/3'])
    expect(records.map((r) => [r.name, r.stalled, r.items])).toEqual([
      ['WorldStreamer', true, 1],
      ['TrainConsist', false, 2]
    ])
  })

  it('does not time out a long batch that keeps finishing items', async () => {
    vi.useFakeTimers()
    const run = runPipelineWarmup([steady('StationManager', 30, 900)], { stallMs: 1_000, now: () => Date.now() })
    await vi.advanceTimersByTimeAsync(30 * 900)
    const [rec] = await run
    expect(rec.stalled).toBe(false)
    expect(rec.items).toBe(30)
    expect(rec.ms).toBe(27_000)
    expect(rec.slowestItemMs).toBe(900)
  })

  it('reports running done / total across batches and keeps going after a failed batch', async () => {
    const ticks: WarmupTick[] = []
    const broken: WarmupBatch = { name: 'Broken', compile: () => Promise.reject(new Error('device lost')) }
    const records = await runPipelineWarmup([steady('A', 2, 0), broken, steady('B', 3, 0)], { onTick: (t) => ticks.push(t) })
    expect(records[1].error).toBe('device lost')
    expect(records[1].stalled).toBe(false)
    const last = ticks[ticks.length - 1]
    expect([last.done, last.total, last.batch, last.index, last.count]).toEqual([5, 5, 'B', 2, 3])
  })
})

describe('compileAgainstTarget', () => {
  it('binds the pass target only while compileAsync collects, and queued items restore the previous target', async () => {
    const { compileAgainstTarget } = await import('../core/bootPipelineWarmup')
    const passTarget = { name: 'pass' }
    let bound: unknown = null
    let duringCollect: unknown = 'unset'
    const queue: { precompilationState: { outputRenderTarget: unknown } }[] = []
    class FakeRenderer {
      _compilationPromises: typeof queue | null = null
      getRenderTarget = () => bound
      setRenderTarget = (t: unknown) => {
        bound = t
      }
      getMRT = () => null
      setMRT = () => {}
      _createObjectPipeline() {
        this._compilationPromises?.push({ precompilationState: { outputRenderTarget: bound } })
      }
      compileAsync() {
        this._compilationPromises = queue
        duringCollect = bound
        this._createObjectPipeline()
        this._compilationPromises = null
        return Promise.resolve()
      }
    }
    const r = new FakeRenderer()
    const original = r._createObjectPipeline
    await compileAgainstTarget(r as never, {} as never, {} as never, {} as never, passTarget as never, null)
    expect(duringCollect).toBe(passTarget)
    expect(queue[0].precompilationState.outputRenderTarget).toBe(null)
    expect(bound).toBe(null)
    expect(r._createObjectPipeline).toBe(original)
    expect(Object.prototype.hasOwnProperty.call(r, '_createObjectPipeline')).toBe(false)
  })
})
