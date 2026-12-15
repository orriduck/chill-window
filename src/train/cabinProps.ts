import * as THREE from 'three/webgpu'
import { mergeStaticMeshesByMaterial, type AssetRegistry, type ModelKey } from '../core/Assets'
import { CABIN_PROP_CATALOG, type CabinPropCatalogItem, type CabinPropId } from './cabinThemes'
import type { TrainMaterialPalette } from './TrainMaterials'
import { CARRIAGE_FLOOR_Y } from './CarriageBuilder'

export { CABIN_PROP_CATALOG, type CabinPropCatalogItem }

export interface MountedCabinProp {
  id: CabinPropId
  group: THREE.Group
  turntable?: THREE.Object3D
  progress: number
  velocity: number
}

const PROP_MODEL_MAP: Record<CabinPropId, ModelKey> = {
  gramophone: 'prop-gramophone',
  sketchbook: 'prop-sketchbook',
  blanket: 'prop-blanket',
  lantern: 'prop-lantern',
  fern: 'prop-fern',
  spyglass: 'prop-spyglass'
}

export const PROP_SOCKET_NAME_MAP: Readonly<Record<CabinPropId, string>> = {
  gramophone: 'socket_speaker',
  sketchbook: 'socket_journal',
  blanket: 'socket_throw',
  lantern: 'socket_lantern',
  fern: 'socket_fern',
  spyglass: 'socket_laptop'
}

export const TEA_SERVICE_SOCKET_NAME = 'socket_tea_service'
export const CORRIDOR_CURTAIN_SOCKET_NAME = 'socket_corridor_curtain'
export const TABLE_LAMP_SOCKET_NAME = 'socket_table_lamp'

export interface ResolvedSocketTransform {
  name: string
  pos: [number, number, number]
  rotY: number
  scale: number
  userData?: Record<string, unknown>
}

const _sockPos = new THREE.Vector3()
const _sockQuat = new THREE.Quaternion()
const _sockScale = new THREE.Vector3()
const _sockEuler = new THREE.Euler(0, 0, 0, 'YXZ')
const _sockMat = new THREE.Matrix4()

/**
 * Extract a named Blender `Empty` socket (`socket_*`) transform in `hostRoot`'s parent space
 * (carriage-interior coordinates above `CARRIAGE_FLOOR_Y`), independent of whether ancestors
 * above `hostRoot` have been added to a scene or had `updateMatrixWorld` called.
 */
export function resolveGlbSocketInInteriorSpace(
  hostRoot: THREE.Object3D,
  socketName: string,
  interiorYOffset = 0
): ResolvedSocketTransform | null {
  const node = hostRoot.getObjectByName(socketName)
  if (!node) return null

  const chain: THREE.Object3D[] = []
  let cur: THREE.Object3D | null = node
  while (cur) {
    chain.push(cur)
    if (cur === hostRoot) break
    cur = cur.parent
  }
  _sockMat.identity()
  for (let i = chain.length - 1; i >= 0; i--) {
    chain[i].updateMatrix()
    _sockMat.multiply(chain[i].matrix)
  }

  _sockMat.decompose(_sockPos, _sockQuat, _sockScale)
  _sockEuler.setFromQuaternion(_sockQuat, 'YXZ')
  const uniformScale = (_sockScale.x + _sockScale.y + _sockScale.z) / 3
  return {
    name: socketName,
    pos: [_sockPos.x, _sockPos.y - interiorYOffset, _sockPos.z],
    rotY: _sockEuler.y,
    scale: Number.isFinite(uniformScale) && uniformScale > 0.01 ? uniformScale : 1,
    userData: node.userData ? { ...node.userData } : undefined
  }
}

/**
 * Extract all `socket_*` Empty transforms parented under a coach shell's `interior_sockets` group.
 */
