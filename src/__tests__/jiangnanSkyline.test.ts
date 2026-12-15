import { afterAll, describe, expect, it } from 'vitest'
import { uniform } from 'three/tsl'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { createAuditRig, settleAuditRig } from '../world/regions/RegionWorldAudit'
import { regionWeightOf, sampleRegionWeights } from '../world/regions/RegionSampler'
import { HubSkylineSystem, hongqiaoTowerSites } from '../world/regions/jiangnan/HubSkyline'

/** docs/landscape/jiangnan/VERIFY.md section 7: the Shanghai skyline stays near its hub and clear of the corridor. */

const hubS = getStationStopS(getStationIndexById('shanghai-hongqiao'))

describe('jiangnan hub skyline', () => {
  const rig = createAuditRig()
  afterAll(() => rig.dispose())

  it('keeps every generic tower at least 600 m from the track and inside Jiangnan', () => {
    const sites = hongqiaoTowerSites()
    expect(sites.length).toBeGreaterThan(40)
    for (const t of sites) {
      expect(Math.abs(t.lateral)).toBeGreaterThanOrEqual(600)
      expect(regionWeightOf(sampleRegionWeights(hubS + t.along), 'jiangnan')).toBeGreaterThan(0.5)
    }
  })

  it('builds near Shanghai Hongqiao and clears far from it', () => {
    settleAuditRig(rig, hubS - 1500)
    const sys = new HubSkylineSystem(rig.surface, rig.spline, uniform(1))
    sys.update(hubS - 1500)
    const near = sys.getStats()
    expect(near.built).toBe(true)
    expect(near.landmarks).toBe(4)
    expect(near.nearestTrackM).toBeGreaterThanOrEqual(600)
    settleAuditRig(rig, hubS - 60_000)
    sys.update(hubS - 60_000)
    expect(sys.getStats().built).toBe(false)
    sys.dispose()
  })
})
