import * as THREE from 'three/webgpu'

export const CABIN_MAP_HALF_X = 1.4
export const CABIN_MAP_HALF_Z = 8.0
export const CABIN_MAP_W = 64
export const CABIN_MAP_H = 384
export const CABIN_MAP_HEIGHT_RANGE = 3.2
export const WINDOW_MAP_W = 384

export interface CabinLightBake {
  /** RGBA8, CABIN_MAP_W x CABIN_MAP_H over car-local x/z: R floor contact, G table-top contact, B occluder top, A occluder bottom. */
  cabin: Uint8Array
  /** RGBA8, WINDOW_MAP_W x 2 over car-local z (row 0: -x wall, row 1: +x wall): R sill y, G head y, B open. */
  windows: Uint8Array
  wallX: number
  tableTopY: number
}

const CELL_X = (CABIN_MAP_HALF_X * 2) / CABIN_MAP_W
const CELL_Z = (CABIN_MAP_HALF_Z * 2) / CABIN_MAP_H

function blur(src: Float32Array, radiusCells: number): Float32Array {
  const tmp = new Float32Array(src.length)
  const out = new Float32Array(src.length)
  const r = Math.max(1, Math.round(radiusCells))
  const weights: number[] = []
  let wsum = 0
  for (let k = -r; k <= r; k++) {
    const w = Math.exp(-(k * k) / (0.5 * r * r))
    weights.push(w)
    wsum += w
  }
  for (let j = 0; j < CABIN_MAP_H; j++) {
    for (let i = 0; i < CABIN_MAP_W; i++) {
      let acc = 0
      for (let k = -r; k <= r; k++) {
        const ii = Math.min(CABIN_MAP_W - 1, Math.max(0, i + k))
        acc += src[j * CABIN_MAP_W + ii] * weights[k + r]
      }
      tmp[j * CABIN_MAP_W + i] = acc / wsum
    }
  }
  for (let j = 0; j < CABIN_MAP_H; j++) {
    for (let i = 0; i < CABIN_MAP_W; i++) {
      let acc = 0
      for (let k = -r; k <= r; k++) {
        const jj = Math.min(CABIN_MAP_H - 1, Math.max(0, j + k))
        acc += tmp[jj * CABIN_MAP_W + i] * weights[k + r]
      }
      out[j * CABIN_MAP_W + i] = acc / wsum
    }
  }
  return out
}

function segDist2(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax
  const dz = bz - az
  const len2 = dx * dx + dz * dz
  const t = len2 > 1e-12 ? Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / len2)) : 0
  const qx = ax + dx * t - px
  const qz = az + dz * t - pz
  return qx * qx + qz * qz
}

function forEachCoveredCell(
  ax: number, az: number, bx: number, bz: number, cx: number, cz: number,
  visit: (cell: number) => void
): void {
  const margin = Math.max(CELL_X, CELL_Z) * 0.5
  const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - margin + CABIN_MAP_HALF_X) / CELL_X))
  const i1 = Math.min(CABIN_MAP_W - 1, Math.floor((Math.max(ax, bx, cx) + margin + CABIN_MAP_HALF_X) / CELL_X))
  const j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - margin + CABIN_MAP_HALF_Z) / CELL_Z))
  const j1 = Math.min(CABIN_MAP_H - 1, Math.floor((Math.max(az, bz, cz) + margin + CABIN_MAP_HALF_Z) / CELL_Z))
  if (i0 > i1 || j0 > j1) return
  const area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
  const m2 = margin * margin
  for (let j = j0; j <= j1; j++) {
    const pz = -CABIN_MAP_HALF_Z + (j + 0.5) * CELL_Z
    for (let i = i0; i <= i1; i++) {
      const px = -CABIN_MAP_HALF_X + (i + 0.5) * CELL_X
      let hit = false
      if (Math.abs(area) > 1e-10) {
        const w0 = ((bx - px) * (cz - pz) - (cx - px) * (bz - pz)) / area
        const w1 = ((cx - px) * (az - pz) - (ax - px) * (cz - pz)) / area
        hit = w0 >= 0 && w1 >= 0 && w0 + w1 <= 1
      }
      if (!hit) {
        hit =
          segDist2(px, pz, ax, az, bx, bz) <= m2 ||
          segDist2(px, pz, bx, bz, cx, cz) <= m2 ||
          segDist2(px, pz, cx, cz, ax, az) <= m2
      }
      if (hit) visit(j * CABIN_MAP_W + i)
    }
  }
}

