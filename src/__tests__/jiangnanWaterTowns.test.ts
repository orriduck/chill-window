import { afterAll, describe, expect, it } from 'vitest'
import { uniform } from 'three/tsl'
import { buildRegionShotPlan } from '../world/regions/RegionShots'
import { createAuditRig, settleAuditRig } from '../world/regions/RegionWorldAudit'
import { regionWeightOf, sampleRegionWeights } from '../world/regions/RegionSampler'
import { HOUSE_SIZES, townBridges, townCanalMask, townHouseSlots, townIsActive, townsNearS, TOWN_SLOT_M } from '../world/regions/WaterTownLayout'
import { WaterTownSystem } from '../world/regions/jiangnan/WaterTownKit'

/** docs/landscape/jiangnan/VERIFY.md section 7: water-town kit audits. */

const jiangnanS = buildRegionShotPlan('jiangnan').find((s) => s.id === 'window-left')!.routeS

describe('jiangnan water towns', () => {
  const rig = createAuditRig()
  afterAll(() => rig.dispose())

  it('builds towns only where the Jiangnan plain applies', () => {
    for (let s = jiangnanS - 600_000; s < jiangnanS + 600_000; s += TOWN_SLOT_M * 7) {
      for (const t of townsNearS(s, TOWN_SLOT_M)) {
        if (!townIsActive(t)) continue
        expect(regionWeightOf(sampleRegionWeights(t.s0, t.lat0), 'jiangnan'), t.key).toBeGreaterThan(0)
      }
    }
    const active = townsNearS(jiangnanS, 3000).filter((t) => townIsActive(t))
    expect(active.length).toBeGreaterThan(4)
  })

  it('keeps canals and houses clear of the track', () => {
    for (const t of townsNearS(jiangnanS, 3000)) {
      expect(Math.abs(t.lat0)).toBeGreaterThanOrEqual(95)
      for (const h of townHouseSlots(t)) expect(Math.abs(h.lat) - 5).toBeGreaterThan(6)
    }
    for (let ds = -2000; ds <= 2000; ds += 25) {
      for (const lat of [-30, -12, 0, 12, 30]) expect(townCanalMask(jiangnanS + ds, lat)).toBe(0)
    }
  })

  it('keeps houses out of the canals and off the footbridges', () => {
    let bridges = 0
    for (const t of townsNearS(jiangnanS, 3000)) {
      const houses = townHouseSlots(t)
      for (const h of houses) expect(townCanalMask(h.s, h.lat), t.key).toBe(0)
      for (const b of townBridges(t)) {
        bridges++
        expect(townCanalMask(b.s, b.lat)).toBe(1)
        for (const h of houses) {
          if (h.dirLat === 0 || h.row === 1) continue
          expect(Math.abs(h.s - b.s), `${t.key} bridge`).toBeGreaterThan(1.7 + HOUSE_SIZES[h.variant].w * 0.5)
        }
      }
    }
    expect(bridges).toBeGreaterThan(10)
  })

  it('stands every built house on dry ground at least 45 m from the track', () => {
    settleAuditRig(rig, jiangnanS)
    const sys = new WaterTownSystem(rig.surface, rig.spline, uniform(1))
    sys.update(jiangnanS, true)
    const houses = sys.listHouses()
    expect(houses.length).toBeGreaterThan(100)
    for (const h of houses) {
      expect(Math.abs(h.lat)).toBeGreaterThanOrEqual(45)
      const smp = rig.spline.sampleLocal(h.s)
      const x = smp.worldPos.x + smp.flatRight.x * h.lat
      const z = smp.worldPos.z + smp.flatRight.z * h.lat
      const ground = rig.surface.sampleTerrainHeight(x, z)
      expect(ground).toBeGreaterThan(0.9)
      expect(h.y - ground).toBeLessThanOrEqual(1.25)
      expect(h.y - ground).toBeGreaterThanOrEqual(-0.1)
    }
    expect(sys.getStats().nearestHouseM).toBeLessThan(600)
    sys.dispose()
  })
})