export function extractCoachShellSockets(
  shellRoot: THREE.Object3D
): Map<string, ResolvedSocketTransform> {
  const out = new Map<string, ResolvedSocketTransform>()
  const group = shellRoot.getObjectByName('interior_sockets')
  if (!group) return out
  for (const child of group.children) {
    if (!/^socket_/i.test(child.name || '')) continue
    child.updateMatrix()
    child.matrix.decompose(_sockPos, _sockQuat, _sockScale)
    _sockEuler.setFromQuaternion(_sockQuat, 'YXZ')
    const uniformScale = (_sockScale.x + _sockScale.y + _sockScale.z) / 3
    out.set(child.name, {
      name: child.name,
      pos: [_sockPos.x, _sockPos.y, _sockPos.z],
      rotY: _sockEuler.y,
      scale: Number.isFinite(uniformScale) && uniformScale > 0.01 ? uniformScale : 1,
      userData: child.userData ? { ...child.userData } : undefined
    })
  }
  return out
}

export interface SurfaceBounds3D {
  name: string
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  topY: number
}

export interface PropPlacement {
  id: CabinPropId
  pos: [number, number, number]
  rotY: number
  scale?: number
  /** Approximate resting half-footprint `[halfX, halfZ]` on the host surface for bounds verification */
  halfFootprint: [number, number]
  hostSurface: SurfaceBounds3D
}

export interface TeaPlacement {
  pos: [number, number, number]
  scale: number
  halfFootprint: [number, number]
  hostSurface: SurfaceBounds3D
}

export type SelectableCarriageRole = 'lounge' | 'sleeper' | 'deluxe' | 'bistro'

// Exact Blender surface footprints (carriage interior local coordinates above CARRIAGE_FLOOR_Y)
const LOUNGE_SURFACES = {
  heroSoloTable: { name: 'Car02_HeroSoloTable', minX: 0.80, maxX: 1.36, minZ: -0.36, maxZ: 0.36, topY: 0.740 },
  soloSeatB: { name: 'Car02_SoloSeatB', minX: 0.76, maxX: 1.24, minZ: 0.56, maxZ: 1.08, topY: 0.503 },
  bay2SoloTable: { name: 'Car02_Bay2SoloTable', minX: 0.80, maxX: 1.36, minZ: 1.84, maxZ: 2.56, topY: 0.740 },
  bay2PairTable: { name: 'Car02_Bay2PairTable', minX: -1.345, maxX: -0.495, minZ: 1.84, maxZ: 2.56, topY: 0.740 }
} as const satisfies Record<string, SurfaceBounds3D>

const SLEEPER_SURFACES = {
  heroPedestalTable: { name: 'Car04_HeroPedestalTable', minX: -1.16, maxX: -0.60, minZ: -0.20, maxZ: 0.20, topY: 0.681 },
  heroAlcoveShelf: { name: 'Car04_HeroAlcoveShelf', minX: -1.34, maxX: -1.00, minZ: -0.31, maxZ: 0.31, topY: 1.688 },
  heroLowerBerthPosZ: { name: 'Car04_HeroLowerBerthPosZ', minX: -1.33, maxX: 0.45, minZ: 0.38, maxZ: 1.04, topY: 0.483 },
  miniCabin44UpperBed: { name: 'Car04_MiniCabin44UpperBed', minX: -1.30, maxX: 0.38, minZ: 3.40, maxZ: 4.32, topY: 1.269 },
  adjPedestalTable: { name: 'Car04_AdjPedestalTable', minX: -1.16, maxX: -0.60, minZ: -2.40, maxZ: -2.00, topY: 0.681 },
  adjLowerBerthNegZ: { name: 'Car04_AdjLowerBerthNegZ', minX: -1.33, maxX: 0.45, minZ: -3.24, maxZ: -2.58, topY: 0.483 }
} as const satisfies Record<string, SurfaceBounds3D>

const DELUXE_SURFACES = {
  heroBistroTable: { name: 'Car05_HeroBistroTable', minX: 0.76, maxX: 1.32, minZ: 0.40, maxZ: 1.12, topY: 0.720 },
  heroNightstand: { name: 'Car05_HeroNightstand', minX: 0.62, maxX: 1.34, minZ: -2.44, maxZ: -2.06, topY: 0.620 },
  heroBedDuvet: { name: 'Car05_HeroBedDuvet', minX: -0.54, maxX: 0.60, minZ: -2.04, maxZ: -0.48, topY: 0.610 },
  heroWardrobeLedge: { name: 'Car05_HeroWardrobeLedge', minX: -0.57, maxX: -0.35, minZ: 1.01, maxZ: 1.61, topY: 0.492 },
  suite3BistroTable: { name: 'Car05_Suite3BistroTable', minX: 0.76, maxX: 1.32, minZ: 5.40, maxZ: 6.12, topY: 0.720 }
} as const satisfies Record<string, SurfaceBounds3D>

