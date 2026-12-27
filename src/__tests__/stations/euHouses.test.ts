import { expect, it } from 'vitest'
import { MEASURED_LINES } from '../../generated/lines'
import { decodeTowns } from '../../world/stations/LegTowns'
import { EU_HOUSES, matchEuHouse, type EuHouseSlot } from '../../world/stations/euHouseMatch'
import { yardOf } from '../../world/stations/euYards'
import { TOWN_LOOKS } from '../../world/stations/townLooks'

it.each(['zurich-sargans', 'sargans-innsbruck', 'innsbruck-salzburg'])('shows a modelled house of its own size for nearly every house beside the line %s', async (id) => {
  const line = MEASURED_LINES.find((l) => l.id === id)!, looks = line.looks!
  const near = decodeTowns(await line.towns!()).map((h, i) => ({ ...h, i })).filter((h) => Math.abs(h.lateralM) < 120 && ((h.flags! >> 2) & 7) !== 6)
  const missed = near.filter((h) => {
    const look = [...looks].reverse().find(([from]) => h.past >= from)![1], c = Math.cos(h.turn), s = Math.sin(h.turn)
    const slot = matchEuHouse({ seed: h.wingOf ?? h.i, look, flat: TOWN_LOOKS[look].flat ?? 0.2, hipped: TOWN_LOOKS[look].hipped, x: 0, z: 0, ux: c, uz: s, lengthM: h.lengthM, widthM: h.widthM, heightM: h.heightM, baseY: 0, groundY: 0, flags: h.flags! & 127, toLine: [1, 0] })
    if (!slot) return true
    const [w, d, tall] = EU_HOUSES[slot.id as keyof typeof EU_HOUSES], sides = [w * slot.sx, d * slot.sz].sort((a, b) => b - a), real = [h.lengthM, h.widthM].sort((a, b) => b - a)
    expect(Math.abs(sides[0] - real[0]) + Math.abs(sides[1] - real[1]) + Math.abs(tall * slot.sy - h.heightM)).toBeLessThan(0.01)
    return false
  })
  expect(missed.length / near.length).toBeLessThan(0.12)
})

it('keeps the hedges, cars and sheds of a yard off the street and the rails', () => {
  const taken = new Set<string>(), street = 9
  for (let seed = 0; seed < 200; seed++) {
    const house: EuHouseSlot = { id: 'tirol-house', x: 0, y: 0, z: seed * 60, turn: 0, sx: 1, sy: 1, sz: 1, seed, roofKind: 2 }
    for (const thing of yardOf(house, true, { free: (x, _z, margin) => x + margin < street, height: (x) => (x > 20 ? null : 0) }, taken)) expect(thing.x).toBeLessThan(street)
  }
  expect(taken.size).toBeGreaterThan(400)
})
