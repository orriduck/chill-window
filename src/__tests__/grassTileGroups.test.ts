import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { GrassTileGroups, type GrassShape, groupGrassTiles, mergedTileGeometry, tileKey } from '../world/grassTileGroups'

const SHAPES: GrassShape[] = [[4, 4], [2, 2], [2, 1], [1, 2]]
const grid = (w: number, d: number) => Array.from({ length: w * d }, (_, k) => ({ ix: (k % w) - 1, iz: Math.floor(k / w) - 1 }))

function tileGeometry(stride: 3 | 4): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3))
  const blades = [[1, 0, 2], [-3, 0, 4]].flatMap((p) => (stride === 4 ? [...p, 0] : p))
  g.setAttribute('instancePosition', new THREE.StorageInstancedBufferAttribute(new Float32Array(blades), stride))
  g.setAttribute('instanceData', new THREE.StorageInstancedBufferAttribute(new Float32Array([1, 2, 3, 4, 5, 6, 7, 8]), 4))
  g.instanceCount = 2
  return g
}

describe('grass tiles drawn in blocks', () => {
  it('covers each tile once and adds none', () => {
    const tiles = grid(7, 5).filter((t) => t.ix !== 2 || t.iz !== 0)
    const { blocks, single } = groupGrassTiles(tiles, SHAPES)
    const drawn = [...single]
    for (const b of blocks) for (let z = 0; z < b.shape[1]; z++) for (let x = 0; x < b.shape[0]; x++) drawn.push(tileKey(b.ix + x, b.iz + z))
    expect(drawn.sort()).toEqual(tiles.map((t) => tileKey(t.ix, t.iz)).sort())
    expect(blocks.length + single.size).toBeLessThan(tiles.length / 2)
  })

  it('puts the blades where the tiles have them, before and after the upload pads the positions', () => {
    for (const stride of [3, 4] as const) {
      const g = mergedTileGeometry(tileGeometry(stride), [2, 1], 16)
      expect(g.instanceCount).toBe(4)
      expect([...g.getAttribute('instancePosition').array]).toEqual([-7, 0, 2, -11, 0, 4, 9, 0, 2, 5, 0, 4])
      expect([...g.getAttribute('instanceData').array]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 1, 2, 3, 4, 5, 6, 7, 8])
    }
  })

  it('hides the tiles it merges and centres the block on them', () => {
    const groups = new GrassTileGroups(16, 31), geometry = tileGeometry(3), material = new THREE.MeshBasicNodeMaterial()
    const tiles = grid(2, 2).map((t) => {
      const m = new THREE.Mesh(geometry, material)
      m.position.set(t.ix * 16 - 160, 0, t.iz * 16)
      return m
    })
    groups.update(tiles, 160, 0, () => true)
    expect(groups.draws).toBe(1)
    expect(tiles.every((m) => m.layers.mask === (1 << 31) >>> 0)).toBe(true)
    expect(groups.root.children[0].position.toArray()).toEqual([-168, 0, -8])
    groups.update(tiles, 160, 0, (m) => m === tiles[0])
    expect(groups.root.children[0].visible).toBe(false)
    expect(tiles[0].layers.mask).toBe(1)
  })
})
