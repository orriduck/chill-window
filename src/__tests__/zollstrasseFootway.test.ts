import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { newAcc, type StationKitData } from '../world/stations/StationKitGeometry'
// @ts-expect-error Offline ESM station pack compiler
import { addFootway } from '../../tools/station-packs/footway.mjs'

const kit: StationKitData = JSON.parse(readFileSync('public/stations/zurich-hb.json', 'utf8'))
const survey = JSON.parse(readFileSync('docs/landscape/stations/footways/zurich-hb.json', 'utf8'))
const grade = (x: number, z: number) => 0.005 * z - 0.002 * x + 0.04

function apron(withLane = false) {
  const acc = newAcc()
  function vertex(x: number, z: number, code: number) {
    acc.pos.push(x, grade(x, z), z)
    acc.nrm.push(0, 1, 0)
    acc.tint.push(0, 0, 0, code / 255)
    acc.span.push(0, 0)
  }
  for (const [x, z] of [[50, -530], [50, -440], [75, -440], [75, -530]]) vertex(x, z, 3)
  acc.idx.push(0, 1, 2, 0, 2, 3)
  if (withLane) {
    for (const [x, z] of [[58, -510], [58, -505], [60, -505]]) vertex(x, z, 18)
    acc.idx.push(4, 5, 6)
  }
  return acc
}

it('follows the sloping apron along the 75 m Zollstrasse walk and retains the underlying faces', () => {
  const acc = apron()
  expect(addFootway(survey, kit, acc, [], () => false)).toBe(true)
  expect(acc.idx.slice(0, 6)).toEqual([0, 1, 2, 0, 2, 3])
  expect(acc.idx).toHaveLength(6 + 106 * 3)
  const offsets = new Set<number>(), along = new Set<number>()
  for (let i = 12; i < acc.pos.length; i += 3) {
    along.add(acc.pos[i + 2])
    offsets.add(Math.round(1000 * (acc.pos[i + 1] - grade(acc.pos[i], acc.pos[i + 2]))))
  }
  expect([Math.min(...along), Math.max(...along)]).toEqual([-522, -447])
  expect(offsets).toEqual(new Set([-30, 45, 60]))
})

it('rejects ambiguous sections, lost support and rail or road conflicts without partial faces', () => {
  const acc = apron()
  const before = structuredClone(acc)
  const rails = [...kit.rails!, [-5180, 580, -4800, 580]]
  expect(addFootway(survey, { ...kit, rails }, acc, [], () => false)).toBe(false)
  expect(addFootway(survey, kit, acc, [], () => true)).toBe(false)
  expect(addFootway({ ...survey, profile: undefined }, kit, acc, [], () => false)).toBe(false)
  expect(addFootway({ ...survey, laneCode: 18 }, kit, acc, [], () => false)).toBe(false)
  const sections = [...survey.sections, [-445, 60, 63, 76]]
  expect(addFootway({ ...survey, sections }, kit, acc, [], () => false)).toBe(false)
  expect(acc).toEqual(before)
  const road = apron(true)
  expect(addFootway(survey, kit, road, [], () => false)).toBe(false)
  expect(road).toEqual(apron(true))
})
