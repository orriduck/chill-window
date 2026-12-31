import * as THREE from 'three/webgpu'
import { abs, float, floor, fract, fwidth, mix, normalLocal, positionLocal, smoothstep, vec3 } from 'three/tsl'
import { STREET_CAR_COLOURS } from '../../stations/streetPropGeometry'

/** The shared parts of all stations between Boston and Portland. A station is a list of parts, merged by material. */

export type Point = readonly [x: number, z: number]
type Vec = readonly [x: number, y: number, z: number]
/** Names that StationBuilder binds to its own materials, then the painted ones of this file. */
export type Surface = 'asphalt_platform' | 'roof_slate' | 'window_glow' | 'lamp_glow' | 'sign_board' | 'paint' | 'brick' | 'siding' | 'stone'

const along = positionLocal.z.mul(normalLocal.x).sub(positionLocal.x.mul(normalLocal.z))

function wallMaterial(name: Surface, courseM: number, blockM: number, jointTone: number): THREE.MeshStandardNodeMaterial {
  const material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 })
  const row = positionLocal.y.div(courseM)
  const joint = (phase: typeof along, width: number) => float(1).sub(smoothstep(float(width), float(width * 2), phase))
  let line = joint(fract(row), 0.1)
  let tone = fract(floor(row).mul(0.618)).mul(0.1).add(0.95)
  if (blockM > 0) {
    const block = along.div(blockM).add(fract(floor(row).mul(0.5)))
    line = line.max(joint(fract(block), (0.1 * courseM) / blockM))
    tone = fract(floor(block).mul(0.377).add(floor(row).mul(0.618))).mul(0.24).add(0.88)
  }
  const near = float(1).sub(smoothstep(float(0.25), float(0.7), fwidth(row)))
  const vertical = smoothstep(float(0.5), float(0.3), abs(normalLocal.y))
  material.colorNode = vec3(mix(float(1), tone.mul(mix(float(1), float(jointTone), line)), near.mul(vertical)))
  material.name = name
  material.userData.shared = true
  return material
}

let materials: Map<Surface, THREE.Material> | null = null
function material(surface: Surface): THREE.Material {
  if (!materials) {
    const paint = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.04 })
    paint.colorNode = vec3(1)
    paint.name = 'paint'
    paint.userData.shared = true
    materials = new Map<Surface, THREE.Material>([
      ['paint', paint],
      ['brick', wallMaterial('brick', 0.075, 0.21, 1.28)],
      ['siding', wallMaterial('siding', 0.16, 0, 0.72)],
      ['stone', wallMaterial('stone', 0.34, 0.62, 0.74)],
    ])
  }
  const own = materials.get(surface)
  if (own) return own
  const named = new THREE.MeshStandardNodeMaterial({ color: '#808080' })
  named.name = surface
  return named
}

const paints = new Map<string, readonly number[]>()
function rgb(hex: string): readonly number[] {
  let value = paints.get(hex)
  if (!value) {
    value = new THREE.Color(hex).toArray()
    paints.set(hex, value)
  }
  return value
}

export class PartMesher {
  private readonly bins = new Map<Surface, { position: number[]; normal: number[]; color: number[]; uv?: number[] }>()

