import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import * as sections from '../../world/openStations'
import * as network from '../../world/GlobalRailNetwork'
import * as map from '../../ui/worldMapData'
import * as spline from '../../world/WorldSpline'
import * as boston from '../../world/boston/BostonService'
import * as route from '../../world/boston/portland/route'
import * as geometry from '../../world/boston/portland/geometry'
import * as lines from '../../generated/lines'
import * as davis from '../../world/polar/davisDesign'
import * as scape from '../../world/legScape'
// @ts-expect-error plain .mjs module without types
import { GROUND_FILE, gameHeights, judgeHeights } from '../../../scripts/lib/legHeights.mjs'

it('lays the rail of every open leg at its real height', async () => {
  await scape.loadScapes()
  const legs: { id: string; rows: { rail: number }[] }[] = gameHeights([sections, network, map, spline, boston, route, geometry, lines, scape, davis])
  const ground = JSON.parse(readFileSync(GROUND_FILE, 'utf8'))
  const faults = (list: typeof legs) => judgeHeights(list, ground).filter((r: { fault: string | null }) => r.fault).map((r: { id: string; fault: string }) => `${r.id}: ${r.fault}`)
  expect(faults(legs)).toEqual([])
  // The line as it was up to v2.4.305: level from Boston to Portland.
  const level = legs.filter(({ id }) => id.startsWith('boston-south')).map(({ id, rows }) => ({ id, rows: rows.map(row => ({ ...row, rail: 9.5 })) }))
  expect(faults(level)).toEqual(['boston-south – portland-me: the rail does not follow the real ground'])
}, 180_000)
