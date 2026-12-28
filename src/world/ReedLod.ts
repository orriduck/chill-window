import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ensureFloat32Attributes } from '../core/Assets'

/** Reeds closer than this to the track keep the full clump; the rest use the light one, fixed for life. */
export const REED_NEAR_LATERAL_M = 30
const PRISM_SIDES = 7
const WELD_M = 1e-4
const PART_GAP_M = 0.01
/** Connected components with more than this many triangles (e.g. bevelled cattail seed heads) are simplified to a 7-sided prism. */
const PRISM_MIN_TRIS = 60

interface Box {
  min: THREE.Vector3
  max: THREE.Vector3
}

/**
 * Merges every mesh in a loaded `marsh-reeds` scene (both arched green blades/stems AND brown cattail
 * seed heads) into one non-indexed BufferGeometry with each node's transform applied and its material
 * linear RGB baked into vertex `color`. Preserves the full clump in a single draw call.
 */
export function extractMergedReedGeometry(root: THREE.Object3D): THREE.BufferGeometry | null {
  root.updateMatrixWorld(true)
  const rootInv = root.matrixWorld.clone().invert()
  const tmpMat = new THREE.Matrix4()
  const parts: THREE.BufferGeometry[] = []

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry || !obj.geometry.getAttribute('position')) return
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
    const baked = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone()
    ensureFloat32Attributes(baked)
    for (const k of Object.keys(baked.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'color') {
        baked.deleteAttribute(k)
      }
    }
    if (!baked.getAttribute('normal')) baked.computeVertexNormals()

    const posAttr = baked.getAttribute('position')
    const col = (mat as THREE.MeshStandardMaterial | undefined)?.color ?? new THREE.Color('#4a5b34')
    const existingCol = baked.getAttribute('color')
    const colors = new Float32Array(posAttr.count * 3)
    if (existingCol) {
      for (let i = 0; i < posAttr.count; i++) {
        colors[i * 3] = existingCol.getX(i) * col.r
        colors[i * 3 + 1] = existingCol.getY(i) * col.g
        colors[i * 3 + 2] = existingCol.getZ(i) * col.b
      }
    } else {
      for (let i = 0; i < posAttr.count; i++) {
        colors[i * 3] = col.r
        colors[i * 3 + 1] = col.g
        colors[i * 3 + 2] = col.b
      }
    }
    baked.setAttribute('color', new THREE.BufferAttribute(colors, 3))

    tmpMat.multiplyMatrices(rootInv, obj.matrixWorld)
    baked.applyMatrix4(tmpMat)
    parts.push(baked)
  })

  if (parts.length === 0) return null
  const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false)
  if (parts.length > 1) {
    for (const g of parts) g.dispose()
  }
  if (!merged) return null
  merged.computeBoundingBox()
  merged.computeBoundingSphere()
  return merged
}

function weldedComponents(g: THREE.BufferGeometry): number[][] {
  const pos = g.getAttribute('position')
  const index = g.index
  const triCount = index ? index.count / 3 : pos.count / 3
  const vid = (i: number) => (index ? index.getX(i) : i)
  const key = (v: number) => `${Math.round(pos.getX(v) / WELD_M)}|${Math.round(pos.getY(v) / WELD_M)}|${Math.round(pos.getZ(v) / WELD_M)}`
  const welded = new Map<string, number>()
  const weldOf = (v: number) => {
    const k = key(v)
    let w = welded.get(k)
    if (w === undefined) {
      w = welded.size
      welded.set(k, w)
    }
    return w
  }
  const parent: number[] = []
  const find = (x: number): number => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]]
    return x
  }
  const triWeld: number[] = []
  for (let t = 0; t < triCount; t++) {
    for (let c = 0; c < 3; c++) {
      const w = weldOf(vid(t * 3 + c))
      if (parent[w] === undefined) parent[w] = w
      triWeld.push(w)
    }
    const a = find(triWeld[t * 3])
    parent[find(triWeld[t * 3 + 1])] = a
    parent[find(triWeld[t * 3 + 2])] = a
  }
  const comps = new Map<number, number[]>()
  for (let t = 0; t < triCount; t++) {
    const r = find(triWeld[t * 3])
    const list = comps.get(r)
    if (list) list.push(t)
    else comps.set(r, [t])
  }
  return [...comps.values()]
}

