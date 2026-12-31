import { describe, expect, it } from 'vitest'
import { CROSSINGS } from '../../generated/lines/saint-georges-qc-quebec-city/crossings'
import { BED_LEFT_M, BED_RIGHT_M, decodeCrossings } from '../../world/crossings'
import { buildCrossing } from '../../world/stations/legCrossings'
import { newAcc } from '../../world/stations/StationKitGeometry'
// @ts-expect-error untyped build tool
import { clearanceStretches, clearanceSweep } from '../../../tools/station-packs/clearance.mjs'

describe('registerCrossingGeometry', () => {
  it('re-centers overbridge mid/lo/hi on the registered railway so abutments clear both tracks', () => {
    const list = decodeCrossings(CROSSINGS)
    const targets = list.filter((c) => c.kind === 'over' && c.points[c.mid].past > 104_740 && c.points[c.mid].past < 104_790)
    expect(targets.length).toBeGreaterThanOrEqual(2)
    for (const c of targets) {
      const spanMin = Math.min(c.points[c.lo].lat, c.points[c.hi].lat)
      const spanMax = Math.max(c.points[c.lo].lat, c.points[c.hi].lat)
      expect(spanMin).toBeLessThanOrEqual(-BED_LEFT_M)
      expect(spanMax).toBeGreaterThanOrEqual(BED_RIGHT_M)
      const acc = newAcc()
      buildCrossing(acc, c, list, {
        world: (p, l) => ({ x: l, z: -p }),
        railY: () => 0,
        track2: () => -4.2,
        ground: () => -0.6,
        anchor: { x: 0, y: 0, z: 0 },
        dryM: -Infinity,
      })
      const from = c.from - 60, to = c.to + 60
      const pts = (x: number) => Array.from({ length: Math.round((to - from) / 2) + 1 }, (_, i) => ({ x, y: 0, z: -(from + i * 2), d: from + i * 2 }))
      const sweep = clearanceSweep({ right: pts(0), left: pts(-4.2) })
      expect(clearanceStretches(sweep(acc))).toEqual([])
    }
  })

  it('does not register Sainte-Foy houses onto the running rail corridor (km 103.5-106.5)', async () => {
    const { TOWNS } = await import('../../generated/lines/saint-georges-qc-quebec-city/towns')
    const { registerSceneryPoint } = await import('../../world/sceneryRegistration')
    const { decodeTowns } = await import('../../world/stations/LegTowns')
    const houses = decodeTowns(TOWNS)
    const onRail = houses.filter((h) => {
      if (h.past < 103_500 || h.past > 106_500) return false
      const p = registerSceneryPoint(TOWNS.registration, h.past, h.lateralM)
      const half = Math.max(h.lengthM, h.widthM) * 0.5
      return Math.abs(p.right) - half < 1.6
    })
    expect(onRail.filter((h) => h.past > 103_900 && h.past < 104_500 && h.lateralM > 20)).toEqual([])
  })
})
