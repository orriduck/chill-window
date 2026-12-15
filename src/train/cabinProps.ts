import * as THREE from 'three/webgpu'
import { mergeStaticMeshesByMaterial, type AssetRegistry, type ModelKey } from '../core/Assets'
import type { CabinPropId } from './cabinThemes'
import type { TrainMaterialPalette } from './TrainMaterials'
import { CARRIAGE_FLOOR_Y } from './CarriageBuilder'

export interface CabinPropCatalogItem {
  id: CabinPropId
  label: string
}

export const CABIN_PROP_CATALOG: readonly CabinPropCatalogItem[] = [
  { id: 'gramophone', label: 'Hi-Fi Speaker' },
  { id: 'sketchbook', label: 'Travel Journal' },
  { id: 'blanket', label: 'Merino Throw' },
  { id: 'lantern', label: 'Opal Lantern' },
  { id: 'fern', label: 'Nordic Fern' },
  { id: 'spyglass', label: 'Laptop' }
] as const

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

interface PropPlacement {
  id: CabinPropId
  pos: [number, number, number]
  rotY: number
  scale?: number
}

/**
 * Per-carriage flush placements so EVERY selectable carriage (`lounge`, `sleeper`, `bistro`)
 * exposes 2–3 signature cozy props directly inside its primary seated `Window` vignette with
 * zero overlap against table lamps, tea service, espresso bar equipment, or walls!
 */
const LOUNGE_PROP_PLACEMENTS: readonly PropPlacement[] = [
  // Directly inside primary SBB 1st Class Window Seat view (`y = 0.740` cantilevered table at x=1.08, z=0.0; tea at z=-0.16):
  { id: 'sketchbook', pos: [0.90, 0.742, -0.02], rotY: -0.34, scale: 0.78 },
  // Optional user-toggleable Opal Lantern (OFF by default; sits ONLY on the player's own active hero table when enabled!):
  { id: 'lantern', pos: [0.96, 0.742, 0.20], rotY: 0.25, scale: 0.72 },
  { id: 'blanket', pos: [1.00, 0.505, 0.82], rotY: 0.06 },
  // Adjacent bays visible in Opposite Bay Seat & Cabin cutaway views (`2.20m` bay pitch, clear of hero cupholder & sockets!):
  { id: 'fern', pos: [1.16, 0.742, 2.38], rotY: 0.42, scale: 0.50 },
  { id: 'gramophone', pos: [-0.88, 0.742, 2.20], rotY: 0.42 },
  { id: 'spyglass', pos: [0.96, 0.742, 2.08], rotY: 0.95 }
]

const SLEEPER_PROP_PLACEMENTS: readonly PropPlacement[] = [
  // Directly inside Car 04 Hero Private Compartment (`z = 0.0`, 2.20m pitch):
  // Travel Journal centered on the pedestal table (`x = -0.82, y = 0.682, z = 0.0`)
  { id: 'sketchbook', pos: [-0.82, 0.682, 0.0], rotY: -0.24, scale: 0.68 },
  // Opal Lantern resting on the curved overhead arch-bridge shelf (`x = -1.12, y = 1.688, z = 0.0`)
  { id: 'lantern', pos: [-1.12, 1.688, 0.0], rotY: 0.18, scale: 0.48 },
  // Merino Throw neatly draped at corridor foot of the `+Z` lower berth (`x = +0.08, y = 0.485, z = +0.72`)
  { id: 'blanket', pos: [0.08, 0.485, 0.72], rotY: -0.14, scale: 0.78 },
  // Hi-Fi Speaker tucked neatly inside Zone B Upper Mini Cabin (`z = +4.40` bay -> `z = +3.88`)
  { id: 'gramophone', pos: [-0.94, 1.275, 3.88], rotY: 0.42, scale: 0.66 },
  // Adjacent Private Compartment (`z = -2.20`) pedestal table & lower berth (visible in Cabin cutaway):
  { id: 'fern', pos: [-0.86, 0.682, -2.20], rotY: 0.45, scale: 0.66 },
  { id: 'spyglass', pos: [-0.36, 0.485, -2.90], rotY: 0.82, scale: 0.82 }
]

