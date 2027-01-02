import * as THREE from 'three/webgpu'
import { finishSteps, type Steps } from '../../core/slicedWork'

export const DEFAULT_OVERPASS_CELL_SIZE = 16
export const OVERPASS_RAY_START_OFFSET_Y = 2.5
export const OVERPASS_RAY_LENGTH_Y = 11.5

const BARY_EPS = 1e-6
const DET_EPS = 1e-10
const CELL_OFFSET = 524_288
const CELL_STRIDE = 1_048_576
const MAX_CELLS_PER_TRIANGLE = 4096

// Stride of 10 doubles per triangle: ax, az, ay, abx, abz, aby, acx, acz, acy, invDet
const TRI_STRIDE = 10

function cellKey(cx: number, cz: number): number {
  return (cx + CELL_OFFSET) * CELL_STRIDE + (cz + CELL_OFFSET)
}

function matricesEqual(a: THREE.Matrix4, b: Float64Array): boolean {
  const e = a.elements
  for (let i = 0; i < 16; i++) {
    if (e[i] !== b[i]) return false
  }
  return true
}

interface GridParts {
  minX: number
  maxX: number
  minY: number
  maxY: number
  minZ: number
  maxZ: number
  triangleCount: number
  tris: Float64Array
  cells: Map<number, Int32Array>
  overflow: Int32Array | null
}

function* gridParts(geometry: THREE.BufferGeometry, matrixWorld: THREE.Matrix4, cellSize: number): Steps<GridParts> {
  const pos = geometry.getAttribute('position')
  if (!pos || pos.count < 3) {
    return { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity, triangleCount: 0, tris: new Float64Array(0), cells: new Map(), overflow: null }
  }

  const index = geometry.getIndex()
  const invCellSize = 1 / cellSize
  const rawTriCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3)
  const e = matrixWorld.elements
  const m0 = e[0], m1 = e[1], m2 = e[2]
  const m4 = e[4], m5 = e[5], m6 = e[6]
  const m8 = e[8], m9 = e[9], m10 = e[10]
  const m12 = e[12], m13 = e[13], m14 = e[14]

  const tmpTris = new Float64Array(rawTriCount * TRI_STRIDE)
  const buckets = new Map<number, number[]>()
  let overflowList: number[] | null = null

  let minX = Infinity, maxX = -Infinity
  let minY = Infinity, maxY = -Infinity
  let minZ = Infinity, maxZ = -Infinity
  let validCount = 0

  for (let t = 0; t < rawTriCount; t++) {
    if (t % 2000 === 1999) yield
    const i0 = index ? index.getX(t * 3) : t * 3
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2

    const ax0 = pos.getX(i0), ay0 = pos.getY(i0), az0 = pos.getZ(i0)
    const bx0 = pos.getX(i1), by0 = pos.getY(i1), bz0 = pos.getZ(i1)
    const cx0 = pos.getX(i2), cy0 = pos.getY(i2), cz0 = pos.getZ(i2)

    const ax = m0 * ax0 + m4 * ay0 + m8 * az0 + m12
    const ay = m1 * ax0 + m5 * ay0 + m9 * az0 + m13
    const az = m2 * ax0 + m6 * ay0 + m10 * az0 + m14

    const bx = m0 * bx0 + m4 * by0 + m8 * bz0 + m12
    const by = m1 * bx0 + m5 * by0 + m9 * bz0 + m13
    const bz = m2 * bx0 + m6 * by0 + m10 * bz0 + m14

    const cx = m0 * cx0 + m4 * cy0 + m8 * cz0 + m12
    const cy = m1 * cx0 + m5 * cy0 + m9 * cz0 + m13
    const cz = m2 * cx0 + m6 * cy0 + m10 * cz0 + m14

    const abx = bx - ax, abz = bz - az
    const acx = cx - ax, acz = cz - az
    const det = abx * acz - abz * acx
    if (Math.abs(det) < DET_EPS) continue

    const off = validCount * TRI_STRIDE
    tmpTris[off] = ax
    tmpTris[off + 1] = az
    tmpTris[off + 2] = ay
    tmpTris[off + 3] = abx
    tmpTris[off + 4] = abz
    tmpTris[off + 5] = by - ay
    tmpTris[off + 6] = acx
    tmpTris[off + 7] = acz
    tmpTris[off + 8] = cy - ay
    tmpTris[off + 9] = 1 / det

    const tMinX = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx)
    const tMaxX = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx)
    const tMinY = ay < by ? (ay < cy ? ay : cy) : (by < cy ? by : cy)
    const tMaxY = ay > by ? (ay > cy ? ay : cy) : (by > cy ? by : cy)
    const tMinZ = az < bz ? (az < cz ? az : cz) : (bz < cz ? bz : cz)
    const tMaxZ = az > bz ? (az > cz ? az : cz) : (bz > cz ? bz : cz)

    if (tMinX < minX) minX = tMinX
    if (tMaxX > maxX) maxX = tMaxX
    if (tMinY < minY) minY = tMinY
    if (tMaxY > maxY) maxY = tMaxY
    if (tMinZ < minZ) minZ = tMinZ
    if (tMaxZ > maxZ) maxZ = tMaxZ

    const x0 = Math.floor(tMinX * invCellSize)
    const x1 = Math.floor(tMaxX * invCellSize)
    const z0 = Math.floor(tMinZ * invCellSize)
    const z1 = Math.floor(tMaxZ * invCellSize)
    const span = (x1 - x0 + 1) * (z1 - z0 + 1)

    if (span > MAX_CELLS_PER_TRIANGLE) {
      ;(overflowList ??= []).push(off)
    } else {
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          const k = cellKey(ix, iz)
          let list = buckets.get(k)
          if (!list) {
            list = []
            buckets.set(k, list)
          }
          list.push(off)
        }
      }
    }
    validCount++
  }

  yield
  const cells = new Map<number, Int32Array>()
  for (const [k, list] of buckets) {
    cells.set(k, Int32Array.from(list))
  }
  const tris = validCount === rawTriCount ? tmpTris : tmpTris.subarray(0, validCount * TRI_STRIDE)
  return { minX, maxX, minY, maxY, minZ, maxZ, triangleCount: validCount, tris, cells, overflow: overflowList ? Int32Array.from(overflowList) : null }
}

