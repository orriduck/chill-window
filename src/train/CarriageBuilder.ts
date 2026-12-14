import * as THREE from 'three/webgpu'
import { color, float, uniform } from 'three/tsl'
import {
  consolidateUntexturedStaticMeshes,
  mergeStaticMeshesByMaterial,
  type AssetRegistry,
  type ModelKey
} from '../core/Assets'
import {
  TrainMaterialPalette,
  createCutawayStandardMaterial,
  createWindowGlazingMaterial,
  type CutawayPartUniforms
} from './TrainMaterials'
import { buildCarriageCabinProps, type MountedCabinProp } from './cabinProps'
import { SbbPidDisplay } from './SbbPidDisplay'

export type TrainCarRole = 'loco' | 'rear-loco' | 'lounge' | 'sleeper' | 'bistro'

export const CARRIAGE_LENGTH_M = 18.0
export const CARRIAGE_GAP_M = 0.85
export const CARRIAGE_PITCH_M = CARRIAGE_LENGTH_M + CARRIAGE_GAP_M
export const CARRIAGE_WIDTH_M = 3.04
export const CARRIAGE_HALF_W = CARRIAGE_WIDTH_M * 0.5 // 1.52m (platform at 1.70m -> 0.18m crisp gap)
export const CARRIAGE_FLOOR_Y = 1.08
export const WHEEL_RADIUS_M = 0.44
export const BOGIE_OFFSET_Z = 6.2
/** Authentic SBB Giruno 2.20m window-to-bay pitch (1.62m rectangular window + 0.58m solid white wall pier) */
export const WINDOW_BAY_CENTERS: readonly number[] = [-6.6, -4.4, -2.2, 0.0, 2.2, 4.4, 6.6]

export interface CarriageSeatPose {
  id: string
  label: string
  side: 'left' | 'right' | 'rear'
  eye: THREE.Vector3
  look: THREE.Vector3
  maxYawDeg?: number
  maxPitchDeg?: number
}

export interface SlidingDoorPanel {
  side: 1 | -1
  leaf: THREE.Object3D
  pane: THREE.Object3D | null
  vestibuleGlow: THREE.Mesh
  baseLeafX: number
  baseLeafZ: number
  basePaneX: number
  basePaneZ: number
  slideDirZ: number
}

export interface BuiltCarriage {
  role: TrainCarRole
  name: string
  root: THREE.Group
  usingBlenderAssets: boolean
  wheelPivots: THREE.Object3D[]
  cutawayNodes: {
    roof: THREE.Object3D | null
    wallLeft: THREE.Object3D | null
    wallRight: THREE.Object3D | null
    windowLeft: THREE.Object3D | null
    windowRight: THREE.Object3D | null
  }
  cutawayUniforms: CutawayPartUniforms
  curtainPanels: {
    mesh: THREE.Object3D
    openX: number
    closedX: number
    openScaleZ: number
    closedScaleZ: number
    /** When true, animates as an authentic SBB Giruno top-down roller blind (`scale.y`) */
    topDown?: boolean
  }[]
  slidingDoors: SlidingDoorPanel[]
  mountedProps: MountedCabinProp[]
  interiorGroup: THREE.Group | null
  propsRoot: THREE.Group | null
  interiorOnlyMeshes: THREE.Object3D[]
  interiorLights: THREE.PointLight[]
  stoveLight: THREE.PointLight | null
  pidDisplay?: SbbPidDisplay | null
  headlightCones: THREE.Mesh[]
  headlightSpot: THREE.SpotLight | null
  /** Primary passenger seated eye & look target in carriage local coordinates (seatPoses[0]) */
  windowPose: { eye: THREE.Vector3; look: THREE.Vector3 }
  /** Authored per-carriage diegetic first-person seat / berth / barstool viewpoints */
  seatPoses: readonly CarriageSeatPose[]
  /** Cutaway orbital focus center in carriage local coordinates */
  cabinCenter: THREE.Vector3
}

/** Zero-draw-call invisible raycast trigger box so players can click seats/berths/barstools to sit in them! */
function addSeatClickTrigger(
  parent: THREE.Object3D,
  seatIndex: number,
  size: [number, number, number],
  pos: [number, number, number]
): void {
  const hitMat = new THREE.MeshBasicNodeMaterial({ visible: false })
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), hitMat)
  mesh.name = `SeatTrigger_${seatIndex}`
  mesh.position.set(pos[0], pos[1], pos[2])
  mesh.castShadow = false
  mesh.receiveShadow = false
  mesh.userData.interactiveSeatIndex = seatIndex
  parent.add(mesh)
}

function collectInteriorOnlyMeshes(root: THREE.Object3D): THREE.Object3D[] {
  const out: THREE.Object3D[] = []
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const m = Array.isArray(obj.material) ? obj.material[0] : obj.material
    const k = (m?.name || '').toLowerCase().replace(/\.\d+$/, '')
    if (
      k === 'theme_wainscot' ||
      k === 'theme_ceiling' ||
      k === 'theme_floor' ||
      k === 'theme_acoustic_panel' ||
      k === 'frosted_glass' ||
      k === 'cove_led_warm' ||
      k === 'floor_led_dot'
    ) {
      out.push(obj)
    }
  })
  return out
}

function disableSubtreeShadowCasting(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = false
      obj.userData.baseCastShadow = false
    }
  })
}

function applyExteriorShadowDiscipline(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    let cur: THREE.Object3D | null = obj
    while (cur && cur !== root) {
      if (/^wheel_axle_\d+$/i.test(cur.name || '')) {
        obj.castShadow = false
        return
      }
      cur = cur.parent
    }
  })
}

function collectWheelPivots(root: THREE.Object3D, out: THREE.Object3D[]): void {
  root.traverse((obj) => {
    if (/^wheel_axle_\d+$/i.test(obj.name || '')) {
      out.push(obj)
    }
  })
}

function cloneInteriorGlb(
  assets: AssetRegistry | null | undefined,
  key: ModelKey,
  palette: TrainMaterialPalette,
  options?: {
    upholsteryVariant?: 'primary' | 'secondary'
    interactiveKind?: 'lamp' | 'stove' | 'curtain' | 'tea'
  }
): THREE.Group {
  if (assets && assets.hasModel(key)) {
    const model = assets.cloneModel(key, { cloneMaterials: false })
    palette.bindGlbMaterials(model, options)
    // Right-size overly-subdivided micro headrest bolsters (>1,000 tris for a 15cm pillow -> smooth 96-tri bolster!)
    if (key === 'armchair') {
      model.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || !obj.geometry) return
        if (!/headrest_bolster/i.test(obj.name || '')) return
        const triCount = obj.geometry.index
          ? obj.geometry.index.count / 3
          : (obj.geometry.getAttribute('position')?.count ?? 0) / 3
        if (triCount <= 1000) return
        obj.geometry.computeBoundingBox()
        const bb = obj.geometry.boundingBox
        if (!bb) return
        const size = new THREE.Vector3()
        const center = new THREE.Vector3()
        bb.getSize(size)
        bb.getCenter(center)
        const radius = Math.max(0.03, Math.min(size.y, size.z) * 0.48)
        const length = Math.max(0.05, size.x - radius * 2)
        const leanGeom = new THREE.CapsuleGeometry(radius, length, 4, 12)
        leanGeom.rotateZ(Math.PI * 0.5)
        leanGeom.translate(center.x, center.y, center.z)
        obj.geometry = leanGeom
      })
    }
    return model
  }
  // Minimal placeholder for synchronous Node unit tests without HTTP asset loading
  const g = new THREE.Group()
  g.name = `Fallback_${key}`
  if (options?.interactiveKind) g.userData.interactiveKind = options.interactiveKind
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.4, 0.4),
    options?.upholsteryVariant === 'secondary' ? palette.velvetForest : palette.walnut
  )
  m.position.y = 0.2
  g.add(m)
  return g
}

function mountSculptedCurtains(
  assets: AssetRegistry | null | undefined,
  palette: TrainMaterialPalette,
  wallNode: THREE.Object3D,
  uOp: THREE.UniformNode<'float', number>,
  sideSign: 1 | -1,
  curtainPanels: BuiltCarriage['curtainPanels'],
  bayCenters: readonly number[] = WINDOW_BAY_CENTERS
): void {
  const hasCurtainGlb = Boolean(assets && assets.hasModel('curtain-panel'))
  const rodX = sideSign * (CARRIAGE_HALF_W - 0.165)
  const rodY = 2.80
  // Authentic SBB Giruno top-down roller sunshade (`02-giruno-1st-seat-sockets-2.jpg`!):
  // Merge all window roller blinds along this wall into 1 single draw call pivoted at `rodY = 2.80`!
  const openScaleY = 0.04
  const closedScaleY = 0.94

  let fallbackMat: THREE.MeshStandardNodeMaterial | null = null
  if (!hasCurtainGlb) {
    fallbackMat = createCutawayStandardMaterial(
      { color: '#6b7078', roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide },
      uOp
    )
    palette.registerThemeCutawayMaterials({ curtain: fallbackMat })
  }

  const wallBlindsPivot = new THREE.Group()
  wallBlindsPivot.name = `SbbRollerBlinds_${sideSign > 0 ? 'L' : 'R'}`
  wallBlindsPivot.position.set(rodX, rodY, 0)
  wallBlindsPivot.userData.interactiveKind = 'curtain'

  for (const cz of bayCenters) {
    let panelObj: THREE.Object3D
    if (hasCurtainGlb && assets) {
      panelObj = assets.cloneModel('curtain-panel', { cloneMaterials: false })
      palette.bindCutawayGlbSubtree(panelObj, uOp, { interactiveKind: 'curtain' })
    } else {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.92, 1.60), fallbackMat!)
      mesh.position.y = -0.46
      const grp = new THREE.Group()
      grp.userData.interactiveKind = 'curtain'
      grp.add(mesh)
      panelObj = grp
    }

    panelObj.position.set(0, 0, cz)
    if (sideSign < 0) {
      panelObj.rotation.y = Math.PI
    }
    wallBlindsPivot.add(panelObj)
  }

  // Share the single cutaway curtain material across all bays on this wall and collapse into 1 draw call!
  if (hasCurtainGlb) {
    let sharedShadeMat: THREE.Material | null = null
    wallBlindsPivot.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      if (!sharedShadeMat) {
        sharedShadeMat = Array.isArray(o.material) ? o.material[0] : o.material
      } else {
        o.material = sharedShadeMat
      }
    })
  }
  mergeStaticMeshesByMaterial(wallBlindsPivot)
  wallBlindsPivot.traverse((o) => {
    o.userData.interactiveKind = 'curtain'
  })
  wallBlindsPivot.scale.set(1, openScaleY, 1)
  disableSubtreeShadowCasting(wallBlindsPivot)
  wallNode.add(wallBlindsPivot)
  curtainPanels.push({
    mesh: wallBlindsPivot,
    openX: 0,
    closedX: 0,
    openScaleZ: openScaleY,
    closedScaleZ: closedScaleY,
    topDown: true
  })
}

function buildFallbackCoachShell(
  palette: TrainMaterialPalette,
  cutawayUniforms: CutawayPartUniforms
): {
  shellRoot: THREE.Group
  cutawayNodes: BuiltCarriage['cutawayNodes']
} {
  const shellRoot = new THREE.Group()
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.14, 0.08, CARRIAGE_LENGTH_M - 0.25),
    palette.oakFloor
  )
  floor.position.set(0, CARRIAGE_FLOOR_Y - 0.04, 0)
  shellRoot.add(floor)

  const roof = new THREE.Group()
  roof.name = 'roof'
  roof.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.16, 0.24, CARRIAGE_LENGTH_M - 0.2),
      createCutawayStandardMaterial({ color: '#26333f', roughness: 0.42, metalness: 0.46 }, cutawayUniforms.roof)
    )
  )
  roof.position.y = 3.35

  const wallLeft = new THREE.Group()
  wallLeft.name = 'wall_left'
  wallLeft.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.9, CARRIAGE_LENGTH_M - 0.2),
      createCutawayStandardMaterial({ color: '#2b3a47', roughness: 0.36, metalness: 0.42 }, cutawayUniforms.wallLeft)
    )
  )
  wallLeft.position.set(CARRIAGE_HALF_W - 0.04, 2.1, 0)

  const wallRight = new THREE.Group()
  wallRight.name = 'wall_right'
  wallRight.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.9, CARRIAGE_LENGTH_M - 0.2),
      createCutawayStandardMaterial({ color: '#2b3a47', roughness: 0.36, metalness: 0.42 }, cutawayUniforms.wallRight)
    )
  )
  wallRight.position.set(-(CARRIAGE_HALF_W - 0.04), 2.1, 0)

  const windowLeft = new THREE.Group()
  windowLeft.name = 'window_left'
  const windowRight = new THREE.Group()
  windowRight.name = 'window_right'
  shellRoot.add(roof, wallLeft, wallRight, windowLeft, windowRight)

  return {
    shellRoot,
    cutawayNodes: { roof, wallLeft, wallRight, windowLeft, windowRight }
  }
}

