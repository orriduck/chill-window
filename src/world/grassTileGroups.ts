import * as THREE from 'three/webgpu'

/** Tiles across and along one merged block, large blocks first. The dense near tiles only use the small ones. */
const BLOCK_SHAPES: readonly GrassShape[] = [[4, 4], [4, 2], [2, 4], [4, 1], [1, 4], [2, 2], [2, 1], [1, 2]]
const MAX_BLOCK_BLADES = 90_000

/** Width along X and depth along Z, in tiles. */
export type GrassShape = readonly [number, number]

export interface GrassTile {
  ix: number
  iz: number
}

export interface GrassBlock {
  shape: GrassShape
  ix: number
  iz: number
}

export const tileKey = (ix: number, iz: number): number => ix * 2 ** 21 + iz

/** Covers the tiles of one detail level with full blocks, so no blade is added. `single` holds the tiles left alone. */
export function groupGrassTiles(tiles: readonly GrassTile[], shapes: readonly GrassShape[]): { blocks: GrassBlock[]; single: Set<number> } {
  const sorted = [...tiles].sort((a, b) => a.iz - b.iz || a.ix - b.ix)
  const single = new Set(sorted.map((t) => tileKey(t.ix, t.iz)))
  const blocks: GrassBlock[] = []
  for (const shape of shapes) {
    for (const { ix, iz } of sorted) {
      const count = shape[0] * shape[1], key = (i: number) => tileKey(ix + (i % shape[0]), iz + Math.floor(i / shape[0]))
      let full = 0
      while (full < count && single.has(key(full))) full++
      if (full < count) continue
      for (let i = 0; i < count; i++) single.delete(key(i))
      blocks.push({ shape, ix, iz })
    }
  }
  return { blocks, single }
}

/** The same blades as `shape` tiles of `tile`, in one instanced geometry around the block centre. */
export function mergedTileGeometry(tile: THREE.InstancedBufferGeometry, [w, d]: GrassShape, tileSizeM: number): THREE.InstancedBufferGeometry {
  const out = new THREE.InstancedBufferGeometry(), copies = w * d, n = tile.instanceCount
  out.index = tile.index
  for (const [name, attr] of Object.entries(tile.attributes) as [string, THREE.BufferAttribute][]) {
    if (!(attr as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) {
      out.setAttribute(name, attr)
      continue
    }
    // The WebGPU upload pads a vec3 storage attribute to four numbers, so read by its stride and write it tight.
    const stride = attr.itemSize, size = name === 'instancePosition' ? 3 : stride
    const src = attr.array as Float32Array, data = new Float32Array(n * size * copies)
    for (let c = 0; c < copies; c++) {
      const offset = [((c % w) - (w - 1) / 2) * tileSizeM, 0, (Math.floor(c / w) - (d - 1) / 2) * tileSizeM]
      for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) {
        data[(c * n + i) * size + k] = src[i * stride + k] + (name === 'instancePosition' ? offset[k] : 0)
      }
    }
    out.setAttribute(name, new THREE.StorageInstancedBufferAttribute(data, size))
  }
  out.instanceCount = n * copies
  return out
}

interface Level {
  geometry: THREE.InstancedBufferGeometry
  material: THREE.Material
  tiles: GrassTile[]
  meshes: THREE.Mesh[]
}

/** Draws neighbouring grass tiles of one detail level together. The tile meshes of the library stay untouched, on a layer that no camera draws. */
export class GrassTileGroups {
  public readonly root = new THREE.Group()
  public draws = 0
  private readonly merged = new Map<THREE.InstancedBufferGeometry, Map<GrassShape, THREE.InstancedBufferGeometry>>()
  private readonly pool = new Map<THREE.InstancedBufferGeometry, THREE.Mesh[]>()

  constructor(private readonly tileSizeM: number, private readonly hiddenLayer: number) {
    this.root.name = 'BladeGrassBlocks'
  }

  public update(meshes: readonly THREE.Mesh[], originX: number, originZ: number, isDrawn: (mesh: THREE.Mesh) => boolean): void {
    const levels = new Map<THREE.BufferGeometry, Level>(), size = this.tileSizeM
    for (const mesh of meshes) {
      mesh.layers.set(this.hiddenLayer)
      if (!isDrawn(mesh)) continue
      let level = levels.get(mesh.geometry)
      if (!level) levels.set(mesh.geometry, level = { geometry: mesh.geometry as THREE.InstancedBufferGeometry, material: mesh.material as THREE.Material, tiles: [], meshes: [] })
      level.tiles.push({ ix: Math.round((mesh.position.x + originX) / size), iz: Math.round((mesh.position.z + originZ) / size) })
      level.meshes.push(mesh)
    }
    for (const list of this.pool.values()) for (const m of list) m.visible = false
    this.draws = 0
    for (const level of levels.values()) {
      const shapes = BLOCK_SHAPES.filter(([w, d]) => level.geometry.instanceCount * w * d <= MAX_BLOCK_BLADES)
      const { blocks, single } = groupGrassTiles(level.tiles, shapes)
      level.meshes.forEach((m, i) => single.has(tileKey(level.tiles[i].ix, level.tiles[i].iz)) && m.layers.set(0))
      this.draws += blocks.length + single.size
      for (const b of blocks) {
        const mesh = this.take(level, b.shape), [w, d] = b.shape
        mesh.position.set((b.ix + (w - 1) / 2) * size - originX, level.meshes[0].position.y, (b.iz + (d - 1) / 2) * size - originZ)
      }
    }
  }

  private take(level: Level, shape: GrassShape): THREE.Mesh {
    let sizes = this.merged.get(level.geometry)
    if (!sizes) this.merged.set(level.geometry, sizes = new Map())
    let geometry = sizes.get(shape)
    if (!geometry) sizes.set(shape, geometry = mergedTileGeometry(level.geometry, shape, this.tileSizeM))
    let list = this.pool.get(geometry)
    if (!list) this.pool.set(geometry, list = [])
    let mesh = list.find((m) => !m.visible)
    if (!mesh) {
      mesh = new THREE.Mesh(geometry, level.material)
      mesh.frustumCulled = false
      mesh.receiveShadow = level.meshes[0].receiveShadow
      mesh.castShadow = level.meshes[0].castShadow
      list.push(mesh)
      this.root.add(mesh)
    }
    mesh.visible = true
    return mesh
  }

  public dispose(): void {
    for (const sizes of this.merged.values()) for (const g of sizes.values()) g.dispose()
    this.root.removeFromParent()
  }
}