export class OverpassSpatialGrid {
  readonly minX: number
  readonly maxX: number
  readonly minY: number
  readonly maxY: number
  readonly minZ: number
  readonly maxZ: number
  readonly cellSize: number
  readonly invCellSize: number
  readonly triangleCount: number
  readonly matrixElements: Float64Array

  private readonly tris: Float64Array
  private readonly cells: Map<number, Int32Array>
  private readonly overflow: Int32Array | null

  constructor(geometry: THREE.BufferGeometry, matrixWorld: THREE.Matrix4, cellSize = DEFAULT_OVERPASS_CELL_SIZE, parts = finishSteps(gridParts(geometry, matrixWorld, cellSize))) {
    this.cellSize = cellSize
    this.invCellSize = 1 / cellSize
    this.matrixElements = Float64Array.from(matrixWorld.elements)
    this.minX = parts.minX
    this.maxX = parts.maxX
    this.minY = parts.minY
    this.maxY = parts.maxY
    this.minZ = parts.minZ
    this.maxZ = parts.maxZ
    this.triangleCount = parts.triangleCount
    this.tris = parts.tris
    this.cells = parts.cells
    this.overflow = parts.overflow
  }

  /** Fast boolean test for any double-sided triangle crossing vertical segment (px, [minY, maxY], pz). */
  hitVertical(px: number, pz: number, minY: number, maxY: number): boolean {
    if (
      this.triangleCount === 0 ||
      px < this.minX || px > this.maxX ||
      pz < this.minZ || pz > this.maxZ ||
      this.maxY < minY || this.minY > maxY
    ) {
      return false
    }

    const tris = this.tris
    const cell = this.cells.get(cellKey(Math.floor(px * this.invCellSize), Math.floor(pz * this.invCellSize)))
    if (cell) {
      for (let i = 0; i < cell.length; i++) {
        const off = cell[i]
        const apx = px - tris[off]
        const apz = pz - tris[off + 1]
        const invDet = tris[off + 9]
        const u = (apx * tris[off + 7] - apz * tris[off + 6]) * invDet
        if (u < -BARY_EPS || u > 1 + BARY_EPS) continue
        const v = (tris[off + 3] * apz - tris[off + 4] * apx) * invDet
        if (v < -BARY_EPS || u + v > 1 + BARY_EPS) continue
        const y = tris[off + 2] + u * tris[off + 5] + v * tris[off + 8]
        if (y >= minY && y <= maxY) return true
      }
    }

    const overflow = this.overflow
    if (overflow) {
      for (let i = 0; i < overflow.length; i++) {
        const off = overflow[i]
        const apx = px - tris[off]
        const apz = pz - tris[off + 1]
        const invDet = tris[off + 9]
        const u = (apx * tris[off + 7] - apz * tris[off + 6]) * invDet
        if (u < -BARY_EPS || u > 1 + BARY_EPS) continue
        const v = (tris[off + 3] * apz - tris[off + 4] * apx) * invDet
        if (v < -BARY_EPS || u + v > 1 + BARY_EPS) continue
        const y = tris[off + 2] + u * tris[off + 5] + v * tris[off + 8]
        if (y >= minY && y <= maxY) return true
      }
    }

    return false
  }

