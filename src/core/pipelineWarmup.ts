export const PIPELINE_STALL_MS = 10_000

export interface WarmupBatch {
  name: string
  compile: (onItem: (loaded: number, total: number) => void) => Promise<unknown>
}

export interface WarmupBatchRecord {
  name: string
  items: number
  total: number
  ms: number
  slowestItemMs: number
  stalled: boolean
  error?: string
}

export interface WarmupTick {
  done: number
  total: number
  batch: string
  index: number
  count: number
}

export interface WarmupOptions {
  stallMs?: number
  onTick?: (tick: WarmupTick) => void
  onStall?: (record: WarmupBatchRecord) => void
  now?: () => number
}

/** Runs one batch; resolves when it finishes, fails, or reports no finished item for `stallMs` (left running). */
export function watchBatch(
  batch: WarmupBatch,
  opts: { stallMs?: number; now?: () => number; onItem?: (loaded: number, total: number) => void } = {}
): Promise<WarmupBatchRecord> {
  const { stallMs = PIPELINE_STALL_MS, now = () => performance.now(), onItem } = opts
  const start = now()
  let last = start
  const rec: WarmupBatchRecord = { name: batch.name, items: 0, total: 0, ms: 0, slowestItemMs: 0, stalled: false }
  return new Promise((resolve) => {
    let settled = false
    let timer: ReturnType<typeof setTimeout>
    const finish = (stalled: boolean, error?: unknown) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      rec.stalled = stalled
      rec.ms = now() - start
      if (error !== undefined) rec.error = String((error as Error)?.message ?? error)
      resolve(rec)
    }
    const arm = () => {
      clearTimeout(timer)
      timer = setTimeout(() => finish(true), stallMs)
    }
    arm()
    let job: Promise<unknown>
    try {
      job = batch.compile((loaded, total) => {
        if (settled) return
        const t = now()
        rec.slowestItemMs = Math.max(rec.slowestItemMs, t - last)
        last = t
        rec.items = loaded
        rec.total = total
        arm()
        onItem?.(loaded, total)
      })
    } catch (err) {
      job = Promise.reject(err)
    }
    Promise.resolve(job).then(() => finish(false), (err) => finish(false, err ?? 'compile failed'))
  })
}

/**
 * Runs the batches one after another. A batch that reports no finished item for `stallMs` is logged through
 * `onStall` and left to finish in the background while the next batch starts.
 */
export async function runPipelineWarmup(batches: readonly WarmupBatch[], opts: WarmupOptions = {}): Promise<WarmupBatchRecord[]> {
  const { onTick, onStall } = opts
  const records: WarmupBatchRecord[] = []
  let doneBefore = 0
  let totalBefore = 0
  for (let index = 0; index < batches.length; index++) {
    const batch = batches[index]
    const tick = (done: number, total: number) =>
      onTick?.({ done: doneBefore + done, total: totalBefore + total, batch: batch.name, index, count: batches.length })
    tick(0, 0)
    const rec = await watchBatch(batch, { stallMs: opts.stallMs, now: opts.now, onItem: tick })
    if (rec.stalled) onStall?.(rec)
    doneBefore += rec.items
    totalBefore += rec.total
    records.push(rec)
  }
  return records
}
