import { describe, expect, it, vi } from 'vitest'
import { onMissingCode } from '../../core/appVersion'

function missing(riding: boolean, lastReload?: number) {
  const saved = new Map(lastReload === undefined ? [] : [['cw-chunk-reload', String(lastReload)]])
  const reload = vi.fn()
  const preventDefault = vi.fn()
  onMissingCode({ preventDefault }, {
    riding, reload, now: 1_000_000,
    storage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => void saved.set(key, value) }
  })
  return { reload, preventDefault }
}

describe('a menu click after a new version', () => {
  it('never reloads the page during a ride', () => {
    const { reload, preventDefault } = missing(true)
    expect(reload).not.toHaveBeenCalled()
    expect(preventDefault).not.toHaveBeenCalled()
  })

  it('takes the new version once before the ride', () => {
    expect(missing(false).reload).toHaveBeenCalledOnce()
    expect(missing(false, 940_000).reload).not.toHaveBeenCalled()
  })
})
