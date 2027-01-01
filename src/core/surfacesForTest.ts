import * as THREE from 'three/webgpu'

/** Square of `half` metres round a render-space point, in cells of `step` metres; `ahead` is its up axis and `left` its left one. */
export interface SurfaceGrid { at: readonly [x: number, z: number]; ahead: readonly [x: number, z: number]; left: readonly [x: number, z: number]; half: number; step: number }
/** What a ray from above meets in each cell: cell (rows from the far edge, columns from the left), height in cm, index of the surface. */
export interface SurfaceHits { side: number; surfaces: { mesh: string; material: string; surf: number; rgb: string }[]; hits: number[] }

const UP = 0.2
const SKIP = /tree|forest|foliage|leaf|bush|shrub|hedge|blade|grassfield|cloud|atmosphere|sky(?!line)|rainfall|raindrop|snowfall|bird|particle|glow|shadow/i

/** Reads the drawn world from above, every layer of it. Trees and blades of grass stay out. */
export function surfacesBelow(scene: THREE.Scene, skip: readonly THREE.Object3D[], grid: SurfaceGrid): SurfaceHits {
  const { at, ahead, left, half, step } = grid, side = Math.round((2 * half) / step), surfaces: SurfaceHits['surfaces'] = [], index = new Map<string, number>(), hits: number[] = []
  const out = new Set(skip), box = new THREE.Box3(), world = new THREE.Matrix4(), one = new THREE.Matrix4(), v = [0, 1, 2].map(() => new THREE.Vector3()), reach = half * 1.5
  const surfaceOf = (mesh: THREE.Mesh, material: THREE.Material, tint: THREE.BufferAttribute | undefined, i: number): number => {
    const q = tint ? [tint.getX(i), tint.getY(i), tint.getZ(i)].map((c) => Math.round(c * 15)) : [], surf = tint && tint.itemSize > 3 ? Math.round(tint.getW(i) * 255) : -1, rgb = surf >= 15 || !tint ? '' : q.join(), key = `${mesh.uuid}|${material.uuid}|${surf}|${rgb}`
    let n = index.get(key)
    if (n === undefined) {
      const path: string[] = []
      for (let o: THREE.Object3D | null = mesh; o && o !== scene; o = o.parent) if (o.name) path.push(o.name)
      index.set(key, n = surfaces.length)
      surfaces.push({ mesh: path.reverse().join('/'), material: material.name, surf, rgb })
    }
    return n
  }
  const draw = (mesh: THREE.Mesh, matrix: THREE.Matrix4): void => {
    const { geometry } = mesh, pos = geometry.attributes.position as THREE.BufferAttribute | undefined
    if (!pos) return
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    box.copy(geometry.boundingBox!).applyMatrix4(matrix)
    if (Math.max(box.min.x - at[0], at[0] - box.max.x, box.min.z - at[1], at[1] - box.max.z) > reach) return
    const idx = geometry.index, tint = (geometry.attributes.tint ?? geometry.attributes.color) as THREE.BufferAttribute | undefined, materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material], range = geometry.drawRange, all = Math.min(idx ? idx.count : pos.count, range.start + range.count)
    for (let t = range.start; t + 2 < all; t += 3) {
      const i = [0, 1, 2].map((k) => (idx ? idx.getX(t + k) : t + k))
      i.forEach((n, k) => v[k].fromBufferAttribute(pos, n).applyMatrix4(matrix))
      const [a, b, c] = v.map((p) => { const x = p.x - at[0], z = p.z - at[1]; return [(half - (x * left[0] + z * left[1])) / step, (half - (x * ahead[0] + z * ahead[1])) / step, p.y] })
      const x0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5)), x1 = Math.min(side - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)), y1 = Math.min(side - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5))
      if (x0 > x1 || y0 > y1) continue
      const det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
      if (Math.abs(det) < 1e-9) continue
      const ux = v[1].x - v[0].x, uy = v[1].y - v[0].y, uz = v[1].z - v[0].z, wx = v[2].x - v[0].x, wy = v[2].y - v[0].y, wz = v[2].z - v[0].z, ny = uz * wx - ux * wz, n = Math.hypot(uy * wz - uz * wy, ny, ux * wy - uy * wx)
      if (ny / n < UP) continue
      let own = -1
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - a[0], py = y + 0.5 - a[1], s = (px * (c[1] - a[1]) - py * (c[0] - a[0])) / det, r = ((b[0] - a[0]) * py - (b[1] - a[1]) * px) / det
        if (s < 0 || r < 0 || s + r > 1) continue
        if (own < 0) { const group = geometry.groups.find((g) => t >= g.start && t < g.start + g.count); own = surfaceOf(mesh, materials[group?.materialIndex ?? 0] ?? materials[0], tint, i[0]) }
        hits.push(y * side + x, Math.round((a[2] + (b[2] - a[2]) * s + (c[2] - a[2]) * r) * 100), own)
      }
    }
  }
  const visit = (o: THREE.Object3D): void => {
    if ((globalThis as any).__dbg) (globalThis as any).__dbg.push([o.parent?.name, o.name, o.visible, out.has(o), SKIP.test(o.name), (o as THREE.Mesh).isMesh === true])
    if (!o.visible || out.has(o) || SKIP.test(o.name)) return
    const mesh = o as THREE.Mesh
    if (mesh.isMesh && mesh.geometry) {
      const many = o as THREE.InstancedMesh
      if (many.isInstancedMesh) for (let k = 0; k < many.count; k++) { many.getMatrixAt(k, one); draw(mesh, world.multiplyMatrices(mesh.matrixWorld, one)) }
      else draw(mesh, mesh.matrixWorld)
    }
    for (const child of o.children) visit(child)
  }
  scene.updateMatrixWorld(true)
  visit(scene)
  return { side, surfaces, hits }
}
