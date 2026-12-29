import * as THREE from 'three/webgpu'
import { SURF_PLAIN, box, pushVert, rgb, type Acc } from './StationKitGeometry'
import type { GreatBridge } from '../measuredLine'

/** Point of the bridge: metres along from the middle, metres right of the travelled track, metres over its rail. */
export type BridgePoint = (along: number, right: number, up: number) => THREE.Vector3

const STONE = rgb(0x8f877a)
const STEEL = rgb(0x93a3a8)
/** Middle of the two tracks, right of the travelled one. */
const AXIS_M = 2.1
const DECK_HALF_M = 5.4
/** The ballast of the track lies on the deck. */
const DECK_TOP_M = -0.55
const DECK_DEPTH_M = 1.4
const PANEL_M = 10

type Colour = [number, number, number]

/** A bar of rectangular section between two points. */
function bar(acc: Acc, a: THREE.Vector3, b: THREE.Vector3, width: number, height: number, c: Colour): void {
  const axis = b.clone().sub(a).normalize()
  const side = new THREE.Vector3().crossVectors(axis, Math.abs(axis.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize()
  const top = new THREE.Vector3().crossVectors(side, axis).normalize()
  const corner = (p: THREE.Vector3, u: number, v: number) => p.clone().addScaledVector(side, (u * width) / 2).addScaledVector(top, (v * height) / 2)
  const face = (p: THREE.Vector3[], n: THREE.Vector3) => {
    const turn = new THREE.Vector3().crossVectors(p[1].clone().sub(p[0]), p[2].clone().sub(p[0]))
    const i = (turn.dot(n) < 0 ? [...p].reverse() : p).map((v) => pushVert(acc, v.x, v.y, v.z, n.x, n.y, n.z, c, SURF_PLAIN))
    acc.idx.push(i[0], i[1], i[2], i[0], i[2], i[3])
  }
  for (const v of [-1, 1]) face([corner(a, -1, v), corner(a, 1, v), corner(b, 1, v), corner(b, -1, v)], top.clone().multiplyScalar(v))
  for (const u of [-1, 1]) face([corner(a, u, -1), corner(a, u, 1), corner(b, u, 1), corner(b, u, -1)], side.clone().multiplyScalar(u))
  face([corner(a, -1, -1), corner(a, 1, -1), corner(a, 1, 1), corner(a, -1, 1)], axis.clone().negate())
  face([corner(b, -1, -1), corner(b, 1, -1), corner(b, 1, 1), corner(b, -1, 1)], axis)
}

/** A masonry pier from under the deck down into the ground, wider at its foot. */
function pier(acc: Acc, at: BridgePoint, along: number, halfAlong: number, ground: (x: number, z: number) => number): void {
  const top = at(along, AXIS_M, DECK_TOP_M - DECK_DEPTH_M), ahead = at(along + 1, AXIS_M, 0).sub(at(along, AXIS_M, 0))
  const n = Math.hypot(ahead.x, ahead.z), ux = ahead.x / n, uz = ahead.z / n
  const foot = Math.min(ground(top.x, top.z), top.y - 2) - 3, mid = (top.y + foot) / 2
  box(acc, top.x, top.z, ux, uz, halfAlong, DECK_HALF_M - 0.6, mid, top.y, STONE, SURF_PLAIN)
  box(acc, top.x, top.z, ux, uz, halfAlong * 1.35, DECK_HALF_M + 0.4, foot, mid, STONE, SURF_PLAIN)
}

/**
 * A steel tied arch over a gorge, with masonry piers and a stone arch approach on each side (the Trisanna bridge).
 * The arch rises over the deck; the train runs between its two ribs.
 */
export function buildGreatBridge(acc: Acc, bridge: GreatBridge, at: BridgePoint, ground: (x: number, z: number) => number): void {
  const half = bridge.spanM / 2, first = -half - bridge.beforeM, last = half + bridge.afterM
  const panels = Math.ceil((last - first) / PANEL_M), step = (last - first) / panels
  for (let i = 0; i < panels; i++) {
    const a = first + i * step, b = a + step
    bar(acc, at(a, AXIS_M, DECK_TOP_M - DECK_DEPTH_M / 2), at(b, AXIS_M, DECK_TOP_M - DECK_DEPTH_M / 2), DECK_HALF_M * 2, DECK_DEPTH_M, STONE)
    for (const side of [-1, 1]) {
      const right = AXIS_M + side * DECK_HALF_M
      bar(acc, at(a, right, 0.45), at(b, right, 0.45), 0.12, 0.12, STEEL)
      const posts = Math.max(1, Math.ceil(step / 3.5))
      for (let p = 0; p < posts; p++) {
        const along = a + (p * step) / posts
        bar(acc, at(along, right, DECK_TOP_M), at(along, right, 0.45), 0.10, 0.10, STEEL)
      }
      if (i === panels - 1) bar(acc, at(b, right, DECK_TOP_M), at(b, right, 0.45), 0.10, 0.10, STEEL)
    }
  }

  const ribs = Math.round(bridge.spanM / PANEL_M)
  const rise = (i: number) => DECK_TOP_M + bridge.riseM * 4 * (i / ribs) * (1 - i / ribs)
  const along = (i: number) => -half + (i * bridge.spanM) / ribs
  for (const side of [-1, 1]) {
    const right = AXIS_M + side * (DECK_HALF_M - 0.2)
    for (let i = 0; i < ribs; i++) bar(acc, at(along(i), right, rise(i)), at(along(i + 1), right, rise(i + 1)), 1.1, 1.6, STEEL)
    for (let i = 1; i < ribs; i++) bar(acc, at(along(i), right, DECK_TOP_M), at(along(i), right, rise(i)), 0.34, 0.34, STEEL)
  }
  for (let i = 1; i < ribs; i++) {
    if (rise(i) > 7) bar(acc, at(along(i), AXIS_M - DECK_HALF_M, rise(i)), at(along(i), AXIS_M + DECK_HALF_M, rise(i)), 0.3, 0.3, STEEL)
  }

  for (const end of [-half, half]) pier(acc, at, end, 3.2, ground)
  for (const [from, length] of [[first, bridge.beforeM], [half, bridge.afterM]] as const) {
    const bay = length / 2, radius = bay / 2 - 1.5, spring = DECK_TOP_M - DECK_DEPTH_M - radius - 0.8
    pier(acc, at, from + bay, 1.5, ground)
    pier(acc, at, from === first ? first : last, 1.5, ground)
    for (const centre of [from + bay / 2, from + bay * 1.5]) {
      for (let k = 0; k < 8; k++) {
        const [a, b] = [Math.PI * (k / 8), Math.PI * ((k + 1) / 8)].map((t) => at(centre - Math.cos(t) * radius, AXIS_M, spring + Math.sin(t) * radius))
        bar(acc, a, b, DECK_HALF_M * 2 - 1, 0.9, STONE)
        const x = centre - Math.cos(Math.PI * ((k + 0.5) / 8)) * radius, low = spring + Math.sin(Math.PI * ((k + 0.5) / 8)) * radius
        bar(acc, at(x, AXIS_M, low), at(x, AXIS_M, DECK_TOP_M - DECK_DEPTH_M), DECK_HALF_M * 2 - 1.2, radius / 3, STONE)
      }
    }
  }
}
