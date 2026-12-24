import * as THREE from 'three/webgpu'
import { mergeStaticMeshesByMaterial } from '../../core/staticMerge'
import { SOUTH_S } from './BostonDeparture'
import { disposeChunkOwnedResources } from '../../core/disposeUtils'

// Keep the original 60 m chunks as owners. Only batch an entirely resident
// block, and restore the exact remaining sections when either edge streams out.
const BLOCK = 4
export function batchBostonCovers(chunks: ReadonlyMap<number, { group: THREE.Group, sMid: number }>, index: number) {
  const start = Math.floor(index / BLOCK) * BLOCK
  const owners: THREE.Group[] = []
  const covers: THREE.Group[] = []
  for (let i = start; i < start + BLOCK; i++) {
    const chunk = chunks.get(i)
    if (!chunk) return
    // Limit the prototype to the stream footprint measured from the Ruggles
    // window (the train runs toward decreasing S). Never change load ranges.
    const d = SOUTH_S - chunk.sMid
    if (d < 1280 || d > 5060) return
    const owner = chunk.group
    const cover = owner.children.find(o => o.name === 'NEC_Cover')
    if (!cover) continue
    if (!(cover instanceof THREE.Group) || !cover.visible || !owner.visible) return
    covers.push(cover)
    owners.push(owner)
  }
  if (covers.length < 2) return

  // Chunk origins can straddle a rebase. All chunks are translation-only
  // siblings. The cloned inputs borrow geometry while the merger bakes copies.
  const batch = new THREE.Group()
  batch.name = 'NEC_Cover_batch'
  const host = owners[0]
  for (const [i, cover] of covers.entries()) {
    const copy = cover.clone()
    copy.position.add(owners[i].position).sub(host.position)
    copy.traverse(o => { if (o instanceof THREE.Mesh) o.userData.sharedAssetGeom = true })
    batch.add(copy)
  }
  mergeStaticMeshesByMaterial(batch)
  host.add(batch)
  for (const cover of covers) cover.visible = false

  function release() {
    for (const owner of owners) owner.removeEventListener('removed', release)
    for (const cover of covers) cover.visible = true
    batch.removeFromParent()
    disposeChunkOwnedResources(batch)
  }
  for (const owner of owners) owner.addEventListener('removed', release)
}