function mountCoachShellFromGlb(
  modelKey: 'coach-lounge' | 'coach-cafe',
  assets: AssetRegistry | null | undefined,
  palette: TrainMaterialPalette,
  cutawayUniforms: CutawayPartUniforms,
  wheelPivots: THREE.Object3D[],
  curtainPanels: BuiltCarriage['curtainPanels'],
  slidingDoors: SlidingDoorPanel[],
  options?: { skipCurtains?: boolean }
): {
  shellRoot: THREE.Group
  cutawayNodes: BuiltCarriage['cutawayNodes']
  usingBlender: boolean
} {
  if (!assets || !assets.hasModel(modelKey)) {
    const fb = buildFallbackCoachShell(palette, cutawayUniforms)
    return { ...fb, usingBlender: false }
  }

  const shellRoot = assets.cloneModel(modelKey, { cloneMaterials: false })
  collectWheelPivots(shellRoot, wheelPivots)

  // Seal the faint dashed emissive cove-LED seam under the lower window sill (`int_sill_cove_led_*`)
  const stripNodes: THREE.Object3D[] = []
  shellRoot.traverse((obj) => {
    const n = obj.name || ''
    if (/^int_sill_cove_led/i.test(n)) {
      stripNodes.push(obj)
    }
  })
  for (const node of stripNodes) {
    node.removeFromParent()
  }

  const roof = shellRoot.getObjectByName('roof') ?? null
  const wallLeft = shellRoot.getObjectByName('wall_left') ?? null
  const wallRight = shellRoot.getObjectByName('wall_right') ?? null
  const windowLeft = shellRoot.getObjectByName('window_left') ?? null
  const windowRight = shellRoot.getObjectByName('window_right') ?? null

  // Bind & merge ALL non-cutaway, non-wheel structural parts in ONE pass by material!
  const isWheelNode = (o: THREE.Object3D) => /^wheel_axle_\d+$/i.test(o.name || '')
  // Keep front vestibule door (`_1`) unmerged for smooth sliding plug animation (saves 6 draw calls!)
  const frontDoorSuffix = '_1'
  const isSlidingDoorLeaf = (o: THREE.Object3D) =>
    /^vest_door_leaf_/i.test(o.name || '') && (o.name || '').endsWith(frontDoorSuffix)
  const isSlidingDoorPane = (o: THREE.Object3D) =>
    /^pane_vest_door_/i.test(o.name || '') && (o.name || '').endsWith(frontDoorSuffix)
  const cutawaySet = new Set<THREE.Object3D | null>([
    roof,
    wallLeft,
    wallRight,
    windowLeft,
    windowRight
  ])
  for (const staticName of ['floor_chassis', 'bogies', 'end_bulkheads', 'gangway_bellows']) {
    const node = shellRoot.getObjectByName(staticName)
    if (node) {
      palette.bindGlbMaterials(node)
      if (staticName === 'bogies' || staticName === 'gangway_bellows') {
        disableSubtreeShadowCasting(node)
      }
    }
  }
  for (const axle of wheelPivots) {
    consolidateUntexturedStaticMeshes(axle)
    mergeStaticMeshesByMaterial(axle)
    disableSubtreeShadowCasting(axle)
  }
  const preserveThemeMats = new Set<THREE.Material>([
    palette.walnut,
    palette.oakFloor,
    palette.velvetTerracotta,
    palette.velvetForest,
    palette.headrestAccent,
    palette.acousticPanel,
    palette.brass,
    palette.linenCream,
    palette.creamCeiling,
    palette.frostedGlass,
    palette.floorLedDot,
    palette.swissRed,
    palette.swissWhite,
    palette.doorReadyLed
  ])
  consolidateUntexturedStaticMeshes(shellRoot, {
    skipNode: (o) => cutawaySet.has(o) || isWheelNode(o),
    preserveMaterials: preserveThemeMats
  })
  mergeStaticMeshesByMaterial(shellRoot, (o) => cutawaySet.has(o) || isWheelNode(o))
  applyExteriorShadowDiscipline(shellRoot)

  // Helper to preserve live-themeable cutaway materials & animated sliding vestibule doors!
  const isThemeOrDoorMat = (obj: THREE.Object3D): boolean => {
    if (isSlidingDoorLeaf(obj) || isSlidingDoorPane(obj)) return true
    if (!(obj instanceof THREE.Mesh)) return false
    const m = Array.isArray(obj.material) ? obj.material[0] : obj.material
    const k = (m?.name || '').toLowerCase().replace(/\.\d+$/, '')
    return (
      k === 'theme_wainscot' ||
      k === 'theme_wood' ||
      k === 'theme_brass' ||
      k === 'theme_curtain' ||
      k === 'theme_acoustic_panel' ||
      k === 'theme_ceiling' ||
      k === 'ext_swiss_red' ||
      k === 'ext_swiss_white' ||
      k === 'frosted_glass' ||
      k === 'door_ready_led'
    )
  }

  // Bind cutaway structural subtrees with strict opaque-when-closed opacity uniforms & consolidate static trims!
  if (roof) {
    palette.bindCutawayGlbSubtree(roof, cutawayUniforms.roof, {
      isSkylightGlass: modelKey !== 'coach-cafe'
    })
    consolidateUntexturedStaticMeshes(roof, {
      skipNode: isThemeOrDoorMat,
      cutawayOpacityUniform: cutawayUniforms.roof
    })
    mergeStaticMeshesByMaterial(roof)
    applyExteriorShadowDiscipline(roof)
  }

  const collectDoorsForSide = (
    wallNode: THREE.Object3D | null,
    winNode: THREE.Object3D | null,
    side: 1 | -1
  ) => {
    if (!wallNode) return
    const leaves: THREE.Object3D[] = []
    wallNode.traverse((obj) => {
      if (isSlidingDoorLeaf(obj)) leaves.push(obj)
    })
    const panesBySuffix = new Map<string, THREE.Object3D>()
    winNode?.traverse((obj) => {
      if (isSlidingDoorPane(obj)) {
        const suffix = (obj.name || '').replace(/^pane_vest_door_/i, '')
        panesBySuffix.set(suffix, obj)
      }
    })
    for (const leaf of leaves) {
      const suffix = (leaf.name || '').replace(/^vest_door_leaf_/i, '')
      const pane = panesBySuffix.get(suffix) ?? null
      const box = new THREE.Box3().setFromObject(leaf)
      const center = new THREE.Vector3()
      box.getCenter(center)
      // Slide plug doors smoothly inward along Z (toward car center) so they glide clear of the doorway!
      const slideDirZ = center.z >= 0 ? -1 : 1
      // Warm amber illuminated vestibule portal backing revealed cleanly behind the open sliding door!
      const glowGeom = new THREE.BoxGeometry(0.06, 1.78, 0.70)
      const glowMesh = new THREE.Mesh(glowGeom, palette.lampShadeWarm)
      glowMesh.name = `VestibuleOpenPortal_${suffix}`
      glowMesh.position.set(side * (CARRIAGE_HALF_W - 0.045), 2.04, center.z)
      glowMesh.visible = false
      glowMesh.castShadow = false
      glowMesh.receiveShadow = false
      wallNode.add(glowMesh)

      slidingDoors.push({
        side,
        leaf,
        pane,
        vestibuleGlow: glowMesh,
        baseLeafX: leaf.position.x,
        baseLeafZ: leaf.position.z,
        basePaneX: pane ? pane.position.x : 0,
        basePaneZ: pane ? pane.position.z : 0,
        slideDirZ
      })
    }
  }

  if (wallLeft) {
    palette.bindCutawayGlbSubtree(wallLeft, cutawayUniforms.wallLeft)
    consolidateUntexturedStaticMeshes(wallLeft, {
      skipNode: isThemeOrDoorMat,
      cutawayOpacityUniform: cutawayUniforms.wallLeft
    })
    mergeStaticMeshesByMaterial(wallLeft, isSlidingDoorLeaf)
    if (modelKey === 'coach-cafe') {
      disableSubtreeShadowCasting(wallLeft)
    } else {
      applyExteriorShadowDiscipline(wallLeft)
    }
    if (!options?.skipCurtains) {
      mountSculptedCurtains(assets, palette, wallLeft, cutawayUniforms.wallLeft, 1, curtainPanels)
    }
  }
  if (wallRight) {
    palette.bindCutawayGlbSubtree(wallRight, cutawayUniforms.wallRight)
    consolidateUntexturedStaticMeshes(wallRight, {
      skipNode: isThemeOrDoorMat,
      cutawayOpacityUniform: cutawayUniforms.wallRight
    })
    mergeStaticMeshesByMaterial(wallRight, isSlidingDoorLeaf)
    if (modelKey === 'coach-cafe') {
      disableSubtreeShadowCasting(wallRight)
    } else {
      applyExteriorShadowDiscipline(wallRight)
    }
    if (!options?.skipCurtains) {
      const rightBays =
        modelKey === 'coach-cafe'
          ? WINDOW_BAY_CENTERS.filter((cz) => cz > -5.5)
          : WINDOW_BAY_CENTERS
      mountSculptedCurtains(assets, palette, wallRight, cutawayUniforms.wallRight, -1, curtainPanels, rightBays)
    }
  }
  if (windowLeft) {
    palette.bindCutawayGlbSubtree(windowLeft, cutawayUniforms.wallLeft)
    mergeStaticMeshesByMaterial(windowLeft, isSlidingDoorPane)
    disableSubtreeShadowCasting(windowLeft)
  }
  if (windowRight) {
    palette.bindCutawayGlbSubtree(windowRight, cutawayUniforms.wallRight)
    mergeStaticMeshesByMaterial(windowRight, isSlidingDoorPane)
    disableSubtreeShadowCasting(windowRight)
  }

  collectDoorsForSide(wallLeft, windowLeft, 1)
  collectDoorsForSide(wallRight, windowRight, -1)

  return {
    shellRoot,
    cutawayNodes: { roof, wallLeft, wallRight, windowLeft, windowRight },
    usingBlender: true
  }
}

/**
 * 1. Lead Streamlined Locomotive — Sculpted Blender Snowpiercer-meets-Orient-Express Grand Locomotive
 */