function isOccluderMaterial(m: THREE.Material | THREE.Material[] | undefined): boolean {
  const mat = Array.isArray(m) ? m[0] : m
  if (!mat || mat.visible === false) return false
  if (mat.transparent || mat.blending === THREE.AdditiveBlending) return false
  return true
}

/**
 * Bake the cabin contact-shadow and sun-occluder maps from the furniture triangles (car-local space), and the
 * window openings from the pane boxes. Runs once per hero carriage at build time.
 */
export function bakeCabinLightMaps(
  carRoot: THREE.Object3D,
  occluderRoots: THREE.Object3D[],
  windowPanes: THREE.Box3[],
  floorY: number,
  tableTopY: number
): CabinLightBake {
  carRoot.updateMatrixWorld(true)
  const rootInv = new THREE.Matrix4().copy(carRoot.matrixWorld).invert()
  const n = CABIN_MAP_W * CABIN_MAP_H
  const top = new Float32Array(n).fill(-1)
  const bottom = new Float32Array(n).fill(99)
  const tableCell = new Uint8Array(n)
  const propCell = new Uint8Array(n)
  const m = new THREE.Matrix4()
  const im = new THREE.Matrix4()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()

  const addTriangle = (): void => {
    const yMin = Math.min(a.y, b.y, c.y) - floorY
    const yMax = Math.max(a.y, b.y, c.y) - floorY
    if (yMax < 0.03 || yMin > 2.05) return
    if (Math.abs(a.x) > 1.3 && Math.abs(b.x) > 1.3 && Math.abs(c.x) > 1.3) return
    const flat = yMax - yMin < 0.006
    const tableTop = flat && Math.abs(yMax + floorY - tableTopY) < 0.012
    const onTable = !flat && Math.abs(yMin + floorY - tableTopY) < 0.06 && yMax + floorY > tableTopY + 0.008 && yMax + floorY < tableTopY + 0.5
    forEachCoveredCell(a.x, a.z, b.x, b.z, c.x, c.z, (cell) => {
      if (yMax > top[cell]) top[cell] = yMax
      if (yMin < bottom[cell]) bottom[cell] = yMin
      if (tableTop) tableCell[cell] = 1
      if (onTable) propCell[cell] = 1
    })
  }

  const visitMesh = (mesh: THREE.Mesh, world: THREE.Matrix4): void => {
    const g = mesh.geometry
    const pos = g.getAttribute('position')
    if (!pos) return
    m.multiplyMatrices(rootInv, world)
    const idx = g.getIndex()
    const count = idx ? idx.count : pos.count
    for (let t = 0; t + 2 < count; t += 3) {
      const i0 = idx ? idx.getX(t) : t
      const i1 = idx ? idx.getX(t + 1) : t + 1
      const i2 = idx ? idx.getX(t + 2) : t + 2
      a.fromBufferAttribute(pos, i0).applyMatrix4(m)
      b.fromBufferAttribute(pos, i1).applyMatrix4(m)
      c.fromBufferAttribute(pos, i2).applyMatrix4(m)
      addTriangle()
    }
  }

  for (const r of occluderRoots) {
    r.updateMatrixWorld(true)
    r.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !isOccluderMaterial(o.material)) return
      if (o instanceof THREE.InstancedMesh) {
        for (let k = 0; k < o.count; k++) {
          o.getMatrixAt(k, im)
          visitMesh(o, new THREE.Matrix4().multiplyMatrices(o.matrixWorld, im))
        }
      } else {
        visitMesh(o, o.matrixWorld)
      }
    })
  }

  const floorOcc = new Float32Array(n)
  const tableOcc = new Float32Array(n)
  for (let k = 0; k < n; k++) {
    if (top[k] >= 0) floorOcc[k] = THREE.MathUtils.clamp(1.15 - bottom[k] / 1.1, 0, 1)
    tableOcc[k] = propCell[k]
  }
  const floorBlur = blur(floorOcc, 0.14 / CELL_X)
  const tableBlur = blur(tableOcc, 0.07 / CELL_X)
  const tableNear = blur(Float32Array.from(tableCell), 1)

  const cabin = new Uint8Array(n * 4)
  for (let k = 0; k < n; k++) {
    cabin[k * 4] = Math.round(THREE.MathUtils.clamp(floorBlur[k] * 1.25, 0, 1) * 255)
    cabin[k * 4 + 1] = Math.round(THREE.MathUtils.clamp(tableBlur[k] * 2.2 * Math.min(1, tableNear[k] * 2), 0, 1) * 255)
    const occupied = top[k] >= 0
    cabin[k * 4 + 2] = occupied ? Math.round(THREE.MathUtils.clamp((top[k] + floorY) / CABIN_MAP_HEIGHT_RANGE, 0, 1) * 255) : 0
    cabin[k * 4 + 3] = occupied ? Math.round(THREE.MathUtils.clamp((bottom[k] + floorY) / CABIN_MAP_HEIGHT_RANGE, 0, 1) * 255) : 255
  }

  const windows = new Uint8Array(WINDOW_MAP_W * 2 * 4)
  let wallXSum = 0
  if (windowPanes.length) {
    const sill = windowPanes.reduce((acc, pane) => acc + pane.min.y, 0) / windowPanes.length
    const head = windowPanes.reduce((acc, pane) => acc + pane.max.y, 0) / windowPanes.length
    for (let j = 0; j < WINDOW_MAP_W * 2; j++) {
      windows[j * 4] = Math.round(THREE.MathUtils.clamp(sill / CABIN_MAP_HEIGHT_RANGE, 0, 1) * 255)
      windows[j * 4 + 1] = Math.round(THREE.MathUtils.clamp(head / CABIN_MAP_HEIGHT_RANGE, 0, 1) * 255)
    }
  }
  for (const pane of windowPanes) {
    const cx = (pane.min.x + pane.max.x) / 2
    wallXSum += Math.abs(cx)
    const row = cx > 0 ? 1 : 0
    const j0 = Math.max(0, Math.ceil(((pane.min.z + CABIN_MAP_HALF_Z) / (CABIN_MAP_HALF_Z * 2)) * WINDOW_MAP_W - 0.5))
    const j1 = Math.min(WINDOW_MAP_W - 1, Math.floor(((pane.max.z + CABIN_MAP_HALF_Z) / (CABIN_MAP_HALF_Z * 2)) * WINDOW_MAP_W - 0.5))
    for (let j = j0; j <= j1; j++) {
      const o = (row * WINDOW_MAP_W + j) * 4
      windows[o] = Math.round(THREE.MathUtils.clamp(pane.min.y / CABIN_MAP_HEIGHT_RANGE, 0, 1) * 255)
      windows[o + 1] = Math.round(THREE.MathUtils.clamp(pane.max.y / CABIN_MAP_HEIGHT_RANGE, 0, 1) * 255)
      windows[o + 2] = 255
      windows[o + 3] = 255
    }
  }

  return {
    cabin,
    windows,
    wallX: windowPanes.length ? wallXSum / windowPanes.length : 1.33,
    tableTopY
  }
}
