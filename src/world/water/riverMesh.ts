import type * as THREE from 'three/webgpu'
import { riverBedShare, riverSpot, type River } from '../rivers'
import { waterGeometry } from './waterMaterial'

export interface RiverGround {
  evaluateWorldSurface(x: number, z: number): { nearestS: number; lateralM: number }
  riverY?(river: River, at: number, baseS: number): number
}

/** The sheet goes on under the bank, so that the land cuts its edge. */
const UNDER_BANK_M = 4
/** Out where the land has no bed the water lies on it. */
const LIFT_M = 0.5
/** A river does not climb. Far out, the bends of the game carry it up a hill: that piece is left out. */
const MAX_FALL = 0.05
/** Where its bed ends the water comes up onto the land: a slope there, no gap. */
const MAX_FALL_AT_BED_END = 0.16

/** The water of one river between two distances of its line, or null where none of it is in the land. */
export function riverGeometry(river: River, fromM: number, toM: number, baseS: number, world: (past: number, lateralM: number) => { x: number; z: number }, surface: RiverGround, drawn: (x: number, z: number) => number, anchor: THREE.Vector3): THREE.BufferGeometry | null {
  const position: number[] = [], flow: number[] = [], index: number[] = [], { points, halfM } = river
  const speed = river.alpine ? 1.35 + halfM * 0.03 : Math.max(0.75, 1.35 - halfM * 0.01)
  let before: { first: number; y: number; x: number; z: number; bed: number } | null = null
  for (let i = 0; i < points.length; i++) {
    const [past, lateralM] = points[i]
    if (past < fromM - 400 || past > toM + 400) { before = null; continue }
    const at = world(past, lateralM), a = world(...points[Math.max(0, i - 1)]), b = world(...points[Math.min(points.length - 1, i + 1)]), n = Math.hypot(b.x - a.x, b.z - a.z) || 1
    const own = surface.evaluateWorldSurface(at.x, at.z), spot = riverSpot(own.nearestS, own.lateralM)
    // The bend of the game line is not that of the map: a far river can fold onto the line.
    if (spot?.river !== river || spot.out > -halfM * 0.4) { before = null; continue }
    const wide = halfM + UNDER_BANK_M, px = (-(b.z - a.z) / n) * wide, pz = ((b.x - a.x) / n) * wide, bed = riverBedShare(own.lateralM, river)
    const land = bed < 1 ? Math.max(drawn(at.x, at.z), Math.min(drawn(at.x + px, at.z + pz), drawn(at.x - px, at.z - pz))) + LIFT_M : 0
    const y = (surface.riverY?.(river, i, baseS) ?? land) * bed + land * (1 - bed)
    if (!Number.isFinite(y)) { before = null; continue }
    const first = position.length / 3
    for (const f of [1, 0, -1]) {
      position.push(at.x + px * f - anchor.x, y - anchor.y, at.z + pz * f - anchor.z)
      flow.push(((b.x - a.x) / n) * speed, ((b.z - a.z) / n) * speed)
    }
    if (before && points[i - 1][0] >= fromM && points[i - 1][0] < toM && (Math.min(bed, before.bed) === 1 || Math.abs(y - before.y) < (Math.max(bed, before.bed) > 0 ? MAX_FALL_AT_BED_END : MAX_FALL) * Math.hypot(at.x - before.x, at.z - before.z))) {
      for (const k of [0, 1]) {
        const p = before.first + k, q = first + k
        index.push(p, q, p + 1, p + 1, q, q + 1)
      }
    }
    before = { first, y, x: at.x, z: at.z, bed }
  }
  return index.length > 0 ? waterGeometry(position, index, flow) : null
}
