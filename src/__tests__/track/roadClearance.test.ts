import { afterEach, describe, expect, it } from 'vitest'
import {
  clearRoadClearancePrefix,
  roadBlocksFence,
  roadClearanceVersion,
  setRoadClearance
} from '../../world/roadClearance'

const PREFIX = 'test-road-clearance:'

afterEach(() => {
  clearRoadClearancePrefix(PREFIX)
})

describe('roadClearance', () => {
  it('blocks trackside fences overlapping paved roads at fence height and shoulder margin', () => {
    const v0 = roadClearanceVersion()
    setRoadClearance(`${PREFIX}tile2`, [
      { ax: 0, az: 0, bx: 100, bz: 0, yA: 8.95, yB: 8.92, halfM: 3.75 }
    ])
    expect(roadClearanceVersion()).toBe(v0 + 1)

    // Directly inside the road surface at fence vertical span [8.38, 10.17] m.
    expect(roadBlocksFence(50, 0, 8.38, 10.17)).toBe(true)
    // Inside halfM (3.75) + default shoulder margin (0.6) = 4.35 m.
    expect(roadBlocksFence(50, 4.1, 8.38, 10.17)).toBe(true)
    // Clear outside the shoulder margin.
    expect(roadBlocksFence(50, 4.8, 8.38, 10.17)).toBe(false)
  })

  it('does not block ground fences underneath elevated viaducts overhead', () => {
    setRoadClearance(`${PREFIX}elevated`, [
      { ax: 0, az: 0, bx: 100, bz: 0, yA: 20.38, yB: 20.48, halfM: 7.5 }
    ])

    // Lower fence [8.38, 10.17] sits > 10 m below the viaduct deck.
    expect(roadBlocksFence(50, 0, 8.38, 10.17)).toBe(false)
    // A fence at viaduct deck height is still blocked.
    expect(roadBlocksFence(50, 0, 19.9, 21.6)).toBe(true)
  })

  it('clears tiles by prefix and bumps version only when state changes', () => {
    setRoadClearance(`${PREFIX}a`, [{ ax: 0, az: 0, bx: 20, bz: 0, yA: 9, yB: 9, halfM: 3.5 }])
    const v1 = roadClearanceVersion()
    expect(roadBlocksFence(10, 0, 8.5, 10.2)).toBe(true)

    clearRoadClearancePrefix(PREFIX)
    expect(roadClearanceVersion()).toBe(v1 + 1)
    expect(roadBlocksFence(10, 0, 8.5, 10.2)).toBe(false)

    // Clearing again when already empty is a no-op.
    clearRoadClearancePrefix(PREFIX)
    expect(roadClearanceVersion()).toBe(v1 + 1)
  })
})