  /** Returns the lowest interpolated Y height in [minY, maxY] hit at (px, pz), or null if missed. */
  intersectVertical(px: number, pz: number, minY: number, maxY: number): number | null {
    if (
      this.triangleCount === 0 ||
      px < this.minX || px > this.maxX ||
      pz < this.minZ || pz > this.maxZ ||
      this.maxY < minY || this.minY > maxY
    ) {
      return null
    }

    let bestY = Infinity
    const tris = this.tris
    const cell = this.cells.get(cellKey(Math.floor(px * this.invCellSize), Math.floor(pz * this.invCellSize)))
    if (cell) {
      for (let i = 0; i < cell.length; i++) {
        const off = cell[i]
        const apx = px - tris[off]
        const apz = pz - tris[off + 1]
        const invDet = tris[off + 9]
        const u = (apx * tris[off + 7] - apz * tris[off + 6]) * invDet
        if (u < -BARY_EPS || u > 1 + BARY_EPS) continue
        const v = (tris[off + 3] * apz - tris[off + 4] * apx) * invDet
        if (v < -BARY_EPS || u + v > 1 + BARY_EPS) continue
        const y = tris[off + 2] + u * tris[off + 5] + v * tris[off + 8]
        if (y >= minY && y <= maxY && y < bestY) bestY = y
      }
    }

    const overflow = this.overflow
    if (overflow) {
      for (let i = 0; i < overflow.length; i++) {
        const off = overflow[i]
        const apx = px - tris[off]
        const apz = pz - tris[off + 1]
        const invDet = tris[off + 9]
        const u = (apx * tris[off + 7] - apz * tris[off + 6]) * invDet
        if (u < -BARY_EPS || u > 1 + BARY_EPS) continue
        const v = (tris[off + 3] * apz - tris[off + 4] * apx) * invDet
        if (v < -BARY_EPS || u + v > 1 + BARY_EPS) continue
        const y = tris[off + 2] + u * tris[off + 5] + v * tris[off + 8]
        if (y >= minY && y <= maxY && y < bestY) bestY = y
      }
    }

    return bestY < Infinity ? bestY : null
  }
}

const meshGridCache = new WeakMap<THREE.Mesh, { geometry: THREE.BufferGeometry; grid: OverpassSpatialGrid }>()

/** Returns a cached OverpassSpatialGrid for `mesh` at its current `matrixWorld`. */
export const getOverpassSpatialGrid = (mesh: THREE.Mesh, cellSize = DEFAULT_OVERPASS_CELL_SIZE): OverpassSpatialGrid => finishSteps(overpassGridSteps(mesh, cellSize))

export function* overpassGridSteps(mesh: THREE.Mesh, cellSize = DEFAULT_OVERPASS_CELL_SIZE): Steps<OverpassSpatialGrid> {
  const cached = meshGridCache.get(mesh)
  if (
    cached &&
    cached.geometry === mesh.geometry &&
    cached.grid.cellSize === cellSize &&
    matricesEqual(mesh.matrixWorld, cached.grid.matrixElements)
  ) {
    return cached.grid
  }
  const at = mesh.matrixWorld.clone()
  const grid = new OverpassSpatialGrid(mesh.geometry, at, cellSize, yield* gridParts(mesh.geometry, at, cellSize))
  meshGridCache.set(mesh, { geometry: mesh.geometry, grid })
  return grid
}
