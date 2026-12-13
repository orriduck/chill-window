import * as THREE from 'three/webgpu'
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

/**
 * Build all 6 curated cozy cabin props inside the Panorama Lounge with spring-pop scale state.
 * Placed tastefully on tables, armchairs & sills without obstructing window sightlines.
 */
export function buildLoungeCabinProps(palette: TrainMaterialPalette): {
  root: THREE.Group
  props: MountedCabinProp[]
} {
  const root = new THREE.Group()
  root.name = 'CabinCozyProps'
  root.position.y = CARRIAGE_FLOOR_Y

  const props: MountedCabinProp[] = []

  // 1. Brass Gramophone (forward-right table at x = -1.02, z = 3.45)
  {
    const g = new THREE.Group()
    g.name = 'Prop_Gramophone'
    g.position.set(-0.98, 0.72, 3.42)
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.32), palette.walnut)
    box.position.y = 0.07
    const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.018, 16), palette.castIron)
    platter.position.y = 0.15
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 12), palette.velvetTerracotta)
    label.position.y = 0.155
    platter.add(label)
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.22, 8), palette.brass)
    arm.position.set(-0.12, 0.24, -0.10)
    arm.rotation.z = -0.35
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 14, 1, true), palette.brass)
    horn.position.set(0.02, 0.36, -0.08)
    horn.rotation.z = -Math.PI * 0.42
    horn.rotation.y = 0.45
    g.add(box, platter, arm, horn)
    root.add(g)
    props.push({ id: 'gramophone', group: g, turntable: platter, progress: 1, velocity: 0 })
  }

  // 2. Open Travel Sketchbook + Pencil (hero window table beside tea service at x = 0.94, z = 0.22)
  {
    const g = new THREE.Group()
    g.name = 'Prop_Sketchbook'
    g.position.set(0.92, 0.725, 0.20)
    g.rotation.y = -0.28
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.014, 0.22), palette.walnut)
    cover.position.y = 0.007
    const pageL = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.012, 0.20), palette.linenCream)
    pageL.position.set(-0.072, 0.018, 0)
    pageL.rotation.z = 0.06
    const pageR = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.012, 0.20), palette.linenCream)
    pageR.position.set(0.072, 0.018, 0)
    pageR.rotation.z = -0.06
    const pencil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.006, 0.18, 6).rotateZ(Math.PI / 2),
      palette.brass
    )
    pencil.position.set(0.02, 0.028, 0.06)
    pencil.rotation.y = 0.4
    g.add(cover, pageL, pageR, pencil)
    root.add(g)
    props.push({ id: 'sketchbook', group: g, progress: 1, velocity: 0 })
  }

  // 3. Folded Wool Blanket (draped over the facing hero lounge armchair at x = 0.96, z = 0.88)
  {
    const g = new THREE.Group()
    g.name = 'Prop_Blanket'
    g.position.set(0.95, 0.48, 0.86)
    const foldA = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.30), palette.linenCream)
    foldA.position.y = 0.045
    foldA.rotation.y = 0.14
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.035, 0.10), palette.velvetTerracotta)
    stripe.position.set(0, 0.055, 0.02)
    stripe.rotation.y = 0.14
    const drape = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.06), palette.linenCream)
    drape.position.set(0, -0.08, -0.14)
    drape.rotation.x = 0.12
    g.add(foldA, stripe, drape)
    root.add(g)
    props.push({ id: 'blanket', group: g, progress: 1, velocity: 0 })
  }

  // 4. Window Storm Lantern (glowing warm brass hurricane lantern on window sill at x = 1.24, z = -3.45)
  {
    const g = new THREE.Group()
    g.name = 'Prop_Lantern'
    g.position.set(1.26, 0.78, -3.45)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 0.08, 12), palette.brass)
    base.position.y = 0.04
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.16, 12), palette.lampShadeWarm)
    glass.position.y = 0.16
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.07, 12), palette.brass)
    cap.position.y = 0.275
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.008, 6, 12, Math.PI), palette.brass)
    handle.position.y = 0.28
    g.add(base, glass, cap, handle)
    root.add(g)
    props.push({ id: 'lantern', group: g, progress: 1, velocity: 0 })
  }

  // 5. Potted Alpine Fern (terracotta planter + arched deep-green fronds on table at x = -1.02, z = -3.45)
  {
    const g = new THREE.Group()
    g.name = 'Prop_Fern'
    g.position.set(-0.98, 0.72, -3.45)
    const potMat = new THREE.MeshStandardNodeMaterial({ color: '#9c5238', roughness: 0.84 })
    const frondMat = new THREE.MeshStandardNodeMaterial({ color: '#2b593c', roughness: 0.78, side: THREE.DoubleSide })
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.16, 12), potMat)
    pot.position.y = 0.08
    g.add(pot)
    const frondGeom = new THREE.ConeGeometry(0.045, 0.28, 5)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      const f = new THREE.Mesh(frondGeom, frondMat)
      f.position.set(Math.cos(a) * 0.08, 0.22, Math.sin(a) * 0.08)
      f.rotation.z = -Math.cos(a) * 0.65
      f.rotation.x = Math.sin(a) * 0.65
      g.add(f)
    }
    root.add(g)
    props.push({ id: 'fern', group: g, progress: 1, velocity: 0 })
  }

  // 6. Brass Spyglass (telescoping brass scope on walnut cradle on forward window sill x = 1.25, z = 3.45)
  {
    const g = new THREE.Group()
    g.name = 'Prop_Spyglass'
    g.position.set(1.24, 0.78, 3.45)
    g.rotation.y = 0.35
    const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.18), palette.walnut)
    cradle.position.y = 0.025
    const tubeA = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.026, 0.26, 12).rotateX(Math.PI / 2),
      palette.brass
    )
    tubeA.position.set(0, 0.072, 0.04)
    const tubeB = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.018, 0.20, 12).rotateX(Math.PI / 2),
      palette.brass
    )
    tubeB.position.set(0, 0.072, -0.14)
    g.add(cradle, tubeA, tubeB)
    root.add(g)
    props.push({ id: 'spyglass', group: g, progress: 1, velocity: 0 })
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
      // Underdamped spring for joyful tactile pop-in!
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
      // Subtle squash-and-stretch around overshoot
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