  tri(surface: Surface, a: Vec, b: Vec, c: Vec, hex = '#ffffff'): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const length = Math.hypot(nx, ny, nz)
    if (length < 1e-9) return
    nx /= length; ny /= length; nz /= length
    let bin = this.bins.get(surface)
    if (!bin) this.bins.set(surface, bin = { position: [], normal: [], color: [] })
    const [r, g, bl] = rgb(hex)
    bin.position.push(...a, ...b, ...c)
    bin.normal.push(nx, ny, nz, nx, ny, nz, nx, ny, nz)
    bin.color.push(r, g, bl, r, g, bl, r, g, bl)
  }

  quad(surface: Surface, a: Vec, b: Vec, c: Vec, d: Vec, hex?: string): void {
    this.tri(surface, a, b, c, hex)
    this.tri(surface, a, c, d, hex)
  }

  /** Horizontal polygon seen from above, or from below with `down`. */
  cap(surface: Surface, ring: readonly Point[], y: number, hex?: string, down = false): void {
    const shape = ring.map(([x, z]) => new THREE.Vector2(x, z))
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(shape, [])) {
      const p = [ring[i], ring[j], ring[k]].map(([x, z]): Vec => [x, y, z])
      const up = (p[1][2] - p[0][2]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][2] - p[0][2]) > 0
      if (up !== down) this.tri(surface, p[0], p[1], p[2], hex)
      else this.tri(surface, p[0], p[2], p[1], hex)
    }
  }

  /** Vertical face from p to q. The outside is to the right of p to q, seen from above with x right and z up. */
  wall(surface: Surface, p: Point, q: Point, y0: number, y1: number, hex?: string): void {
    this.quad(surface, [q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], hex)
  }

  /** Box with its long side along the unit direction u. */
  box(surface: Surface, x: number, y: number, z: number, u: Point, length: number, height: number, width: number, hex?: string): void {
    const at = (l: number, w: number): Point => [x + u[0] * l + u[1] * w, z + u[1] * l - u[0] * w]
    const l = length / 2, w = width / 2
    const ring = [at(-l, w), at(l, w), at(l, -w), at(-l, -w)]
    for (let i = 0; i < 4; i++) this.wall(surface, ring[i], ring[(i + 1) % 4], y, y + height, hex)
    this.cap(surface, ring, y + height, hex)
    if (y > 1) this.cap(surface, ring, y, hex, true)
  }

  /** Square bar between two points. */
  bar(surface: Surface, a: Vec, b: Vec, size: number, hex?: string): void {
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
    const side = new THREE.Vector3(dir.z, 0, -dir.x)
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
    side.normalize().multiplyScalar(size / 2)
    const up = new THREE.Vector3().crossVectors(dir, side).normalize().multiplyScalar(size / 2)
    const corner = (p: Vec, i: number): Vec => {
      const s = i === 0 || i === 3 ? 1 : -1, t = i < 2 ? 1 : -1
      return [p[0] + side.x * s + up.x * t, p[1] + side.y * s + up.y * t, p[2] + side.z * s + up.z * t]
    }
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.quad(surface, corner(a, i), corner(a, j), corner(b, j), corner(b, i), hex)
    }
  }

  /** A coloured geometry that points along +z, turned to the direction u. */
  shape(surface: Surface, geometry: THREE.BufferGeometry, x: number, y: number, z: number, u: Point, hex: number): void {
    const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal'), c = geometry.getAttribute('color'), tone = new THREE.Color(hex)
    let bin = this.bins.get(surface)
    if (!bin) this.bins.set(surface, bin = { position: [], normal: [], color: [] })
    for (let i = 0; i < p.count; i++) {
      bin.position.push(x + u[1] * p.getX(i) + u[0] * p.getZ(i), y + p.getY(i), z - u[0] * p.getX(i) + u[1] * p.getZ(i))
      bin.normal.push(u[1] * n.getX(i) + u[0] * n.getZ(i), n.getY(i), -u[0] * n.getX(i) + u[1] * n.getZ(i))
      bin.color.push(tone.r * c.getX(i), tone.g * c.getY(i), tone.b * c.getZ(i))
    }
  }

  /** Double-sided UV-mapped platform signboard (`sign_board` bound by StationBuilder) inside a framed housing. */
  signBoard(x: number, y: number, z: number, u: Point, width: number, height: number, thickness: number, frameHex: string): void {
    this.box('paint', x, y, z, u, width + 0.08, height + 0.06, thickness, frameHex)
    const hw = width * 0.5
    const off = thickness * 0.5 + 0.014
    const y0 = y + 0.03
    const y1 = y + 0.03 + height
    let bin = this.bins.get('sign_board')
    if (!bin) this.bins.set('sign_board', bin = { position: [], normal: [], color: [], uv: [] })
    const uvOut = (bin.uv ??= [])
    const pushQuad = (bl: Vec, br: Vec, tr: Vec, tl: Vec, nx: number, nz: number) => {
      bin!.position.push(...bl, ...br, ...tr, ...bl, ...tr, ...tl)
      bin!.normal.push(nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz, nx, 0, nz)
      bin!.color.push(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1)
      // glTF flipY=false: v=0 is top (y1), v=1 is bottom (y0)
      uvOut.push(0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0)
    }
    // Face A: normal (-u[1], 0, u[0]), viewer's right = +u, left = -u
    const nAx = -u[1], nAz = u[0]
    pushQuad(
      [x - u[0] * hw + nAx * off, y0, z - u[1] * hw + nAz * off],
      [x + u[0] * hw + nAx * off, y0, z + u[1] * hw + nAz * off],
      [x + u[0] * hw + nAx * off, y1, z + u[1] * hw + nAz * off],
      [x - u[0] * hw + nAx * off, y1, z - u[1] * hw + nAz * off],
      nAx,
      nAz
    )
    // Face B: normal (+u[1], 0, -u[0]), viewer's right = -u, left = +u
    const nBx = u[1], nBz = -u[0]
    pushQuad(
      [x + u[0] * hw + nBx * off, y0, z + u[1] * hw + nBz * off],
      [x - u[0] * hw + nBx * off, y0, z - u[1] * hw + nBz * off],
      [x - u[0] * hw + nBx * off, y1, z - u[1] * hw + nBz * off],
      [x + u[0] * hw + nBx * off, y1, z + u[1] * hw + nBz * off],
      nBx,
      nBz
    )
  }

  build(name: string): THREE.Group {
    const group = new THREE.Group()
    for (const [surface, { position, normal, color, uv }] of this.bins) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
      if (uv) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      const mesh = new THREE.Mesh(geometry, material(surface))
      mesh.name = `${name}_${surface}`
      group.add(mesh)
    }
    group.name = name
    return group
  }
}

