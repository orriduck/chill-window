import { createHash } from 'node:crypto'

export const MIN_TIMED_FRAMES = 10

/**
 * Self-check of a shot pack: shots that saved byte-identical images (a frozen view: v2.4.39-v2.4.45 saved the first
 * shot eleven times) and shots that drew fewer than MIN_TIMED_FRAMES frames while they were timed. Each item: { id, png, frames }.
 */
export function captureSelfCheck(items) {
  const failures = []
  const byHash = new Map()
  for (const it of items) {
    if (!it.png) continue
    const h = createHash('md5').update(it.png).digest('hex')
    byHash.set(h, [...(byHash.get(h) ?? []), it.id])
  }
  for (const ids of byHash.values()) if (ids.length > 1) failures.push(`identical shot images: ${ids.join(', ')} (frozen view)`)
  for (const it of items) if (typeof it.frames === 'number' && it.frames < MIN_TIMED_FRAMES) failures.push(`${it.id}: only ${it.frames} frames drawn while timing (at least ${MIN_TIMED_FRAMES})`)
  return failures
}
