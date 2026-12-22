import { describe, expect, it } from 'vitest'
import { GLOBAL_LEGS, GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { regionBridgeVariantForLeg } from '../world/regions/RegionBridges'
import {
  listRegionBorders,
  regionGrowsSpecies,
  regionWeightOf,
  sampleRegionWeights,
  sampleRegionWeightsOnLeg
} from '../world/regions/RegionSampler'

function outsideTransect() {
  const borders = listRegionBorders().filter(b => b.to === 'jiangnan' || b.from === 'jiangnan')
  const midLeg = (id: string) => {
    const leg = GLOBAL_LEGS.find(l => GLOBAL_STATIONS[l.fromStationIndex].id === id)!
    return leg.startS + leg.lengthM * 0.5
  }
  return [
    { label: 'Alps', s: midLeg('zurich-hb') },
    { label: 'central China', s: midLeg('wuhan') },
    { label: '10 km before Jiangnan', s: borders.find(b => b.to === 'jiangnan')!.startS - 10_000 },
    { label: '10 km after Jiangnan', s: borders.find(b => b.from === 'jiangnan')!.endS + 10_000 },
    { label: 'north China', s: midLeg('jinan-west') },
    { label: 'Hokkaido', s: midLeg('asahikawa') }
  ]
}

describe('Jiangnan isolation', () => {
  it.each(outsideTransect())('does not leak Jiangnan species into $label', ({ s }) => {
    for (const lateral of [-3000, -1200, -420, -180, -60, -20, 20, 60, 180, 420, 1200, 3000]) {
      for (const offset of [-300, 0, 300]) {
        const weights = sampleRegionWeights(s + offset, lateral)
        expect(regionWeightOf(weights, 'jiangnan')).toBe(0)
        expect(regionGrowsSpecies(weights, 'weeping-willow')).toBe(false)
      }
    }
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