export interface WindowStyle { width: number; height: number; pitch: number; sill: number; frame: string; detail: boolean }

/** A row of windows on the face from p to q. */
export function windows(m: PartMesher, p: Point, q: Point, floorY: number, style: WindowStyle, doorAt = -1): void {
  const length = Math.hypot(q[0] - p[0], q[1] - p[1]), count = Math.floor((length - 0.8) / style.pitch)
  if (count < 1) return
  const u: Point = [(q[0] - p[0]) / length, (q[1] - p[1]) / length], out: Point = [u[1], -u[0]]
  const spot = (l: number, off: number): Point => [p[0] + u[0] * l + out[0] * off, p[1] + u[1] * l + out[1] * off]
  for (let i = 0; i < count; i++) {
    const centre = length / 2 + (i - (count - 1) / 2) * style.pitch, half = style.width / 2
    const door = i === doorAt, y0 = floorY + (door ? 0.05 : style.sill), y1 = floorY + style.sill + style.height
    if (style.detail) {
      const [x, z] = spot(centre, 0.02)
      m.box('paint', x, y0 - 0.1, z, u, style.width + 0.24, y1 - y0 + 0.2, 0.1, style.frame)
      if (door) {
        m.wall('paint', spot(centre - half, 0.09), spot(centre + half, 0.09), y0, y1 - 0.5, '#4b3a30')
        m.wall('window_glow', spot(centre - half, 0.09), spot(centre + half, 0.09), y1 - 0.5, y1)
        continue
      }
      m.wall('window_glow', spot(centre - half, 0.09), spot(centre + half, 0.09), y0, y1)
      const mid = (y0 + y1) / 2
      m.wall('paint', spot(centre - half, 0.11), spot(centre + half, 0.11), mid - 0.03, mid + 0.03, style.frame)
      if (style.width > 1.3) m.wall('paint', spot(centre - 0.03, 0.11), spot(centre + 0.03, 0.11), y0, y1, style.frame)
    } else {
      m.wall('paint', spot(centre - half - 0.1, 0.03), spot(centre + half + 0.1, 0.03), y0 - 0.1, y1 + 0.1, style.frame)
      m.wall('window_glow', spot(centre - half, 0.06), spot(centre + half, 0.06), y0, y1)
    }
  }
}

export interface Rect { x: number; z: number; u: Point; length: number; width: number }