export function buildLocomotive(
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null
): BuiltCarriage {
  const root = new THREE.Group()
  root.name = 'Car_0_Locomotive'
  const wheelPivots: THREE.Object3D[] = []
  const cutawayUniforms: CutawayPartUniforms = {
    roof: uniform(1.0),
    wallLeft: uniform(1.0),
    wallRight: uniform(1.0)
  }

  let usingBlender = false
  if (assets && assets.hasModel('locomotive')) {
    const locoGlb = assets.cloneModel('locomotive', { cloneMaterials: false })
    palette.bindGlbMaterials(locoGlb)
    collectWheelPivots(locoGlb, wheelPivots)
    for (const axle of wheelPivots) {
      consolidateUntexturedStaticMeshes(axle)
      mergeStaticMeshesByMaterial(axle)
      disableSubtreeShadowCasting(axle)
    }
    consolidateUntexturedStaticMeshes(locoGlb, {
      skipNode: (o) => /^wheel_axle_\d+$/i.test(o.name || ''),
      preserveMaterials: new Set<THREE.Material>([
        palette.bodySlate,
        palette.bodySlateDark,
        palette.bodyIvory,
        palette.swissRed,
        palette.swissWhite,
        palette.headlampLens
      ])
    })
    mergeStaticMeshesByMaterial(locoGlb, (o) => /^wheel_axle_\d+$/i.test(o.name || ''))
    applyExteriorShadowDiscipline(locoGlb)
    root.add(locoGlb)
    usingBlender = true
  } else {
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.14, 2.3, CARRIAGE_LENGTH_M - 1.0),
      palette.bodySlate
    )
    hull.position.set(0, 2.2, 0)
    root.add(hull)
  }

  // Soft additive volumetric dusk/night headlight cones aligned to flush LED projector strips (+/-0.72, 1.44, 9.34)
  const beamLen = 30.0
  const coneGeom = new THREE.CylinderGeometry(0.16, 3.4, beamLen, 16, 1, true)
  coneGeom.translate(0, -beamLen * 0.5, 0)
  coneGeom.rotateX(-Math.PI / 2)
  const coneL = new THREE.Mesh(coneGeom, palette.headlightConeMat)
  coneL.position.set(0.72, 1.44, 9.35)
  coneL.rotation.x = 0.045
  coneL.visible = false
  const coneR = new THREE.Mesh(coneGeom, palette.headlightConeMat)
  coneR.position.set(-0.72, 1.44, 9.35)
  coneR.rotation.x = 0.045
  coneR.visible = false
  root.add(coneL, coneR)

  const headlightSpot = new THREE.SpotLight(0xffe4ae, 0, 82, 0.52, 0.58, 1.25)
  headlightSpot.position.set(0, 1.65, 9.28)
  headlightSpot.target.position.set(0, 0.2, 36)
  root.add(headlightSpot, headlightSpot.target)

  return {
    role: 'loco',
    name: 'Lead Streamlined Locomotive',
    root,
    usingBlenderAssets: usingBlender,
    wheelPivots,
    cutawayNodes: { roof: null, wallLeft: null, wallRight: null, windowLeft: null, windowRight: null },
    cutawayUniforms,
    curtainPanels: [],
    slidingDoors: [],
    mountedProps: [],
    interiorGroup: null,
    propsRoot: null,
    interiorOnlyMeshes: [],
    interiorLights: [],
    stoveLight: null,
    headlightCones: [coneL, coneR],
    headlightSpot,
    windowPose: { eye: new THREE.Vector3(0, 2.75, 6.2), look: new THREE.Vector3(0, 2.35, 28) },
    seatPoses: [
      {
        id: 'loco-cab',
        label: 'Driver Cab',
        side: 'left',
        eye: new THREE.Vector3(0, 2.75, 6.2),
        look: new THREE.Vector3(0, 2.35, 28)
      }
    ],
    cabinCenter: new THREE.Vector3(0, 2.1, 0)
  }
}

/**
 * 2. Car 1 — Panorama Observation Lounge (Primary Living Interior)
 * Sculpted Blender coach shell, curved club armchairs, fiddle-rail tables, pleated brass lamps,
 * Nordic cast-iron parlor stove with pulsing embers, curved porcelain tea service & 6 cozy props.
 */
export function buildPanoramaLoungeCar(
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null
): BuiltCarriage {
  const root = new THREE.Group()
  root.name = 'Car_1_PanoramaLounge'
  const wheelPivots: THREE.Object3D[] = []
  const curtainPanels: BuiltCarriage['curtainPanels'] = []
  const slidingDoors: SlidingDoorPanel[] = []
  const cutawayUniforms: CutawayPartUniforms = {
    roof: uniform(1.0),
    wallLeft: uniform(1.0),
    wallRight: uniform(1.0)
  }

  const { shellRoot, cutawayNodes, usingBlender } = mountCoachShellFromGlb(
    'coach-lounge',
    assets,
    palette,
    cutawayUniforms,
    wheelPivots,
    curtainPanels,
    slidingDoors
  )
  root.add(shellRoot)

  // Sculpted Interior Living Lounge Group
  const interior = new THREE.Group()
  interior.name = 'LoungeInterior'
  interior.position.y = CARRIAGE_FLOOR_Y

  // Non-interactive static furniture subgroup merged by material for Overland-grade draw-call efficiency!
  const staticFurniture = new THREE.Group()
  staticFurniture.name = 'LoungeStaticFurniture'
  interior.add(staticFurniture)

  // Interactive table lamps merged into 2 shared meshes (brass + warm shade) preserving interactiveKind='lamp'!
  const lampsGroup = new THREE.Group()
  lampsGroup.name = 'LoungeInteractiveLamps'
  lampsGroup.userData.interactiveKind = 'lamp'
  interior.add(lampsGroup)

  // Center aisle runner carpet centered cleanly in the SBB 2+1 aisle (x = +0.18, between -0.22 and +0.58 plinths!)
  const rug = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.014, 15.2), palette.rugNordic)
  rug.position.set(0.18, 0.007, 0)
  rug.receiveShadow = true
  interior.add(rug)

  // Authentic SBB Giruno 1st Class 2+1 facing bays across ALL 7 rectangular windows (`2.20m` pitch: -6.6..+6.6)
  // Strict 1-to-1 alignment: cantilevered grey window table centered on each 1.62m window; solid matte-white 0.58m piers strictly behind seatbacks!
  // Zero hotel bedside lamps on empty tables — lighting comes naturally from sculpted white dual-cove ceiling & illuminated frosted luggage racks!
  const PLINTH_H = 0.065
  for (let i = 0; i < WINDOW_BAY_CENTERS.length; i++) {
    const bz = WINDOW_BAY_CENTERS[i]
    const uphVariant = i % 2 === 0 ? 'primary' : 'secondary'

    // +X Side: 1 wide solo SBB 1st Class facing bay (Platform Window Seat side!)
    const soloA = cloneInteriorGlb(assets, 'armchair', palette, { upholsteryVariant: uphVariant })
    soloA.position.set(1.00, PLINTH_H, bz - 0.82)
    soloA.rotation.y = 0

    const soloB = cloneInteriorGlb(assets, 'armchair', palette, { upholsteryVariant: uphVariant })
    soloB.position.set(1.00, PLINTH_H, bz + 0.82)
    soloB.rotation.y = Math.PI

    const soloTable = cloneInteriorGlb(assets, 'lounge-table', palette)
    soloTable.position.set(1.08, PLINTH_H, bz)
    soloTable.rotation.y = 0

    staticFurniture.add(soloA, soloB, soloTable)

    // -X Side: 2 side-by-side SBB 1st Class seats facing across cantilevered matte-grey table (authentic 2+1!)
    for (const pairX of [-1.10, -0.50]) {
      const pairA = cloneInteriorGlb(assets, 'armchair', palette, { upholsteryVariant: uphVariant })
      pairA.position.set(pairX, PLINTH_H, bz - 0.82)
      pairA.rotation.y = 0

      const pairB = cloneInteriorGlb(assets, 'armchair', palette, { upholsteryVariant: uphVariant })
      pairB.position.set(pairX, PLINTH_H, bz + 0.82)
      pairB.rotation.y = Math.PI

      staticFurniture.add(pairA, pairB)
    }

    const pairTable = cloneInteriorGlb(assets, 'lounge-table', palette)
    pairTable.position.set(-0.92, PLINTH_H, bz)
    pairTable.rotation.y = Math.PI
    pairTable.scale.set(1.52, 1.0, 1.0)
    staticFurniture.add(pairTable)

    // Hero tabletop vignette on the center solo window table (+X, z = 0.0, top y = 0.740m above floor):
    // Tucked slightly toward the seated passenger (`z = -0.14`) so the brushed-aluminum cupholder (`z = +0.23`)
    // and facing seat's recessed dual Swiss power sockets stay 100% unobstructed in `Window` view!
    if (bz === 0.0) {
      const teaGroup = cloneInteriorGlb(assets, 'tea-service', palette, { interactiveKind: 'tea' })
      teaGroup.name = 'InteractiveTeaService'
      teaGroup.position.set(0.96, 0.742, -0.16)
      consolidateUntexturedStaticMeshes(teaGroup, { preserveMaterials: new Set([palette.brass]) })
      mergeStaticMeshesByMaterial(teaGroup)
      teaGroup.traverse((o) => {
        o.userData.interactiveKind = 'tea'
      })

      const steam = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.34), palette.steamMat)
      steam.position.set(-0.06, 0.26, -0.06)
      steam.rotation.y = Math.PI * 0.44
      teaGroup.add(steam)
      interior.add(teaGroup)
    }
  }

  // Live Ceiling-Mounted SBB Blue/White PID Route Display (`03` & `05`, hanging cleanly over the 2+1 aisle!)
  const pidDisplay = new SbbPidDisplay(palette.bodySlateDark, palette.brass)
  pidDisplay.group.position.set(0.14, 1.88, 3.30)
  interior.add(pidDisplay.group)

  mergeStaticMeshesByMaterial(staticFurniture)
  interior.remove(lampsGroup)

  // Subtle warm volumetric golden-hour sunlight shafts slanting through panoramic windows + floating dust motes!
  // Merged cleanly into 2 draw calls total, auto-hidden in exterior/platform views via `interior.visible`!
  const sunbeamsGroup = new THREE.Group()
  sunbeamsGroup.name = 'LoungeGoldenSunbeams'
  const shaftGeom = new THREE.PlaneGeometry(1.55, 2.55)
  for (const bz of [-3.2, 0.0, 3.2]) {
    const shaft = new THREE.Mesh(shaftGeom, palette.sunbeamMat)
    shaft.position.set(0.32, 1.15, bz + 0.14)
    shaft.rotation.set(0.10, -0.34, 0.62)
    sunbeamsGroup.add(shaft)
  }
  mergeStaticMeshesByMaterial(sunbeamsGroup)
  shaftGeom.dispose()
  interior.add(sunbeamsGroup)

  const motesGroup = new THREE.Group()
  motesGroup.name = 'LoungeSunlitDustMotes'
  const moteGeom = new THREE.PlaneGeometry(0.022, 0.022)
  for (let i = 0; i < 34; i++) {
    const s1 = Math.sin(i * 12.9898) * 43758.5453
    const s2 = Math.sin(i * 78.233 + 1.3) * 43758.5453
    const s3 = Math.sin(i * 39.346 + 2.7) * 43758.5453
    const rx = s1 - Math.floor(s1)
    const ry = s2 - Math.floor(s2)
    const rz = s3 - Math.floor(s3)
    const mote = new THREE.Mesh(moteGeom, palette.dustMoteMat)
    mote.position.set(-0.35 + rx * 1.45, 0.72 + ry * 1.32, -4.4 + rz * 8.8)
    mote.rotation.y = (i % 3) * 0.95
    motesGroup.add(mote)
  }
  mergeStaticMeshesByMaterial(motesGroup)
  moteGeom.dispose()
  interior.add(motesGroup)

  disableSubtreeShadowCasting(interior)
  root.add(interior)

  // Mount all 6 curated sculpted Blender cozy cabin props with spring-pop animation
  // plus golden sunbeams & floating dust motes strictly inside `propsRoot` (note `builtProps.root` ALREADY has y = CARRIAGE_FLOOR_Y!)
  const builtProps = buildCarriageCabinProps('lounge', palette, assets)
  interior.remove(sunbeamsGroup, motesGroup)
  builtProps.root.add(sunbeamsGroup, motesGroup)
  disableSubtreeShadowCasting(builtProps.root)
  root.add(builtProps.root)

  // Clickable in-seat posture triggers (0 draw calls: material.visible=false)
  addSeatClickTrigger(interior, 0, [0.78, 1.05, 0.78], [1.00, 0.56, -0.82])
  addSeatClickTrigger(interior, 1, [1.10, 1.05, 0.78], [-0.80, 0.56, -0.82])

  // Permanently mounted practical interior PointLights (strict floor clearance: y - distance >= +0.03m > 0 -> ZERO under-train leak!)
  // lampLightA (2700K warm) bathes the hero passenger desk (z = 0), mug, teapot & open journal directly!
  const lampLightA = new THREE.PointLight(0xffcb82, 2.8, 2.35, 1.7)
  lampLightA.position.set(0.55, 2.38, 0.25)
  const lampLightB = new THREE.PointLight(0xffd292, 2.2, 2.42, 1.8)
  lampLightB.position.set(-0.15, 2.58, -3.2)
  // Indirect ceiling cove / under-sill Ambient Glow fill light (modulated smoothly by `Ambient Glow` toggle!)
  const stoveLight = new THREE.PointLight(0xffb664, 1.5, 2.10, 1.8)
  stoveLight.position.set(0.0, 2.46, 2.4)
  root.add(lampLightA, lampLightB, stoveLight)

  const loungeSeats: readonly CarriageSeatPose[] = [
    {
      id: 'lounge-window-armchair',
      label: 'Platform Window Seat',
      side: 'left',
      // Seated INSIDE the +X solo SBB 1st Class window seat at authentic seated eye height (`y = 1.24m`)
      // framing the cantilevered matte-grey table with recessed brushed-aluminum cupholder, facing SBB red-headrest seat (`1`),
      // recessed dual Swiss power sockets under armrest, brushed aluminum window sill & Zurich platform!
      eye: new THREE.Vector3(0.76, CARRIAGE_FLOOR_Y + 1.24, -0.78),
      look: new THREE.Vector3(1.88, CARRIAGE_FLOOR_Y + 0.90, 1.02),
      maxYawDeg: 78,
      maxPitchDeg: 22
    },
    {
      id: 'lounge-fireside-armchair',
      label: 'Opposite Bay Seat',
      side: 'right',
      // Seated inside the -X 2-seat bay at authentic eye height (`y = 1.24m`) looking diagonally forward across
      // the 2+1 aisle, raised plinth aluminum step edges, overhead frosted-glass luggage racks & live SBB PID route screen!
      eye: new THREE.Vector3(-0.46, CARRIAGE_FLOOR_Y + 1.24, -0.76),
      look: new THREE.Vector3(0.24, CARRIAGE_FLOOR_Y + 1.32, 4.40),
      maxYawDeg: 78,
      maxPitchDeg: 22
    }
  ]

  return {
    role: 'lounge',
    name: 'SBB 1st Class Saloon',
    root,
    usingBlenderAssets: usingBlender,
    wheelPivots,
    cutawayNodes,
    cutawayUniforms,
    curtainPanels,
    slidingDoors,
    mountedProps: builtProps.props,
    interiorGroup: interior,
    propsRoot: builtProps.root,
    interiorOnlyMeshes: collectInteriorOnlyMeshes(shellRoot),
    interiorLights: [lampLightA, lampLightB],
    stoveLight,
    pidDisplay,
    headlightCones: [],
    headlightSpot: null,
    windowPose: {
      eye: loungeSeats[0].eye.clone(),
      look: loungeSeats[0].look.clone()
    },
    seatPoses: loungeSeats,
    cabinCenter: new THREE.Vector3(0, CARRIAGE_FLOOR_Y + 1.05, 0.0)
  }
}

