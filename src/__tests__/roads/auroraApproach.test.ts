import { expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { WorldSpline } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { roadGround } from '../../world/stations/legRoads'

it('descends gradually to the Aurora underpass on the side street beside the railway', async () => {
  await loadScapes()
  const stop = getStationStopS(getStationIndexById('galesburg'))
  const s = stop + 200_933
  const spline = new WorldSpline(s)
  const surface = new UnifiedWorldSurface(spline)
  spline.rebaseToS(s)
  surface.ensureCacheAround(s)
  const ground = roadGround(surface)
  const { toGame } = legLineAt(s, 8100)!
  // Last straight section of the mapped residential street, in survey metres.
  const height = (past: number) => {
    const p = spline.sampleLocal(stop + toGame(past))
    return ground(p.worldPos.x - p.flatLeft.x * 14, p.worldPos.z - p.flatLeft.z * 14)
  }
  const start = height(200862)
  let previous = start
  for (let past = 200864; past <= 200920; past += 2) {
    const here = height(past)
    expect(Math.abs(here - previous) / 2).toBeLessThan(0.15)
    previous = here
  }
  expect(start - previous).toBeGreaterThan(3)
})
