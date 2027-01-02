import { describe, expect, it } from 'vitest'
import { computeZoomShadowPolicy, nearestInViewM } from '../../engine/RenderFoundation'

describe('shadow ranges', () => {
  it('reach the ground that the chase view shows, and leave the seat view alone', () => {
    const up = 240, back = 420, ahead = 100, fov = 42
    const pitch = Math.atan2(up, back + ahead)
    const chase = computeZoomShadowPolicy(nearestInViewM(up, pitch, fov), 'exterior')
    const train = back * Math.cos(pitch) + up * Math.sin(pitch)
    expect(chase.splitsM[0]).toBeGreaterThan(train)

    const seat = computeZoomShadowPolicy(nearestInViewM(3, 0.05, 54), 'window')
    expect(seat.splitsM).toEqual([35, 120, 300])
  })
})
