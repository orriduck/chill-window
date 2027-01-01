import { BufferGeometry } from 'three/webgpu'
import { EDGE_HEDGE_CODE, EDGE_HEDGE_LEAF_CODE, RAIL_BED_CODE } from './StationKitGeometry'

/**
 * The leaf-textured material has no ground or ballast normals. An edge batch without such ground uses it
 * as a whole; a mixed batch keeps its ground and gives its hedges to a second geometry on the same vertices.
 */
export function splitHedges(name: string, geometry: BufferGeometry): { leafy: boolean; hedges?: BufferGeometry } {
  const tint = geometry.getAttribute('tint'), normal = geometry.getAttribute('normal'), index = geometry.index
  if (!name.includes('_edges_') || !tint || !normal || !index) return { leafy: false }
  const hedge: number[] = [], rest: number[] = []
  let ground = false
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2)
    const code = Math.round(tint.getW(a) * 255)
    if (code === EDGE_HEDGE_CODE || code === EDGE_HEDGE_LEAF_CODE) hedge.push(a, b, c)
    else {
      rest.push(a, b, c)
      ground ||= code === RAIL_BED_CODE || (code < 8 && Math.max(normal.getY(a), normal.getY(b), normal.getY(c)) > 0.5)
    }
  }
  if (!hedge.length || !ground) return { leafy: hedge.length > 0 }
  const hedges = new BufferGeometry()
  for (const [key, attribute] of Object.entries(geometry.attributes)) hedges.setAttribute(key, attribute)
  hedges.setIndex(hedge)
  geometry.setIndex(rest)
  geometry.boundingBox = geometry.boundingSphere = null
  return { leafy: false, hedges }
}