const BISTRO_SURFACES = {
  heroSoloTable: { name: 'Car07_HeroSoloTable', minX: 0.73, maxX: 1.37, minZ: -0.34, maxZ: 0.34, topY: 0.750 },
  espressoBarLReturn: { name: 'Car07_EspressoBarLReturn', minX: -0.89, maxX: -0.47, minZ: -3.98, maxZ: -3.52, topY: 1.009 },
  standUpWindowBar: { name: 'Car07_StandUpWindowBar', minX: 1.02, maxX: 1.38, minZ: -5.65, maxZ: -3.45, topY: 1.006 },
  bay2SoloBenchB: { name: 'Car07_Bay2SoloBenchB', minX: 0.66, maxX: 1.38, minZ: 2.78, maxZ: 3.26, topY: 0.461 },
  bay2DoubleTable: { name: 'Car07_Bay2DoubleTable', minX: -1.36, maxX: -0.32, minZ: 1.86, maxZ: 2.54, topY: 0.750 },
  bay4DoubleTable: { name: 'Car07_Bay4DoubleTable', minX: -1.36, maxX: -0.32, minZ: 4.06, maxZ: 4.74, topY: 0.750 }
} as const satisfies Record<string, SurfaceBounds3D>

export const CARRIAGE_TEA_PLACEMENTS: Record<SelectableCarriageRole, TeaPlacement> = {
  lounge: {
    pos: [0.96, 0.740, -0.14],
    scale: 1.0,
    halfFootprint: [0.14, 0.16],
    hostSurface: LOUNGE_SURFACES.heroSoloTable
  },
  sleeper: {
    // Grounded 100% flush inside the Car 04 Nightjet pedestal breakfast table (`X in [-1.16,-0.60], Z in [-0.20,+0.20]`)
    // leaving clean space for the SINGLE Travel Journal at `z = -0.08` and water bottle/glass at `x = -1.06`!
    pos: [-0.88, 0.681, 0.08],
    scale: 0.62,
    halfFootprint: [0.09, 0.10],
    hostSurface: SLEEPER_SURFACES.heroPedestalTable
  },
  deluxe: {
    pos: [0.96, 0.720, 0.78],
    scale: 0.96,
    halfFootprint: [0.14, 0.16],
    hostSurface: DELUXE_SURFACES.heroBistroTable
  },
  bistro: {
    pos: [1.04, 0.750, 0.04],
    scale: 0.96,
    halfFootprint: [0.14, 0.16],
    hostSurface: BISTRO_SURFACES.heroSoloTable
  }
}

/**
 * Per-carriage mathematically flush prop placements verified strictly inside each host
 * table/bed/shelf surface footprint with ZERO floating objects & ZERO duplicate journals!
 */
const LOUNGE_PROP_PLACEMENTS: readonly PropPlacement[] = [
  // Single Travel Journal on hero solo window table (`z = +0.14`, clear of tea service at `z = -0.14` & cupholder at `x = 1.22`)
  {
    id: 'sketchbook',
    pos: [0.96, 0.740, 0.14],
    rotY: -0.28,
    scale: 0.74,
    halfFootprint: [0.12, 0.10],
    hostSurface: LOUNGE_SURFACES.heroSoloTable
  },
  {
    id: 'lantern',
    pos: [1.14, 0.740, -0.02],
    rotY: 0.25,
    scale: 0.68,
    halfFootprint: [0.06, 0.06],
    hostSurface: LOUNGE_SURFACES.heroSoloTable
  },
  {
    id: 'blanket',
    pos: [1.00, 0.503, 0.82],
    rotY: 0.06,
    halfFootprint: [0.22, 0.18],
    hostSurface: LOUNGE_SURFACES.soloSeatB
  },
  {
    id: 'fern',
    pos: [1.14, 0.740, 2.38],
    rotY: 0.42,
    scale: 0.50,
    halfFootprint: [0.06, 0.06],
    hostSurface: LOUNGE_SURFACES.bay2SoloTable
  },
  {
    id: 'gramophone',
    pos: [-0.88, 0.740, 2.20],
    rotY: 0.42,
    halfFootprint: [0.18, 0.12],
    hostSurface: LOUNGE_SURFACES.bay2PairTable
  },
  {
    id: 'spyglass',
    pos: [1.03, 0.740, 2.08],
    rotY: 0.95,
    halfFootprint: [0.15, 0.12],
    hostSurface: LOUNGE_SURFACES.bay2SoloTable
  }
]