export interface InstancedCoachExteriorPart {
  name: string
  geometry: THREE.BufferGeometry
  material: THREE.Material
  castShadow: boolean
  receiveShadow: boolean
  ownedMaterial?: boolean
}

/**
 * Extract a lean GPU-instanced exterior batch (~6–8 draw calls total for all 14 non-active
 * passenger coaches in the 16-car consist!) directly from `coach-lounge.glb`, including a
 * warm backlit interior liner visible through the panoramic window ribbon!
 */
export function extractInstancedCoachExteriorParts(
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null
): InstancedCoachExteriorPart[] {
  const parts: InstancedCoachExteriorPart[] = []

  // Sleek jet-black daytime window backing that warms softly into amber interior glow at dusk/night (`01-ext-giruno-rabe501.jpg`!)
  const duskLiner = float(1.0).sub(palette.shared.uDaylight).clamp(0.0, 1.0)
  const linerMat = new THREE.MeshStandardNodeMaterial({
    color: '#12161c',
    roughness: 0.88,
    metalness: 0.0
  })
  linerMat.emissiveNode = color('#ffbd6a').mul(
    palette.shared.uInteriorGlow.mul(duskLiner.mul(0.82).add(0.03))
  )
  const linerGeom = new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.56, 1.48, CARRIAGE_LENGTH_M - 1.45)
  linerGeom.translate(0, CARRIAGE_FLOOR_Y + 0.98, 0)
  parts.push({
    name: 'InstancedCoach_WarmInteriorLiner',
    geometry: linerGeom,
    material: linerMat,
    castShadow: false,
    receiveShadow: false,
    ownedMaterial: true
  })

  if (assets && assets.hasModel('coach-lounge')) {
    const shell = assets.cloneModel('coach-lounge', { cloneMaterials: false })

    // Strip internal wainscot/floor/ceiling/cove LED meshes BEFORE bindGlbMaterials overwrites material names!
    const removeInteriorNodes: THREE.Object3D[] = []
    shell.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      const m = Array.isArray(obj.material) ? obj.material[0] : obj.material
      const k = (m?.name || '').toLowerCase().replace(/\.\d+$/, '')
      if (
        k === 'theme_wainscot' ||
        k === 'theme_ceiling' ||
        k === 'theme_floor' ||
        k === 'theme_acoustic_panel' ||
        k === 'frosted_glass' ||
        k === 'cove_led_warm' ||
        k === 'floor_led_dot'
      ) {
        removeInteriorNodes.push(obj)
      }
    })
    for (const r of removeInteriorNodes) {
      r.parent?.remove(r)
    }

    palette.bindGlbMaterials(shell)

    // Replace window glazing meshes with non-cutaway shared panoramic glazing
    const opaqueUnit = uniform(1.0)
    const instGlassMat = createWindowGlazingMaterial(palette.shared, opaqueUnit, false)
    const instSkylightMat = createWindowGlazingMaterial(palette.shared, opaqueUnit, true)

    shell.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      const m = Array.isArray(obj.material) ? obj.material[0] : obj.material
      const k = (m?.name || '').toLowerCase().replace(/\.\d+$/, '')
      // Bind window panes & roof skylights cleanly
      let cur: THREE.Object3D | null = obj
      let isWindow = false
      let isRoof = false
      while (cur && cur !== shell) {
        if (cur.name === 'window_left' || cur.name === 'window_right') isWindow = true
        if (cur.name === 'roof') isRoof = true
        cur = cur.parent
      }
      if (isWindow || (k.includes('glass') && k !== 'frosted_glass') || k.includes('window')) {
        obj.material = isRoof ? instSkylightMat : instGlassMat
        obj.castShadow = false
      }
    })

    const preserveMats = new Set<THREE.Material>([
      instGlassMat,
      instSkylightMat,
      palette.bodySlate,
      palette.bodySlateDark,
      palette.bodyIvory,
      palette.swissRed,
      palette.doorReadyLed,
      palette.brass,
      palette.darkSteel,
      palette.wheelSteel,
      palette.rubberGangway
    ])
    consolidateUntexturedStaticMeshes(shell, { preserveMaterials: preserveMats })
    mergeStaticMeshesByMaterial(shell)
    shell.updateMatrixWorld(true)

    let idx = 0
    shell.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || !obj.geometry) return
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
      if (!mat) return
      const geom = obj.geometry.clone()
      geom.applyMatrix4(obj.matrixWorld)
      const isGlass = mat === instGlassMat || mat === instSkylightMat
      const isPrimaryHull = mat === palette.bodySlate || mat === palette.bodyIvory || idx === 0
      parts.push({
        name: `InstancedCoach_Part_${idx++}`,
        geometry: geom,
        material: mat,
        castShadow: !isGlass && isPrimaryHull,
        receiveShadow: !isGlass,
        ownedMaterial: isGlass
      })
    })
    return parts
  }

  // Synchronous unit-test fallback exterior shell (hull + roof + bogies + glass ribbon)
  const hullGeom = new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.08, 2.25, CARRIAGE_LENGTH_M - 0.12)
  hullGeom.translate(0, CARRIAGE_FLOOR_Y + 1.15, 0)
  const bogieGeom = new THREE.BoxGeometry(2.2, 0.72, CARRIAGE_LENGTH_M - 2.4)
  bogieGeom.translate(0, 0.56, 0)
  parts.push(
    {
      name: 'InstancedCoach_FallbackHull',
      geometry: hullGeom,
      material: palette.bodySlate,
      castShadow: true,
      receiveShadow: true
    },
    {
      name: 'InstancedCoach_FallbackBogies',
      geometry: bogieGeom,
      material: palette.darkSteel,
      castShadow: false,
      receiveShadow: true
    }
  )
  return parts
}

/**
 * Lean 3-draw-call LOD1 Exterior Coach Proxy (~96 tris total per car vs ~48,000 tris for Near GLB!)
 * rendered for distant coaches (`> 68m` from camera) in exterior & platform views. Matches exact
 * Modern Nordic Express slate-blue hull, warm ivory window fascia, warm backlit window ribbon,
 * roof vault, twin bogies & gangway bellows silhouette!
 */
export function buildFarInstancedCoachParts(
  palette: TrainMaterialPalette
): InstancedCoachExteriorPart[] {
  const hullGroup = new THREE.Group()
  // Lower slate hull
  const lowerBody = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.04, 1.05, CARRIAGE_LENGTH_M - 0.06),
    palette.bodySlate
  )
  lowerBody.position.set(0, CARRIAGE_FLOOR_Y + 0.45, 0)
  // Beveled slate roof crown
  const roofLower = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.14, 0.34, CARRIAGE_LENGTH_M - 0.10),
    palette.bodySlate
  )
  roofLower.position.set(0, CARRIAGE_FLOOR_Y + 2.48, 0)
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.56, 0.20, CARRIAGE_LENGTH_M - 0.32),
    palette.bodySlate
  )
  roofCap.position.set(0, CARRIAGE_FLOOR_Y + 2.74, 0)
  hullGroup.add(lowerBody, roofLower, roofCap)
  mergeStaticMeshesByMaterial(hullGroup)

  const fasciaGroup = new THREE.Group()
  // Continuous deep matte-graphite panoramic window ribbon & piers matching the Swiss/Nordic exterior!
  const upperStripe = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.02, 0.22, CARRIAGE_LENGTH_M - 0.08),
    palette.bodySlateDark
  )
  upperStripe.position.set(0, CARRIAGE_FLOOR_Y + 2.20, 0)
  const lowerStripe = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.02, 0.14, CARRIAGE_LENGTH_M - 0.08),
    palette.bodySlateDark
  )
  lowerStripe.position.set(0, CARRIAGE_FLOOR_Y + 1.02, 0)
  for (const mz of [-8.4, -5.5, -3.3, -1.1, 1.1, 3.3, 5.5, 8.4]) {
    const mullion = new THREE.Mesh(
      new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.01, 0.96, mz === -8.4 || mz === 8.4 ? 1.05 : 0.56),
      palette.bodySlateDark
    )
    mullion.position.set(0, CARRIAGE_FLOOR_Y + 1.26, mz)
    fasciaGroup.add(mullion)
  }
  fasciaGroup.add(upperStripe, lowerStripe)
  mergeStaticMeshesByMaterial(fasciaGroup)

  // Continuous jet-black daytime panoramic window band warming smoothly at dusk/night (`01-ext-giruno-rabe501.jpg`!)
  const duskRibbon = float(1.0).sub(palette.shared.uDaylight).clamp(0.0, 1.0)
  const winGlowMat = new THREE.MeshStandardNodeMaterial({
    color: '#10151c',
    roughness: 0.14,
    metalness: 0.28
  })
  winGlowMat.emissiveNode = color('#ffb85c').mul(
    palette.shared.uInteriorGlow.mul(duskRibbon.mul(0.88).add(0.02))
  )
  const winRibbonGeom = new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.10, 1.04, CARRIAGE_LENGTH_M - 0.65)
  winRibbonGeom.translate(0, CARRIAGE_FLOOR_Y + 1.62, 0)

  // Undercarriage bogie frames + gangway bellows merged into 1 draw call
  const bogieGroup = new THREE.Group()
  for (const bz of [-BOGIE_OFFSET_Z, BOGIE_OFFSET_Z]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.72, 3.15), palette.darkSteel)
    bogie.position.set(0, 0.56, bz)
    bogieGroup.add(bogie)
  }
  const underbelly = new THREE.Mesh(
    new THREE.BoxGeometry(2.15, 0.48, CARRIAGE_LENGTH_M - 8.2),
    palette.darkSteel
  )
  underbelly.position.set(0, 0.68, 0)
  for (const gz of [-CARRIAGE_LENGTH_M * 0.5 - 0.22, CARRIAGE_LENGTH_M * 0.5 + 0.22]) {
    const gangway = new THREE.Mesh(new THREE.BoxGeometry(2.18, 2.32, 0.48), palette.darkSteel)
    gangway.position.set(0, CARRIAGE_FLOOR_Y + 1.24, gz)
    bogieGroup.add(gangway)
  }
  bogieGroup.add(underbelly)
  mergeStaticMeshesByMaterial(bogieGroup)

  // Authentic SBB Giruno Signal Red accents merged into 1 single instanced draw call:
  // Continuous upper roof-edge red cant stripe + full-height red plug doors on BOTH sides of all 14 distant coaches!
  const swissRedGroup = new THREE.Group()
  for (const side of [-1, 1] as const) {
    const cantRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.18, CARRIAGE_LENGTH_M - 0.04),
      palette.swissRed
    )
    cantRed.position.set(side * (CARRIAGE_HALF_W - 0.015), 3.18, 0)
    swissRedGroup.add(cantRed)
    for (const dz of [-8.3, 8.3]) {
      const redDoor = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 1.90, 0.84),
        palette.swissRed
      )
      redDoor.position.set(side * (CARRIAGE_HALF_W - 0.01), 2.09, dz)
      swissRedGroup.add(redDoor)
    }
  }
  mergeStaticMeshesByMaterial(swissRedGroup)

  const extractFirst = (g: THREE.Group, fallback: THREE.BufferGeometry): THREE.BufferGeometry => {
    let found: THREE.BufferGeometry | null = null
    g.traverse((o) => {
      if (!found && o instanceof THREE.Mesh && o.geometry) found = o.geometry
    })
    return found ?? fallback
  }

  return [
    {
      name: 'InstancedCoachFar_Hull',
      geometry: extractFirst(hullGroup, new THREE.BoxGeometry(3, 2, 18)),
      material: palette.bodySlate,
      castShadow: false,
      receiveShadow: true
    },
    {
      name: 'InstancedCoachFar_Fascia',
      geometry: extractFirst(fasciaGroup, new THREE.BoxGeometry(3, 1, 18)),
      material: palette.bodySlateDark,
      castShadow: false,
      receiveShadow: true
    },
    {
      name: 'InstancedCoachFar_SwissRed',
      geometry: extractFirst(swissRedGroup, new THREE.BoxGeometry(3, 0.2, 18)),
      material: palette.swissRed,
      castShadow: false,
      receiveShadow: true
    },
    {
      name: 'InstancedCoachFar_Windows',
      geometry: winRibbonGeom,
      material: winGlowMat,
      castShadow: false,
      receiveShadow: false,
      ownedMaterial: true
    },
    {
      name: 'InstancedCoachFar_Bogies',
      geometry: extractFirst(bogieGroup, new THREE.BoxGeometry(2.2, 0.7, 16)),
      material: palette.darkSteel,
      castShadow: false,
      receiveShadow: true
    }
  ]
}