/** Rectangles that cover an outline with right angles. An outline with other angles gives none, or its bounds. */
export function rectangles(ring: readonly Point[], bounds = false): Rect[] {
  let u: Point = [1, 0], longest = 0
  ring.forEach(([x, z], i) => {
    const [a, b] = ring[(i + 1) % ring.length], length = Math.hypot(a - x, b - z)
    if (length > longest) { longest = length; u = [(a - x) / length, (b - z) / length] }
  })
  const local = ring.map(([x, z]): Point => [x * u[0] + z * u[1], x * u[1] - z * u[0]])
  const whole = (): Rect[] => {
    if (!bounds) return []
    const a = local.map(p => p[0]), b = local.map(p => p[1]), x0 = Math.min(...a), x1 = Math.max(...a), y0 = Math.min(...b), y1 = Math.max(...b)
    return [box(x0, x1, y0, y1)]
  }
  const box = (x0: number, x1: number, y0: number, y1: number): Rect => {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = x1 - x0, h = y1 - y0, x = cx * u[0] + cy * u[1], z = cx * u[1] - cy * u[0]
    return w >= h ? { x, z, u, length: w, width: h } : { x, z, u: [u[1], -u[0]], length: h, width: w }
  }
  const cuts = (axis: 0 | 1) => [...local].map(p => p[axis]).sort((a, b) => a - b)
    .reduce<number[]>((out, v) => out.length && v - out.at(-1)! < 0.7 ? out : [...out, v], [])
  const xs = cuts(0), ys = cuts(1), nx = xs.length - 1, ny = ys.length - 1
  if (nx < 1 || ny < 1 || nx * ny > 90) return whole()
  const size = Math.abs(local.reduce((sum, [x, y], i) => {
    const [a, b] = local[(i + 1) % local.length]
    return sum + x * b - a * y
  }, 0)) / 2
  const inside = Array.from({ length: nx }, (_, i) => Array.from({ length: ny }, (_, j) =>
    contains(local, (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)))
  const covered = inside.map(row => row.map(() => false))
  let total = 0
  inside.forEach((row, i) => row.forEach((on, j) => { if (on) total += (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]) }))
  if (Math.abs(total / size - 1) > 0.12) return whole()
  const out: Rect[] = []
  for (let guard = 0; guard < 8; guard++) {
    let best = 1, pick: number[] | null = null
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = i; k < nx; k++) for (let l = j; l < ny; l++) {
      let fresh = 0, ok = true
      for (let a = i; ok && a <= k; a++) for (let b = j; b <= l; b++) {
        if (!inside[a][b]) { ok = false; break }
        if (!covered[a][b]) fresh += (xs[a + 1] - xs[a]) * (ys[b + 1] - ys[b])
      }
      if (ok && fresh > best) { best = fresh; pick = [i, j, k, l] }
    }
    if (!pick) break
    const [i, j, k, l] = pick
    for (let a = i; a <= k; a++) for (let b = j; b <= l; b++) covered[a][b] = true
    out.push(box(xs[i], xs[k + 1], ys[j], ys[l + 1]))
  }
  return out
}

export function contains(ring: readonly Point[], x: number, z: number): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i], [c, d] = ring[j]
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) inside = !inside
  }
  return inside
}

export interface RoofStyle { shape: 'gable' | 'hip'; pitch: number; eave: number; color?: string; wall: Surface; wallColor: string; trim: string }

/** Pitched roof on one rectangle. The long side carries the ridge. */
export function pitchedRoof(m: PartMesher, r: Rect, y: number, style: RoofStyle): number {
  const L = r.length / 2 + style.eave, W = r.width / 2 + style.eave, rise = (r.width / 2) * style.pitch, drop = style.eave * style.pitch
  const at = (l: number, w: number, h: number): Vec => [r.x + r.u[0] * l - r.u[1] * w, h, r.z + r.u[1] * l + r.u[0] * w]
  const ridge = style.shape === 'hip' ? Math.max(0, L - W) : L, low = y - drop, top = y + rise
  const surface: Surface = style.color ? 'paint' : 'roof_slate'
  for (const s of [1, -1]) {
    const eave = [at(-L * s, W * s, low), at(L * s, W * s, low)] as const
    m.quad(surface, eave[0], eave[1], at(ridge * s, 0, top), at(-ridge * s, 0, top), style.color)
    const down = 0.18
    m.quad('paint', at(-L * s, W * s, low - down), at(L * s, W * s, low - down), eave[1], eave[0], style.trim)
    if (style.shape === 'hip') {
      m.tri(surface, at(L * s, W * s, low), at(L * s, -W * s, low), at(ridge * s, 0, top), style.color)
      m.quad('paint', at(L * s, W * s, low - down), at(L * s, -W * s, low - down), at(L * s, -W * s, low), at(L * s, W * s, low), style.trim)
    } else {
      const l = r.length / 2 * s, w = r.width / 2 * s
      m.tri(style.wall, at(l, w, y), at(l, -w, y), at(l, 0, top), style.wallColor)
      for (const side of [1, -1]) m.bar('paint', at(L * s, W * side, low - 0.08), at(L * s, 0, top - 0.08), 0.18, style.trim)
    }
  }
  if (style.eave > 0.3) m.cap('paint', [at(-L, W, 0), at(L, W, 0), at(L, -W, 0), at(-L, -W, 0)].map(([x, , z]): Point => [x, z]), low - 0.18, style.trim, true)
  return top
}

