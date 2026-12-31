import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { areasFor } from '../../../scripts/test-areas.mjs'

describe('area test picker (scripts/test-areas.mjs)', () => {
  it('scans test groups without throwing EISDIR on fixture subdirectories', () => {
    const engineAreas = areasFor(['src/core/Engine.ts'])
    expect(engineAreas).toContain('core')

    const fixtureAreas = areasFor(['src/__tests__/track/fixtures/quebecYardFork.json'])
    expect(fixtureAreas).toContain('core')
    expect(fixtureAreas).toContain('track')
  })
})
