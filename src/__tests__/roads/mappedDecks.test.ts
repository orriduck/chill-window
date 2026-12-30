import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildRingB, buildRoads, kitWater, newAcc, ringContains, type Acc, type KitExclusion, type KitPlacer, type StationKitData } from '../../world/stations/StationKitGeometry'
import { layOnDecks, mappedDecks } from '../../world/stations/mappedDecks'
// @ts-expect-error Offline ESM bake step
import { loadStationRoadGraph } from '../../../tools/station-packs/bakeGlb.mjs'

const ground = { low: 0, mid: 0, high: 0 }
const placer: KitPlacer = { fx: 0, fz: -1, lx: -1, lz: 0, track: () => [0, 5_000], ground: () => ground, line: (along) => ({ x: 0, z: -along, lx: -1, lz: 0 }) }
const ex: KitExclusion = { trackMinLeft: 0, trackMaxLeft: 0, trackEndAlong: Infinity, boxes: [], rails: [], ballast: [] }
const drain = (it: Generator<void>) => { while (!it.next().done) { /* run to the end */ } }
const kitOf = (id: string): StationKitData => JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))

it('keeps a surveyed bridge approach at its original chainage after a mapped slab splits the road', () => {
  const kit = { ...kitOf('quebec-city'), decks: [[200, -60, 600, -60, 600, 60, 200, 60]] }
  const road = { pts: [[0, 0], [100, 0]] as [number, number][], bands: [{ half: 4 }], isBridge: true, heightAt: (s: number) => 10 + 0.04 * s }
  const decks = mappedDecks(kit, placer, [road]), parts = layOnDecks(decks, [road], placer)
  const exit = parts.find(p => p.pts[0][0] > 59 && p.pts.at(-1)![0] === 100)!
  expect(exit).toBeDefined()
  expect(exit.heightAt!(100 - exit.pts[0][0])).toBeCloseTo(14, 3)
  expect(exit.heightAt!(0)).toBeCloseTo(decks[0].y(...exit.pts[0]), 3)
})

/** Heights of all level surfaces over a map point. */
function surfaces(acc: Acc, a: number, l: number): number[] {
  const x = -l, z = -a, found: number[] = []
  for (let i = 0; i < acc.idx.length; i += 3) {
    const [p, q, r] = [0, 1, 2].map((k) => acc.pos.slice(acc.idx[i + k] * 3, acc.idx[i + k] * 3 + 3))
    if (Math.min(p[0], q[0], r[0]) > x || Math.max(p[0], q[0], r[0]) < x || Math.min(p[2], q[2], r[2]) > z || Math.max(p[2], q[2], r[2]) < z) continue
    const area = (q[2] - r[2]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[2] - r[2])
    if (Math.abs(area) < 1e-3) continue
    const u = ((q[2] - r[2]) * (x - r[0]) + (r[0] - q[0]) * (z - r[2])) / area, v = ((r[2] - p[2]) * (x - r[0]) + (p[0] - r[0]) * (z - r[2])) / area
    if (u >= 0 && v >= 0 && u + v <= 1) found.push(u * p[1] + v * q[1] + (1 - u - v) * r[1])
  }
  return found
}

describe.each(['boston-south', 'salzburg-hbf', 'new-haven-union'])('wide bridges at %s', (id) => {
  const kit = kitOf(id), streets = newAcc(), graph = id === 'boston-south' ? undefined : loadStationRoadGraph(id)
  drain(buildRoads(kit, placer, ex, streets, 2_600, { roadGraph: graph, omitCorridorRoads: true }))

  it('covers the mapped deck over the water without a hole or a step', () => {
    const water = kitWater(kit)
    for (const row of kit.decks!) {
      const ring = Array.from({ length: row.length / 2 }, (_, i): [number, number] => [row[i * 2] / 10, row[i * 2 + 1] / 10])
      const tops: [number, number, number][] = []
      const [a0, a1, l0, l1] = [Math.min(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[0])), Math.min(...ring.map((p) => p[1])), Math.max(...ring.map((p) => p[1]))]
      for (let a = a0; a <= a1; a += 5) for (let l = l0; l <= l1; l += 5) {
        if (![[-3, -3], [3, -3], [3, 3], [-3, 3]].every(([u, v]) => ringContains(ring, a + u, l + v)) || !water.contains(a, l)) continue
        const over = surfaces(streets, a, l)
        expect(over.length, `${a.toFixed()}, ${l.toFixed()} is open water`).toBeGreaterThan(0)
        tops.push([a, l, Math.max(...over)])
      }
      expect(tops.length).toBeGreaterThan(3)
      for (const [a, l, y] of tops) for (const [b, m, w] of tops) if (Math.hypot(a - b, l - m) < 5.1) expect(Math.abs(y - w), `step at ${a.toFixed()}, ${l.toFixed()}`).toBeLessThan(0.6)
    }
  })
})

it('meets the streets of Salzburg at both ends of the bridge over the Glan', () => {
  const streets = newAcc()
  drain(buildRoads(kitOf('salzburg-hbf'), placer, ex, streets, 2_600, { roadGraph: loadStationRoadGraph('salzburg-hbf'), omitCorridorRoads: true }))
  for (const [a, l] of [[-81, 1475], [-101.5, 1457.2]]) expect(Math.max(...surfaces(streets, a, l))).toBeLessThan(0.6)
})

it('shows the Pearl Harbor Memorial Bridge as a cable-stayed bridge', () => {
  const kit = kitOf('new-haven-union'), streets = newAcc(), { towers, aboveM } = kit.stays!
  drain(buildRoads(kit, placer, ex, streets, 2_600, { roadGraph: loadStationRoadGraph('new-haven-union'), omitCorridorRoads: true }))
  expect(towers.length / 2).toBe(6)
  for (let i = 0; i < towers.length; i += 2) expect(Math.max(...surfaces(streets, towers[i] / 10, towers[i + 1] / 10))).toBeGreaterThan(aboveM)
})

it('draws no house that is only a wall', () => {
  const chunks = new Map<string, Acc>()
  drain(buildRingB({ ...kitOf('salzburg-hbf'), b: [[50, -101, 1469, -103, 1464, -101, 1469]] }, placer, ex, 500, chunks, []))
  expect([...chunks.values()].flatMap((acc) => acc.idx)).toEqual([])
})
