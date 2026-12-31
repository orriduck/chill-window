import * as THREE from 'three/webgpu'

/** Small vertex-coloured parts for merged trackside models: no uv, no index. */
export function painted(geom: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry {
  const g = geom.index ? geom.toNonIndexed() : geom
  const n = g.getAttribute('position').count
  const arr = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r
    arr[i * 3 + 1] = c.g
    arr[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  if (g.getAttribute('uv')) g.deleteAttribute('uv')
  return g
}

export function box(w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.Color): THREE.BufferGeometry {
  return painted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c)
}

/** Upright cylinder that stands on `y`. */
export function cyl(rTop: number, rBot: number, h: number, x: number, y: number, z: number, c: THREE.Color, seg = 10): THREE.BufferGeometry {
  return painted(new THREE.CylinderGeometry(rTop, rBot, h, seg).translate(x, y + h * 0.5, z), c)
}

/** Disc facing -z (toward the approaching train). */
export function disc(r: number, depth: number, x: number, y: number, z: number, c: THREE.Color, seg = 16): THREE.BufferGeometry {
  return painted(new THREE.CylinderGeometry(r, r, depth, seg).rotateX(Math.PI / 2).translate(x, y, z), c)
}

type V3 = readonly [number, number, number]
const UP = new THREE.Vector3(0, 1, 0)

/** Open tube from `a` to `b`. */
export function tube(a: V3, b: V3, r: number, c: THREE.Color, seg = 6): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a), dir = new THREE.Vector3(...b).sub(from), len = dir.length()
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, true).translate(0, len / 2, 0)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize())).translate(from.x, from.y, from.z)
  return painted(g, c)
}

/** Ribbed insulator from `a` to `b`: a core with `sheds` discs. */
export function insulator(a: V3, b: V3, r: number, sheds: number, c: THREE.Color): THREE.BufferGeometry[] {
  const at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  const out = [tube(a, b, r * 0.45, c)]
  for (let i = 0; i < sheds; i++) {
    const mid = (i + 0.5) / sheds, half = 0.18 / sheds
    const from = new THREE.Vector3(...at(mid - half)), dir = new THREE.Vector3(...at(mid + half)).sub(from), len = dir.length()
    const g = new THREE.CylinderGeometry(r * 0.6, r, len, 8).translate(0, len / 2, 0)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize())).translate(from.x, from.y, from.z)
    out.push(painted(g, c))
  }
  return out
}
