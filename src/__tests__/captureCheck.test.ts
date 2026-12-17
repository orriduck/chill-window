import { describe, expect, it } from 'vitest'
// @ts-expect-error untyped script module
import { captureSelfCheck } from '../../scripts/lib/captureCheck.mjs'

describe('shot pack self-check', () => {
  it('flags identical shot images and shots that drew no frame', () => {
    const f = captureSelfCheck([
      { id: 'platform', png: 'data:a', frames: 90 },
      { id: 'aerial', png: 'data:a', frames: 90 },
      { id: 'horizon-0', png: 'data:b', frames: 0 }
    ])
    expect(f).toEqual(['identical shot images: platform, aerial (frozen view)', 'horizon-0: no frame drawn while timing'])
  })
  it('passes distinct images with frames', () => {
    expect(captureSelfCheck([{ id: 'a', png: 'x', frames: 90 }, { id: 'b', png: 'y', frames: 90 }])).toEqual([])
  })
})