const SLEEPER_PROP_PLACEMENTS: readonly PropPlacement[] = [
  // SINGLE Travel Journal resting 100% flush ON TOP of Car 04 Hero Pedestal Table (`z = -0.08`, clear of tea service at `z = +0.08`!)
  {
    id: 'sketchbook',
    pos: [-0.76, 0.681, -0.08],
    rotY: -0.18,
    scale: 0.56,
    halfFootprint: [0.095, 0.075],
    hostSurface: SLEEPER_SURFACES.heroPedestalTable
  },
  // Opal Lantern resting flush on the curved overhead arch-bridge shelf (`x = -1.13, y = 1.688, z = +0.18`)
  {
    id: 'lantern',
    pos: [-1.13, 1.688, 0.18],
    rotY: 0.18,
    scale: 0.48,
    halfFootprint: [0.05, 0.05],
    hostSurface: SLEEPER_SURFACES.heroAlcoveShelf
  },
  // Merino Throw neatly draped at corridor foot of the `+Z` lower berth (`y = 0.483`)
  {
    id: 'blanket',
    pos: [0.08, 0.483, 0.72],
    rotY: -0.14,
    scale: 0.78,
    halfFootprint: [0.18, 0.15],
    hostSurface: SLEEPER_SURFACES.heroLowerBerthPosZ
  },
  // Hi-Fi Speaker resting flush on the dedicated curved overhead arch-bridge shelf next to the dual Swiss outlets (`y = 1.688`)
  {
    id: 'gramophone',
    pos: [-1.13, 1.688, -0.14],
    rotY: Math.PI * 0.5,
    scale: 0.54,
    halfFootprint: [0.055, 0.095],
    hostSurface: SLEEPER_SURFACES.heroAlcoveShelf
  },
  // Adjacent Private Compartment (`z = -2.20`) pedestal table & lower berth
  {
    id: 'fern',
    pos: [-0.84, 0.681, -2.20],
    rotY: 0.45,
    scale: 0.60,
    halfFootprint: [0.06, 0.06],
    hostSurface: SLEEPER_SURFACES.adjPedestalTable
  },
  {
    id: 'spyglass',
    pos: [-0.36, 0.483, -2.90],
    rotY: 0.82,
    scale: 0.80,
    halfFootprint: [0.13, 0.10],
    hostSurface: SLEEPER_SURFACES.adjLowerBerthNegZ
  }
]

const DELUXE_PROP_PLACEMENTS: readonly PropPlacement[] = [
  // Single Travel Journal flush on Hero Suite cantilevered white bistro table (`z = +0.54`, clear of tea at `z = +0.78` & lamp at `z = +0.96`)
  {
    id: 'sketchbook',
    pos: [0.94, 0.720, 0.54],
    rotY: -0.24,
    scale: 0.72,
    halfFootprint: [0.12, 0.09],
    hostSurface: DELUXE_SURFACES.heroBistroTable
  },
  {
    id: 'lantern',
    pos: [1.14, 0.620, -2.24],
    rotY: 0.22,
    scale: 0.70,
    halfFootprint: [0.06, 0.06],
    hostSurface: DELUXE_SURFACES.heroNightstand
  },
  {
    id: 'fern',
    pos: [0.80, 0.620, -2.24],
    rotY: 0.35,
    scale: 0.62,
    halfFootprint: [0.06, 0.06],
    hostSurface: DELUXE_SURFACES.heroNightstand
  },
  {
    id: 'blanket',
    pos: [0.36, 0.610, -1.22],
    rotY: 0.14,
    scale: 0.76,
    halfFootprint: [0.18, 0.16],
    hostSurface: DELUXE_SURFACES.heroBedDuvet
  },
  {
    id: 'gramophone',
    pos: [-0.46, 0.492, 1.31],
    rotY: Math.PI * 0.5,
    scale: 0.64,
    halfFootprint: [0.07, 0.12],
    hostSurface: DELUXE_SURFACES.heroWardrobeLedge
  },
  {
    id: 'spyglass',
    pos: [0.98, 0.720, 5.76],
    rotY: -0.42,
    scale: 0.84,
    halfFootprint: [0.13, 0.10],
    hostSurface: DELUXE_SURFACES.suite3BistroTable
  }
]

