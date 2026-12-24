import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { MEASURED_LINES } from '../generated/lines'

it.each([
  ['penn-new-haven', 120_774, [11_563, 101_798]],
  ['new-haven-providence', 182_019, [55_869, 83_539]]
] as const)('keeps the mapped bridge and bank positions in survey metres on %s', async (id, length, spans) => {
  const line = MEASURED_LINES.find((candidate) => candidate.id === id)!
  expect(JSON.parse(readFileSync(`tools/station-refs/lines/${id}.json`, 'utf8')).lengthM).toBe(length)
  const { startM, stepM, offsets, cover, lakes } = await line.loadScape!()
  const bytes = atob(cover)
  for (const past of spans) {
    expect(line.profile!.bridges.some(([a, b]) => past >= a && past <= b)).toBe(true)
    expect(lakes.some(([a, b]) => past >= a && past <= b)).toBe(true)
    const row = Math.round((past - startM) / stepM)
    for (const side of [0, 1]) {
      const column = offsets.indexOf(90)
      expect(column).toBeGreaterThanOrEqual(0)
      expect(bytes.charCodeAt((row * 2 + side) * offsets.length + column) & 32).toBe(32)
    }
  }
})
