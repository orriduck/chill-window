import { expect, it } from 'vitest'
import { MEASURED_LINES } from '../../generated/lines'
import { crossingAt, crossingsOf, decodeCrossings, openingOf } from '../../world/crossings'
import { loadScapes } from '../../world/legScape'
import { buildCrossing } from '../../world/stations/legCrossings'
import { newAcc } from '../../world/stations/StationKitGeometry'
import { decodeRoads } from '../../world/stations/legRoads'

it('carries the Dan Ryan local and express lanes in both directions through the Englewood viaduct', async () => {
  const line = MEASURED_LINES.find(l => l.id === 'chicago-south-bend')!
  const streets = decodeCrossings(await line.loadCrossings!())
  for (const past of [10907, 10929, 10976, 10998]) {
    const road = streets.find(c => c.kind === 'under' && c.cls === 0 && Math.abs(c.points[c.mid].past - past) < 2)
    if (!road) throw new Error(`Missing Dan Ryan carriageway near ${past} m`)
    expect(Math.min(...road.points.map(p => p.lat))).toBeLessThan(-15)
    expect(Math.max(...road.points.map(p => p.lat))).toBeGreaterThan(18)
    for (const side of [0, 4.2]) expect(crossingAt(road, side).h).toBeLessThan(-3)
  }
})

it('keeps both Garfield carriageways open under both Chicago Line tracks', async () => {
  const line = MEASURED_LINES.find(l => l.id === 'chicago-south-bend')!
  const streets = decodeCrossings(await line.loadCrossings!())
  for (const past of [9338, 9380]) {
    const street = streets.find(c => c.kind === 'under' && Math.abs(c.points[c.mid].past - past) < 2)
    if (!street) throw new Error(`Missing street under the line near ${past} m`)
    const [start, end] = openingOf(street)
    for (const side of [0, 4.2]) {
      const at = crossingAt(street, side)
      const offset = at.past - street.points[street.mid].past
      expect(offset - street.halfM).toBeGreaterThanOrEqual(start)
      expect(offset + street.halfM).toBeLessThanOrEqual(end)
      expect(at.h).toBeLessThanOrEqual(-4.5)
    }
  }
})

it('draws each stretch of road near Garfield Boulevard only once', async () => {
  const line = MEASURED_LINES.find(l => l.id === 'chicago-south-bend')!
  const { roads } = decodeRoads(await line.roads!())
  const seen = new Set<string>()
  for (const { points, from, to } of roads) {
    if (to < 8000 || from > 11000) continue
    for (let i = 1; i < points.length; i++) {
      const ends = [points[i - 1].join(','), points[i].join(',')].sort()
      if (ends[0] === ends[1]) continue
      const segment = ends.join(' / ')
      if (seen.has(segment)) throw new Error(`Overlapping road surfaces at ${segment}`)
      seen.add(segment)
    }
  }
})

it('supports the skew Skyway ramp on both sides of the tracks without blocking the view with long walls', async () => {
  await loadScapes()
  const line = MEASURED_LINES.find(l => l.id === 'chicago-south-bend')!
  const ramp = crossingsOf(line.crossings).find(c => c.kind === 'over' && Math.abs(c.points[c.mid].past - 16155) < 2)
  if (!ramp) throw new Error('Missing Skyway ramp')
  const acc = newAcc()
  buildCrossing(acc, ramp, [ramp], {
    world: (past, lat) => ({ x: lat, z: -past }), railY: () => 0, track2: () => 4.2,
    ground: () => 0, anchor: { x: 0, y: 0, z: 0 }, dryM: -Infinity
  })
  for (const centre of [16138, 16198]) {
    const feet: number[] = []
    for (let i = 0; i < acc.pos.length; i += 3) {
      const past = -acc.pos[i + 2]
      if (acc.pos[i + 1] < 0 && Math.abs(past - centre) < 10) feet.push(past)
    }
    expect(feet.length).toBeGreaterThan(0)
    expect(Math.max(...feet) - Math.min(...feet)).toBeLessThan(4)
  }
})
