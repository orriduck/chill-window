import { createHash } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import { GLOBAL_LEGS, GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { sampleLandformWeights } from '../world/TerrainPatchField'
import { listRegionBorders, regionGrowsSpecies, regionWeightOf, sampleRegionWeights, sampleRegionWeightsOnLeg } from '../world/regions/RegionSampler'
import { regionBridgeVariantForLeg } from '../world/regions/RegionBridges'
import { createAuditRig, renderedTerrainAt, settleAuditRig } from '../world/regions/RegionWorldAudit'
import { classifyTree, snapshotInstances } from './support/vegetationRig'

/**
 * docs/landscape/jiangnan/VERIFY.md E3: outside the Jiangnan zone (region weight 0) the world is
 * exactly what it was before the pilot. The snapshot was recorded on the pre-pilot base (v2.3.3).
 */

const LATERALS = [-3000, -1200, -420, -180, -60, -20, 20, 60, 180, 420, 1200, 3000]

function midLeg(fromId: string): number {
  const leg = GLOBAL_LEGS.find((l) => GLOBAL_STATIONS[l.fromStationIndex].id === fromId)!
  return leg.startS + leg.lengthM * 0.5
}

function outsideTransect(): { label: string; s: number }[] {
  const jn = listRegionBorders().filter((b) => b.to === 'jiangnan' || b.from === 'jiangnan')
  const inbound = jn.find((b) => b.to === 'jiangnan')!
  const outbound = jn.find((b) => b.from === 'jiangnan')!
  return [
    { label: 'alps: zurich leg', s: midLeg('zurich-hb') },
    { label: 'central-china: wuhan -> jinzhai', s: midLeg('wuhan') },
    { label: 'central-china: 10 km before the Jiangnan band', s: inbound.startS - 10_000 },
    { label: 'north-china-plain: 10 km after the Jiangnan band', s: outbound.endS + 10_000 },
    { label: 'north-china-plain: jinan west -> dezhou east', s: midLeg('jinan-west') },
    { label: 'hokkaido: sapporo leg', s: midLeg('asahikawa') }
  ]
}

const round = (v: number) => Math.round(v * 1e3) / 1e3

describe('jiangnan isolation (VERIFY.md E3)', () => {
  const rig = createAuditRig()
  afterAll(() => rig.dispose())

  it.each(outsideTransect())('$label is unchanged', ({ s }) => {
    settleAuditRig(rig, s)
    const smp = rig.spline.sampleLocal(s)
    for (const lat of LATERALS) {
      const p = smp.worldPos.clone().addScaledVector(smp.flatRight, lat)
      for (const [dx, dz] of [[0, 0], [300, 0], [-300, 0], [0, 300], [0, -300]]) {
        const e = rig.surface.evaluateWorldSurface(p.x + dx, p.z + dz)
        const w = sampleRegionWeights(e.nearestS, Math.max(-220, Math.min(220, e.lateralM)))
        expect(regionWeightOf(w, 'jiangnan'), `lateral ${lat}`).toBe(0)
        expect(regionGrowsSpecies(w, 'weeping-willow'), `lateral ${lat}`).toBe(false)
      }
    }
    const terrain = LATERALS.map((lat) => round(renderedTerrainAt(rig, s, lat)))
    const landforms = LATERALS.map((lat) => Object.values(sampleLandformWeights(s, lat)).map(round))
    const trees = snapshotInstances(rig.forest.group, rig.spline, classifyTree)
      .map((p) => `${p.kind}@${Math.round(p.world.x * 10)},${Math.round(p.world.y * 10)},${Math.round(p.world.z * 10)}`)
      .sort()
    const hash = createHash('sha256').update(JSON.stringify({ terrain, landforms, trees })).digest('hex').slice(0, 16)
    expect({ trees: trees.length, terrain, hash }).toMatchSnapshot()
  })
})

describe('jiangnan weeping willows', () => {
  it('replace riparian willows only where Jiangnan has weight', () => {
    const jn = listRegionBorders().filter((b) => b.to === 'jiangnan' || b.from === 'jiangnan')
    for (const b of jn) {
      const mid = (b.startS + b.endS) * 0.5
      expect(regionGrowsSpecies(sampleRegionWeights(mid), 'weeping-willow')).toBe(true)
      const outside = b.to === 'jiangnan' ? b.startS - 50 : b.endS + 50
      expect(regionGrowsSpecies(sampleRegionWeights(outside), 'weeping-willow')).toBe(false)
    }
  })
})

describe('jiangnan box-girder viaducts', () => {
  it('replace the bridge kit only on legs whose viaduct middle lies in Jiangnan', () => {
    let swapped = 0
    for (const leg of GLOBAL_LEGS) {
      const mid = (leg.viaductRangeInLeg[0] + leg.viaductRangeInLeg[1]) * 0.5
      const inJiangnan = regionWeightOf(sampleRegionWeightsOnLeg(leg, mid), 'jiangnan') > 0.5
      const variant = regionBridgeVariantForLeg(leg)
      if (variant) swapped++
      expect(variant, `leg ${leg.index}`).toBe(inJiangnan ? 'box-girder' : null)
    }
    expect(swapped).toBeGreaterThan(0)
  })
})
