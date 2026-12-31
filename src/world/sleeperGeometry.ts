import * as THREE from 'three/webgpu'
import { GAUGE_HALF_M, SLEEPER_BOX_H_M, SLEEPER_HALF_LENGTH_M } from './trackSection'
import type { SleeperKind } from './trackside/sleepers'

/**
 * Solid sleepers with their plates and clips. x lies across the track, z along it, and the rail seat is the top of a box
 * of `SLEEPER_BOX_H_M`. `aPart`: 0 the sleeper, 1 rusty plate or spike, 2 clip or screw, 3 rail pad.
 */
type V3 = [number, number, number]
const TOP = SLEEPER_BOX_H_M / 2
const RUST = 1, CLIP = 2, PAD = 3

/** True for a pose with a length of its own (the bearers of a switch): it takes no plates, as its rails lie elsewhere. */
export const isLongSleeper = (poses: ArrayLike<number>, o: number): boolean => Math.abs(poses[o + 5] - 1) > 0.008

class Builder {
  private readonly pos: number[] = []
  private readonly nrm: number[] = []
  private readonly part: number[] = []

  quad(a: V3, b: V3, c: V3, d: V3, part: number): void {
    const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize()
    for (const v of [a, b, c, a, c, d]) { this.pos.push(...v); this.nrm.push(n.x, n.y, n.z); this.part.push(part) }
  }

  /** Box without a bottom; the top may be smaller. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, part: number, inset = 0): void {
    const lo: V3[] = [[x0, y0, z0], [x0, y0, z1], [x1, y0, z1], [x1, y0, z0]]
    const hi: V3[] = [[x0 + inset, y1, z0 + inset], [x0 + inset, y1, z1 - inset], [x1 - inset, y1, z1 - inset], [x1 - inset, y1, z0 + inset]]
    this.quad(hi[0], hi[1], hi[2], hi[3], part)
    for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; this.quad(lo[k], lo[n], hi[n], hi[k], part) }
  }

  /** Body from cross-sections [x, top height, half width at the top, half width at the base]. */
  loft(rows: readonly (readonly [number, number, number, number])[]): void {
    const at = ([x, y, top, base]: readonly [number, number, number, number]): V3[] => [[x, -TOP, -base], [x, y, -top], [x, y, top], [x, -TOP, base]]
    for (let i = 1; i < rows.length; i++) {
      const p = at(rows[i - 1]), q = at(rows[i])
      for (let k = 0; k < 3; k++) this.quad(p[k], p[k + 1], q[k + 1], q[k], 0)
    }
    const first = at(rows[0]), last = at(rows[rows.length - 1])
    this.quad(first[3], first[2], first[1], first[0], 0)
    this.quad(last[0], last[1], last[2], last[3], 0)
  }

  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3))
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.part, 1))
    return g
  }
}

const mirrored = (half: readonly (readonly [number, number, number, number])[]): [number, number, number, number][] =>
  [...[...half].reverse().map(([x, y, t, b]): [number, number, number, number] => [-x, y, t, b]), ...half.map(([x, y, t, b]): [number, number, number, number] => [x, y, t, b])]

function build(kind: SleeperKind, long: boolean): THREE.BufferGeometry {
  const b = new Builder(), end = SLEEPER_HALF_LENGTH_M
  if (kind === 'timber') b.loft(mirrored([[end - 0.012, TOP, 0.106, 0.115], [end, TOP - 0.012, 0.1, 0.115]]))
  else if (long) b.loft(mirrored([[end - 0.02, TOP, 0.125, 0.14], [end, TOP - 0.02, 0.12, 0.14]]))
  // Monoblock: a waist between the rail seats and falling ends.
  else b.loft(mirrored([[0.3, TOP - 0.03, 0.095, 0.125], [0.5, TOP, 0.105, 0.14], [0.98, TOP, 0.105, 0.14], [end, TOP - 0.022, 0.1, 0.14]]))
  if (long) return b.done()
  for (const side of [-1, 1]) {
    const seat = side * GAUGE_HALF_M
    if (kind === 'timber') {
      b.box(seat - 0.18, seat + 0.18, TOP, TOP + 0.013, -0.095, 0.095, RUST)
      for (const [u, z] of [[-0.09, 0.05], [0.09, -0.05], [-0.09, -0.055], [0.09, 0.055]]) b.box(seat + u - 0.017, seat + u + 0.017, TOP + 0.013, TOP + 0.043, z - 0.013, z + 0.013, RUST, 0.004)
      continue
    }
    b.box(seat - 0.078, seat + 0.078, TOP, TOP + 0.013, -0.085, 0.085, PAD)
    for (const u of [-1, 1]) {
      const near = seat + u * 0.078, far = seat + u * 0.165, clip = seat + u * 0.052, bolt = seat + u * 0.118
      b.box(Math.min(near, far), Math.max(near, far), TOP, TOP + 0.026, -0.062, 0.062, PAD, 0.006)
      for (const z of [-0.036, 0.036]) b.box(Math.min(clip, far - u * 0.012), Math.max(clip, far - u * 0.012), TOP + 0.026, TOP + 0.043, z - 0.011, z + 0.011, CLIP, 0.004)
      b.box(bolt - 0.02, bolt + 0.02, TOP + 0.026, TOP + 0.064, -0.02, 0.02, CLIP, 0.005)
    }
  }
  return b.done()
}

const shared = new Map<string, THREE.BufferGeometry>()

/** Shared for the life of the page. */
export function sleeperGeometry(kind: SleeperKind, long = false): THREE.BufferGeometry {
  const key = `${kind}${long}`
  let g = shared.get(key)
  if (!g) {
    shared.set(key, g = build(kind, long))
    g.userData.shared = true
  }
  return g
}