const BISTRO_PROP_PLACEMENTS: readonly PropPlacement[] = [
  // Directly inside Car 07 Dining Booth (`bz = 0.0`, table top y = 0.750) & Espresso Bar (`z = -5.50`, granite top y = 1.009):
  { id: 'sketchbook', pos: [0.90, 0.752, -0.14], rotY: -0.32, scale: 0.82 },
  { id: 'lantern', pos: [-0.84, 1.009, -4.10], rotY: 0.18, scale: 0.82 },
  // Placed cleanly on the opposite +X stand-up window bar ledge (zero clipping with the aubergine galley alcove!)
  { id: 'fern', pos: [1.18, 1.006, -4.55], rotY: 0.35, scale: 0.78 },
  { id: 'blanket', pos: [1.02, 0.465, 2.98], rotY: 0.06 },
  { id: 'gramophone', pos: [-0.82, 0.752, 2.20], rotY: 0.48 },
  { id: 'spyglass', pos: [-0.82, 0.752, 4.40], rotY: 0.78, scale: 0.90 }
]

const DELUXE_PROP_PLACEMENTS: readonly PropPlacement[] = [
  // Hero Suite 2 (`z = 0.0`) cantilevered white bistro table (`y = 0.720`), nightstand (`y = 0.620`), bed & wardrobe ledge
  { id: 'sketchbook', pos: [0.89, 0.722, 0.50], rotY: -0.28, scale: 0.78 },
  { id: 'lantern', pos: [1.14, 0.622, -2.22], rotY: 0.22, scale: 0.72 },
  { id: 'fern', pos: [0.78, 0.622, -2.24], rotY: 0.35, scale: 0.64 },
  { id: 'blanket', pos: [0.36, 0.613, -1.22], rotY: 0.14, scale: 0.76 },
  { id: 'gramophone', pos: [-0.45, 0.494, 1.32], rotY: 1.57, scale: 0.68 },
  { id: 'spyglass', pos: [0.98, 0.722, 5.76], rotY: -0.42, scale: 0.86 }
]

export const CARRIAGE_PROP_PLACEMENTS: Record<'lounge' | 'sleeper' | 'deluxe' | 'bistro', readonly PropPlacement[]> = {
  lounge: LOUNGE_PROP_PLACEMENTS,
  sleeper: SLEEPER_PROP_PLACEMENTS,
  deluxe: DELUXE_PROP_PLACEMENTS,
  bistro: BISTRO_PROP_PLACEMENTS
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
 * Mount all 6 curated sculpted Blender cozy cabin props inside any selectable carriage
 * (`lounge`, `sleeper`, `bistro`) with spring-pop scale state and turntable animation.
 */
export function buildCarriageCabinProps(
  role: 'lounge' | 'sleeper' | 'deluxe' | 'bistro',
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null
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
    const holder = new THREE.Group()
    holder.name = `Prop_${spec.id}`
    holder.position.set(spec.pos[0], spec.pos[1], spec.pos[2])
    holder.rotation.y = spec.rotY
    const propLabel = labelById.get(spec.id) ?? spec.id
    const interactKind = spec.id === 'sketchbook' ? 'journal' : 'prop'
    holder.userData.interactiveKind = interactKind
    holder.userData.interactivePropId = spec.id
    holder.userData.interactiveLabel = propLabel

    const modelKey = PROP_MODEL_MAP[spec.id]
    let turntable: THREE.Object3D | undefined

    if (assets && assets.hasModel(modelKey)) {
      const glb = assets.cloneModel(modelKey, { cloneMaterials: false })
      palette.bindGlbMaterials(glb)
      mergeStaticMeshesByMaterial(glb, (o) => o.name === 'turntable')
      if (spec.scale && spec.scale !== 1) {
        glb.scale.setScalar(spec.scale)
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