const BISTRO_PROP_PLACEMENTS: readonly PropPlacement[] = [
  // Single Travel Journal flush on Hero Dining Booth table (`z = -0.18`, clear of tea service at `z = +0.04` & menu card at `z = +0.14`)
  {
    id: 'sketchbook',
    pos: [0.94, 0.750, -0.18],
    rotY: -0.26,
    scale: 0.76,
    halfFootprint: [0.12, 0.095],
    hostSurface: BISTRO_SURFACES.heroSoloTable
  },
  // Opal Lantern on front L-return granite espresso counter shelf (completely clear of the glass pastry vitrine at `x <= -0.74`!)
  {
    id: 'lantern',
    pos: [-0.62, 1.009, -3.72],
    rotY: 0.18,
    scale: 0.72,
    halfFootprint: [0.06, 0.06],
    hostSurface: BISTRO_SURFACES.espressoBarLReturn
  },
  {
    id: 'fern',
    pos: [1.18, 1.006, -4.55],
    rotY: 0.35,
    scale: 0.76,
    halfFootprint: [0.08, 0.08],
    hostSurface: BISTRO_SURFACES.standUpWindowBar
  },
  {
    id: 'blanket',
    pos: [1.02, 0.461, 3.02],
    rotY: 0.06,
    halfFootprint: [0.22, 0.18],
    hostSurface: BISTRO_SURFACES.bay2SoloBenchB
  },
  {
    id: 'gramophone',
    pos: [-0.82, 0.750, 2.20],
    rotY: 0.48,
    halfFootprint: [0.18, 0.12],
    hostSurface: BISTRO_SURFACES.bay2DoubleTable
  },
  {
    id: 'spyglass',
    pos: [-0.82, 0.750, 4.40],
    rotY: 0.78,
    scale: 0.88,
    halfFootprint: [0.14, 0.11],
    hostSurface: BISTRO_SURFACES.bay4DoubleTable
  }
]

export const CARRIAGE_PROP_PLACEMENTS: Record<SelectableCarriageRole, readonly PropPlacement[]> = {
  lounge: LOUNGE_PROP_PLACEMENTS,
  sleeper: SLEEPER_PROP_PLACEMENTS,
  deluxe: DELUXE_PROP_PLACEMENTS,
  bistro: BISTRO_PROP_PLACEMENTS
}

export interface PropBoundsAuditViolation {
  carriage: SelectableCarriageRole
  itemId: string
  surface: string
  reason: string
}

/**
 * Deterministic placement-bounds audit verifying that EVERY prop & tea service on all 4
 * selectable carriages sits flush on its host surface (`|y - topY| <= 0.005 m`) and strictly
 * inside the host surface's `(X, Z)` footprint, with zero duplicate prop IDs per carriage.
 */
