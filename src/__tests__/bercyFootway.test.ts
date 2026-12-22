import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { buildRoads, newAcc, type KitPlacer, type StationKitData } from '../world/stations/StationKitGeometry'
// @ts-expect-error Offline ESM station pack compiler
import { addFootway } from '../../tools/station-packs/footway.mjs'

function fixture(id: string, lo: number, hi: number, right: number, left: number) {
  const kit: StationKitData = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
  const survey = JSON.parse(readFileSync(`docs/landscape/stations/footways/${id}.json`, 'utf8'))
  const acc = newAcc()
  const grade = (x: number, z: number) => 0.005 * z - 0.002 * x
  for (const [a, l] of [[lo, right], [hi, right], [hi, left], [lo, left]]) {
    acc.pos.push(l, grade(l, a) + 0.04, a)
    acc.nrm.push(0, 1, 0)
    acc.tint.push(0, 0, 0, 3 / 255)
    acc.span.push(0, 0)
  }
  acc.idx.push(0, 1, 2, 0, 2, 3)
  return { kit, survey, acc, grade }
}

it('replaces only inferred Bercy markings and centres each new crossing on its OSM node', () => {
  const { kit, survey, acc, grade } = fixture('paris-gare-de-lyon', 650, 770, -70, 0)
  const placer: KitPlacer = {
    fx: 0, fz: 1, lx: 1, lz: 0, track: (x, z) => [z, x],
    ground: (x, z) => ({ mid: grade(x, z), high: grade(x, z), low: grade(x, z) }),
    line: a => ({ x: 0, z: a, lx: 1, lz: 0 })
  }
  const ex = { trackMinLeft: -10, trackMaxLeft: 6, trackEndAlong: Infinity, boxes: [], rails: [], ballast: [] }
  const roads = kit.roads.filter(row => row.slice(3).some((a, i) =>
    i % 2 === 0 && a >= 6700 && a <= 7700 && row[i + 4] > -500 && row[i + 4] < 0))
  for (const _ of buildRoads({ ...kit, roads }, placer, ex, acc, 2000)) void _
  const before = structuredClone(acc)
  const zebras = () => acc.idx.filter(v => Math.round(acc.tint[4 * v + 3] * 255) === 15)
  const old = zebras()
  expect(addFootway({ ...survey, crossings: [...survey.crossings, { ...survey.crossings[0], code: 17 }] },
    kit, acc, [], () => false)).toBe(false)
  expect(acc).toEqual(before)
  expect(addFootway(survey, kit, acc, [], () => false)).toBe(true)
  const kept = zebras().filter(v => v < before.pos.length / 3)
  expect(kept.length).toBe(old.length - 5 * 6)
  expect(kept.length).toBeGreaterThan(0)
  const added = [...new Set(zebras().filter(v => v >= before.pos.length / 3))]
  expect(added).toHaveLength(16)
  for (const { centre: [a, l] } of survey.crossings) {
    const vertices = added.filter(v => Math.hypot(acc.pos[3 * v + 2] - a, acc.pos[3 * v] - l) < 6)
    expect(vertices).toHaveLength(4)
    for (const k of [0, 2])
      expect(vertices.reduce((sum, v) => sum + acc.pos[3 * v + k], 0) / 4).toBeCloseTo(k ? a : l, 5)
  }
})
