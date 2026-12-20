import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export const STREET_CAR_COLOURS: readonly number[] = [
  0xe8e8e6, 0x1d1f22, 0x8a8e92, 0x5b6066, 0x2c3e5a, 0x7a1e1e, 0xb9bcbf, 0x2f4a3a, 0x3a3a3c, 0xc8c0b0
]

export function streetPropColourHex(kind: 'lamps' | 'cars' | 'bollards' | 'signals', index: number): number {
  if (kind === 'lamps') return 0x3c4044
  if (kind === 'bollards') return 0x50545a
  if (kind === 'signals') return 0x2b2e31
  return STREET_CAR_COLOURS[Math.floor(Math.abs(Math.sin(index * 12.9898) * 43758.5453) % STREET_CAR_COLOURS.length)]
}

/** Local frame of every prop: +z along the street, +x toward the street centre, y up from the kerb. */
function part(geo: THREE.BufferGeometry, x: number, y: number, z: number): THREE.BufferGeometry {
  geo.translate(x, y, z)
  return geo
}

export function createStreetPropGeometries(): { lamp: THREE.BufferGeometry; car: THREE.BufferGeometry; bollard: THREE.BufferGeometry; signal: THREE.BufferGeometry } {
  const lamp = mergeGeometries([
    part(new THREE.BoxGeometry(0.14, 6.6, 0.14), 0, 3.3, 0),
    part(new THREE.BoxGeometry(1.5, 0.08, 0.08), 0.72, 6.55, 0),
    part(new THREE.BoxGeometry(0.55, 0.14, 0.28), 1.35, 6.48, 0)
  ])!
  const car = createCarGeometry()
  const bollard = part(new THREE.BoxGeometry(0.18, 0.95, 0.18), 0, 0.47, 0)
  const signal = mergeGeometries([
    part(new THREE.BoxGeometry(0.12, 3.4, 0.12), 0, 1.7, 0),
    part(new THREE.BoxGeometry(0.34, 0.95, 0.26), 0, 3.05, 0.16),
    part(new THREE.BoxGeometry(0.3, 0.3, 0.2), 0, 1.3, 0.13)
  ])!
  for (const g of [lamp, car, bollard, signal]) {
    if (g.hasAttribute('uv')) g.deleteAttribute('uv')
    g.computeBoundingSphere()
  }
  return { lamp, car, bollard, signal }
}

const BODY = 1
const GLASS = 0.13
const TYRE = 0.07

/** Faces of a convex side profile [z, y] extruded across x in [-w/2, w/2], outward winding, one grey level per face kind. */
function prism(profile: [number, number][], w: number, side: number, caps: number, top: (i: number) => number): { pos: number[]; col: number[] } {
  const pos: number[] = []
  const col: number[] = []
  const cz = profile.reduce((a, p) => a + p[0], 0) / profile.length
  const cy = profile.reduce((a, p) => a + p[1], 0) / profile.length
  const tri = (a: number[], b: number[], c: number[], g: number) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const mx = (a[0] + b[0] + c[0]) / 3, my = (a[1] + b[1] + c[1]) / 3 - cy, mz = (a[2] + b[2] + c[2]) / 3 - cz
    const out = nx * mx + ny * my + nz * mz >= 0
    for (const v of out ? [a, b, c] : [a, c, b]) pos.push(...v)
    for (let k = 0; k < 3; k++) col.push(g, g, g)
  }
  const h = w / 2
  for (const x of [-h, h]) for (let i = 1; i + 1 < profile.length; i++) tri([x, profile[0][1], profile[0][0]], [x, profile[i][1], profile[i][0]], [x, profile[i + 1][1], profile[i + 1][0]], caps)
  for (let i = 0; i < profile.length; i++) {
    const [z0, y0] = profile[i]
    const [z1, y1] = profile[(i + 1) % profile.length]
    const g = top(i) >= 0 ? top(i) : side
    tri([-h, y0, z0], [h, y0, z0], [h, y1, z1], g)
    tri([-h, y0, z0], [h, y1, z1], [-h, y1, z1], g)
  }
  return { pos, col }
}

/** Low-poly hatchback, 4.3 m long (+z forward): body with hood and rear deck, glass cabin with a body-coloured roof, two axle blocks. White faces take the instance colour. */
function createCarGeometry(): THREE.BufferGeometry {
  const body = prism([[-2.15, 0.32], [2.15, 0.32], [2.15, 0.74], [1.25, 0.95], [-1.85, 0.95], [-2.15, 0.82]], 1.76, BODY, BODY, () => -1)
  const cabin = prism([[1.12, 0.95], [0.3, 1.43], [-1.15, 1.43], [-1.72, 0.95]], 1.52, GLASS, GLASS, (i) => (i === 1 ? BODY : -1))
  const pos = [...body.pos, ...cabin.pos]
  const col = [...body.col, ...cabin.col]
  for (const z of [1.35, -1.35]) {
    const axle = new THREE.BoxGeometry(1.84, 0.58, 0.64).translate(0, 0.29, z).toNonIndexed()
    const p = axle.getAttribute('position').array as Float32Array
    for (let i = 0; i < p.length; i++) pos.push(p[i])
    for (let i = 0; i < p.length / 3; i++) col.push(TYRE, TYRE, TYRE)
    axle.dispose()
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}