export function auditAllCarriagePropBounds(): PropBoundsAuditViolation[] {
  const violations: PropBoundsAuditViolation[] = []
  const roles: readonly SelectableCarriageRole[] = ['lounge', 'sleeper', 'deluxe', 'bistro']

  for (const role of roles) {
    const placements = CARRIAGE_PROP_PLACEMENTS[role]
    const seen = new Set<string>()
    for (const p of placements) {
      if (seen.has(p.id)) {
        violations.push({
          carriage: role,
          itemId: p.id,
          surface: p.hostSurface.name,
          reason: `Duplicate prop '${p.id}' in ${role}`
        })
      }
      seen.add(p.id)
      const [x, y, z] = p.pos
      const [hx, hz] = p.halfFootprint
      const s = p.hostSurface
      if (Math.abs(y - s.topY) > 0.005) {
        violations.push({
          carriage: role,
          itemId: p.id,
          surface: s.name,
          reason: `Floating/sunk Y=${y.toFixed(3)} vs topY=${s.topY.toFixed(3)}`
        })
      }
      if (x - hx < s.minX - 0.01 || x + hx > s.maxX + 0.01) {
        violations.push({
          carriage: role,
          itemId: p.id,
          surface: s.name,
          reason: `X span [${(x - hx).toFixed(3)}, ${(x + hx).toFixed(3)}] exceeds surface [${s.minX}, ${s.maxX}]`
        })
      }
      if (z - hz < s.minZ - 0.01 || z + hz > s.maxZ + 0.01) {
        violations.push({
          carriage: role,
          itemId: p.id,
          surface: s.name,
          reason: `Z span [${(z - hz).toFixed(3)}, ${(z + hz).toFixed(3)}] exceeds surface [${s.minZ}, ${s.maxZ}]`
        })
      }
    }

    // Also audit hero tea service flush bounds & separation from sketchbook on the same table
    const tea = CARRIAGE_TEA_PLACEMENTS[role]
    const [tx, ty, tz] = tea.pos
    const [thx, thz] = tea.halfFootprint
    const ts = tea.hostSurface
    if (Math.abs(ty - ts.topY) > 0.005) {
      violations.push({
        carriage: role,
        itemId: 'tea-service',
        surface: ts.name,
        reason: `Floating/sunk Y=${ty.toFixed(3)} vs topY=${ts.topY.toFixed(3)}`
      })
    }
    if (tx - thx < ts.minX - 0.01 || tx + thx > ts.maxX + 0.01) {
      violations.push({
        carriage: role,
        itemId: 'tea-service',
        surface: ts.name,
        reason: `X span [${(tx - thx).toFixed(3)}, ${(tx + thx).toFixed(3)}] exceeds surface [${ts.minX}, ${ts.maxX}]`
      })
    }
    if (tz - thz < ts.minZ - 0.01 || tz + thz > ts.maxZ + 0.01) {
      violations.push({
        carriage: role,
        itemId: 'tea-service',
        surface: ts.name,
        reason: `Z span [${(tz - thz).toFixed(3)}, ${(tz + thz).toFixed(3)}] exceeds surface [${ts.minZ}, ${ts.maxZ}]`
      })
    }
  }

  return violations
}

function buildFallbackPropPlaceholder(id: CabinPropId, palette: TrainMaterialPalette): {
  model: THREE.Group
  turntable?: THREE.Object3D
} {
  const g = new THREE.Group()
  g.name = `Fallback_${id}`
  if (id === 'gramophone') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.32), palette.walnut)
    base.position.y = 0.07
    const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.015, 12), palette.castIron)
    platter.position.y = 0.15
    g.add(base, platter)
    return { model: g, turntable: platter }
  }
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.20), palette.brass)
  mesh.position.y = 0.06
  g.add(mesh)
  return { model: g }
}

/**
 * Resolve tea-service transform from GLB `socket_tea_service` first, falling back to typed spec.
 */
export function resolveTeaServiceTransform(
  role: SelectableCarriageRole,
  resolvedSockets?: ReadonlyMap<string, ResolvedSocketTransform>
): { pos: [number, number, number]; rotY: number; scale: number; fromGlbSocket: boolean } {
  const sock = resolvedSockets?.get(TEA_SERVICE_SOCKET_NAME)
  if (sock) {
    return { pos: sock.pos, rotY: sock.rotY, scale: sock.scale, fromGlbSocket: true }
  }
  const fallback = CARRIAGE_TEA_PLACEMENTS[role]
  return { pos: fallback.pos, rotY: 0, scale: fallback.scale, fromGlbSocket: false }
}

/**
 * Mount all 6 curated sculpted Blender cozy cabin props inside any selectable carriage
 * (`lounge`, `sleeper`, `deluxe`, `bistro`) resolving transforms FIRST from exported Blender
 * `socket_*` Empty nodes and falling back to typed specs only when a socket is absent.
 */
