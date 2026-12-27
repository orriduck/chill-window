import { expect, it } from 'vitest'
import { applyTrackside, groundOfLine, tracksideHeight } from '../../world/stations/trackside'

it('keeps centimetre-scale height changes on a surveyed cliff instead of metre-high bands', () => {
  const bytes = new Uint8Array(16), view = new DataView(bytes.buffer)
  for (let i = 0; i < 8; i++) view.setInt16(i * 2, i < 4 ? 1601 : 1602, true)
  const strip = groundOfLine({ startM: 0, stepM: 5, offsets: [18, 40], unitsM: [0.15, 0.15], curve: 64, heightUnitM: 0.05, h: btoa(String.fromCharCode(...bytes)) })
  expect(tracksideHeight(strip, 0, 30)).toBeCloseTo(80.05, 5)
  expect(tracksideHeight(strip, 2.5, 30)).toBeCloseTo(80.075, 5)
})

it('uses each measured ground window and leaves the unmeasured land between them alone', () => {
  const data = {
    startM: 0, stepM: 5, offsets: [18, 40], unitsM: [0.15, 0.15], curve: 64,
    h: btoa(String.fromCharCode(...new Uint8Array(601 * 4).fill(20)))
  }
  const continuous = groundOfLine(data)
  const windows = groundOfLine({ ...data, windows: [[0, 1000], [2000, 3000]] })
  const height = (strip: typeof windows, past: number) => applyTrackside(strip, -1, past, 30, 0, 0, 0)
  expect(height(windows, 500)).toBeCloseTo(height(continuous, 500), 5)
  expect(height(windows, 2500)).toBeCloseTo(height(continuous, 2500), 5)
  expect(height(windows, 1500)).toBe(-1)
  expect(height(continuous, 1500)).toBeGreaterThan(3)
  const bank = groundOfLine({ ...data, windows: [[0, 1000, 0, 65]] })
  expect(height(bank, 500)).toBeCloseTo(height(continuous, 500), 5)
  expect(applyTrackside(bank, -1, 500, -30, 0, 0, 0)).toBe(-1)
  expect(applyTrackside(bank, -1, 500, 85, 0, 0, 0)).toBe(-1)
})
