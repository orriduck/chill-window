import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
// @ts-expect-error Offline station compiler
import { alignDistrict } from '../../../tools/station-refs/lib/districts.mjs'

it('keeps South Station parking and footways aligned with the curb when the district moves to the terminal', () => {
  const card = JSON.parse(readFileSync('docs/landscape/stations/osm/boston-south.json', 'utf8'))
  const curb = [[-40, 12], [-30, 12]]
  card.roads.push({ cls: 'residential', local: curb })
  card.parking = [{ local: [[...curb, [-30, 25], [-40, 25]]] }]
  card.footways = [{ local: curb }]
  alignDistrict(card, { rows: [] })
  const street = card.roads.at(-1).local
  expect(card.parking[0].local[0].slice(0, 2)).toEqual(street)
  expect(card.footways[0].local).toEqual(street)
})