function boxOf(g: THREE.BufferGeometry, tris: number[]): Box {
  const pos = g.getAttribute('position')
  const index = g.index
  const min = new THREE.Vector3(Infinity, Infinity, Infinity)
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity)
  const v = new THREE.Vector3()
  for (const t of tris) {
    for (let c = 0; c < 3; c++) {
      const i = index ? index.getX(t * 3 + c) : t * 3 + c
      v.fromBufferAttribute(pos, i)
      min.min(v)
      max.max(v)
    }
  }
  return { min, max }
}

function touches(a: Box, b: Box): boolean {
  return (
    a.min.x <= b.max.x + PART_GAP_M && b.min.x <= a.max.x + PART_GAP_M &&
    a.min.y <= b.max.y + PART_GAP_M && b.min.y <= a.max.y + PART_GAP_M &&
    a.min.z <= b.max.z + PART_GAP_M && b.min.z <= a.max.z + PART_GAP_M
  )
}

/**
 * Light version of a reed clump for reeds away from the track:
 * - Lean parts (arched reed blades and stems, <= `PRISM_MIN_TRIS` triangles) are kept as-is so far reeds
 *   never degrade into fat vertical cylinders.
 * - Dense parts (bevelled cattail seed heads, > `PRISM_MIN_TRIS` triangles) become 7-sided capped prisms
 *   over each part's bounding box using THAT part's own mean vertex colour.
 */
