import { describe, expect, it } from 'vitest'
// @ts-expect-error untyped script module
import { captureSelfCheck } from '../../scripts/lib/captureCheck.mjs'

describe('shot pack self-check', () => {
  it('flags identical shot images and shots that drew too few frames', () => {
    const f = captureSelfCheck([
      { id: 'platform', png: 'data:a', frames: 90 },
      { id: 'aerial', png: 'data:a', frames: 90 },
      { id: 'horizon-0', png: 'data:b', frames: 0 },
      { id: 'seat-day', png: 'data:c', frames: 1 }
    ])
    expect(f).toEqual([
      'identical shot images: platform, aerial (frozen view)',
      'horizon-0: only 0 frames drawn while timing (at least 10)',
      'seat-day: only 1 frames drawn while timing (at least 10)'
    ])
  })
  it('passes distinct images with frames', () => {
    expect(captureSelfCheck([{ id: 'a', png: 'x', frames: 90 }, { id: 'b', png: 'y', frames: 90 }])).toEqual([])
  })
})