/**
 * 3a. Car 04 — Authentic ÖBB/SBB Nightjet New Generation Sleeper & Mini Cabins (`sleeper`)
 * Two real-world Nightjet zones along the 18m car (100% NON-WOOD!):
 *   - Zone A (`z = -6.4, -3.2, 0.0`): 3 enclosed Private Sleeper Compartments (`Abteil`, `sleeper-berth.glb`)
 *     separated from the `+X` corridor by a modern architectural sliding-glass corridor partition, with
 *     facing lower & upper berths, sculpted curved matte-white upper-bunk safety rails, illuminated
 *     recessed overhead power-socket alcoves, charcoal wool cushions & hanging fabric pockets, iconic
 *     Nightjet Signal-Red folded blankets & white pillows, and cantilevered breakfast tables.
 *   - Zone B (`z = +2.62, +4.58, +6.54`): 3 two-tier stacked Solo `Mini Cabins` + shoe/luggage locker &
 *     pull-out stair columns (`sleeper-minicabin.glb`) with rounded matte-grey entry collars, black RFID
 *     readers with glowing cyan LED dots, oval `13`/`14` badges, micro-perforated acoustic inner walls,
 *     warm indirect ceiling LED strips, signal-red folded blankets & rounded folding breakfast trays!
 *   - Side Corridor (`+X`): dark speckled carpet runner, continuous brushed-aluminum window handrail &
 *     red corridor emergency hammer accents bound to `wallLeft` cutaway!
 */
export function buildSleeperBerthCar(
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null
): BuiltCarriage {
  const root = new THREE.Group()
  root.name = 'Car_4_NightjetSleeper'
  const wheelPivots: THREE.Object3D[] = []
  const curtainPanels: BuiltCarriage['curtainPanels'] = []
  const slidingDoors: SlidingDoorPanel[] = []
  const cutawayUniforms: CutawayPartUniforms = {
    roof: uniform(1.0),
    wallLeft: uniform(1.0),
    wallRight: uniform(1.0)
  }

  const { shellRoot, cutawayNodes, usingBlender } = mountCoachShellFromGlb(
    'coach-cafe',
    assets,
    palette,
    cutawayUniforms,
    wheelPivots,
    curtainPanels,
    slidingDoors,
    { skipCurtains: true }
  )
  root.add(shellRoot)

  // Mount Nightjet Corridor Brushed-Aluminum Window Handrail + Red Emergency Hammers onto `wallLeft` cutaway
  // so they frame the +X panoramic corridor windows in interior/corridor views and vanish cleanly in Cabin cutaway!
  if (cutawayNodes.wallLeft) {
    const corrFixtureGrp = new THREE.Group()
    corrFixtureGrp.name = 'NightjetCorridorWallFixtures'
    const railMat = createCutawayStandardMaterial(
      { color: '#d0d8e0', roughness: 0.28, metalness: 0.84 },
      cutawayUniforms.wallLeft
    )
    palette.registerThemeCutawayMaterials({ metal: railMat })
    const brkMat = createCutawayStandardMaterial(
      { color: '#242a32', roughness: 0.42, metalness: 0.24 },
      cutawayUniforms.wallLeft
    )
    const hammerRedMat = createCutawayStandardMaterial(
      { color: '#df001b', roughness: 0.26, metalness: 0.14 },
      cutawayUniforms.wallLeft
    )

    // Continuous brushed-aluminum corridor window handrail along +X panoramic windows (`07-sleeper-nightjet-minicabins.jpg`)
    const railBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 15.2, 10), railMat)
    railBar.rotation.x = Math.PI * 0.5
    railBar.position.set(1.24, CARRIAGE_FLOOR_Y + 0.94, 0.0)
    corrFixtureGrp.add(railBar)

    for (const pz of [-7.6, -4.8, -1.6, 1.6, 4.8, 7.6]) {
      const brk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.036, 0.036), brkMat)
      brk.position.set(1.32, CARRIAGE_FLOOR_Y + 0.94, pz)
      corrFixtureGrp.add(brk)
    }
    // Red emergency hammer accents on the corridor window piers (`07-sleeper-nightjet-minicabins.jpg`)
    for (const hz of [1.6, 4.8]) {
      const hBase = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.13, 0.064), brkMat)
      hBase.position.set(1.36, CARRIAGE_FLOOR_Y + 1.66, hz)
      const hRed = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.115, 0.026), hammerRedMat)
      hRed.position.set(1.345, CARRIAGE_FLOOR_Y + 1.65, hz)
      const hHead = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.066), hammerRedMat)
      hHead.position.set(1.345, CARRIAGE_FLOOR_Y + 1.70, hz)
      corrFixtureGrp.add(hBase, hRed, hHead)
    }
    mergeStaticMeshesByMaterial(corrFixtureGrp)
    disableSubtreeShadowCasting(corrFixtureGrp)
    cutawayNodes.wallLeft.add(corrFixtureGrp)
  }

  // Mount crisp glacier-white Nightjet ceiling liner + round recessed spotlights + corridor indirect cove LED
  // onto `roof` cutaway so BOTH Compartment Upper Berth (`09`) and Sleeper Corridor (`07`) show a clean white Nightjet
  // ceiling with ZERO horizontal luggage racks and ZERO dark bistro coves, while vanishing smoothly in Cabin cutaway!
  if (cutawayNodes.roof) {
    const ceilSpotGrp = new THREE.Group()
    ceilSpotGrp.name = 'NightjetCompartmentCeilingSpots'
    const ceilWhiteMat = createCutawayStandardMaterial(
      { color: '#edf1f5', roughness: 0.48, metalness: 0.04 },
      cutawayUniforms.roof
    )
    palette.registerThemeCutawayMaterials({ wainscot: ceilWhiteMat })
    const ringMat = createCutawayStandardMaterial(
      { color: '#6b737c', roughness: 0.44, metalness: 0.18 },
      cutawayUniforms.roof
    )
    const ledMat = createCutawayStandardMaterial(
      { color: '#fff5e4', roughness: 0.24, metalness: 0.0 },
      cutawayUniforms.roof
    )
    ledMat.emissiveNode = color('#ffe0b4').mul(palette.shared.uInteriorGlow.mul(2.1))

    // Clean matte-white Nightjet side ceiling shoulders covering the bistro cant coves (`y = 3.16`, world)
    for (const s of [-1, 1] as const) {
      const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 16.4), ceilWhiteMat)
      shoulder.position.set(s * 0.90, 3.15, 0)
      shoulder.rotation.z = s * -0.09
      ceilSpotGrp.add(shoulder)
    }
    // Warm continuous indirect corridor ceiling LED cove strip along the +X window side (`07-sleeper-nightjet-minicabins.jpg`)
    const corrCoveLed = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.022, 15.6), ledMat)
    corrCoveLed.position.set(1.24, 3.095, 0)
    ceilSpotGrp.add(corrCoveLed)

    for (const bz of [-6.4, -3.2, 0.0]) {
      for (const sz of [-0.84, -0.56, 0.56, 0.84]) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.012, 12), ringMat)
        ring.position.set(-0.74, 3.16, bz + sz)
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.014, 10), ledMat)
        lens.position.set(-0.74, 3.156, bz + sz)
        ceilSpotGrp.add(ring, lens)
      }
    }
    // Corridor ceiling round downlights along `+X` walkway (`07-sleeper-nightjet-minicabins.jpg`)
    for (const cz of [-5.0, -2.0, 1.0, 3.4, 5.4, 7.0]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.012, 12), ringMat)
      ring.position.set(0.88, 3.16, cz)
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.014, 10), ledMat)
      lens.position.set(0.88, 3.156, cz)
      ceilSpotGrp.add(ring, lens)
    }
    mergeStaticMeshesByMaterial(ceilSpotGrp)
    disableSubtreeShadowCasting(ceilSpotGrp)
    cutawayNodes.roof.add(ceilSpotGrp)
  }

  const interior = new THREE.Group()
  interior.name = 'SleeperInterior'
  interior.position.y = CARRIAGE_FLOOR_Y
  const staticFurniture = new THREE.Group()
  staticFurniture.name = 'SleeperStaticFurniture'
  interior.add(staticFurniture)

  // Sleek Dark Speckled Nightjet Corridor Carpet Runner along the `+X` side walkway (`x = +0.54 .. +1.36`)
  const corridorCarpet = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.014, 15.6), palette.rugNordic)
  corridorCarpet.position.set(0.96, 0.007, 0.0)
  corridorCarpet.receiveShadow = true
  staticFurniture.add(corridorCarpet)

  // Zone A (Rear & Center, `z = -6.4, -3.2, 0.0`): 3 Enclosed Private Sleeper Compartments (`Abteil`, matching `09` & `10`!)
  for (const bz of [-6.4, -3.2, 0.0]) {
    const abteil = cloneInteriorGlb(assets, 'sleeper-berth', palette, { upholsteryVariant: 'primary' })
    abteil.position.set(-0.42, 0, bz)
    staticFurniture.add(abteil)
  }

  // Zone B (Forward, `z = +2.62, +4.58, +6.54`): 3 Two-Tier Stacked Solo `Mini Cabins` + Locker/Stair Modules (`07` & `08`!)
  for (const mz of [2.62, 4.58, 6.54]) {
    const miniCabin = cloneInteriorGlb(assets, 'sleeper-minicabin', palette, { upholsteryVariant: 'primary' })
    miniCabin.position.set(-0.42, 0, mz)
    staticFurniture.add(miniCabin)
  }

  // Merge all static Nightjet compartment & Mini Cabin meshes cleanly by material (~14-18 draw calls total!)
  mergeStaticMeshesByMaterial(staticFurniture)
  disableSubtreeShadowCasting(interior)

  // Clickable in-berth / in-pod / corridor viewpoint triggers (0 draw calls: material.visible = false)
  addSeatClickTrigger(interior, 0, [1.60, 0.72, 0.80], [-0.42, 0.54, 1.06]) // Compartment Lower Berth
  addSeatClickTrigger(interior, 1, [1.60, 0.68, 0.80], [-0.42, 1.56, 1.06]) // Compartment Upper Berth
  addSeatClickTrigger(interior, 2, [1.68, 0.84, 1.18], [-0.42, 0.52, 6.22]) // Mini Cabin Pod #13
  addSeatClickTrigger(interior, 3, [0.76, 1.60, 2.20], [0.96, 0.90, 4.60]) // Sleeper Corridor
  root.add(interior)

  const builtProps = buildCarriageCabinProps('sleeper', palette, assets)
  disableSubtreeShadowCasting(builtProps.root)
  root.add(builtProps.root)

  // Strictly floor-cleared warm interior PointLights (y - distance >= +0.10m > 0 -> ZERO under-train leak!)
  const sleepLightA = new THREE.PointLight(0xffe0b4, 2.6, 2.38, 1.7)
  sleepLightA.position.set(-0.22, 2.48, 0.0)
  const sleepLightB = new THREE.PointLight(0xffe0b4, 2.5, 2.38, 1.7)
  sleepLightB.position.set(0.42, 2.48, 5.20)
  root.add(sleepLightA, sleepLightB)

  const sleeperSeats: readonly CarriageSeatPose[] = [
    {
      id: 'sleeper-compartment-lower',
      label: 'Compartment Lower Berth',
      side: 'right',
      // Seated on the -Z lower berth inside the Hero Private Compartment (`z = 0.0`) framing the cantilevered breakfast table,
      // water bottle & glass, signal-red Nightjet blanket & crisp white pillow, curved white upper bunk guard (`44`), and wide panoramic alpine window (`10`)!
      eye: new THREE.Vector3(0.08, CARRIAGE_FLOOR_Y + 1.08, -0.94),
      look: new THREE.Vector3(-2.65, CARRIAGE_FLOOR_Y + 0.86, 0.72),
      maxYawDeg: 78,
      maxPitchDeg: 20
    },
    {
      id: 'sleeper-compartment-upper',
      label: 'Compartment Upper Berth',
      side: 'right',
      // Reclining in the -Z upper berth framing the sculpted curved matte-white safety rails, illuminated recessed overhead
      // power-socket alcove, facing upper berth with signal-red blanket & charcoal wall pocket, perforated ceiling spotlights, and unobstructed panoramic alpine window (`09`)!
      eye: new THREE.Vector3(0.14, CARRIAGE_FLOOR_Y + 1.72, -0.96),
      look: new THREE.Vector3(-2.55, CARRIAGE_FLOOR_Y + 1.44, 0.56),
      maxYawDeg: 76,
      maxPitchDeg: 18
    },
    {
      id: 'sleeper-mini-cabin',
      label: 'Mini Cabin Pod',
      side: 'left',
      // Cozy inside Upper Solo Mini Cabin #14 (`z = +6.22`) framing the rounded-corner folding breakfast tray with lidded coffee cup
      // & golden breakfast roll, signal-red folded blanket, crisp white sheet, warm indirect pod cove glow, rounded grey entry collar,
      // and direct eye-level panoramic sightline across the corridor out the huge `+6.4` alpine window (`07` & `08`)!
      eye: new THREE.Vector3(-1.02, CARRIAGE_FLOOR_Y + 1.62, 6.42),
      look: new THREE.Vector3(2.80, CARRIAGE_FLOOR_Y + 1.40, 5.74),
      maxYawDeg: 68,
      maxPitchDeg: 16
    },
    {
      id: 'sleeper-corridor',
      label: 'Sleeper Corridor',
      side: 'left',
      // Standing beside the brushed-aluminum corridor window handrail (`z = +6.10`) looking cleanly along the row of two-tier
      // stacked Nightjet Mini Cabins (`#13`/`#14`), rounded matte-grey entry collars, glossy black RFID readers, unobstructed
      // pull-out climbing steps & shoe/luggage lockers, and panoramic corridor windows (`07`)!
      eye: new THREE.Vector3(1.06, CARRIAGE_FLOOR_Y + 1.44, 6.12),
      look: new THREE.Vector3(-0.22, CARRIAGE_FLOOR_Y + 0.96, 2.20),
      maxYawDeg: 82,
      maxPitchDeg: 22
    }
  ]

  return {
    role: 'sleeper',
    name: 'Nightjet Sleeper & Mini Cabins',
    root,
    usingBlenderAssets: usingBlender,
    wheelPivots,
    cutawayNodes,
    cutawayUniforms,
    curtainPanels,
    slidingDoors,
    mountedProps: builtProps.props,
    interiorGroup: interior,
    propsRoot: builtProps.root,
    interiorOnlyMeshes: collectInteriorOnlyMeshes(shellRoot),
    interiorLights: [sleepLightA, sleepLightB],
    stoveLight: null,
    headlightCones: [],
    headlightSpot: null,
    windowPose: {
      eye: sleeperSeats[0].eye.clone(),
      look: sleeperSeats[0].look.clone()
    },
    seatPoses: sleeperSeats,
    cabinCenter: new THREE.Vector3(0, CARRIAGE_FLOOR_Y + 1.05, 1.8)
  }
}

