import * as THREE from 'three/webgpu'
import type { AssetRegistry, ModelKey } from '../core/Assets'
import type { CabinPropId } from './cabinThemes'
import type { TrainMaterialPalette } from './TrainMaterials'
import { CARRIAGE_FLOOR_Y } from './CarriageBuilder'

export interface CabinPropCatalogItem {
  id: CabinPropId
  label: string
}

export const CABIN_PROP_CATALOG: readonly CabinPropCatalogItem[] = [
  { id: 'gramophone', label: 'Gramophone' },
  { id: 'sketchbook', label: 'Sketchbook' },
  { id: 'blanket', label: 'Wool Blanket' },
  { id: 'lantern', label: 'Storm Lantern' },
  { id: 'fern', label: 'Alpine Fern' },
  { id: 'spyglass', label: 'Brass Spyglass' }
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
 * Flush placements matching sculpted Lounge bay tables (z = +/-3.2, 0.0, top y = 0.718)
 * and hero armchair seat (y = 0.445), so zero props float when cutaway walls fade open
 * and the hero window table stays cleanly composed around the porcelain tea service!
 */
const LOUNGE_PROP_PLACEMENTS: readonly PropPlacement[] = [
  { id: 'gramophone', pos: [-0.98, 0.718, 3.20], rotY: 0.42 },
  { id: 'sketchbook', pos: [0.96, 0.718, -3.28], rotY: -0.28 },
  { id: 'blanket', pos: [0.96, 0.445, 0.84], rotY: 0.06 },
  { id: 'lantern', pos: [1.04, 0.718, -3.02], rotY: 0.25 },
  { id: 'fern', pos: [-0.98, 0.718, -3.20], rotY: 0.4 },
  { id: 'spyglass', pos: [0.98, 0.718, 3.16], rotY: 0.95 }
]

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
 * Mount all 6 curated sculpted Blender cozy cabin props inside the Panorama Lounge
 * with spring-pop scale state and live turntable rotation for the gramophone.
 */
export function buildLoungeCabinProps(
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null
): {
  root: THREE.Group
  props: MountedCabinProp[]
} {
  const root = new THREE.Group()
  root.name = 'CabinCozyProps'
  root.position.y = CARRIAGE_FLOOR_Y

  const props: MountedCabinProp[] = []

  for (const spec of LOUNGE_PROP_PLACEMENTS) {
    const holder = new THREE.Group()
    holder.name = `Prop_${spec.id}`
    holder.position.set(spec.pos[0], spec.pos[1], spec.pos[2])
    holder.rotation.y = spec.rotY

    const modelKey = PROP_MODEL_MAP[spec.id]
    let turntable: THREE.Object3D | undefined

    if (assets && assets.hasModel(modelKey)) {
      const glb = assets.cloneModel(modelKey, { cloneMaterials: false })
      palette.bindGlbMaterials(glb)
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
