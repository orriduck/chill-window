import * as THREE from 'three/webgpu'

/** Reeds closer than this to the track keep the full clump; the rest use the light one, fixed for life. */
export const REED_NEAR_LATERAL_M = 30
const PRISM_SIDES = 7
const WELD_M = 1e-4
const PART_GAP_M = 0.01

interface Box {
  min: THREE.Vector3
  max: THREE.Vector3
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
 * Light version of a reed clump for reeds away from the track: each part (touching mesh pieces, e.g. one
 * bevelled cattail head) becomes a 7-sided capped prism (the cattail heads are 7-sided cylinders) over the part's bounding box, with the part's
 * mean vertex colour. Same footprint, height and colour; 28 triangles a part instead of ~190.
 */
export function buildReedFarGeometry(full: THREE.BufferGeometry): THREE.BufferGeometry {
  const boxes = weldedComponents(full).map((tris) => boxOf(full, tris))
  const parts: Box[] = []
  for (const b of boxes) {
    const hit = parts.find((p) => touches(p, b))
    if (hit) {
      hit.min.min(b.min)
      hit.max.max(b.max)
    } else parts.push({ min: b.min.clone(), max: b.max.clone() })
  }
  for (let merged = true; merged; ) {
    merged = false
    for (let i = 0; i < parts.length && !merged; i++)
      for (let j = i + 1; j < parts.length; j++)
        if (touches(parts[i], parts[j])) {
          parts[i].min.min(parts[j].min)
          parts[i].max.max(parts[j].max)
          parts.splice(j, 1)
          merged = true
          break
        }
  }
  parts.sort((a, b) => a.min.x - b.min.x || a.min.z - b.min.z)

  const srcColor = full.getAttribute('color')
  const tint = new THREE.Vector3(1, 1, 1)
  if (srcColor) {
    tint.set(0, 0, 0)
    for (let i = 0; i < srcColor.count; i++) tint.x += srcColor.getX(i)
    for (let i = 0; i < srcColor.count; i++) tint.y += srcColor.getY(i)
    for (let i = 0; i < srcColor.count; i++) tint.z += srcColor.getZ(i)
    tint.divideScalar(srcColor.count)
  }

  const positions: number[] = []
  const normals: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    positions.push(x, y, z)
    normals.push(nx, ny, nz)
    colors.push(tint.x, tint.y, tint.z)
    return positions.length / 3 - 1
  }
  for (const p of parts) {
    const cx = (p.min.x + p.max.x) / 2
    const cz = (p.min.z + p.max.z) / 2
    const rx = (p.max.x - p.min.x) / 2
    const rz = (p.max.z - p.min.z) / 2
    for (let i = 0; i < PRISM_SIDES; i++) {
      const a0 = (i / PRISM_SIDES) * Math.PI * 2
      const a1 = ((i + 1) / PRISM_SIDES) * Math.PI * 2
      const am = (a0 + a1) / 2
      const nx = Math.cos(am)
      const nz = Math.sin(am)
      const b0 = push(cx + Math.cos(a0) * rx, p.min.y, cz + Math.sin(a0) * rz, nx, 0, nz)
      const b1 = push(cx + Math.cos(a1) * rx, p.min.y, cz + Math.sin(a1) * rz, nx, 0, nz)
      const t1 = push(cx + Math.cos(a1) * rx, p.max.y, cz + Math.sin(a1) * rz, nx, 0, nz)
      const t0 = push(cx + Math.cos(a0) * rx, p.max.y, cz + Math.sin(a0) * rz, nx, 0, nz)
      indices.push(b0, t1, b1, b0, t0, t1)
    }
    for (const [y, ny] of [[p.max.y, 1], [p.min.y, -1]] as const) {
      const c = push(cx, y, cz, 0, ny, 0)
      const ring: number[] = []
      for (let i = 0; i < PRISM_SIDES; i++) {
        const a = (i / PRISM_SIDES) * Math.PI * 2
        ring.push(push(cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz, 0, ny, 0))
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