export function buildReedFarGeometry(full: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = full.getAttribute('position')
  const norm = full.getAttribute('normal')
  const srcColor = full.getAttribute('color')
  const index = full.index

  const meanColorOf = (tris: number[]): THREE.Vector3 => {
    const c = new THREE.Vector3(1, 1, 1)
    if (!srcColor || tris.length === 0) return c
    c.set(0, 0, 0)
    let n = 0
    for (const t of tris) {
      for (let k = 0; k < 3; k++) {
        const i = index ? index.getX(t * 3 + k) : t * 3 + k
        c.x += srcColor.getX(i)
        c.y += srcColor.getY(i)
        c.z += srcColor.getZ(i)
        n++
      }
    }
    return c.divideScalar(n)
  }

  const comps = weldedComponents(full).map((tris) => ({
    tris,
    box: boxOf(full, tris),
    color: meanColorOf(tris)
  }))

  // Group dense touching components (e.g. split bevel caps of one cattail head) into prism parts,
  // while keeping slender blades/stems untouched.
  const keepComps: typeof comps = []
  const prismParts: Array<{ min: THREE.Vector3; max: THREE.Vector3; colorSum: THREE.Vector3; count: number }> = []
  for (const comp of comps) {
    if (comp.tris.length <= PRISM_MIN_TRIS) {
      keepComps.push(comp)
      continue
    }
    const hit = prismParts.find((p) => touches(p, comp.box))
    if (hit) {
      hit.min.min(comp.box.min)
      hit.max.max(comp.box.max)
      hit.colorSum.addScaledVector(comp.color, comp.tris.length)
      hit.count += comp.tris.length
    } else {
      prismParts.push({
        min: comp.box.min.clone(),
        max: comp.box.max.clone(),
        colorSum: comp.color.clone().multiplyScalar(comp.tris.length),
        count: comp.tris.length
      })
    }
  }
  for (let merged = true; merged; ) {
    merged = false
    for (let i = 0; i < prismParts.length && !merged; i++) {
      for (let j = i + 1; j < prismParts.length; j++) {
        if (touches(prismParts[i], prismParts[j])) {
          prismParts[i].min.min(prismParts[j].min)
          prismParts[i].max.max(prismParts[j].max)
          prismParts[i].colorSum.add(prismParts[j].colorSum)
          prismParts[i].count += prismParts[j].count
          prismParts.splice(j, 1)
          merged = true
          break
        }
      }
    }
  }
  prismParts.sort((a, b) => a.min.x - b.min.x || a.min.z - b.min.z)

  const positions: number[] = []
  const normals: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number, r: number, g: number, b: number) => {
    positions.push(x, y, z)
    normals.push(nx, ny, nz)
    colors.push(r, g, b)
    return positions.length / 3 - 1
  }

  for (const comp of keepComps) {
    for (const t of comp.tris) {
      const triIdx: number[] = []
      for (let k = 0; k < 3; k++) {
        const i = index ? index.getX(t * 3 + k) : t * 3 + k
        const cr = srcColor ? srcColor.getX(i) : 1
        const cg = srcColor ? srcColor.getY(i) : 1
        const cb = srcColor ? srcColor.getZ(i) : 1
        const nx = norm ? norm.getX(i) : 0
        const ny = norm ? norm.getY(i) : 1
        const nz = norm ? norm.getZ(i) : 0
        triIdx.push(push(pos.getX(i), pos.getY(i), pos.getZ(i), nx, ny, nz, cr, cg, cb))
      }
      indices.push(triIdx[0], triIdx[1], triIdx[2])
    }
  }

  for (const p of prismParts) {
    const cx = (p.min.x + p.max.x) / 2
    const cz = (p.min.z + p.max.z) / 2
    const rx = (p.max.x - p.min.x) / 2
    const rz = (p.max.z - p.min.z) / 2
    const cr = p.count > 0 ? p.colorSum.x / p.count : 1
    const cg = p.count > 0 ? p.colorSum.y / p.count : 1
    const cb = p.count > 0 ? p.colorSum.z / p.count : 1
    for (let i = 0; i < PRISM_SIDES; i++) {
      const a0 = (i / PRISM_SIDES) * Math.PI * 2
      const a1 = ((i + 1) / PRISM_SIDES) * Math.PI * 2
      const am = (a0 + a1) / 2
      const nx = Math.cos(am)
      const nz = Math.sin(am)
      const b0 = push(cx + Math.cos(a0) * rx, p.min.y, cz + Math.sin(a0) * rz, nx, 0, nz, cr, cg, cb)
      const b1 = push(cx + Math.cos(a1) * rx, p.min.y, cz + Math.sin(a1) * rz, nx, 0, nz, cr, cg, cb)
      const t1 = push(cx + Math.cos(a1) * rx, p.max.y, cz + Math.sin(a1) * rz, nx, 0, nz, cr, cg, cb)
      const t0 = push(cx + Math.cos(a0) * rx, p.max.y, cz + Math.sin(a0) * rz, nx, 0, nz, cr, cg, cb)
      indices.push(b0, t1, b1, b0, t0, t1)
    }
    for (const [y, ny] of [[p.max.y, 1], [p.min.y, -1]] as const) {
      const c = push(cx, y, cz, 0, ny, 0, cr, cg, cb)
      const ring: number[] = []
      for (let i = 0; i < PRISM_SIDES; i++) {
        const a = (i / PRISM_SIDES) * Math.PI * 2
        ring.push(push(cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz, 0, ny, 0, cr, cg, cb))
      }
      for (let i = 0; i < PRISM_SIDES; i++) {
        const j = (i + 1) % PRISM_SIDES
        if (ny > 0) indices.push(c, ring[j], ring[i])
        else indices.push(c, ring[i], ring[j])
      }
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  if (srcColor) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  // Same attribute set as the full clump, so both meshes share one render pipeline (no compile on first use)
  for (const [name, attr] of Object.entries(full.attributes)) {
    if (!g.getAttribute(name)) g.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array((positions.length / 3) * attr.itemSize), attr.itemSize))
  }
  g.setIndex(indices)
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}
