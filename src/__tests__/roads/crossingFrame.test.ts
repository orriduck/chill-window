import { expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/galesburg-chicago-union/crossings'
import { decodeCrossings } from '../../world/crossings'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { WorldSpline } from '../../world/WorldSpline'
import { buildCrossing } from '../../world/stations/legCrossings'
import { newAcc } from '../../world/stations/StationKitGeometry'

it('keeps the streets beside a Galesburg line crossing in the same place as its train', () => {
  const crossings = decodeCrossings(CROSSINGS)
  const crossing = crossings.find(c => c.kind === 'level' && Math.abs(c.points[c.mid].past - 172_912) < 30)!
  const start = getStationStopS(getStationIndexById('galesburg'))
  const at = start + crossing.points[crossing.mid].past
  const spline = new WorldSpline(at)
  const anchor = spline.sampleLocal(at).worldPos.clone()
  const acc = newAcc()
  buildCrossing(acc, crossing, crossings, {
    anchor,
    world: (past, right) => {
      const p = spline.sampleLocal(start + past)
      return { x: p.worldPos.x - p.flatLeft.x * right, z: p.worldPos.z - p.flatLeft.z * right }
    },
    railY: past => spline.sampleLocal(start + past).worldPos.y,
    track2: () => 4.2,
    ground: () => anchor.y - 1,
    dryM: -Infinity
  })
  expect(acc.idx.length).toBeGreaterThan(0)
  expect(spline.sampleLocal(at).worldPos.distanceTo(anchor)).toBeLessThan(0.001)
})
