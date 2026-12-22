import { expect, it } from 'vitest'
import * as T from 'three/webgpu'
import { batchBostonCovers } from '../world/boston/BostonCoverBatches'
import { buildMountainTunnelSegment, createStructureMaterials } from '../world/WorldStructures'
import { WorldSpline } from '../world/WorldSpline'
import { SOUTH_S } from '../world/boston/BostonDeparture'

function drawList(scene: T.Group) {
  const vertices: string[] = []
  let calls = 0
  scene.updateMatrixWorld(true)
  scene.traverseVisible(o => {
    if (!(o instanceof T.Mesh)) return
    calls++
    const { index, attributes } = o.geometry
    const v = new T.Vector3()
    for (let i = 0; i < index!.count; i++) {
      const j = index!.getX(i)
      v.fromBufferAttribute(attributes.position, j).applyMatrix4(o.matrixWorld)
      vertices.push([o.material.id, ...v.toArray().map(x => Math.round(x * 100)), attributes.uv.getX(j), attributes.uv.getY(j)].join(','))
    }
  })
  return { calls, vertices: vertices.sort() }
}

it.each([0, 3])('preserves both lining and lamps across shifts and removal at edge %i', edge => {
  const scene = new T.Group()
  const chunks = new Map<number, { group: T.Group, sMid: number }>()
  const spline = new WorldSpline(SOUTH_S)
  spline.bostonDeparture = true
  const mats = createStructureMaterials(null, new T.MeshStandardNodeMaterial(), new T.MeshStandardNodeMaterial())
  const start = Math.floor((SOUTH_S - 3900) / 240) * 4
  const offset = new T.Vector3(96, 4, -128)
  for (let i = 0; i < 4; i++) {
    const samples = Array.from({length: 21}, (_, j) => spline.sampleLocal((start + i) * 60 + j * 3))
    const group = new T.Group()
    if (i < 2) {
      group.position.copy(offset)
      for (const s of samples) s.pos.sub(offset)
    }
    group.add(buildMountainTunnelSegment(samples, mats, null, true))
    scene.add(group)
    chunks.set(start + i, { group, sMid: (start + i) * 60 + 30 })
    if (i < 3) batchBostonCovers(chunks, start + i)
  }
  const before = drawList(scene)
  expect(before.calls).toBe(8)
  const last = chunks.get(start + 3)!
  const savedMid = last.sMid
  last.sMid = SOUTH_S - 6000
  batchBostonCovers(chunks, start + 3)
  expect(drawList(scene)).toEqual(before)
  last.sMid = savedMid
  const exiting = chunks.get(start + edge)!.group
  exiting.visible = false
  const remaining = drawList(scene)
  exiting.visible = true
  let disposed = 0
  scene.traverse(o => { if (o instanceof T.Mesh) o.geometry.addEventListener('dispose', () => disposed++) })
  batchBostonCovers(chunks, start + 3)
  expect(drawList(scene)).toEqual({ calls: 2, vertices: before.vertices })
  for (const { group } of chunks.values()) group.position.sub(offset)
  scene.position.add(offset)
  expect(drawList(scene)).toEqual({ calls: 2, vertices: before.vertices })
  scene.remove(exiting)
  expect(drawList(scene)).toEqual(remaining)
  expect(disposed).toBe(0)
})
