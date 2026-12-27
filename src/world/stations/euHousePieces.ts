import * as THREE from 'three/webgpu'
import type { EuHousePaint, EuOutline } from './euHouseKit'
import { matchEuHouse, type EuHouseOutline, type EuHouseSlot } from './euHouseMatch'
import { yardOf, type YardGround } from './euYards'
import { accToGeometry, newAcc, pick, type Acc, type TownLook } from './StationKitGeometry'
import { TOWN_LOOKS, type TownLookName } from './townLooks'

/** Houses this near to a European line are Blender models while the train is within `NEAR_M` of their piece of the line. */
export const EU_HOUSE_REACH_M = 220
export const EU_YARD_REACH_M = 120
const PIECE_M = 600
/** From the middle of a piece to its corner. */
const PIECE_RADIUS_M = PIECE_M * Math.SQRT1_2
const NEAR_M = 900
const DROP_M = 2_000
/** A higher house from a map outline has a flat roof. */
const TILED_UNTIL_M = 15

interface Piece {
  x: number
  z: number
  slots: (EuHouseSlot & EuHousePaint)[]
  outlines: EuOutline[]
  acc: Acc | null
  far?: THREE.Mesh
  models?: THREE.Mesh[]
  loading?: boolean
}

export interface EuHome extends Omit<EuHouseOutline, 'look' | 'flat' | 'hipped' | 'seed'> {
  /** Metres beside the line. */
  aside: number
  /** The real outline, for a house that no model fits. */
  xs: number[]
  zs: number[]
  /** Whether the outline is close to a box. */
  box: boolean
  seed: number
  look: TownLookName | undefined
  /** A house of its own gets a yard. */
  yard: boolean
}

/** The houses near a European line, piece by piece: models near the train, and the plain houses far away or while the models load. */
export class EuHousePieces {
  private readonly pieces = new Map<string, Piece>()
  private readonly taken = new Set<string>()
  private gone = false

  constructor(private readonly group: THREE.Group, private readonly name: string, private readonly uDaylight: THREE.Node<'float'> | undefined, private readonly ground: YardGround, private readonly farUntilM = Infinity) {}

  /** Takes a house near the line. The plain house then goes into `acc`, with the roof of `roofKind`. */
  take(h: EuHome): { acc: Acc; roofKind: EuHouseSlot['roofKind'] } | null {
    if (Math.abs(h.aside) > EU_HOUSE_REACH_M) return null
    const look: TownLook = TOWN_LOOKS[h.look ?? 'zurichsee'], slot = h.box ? matchEuHouse({ ...h, flat: look.flat ?? 0.2, hipped: look.hipped }) : null
    const i = Math.floor(h.x / PIECE_M), j = Math.floor(h.z / PIECE_M), key = `${i},${j}`
    let piece = this.pieces.get(key)
    if (!piece) this.pieces.set(key, (piece = { x: (i + 0.5) * PIECE_M, z: (j + 0.5) * PIECE_M, slots: [], outlines: [], acc: newAcc() }))
    const works = slot ? slot.id.startsWith('hall') : ((h.flags >> 2) & 7) === 4
    const paint = { wall: pick((works && look.industrialWalls) || look.walls, h.seed * 7 + 3), roof: pick(look.roofs, h.seed * 3 + 1) }
    if (!slot) {
      piece.outlines.push({ ...paint, xs: h.xs, zs: h.zs, heightM: h.heightM, baseY: h.baseY, groundY: h.groundY, seed: h.seed, tiled: !works && (h.flags & 3) !== 1 && h.heightM < TILED_UNTIL_M })
      return { acc: piece.acc!, roofKind: 1 }
    }
    piece.slots.push({ ...slot, ...paint })
    if (h.yard && Math.abs(h.aside) < EU_YARD_REACH_M) piece.slots.push(...yardOf(slot, h.look !== undefined && h.look !== 'zurichsee', this.ground, this.taken))
    return { acc: piece.acc!, roofKind: slot.roofKind }
  }

  /** Turns the plain houses into meshes with `add`. */
  *build(add: (geometry: THREE.BufferGeometry, piece: string) => THREE.Mesh): Generator<void, void, void> {
    for (const [n, p] of this.pieces) {
      p.far = add(accToGeometry(p.acc!), n)
      p.acc = null
      yield
    }
  }

  /** `x`, `z`: the train in the axes of the group. */
  show(x: number, z: number): void {
    for (const [n, p] of this.pieces) {
      const away = Math.max(0, Math.hypot(x - p.x, z - p.z) - PIECE_RADIUS_M), near = away < NEAR_M
      if (p.models && away > DROP_M) {
        for (const m of p.models) {
          m.removeFromParent()
          m.geometry.dispose()
          if (m instanceof THREE.InstancedMesh) m.dispose()
        }
        p.models = undefined
      }
      if (near && !p.models && !p.loading && p.far) {
        p.loading = true
        void import('./euHouseKit').then((kit) => kit.buildEuHouses(p.slots, p.outlines, this.uDaylight, `${this.name}_${n}`)).then((meshes) => {
          if (this.gone) {
            for (const m of meshes) m.geometry.dispose()
            return
          }
          p.models = meshes
          for (const m of meshes) this.group.add(m)
          p.loading = false
        }, (err) => { console.warn('[EuHousePieces] the models failed, the plain houses stay:', err) })
      }
      const detailed = near && Boolean(p.models)
      if (p.far) p.far.visible = !detailed && away < this.farUntilM
      for (const m of p.models ?? []) m.visible = detailed
    }
  }

  dispose(): void {
    this.gone = true
    for (const p of this.pieces.values()) {
      p.far?.geometry.dispose()
      for (const m of p.models ?? []) {
        m.geometry.dispose()
        if (m instanceof THREE.InstancedMesh) m.dispose()
      }
    }
    this.pieces.clear()
  }
}
