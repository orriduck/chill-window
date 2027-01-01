import { beforeAll, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { evaluateCurvature } from '../../world/WorldSpline'
import { decodeRoads } from '../../world/stations/legRoads'
import { decodeCrossings } from '../../world/crossings'
import { terminusFoldForStop } from '../../world/terminus'

const station = getStationIndexById('quebec-city')
const start = terminusFoldForStop(station, getStationStopS(station))!.foldS
beforeAll(loadScapes)

it('takes both bends of the mapped shoreline near Saint-Irénée', () => {
  const at = legLineAt(start + 115_000, 0)!
  expect(evaluateCurvature(start + at.toGame(114_600))).toBeCloseTo(0.003657, 6)
  expect(evaluateCurvature(start + at.toGame(115_200))).toBeCloseTo(-0.000926, 6)
})

it('takes Avenue Royale under the Sainte-Anne viaduct beside the train', async () => {
  const { line } = legLineAt(start + 36_000, 0)!
  const roads = decodeRoads(await line.roads!()).roads
  const viaduct = decodeCrossings(line.crossings!, m => m, true).find(c => c.kind === 'over' && Math.abs(c.points[c.mid].past - 35_929) < 5)!
  expect(viaduct.points[viaduct.mid].h).toBeGreaterThan(5)
  expect(roads.some(r => r.cls === 4 && r.from < 35_980 && r.to > 35_980 && r.points.some(([a, l]) => Math.abs(a - 35_980) < 80 && Math.abs(l + 48) < 12))).toBe(true)
})
