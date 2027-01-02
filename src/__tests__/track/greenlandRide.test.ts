import { expect, it } from 'vitest'
import { GLOBAL_LEGS, GLOBAL_STATIONS, routeS, sceneryRate, sceneryS } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { evaluateElevation } from '../../world/WorldSpline'

const legs = GLOBAL_LEGS.filter(l => GLOBAL_STATIONS[l.fromStationIndex].country === 'Greenland'
  && GLOBAL_STATIONS[l.toStationIndex].country === 'Greenland')

it('restores a saved ride to the same position throughout the Greenland detour', () => {
  expect(legs).toHaveLength(8)
  for (const leg of legs) {
    for (let i = 0; i <= 100; i++) {
      const s = leg.startS + leg.lengthM * i / 100
      expect(sceneryRate(s)).toBeGreaterThan(0)
      expect(routeS(sceneryS(s))).toBeCloseTo(s, 4)
    }
  }
})

it('keeps the platform level across the first metres of every Greenland departure', async () => {
  await loadScapes()
  for (const { startS, fromStationId } of legs) {
    for (const d of [1, 4, 5, 100]) {
      expect(evaluateElevation(startS + d), fromStationId).toBeCloseTo(evaluateElevation(startS - d), 3)
    }
  }
})
