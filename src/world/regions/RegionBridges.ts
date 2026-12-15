import type { BridgeVariant, GlobalLegSpec } from '../GlobalRailNetwork'
import { REGION_REGISTRY } from './RegionRegistry'
import { dominantRegion, sampleRegionWeightsOnLeg } from './RegionSampler'

const cache = new Map<number, BridgeVariant | null>()

/**
 * Bridge variant a region imposes on a leg's viaduct, or `null` to keep the leg's own. The region that
 * dominates the middle of the viaduct decides, so one bridge never mixes two kits.
 */
export function regionBridgeVariantForLeg(leg: GlobalLegSpec): BridgeVariant | null {
  const hit = cache.get(leg.index)
  if (hit !== undefined) return hit
  const mid = (leg.viaductRangeInLeg[0] + leg.viaductRangeInLeg[1]) * 0.5
  const kit = REGION_REGISTRY[dominantRegion(sampleRegionWeightsOnLeg(leg, mid))].bridgeKit
  const variant = kit === 'box-girder' ? 'box-girder' : null
  cache.set(leg.index, variant)
  return variant
}
