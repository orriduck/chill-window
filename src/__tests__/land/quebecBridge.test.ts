import { expect, it } from 'vitest'
import { getGlobalStationById } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { riverSpot } from '../../world/rivers'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'

it('keeps the St Lawrence level under the Québec Bridge and along both sides of the span', async () => {
  await loadScapes()
  const s = getGlobalStationById('saint-georges-qc').stationDistanceM + 95_025
  const spline = new WorldSpline(s), surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(s)
  const deck = spline.sampleLocal(s).worldPos.y
  for (const side of [-650, -350, -150, 0, 150, 350, 650]) {
    const spot = riverSpot(s, side)!
    expect(spot.out).toBeLessThan(-250)
    const water = surface.riverY(spot.river, spot.i + spot.t, spot.baseS)
    expect(deck - water).toBeCloseTo(47.8, 0)
  }
}, 30_000)

it('keeps both waterfront approaches to Boulevard Champlain out of the St Lawrence', async () => {
  await loadScapes()
  const start = getGlobalStationById('saint-georges-qc').stationDistanceM
  for (const [past, right] of [[95_406, -104], [95_401, 112]]) {
    const shore = riverSpot(start + past, right)
    expect(shore?.out ?? Infinity).toBeGreaterThan(0)
  }
})
