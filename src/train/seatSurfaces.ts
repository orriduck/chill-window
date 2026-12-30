import * as THREE from 'three/webgpu'
import { mergeStaticMeshesByMaterial } from '../core/staticMerge'

// A GLB can already batch multiple tiers into one mattress mesh. In that case
// resolve the tier from the actual triangle hit in the compartment's frame.
type Surface = number | ((point: THREE.Vector3) => number | undefined)
type Span = { start: number; end: number; surface: Surface }

export function tagSeat(root: THREE.Object3D, surface: Surface, match?: RegExp): void {
  root.traverse(obj => {
    if (obj instanceof THREE.Mesh && (!match || match.test(obj.name))) obj.userData.seatSurface = surface
  })
}

/** Preserve triangle ownership while still batching tables, partitions and chairs by material. */
export function mergeFurniture(root: THREE.Group): void {
  mergeStaticMeshesByMaterial(root, undefined, (merged, sources) => {
    const spans: Span[] = []
    let start = 0
    for (const mesh of sources) {
      const end = start + (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3
      const surface = mesh.userData.seatSurface
      if (surface !== undefined) spans.push({ start, end, surface })
      start = end
    }
    if (spans.length) merged.userData.seatSpans = spans
  })
}

export function seatAtHit(hit: THREE.Intersection): number | undefined {
  const data = hit.object.userData
  const face = hit.faceIndex
  const spans: Span[] | undefined = data.seatSpans
  const surface: Surface | undefined = data.seatSurface ?? (face == null ? undefined :
    spans?.find(span => face >= span.start && face < span.end)?.surface)
  const index = typeof surface === 'function' ? surface(hit.point.clone()) : surface
  if (index === undefined) return
  // A cloned lower saloon uses the same triangles after a different set of upper rooms.
  for (let obj: THREE.Object3D | null = hit.object; obj; obj = obj.parent) {
    if (obj.userData.seatOffset !== undefined) return index + obj.userData.seatOffset
  }
  return index
}