function createRestaurantLetteringMaterial(
  uOpacity?: THREE.UniformNode<'float', number>
): THREE.MeshBasicNodeMaterial | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 96
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#df001b'
  ctx.font = '300 72px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('Restaurant', canvas.width * 0.5, canvas.height * 0.54)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true

  const mat = new THREE.MeshBasicNodeMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    alphaTest: 0.04,
    side: THREE.FrontSide
  })
  mat.userData.alwaysTransparent = true
  if (uOpacity) {
    mat.opacityNode = uOpacity
  }
  return mat
}

/**
 * Lean 4-draw-call exterior proxy for Car 07 (`SBB Restaurant`) when rendered at distance in
 * `Exterior` / `Platform` views so the bold wide SBB Signal Red window band & crisp red
 * `Restaurant` lettering remain unmistakably recognizable along the middle of the 16-car consist!
 */
export function buildRestaurantFarExteriorGroup(palette: TrainMaterialPalette): THREE.Group {
  const grp = new THREE.Group()
  grp.name = 'Car07_RestaurantFarExterior'

  // 1. Glacier-white upper & lower body + roof vault
  const hullGroup = new THREE.Group()
  const lowerBody = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.04, 0.56, CARRIAGE_LENGTH_M - 0.06),
    palette.bodySlate
  )
  lowerBody.position.set(0, 1.34, 0)
  const upperBody = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.04, 0.34, CARRIAGE_LENGTH_M - 0.06),
    palette.bodySlate
  )
  upperBody.position.set(0, 3.09, 0)
  const roofLower = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.14, 0.30, CARRIAGE_LENGTH_M - 0.10),
    palette.bodySlate
  )
  roofLower.position.set(0, 3.40, 0)
  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.56, 0.18, CARRIAGE_LENGTH_M - 0.32),
    palette.bodySlate
  )
  roofCap.position.set(0, 3.62, 0)
  hullGroup.add(lowerBody, upperBody, roofLower, roofCap)
  mergeStaticMeshesByMaterial(hullGroup)
  grp.add(hullGroup)

  // 2. Bold wide SBB Signal Red exterior window band (`03-giruno-restaurant-dining.jpg`) + red plug doors + red cant stripe!
  const redGroup = new THREE.Group()
  const redMainBand = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.01, 1.36, CARRIAGE_LENGTH_M - 0.10),
    palette.swissRed
  )
  redMainBand.position.set(0, 2.24, 0)
  redGroup.add(redMainBand)
  for (const side of [-1, 1] as const) {
    const cantRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.16, CARRIAGE_LENGTH_M - 0.04),
      palette.swissRed
    )
    cantRed.position.set(side * (CARRIAGE_HALF_W - 0.015), 3.20, 0)
    redGroup.add(cantRed)
    for (const dz of [-8.3, 8.3]) {
      const redDoor = new THREE.Mesh(
        new THREE.BoxGeometry(0.07, 1.90, 0.84),
        palette.swissRed
      )
      redDoor.position.set(side * (CARRIAGE_HALF_W - 0.01), 2.09, dz)
      redGroup.add(redDoor)
    }
  }
  mergeStaticMeshesByMaterial(redGroup)
  grp.add(redGroup)

  // 3. Dark recessed rectangular dining windows (7 on +X, 6 on -X) + bogies & gangways
  const darkGroup = new THREE.Group()
  for (const side of [-1, 1] as const) {
    for (const cz of WINDOW_BAY_CENTERS) {
      if (side < 0 && cz < -5.5) continue
      const winDark = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.96, 1.66),
        palette.bodySlateDark
      )
      winDark.position.set(side * (CARRIAGE_HALF_W - 0.002), 2.34, cz)
      darkGroup.add(winDark)
    }
  }
  const hvac = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.16, 13.4), palette.bodySlateDark)
  hvac.position.set(0, 3.58, 0)
  darkGroup.add(hvac)
  for (const bz of [-BOGIE_OFFSET_Z, BOGIE_OFFSET_Z]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.72, 3.15), palette.bodySlateDark)
    bogie.position.set(0, 0.56, bz)
    darkGroup.add(bogie)
  }
  const underbelly = new THREE.Mesh(
    new THREE.BoxGeometry(2.15, 0.48, CARRIAGE_LENGTH_M - 8.2),
    palette.bodySlateDark
  )
  underbelly.position.set(0, 0.68, 0)
  for (const gz of [-CARRIAGE_LENGTH_M * 0.5 - 0.22, CARRIAGE_LENGTH_M * 0.5 + 0.22]) {
    const gangway = new THREE.Mesh(new THREE.BoxGeometry(2.18, 2.32, 0.48), palette.bodySlateDark)
    gangway.position.set(0, CARRIAGE_FLOOR_Y + 1.24, gz)
    darkGroup.add(gangway)
  }
  darkGroup.add(underbelly)
  mergeStaticMeshesByMaterial(darkGroup)
  grp.add(darkGroup)

  // 4. Crisp SBB Signal Red `Restaurant` lettering on both sides above the red window band (`03-giruno-restaurant-dining.jpg`)
  const textMat = createRestaurantLetteringMaterial()
  if (textMat) {
    const textGeom = new THREE.PlaneGeometry(3.4, 0.56)
    const leftText = new THREE.Mesh(textGeom, textMat)
    leftText.position.set(CARRIAGE_HALF_W + 0.012, 3.04, 1.6)
    leftText.rotation.y = Math.PI * 0.5
    const rightText = new THREE.Mesh(textGeom, textMat)
    rightText.position.set(-(CARRIAGE_HALF_W + 0.012), 3.04, 1.6)
    rightText.rotation.y = -Math.PI * 0.5
    grp.add(leftText, rightText)
  }

  disableSubtreeShadowCasting(grp)
  return grp
}

/**
 * 3b. Car 07 — Authentic SBB Giruno Restaurant / Speisewagen (`bistro`)
 * Faithfully modeled from `03-giruno-restaurant-dining.jpg`, `04-giruno-restaurant-context.jpg` & `05-bistro-giruno-dining.jpg`:
 *   - Exterior: bold wide SBB Signal Red window band + crisp red `Restaurant` lettering above
 *   - Main Dining Saloon (~70% of coach, 5 facing bays at `z = -2.2, 0.0, +2.2, +4.4, +6.6`):
 *     * Authentic `2+1` dark-anthracite upholstered diner benches (`bistro-bench.glb`) with trapezoidal brushed-aluminum aisle grab handles
 *     * Fixed crisp light-grey rectangular dining tables (`y = 0.75m`, single slim brushed-steel aisle leg) centered 1-to-1 on each rectangular window
 *     * Iconic glowing frosted-white rectangular window lamps flush on the window sill of every booth
 *     * Bright sculpted white ceiling with dual continuous warm indirect LED coves, perforated center strip & overhead coat rails
 *     * Iconic forward bulkhead (`z = +7.72`): bold red Swiss shield + white cross on left, double glass automatic corridor doors in center, live SBB blue/white PID screen on right!
 *   - Galley & Stand-Up Bar End (~30% of coach, `z = -7.6 .. -3.3`):
 *     * Glossy black granite L-counter, brushed stainless-steel gallery guard rail, 4 woven snack baskets in front of `-4.4` window, deep aubergine espresso galley alcove!
 */