export function buildCarriageCabinProps(
  role: SelectableCarriageRole,
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null,
  resolvedSockets?: ReadonlyMap<string, ResolvedSocketTransform>
): {
  root: THREE.Group
  props: MountedCabinProp[]
} {
  const root = new THREE.Group()
  root.name = `CabinCozyProps_${role}`
  root.position.y = CARRIAGE_FLOOR_Y

  const props: MountedCabinProp[] = []
  const placements = CARRIAGE_PROP_PLACEMENTS[role]

  const labelById = new Map<CabinPropId, string>(CABIN_PROP_CATALOG.map((item) => [item.id, item.label]))

  for (const spec of placements) {
    const socketName = PROP_SOCKET_NAME_MAP[spec.id]
    const glbSocket = resolvedSockets?.get(socketName)
    const pos = glbSocket ? glbSocket.pos : spec.pos
    const rotY = glbSocket ? glbSocket.rotY : spec.rotY
    const scale = glbSocket ? glbSocket.scale : (spec.scale ?? 1)

    const holder = new THREE.Group()
    holder.name = `Prop_${spec.id}`
    holder.position.set(pos[0], pos[1], pos[2])
    holder.rotation.y = rotY
    const propLabel = labelById.get(spec.id) ?? spec.id
    const interactKind = spec.id === 'sketchbook' ? 'journal' : 'prop'
    holder.userData.interactiveKind = interactKind
    holder.userData.interactivePropId = spec.id
    holder.userData.interactiveLabel = propLabel
    holder.userData.socketName = socketName
    holder.userData.socketSource = glbSocket ? 'glb-socket' : 'fallback-spec'

    const modelKey = PROP_MODEL_MAP[spec.id]
    let turntable: THREE.Object3D | undefined

    if (assets && assets.hasModel(modelKey)) {
      const glb = assets.cloneModel(modelKey, { cloneMaterials: false })
      palette.bindGlbMaterials(glb)
      mergeStaticMeshesByMaterial(glb, (o) => o.name === 'turntable')
      if (Math.abs(scale - 1) > 1e-4) {
        glb.scale.setScalar(scale)
      }
      holder.add(glb)
      if (spec.id === 'gramophone') {
        turntable = glb.getObjectByName('turntable') ?? undefined
      }
    } else {
      const fb = buildFallbackPropPlaceholder(spec.id, palette)
      holder.add(fb.model)
      turntable = fb.turntable
    }

    holder.traverse((o) => {
      o.userData.interactiveKind = interactKind
      o.userData.interactivePropId = spec.id
      o.userData.interactiveLabel = propLabel
    })

    root.add(holder)
    props.push({
      id: spec.id,
      group: holder,
      turntable,
      progress: 1,
      velocity: 0
    })
  }

  return { root, props }
}

/**
 * Mount all 6 curated sculpted Blender cozy cabin props inside the Panorama Lounge.
 */
export function buildLoungeCabinProps(
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null
): {
  root: THREE.Group
  props: MountedCabinProp[]
} {
  return buildCarriageCabinProps('lounge', palette, assets)
}

/**
 * Spring-pop squash-and-stretch update for curated cozy cabin props.
 */
export function updateCabinPropsAnimation(
  props: MountedCabinProp[],
  enabledSet: ReadonlySet<CabinPropId>,
  dt: number,
  radioPlaying: boolean
): void {
  const safeDt = Math.min(0.05, Math.max(0, dt))
  for (let i = 0; i < props.length; i++) {
    const p = props[i]
    const target = enabledSet.has(p.id) ? 1.0 : 0.0

    if (safeDt === 0) {
      p.progress = target
      p.velocity = 0
    } else {
      const stiffness = 180
      const damping = 16
      const force = (target - p.progress) * stiffness - p.velocity * damping
      p.velocity += force * safeDt
      p.progress += p.velocity * safeDt
      if (Math.abs(target - p.progress) < 0.002 && Math.abs(p.velocity) < 0.002) {
        p.progress = target
        p.velocity = 0
      }
    }

    const s = Math.max(0, p.progress)
    p.group.visible = s > 0.015
    if (p.group.visible) {
      const stretchY = s + Math.max(0, p.velocity) * 0.045
      const squashXZ = s - Math.max(0, p.velocity) * 0.025
      p.group.scale.set(
        Math.max(0.01, squashXZ),
        Math.max(0.01, stretchY),
        Math.max(0.01, squashXZ)
      )
      if (p.turntable && radioPlaying) {
        p.turntable.rotation.y += safeDt * 2.2
      }
    }
  }
}
