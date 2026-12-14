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
 * Per-carriage flush placements so EVERY selectable carriage (`lounge`, `sleeper`, `bistro`, `tail`)
 * exposes 2–3 signature cozy props directly inside its primary seated `Window` vignette with
 * zero overlap against table lamps, tea service, espresso bar equipment, or walls!
 */
const LOUNGE_PROP_PLACEMENTS: readonly PropPlacement[] = [
  // Directly inside primary SBB 1st Class Window Seat view (raised 0.065m plinth + desk at x=1.00, z=0.0; tea at z=-0.05; lamp at x=1.18, z=+0.21):
  { id: 'sketchbook', pos: [0.84, 0.783, -0.18], rotY: -0.34, scale: 0.84 },
  { id: 'lantern', pos: [0.82, 0.783, 0.28], rotY: 0.25, scale: 0.76 },
  { id: 'fern', pos: [1.24, 0.783, 0.40], rotY: 0.42, scale: 0.52 },
  { id: 'blanket', pos: [0.98, 0.525, 0.86], rotY: 0.06 },
  // Adjacent bays visible in Opposite Bay Seat & Cabin cutaway views:
  { id: 'gramophone', pos: [-0.84, 0.783, 3.20], rotY: 0.42 },
  { id: 'spyglass', pos: [0.98, 0.783, 3.16], rotY: 0.95 }
]

const SLEEPER_PROP_PLACEMENTS: readonly PropPlacement[] = [
  // Directly inside Car 04 Hero Private Compartment (`z = 0.0`):
  // Travel Journal on the cantilevered window-side breakfast table (`x = -1.00, y = 0.682, z = 0.0`)
  { id: 'sketchbook', pos: [-0.90, 0.682, -0.02], rotY: -0.28, scale: 0.72 },
  // Opal Lantern on the illuminated overhead center shelf (`x = -1.20, y = 1.694, z = 0.0`, visible from Upper & Lower Berth!)
  { id: 'lantern', pos: [-1.14, 1.694, 0.0], rotY: 0.18, scale: 0.56 },
  // Merino Throw neatly draped at foot of the +Z lower berth (`x = +0.18, y = 0.525, z = +1.08`)
  { id: 'blanket', pos: [0.18, 0.525, 1.08], rotY: -0.14, scale: 0.84 },
  // Hi-Fi Speaker tucked inside Upper Mini Cabin #14 (`z = +6.54`, pod center `z = +6.22`)
  { id: 'gramophone', pos: [-0.98, 1.215, 6.46], rotY: 0.42, scale: 0.70 },
  // Rear Private Compartment (`z = -3.2`) breakfast table & lower berth (visible in Cabin cutaway):
  { id: 'fern', pos: [-0.98, 0.682, -3.20], rotY: 0.45, scale: 0.68 },
  { id: 'spyglass', pos: [-0.28, 0.520, -2.14], rotY: 0.82, scale: 0.86 }
]

const BISTRO_PROP_PLACEMENTS: readonly PropPlacement[] = [
  // Directly inside primary Bistro Espresso Barstool view (stone counter top y=1.009 at x=-0.98, z=-3.7; open space z=-3.32 & -5.12):
  { id: 'lantern', pos: [-0.86, 1.009, -3.30], rotY: 0.18, scale: 0.88 },
  { id: 'sketchbook', pos: [-0.74, 1.009, -3.08], rotY: -0.42, scale: 0.90 },
  { id: 'fern', pos: [-1.06, 1.009, -5.08], rotY: 0.35, scale: 0.88 },
  // Visible in Window Dining Booth (z = 3.2) & Cabin cutaway:
  { id: 'blanket', pos: [0.96, 0.445, 4.04], rotY: 0.06 },
  { id: 'gramophone', pos: [-0.94, 0.718, 0.04], rotY: 0.48 },
  { id: 'spyglass', pos: [0.86, 0.718, 3.36], rotY: 0.78, scale: 0.92 }
]

const TAIL_PROP_PLACEMENTS: readonly PropPlacement[] = [
  // Directly inside primary Tail Rear Observation Armchair view (eye at +0.78, +1.06, -5.65 looking stern -Z):
  { id: 'lantern', pos: [-0.74, 0.718, -7.12], rotY: 0.25, scale: 0.88 },
  { id: 'sketchbook', pos: [0.88, 0.718, -4.24], rotY: -0.28, scale: 0.92 },
  { id: 'fern', pos: [-1.02, 0.718, -7.52], rotY: 0.62, scale: 0.86 },
  { id: 'blanket', pos: [-0.86, 0.445, -5.80], rotY: -0.20 },
  // Forward observation map lounge tables (visible in Cabin cutaway):
  { id: 'gramophone', pos: [0.94, 0.718, 1.84], rotY: 0.36 },
  { id: 'spyglass', pos: [-0.94, 0.718, 1.84], rotY: -0.82 }
]

export const CARRIAGE_PROP_PLACEMENTS: Record<'lounge' | 'sleeper' | 'bistro' | 'tail', readonly PropPlacement[]> = {
  lounge: LOUNGE_PROP_PLACEMENTS,
  sleeper: SLEEPER_PROP_PLACEMENTS,
  bistro: BISTRO_PROP_PLACEMENTS,
  tail: TAIL_PROP_PLACEMENTS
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
 * (`lounge`, `sleeper`, `bistro`, `tail`) with spring-pop scale state and turntable animation.
 */
export function buildCarriageCabinProps(
  role: 'lounge' | 'sleeper' | 'bistro' | 'tail',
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

  for (const spec of placements) {
    const holder = new THREE.Group()
    holder.name = `Prop_${spec.id}`
    holder.position.set(spec.pos[0], spec.pos[1], spec.pos[2])
    holder.rotation.y = spec.rotY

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