export function buildDiningBistroCar(
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null
): BuiltCarriage {
  const root = new THREE.Group()
  root.name = 'Car_7_SbbRestaurant'
  const wheelPivots: THREE.Object3D[] = []
  const curtainPanels: BuiltCarriage['curtainPanels'] = []
  const slidingDoors: SlidingDoorPanel[] = []
  const cutawayUniforms: CutawayPartUniforms = {
    roof: uniform(1.0),
    wallLeft: uniform(1.0),
    wallRight: uniform(1.0)
  }

  const { shellRoot, cutawayNodes, usingBlender } = mountCoachShellFromGlb(
    'coach-cafe',
    assets,
    palette,
    cutawayUniforms,
    wheelPivots,
    curtainPanels,
    slidingDoors
  )
  root.add(shellRoot)

  // Mount crisp SBB Signal Red `Restaurant` exterior lettering directly onto cutaway walls (`03-giruno-restaurant-dining.jpg`)
  if (cutawayNodes.wallLeft) {
    const matL = createRestaurantLetteringMaterial(cutawayUniforms.wallLeft)
    if (matL) {
      const mL = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.52), matL)
      mL.name = 'ExtRestaurantLetteringLeft'
      mL.position.set(CARRIAGE_HALF_W + 0.008, 3.04, 1.8)
      mL.rotation.y = Math.PI * 0.5
      mL.castShadow = false
      cutawayNodes.wallLeft.add(mL)
    }
  }
  if (cutawayNodes.wallRight) {
    const matR = createRestaurantLetteringMaterial(cutawayUniforms.wallRight)
    if (matR) {
      const mR = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.52), matR)
      mR.name = 'ExtRestaurantLetteringRight'
      mR.position.set(-(CARRIAGE_HALF_W + 0.008), 3.04, 1.8)
      mR.rotation.y = -Math.PI * 0.5
      mR.castShadow = false
      cutawayNodes.wallRight.add(mR)
    }
  }

  const interior = new THREE.Group()
  interior.name = 'CafeInterior'
  interior.position.y = CARRIAGE_FLOOR_Y
  const staticFurniture = new THREE.Group()
  staticFurniture.name = 'CafeStaticFurniture'
  interior.add(staticFurniture)
  const lampsGroup = new THREE.Group()
  lampsGroup.name = 'CafeInteractiveLamps'
  lampsGroup.userData.interactiveKind = 'lamp'
  interior.add(lampsGroup)

  // Helper: authentic SBB Giruno Restaurant sleek trapezoidal brushed-aluminum aisle grab handle (`04-giruno-restaurant-context.jpg`!)
  // Mounted strictly on the aisle top corner of EVERY bench regardless of facing direction!
  const addTrapezoidGrabHandle = (hx: number, hz: number) => {
    const baseY = 1.035
    const topY = 1.185
    const legH = topY - baseY
    // Sleek slim brushed-aluminum mounting saddle + tapered trapezoidal loop
    const baseFlange = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.014, 0.028), palette.espressoChrome)
    baseFlange.position.set(hx, baseY + 0.005, hz)
    const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.013, legH, 0.016), palette.espressoChrome)
    leftLeg.position.set(hx - 0.044, baseY + legH * 0.5, hz)
    leftLeg.rotation.z = -0.15
    const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.013, legH, 0.016), palette.espressoChrome)
    rightLeg.position.set(hx + 0.044, baseY + legH * 0.5, hz)
    rightLeg.rotation.z = 0.15
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.015, 0.018), palette.espressoChrome)
    topBar.position.set(hx, topY, hz)
    staticFurniture.add(baseFlange, leftLeg, rightLeg, topBar)
  }

  // Helper: crisp fixed light-grey SBB Giruno Restaurant dining table (`y = 0.75m`, single slim brushed-steel aisle leg!)
  const addRestaurantTable = (cx: number, bz: number, widthX: number, legX: number) => {
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(widthX, 0.028, 0.68),
      palette.bistroTableGrey
    )
    top.position.set(cx, 0.736, bz)
    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(widthX - 0.04, 0.016, 0.64),
      palette.matteSlate
    )
    rim.position.set(cx, 0.716, bz)
    // Single slim brushed-steel vertical aisle leg (`04-giruno-restaurant-context.jpg`)
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.019, 0.019, 0.72, 10),
      palette.espressoChrome
    )
    leg.position.set(legX, 0.36, bz)
    const foot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.046, 0.016, 10),
      palette.matteSlate
    )
    foot.position.set(legX, 0.008, bz)
    staticFurniture.add(top, rim, leg, foot)
  }

  // Helper: iconic SBB Giruno Restaurant frosted-white rectangular window lamp sitting FLUSH on the window sill (`04-giruno-restaurant-context.jpg`!)
  const addSbbRestaurantSillLamp = (side: 1 | -1, bz: number) => {
    const lampGrp = new THREE.Group()
    lampGrp.userData.interactiveKind = 'lamp'
    const lx = side * 1.29
    // Slim brushed-aluminum sill mount base (`y = 0.80 .. 0.818`, flush on the 0.80m window sill!)
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.018, 0.27), palette.espressoChrome)
    base.position.set(lx, 0.809, bz)
    // Crisp bright glowing frosted-white rectangular architectural diffuser (`04-giruno-restaurant-context.jpg`!)
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.158, 0.255), palette.lampFilament)
    diffuser.position.set(lx, 0.896, bz)
    lampGrp.add(base, diffuser)
    lampsGroup.add(lampGrp)
  }

  // ---- 1. GALLEY & STAND-UP ESPRESSO BAR END (~30% of coach: z = -7.6 .. -3.3, matching `05-bistro-giruno-dining.jpg`!) ----
  // Glossy black granite L-counter + 4 woven snack baskets in front of `-4.40` window + deep aubergine recessed espresso alcove against `-6.60` solid galley wall!
  const counter = cloneInteriorGlb(assets, 'cafe-counter', palette)
  counter.position.set(-0.96, 0, -5.50)
  staticFurniture.add(counter)

  // Opposite +X stand-up granite window counter & 2 barstools facing the espresso bar (`z = -5.50 .. -3.50`)
  const standBarTop = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.042, 2.20), palette.bistroGranite)
  standBarTop.position.set(1.20, 0.985, -4.55)
  const standBarRail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 2.16, 10), palette.espressoChrome)
  standBarRail.rotation.x = Math.PI * 0.5
  standBarRail.position.set(0.96, 0.84, -4.55)
  staticFurniture.add(standBarTop, standBarRail)
  for (const sz of [-5.05, -4.05]) {
    const stool = cloneInteriorGlb(assets, 'cafe-stool', palette, { upholsteryVariant: 'primary' })
    stool.position.set(0.68, 0, sz)
    stool.rotation.y = Math.PI
    staticFurniture.add(stool)
  }

  // ---- 2. MAIN DINING SALOON (~70% of coach: 5 full 2+1 facing booths on exact 2.20m window pitch! `04-giruno-restaurant-context.jpg`) ----
  const DINING_BAYS = [-2.20, 0.00, 2.20, 4.40, 6.60]
  for (const bz of DINING_BAYS) {
    // LEFT (+X) 1-Person Dining Booth (`width = 0.72m`, x = +0.66 .. +1.38)
    const soloBenchA = cloneInteriorGlb(assets, 'bistro-bench', palette)
    soloBenchA.position.set(1.02, 0, bz - 0.82)
    soloBenchA.rotation.y = 0
    const soloBenchB = cloneInteriorGlb(assets, 'bistro-bench', palette)
    soloBenchB.position.set(1.02, 0, bz + 0.82)
    soloBenchB.rotation.y = Math.PI
    staticFurniture.add(soloBenchA, soloBenchB)

    // Trapezoidal brushed-aluminum aisle grab handles strictly on the aisle top corner (`x = +0.75`)!
    addTrapezoidGrabHandle(0.75, bz - 1.00)
    addTrapezoidGrabHandle(0.75, bz + 1.00)
    addRestaurantTable(1.05, bz, 0.64, 0.79)
    addSbbRestaurantSillLamp(1, bz)

    // RIGHT (-X) 2-Person Dining Booth (`width = 1.06m`, x = -1.38 .. -0.32)
    const dblBenchA = cloneInteriorGlb(assets, 'bistro-bench', palette)
    dblBenchA.position.set(-0.85, 0, bz - 0.82)
    dblBenchA.scale.set(1.48, 1.0, 1.0)
    dblBenchA.rotation.y = 0
    const dblBenchB = cloneInteriorGlb(assets, 'bistro-bench', palette)
    dblBenchB.position.set(-0.85, 0, bz + 0.82)
    dblBenchB.scale.set(1.48, 1.0, 1.0)
    dblBenchB.rotation.y = Math.PI
    staticFurniture.add(dblBenchA, dblBenchB)

    // Trapezoidal brushed-aluminum aisle grab handles strictly on the aisle top corner (`x = -0.41`)!
    addTrapezoidGrabHandle(-0.41, bz - 1.00)
    addTrapezoidGrabHandle(-0.41, bz + 1.00)
    addRestaurantTable(-0.84, bz, 1.04, -0.38)
    addSbbRestaurantSillLamp(-1, bz)

    // Subtle SBB menu card resting flat on tabletop (`04-giruno-restaurant-context.jpg`)
    const menuCardL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.004, 0.24), palette.swissRed)
    menuCardL.position.set(1.02, 0.753, bz + 0.14)
    menuCardL.rotation.y = 0.22
    const menuCardR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.004, 0.24), palette.swissRed)
    menuCardR.position.set(-0.72, 0.753, bz - 0.12)
    menuCardR.rotation.y = -0.18
    staticFurniture.add(menuCardL, menuCardR)

    if (bz === 0.0) {
      const tea = cloneInteriorGlb(assets, 'tea-service', palette, { interactiveKind: 'tea' })
      tea.position.set(1.04, 0.752, -0.02)
      consolidateUntexturedStaticMeshes(tea, { preserveMaterials: new Set([palette.brass]) })
      mergeStaticMeshesByMaterial(tea)
      tea.traverse((o) => {
        o.userData.interactiveKind = 'tea'
      })
      interior.add(tea)
    }
  }

  // ---- 3. ICONIC FORWARD SBB RESTAURANT BULKHEAD (`z = +7.72`, matching `04-giruno-restaurant-context.jpg`!) ----
  const bhZ = 7.72
  // Matte-white architectural bulkhead panels flanking the center corridor doorway (`x = -0.46 .. +0.46`)
  const bhLeft = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.12, 0.06), palette.walnut)
  bhLeft.position.set(0.92, 1.06, bhZ)
  const bhRight = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.12, 0.06), palette.walnut)
  bhRight.position.set(-0.92, 1.06, bhZ)
  const bhHeader = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.22, 0.06), palette.walnut)
  bhHeader.position.set(0.0, 2.02, bhZ)
  staticFurniture.add(bhLeft, bhRight, bhHeader)

  // BOLD SBB RED SWISS SHIELD + CRISP WHITE SWISS CROSS on Left Bulkhead (`+X`, `04-giruno-restaurant-context.jpg`!)
  const shieldShape = new THREE.Shape()
  shieldShape.moveTo(-0.18, 0.21)
  shieldShape.lineTo(0.18, 0.21)
  shieldShape.lineTo(0.18, -0.02)
  shieldShape.quadraticCurveTo(0.17, -0.17, 0.0, -0.23)
  shieldShape.quadraticCurveTo(-0.17, -0.17, -0.18, -0.02)
  shieldShape.closePath()
  const shieldGeom = new THREE.ExtrudeGeometry(shieldShape, { depth: 0.018, bevelEnabled: false })
  const shieldMesh = new THREE.Mesh(shieldGeom, palette.swissRed)
  shieldMesh.position.set(0.88, 1.44, bhZ - 0.048)
  // Crisp Pure-White Swiss Cross centered proud on the red shield
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.068, 0.012), palette.swissWhite)
  crossH.position.set(0.88, 1.45, bhZ - 0.052)
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.22, 0.012), palette.swissWhite)
  crossV.position.set(0.88, 1.45, bhZ - 0.052)
  staticFurniture.add(shieldMesh, crossH, crossV)

  // SBB Cobalt-Blue Directional Wayfinding Strip across top of both bulkhead panels (`↑ 2 WC 🍴`)
  const sbbSignBlueMat = new THREE.MeshStandardNodeMaterial({
    color: '#173e8c',
    roughness: 0.36,
    metalness: 0.06
  })
  const signStripL = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.068, 0.020), sbbSignBlueMat)
  signStripL.position.set(0.92, 1.72, bhZ - 0.036)
  const signStripR = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.068, 0.020), sbbSignBlueMat)
  signStripR.position.set(-0.92, 1.72, bhZ - 0.036)
  staticFurniture.add(signStripL, signStripR)

  // DOUBLE GLASS AUTOMATIC CORRIDOR DOORS in Center (`x = -0.46 .. +0.46`, `04-giruno-restaurant-context.jpg`!)
  // Brushed-aluminum outer portal frame + twin door leaves + vertical black center rubber gasket + frosted privacy mid-band!
  const doorHeaderSensor = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.08, 0.05), palette.bodySlateDark)
  doorHeaderSensor.position.set(0, 1.94, bhZ - 0.02)
  const doorGasketCenter = new THREE.Mesh(new THREE.BoxGeometry(0.022, 1.88, 0.036), palette.bodySlateDark)
  doorGasketCenter.position.set(0, 0.94, bhZ - 0.01)
  staticFurniture.add(doorHeaderSensor, doorGasketCenter)
  for (const sx of [-1, 1] as const) {
    const stileOuter = new THREE.Mesh(new THREE.BoxGeometry(0.038, 1.90, 0.042), palette.espressoChrome)
    stileOuter.position.set(sx * 0.44, 0.95, bhZ - 0.01)
    const stileInner = new THREE.Mesh(new THREE.BoxGeometry(0.024, 1.88, 0.034), palette.espressoChrome)
    stileInner.position.set(sx * 0.024, 0.94, bhZ - 0.01)
    const railBot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.034), palette.espressoChrome)
    railBot.position.set(sx * 0.23, 0.045, bhZ - 0.01)
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.034), palette.espressoChrome)
    railTop.position.set(sx * 0.23, 1.87, bhZ - 0.01)
    const pullHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 8), palette.espressoChrome)
    pullHandle.position.set(sx * 0.50, 1.06, bhZ - 0.06)
    staticFurniture.add(stileOuter, stileInner, railBot, railTop, pullHandle)
  }
  const doorGlassGroup = new THREE.Group()
  doorGlassGroup.name = 'RestaurantBulkheadGlass'
  const doorGlassClear = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.80, 0.014), palette.frostedGlass)
  doorGlassClear.position.set(0, 0.95, bhZ - 0.01)
  const doorFrostMid = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.56, 0.018), palette.frostedGlass)
  doorFrostMid.position.set(0, 1.02, bhZ - 0.015)
  // Rear bulkhead architectural glass corridor door at `z = -8.78` so Espresso Bar view has a crisp finished vestibule door (zero black void!)
  const rearDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.88, 0.032), palette.walnut)
  rearDoorFrame.position.set(0, 0.95, -8.80)
  const rearDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.72, 0.022), palette.frostedGlass)
  rearDoorGlass.position.set(0, 0.96, -8.78)
  const rearDoorMullion = new THREE.Mesh(new THREE.BoxGeometry(0.026, 1.82, 0.036), palette.espressoChrome)
  rearDoorMullion.position.set(0, 0.96, -8.77)
  staticFurniture.add(rearDoorFrame, rearDoorMullion)
  doorGlassGroup.add(doorGlassClear, doorFrostMid, rearDoorGlass)
  mergeStaticMeshesByMaterial(doorGlassGroup)
  interior.add(doorGlassGroup)

  // LIVE SBB BLUE/WHITE OVERHEAD PID ROUTE SCREEN on Right Bulkhead (`-X`, `04-giruno-restaurant-context.jpg`!)
  const pidDisplay = new SbbPidDisplay(palette.bodySlateDark, palette.brass)
  pidDisplay.group.position.set(-0.82, 1.94, bhZ - 0.06)
  pidDisplay.group.scale.set(0.92, 0.92, 1.0)
  interior.add(pidDisplay.group)

  mergeStaticMeshesByMaterial(staticFurniture)
  mergeStaticMeshesByMaterial(lampsGroup)
  lampsGroup.traverse((o) => {
    o.userData.interactiveKind = 'lamp'
  })

  // Keep Restaurant aisle crystal-clear & razor-sharp (zero hazy aisle sunbeam wash over the Swiss shield & benches!)
  const motesGroup = new THREE.Group()
  motesGroup.name = 'RestaurantSunlitDustMotes'
  const moteGeom = new THREE.PlaneGeometry(0.018, 0.018)
  for (let i = 0; i < 18; i++) {
    const s1 = Math.sin(i * 12.9898) * 43758.5453
    const s2 = Math.sin(i * 78.233 + 1.3) * 43758.5453
    const s3 = Math.sin(i * 39.346 + 2.7) * 43758.5453
    const rx = s1 - Math.floor(s1)
    const ry = s2 - Math.floor(s2)
    const rz = s3 - Math.floor(s3)
    const mote = new THREE.Mesh(moteGeom, palette.dustMoteMat)
    mote.position.set(0.65 + rx * 0.55, 0.82 + ry * 1.15, -2.0 + rz * 7.5)
    mote.rotation.y = (i % 3) * 0.95
    motesGroup.add(mote)
  }
  mergeStaticMeshesByMaterial(motesGroup)
  moteGeom.dispose()
  interior.add(motesGroup)

  disableSubtreeShadowCasting(interior)
  addSeatClickTrigger(interior, 0, [0.76, 1.05, 0.76], [1.00, 0.52, -0.82])
  addSeatClickTrigger(interior, 1, [0.80, 1.20, 2.40], [0.16, 0.65, -4.40])
  root.add(interior)

  const builtProps = buildCarriageCabinProps('bistro', palette, assets)
  disableSubtreeShadowCasting(builtProps.root)
  root.add(builtProps.root)

  // Strictly floor-cleared warm practical interior PointLights (`y - distance > 0`)
  const cafeLightA = new THREE.PointLight(0xffd292, 2.5, 2.34, 1.7)
  cafeLightA.position.set(0.18, 2.44, 2.4)
  const cafeLightB = new THREE.PointLight(0xffd292, 2.4, 2.34, 1.7)
  cafeLightB.position.set(-0.22, 2.44, -4.6)
  root.add(cafeLightA, cafeLightB)

  const bistroSeats: readonly CarriageSeatPose[] = [
    {
      id: 'bistro-dining-booth',
      label: 'Window Dining Booth',
      side: 'left',
      // Seated in the authentic `04-giruno-restaurant-context.jpg` dining saloon framing the 2+1 dark-anthracite benches
      // with trapezoidal aluminum grab handles, crisp light-grey tables, 1-to-1 aligned rectangular windows, frosted-white
      // rectangular sill lamps, bright white dual-cove ceiling, red Swiss shield, double glass doors & live SBB PID screen!
      eye: new THREE.Vector3(0.36, CARRIAGE_FLOOR_Y + 1.28, -0.48),
      look: new THREE.Vector3(0.08, CARRIAGE_FLOOR_Y + 1.24, 7.60),
      maxYawDeg: 84,
      maxPitchDeg: 22
    },
    {
      id: 'bistro-barstool',
      label: 'Espresso Bar',
      side: 'right',
      // Standing/seated at the `05-bistro-giruno-dining.jpg` glossy black-granite L-counter & brushed-stainless gallery rail
      // framing the 4 dark woven snack baskets in front of the `-4.40` window, aubergine galley alcove & espresso machine!
      eye: new THREE.Vector3(0.18, CARRIAGE_FLOOR_Y + 1.40, -3.55),
      look: new THREE.Vector3(-1.45, CARRIAGE_FLOOR_Y + 1.18, -5.85),
      maxYawDeg: 85,
      maxPitchDeg: 22
    }
  ]

  return {
    role: 'bistro',
    name: 'SBB Giruno Restaurant',
    root,
    usingBlenderAssets: usingBlender,
    wheelPivots,
    cutawayNodes,
    cutawayUniforms,
    curtainPanels,
    slidingDoors,
    mountedProps: builtProps.props,
    interiorGroup: interior,
    propsRoot: builtProps.root,
    interiorOnlyMeshes: collectInteriorOnlyMeshes(shellRoot),
    interiorLights: [cafeLightA, cafeLightB],
    stoveLight: null,
    pidDisplay,
    headlightCones: [],
    headlightSpot: null,
    windowPose: {
      eye: bistroSeats[0].eye.clone(),
      look: bistroSeats[0].look.clone()
    },
    seatPoses: bistroSeats,
    cabinCenter: new THREE.Vector3(0, CARRIAGE_FLOOR_Y + 1.05, 0.8)
  }
}

