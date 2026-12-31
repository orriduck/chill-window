import { describe, expect, it } from 'vitest'
import { GROUND } from '../../generated/lines/zurich-sargans/ground'
import { ROADS } from '../../generated/lines/zurich-sargans/roads'
import { CROSSINGS } from '../../generated/lines/zurich-sargans/crossings'
import { groundOfLine, tracksideHeight } from '../../world/stations/trackside'
import { decodeRoads } from '../../world/stations/legRoads'

describe('zurich-sargans Walensee ground and approach repairs', () => {
  it('covers km 19.9-80.5 with Int16 swissALTI3D heights and a smooth seam at km 61.0', () => {
    const strip = groundOfLine(GROUND)
    expect(strip.startM).toBe(19900)
    expect(strip.stepM).toBe(10)
    expect(strip.unitM).toBe(0.01)
    expect(strip.startM + (strip.rows - 1) * strip.stepM).toBe(80500)

    for (const lat of [-220, -100, -42, -18, -7.5, 7.5, 18, 42, 100, 220]) {
      const a = tracksideHeight(strip, 61000, lat)
      const b = tracksideHeight(strip, 61010, lat)
      expect(Math.abs(b - a)).toBeLessThan(2.0)
    }

    // Unterterzen station forecourt (km 72.11) stays near rail level on the shore side
    expect(Math.abs(tracksideHeight(strip, 72110, 18))).toBeLessThan(1.5)
    // Murg west retaining wall (km 68.70) rises above rail on the south hillside
    expect(tracksideHeight(strip, 68700, 18)).toBeGreaterThan(10)
  })

  it('closes the km 30.458 lakeside road gap via direct chord', () => {
    const town = decodeRoads(ROADS)
    const chord = town.roads.find(
      (r) => r.cls === 6 && r.points.length === 2 && Math.abs(r.points[0][0] - 30426) < 0.5 && Math.abs(r.points[1][0] - 30445) < 0.5
    )
    expect(chord).toBeDefined()
    expect(chord?.halfM).toBeCloseTo(2.75, 2)
  })

  it('keeps vergeGrades clear of the track bed and well-formed', () => {
    expect(CROSSINGS.vergeGrades?.length).toBeGreaterThan(0)
    for (const row of CROSSINGS.vergeGrades ?? []) {
      const [flat, radius, ...triples] = row
      expect(flat).toBeGreaterThan(0)
      expect(radius).toBeGreaterThan(flat)
      expect(triples.length).toBeGreaterThanOrEqual(6)
      expect(triples.length % 3).toBe(0)
      for (let i = 0; i < triples.length; i += 3) {
        const lat = triples[i + 1]
        expect(lat <= -7.5 || lat >= 11.5).toBe(true)
      }
    }
  })
})
