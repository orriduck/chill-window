import { describe, expect, it } from 'vitest'
// @ts-expect-error Offline ESM bake check
import { newTrackFaults } from '../../../tools/station-packs/trackCheck.mjs'

describe('ground of the tracks', () => {
  it('reports a fault that is not in the list', () => {
    const known = { a: [['step', 100, 5]] }
    expect(newTrackFaults('a', [['step', 104, 5]], known)).toHaveLength(0)
    expect(newTrackFaults('a', [['step', 400, 5]], known)).toHaveLength(1)
    expect(newTrackFaults('b', [['step', 100, 5]], known)).toHaveLength(1)
  })
})