export const buildDiningCafeCar = buildDiningBistroCar

/**
 * 4. Car 16 — Mirrored Rear SBB Giruno Aerodynamic Driving Power Car (`rear-loco`)
 * Reuses `locomotive.glb` rotated 180 deg around Y (zero extra GLB weight!) with subtle red LED
 * rear tail-lights instead of forward white headlamps for an authentic double-ended Swiss Giruno EMU!
 */
export function buildRearLocomotive(
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null
): BuiltCarriage {
  const root = new THREE.Group()
  root.name = 'Car_16_RearGirunoPowerCar'
  const wheelPivots: THREE.Object3D[] = []
  const cutawayUniforms: CutawayPartUniforms = {
    roof: uniform(1.0),
    wallLeft: uniform(1.0),
    wallRight: uniform(1.0)
  }

  let usingBlender = false
  if (assets && assets.hasModel('locomotive')) {
    const rearLocoGlb = assets.cloneModel('locomotive', { cloneMaterials: false })
    palette.bindGlbMaterials(rearLocoGlb)

    // Convert forward white LED headlamps to authentic subtle red LED rear tail-lights (darkening upper brow headlight!)
    rearLocoGlb.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
      if (mat === palette.headlampLens) {
        if (/top_led_bar/i.test(obj.name || '')) {
          obj.material = palette.bodySlateDark
        } else {
          obj.material = palette.tailLampLens
        }
      }
    })

    collectWheelPivots(rearLocoGlb, wheelPivots)
    for (const axle of wheelPivots) {
      consolidateUntexturedStaticMeshes(axle)
      mergeStaticMeshesByMaterial(axle)
      disableSubtreeShadowCasting(axle)
    }
    consolidateUntexturedStaticMeshes(rearLocoGlb, {
      skipNode: (o) => /^wheel_axle_\d+$/i.test(o.name || ''),
      preserveMaterials: new Set<THREE.Material>([
        palette.bodySlate,
        palette.bodySlateDark,
        palette.bodyIvory,
        palette.swissRed,
        palette.swissWhite,
        palette.tailLampLens
      ])
    })
    mergeStaticMeshesByMaterial(rearLocoGlb, (o) => /^wheel_axle_\d+$/i.test(o.name || ''))
    applyExteriorShadowDiscipline(rearLocoGlb)

    // Rotate 180 deg around Y so the rear gangway couples flush to Car 15 (+Z) and bullet nose streams aft (-Z)!
    rearLocoGlb.rotation.y = Math.PI
    root.add(rearLocoGlb)
    usingBlender = true
  } else {
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.14, 2.3, CARRIAGE_LENGTH_M - 1.0),
      palette.bodySlate
    )
    hull.position.set(0, 2.2, 0)
    root.add(hull)
  }

  return {
    role: 'rear-loco',
    name: 'Rear Giruno Driving Power Car',
    root,
    usingBlenderAssets: usingBlender,
    wheelPivots,
    cutawayNodes: { roof: null, wallLeft: null, wallRight: null, windowLeft: null, windowRight: null },
    cutawayUniforms,
    curtainPanels: [],
    slidingDoors: [],
    mountedProps: [],
    interiorGroup: null,
    propsRoot: null,
    interiorOnlyMeshes: [],
    interiorLights: [],
    stoveLight: null,
    headlightCones: [],
    headlightSpot: null,
    windowPose: { eye: new THREE.Vector3(0, 2.75, -6.2), look: new THREE.Vector3(0, 2.35, -28) },
    seatPoses: [
      {
        id: 'rear-loco-cab',
        label: 'Rear Driver Cab',
        side: 'rear',
        eye: new THREE.Vector3(0, 2.75, -6.2),
        look: new THREE.Vector3(0, 2.35, -28)
      }
    ],
    cabinCenter: new THREE.Vector3(0, 2.1, 0)
  }
}
