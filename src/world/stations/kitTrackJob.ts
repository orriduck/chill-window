import { layKitTracks, type KitTrackInput, type KitTrackResult } from './kitTrackLay'

type Take = (result: KitTrackResult | null) => void

let worker: Worker | null | undefined
let nextId = 0
const open = new Map<number, Take>()

function shared(): Worker | null {
  if (worker !== undefined) return worker
  worker = null
  if (typeof Worker === 'undefined') return null
  try {
    const made = new Worker(new URL('./kitTrackWorker.ts', import.meta.url), { type: 'module' })
    made.onmessage = ({ data }: MessageEvent<{ id: number; result: KitTrackResult }>) => {
      open.get(data.id)?.(data.result)
      open.delete(data.id)
    }
    made.onerror = () => {
      worker = null
      for (const take of open.values()) take(null)
      open.clear()
    }
    worker = made
  } catch { /* this browser lays the tracks beside the frames */ }
  return worker
}

/** Lays the tracks of a kit in a worker and yields `true` while it waits; without a worker it does the work in steps. */
export function startKitTracks(input: KitTrackInput): () => Generator<boolean | void, KitTrackResult, void> {
  const thread = shared()
  let result: KitTrackResult | null | undefined
  if (thread) {
    const id = nextId++
    open.set(id, (r) => { result = r })
    thread.postMessage({ id, input })
  } else result = null
  return function* () {
    while (result === undefined) yield true
    return result ?? (yield* layKitTracks(input))
  }
}