export function cupola(m: PartMesher, x: number, y: number, z: number, u: Point, wall: string): void {
  m.box('siding', x, y, z, u, 1.7, 1.9, 1.7, wall)
  const half = 0.86
  for (const [a, b] of [[u, [u[1], -u[0]]], [[u[1], -u[0]], u]] as [Point, Point][]) for (const s of [1, -1]) {
    m.box('paint', x + a[0] * half * s, y + 0.7, z + a[1] * half * s, b, 1.0, 0.8, 0.06, '#5d6468')
  }
  pitchedRoof(m, { x, z, u, length: 1.7, width: 1.7 }, y + 1.9, { shape: 'hip', pitch: 1.1, eave: 0.25, wall: 'siding', wallColor: wall, trim: wall })
}

export const IRON = '#2f3338'
let carShape: THREE.BufferGeometry | null = null

/** Compact 56-triangle car silhouette for merged station parking lots (keeps station mesh triangle count within budget). */
function createCompactCarGeometry(): THREE.BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const extrude = (profile: [number, number][], w: number, side: number, top: (i: number) => number) => {
    const cz = profile.reduce((a, p) => a + p[0], 0) / profile.length
    const cy = profile.reduce((a, p) => a + p[1], 0) / profile.length
    const tri = (a: number[], b: number[], c: number[], g: number) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      const mx = (a[0] + b[0] + c[0]) / 3, my = (a[1] + b[1] + c[1]) / 3 - cy, mz = (a[2] + b[2] + c[2]) / 3 - cz
      for (const v of nx * mx + ny * my + nz * mz >= 0 ? [a, b, c] : [a, c, b]) pos.push(...v)
      for (let k = 0; k < 3; k++) col.push(g, g, g)
    }
    const h = w / 2
    for (const x of [-h, h]) for (let i = 1; i + 1 < profile.length; i++) tri([x, profile[0][1], profile[0][0]], [x, profile[i][1], profile[i][0]], [x, profile[i + 1][1], profile[i + 1][0]], side)
    for (let i = 0; i < profile.length; i++) {
      const [z0, y0] = profile[i], [z1, y1] = profile[(i + 1) % profile.length], g = top(i) >= 0 ? top(i) : side
      tri([-h, y0, z0], [h, y0, z0], [h, y1, z1], g)
      tri([-h, y0, z0], [h, y1, z1], [-h, y1, z1], g)
    }
  }
  extrude([[-2.15, 0.32], [2.15, 0.32], [2.15, 0.74], [1.25, 0.95], [-1.85, 0.95], [-2.15, 0.82]], 1.76, 1, () => -1)
  extrude([[1.12, 0.95], [0.3, 1.43], [-1.15, 1.43], [-1.72, 0.95]], 1.52, 0.13, (i) => (i === 1 ? 1 : -1))
  for (const z of [1.35, -1.35]) {
    const axle = new THREE.BoxGeometry(1.84, 0.58, 0.64).translate(0, 0.29, z).toNonIndexed()
    const p = axle.getAttribute('position').array as Float32Array
    for (let i = 0; i < p.length; i++) pos.push(p[i])
    for (let i = 0; i < p.length / 3; i++) col.push(0.07, 0.07, 0.07)
    axle.dispose()
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

/** The parked car of the station kits. */
export function car(m: PartMesher, x: number, y: number, z: number, u: Point, seed: number): void {
  carShape ??= createCompactCarGeometry()
  m.shape('paint', carShape, x, y, z, u, STREET_CAR_COLOURS[Math.floor(seed * STREET_CAR_COLOURS.length) % STREET_CAR_COLOURS.length])
}

export function lamp(m: PartMesher, x: number, y: number, z: number, toTrack: Point): void {
  m.box('paint', x, y, z, [1, 0], 0.13, 5.4, 0.13, IRON)
  m.bar('paint', [x, y + 5.3, z], [x + toTrack[0] * 0.9, y + 5.45, z + toTrack[1] * 0.9], 0.08, IRON)
  m.box('paint', x + toTrack[0] * 0.95, y + 5.42, z + toTrack[1] * 0.95, toTrack, 0.6, 0.1, 0.28, IRON)
  m.box('lamp_glow', x + toTrack[0] * 0.95, y + 5.38, z + toTrack[1] * 0.95, toTrack, 0.5, 0.05, 0.2)
}

export function bench(m: PartMesher, x: number, y: number, z: number, u: Point): void {
  m.box('paint', x, y + 0.42, z, u, 1.8, 0.07, 0.46, '#6b4f38')
  m.box('paint', x + u[1] * 0.22, y + 0.6, z - u[0] * 0.22, u, 1.8, 0.34, 0.06, '#6b4f38')
  for (const l of [-0.75, 0.75]) m.box('paint', x + u[0] * l, y, z + u[1] * l, u, 0.07, 0.42, 0.42, IRON)
}
