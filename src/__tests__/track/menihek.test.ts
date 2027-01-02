import { expect, it } from 'vitest'
import { CM } from '../../generated/lines/emeril-junction-menihek/profile'

it('keeps the northern railway above Menihek Lakes through the approach to the halt', () => {
  // The raw northern terrain tile drops below the 484.5 m reservoir.
  const railM = CM.slice(1150).map(h => 546.5 + h / 100)
  expect(Math.min(...railM)).toBeGreaterThanOrEqual(487.5)
  expect(railM.at(-1)).toBe(489)
})
