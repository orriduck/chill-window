import type { BufferGeometry } from 'three/webgpu'
import { EDGE_HEDGE_CODE, EDGE_HEDGE_LEAF_CODE, RAIL_BED_CODE } from './StationKitGeometry'

/** Only edge batches without ground/ballast normals can use the leaf-textured material variant. */
export function isHedgeOnlyEdgeBatch(name: string, geometry: BufferGeometry): boolean {
  if (!name.includes('_edges_')) return false
  const tint = geometry.getAttribute('tint'), normal = geometry.getAttribute('normal')
  if (!tint || !normal) return false
  let hasHedge = false
  for (let i = 0; i < tint.count; i++) {
    const code = Math.round(tint.getW(i) * 255)
    if (code === RAIL_BED_CODE || (code < 8 && normal.getY(i) > 0.5)) return false
    hasHedge ||= code === EDGE_HEDGE_CODE || code === EDGE_HEDGE_LEAF_CODE
  }
  return hasHedge
}
