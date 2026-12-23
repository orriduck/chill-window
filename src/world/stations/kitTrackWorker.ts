import { layKitTracks, trackBuffers, type KitTrackInput } from './kitTrackLay'

const page = self as unknown as { onmessage: ((e: MessageEvent<{ id: number; input: KitTrackInput }>) => void) | null; postMessage(message: unknown, transfer?: Transferable[]): void }

page.onmessage = ({ data: { id, input } }) => {
  const steps = layKitTracks(input)
  let step = steps.next()
  while (!step.done) step = steps.next()
  page.postMessage({ id, result: step.value }, trackBuffers(step.value))
}
