import type { FleetModelId } from '../rolling-stock/TrainModelSpec'
import type { CarriageId } from '../store/trainStore'
import { getCarInteriorSpec } from '../train-interior/CarInteriorSpec'
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { LOUNGE_SEATS } from '../train-interior/loungeSeats'
import { color, float, uniform } from 'three/tsl'
import { ensureFloat32Attributes, type AssetRegistry, type ModelKey } from '../core/Assets'
import { CSM_SHADOW_ONLY_LAYER } from '../atmosphere/RailCSMShadowNode'
import { consolidateUntexturedStaticMeshes, mergeStaticMeshesByMaterial } from '../core/staticMerge'
import {
  HEADLIGHT_BEAM_LENGTH_M,
  TrainMaterialPalette,
  createCutawayStandardMaterial,
  createWindowGlazingMaterial,
  type CutawayPartUniforms
} from './TrainMaterials'
import {
  CORRIDOR_CURTAIN_SOCKET_NAME,
  TABLE_LAMP_SOCKET_NAME,
  buildCarriageCabinProps,
  extractCoachShellSockets,
  resolveGlbSocketInInteriorSpace,
  resolveTeaServiceTransform,
  type MountedCabinProp,
  type ResolvedSocketTransform
} from './cabinProps'
import { CabinScreens } from './CabinScreens'
import { SbbPidDisplay } from './SbbPidDisplay'
import { buildCabinSigns, buildRackLuggage, buildTableKettle, removeTeaServiceCarafe } from './cabinDetails'
import { buildWindowSurrounds } from './WindowSurround'
import { createCrossedSteamGeometry } from './windowWeatherFx'

export type TrainCarRole = 'loco' | 'rear-loco' | CarriageId

export const CARRIAGE_LENGTH_M = 18.0
export const CARRIAGE_GAP_M = 0.85
export const CARRIAGE_PITCH_M = CARRIAGE_LENGTH_M + CARRIAGE_GAP_M
export const CARRIAGE_WIDTH_M = 3.04
export const CARRIAGE_HALF_W = CARRIAGE_WIDTH_M * 0.5 // 1.52m (platform at 1.70m -> 0.18m crisp gap)
export const CARRIAGE_FLOOR_Y = 1.08
// Fitted to the two rows in inoui-coach.glb. The door landing sits above the lower saloon.
const TGV_LOWER_FLOOR_M = .30
const TGV_UPPER_FLOOR_M = 2.25
const END_WALL_Z = 7.72
// On a double-deck coach the stair ends at the wall.
const endWallZ = (palette: TrainMaterialPalette) => palette.cabin === 'duplex' ? 8.88 : END_WALL_Z
const TGV_DECK_GAP_M = TGV_UPPER_FLOOR_M - TGV_LOWER_FLOOR_M
export function tgvDeckShift(upper: boolean) {
  return (upper ? TGV_UPPER_FLOOR_M : TGV_LOWER_FLOOR_M) - CARRIAGE_FLOOR_Y
}
export const WHEEL_RADIUS_M = 0.44
export const BOGIE_OFFSET_Z = 6.2
/** Authentic SBB Giruno 2.20m window-to-bay pitch (1.62m rectangular window + 0.58m solid white wall pier) */
export const WINDOW_BAY_CENTERS: readonly number[] = [-6.6, -4.4, -2.2, 0.0, 2.2, 4.4, 6.6]

export interface CarriageSeatPose {
  facingZ?: 1 | -1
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
  localOutward: 1 | -1
  baseLeafX: number
  baseLeafZ: number
  basePaneX: number
  basePaneZ: number
  slideDirZ: number
}

export interface BerthCurtainPanel {
  mesh: THREE.Object3D
  /** Corridor-parallel Z-axis slide (never cuts perpendicularly across horizontal beds!) */
  slideAxis: 'z'
  openScaleZ: number
  closedScaleZ: number
  openPleatScaleX: number
  closedPleatScaleX: number
}

export interface CompartmentSlidingDoorLeaf {
  group: THREE.Object3D
  baseX: number
  baseZ: number
  kickX: number
  slideZ: number
}

export interface CompartmentSlidingDoor {
  leaves: CompartmentSlidingDoorLeaf[]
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
  berthCurtainPanels: BerthCurtainPanel[]
  compartmentDoors: CompartmentSlidingDoor[]
  slidingDoors: SlidingDoorPanel[]
  mountedProps: MountedCabinProp[]
  interiorGroup: THREE.Group | null
  propsRoot: THREE.Group | null
  exteriorLiner?: THREE.Mesh
  /** Same night-car windows in both views. Use a merged skin while the doors are closed. */
  nightShell?: { cabin: THREE.Group; exterior: THREE.Group }
  interiorOnlyMeshes: THREE.Object3D[]
  /** Exterior-only under-chassis bogie subtrees (hidden under solid floor in `window` profile). */
  exteriorBogieNodes: THREE.Object3D[]
  /** Exterior-only upper-roof gear such as pantographs (unseen from inside cabin in `window` profile). */
  exteriorRoofNodes: THREE.Object3D[]
  interiorLights: THREE.PointLight[]
  stoveLight: THREE.PointLight | null
  pidDisplay?: SbbPidDisplay | CabinScreens | null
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
  pos: [number, number, number],
  label?: string
): THREE.Mesh {
  const hitMat = new THREE.MeshBasicNodeMaterial({ visible: false })
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), hitMat)
  mesh.name = `SeatTrigger_${seatIndex}`
  mesh.position.set(pos[0], pos[1], pos[2])
  mesh.castShadow = false
  mesh.receiveShadow = false
  mesh.userData.interactiveSeatIndex = seatIndex
  if (label) mesh.userData.interactiveLabel = label
  parent.add(mesh)
  return mesh
}

function buildTeaSteam(palette: TrainMaterialPalette, width: number, height: number): THREE.Mesh {
  const steam = new THREE.Mesh(createCrossedSteamGeometry(width, height), palette.steamMat)
  // Transparent steam planes can overlap the journal. Only the porcelain should accept a tap.
  steam.raycast = () => {}
  return steam
}

function tagInteractiveSubtree(
  root: THREE.Object3D,
  kind: 'lamp' | 'stove' | 'curtain' | 'berthCurtain' | 'compartmentDoor' | 'tea' | 'journal',
  label: string
): void {
  root.userData.interactiveKind = kind
  root.userData.interactiveLabel = label
  root.traverse((o) => {
    o.userData.interactiveKind = kind
    o.userData.interactiveLabel = label
  })
}

/**
 * Single-draw-call corridor-parallel pleated acoustic linen curtain geometry pivoted at `(0, 0, 0)`
 * on the ceiling/corridor rail, extending along `dirZ * [0..spanZ]` (strictly parallel to the
 * corridor partition — NEVER cutting perpendicularly across a horizontal bed!) and hanging downward
 * `y in [-height..0]` with real-world meter-tiled UVs for crisp fine-weave matte linen.
 */
function createCorridorCurtainGeometry(
  spanZ: number,
  height: number,
  dirZ: 1 | -1 = -1,
  pleatCount = 12,
  pleatDepth = 0.018
): THREE.BufferGeometry {
  const segZ = pleatCount * 3
  const segY = 2
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY
    const y = -v * height
    const drapeAmp = pleatDepth * (0.55 + 0.45 * v)
    for (let iz = 0; iz <= segZ; iz++) {
      const u = iz / segZ
      const z = dirZ * u * spanZ
      const x = Math.sin(u * pleatCount * Math.PI * 2) * drapeAmp
      positions.push(x, y, z)
      // Meter-scale UVs so fine acoustic linen weave never stretches into chunky low-res blocks
      uvs.push(u * spanZ * 2.4, v * height * 2.4)
    }
  }
  const stride = segZ + 1
  for (let iy = 0; iy < segY; iy++) {
    for (let iz = 0; iz < segZ; iz++) {
      const a = iy * stride + iz
      const b = a + 1
      const c = a + stride
      const d = c + 1
      if (dirZ > 0) {
        indices.push(a, b, c, b, d, c)
      } else {
        indices.push(a, c, b, b, c, d)
      }
    }
  }
  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geom.setIndex(indices)
  geom.computeVertexNormals()
  return geom
}

function collectInteriorOnlyMeshes(root: THREE.Object3D): THREE.Object3D[] {
  const out: THREE.Object3D[] = []
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const m = Array.isArray(obj.material) ? obj.material[0] : obj.material
    const k = (m?.name || '').toLowerCase().replace(/\.\d+$/, '')
    const isExtDestLed = /^ext_dest_led/i.test(obj.name || '')
    if (
      k === 'theme_wainscot' ||
      k === 'theme_ceiling' ||
      k === 'theme_floor' ||
      k === 'theme_acoustic_panel' ||
      k === 'frosted_glass' ||
      k === 'glass_clear' ||
      (k === 'cove_led_warm' && !isExtDestLed) ||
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
        if (obj.material === palette.walnut) obj.material = palette.seatVeneer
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
        obj.userData.sharedAssetGeom = false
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
  bayCenters: readonly number[] = WINDOW_BAY_CENTERS,
  opening = { top: 2.80, width: 1.60, height: 0.92 }
): void {
  const hasCurtainGlb = Boolean(assets && assets.hasModel('curtain-panel'))
  const rodX = sideSign * (CARRIAGE_HALF_W - 0.165)
  const rodY = opening.top
  // Merge one bank of blinds per deck, pivoting about the head of the window.
  const openScaleY = 0.04
  const closedScaleY = 0.94

  let fallbackMat: THREE.MeshStandardNodeMaterial | null = null
  if (!hasCurtainGlb) {
    fallbackMat = createCutawayStandardMaterial(
      { color: '#e4e8ed', roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide },
      uOp
    )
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
    panelObj.scale.set(1, opening.height / 0.92, opening.width / 1.60)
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
  tagInteractiveSubtree(wallBlindsPivot, 'curtain', 'Window Shade')
  wallBlindsPivot.scale.set(1, openScaleY, 1)
  disableSubtreeShadowCasting(wallBlindsPivot)
  wallNode.add(wallBlindsPivot)

  // Physical top roller sunshade cassette & pull-rail at every window bay (remains full-size & effortlessly clickable when open!)
  const cassetteMat = createCutawayStandardMaterial(
    { color: '#c8d0d8', roughness: 0.34, metalness: 0.72 },
    uOp
  )
  const cassetteGroup = new THREE.Group()
  cassetteGroup.name = `SbbShadeCassettes_${sideSign > 0 ? 'L' : 'R'}`
  for (const cz of bayCenters) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.064, opening.width + 0.02), cassetteMat)
    housing.position.set(rodX, rodY + 0.012, cz)
    cassetteGroup.add(housing)
  }
  mergeStaticMeshesByMaterial(cassetteGroup)
  tagInteractiveSubtree(cassetteGroup, 'curtain', 'Window Shade')
  disableSubtreeShadowCasting(cassetteGroup)
  wallNode.add(cassetteGroup)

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
  exteriorBogieNodes: THREE.Object3D[]
} {
  const shellRoot = new THREE.Group()
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.14, 0.08, CARRIAGE_LENGTH_M - 0.25),
    palette.oakFloor
  )
  floor.position.set(0, CARRIAGE_FLOOR_Y - 0.04, 0)
  shellRoot.add(floor)

  const bogies = new THREE.Group()
  bogies.name = 'bogies'
  const bogieMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.56, CARRIAGE_LENGTH_M - 3.2),
    palette.darkSteel
  )
  bogieMesh.name = 'fallback_bogie_frame'
  bogieMesh.position.set(0, 0.52, 0)
  bogies.add(bogieMesh)
  shellRoot.add(bogies)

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
    cutawayNodes: { roof, wallLeft, wallRight, windowLeft, windowRight },
    exteriorBogieNodes: [bogies]
  }
}

function cabinModule(assets: AssetRegistry | null | undefined, palette: TrainMaterialPalette, name: string) {
  const part = assets?.hasModel('cabin-modules') && assets.getTemplate('cabin-modules').getObjectByName(name)?.clone()
  if (!part) return null
  palette.bindGlbMaterials(part)
  return part
}

/** The end walls of the train's own saloon, with its passenger screens. The Giruno has its own in the coach file. */
/** Seat centres of one row: window seat (+x), then window to aisle on the other side. The aisle is clear between armrests. */
const SEAT_ROWS: Record<'2+1' | '2+2' | '3+2', { seats: readonly number[]; aisleX: number; aisleW: number; seatW?: number }> = {
  '2+1': { seats: [1, -1.10, -.50], aisleX: .18, aisleW: .74 },
  '2+2': { seats: [1.10, .56, -1.10, -.56], aisleX: 0, aisleW: .54 },
  '3+2': { seats: [1.13, .71, -1.13, -.71, -.29], aisleX: .21, aisleW: .54, seatW: .46 }
}
const BISTRO_AISLE_X = 0.16

function seatRows(train: FleetModelId, role: 'lounge' | 'second' | 'quiet' | 'family'): keyof typeof SEAT_ROWS {
  const asian = train === 'cr220j-fuxing'
  if (asian) return role === 'second' || role === 'quiet' ? '3+2' : '2+2'
  const amtrak = train === 'amtrak-acela' || train === 'amtrak-avelia-liberty'
  return role === 'second' || role === 'family' || (amtrak && role === 'quiet') ? '2+2' : '2+1'
}

/** The lower TGV saloon ends before the wheel housing. */
const TGV_LOWER_END_Z = 7.26
/** Edge of the TGV staircase towards the aisle. */
const TGV_STAIR_X = -0.54

/** Puts the saloon door over the aisle. The panels beside it stretch from the side walls. */
function moveAisleDoor(end: THREE.Object3D, x: number): void {
  const door = end.getObjectByName('aisle_door')
  if (!door) return
  const shift = x - door.position.x
  door.position.x = x
  for (const [name, side] of [['aisle_side_l', 1], ['aisle_side_r', -1]] as const) {
    const panel = end.getObjectByName(name)!
    panel.scale.x = 1 - side * shift / panel.userData.width
  }
}

/** The end walls of one saloon, from the train's own coach file. */
function mountEndWalls(assets: AssetRegistry | null | undefined, palette: TrainMaterialPalette, parent: THREE.Object3D, turns: readonly (1 | -1)[], aisleX: number, lower = false): void {
  const key = palette.spec.assetPack.saloonModel
  const wall = !palette.swiss && assets?.hasModel(key) && assets.getTemplate(key).getObjectByName('saloon_end')
  if (!wall) return
  const walls = new THREE.Group()
  walls.name = 'EndWalls'
  for (const turn of turns) {
    const part = wall.clone()
    part.position.z = turn * (lower ? TGV_LOWER_END_Z : endWallZ(palette))
    part.rotation.y = turn === 1 ? 0 : Math.PI
    moveAisleDoor(part, turn * aisleX)
    if (lower && turn === 1) {
      const side = part.getObjectByName('aisle_side_r')!
      side.scale.x += (side.position.x - TGV_STAIR_X) / side.userData.width
      side.position.x = TGV_STAIR_X
      const screen = part.getObjectByName('wall_screen')!
      screen.position.x = Math.abs(screen.position.x)
    }
    walls.add(part)
  }
  palette.bindGlbMaterials(walls)
  mergeStaticMeshesByMaterial(walls)
  parent.add(walls)
}

/** The front cab carries the first articulation, each coach carries the next one. */
function fitGirunoTruck(shell: THREE.Group, assets: AssetRegistry): void {
  const trucks = shell.getObjectByName('bogies')!
  if (!trucks.children.length) trucks.add(assets.getTemplate('coach-lounge').getObjectByName('bogies')!.clone())
  for (const name of ['bogie_1', 'wheel_axle_2', 'wheel_axle_3']) trucks.getObjectByName(name)?.removeFromParent()
  const frame = trucks.getObjectByName('bogie_0')!
  const shift = -CARRIAGE_PITCH_M / 2 - frame.position.z
  for (const part of [frame, trucks.getObjectByName('wheel_axle_0')!, trucks.getObjectByName('wheel_axle_1')!]) {
    part.position.z += shift
  }
}

/** Rear and front truck centres under a power car: WELLS in tools/asset-studio/blender/train_body.py. */
const POWER_TRUCKS: Partial<Record<ModelKey, readonly [number, number]>> = {
  'giruno-power': [-9.425, 4.65],
  'inoui-power': [-4.94, 4.24],
  'avelia-power': [-4.94, 4.24],
  'lyria-power': [-4.94, 4.24],
  'acela-power': [-4.40, 5.10],
  'jr285-power': [-6.20, 6.20],
  'crh2e-power': [-6.20, 4.23]
}

/** The new shells carry attachment nodes for the shared Blender chassis, bogies and bellows. */
function exteriorModel(assets: AssetRegistry, key: ModelKey, lead = false): THREE.Group {
  const shell = assets.cloneModel(key)
  if (key === 'coach-lounge') fitGirunoTruck(shell, assets)
  const power = key.endsWith('-power')
  if (!power && !key.endsWith('-coach')) return shell
  for (const name of ['cabin_kit', 'night_kit', 'stairs_saloon', 'stairs_bar', 'raised_collector']) shell.getObjectByName(name)?.removeFromParent()
  if (key === 'jr285-coach' || key === 'crh2e-coach') shell.getObjectByName('saloon_end')?.removeFromParent()
  const donor = assets.getTemplate('coach-lounge')
  const bogies = shell.getObjectByName('bogies')!
  bogies.add(donor.getObjectByName('bogies')!.clone())
  if (key === 'inoui-coach' || key === 'avelia-coach' || key === 'lyria-coach') {
    // One Jacobs truck at the trailing articulation. The leading end of the rake
    // rests on the extra truck carried by the front power car below.
    const frame = bogies.getObjectByName('bogie_0')!
    const shift = -CARRIAGE_PITCH_M / 2 - frame.position.z
    for (const part of [frame, bogies.getObjectByName('wheel_axle_0')!, bogies.getObjectByName('wheel_axle_1')!]) {
      part.position.z += shift
    }
    for (const part of ['bogie_1', 'wheel_axle_2', 'wheel_axle_3']) bogies.getObjectByName(part)!.removeFromParent()
  }
  if (key === 'cr220j-power') {
    // The control end has no traction gear or collector. The FXD3D power
    // car carries two three-axle frames from the dedicated Blender asset.
    const other = shell.getObjectByName(lead ? 'control_end' : 'power_end')
    other?.removeFromParent()
    if (lead) {
      for (const [i, z] of [-5.64, 4.22].entries()) {
        bogies.getObjectByName('bogie_' + i)!.removeFromParent()
        const outer = bogies.getObjectByName('wheel_axle_' + i * 2)!
        const inner = bogies.getObjectByName('wheel_axle_' + (i * 2 + 1))!
        outer.position.z = z - 1.60
        inner.position.z = z + 1.60
        const middle = outer.clone()
        middle.name = 'wheel_axle_' + (4 + i)
        middle.position.z = z
        bogies.add(middle)
      }
    } else {
      shell.getObjectByName('pantograph')?.clear()
      shell.getObjectByName('roof')?.clear()
    }
  }
  const trucks = POWER_TRUCKS[key]
  if (trucks) {
    // The wheels stand in the openings of the cab skin.
    for (const [index, z] of trucks.entries()) {
      const frame = bogies.getObjectByName('bogie_' + index)!
      const delta = z - frame.position.z
      frame.position.z = z
      for (const axle of [2 * index, 2 * index + 1]) {
        bogies.getObjectByName('wheel_axle_' + axle)!.position.z += delta
      }
    }
  }
  if (key === 'giruno-power' && !lead) {
    // The last coach already stands on the shared truck.
    for (const name of ['bogie_0', 'wheel_axle_0', 'wheel_axle_1']) bogies.getObjectByName(name)!.removeFromParent()
  }
  if (lead && (key === 'inoui-power' || key === 'avelia-power' || key === 'lyria-power')) {
    // The end articulation behind the power bogie.
    const endTruck = bogies.getObjectByName('bogie_0')!
    const shift = -CARRIAGE_PITCH_M / 2 - endTruck.position.z
    for (const name of ['bogie_0', 'wheel_axle_0', 'wheel_axle_1']) {
      const part = bogies.getObjectByName(name)!.clone()
      part.name = name.replace(/(\d+)$/, n => String(Number(n) + (name.startsWith('bogie') ? 2 : 4)))
      part.position.z += shift
      bogies.add(part)
    }
  }
  if (!power) {
    for (const part of ['wall', 'window']) {
      const opposite = shell.getObjectByName(part + '_right')!
      opposite.rotation.y = Math.PI
      for (const child of shell.getObjectByName(part + '_left')!.children) opposite.add(child.clone())
    }
  }
  return shell
}

function mountCoachShellFromGlb(
  modelKey: ReturnType<typeof getCarInteriorSpec>['shellModelKey'],
  assets: AssetRegistry | null | undefined,
  palette: TrainMaterialPalette,
  cutawayUniforms: CutawayPartUniforms,
  wheelPivots: THREE.Object3D[],
  curtainPanels: BuiltCarriage['curtainPanels'],
  slidingDoors: SlidingDoorPanel[],
  options?: { skipCurtains?: boolean; compartments?: boolean; upper?: boolean; aisleX?: number }
): {
  shellRoot: THREE.Group
  nightShell?: BuiltCarriage['nightShell']
  cutawayNodes: BuiltCarriage['cutawayNodes']
  shellSockets: Map<string, ResolvedSocketTransform>
  usingBlender: boolean
  windowPanes: THREE.Box3[]
  exteriorBogieNodes: THREE.Object3D[]
} {
  if (!assets || !assets.hasModel(modelKey)) {
    const fb = buildFallbackCoachShell(palette, cutawayUniforms)
    if (!options?.skipCurtains) {
      if (fb.cutawayNodes.wallLeft) {
        mountSculptedCurtains(null, palette, fb.cutawayNodes.wallLeft, cutawayUniforms.wallLeft, 1, curtainPanels)
      }
      if (fb.cutawayNodes.wallRight) {
        mountSculptedCurtains(null, palette, fb.cutawayNodes.wallRight, cutawayUniforms.wallRight, -1, curtainPanels)
      }
    }
    return { ...fb, shellSockets: new Map(), usingBlender: false, windowPanes: [] }
  }

  const nightEmu = modelKey === 'jr285-coach' || modelKey === 'crh2e-coach'
  const shellRoot = nightEmu ? exteriorModel(assets, modelKey) : assets.cloneModel(modelKey, { cloneMaterials: false })
  if (!nightEmu && modelKey !== 'coach-lounge') {
    const floor = shellRoot.getObjectByName('floor_chassis')!
    for (const mesh of assets.getTemplate('coach-lounge').getObjectByName('floor_chassis')!.children) {
      if (mesh.name.includes('_ext_')) floor.add(mesh.clone())
    }
  }
  const bellows = shellRoot.getObjectByName('gangway_bellows')
  if (bellows && !bellows.children.length) {
    bellows.add(assets.getTemplate('coach-lounge').getObjectByName('gangway_bellows')!.clone())
  }
  if (palette.spec.articulatedJacobs) {
    fitGirunoTruck(shellRoot, assets)
  } else {
    const trucks = shellRoot.getObjectByName('bogies')!
    if (!trucks.children.length) trucks.add(assets.getTemplate('coach-lounge').getObjectByName('bogies')!.clone())
  }
  const duplex = palette.cabin === 'duplex'
  if (palette.swiss && options?.compartments && assets.hasModel('compartment-wall')) {
    const flank = assets.cloneModel('compartment-wall')
    for (const name of ['wall_right', 'window_right']) {
      const old = shellRoot.getObjectByName(name)!
      old.parent!.add(flank.getObjectByName(name)!)
      old.removeFromParent()
    }
  }
  // Fit the passenger lining and the glazing from the SAME car as the exterior.
  // Night accommodation is a separate, identified donor with its own window pitch.
  const dayCar = nightEmu || modelKey === 'coach-lounge' || modelKey === 'coach-cafe'
  const fleetKey = palette.spec.assetPack.saloonModel
  const deckShift = duplex ? tgvDeckShift(Boolean(options?.upper)) : 0
  if (!nightEmu && !palette.swiss && assets.hasModel(fleetKey)) {
    const skin = assets.getTemplate(fleetKey)
    const replace = (name: string, node: THREE.Object3D) => {
      const old = shellRoot.getObjectByName(name)!
      node.name = name
      old.parent!.add(node)
      old.removeFromParent()
    }
    for (const part of ['wall', 'window']) {
      for (const side of ['left', 'right']) {
        const layout = !duplex && modelKey === 'coach-deluxe' && side === 'left' ? 'suite'
          : !duplex && modelKey === 'coach-sleeper' && side === 'right'
            ? options?.compartments ? 'berth' : 'pods'
            : 'left'
        const panel = skin.getObjectByName(part + '_' + layout)!.clone()
        if (side === 'right') panel.rotation.y = Math.PI
        panel.position.y -= deckShift
        replace(part + '_' + side, panel)
      }
    }
    const liner = skin.getObjectByName('roof')!.clone()
    if (dayCar || duplex) {
      liner.add(skin.getObjectByName('cabin_kit')!.clone())
    } else {
      // Preserve the reading lights and compartment ceilings without the
      // donor's roof, collectors, door panels or outer glazing.
      for (const child of shellRoot.getObjectByName('roof')!.children) {
        if (!(child instanceof THREE.Mesh) || child.material.name.startsWith('ext_')) continue
        // The Swiss brass roof trim sits above every crown but the CR220J's.
        if (child.material.name === 'theme_brass' && palette.modelId !== 'cr220j-fuxing') continue
        liner.add(child.clone())
      }
    }
    if (dayCar && !duplex) replace('end_bulkheads', skin.getObjectByName('end_bulkheads')!.clone())
    replace('gangway_bellows', skin.getObjectByName('gangway_bellows')!.clone())
    if (duplex) {
      liner.add(skin.getObjectByName(modelKey === 'coach-cafe' ? 'stairs_bar' : 'stairs_saloon')!.clone())
      replace('end_bulkheads', new THREE.Group())
      replace('floor_chassis', skin.getObjectByName('lower_tub')!.clone())
      for (const name of ['floor_chassis', 'bogies', 'gangway_bellows']) {
        const part = shellRoot.getObjectByName(name)
        if (part) part.position.y -= deckShift
      }
    }
    liner.position.y -= deckShift
    replace('roof', liner)
    const underframe = skin.getObjectByName('floor_chassis')!
    if (!duplex && underframe.children.length) {
      const floor = shellRoot.getObjectByName('floor_chassis')!
      for (const mesh of [...floor.children]) if (mesh.name.includes('_ext_')) mesh.removeFromParent()
      for (const mesh of underframe.children) floor.add(mesh.clone())
    }
  }
  // Merge the exact sleeping-car exterior before binding the animated cabin.
  // This keeps the original apertures on bends without drawing its fixtures.
  const nightShell = !dayCar && !duplex
    ? { cabin: shellRoot, exterior: buildClosedCoachExterior(shellRoot, palette) }
    : undefined
  const shellSockets = extractCoachShellSockets(shellRoot)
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
  shellRoot.updateMatrixWorld(true)
  const windowPanes: THREE.Box3[] = []
  for (const side of [windowLeft, windowRight]) {
    side?.traverse((obj) => {
      if (obj instanceof THREE.Mesh && /^pane_win_/i.test(obj.name || '')) windowPanes.push(new THREE.Box3().setFromObject(obj))
    })
  }

  // Both imported sides use the left wall in local coordinates. The right
  // wall rotates as a unit, including its blinds. Read each row from the glass.
  const mountShades = (wall: THREE.Object3D, side: 1 | -1, bays: readonly number[] = WINDOW_BAY_CENTERS) => {
    const opacity = side > 0 ? cutawayUniforms.wallLeft : cutawayUniforms.wallRight
    if (palette.swiss || (!dayCar && !duplex) || !assets.hasModel(fleetKey)) {
      mountSculptedCurtains(assets, palette, wall, opacity, side, curtainPanels, bays)
      return
    }
    const rows = new Map<number, THREE.Box3[]>()
    for (const pane of windowPanes) {
      if (pane.min.x < 0) continue
      const key = Math.round(pane.max.y * 100)
      rows.set(key, [...rows.get(key) ?? [], pane])
    }
    for (const row of rows.values()) {
      const [pane] = row
      mountSculptedCurtains(assets, palette, wall, opacity, 1, curtainPanels, row.map(p => (p.min.z + p.max.z) / 2), {
        top: pane.max.y + deckShift,
        width: pane.max.z - pane.min.z,
        height: pane.max.y - pane.min.y
      })
    }
  }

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
  const bogiesNode = shellRoot.getObjectByName('bogies') ?? null
  if (options?.aisleX !== undefined) moveAisleDoor(shellRoot, options.aisleX)
  for (const staticName of ['floor_chassis', 'bogies', 'end_bulkheads', 'gangway_bellows']) {
    const node = shellRoot.getObjectByName(staticName)
    if (node) {
      palette.bindGlbMaterials(node)
      if (staticName === 'bogies') {
        disableSubtreeShadowCasting(node)
      }
    }
  }
  for (const axle of wheelPivots) {
    consolidateUntexturedStaticMeshes(axle)
    mergeStaticMeshesByMaterial(axle)
    disableSubtreeShadowCasting(axle)
  }
  if (bogiesNode) {
    consolidateUntexturedStaticMeshes(bogiesNode, { skipNode: isWheelNode })
    mergeStaticMeshesByMaterial(bogiesNode, isWheelNode)
    disableSubtreeShadowCasting(bogiesNode)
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
    palette.clearPartitionGlass,
    palette.floorLedDot,
    palette.swissRed,
    palette.swissWhite,
    palette.doorReadyLed
  ])
  consolidateUntexturedStaticMeshes(shellRoot, {
    skipNode: (o) => cutawaySet.has(o) || isWheelNode(o) || o === bogiesNode,
    preserveMaterials: preserveThemeMats
  })
  mergeStaticMeshesByMaterial(shellRoot, (o) => cutawaySet.has(o) || isWheelNode(o) || o === bogiesNode)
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
      k === 'glass_clear' ||
      k === 'door_ready_led'
    )
  }

  // Bind cutaway structural subtrees with strict opaque-when-closed opacity uniforms & consolidate static trims!
  if (roof) {
    palette.bindCutawayGlbSubtree(roof, cutawayUniforms.roof, {
      isSkylightGlass: modelKey === 'coach-lounge'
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
      wallNode.worldToLocal(center)
      const localOutward = center.x > 0 ? 1 : -1
      // Slide plug doors smoothly inward along Z (toward car center) so they glide clear of the doorway!
      const slideDirZ = center.z >= 0 ? -1 : 1
      // Warm amber illuminated vestibule portal backing revealed cleanly behind the open sliding door!
      const glowGeom = new THREE.BoxGeometry(0.06, 1.78, 0.70)
      const glowMesh = new THREE.Mesh(glowGeom, palette.lampShadeWarm)
      glowMesh.name = `VestibuleOpenPortal_${suffix}`
      glowMesh.position.set(localOutward * (CARRIAGE_HALF_W - 0.045), center.y, center.z)
      glowMesh.visible = false
      glowMesh.castShadow = false
      glowMesh.receiveShadow = false
      wallNode.add(glowMesh)

      slidingDoors.push({
        side,
        leaf,
        pane,
        vestibuleGlow: glowMesh,
        localOutward,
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
    applyExteriorShadowDiscipline(wallLeft)
    if (!options?.skipCurtains) {
      mountShades(wallLeft, 1)
    }
  }
  if (wallRight) {
    palette.bindCutawayGlbSubtree(wallRight, cutawayUniforms.wallRight)
    consolidateUntexturedStaticMeshes(wallRight, {
      skipNode: isThemeOrDoorMat,
      cutawayOpacityUniform: cutawayUniforms.wallRight
    })
    mergeStaticMeshesByMaterial(wallRight, isSlidingDoorLeaf)
    applyExteriorShadowDiscipline(wallRight)
    if (!options?.skipCurtains) {
      const rightBays =
        modelKey === 'coach-cafe'
          ? WINDOW_BAY_CENTERS.filter((cz) => cz > -5.5)
          : WINDOW_BAY_CENTERS
      mountShades(wallRight, -1, rightBays)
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
    nightShell,
    cutawayNodes: { roof, wallLeft, wallRight, windowLeft, windowRight },
    shellSockets,
    usingBlender: true,
    windowPanes,
    exteriorBogieNodes: bogiesNode ? [bogiesNode] : []
  }
}

function bindEndLamps(cab: THREE.Object3D, palette: TrainMaterialPalette, end: 'lead' | 'rear'): void {
  cab.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    if (end === 'rear' && obj.material === palette.headlampTopBar) obj.material = palette.rearTopBar
    if (end === 'rear' && obj.material === palette.tailOnlyLead) obj.material = palette.tailOnlyRear
    if (obj.material !== palette.headlampLens) return
    const top = /top_led_bar/i.test(obj.name || '')
    if (end === 'lead') obj.material = top ? palette.headlampTopBar : palette.headlampLens
    else obj.material = top ? palette.rearTopBar : palette.tailLampLens
  })
}

/** Middle of the left main lamp of a cab. */
function lampLens(cab: THREE.Object3D): THREE.Vector3 | null {
  for (const name of ['headlamp_lens', 'headlamp_white']) {
    const box = new THREE.Box3()
    cab.updateMatrixWorld(true)
    cab.traverse((o) => { if (o instanceof THREE.Mesh && o.material.name === name) box.expandByObject(o, true) })
    if (!box.isEmpty()) return new THREE.Vector3(box.max.x - (box.max.y - box.min.y) / 2, (box.min.y + box.max.y) / 2, box.max.z)
  }
  return null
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
  const exteriorBogieNodes: THREE.Object3D[] = []
  const exteriorRoofNodes: THREE.Object3D[] = []
  const cutawayUniforms: CutawayPartUniforms = {
    roof: uniform(1.0),
    wallLeft: uniform(1.0),
    wallRight: uniform(1.0)
  }

  let usingBlender = false
  const beam = new THREE.Vector3(0.72, 1.44, 9.35)
  const powerKey = palette.spec.assetPack.locomotiveModel
  if (assets && assets.hasModel(powerKey)) {
    const locoGlb = exteriorModel(assets, powerKey, true)
    const lens = lampLens(locoGlb)
    if (lens) beam.copy(lens)
    palette.bindGlbMaterials(locoGlb)
    bindEndLamps(locoGlb, palette, 'lead')
    const isWheelNode = (o: THREE.Object3D) => /^wheel_axle_\d+$/i.test(o.name || '')
    const bogiesNode = locoGlb.getObjectByName('bogies') ?? null
    const pantographNode = locoGlb.getObjectByName('pantograph') ?? null
    if (bogiesNode) exteriorBogieNodes.push(bogiesNode)
    if (pantographNode) exteriorRoofNodes.push(pantographNode)
    collectWheelPivots(locoGlb, wheelPivots)
    for (const axle of wheelPivots) {
      consolidateUntexturedStaticMeshes(axle)
      mergeStaticMeshesByMaterial(axle)
      disableSubtreeShadowCasting(axle)
    }
    if (bogiesNode) {
      consolidateUntexturedStaticMeshes(bogiesNode, { skipNode: isWheelNode })
      mergeStaticMeshesByMaterial(bogiesNode, isWheelNode)
      disableSubtreeShadowCasting(bogiesNode)
    }
    if (pantographNode) {
      consolidateUntexturedStaticMeshes(pantographNode)
      mergeStaticMeshesByMaterial(pantographNode)
      disableSubtreeShadowCasting(pantographNode)
    }
    consolidateUntexturedStaticMeshes(locoGlb, {
      skipNode: (o) => isWheelNode(o) || o === bogiesNode || o === pantographNode,
      preserveMaterials: new Set<THREE.Material>([
        palette.bodySlate,
        palette.bodySlateDark,
        palette.bodyIvory,
        palette.swissRed,
        palette.swissWhite,
        palette.headlampLens,
        palette.headlampTopBar,
        palette.tailOnlyLead
      ])
    })
    mergeStaticMeshesByMaterial(locoGlb, (o) => isWheelNode(o) || o === bogiesNode || o === pantographNode)
    applyExteriorShadowDiscipline(locoGlb)
    root.add(locoGlb)
    usingBlender = true
  } else {
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.14, 2.3, CARRIAGE_LENGTH_M - 1.0),
      palette.bodySlate
    )
    hull.name = 'fallback_loco_hull'
    hull.position.set(0, 2.2, 0)
    const bogies = new THREE.Group()
    bogies.name = 'bogies'
    const bogieMesh = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.56, CARRIAGE_LENGTH_M - 3.6), palette.darkSteel)
    bogieMesh.name = 'fallback_loco_bogies'
    bogieMesh.position.set(0, 0.52, 0)
    bogies.add(bogieMesh)
    const pantograph = new THREE.Group()
    pantograph.name = 'pantograph'
    const pantoMesh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 2.0), palette.darkSteel)
    pantoMesh.name = 'fallback_loco_pantograph'
    pantoMesh.position.set(0, 4.1, -2.0)
    pantograph.add(pantoMesh)
    exteriorBogieNodes.push(bogies)
    exteriorRoofNodes.push(pantograph)
    root.add(hull, bogies, pantograph)
  }

  // Each beam starts at a lamp and dips to the track.
  const beamLen = HEADLIGHT_BEAM_LENGTH_M
  const coneGeom = new THREE.CylinderGeometry(0.08, 1.2, beamLen, 24, 1, true)
  coneGeom.translate(0, -beamLen * 0.5, 0)
  coneGeom.rotateX(-Math.PI / 2)
  const [coneL, coneR] = [1, -1].map((side) => {
    const cone = new THREE.Mesh(coneGeom, palette.headlightConeMat)
    cone.position.set(side * beam.x, beam.y, beam.z)
    cone.rotation.x = Math.atan2(beam.y - 1.2, beamLen)
    cone.visible = false
    root.add(cone)
    return cone
  })

  const headlightSpot = new THREE.SpotLight(0xffe4ae, 0, 82, 0.52, 0.58, 1.25)
  headlightSpot.position.set(0, beam.y, 9.28)
  headlightSpot.target.position.set(0, 0.2, 36)
  root.add(headlightSpot, headlightSpot.target)

  return {
    role: 'loco',
    name: 'Lead ' + palette.spec.displayName,
    root,
    usingBlenderAssets: usingBlender,
    wheelPivots,
    cutawayNodes: { roof: null, wallLeft: null, wallRight: null, windowLeft: null, windowRight: null },
    cutawayUniforms,
    curtainPanels: [],
    berthCurtainPanels: [],
    compartmentDoors: [],
    slidingDoors: [],
    mountedProps: [],
    interiorGroup: null,
    propsRoot: null,
    interiorOnlyMeshes: [],
    exteriorBogieNodes,
    exteriorRoofNodes,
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
  assets?: AssetRegistry | null,
  role: 'lounge' | 'second' | 'quiet' | 'family' = 'lounge'
): BuiltCarriage {
  if ('bayModel' in palette.spec.assetPack) return buildNightEmuCar(role, palette, assets, palette.spec.assetPack.bayModel)
  const root = new THREE.Group()
  const spec = getCarInteriorSpec(role, palette.modelId)
  root.name = spec.title
  const rows = seatRows(palette.modelId, role)
  const fiveAcross = rows === '3+2'
  const paired = rows !== '2+1'
  const { seats: rowSeats, aisleX, aisleW, seatW } = SEAT_ROWS[rows]
  const duplex = palette.cabin === 'duplex'
  const upper = role === 'lounge'
  const { seatModel, standardSeatModel } = palette.spec.assetPack
  const chairKey = role === 'quiet' && palette.swiss ? 'seat-quiet'
    : role === 'family' && palette.swiss ? 'seat-family'
    : (paired && role !== 'lounge') || (role === 'quiet' && !duplex) ? standardSeatModel : seatModel
  const wheelPivots: THREE.Object3D[] = []
  const curtainPanels: BuiltCarriage['curtainPanels'] = []
  const slidingDoors: SlidingDoorPanel[] = []
  const cutawayUniforms: CutawayPartUniforms = {
    roof: uniform(1.0),
    wallLeft: uniform(1.0),
    wallRight: uniform(1.0)
  }

  const { shellRoot, cutawayNodes, shellSockets, usingBlender, windowPanes, exteriorBogieNodes } = mountCoachShellFromGlb(
    'coach-lounge',
    assets,
    palette,
    cutawayUniforms,
    wheelPivots,
    curtainPanels,
    slidingDoors,
    { upper, aisleX }
  )
  root.add(shellRoot)
  const resolvedSockets = new Map<string, ResolvedSocketTransform>(shellSockets)

  // Sculpted Interior Living Lounge Group
  const interior = new THREE.Group()
  interior.name = 'LoungeInterior'
  interior.position.y = CARRIAGE_FLOOR_Y
  if (windowPanes.length) interior.add(buildWindowSurrounds(windowPanes, palette, -CARRIAGE_FLOOR_Y))

  // Non-interactive static furniture subgroup merged by material for Overland-grade draw-call efficiency!
  const staticFurniture = new THREE.Group()
  staticFurniture.name = 'LoungeStaticFurniture'
  interior.add(staticFurniture)

  // Interactive table lamps merged into 2 shared meshes (brass + warm shade) preserving interactiveKind='lamp'!
  const lampsGroup = new THREE.Group()
  lampsGroup.name = 'LoungeInteractiveLamps'
  lampsGroup.userData.interactiveKind = 'lamp'
  interior.add(lampsGroup)

  // Only the Swiss 2+1 saloon has seats on plinths. The aisle is level with the seats elsewhere.
  const level = !duplex && (paired || !palette.swiss)
  const floorH = level ? 0.075 : 0
  const rug = new THREE.Mesh(new THREE.BoxGeometry(aisleW, 0.014, 15.2), palette.rugNordic)
  rug.position.set(aisleX, floorH + 0.007, 0)
  rug.receiveShadow = true
  interior.add(rug)

  // Register the actual hero chairs before batching. Only hits on their opaque GLB surfaces
  // count. In particular, a ray through the gap beside the armrest can still reach the switch.
  const loungeSeats: CarriageSeatPose[] = []
  const seatBounds: THREE.Box3[] = []
  staticFurniture.userData.seatBounds = seatBounds
  const PLINTH_H = duplex ? 0 : level ? floorH : 0.065
  if (level) {
    const floor = cabinModule(assets, palette, 'level_floor')
    if (floor) staticFurniture.add(floor)
    if (role === 'family' && palette.cabin === 'chinese') {
      const room = cabinModule(assets, palette, 'family_room')
      if (room) {
        room.position.y = PLINTH_H
        staticFurniture.add(room)
      }
    }
  }
  let chairScale = 0
  for (let i = 0; i < WINDOW_BAY_CENTERS.length; i++) {
    const bz = WINDOW_BAY_CENTERS[i]
    if (duplex && !upper && Math.abs(bz) > 6) continue
    const uphVariant = role === 'second' || (role === 'quiet' && !duplex) || (role === 'family' && i % 2 === 1)
      ? 'secondary' : role === 'lounge' && palette.swiss && i % 2 === 1 ? 'secondary' : 'primary'
    const playBay = role === 'family' && bz === -2.2
    // Preserve the central meeting tables and the socket-bearing prop bay.
    const row = !palette.swiss && Math.abs(bz) >= 4.4
    const towardsFront = bz < 0 ? 1 : -1
    if (playBay) {
      const play = cabinModule(assets, palette, 'family_bay')
      if (play) {
        play.position.set(.86, PLINTH_H, bz)
        staticFurniture.add(play)
      }
    }
    for (const x of rowSeats) {
      if ((playBay && x > 0) || (duplex && bz === 6.6 && x < 0)) continue
      for (const facingZ of [1, -1] as const) {
        const chair = cloneInteriorGlb(assets, chairKey, palette, { upholsteryVariant: uphVariant })
        chairScale ||= seatW ? Math.min(1, seatW / new THREE.Box3().setFromObject(chair).getSize(new THREE.Vector3()).x) : 1
        chair.scale.x = chairScale
        chair.position.set(x, PLINTH_H, bz - facingZ * (row ? .54 : .82))
        chair.rotation.y = (row ? towardsFront : facingZ) === 1 ? 0 : Math.PI
        const windowX = rowSeats[0]
        const aisleSeatX = rowSeats[rowSeats.length - 1]
        const index = bz === 0 ? LOUNGE_SEATS.findIndex(s =>
          (s.x > 0 ? windowX : aisleSeatX) === x && s.facingZ === facingZ) : -1
        if (index >= 0) {
          const windowSeat = x > 0
          const { id, label } = LOUNGE_SEATS[index]
          const z = chair.position.z
          loungeSeats[index] = {
            id, label, facingZ, side: windowSeat ? 'left' : 'right',
            eye: new THREE.Vector3(x + (windowSeat ? -0.25 : 0.12),
              CARRIAGE_FLOOR_Y + (windowSeat ? 1.39 : 1.32), z + facingZ * (windowSeat ? 0.02 : 0.34)),
            look: new THREE.Vector3(windowSeat ? 1.93 : 0.24,
              CARRIAGE_FLOOR_Y + (windowSeat ? 0.77 : 1.32), facingZ * (windowSeat ? 1.02 : 4.40)),
            maxYawDeg: 78, maxPitchDeg: 22
          }
          seatBounds[index] = new THREE.Box3().setFromObject(chair).expandByScalar(0.001)
          // Projectable aim point for the accessibility/verification probe. No proxy hit volume.
          addSeatClickTrigger(interior, index, [0.01, 0.01, 0.01], [x, 1.04, z], label).raycast = () => {}
        }
        // The throw rests on the adjacent bay's identical cushion, leaving both hero chairs free.
        if (bz === 2.2 && x >= 1 && facingZ === -1) {
          const socket = resolveGlbSocketInInteriorSpace(chair, 'socket_throw')
          if (socket) resolvedSockets.set(socket.name, socket)
        }
        staticFurniture.add(chair)
      }
    }

    if (row) continue
    if (playBay) {
      const opposite = cloneInteriorGlb(assets, 'lounge-table', palette)
      opposite.position.set(-.92, PLINTH_H, bz)
      opposite.rotation.y = Math.PI
      opposite.scale.x = 1.52
      staticFurniture.add(opposite)
      continue
    }
    const soloTable = cloneInteriorGlb(assets, 'lounge-table', palette)
    soloTable.position.set(fiveAcross ? .92 : paired ? .88 : 1.08, PLINTH_H, bz)
    if (paired) soloTable.scale.x = fiveAcross ? 1.52 : 1.60
    soloTable.rotation.y = 0

    staticFurniture.add(soloTable)

    if (bz === 0.0) {
      for (const sName of ['socket_tea_service', 'socket_journal', 'socket_lantern']) {
        const s = resolveGlbSocketInInteriorSpace(soloTable, sName, 0)
        if (s) resolvedSockets.set(sName, s)
      }
    } else if (bz === 2.2) {
      for (const sName of ['socket_fern', 'socket_laptop']) {
        const s = resolveGlbSocketInInteriorSpace(soloTable, sName, 0)
        if (s) resolvedSockets.set(sName, s)
      }
    }

    const pairTable = cloneInteriorGlb(assets, 'lounge-table', palette)
    pairTable.position.set(fiveAcross ? -.69 : -.92, PLINTH_H, bz)
    pairTable.rotation.y = Math.PI
    pairTable.scale.set(fiveAcross ? 2.05 : 1.52, 1.0, 1.0)
    staticFurniture.add(pairTable)

    // Hero tabletop vignette on the center solo window table (+X, z = 0.0, top y = 0.740m above floor):
    // Tucked slightly toward the seated passenger (`z = -0.14`) so the brushed-aluminum cupholder (`z = +0.23`)
    // and facing seat's recessed dual Swiss power sockets stay 100% unobstructed in `Window` view!
    if (bz === 0.0) {
      const loungeTeaSpec = resolveTeaServiceTransform('lounge', resolvedSockets)
      const teaGroup = cloneInteriorGlb(assets, 'tea-service', palette, { interactiveKind: 'tea' })
      teaGroup.name = 'InteractiveTeaService'
      teaGroup.position.set(loungeTeaSpec.pos[0], loungeTeaSpec.pos[1], loungeTeaSpec.pos[2])
      teaGroup.rotation.y = loungeTeaSpec.rotY
      if (Math.abs(loungeTeaSpec.scale - 1) > 1e-4) teaGroup.scale.setScalar(loungeTeaSpec.scale)
      teaGroup.userData.socketSource = loungeTeaSpec.fromGlbSocket ? 'glb-socket' : 'fallback-spec'
      removeTeaServiceCarafe(teaGroup)
      const kettle = buildTableKettle(palette)
      kettle.position.set(0.06, 0, 0.1)
      teaGroup.add(kettle)
      consolidateUntexturedStaticMeshes(teaGroup, { preserveMaterials: new Set([palette.brass]) })
      mergeStaticMeshesByMaterial(teaGroup)
      tagInteractiveSubtree(teaGroup, 'tea', 'Tea Service')

      const steam = buildTeaSteam(palette, 0.18, 0.34)
      steam.position.set(-0.06, 0.26, -0.06)
      steam.rotation.y = Math.PI * 0.44
      teaGroup.add(steam)
      interior.add(teaGroup)
    }
  }

  // Diegetic physical 3D Cabin Lights fixtures in Car 02:
  // 1. Overhead frosted luggage-rack reading-lamp coves along BOTH flanks (`x = ±1.14, y = 1.79` above floor)
  // 2. Swiss brushed-aluminum wall light-switch panels flush on the matte-white window piers (`z = -3.3, -1.1, +1.1, +3.3`)
  for (const side of [-1, 1] as const) {
    for (const bz of WINDOW_BAY_CENTERS) {
      const rackLampHousing = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.036, 1.46), palette.brass)
      rackLampHousing.position.set(side * 1.14, 1.79, bz)
      const rackLampDiffuser = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.022, 1.36), palette.lampFilament)
      rackLampDiffuser.position.set(side * 1.14, 1.772, bz)
      lampsGroup.add(rackLampHousing, rackLampDiffuser)
    }
    for (const pz of [-3.3, -1.1, 1.1, 3.3]) {
      const swPlate = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.118, 0.096), palette.brass)
      swPlate.position.set(side * 1.345, 1.10, pz)
      const swRocker = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.044, 0.044), palette.swissWhite)
      swRocker.position.set(side * 1.338, 1.105, pz)
      const swLed = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.012, 0.046), palette.lampFilament)
      swLed.position.set(side * 1.336, 1.142, pz)
      lampsGroup.add(swPlate, swRocker, swLed)
    }
  }
  mergeStaticMeshesByMaterial(lampsGroup)
  tagInteractiveSubtree(lampsGroup, 'lamp', 'Cabin Lights')

  // Diegetic physical 3D Ambient Cove Dimmer consoles flush on the white window piers directly below the light switches
  const ambientGroup = new THREE.Group()
  ambientGroup.name = 'LoungeAmbientCovePanels'
  for (const side of [-1, 1] as const) {
    for (const pz of [-3.3, -1.1, 1.1, 3.3]) {
      const dimPlate = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.094, 0.104), palette.matteSlate)
      dimPlate.position.set(side * 1.345, 0.93, pz)
      const dimBar = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.018, 0.068), palette.coveLedWarm)
      dimBar.position.set(side * 1.336, 0.938, pz)
      ambientGroup.add(dimPlate, dimBar)
    }
  }
  mergeStaticMeshesByMaterial(ambientGroup)
  tagInteractiveSubtree(ambientGroup, 'stove', 'Ambient Cove')
  interior.add(ambientGroup)

  // Live Ceiling-Mounted SBB Blue/White PID Route Display (`03` & `05`, hanging cleanly over the 2+1 aisle!)
  mountEndWalls(assets, palette, interior, [1, -1], aisleX, duplex && !upper)
  const pidDisplay = palette.swiss && new SbbPidDisplay(palette.bodySlateDark, palette.brass, spec.title)
  if (pidDisplay) {
    pidDisplay.group.position.set(0.14, 1.88, 3.30)
    interior.add(pidDisplay.group)
  }

  if (!duplex) staticFurniture.add(buildRackLuggage(palette))
  if (duplex && usingBlender) {
    // A second physical set of seats across the stair landing. Glass and floor
    // stay in place when cycling decks. Do not clone lights or interactive props.
    const offset = upper ? -TGV_DECK_GAP_M : TGV_DECK_GAP_M
    const other = new THREE.Group()
    other.position.y = offset
    other.name = upper ? 'LowerSaloon' : 'UpperSaloon'
    for (const bz of WINDOW_BAY_CENTERS) {
      if (upper && Math.abs(bz) > 6) continue
      for (const x of rowSeats) {
        if (bz === 6.6 && x < 0) continue
        for (const facing of [1, -1]) {
          const seat = cloneInteriorGlb(assets, chairKey, palette, { upholsteryVariant: paired ? 'secondary' : 'primary' })
          seat.position.set(x, 0, bz - facing * .82)
          seat.rotation.y = facing > 0 ? 0 : Math.PI
          other.add(seat)
        }
      }
      for (const side of [-1, 1]) {
        if (bz === 6.6 && side < 0) continue
        const table = cloneInteriorGlb(assets, 'lounge-table', palette)
        table.position.set(side * .96, 0, bz)
        table.rotation.y = side > 0 ? 0 : Math.PI
        other.add(table)
      }
    }
    mergeStaticMeshesByMaterial(other)
    mountEndWalls(assets, palette, other, [1, -1], aisleX, upper)
    interior.add(other)
    const opposite = loungeSeats.map((seat, i) => {
      const eye = seat.eye.clone(), look = seat.look.clone()
      eye.y += offset
      look.y += offset
      const label = (upper ? 'Lower · ' : 'Upper · ') + seat.label
      const box = seatBounds[i].clone().translate(new THREE.Vector3(0, offset, 0))
      const center = box.getCenter(new THREE.Vector3())
      addSeatClickTrigger(interior, i + loungeSeats.length, [.34, .7, .34], [center.x, center.y, center.z], label)
      return { ...seat, id: seat.id + '-other', eye, look, label }
    })
    loungeSeats.push(...opposite)
    addSeatClickTrigger(interior, 4, [.78, .8, 1.03], [-.95, .42, 6.43], opposite[0].label)
    addSeatClickTrigger(interior, 0, [.78, .8, 1.03], [-.95, offset + .42, 6.43], loungeSeats[0].label)
  }
  const cabinSigns = buildCabinSigns(palette, WINDOW_BAY_CENTERS)
  if (cabinSigns) staticFurniture.add(cabinSigns)
  mergeStaticMeshesByMaterial(staticFurniture)

  // Subtle warm volumetric golden-hour sunlight shafts slanting through panoramic windows + floating dust motes!
  // Merged cleanly into 2 draw calls total, auto-hidden in exterior view via `interior.visible`!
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
  const builtProps = buildCarriageCabinProps('lounge', palette, assets, resolvedSockets)
  interior.remove(sunbeamsGroup, motesGroup)
  builtProps.root.add(sunbeamsGroup, motesGroup)
  disableSubtreeShadowCasting(builtProps.root)
  root.add(builtProps.root)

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

  return {
    role,
    name: spec.title,
    root,
    usingBlenderAssets: usingBlender,
    wheelPivots,
    cutawayNodes,
    cutawayUniforms,
    curtainPanels,
    berthCurtainPanels: [],
    compartmentDoors: [],
    slidingDoors,
    mountedProps: builtProps.props,
    interiorGroup: interior,
    propsRoot: builtProps.root,
    interiorOnlyMeshes: collectInteriorOnlyMeshes(shellRoot),
    exteriorBogieNodes,
    exteriorRoofNodes: [],
    interiorLights: [lampLightA, lampLightB],
    stoveLight,
    pidDisplay: pidDisplay || new CabinScreens(interior, palette.modelId),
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
  /** True for consolidated CSM-only shadow hulls (layer 1; never drawn in the main color pass). */
  shadowOnlyLayer?: boolean
}

export interface InstancedCoachExteriorPools {
  /** Shared overlays (backlit window liner + SBB livery lettering) drawn once per visible instanced coach. */
  common: InstancedCoachExteriorPart[]
  /** Full-detail exterior shell (`coach-lounge.glb`, or fallback when no GLB assets are loaded) for close-up coaches. */
  lod0: InstancedCoachExteriorPart[]
  collectors: InstancedCoachExteriorPart[]
}

/** Two intermediate motor cars in the game's shortened overnight sets. */
export function raisesCollector(index: number, carCount: number): boolean {
  return index === 2 || index === carCount - 3
}

function buildClosedCoachExterior(shellRoot: THREE.Group, palette: TrainMaterialPalette): THREE.Group {
  const exterior = new THREE.Group()
  exterior.name = 'ClosedCoachExterior'
  exterior.visible = false
  const opaque = uniform(1.0)
  const glass = createWindowGlazingMaterial(palette.shared, opaque, false)
  const parts = extractCoachShellPartsFromModel(
    shellRoot.clone(), exterior.name, palette, glass, glass, false
  )
  for (const part of parts) {
    const mesh = new THREE.Mesh(part.geometry, part.material)
    mesh.name = part.name
    mesh.castShadow = part.castShadow
    mesh.receiveShadow = part.receiveShadow
    if (part.shadowOnlyLayer) mesh.layers.set(CSM_SHADOW_ONLY_LAYER)
    exterior.add(mesh)
  }
  return exterior
}

function extractCoachShellPartsFromModel(
  shell: THREE.Group,
  namePrefix: string,
  palette: TrainMaterialPalette,
  instGlassMat: THREE.Material,
  instSkylightMat: THREE.Material,
  ownGlassMaterials: boolean,
  end?: 'lead' | 'rear'
): InstancedCoachExteriorPart[] {
  const parts: InstancedCoachExteriorPart[] = []

  // Strip internal wainscot/floor/ceiling/cove LED/partition glass meshes BEFORE bindGlbMaterials overwrites material names!
  const removeInteriorNodes: THREE.Object3D[] = []
  shell.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const m = Array.isArray(obj.material) ? obj.material[0] : obj.material
    const k = (m?.name || '').toLowerCase().replace(/\.\d+$/, '')
    const isExtDestLed = /^ext_dest_led/i.test(obj.name || '')
    if (
      k === 'theme_wainscot' ||
      k === 'theme_ceiling' ||
      k === 'theme_floor' ||
      k === 'theme_acoustic_panel' ||
      k === 'frosted_glass' ||
      k === 'glass_clear' ||
      (k === 'cove_led_warm' && !isExtDestLed) ||
      k === 'floor_led_dot'
    ) {
      removeInteriorNodes.push(obj)
    }
  })
  for (const r of removeInteriorNodes) {
    r.parent?.remove(r)
  }

  palette.bindGlbMaterials(shell)
  if (end) bindEndLamps(shell, palette, end)

  shell.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const m = Array.isArray(obj.material) ? obj.material[0] : obj.material
    const k = (m?.name || '').toLowerCase().replace(/\.\d+$/, '')
    let cur: THREE.Object3D | null = obj
    let isWindow = false
    let isRoof = false
    while (cur && cur !== shell) {
      if (cur.name === 'window_left' || cur.name === 'window_right') isWindow = true
      if (cur.name === 'roof') isRoof = true
      cur = cur.parent
    }
    if (obj.name.startsWith('pane_vest_door_')) return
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

  const meshes: { geom: THREE.BufferGeometry; mat: THREE.Material; castShadow: boolean }[] = []
  let anyShadowCaster = false
  shell.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
    if (!mat) return
    const geom = obj.geometry.clone()
    geom.applyMatrix4(obj.matrixWorld)
    if (obj.castShadow) anyShadowCaster = true
    meshes.push({ geom, mat, castShadow: obj.castShadow })
  })

  const shadowGeoms: THREE.BufferGeometry[] = []
  for (let idx = 0; idx < meshes.length; idx++) {
    const { geom, mat, castShadow } = meshes[idx]
    const isGlass = mat === instGlassMat || mat === instSkylightMat
    const casts = !isGlass && (anyShadowCaster ? castShadow : idx === 0)
    if (casts) {
      const stripped = geom.index ? geom.toNonIndexed() : geom.clone()
      ensureFloat32Attributes(stripped)
      for (const k of Object.keys(stripped.attributes)) {
        if (k !== 'position' && k !== 'normal') stripped.deleteAttribute(k)
      }
      if (!stripped.getAttribute('normal')) stripped.computeVertexNormals()
      shadowGeoms.push(stripped)
    }
    parts.push({
      name: `${namePrefix}_${idx}`,
      geometry: geom,
      material: mat,
      castShadow: false,
      receiveShadow: !isGlass,
      ownedMaterial: ownGlassMaterials && isGlass
    })
  }
  if (shadowGeoms.length > 0) {
    const mergedShadow = shadowGeoms.length === 1 ? shadowGeoms[0] : mergeGeometries(shadowGeoms, false)
    if (shadowGeoms.length > 1) for (const g of shadowGeoms) g.dispose()
    if (mergedShadow) {
      mergedShadow.computeBoundingBox()
      mergedShadow.computeBoundingSphere()
      parts.push({
        name: `${namePrefix}_ShadowHull`,
        geometry: mergedShadow,
        material: palette.bodySlate,
        castShadow: true,
        receiveShadow: false,
        shadowOnlyLayer: true
      })
    }
  }

  return parts
}

/**
 * Extract the glazing overlays and full exterior once for all day coaches.
 */
export function extractInstancedCoachExteriorPools(
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null
): InstancedCoachExteriorPools {
  const common: InstancedCoachExteriorPart[] = []

  // Sleek jet-black daytime window backing that warms softly into amber interior glow at dusk/night (`01-ext-giruno-rabe501.jpg`!)
  const duskLiner = float(1.0).sub(palette.shared.uDaylight).clamp(0.0, 1.0)
  const linerMat = new THREE.MeshStandardNodeMaterial({
    color: '#06080b',
    roughness: 0.6,
    metalness: 0.0
  })
  linerMat.emissiveNode = color('#ffbd6a').mul(
    palette.shared.uInteriorGlow.mul(duskLiner.mul(0.82).add(0.03))
  )
  const linerGeom = new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.56, 1.48, CARRIAGE_LENGTH_M - 1.45)
  if (palette.cabin === 'duplex') linerGeom.scale(1, 1.94, 1)
  if ('bayModel' in palette.spec.assetPack) {
    linerGeom.scale(1, 1.80, 1)
    linerGeom.translate(0, .21, 0)
  }
  linerGeom.translate(0, palette.cabin === 'duplex' ? 2.40 : CARRIAGE_FLOOR_Y + 0.98, 0)
  common.push({
    name: 'InstancedCoach_WarmInteriorLiner',
    geometry: linerGeom,
    material: linerMat,
    castShadow: false,
    receiveShadow: false,
    ownedMaterial: true
  })

  const coachKey = palette.spec.assetPack.saloonModel
  if (assets && assets.hasModel(coachKey)) {
    const opaqueUnit = uniform(1.0)
    const instGlassMat = createWindowGlazingMaterial(palette.shared, opaqueUnit, false)
    const instSkylightMat = createWindowGlazingMaterial(palette.shared, opaqueUnit, true)

    const lod0 = extractCoachShellPartsFromModel(
      exteriorModel(assets, coachKey),
      'InstancedCoach_Part',
      palette,
      instGlassMat,
      instSkylightMat,
      true
    )
    const gear = assets.getTemplate(coachKey).getObjectByName('raised_collector')
    const collectors = gear ? extractCoachShellPartsFromModel(
      new THREE.Group().add(gear.clone()), 'RaisedCollector', palette, instGlassMat, instSkylightMat, false
    ) : []
    return { common, lod0, collectors }
  }

  // Synchronous unit-test fallback exterior shell (hull + roof + bogies + glass ribbon)
  const hullGeom = new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.08, 2.25, CARRIAGE_LENGTH_M - 0.12)
  hullGeom.translate(0, CARRIAGE_FLOOR_Y + 1.15, 0)
  const bogieGeom = new THREE.BoxGeometry(2.2, 0.72, CARRIAGE_LENGTH_M - 2.4)
  bogieGeom.translate(0, 0.56, 0)
  return {
    common, collectors: [],
    lod0: [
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
    ]
  }
}

/** A driving car of the player's model as instanced parts, nose along +Z. */
export function extractInstancedCab(
  palette: TrainMaterialPalette,
  assets: AssetRegistry,
  end: 'lead' | 'rear'
): InstancedCoachExteriorPart[] {
  const glass = createWindowGlazingMaterial(palette.shared, uniform(1.0), false)
  const cab = exteriorModel(assets, palette.spec.assetPack.locomotiveModel, end === 'lead')
  return extractCoachShellPartsFromModel(cab, `InstancedCab_${end}`, palette, glass, glass, true, end)
}

/**
 * Backwards-compatible flattened exterior part list (shared overlays + LOD0 shell).
 */
export function extractInstancedCoachExteriorParts(
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null
): InstancedCoachExteriorPart[] {
  const pools = extractInstancedCoachExteriorPools(palette, assets)
  return [...pools.common, ...pools.lod0]
}

/** Both overnight EMUs carry the sleeping accommodation throughout the playable rake.
 * One bay covers two tiers on the left. Turn it around the aisle for the opposite side. */
function buildNightEmuCar(
  role: CarriageId, palette: TrainMaterialPalette, assets: AssetRegistry | null | undefined,
  key: 'jr285-bay' | 'crh2e-bay'
): BuiltCarriage {
  const japan = key === 'jr285-bay'
  const spec = getCarInteriorSpec(role, palette.modelId)
  const root = new THREE.Group()
  root.name = spec.title
  const wheelPivots: THREE.Object3D[] = []
  const curtainPanels: BuiltCarriage['curtainPanels'] = []
  const berthCurtainPanels: BerthCurtainPanel[] = []
  const compartmentDoors: CompartmentSlidingDoor[] = []
  const slidingDoors: SlidingDoorPanel[] = []
  const cutawayUniforms = { roof: uniform(1), wallLeft: uniform(1), wallRight: uniform(1) }
  const shell = mountCoachShellFromGlb(spec.shellModelKey, assets, palette, cutawayUniforms,
    wheelPivots, curtainPanels, slidingDoors)
  const floor = japan ? .41 : CARRIAGE_FLOOR_Y
  const interior = new THREE.Group()
  interior.position.y = floor
  root.add(shell.shellRoot, interior)
  const staticParts = new THREE.Group()
  const lamps = new THREE.Group()
  interior.add(staticParts, lamps)
  const coach = palette.spec.assetPack.saloonModel
  const lining = assets?.hasModel(coach) && assets.getTemplate(coach).getObjectByName('cabin_kit')?.clone()
  if (lining) {
    lining.position.y -= floor
    palette.bindGlbMaterials(lining)
    staticParts.add(lining)
  }
  if (shell.windowPanes.length) interior.add(buildWindowSurrounds(shell.windowPanes, palette, -floor))
  for (const height of japan ? [0, 1.77] : [0]) {
    const ends = new THREE.Group()
    ends.position.y = height
    mountEndWalls(assets, palette, ends, [1, -1], 0)
    staticParts.add(ends)
  }

  const sockets = new Map<string, ResolvedSocketTransform>()
  const centres = japan ? WINDOW_BAY_CENTERS.slice(1, -1) : WINDOW_BAY_CENTERS
  const template = cloneInteriorGlb(assets, key, palette)
  for (const z of centres) for (const side of [1, -1]) {
    const bay = template.clone()
    bay.position.z = z
    bay.rotation.y = side > 0 ? 0 : Math.PI
    // The occupied ledge holds only the journal and tea. Additional optional props
    // go on the other desks, not stacked on top of the reader's things.
    const names = z === 0 ? (side > 0 ? ['tea_service', 'journal', 'throw'] : ['speaker', 'lantern'])
      : z === -2.2 && side > 0 ? ['fern', 'laptop'] : []
    for (const name of names) {
      const socket = resolveGlbSocketInInteriorSpace(bay, 'socket_' + name)
      if (socket) sockets.set(socket.name, socket)
    }
    bay.updateMatrixWorld(true)
    const lights: THREE.Object3D[] = []
    bay.traverse(node => { if (node.name.startsWith('interactive_reading')) lights.push(node) })
    for (const light of lights) lamps.attach(light)
    for (const tier of [0, 1]) {
      if (japan) {
        const slider = bay.getObjectByName('comp_door_' + tier)
        if (!slider) continue
        const leaf = new THREE.Group()
        leaf.position.z = z
        leaf.attach(slider)
        mergeStaticMeshesByMaterial(leaf)
        tagInteractiveSubtree(leaf, 'compartmentDoor', 'Single · Sliding door')
        compartmentDoors.push({ leaves: [{ group: leaf, baseX: 0, baseZ: z, kickX: -.016 * side, slideZ: .712 * side }] })
        interior.add(leaf)
      } else {
        const socket = resolveGlbSocketInInteriorSpace(bay, 'socket_corridor_curtain_' + tier)
        if (!socket) continue
        const { spanZ, height } = socket.userData as { spanZ: number; height: number }
        const drape = new THREE.Mesh(createCorridorCurtainGeometry(spanZ, height), palette.sleeperPrivacyLinen)
        drape.position.fromArray(socket.pos)
        drape.rotation.y = socket.rotY
        drape.scale.z = .08
        drape.userData.socketSource = 'glb-socket'
        tagInteractiveSubtree(drape, 'berthCurtain', '铺位帘 · Privacy curtain')
        berthCurtainPanels.push({ mesh: drape, slideAxis: 'z', openScaleZ: .08, closedScaleZ: 1,
          openPleatScaleX: 1, closedPleatScaleX: .78 })
        interior.add(drape)
      }
    }
    staticParts.add(bay)
  }
  mergeStaticMeshesByMaterial(staticParts)
  mergeStaticMeshesByMaterial(lamps)
  tagInteractiveSubtree(lamps, 'lamp', 'Reading lamps')
  const props = buildCarriageCabinProps('sleeper', palette, assets, sockets)
  props.root.position.y = floor
  disableSubtreeShadowCasting(props.root)
  root.add(props.root)
  const at = resolveTeaServiceTransform('sleeper', sockets)
  const tea = cloneInteriorGlb(assets, 'tea-service', palette, { interactiveKind: 'tea' })
  tea.name = 'InteractiveTeaService'
  tea.position.fromArray(at.pos)
  tea.rotation.y = at.rotY
  tea.scale.setScalar(at.scale)
  tea.userData.socketSource = at.fromGlbSocket ? 'glb-socket' : 'fallback-spec'
  mergeStaticMeshesByMaterial(tea)
  tagInteractiveSubtree(tea, 'tea', 'Tea service')
  const steam = buildTeaSteam(palette, .14, .26)
  steam.position.set(-.04, .22, -.04)
  tea.add(steam)
  interior.add(tea)

  const low = japan ? 1.39 : 1.875
  const high = japan ? 3.12 : 3.05
  const hero = japan ? high : low
  const other = japan ? low : high
  const poses: CarriageSeatPose[] = [
    { id: 'window-berth', label: japan ? 'Single · Upper floor' : '下铺 · Lower berth', side: 'left',
      eye: new THREE.Vector3(.875, hero, -.285), look: new THREE.Vector3(1.54, hero-.09, .28), maxYawDeg: 180, maxPitchDeg: 46 },
    { id: 'other-tier', label: japan ? 'Single · Lower floor' : '上铺 · Upper berth', side: 'left',
      eye: new THREE.Vector3(.875, other, -.285), look: new THREE.Vector3(1.54, other-.08, .28), maxYawDeg: 180, maxPitchDeg: 46 },
    { id: 'opposite-berth', label: japan ? 'Single · Opposite side' : '对侧下铺 · Opposite berth', side: 'right',
      eye: new THREE.Vector3(-.875, hero, .285), look: new THREE.Vector3(-1.54, hero-.09, -.28), maxYawDeg: 180, maxPitchDeg: 46 },
    { id: 'centre-aisle', label: japan ? 'Upper corridor' : '中央走廊 · Centre aisle', side: 'rear',
      eye: new THREE.Vector3(0, japan ? 3.40 : 2.52, japan ? 5.9 : 6.95),
      look: new THREE.Vector3(0, japan ? 3.12 : 2.32, 0), maxYawDeg: 180, maxPitchDeg: 48 }
  ]
  for (const [index, pose] of poses.entries()) {
    const aisle = index === 3
    const y = aisle ? (japan ? 2.18 : floor) : pose.eye.y - (japan ? .55 : .40)
    addSeatClickTrigger(interior, index, [aisle ? .54 : .69, .06, 1.54],
      [aisle ? 0 : index === 2 ? -.9 : .9, y - floor, 0], pose.label)
  }
  const interiorLights = [low, high].map(y => {
    const light = new THREE.PointLight(0xffe1bf, 1.7, Math.min(y+.24, 1.63), 1.7)
    light.position.set(.76, y+.36, .31)
    return light
  })
  const stoveLight = new THREE.PointLight(0xffdebc, 1.1, 1.65, 1.8)
  stoveLight.position.set(0, 2.85, 2.4)
  root.add(...interiorLights, stoveLight)
  return {
    role, name: root.name, root, usingBlenderAssets: shell.usingBlender && !!assets?.hasModel(key),
    wheelPivots, cutawayNodes: shell.cutawayNodes, cutawayUniforms, curtainPanels, berthCurtainPanels,
    compartmentDoors, slidingDoors, mountedProps: props.props, interiorGroup: interior, propsRoot: props.root,
    interiorOnlyMeshes: collectInteriorOnlyMeshes(shell.shellRoot), exteriorBogieNodes: shell.exteriorBogieNodes,
    exteriorRoofNodes: [], interiorLights, stoveLight, headlightCones: [], headlightSpot: null,
    pidDisplay: japan ? null : new CabinScreens(staticParts, palette.modelId),
    windowPose: { eye: poses[0].eye.clone(), look: poses[0].look.clone() },
    seatPoses: poses, cabinCenter: new THREE.Vector3(0, hero, 0)
  }
}

/**
 * 3a. Car 04 — Authentic ÖBB/SBB Nightjet New Generation Sleeper & Mini Cabins (`sleeper`)
 * Backed by dedicated `coach-sleeper.glb` shell (exact 2.20m pitch on BOTH outer & corridor walls, 100% NON-WOOD!):
 *   - Zone A (`z = -4.40, -2.20, 0.00`): 3 enclosed Private Sleeper Compartments (`Abteil`, `sleeper-berth.glb`)
 *     each with ONE centered lower rectangular window (`1.08m x 0.66m`, `y = 0.72..1.38m`), 100% SOLID upper curved
 *     wall above `y = 1.38m`, continuous curved white upper-bunk arch bridge, recessed illuminated curved overhead
 *     alcove with dual Swiss outlets, symmetric pier sockets, pedestal table, Nightjet red blankets & glass corridor partition!
 *   - Zone B (`z = +2.20, +4.40, +6.60`): 3 two-tier stacked Solo `Mini Cabins` + locker/stair columns (`sleeper-minicabin.glb`)
 *     each enclosed inside a solid white capsule framing `coach-sleeper.glb`'s authentic TWO-TIER STACKED small vertical
 *     rounded-rectangle private windows (`0.44m x 0.48m` each: lower `y = 0.50..0.98m`, upper `y = 1.48..1.96m`), with
 *     horizontal red emergency hammer above window, black illuminated digital touch panel, micro-perforated alpine-mountain-peak
 *     wall silhouette, continuous indirect ceiling LED strip, folding breakfast tray, RFID readers & staggered pull-out steps!
 */
export function buildSleeperBerthCar(
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null,
  role: 'sleeper' | 'couchette' = 'sleeper'
): BuiltCarriage {
  if ('bayModel' in palette.spec.assetPack) return buildNightEmuCar(role, palette, assets, palette.spec.assetPack.bayModel)
  const root = new THREE.Group()
  const six = role === 'couchette'
  const duplex = palette.cabin === 'duplex'
  const compartments = six || duplex || palette.cabin === 'chinese'
  const berthBays = duplex ? WINDOW_BAY_CENTERS.slice(0, -1) : compartments ? WINDOW_BAY_CENTERS : [-4.40, -2.20, 0.00]
  const pods = compartments ? [] : [2.20, 4.40, 6.60]
  root.name = getCarInteriorSpec(role, palette.modelId).title
  const wheelPivots: THREE.Object3D[] = []
  const curtainPanels: BuiltCarriage['curtainPanels'] = []
  const berthCurtainPanels: BerthCurtainPanel[] = []
  const compartmentDoors: CompartmentSlidingDoor[] = []
  const slidingDoors: SlidingDoorPanel[] = []
  const cutawayUniforms: CutawayPartUniforms = {
    roof: uniform(1.0),
    wallLeft: uniform(1.0),
    wallRight: uniform(1.0)
  }

  const { shellRoot, nightShell, cutawayNodes, shellSockets, usingBlender, exteriorBogieNodes } = mountCoachShellFromGlb(
    'coach-sleeper',
    assets,
    palette,
    cutawayUniforms,
    wheelPivots,
    curtainPanels,
    slidingDoors,
    { skipCurtains: !duplex, compartments, upper: duplex }
  )
  root.add(shellRoot)
  if (nightShell) root.add(nightShell.exterior)
  const resolvedSockets = new Map<string, ResolvedSocketTransform>(shellSockets)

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

  // Zone A (`z = -4.40, -2.20, 0.00`, exact 2.20m pitch): 3 Enclosed Private Sleeper Compartments (`Abteil`)
  // Mount the compartment privacy curtain cleanly along the corridor-side glass partition rail (`x = +0.475`, parallel to Z!)
  // so it tucks tight against the `+Z` bulkhead when open (zero camera obstruction) and slides smoothly along the corridor
  // glass partition when closed — NEVER cutting perpendicularly across the horizontal beds!
  const sleeperBerthRails = new THREE.Group()
  sleeperBerthRails.name = 'SleeperBerthCurtainRails'
  const corridorPrivacyCurtainGeom = createCorridorCurtainGeometry(2.04, 1.62, -1, 14, 0.016)
  const sleeperCurtainMat = palette.sleeperPrivacyLinen

  const berthModel = palette.cabin === 'chinese'
    ? six ? 'cr200j-we' : 'cr200j-wy'
    : six ? 'sleeper-six' : 'sleeper-berth'
  for (const bz of berthBays) {
    const abteil = cloneInteriorGlb(assets, berthModel, palette, { upholsteryVariant: 'primary' })
    abteil.position.set(-0.42, 0, bz)
    abteil.updateMatrixWorld(true)

    // Extract authoritative Blender surface & corridor-rail sockets directly from `sleeper-berth.glb`!
    const abteilCurtainSocket = resolveGlbSocketInInteriorSpace(abteil, CORRIDOR_CURTAIN_SOCKET_NAME, 0)
    if (bz === 0.0) {
      for (const sName of [
        'socket_tea_service',
        'socket_journal',
        'socket_lantern',
        'socket_speaker',
        'socket_throw'
      ]) {
        const s = resolveGlbSocketInInteriorSpace(abteil, sName, 0)
        if (s) resolvedSockets.set(sName, s)
      }
    } else if (bz === -2.2) {
      for (const sName of ['socket_fern', 'socket_laptop']) {
        const s = resolveGlbSocketInInteriorSpace(abteil, sName, 0)
        if (s) resolvedSockets.set(sName, s)
      }
    }

    // Extract animated center sliding glass door (`comp_door_leaf_a`) authored in `sleeper-berth.glb`!
    const doorLeaf = new THREE.Group()
    doorLeaf.name = `SleeperCompDoor_${bz}`
    doorLeaf.position.set(-0.42, 0, bz)
    doorLeaf.updateMatrixWorld(true)
    const glbDoorNode = abteil.getObjectByName('comp_door_leaf_a')
    if (glbDoorNode) {
      doorLeaf.attach(glbDoorNode)
    } else if (!usingBlender) {
      // Lightweight fallback sliding glass door leaf for unit tests without GLB fetch
      const doorBase = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.34, 0.82), palette.walnut)
      doorBase.position.set(0.94, 0.17, 0)
      const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.012, 1.62, 0.80), palette.clearPartitionGlass)
      doorGlass.position.set(0.94, 1.16, 0)
      doorLeaf.add(doorBase, doorGlass)
    }
    staticFurniture.add(abteil)
    if (palette.cabin === 'chinese') {
      const perch = cabinModule(assets, palette, 'corridor_perch')
      if (perch) {
        perch.position.z = bz
        staticFurniture.add(perch)
      }
    }
    // The open six-berth bays on the Chinese sleeper have no sliding leaf.
    if (six && palette.cabin === 'chinese') continue
    mergeStaticMeshesByMaterial(doorLeaf)
    tagInteractiveSubtree(doorLeaf, 'compartmentDoor', 'Compartment Sliding Door')
    interior.add(doorLeaf)
    compartmentDoors.push({
      leaves: [
        {
          group: doorLeaf,
          baseX: -0.42,
          baseZ: bz,
          kickX: 0.038,
          slideZ: 0.74
        }
      ]
    })

    // Animated Corridor-Side Compartment Privacy Curtain parallel to the corridor glass partition (`socket_corridor_curtain`)
    // Open: slim 18cm fold tucked tight against the `+Z` bulkhead corner completely outside the camera cone.
    // Closed: glides smoothly along `-Z` across the corridor glass partition (`y = 0.345..1.965`).
    const curtainX = abteilCurtainSocket ? abteilCurtainSocket.pos[0] : 0.475
    const curtainY = abteilCurtainSocket ? abteilCurtainSocket.pos[1] : 1.965
    const curtainZ = abteilCurtainSocket ? abteilCurtainSocket.pos[2] : bz + 1.02

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.016, 2.08), palette.brass)
    rail.position.set(curtainX, curtainY + 0.010, bz)
    sleeperBerthRails.add(rail)

    const drape = new THREE.Mesh(corridorPrivacyCurtainGeom, sleeperCurtainMat)
    drape.name = `SleeperCorridorCurtain_${bz}`
    drape.position.set(curtainX, curtainY, curtainZ)
    drape.scale.set(1.25, 1, 0.09)
    drape.userData.socketSource = abteilCurtainSocket ? 'glb-socket' : 'fallback-spec'
    tagInteractiveSubtree(drape, 'berthCurtain', 'Compartment Privacy Curtain')
    interior.add(drape)
    berthCurtainPanels.push({
      mesh: drape,
      slideAxis: 'z',
      openScaleZ: 0.09,
      closedScaleZ: 0.98,
      openPleatScaleX: 1.25,
      closedPleatScaleX: 0.88
    })
  }
  mergeStaticMeshesByMaterial(sleeperBerthRails)
  tagInteractiveSubtree(sleeperBerthRails, 'berthCurtain', 'Compartment Privacy Curtain')
  interior.add(sleeperBerthRails)

  // Hero Compartment (`bz = 0.0`) clickable Coffee & Tea Service grounded 100% flush ON TOP of the pedestal table!
  const sleeperTeaSpec = resolveTeaServiceTransform('sleeper', resolvedSockets)
  const sleeperTea = cloneInteriorGlb(assets, 'tea-service', palette, { interactiveKind: 'tea' })
  sleeperTea.name = 'InteractiveTeaService'
  sleeperTea.position.set(sleeperTeaSpec.pos[0], sleeperTeaSpec.pos[1], sleeperTeaSpec.pos[2])
  sleeperTea.rotation.y = sleeperTeaSpec.rotY
  sleeperTea.scale.setScalar(sleeperTeaSpec.scale)
  sleeperTea.userData.socketSource = sleeperTeaSpec.fromGlbSocket ? 'glb-socket' : 'fallback-spec'
  consolidateUntexturedStaticMeshes(sleeperTea, { preserveMaterials: new Set([palette.brass]) })
  mergeStaticMeshesByMaterial(sleeperTea)
  tagInteractiveSubtree(sleeperTea, 'tea', 'Coffee & Tea Service')
  const sleeperSteam = buildTeaSteam(palette, 0.14, 0.26)
  sleeperSteam.position.set(-0.04, 0.22, -0.04)
  sleeperSteam.rotation.y = Math.PI * 0.44
  sleeperTea.add(sleeperSteam)
  interior.add(sleeperTea)

  // Zone B (`z = +2.20, +4.40, +6.60`, exact 2.20m pitch): 3 Two-Tier Stacked Solo `Mini Cabins` + Locker/Stair Modules (`06`, `07`, `08-inside`!)
  for (const mz of pods) {
    const miniCabin = cloneInteriorGlb(assets, 'sleeper-minicabin', palette, { upholsteryVariant: 'primary' })
    miniCabin.position.set(-0.42, 0, mz)
    staticFurniture.add(miniCabin)
  }

  // Merge all static Nightjet compartment & Mini Cabin meshes cleanly by material (~14-18 draw calls total!)
  mergeStaticMeshesByMaterial(staticFurniture)

  // Diegetic physical 3D fixtures inside Car 04 (Nightjet Private Compartments + Stacked Mini Cabins):
  // 1. Cabin Lights: compartment wall light switches, overhead reading alcoves & Mini Cabin reading lights
  const sleeperLampsGroup = new THREE.Group()
  sleeperLampsGroup.name = 'SleeperInteractiveLamps'
  for (const bz of berthBays) {
    // Overhead recessed reading alcove lamp bar & under-arch reading spotlight
    const alcoveTrim = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.092, 0.86), palette.brass)
    alcoveTrim.position.set(-1.27, 1.98, bz)
    const alcoveLed = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.036, 0.80), palette.nightjetAlcoveLed)
    alcoveLed.position.set(-1.26, 1.99, bz)
    const archSpot = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.036, 0.15), palette.lampFilament)
    archSpot.position.set(-1.16, 1.39, bz)
    sleeperLampsGroup.add(alcoveTrim, alcoveLed, archSpot)

    // Compartment wall light-switch panels flanking the lower rectangular window (`bz ± 0.72`)
    for (const sz of [-0.72, 0.72]) {
      const swPlate = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.115, 0.092), palette.brass)
      swPlate.position.set(-1.31, 1.08, bz + sz)
      const swRocker = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.044, 0.042), palette.swissWhite)
      swRocker.position.set(-1.304, 1.084, bz + sz)
      const swLed = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.044), palette.lampFilament)
      swLed.position.set(-1.302, 1.122, bz + sz)
      sleeperLampsGroup.add(swPlate, swRocker, swLed)
    }
  }
  for (const mz of pods) {
    for (const ceilY of [1.088, 2.100]) {
      // Mini Cabin overhead reading light console
      const podLightBase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.028, 0.22), palette.brass)
      podLightBase.position.set(-1.16, ceilY - 0.018, mz - 0.12)
      const podLightDiff = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.022, 0.16), palette.coveLedWarm)
      podLightDiff.position.set(-1.16, ceilY - 0.028, mz - 0.12)
      sleeperLampsGroup.add(podLightBase, podLightDiff)
    }
  }
  mergeStaticMeshesByMaterial(sleeperLampsGroup)
  tagInteractiveSubtree(sleeperLampsGroup, 'lamp', 'Cabin Lights')
  interior.add(sleeperLampsGroup)

  // 2. Ambient Cove: Nightjet Mini Cabin glowing black digital touch panels (`06-nightjet-minicabin-blue-inside.jpg`)
  //    + compartment wall cove dimmer strips!
  const sleeperAmbientGroup = new THREE.Group()
  sleeperAmbientGroup.name = 'SleeperAmbientCovePanels'
  for (const mz of pods) {
    for (const ceilY of [1.088, 2.100]) {
      const touchFace = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.115, 0.032), palette.matteSlate)
      touchFace.position.set(-1.18, ceilY - 0.086, mz + 0.282)
      const touchGlowA = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.024, 0.014), palette.cabConsoleGlow)
      touchGlowA.position.set(-1.22, ceilY - 0.086, mz + 0.264)
      const touchGlowB = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.024, 0.014), palette.coveLedWarm)
      touchGlowB.position.set(-1.18, ceilY - 0.086, mz + 0.264)
      const touchGlowC = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.024, 0.014), palette.cabConsoleGlow)
      touchGlowC.position.set(-1.14, ceilY - 0.086, mz + 0.264)
      sleeperAmbientGroup.add(touchFace, touchGlowA, touchGlowB, touchGlowC)
    }
  }
  for (const bz of berthBays) {
    const compDim = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.094, 0.105), palette.matteSlate)
    compDim.position.set(-1.31, 0.90, bz + 0.72)
    const compBar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.018, 0.066), palette.coveLedWarm)
    compBar.position.set(-1.302, 0.908, bz + 0.72)
    sleeperAmbientGroup.add(compDim, compBar)
  }
  mergeStaticMeshesByMaterial(sleeperAmbientGroup)
  tagInteractiveSubtree(sleeperAmbientGroup, 'stove', 'Ambient Cove Panel')
  interior.add(sleeperAmbientGroup)

  // 3. Window Shades: physical top roller blind cassettes + animated privacy blinds on Compartment & Mini Cabin windows!
  const sleeperShadeCassettes = new THREE.Group()
  sleeperShadeCassettes.name = 'SleeperShadeCassettes'
  for (const bz of duplex ? [] : berthBays) {
    const cas = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.044, 1.12), palette.brass)
    cas.position.set(-1.32, 1.382, bz)
    sleeperShadeCassettes.add(cas)

    const blindPivot = new THREE.Group()
    blindPivot.name = `SleeperCompBlind_${bz}`
    blindPivot.position.set(-1.335, 1.365, bz)
    const blindMesh = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.64, 1.06), palette.linenCream)
    blindMesh.position.y = -0.32
    blindPivot.add(blindMesh)
    tagInteractiveSubtree(blindPivot, 'curtain', 'Window Shade')
    blindPivot.scale.set(1, 0.04, 1)
    interior.add(blindPivot)
    curtainPanels.push({
      mesh: blindPivot,
      openX: 0,
      closedX: 0,
      openScaleZ: 0.04,
      closedScaleZ: 0.96,
      topDown: true
    })
  }
  for (const mz of pods) {
    for (const winTop of [0.98, 1.96]) {
      const cas = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.042, 0.48), palette.brass)
      cas.position.set(-1.315, winTop + 0.016, mz - 0.14)
      sleeperShadeCassettes.add(cas)

      const podBlindPivot = new THREE.Group()
      podBlindPivot.name = `SleeperPodBlind_${mz}_${winTop}`
      podBlindPivot.position.set(-1.325, winTop, mz - 0.14)
      const podBlind = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.47, 0.43), palette.linenCream)
      podBlind.position.y = -0.235
      podBlindPivot.add(podBlind)
      tagInteractiveSubtree(podBlindPivot, 'curtain', 'Window Shade')
      podBlindPivot.scale.set(1, 0.04, 1)
      interior.add(podBlindPivot)
      curtainPanels.push({
        mesh: podBlindPivot,
        openX: 0,
        closedX: 0,
        openScaleZ: 0.04,
        closedScaleZ: 0.96,
        topDown: true
      })
    }
  }
  mergeStaticMeshesByMaterial(sleeperShadeCassettes)
  tagInteractiveSubtree(sleeperShadeCassettes, 'curtain', 'Window Shade')
  interior.add(sleeperShadeCassettes)

  disableSubtreeShadowCasting(interior)

  // Clickable in-berth / in-pod / corridor viewpoint triggers (0 draw calls: material.visible = false)
  addSeatClickTrigger(interior, 0, [1.60, 0.72, 0.70], [-0.42, 0.50, 0.71], 'Compartment Lower Berth')
  addSeatClickTrigger(interior, 1, [1.60, 0.68, 0.70], [-0.42, 1.46, 0.71], 'Compartment Upper Berth')
  if (compartments) {
    addSeatClickTrigger(interior, 2, [1.60, .46, .64], [-.42, six ? 1.03 : .50, -.71],
      six ? 'Middle Berth' : 'Opposite Berth')
  } else {
    addSeatClickTrigger(interior, 2, [1.68, 0.84, 1.32], [-0.42, 1.56, 6.24], 'Mini Cabin Pod')
  }
  addSeatClickTrigger(interior, 3, [0.76, 1.60, 2.20], [0.96, 0.90, 4.40], 'Sleeper Corridor')
  root.add(interior)

  const builtProps = buildCarriageCabinProps('sleeper', palette, assets, resolvedSockets)
  disableSubtreeShadowCasting(builtProps.root)
  root.add(builtProps.root)

  // Strictly floor-cleared warm interior PointLights (y - distance >= +0.10m > 0 -> ZERO under-train leak!)
  const sleepLightA = new THREE.PointLight(0xffe0b4, 2.6, 2.38, 1.7)
  sleepLightA.position.set(-0.22, 2.48, 0.0)
  const sleepLightB = new THREE.PointLight(0xffe0b4, 2.5, 2.38, 1.7)
  sleepLightB.position.set(-0.22, 2.48, 6.24)
  // Nightjet indirect cove fill light modulated cleanly by the Mini Cabin & compartment Ambient Cove panels
  const sleepCoveLight = new THREE.PointLight(0xa4c6ff, 1.45, 2.08, 1.8)
  sleepCoveLight.position.set(-0.26, 2.44, 6.20)
  root.add(sleepLightA, sleepLightB, sleepCoveLight)

  // The WY solid sliding leaf projects farther into the bay than the glass
  // Nightjet partition. Sit back on the berth so a reverse look clears it.
  const berthEyeX = berthModel === 'cr200j-wy' ? -.14 : .06
  const sleeperSeats: readonly CarriageSeatPose[] = [
    {
      id: 'sleeper-compartment-lower',
      label: 'Compartment Lower Berth',
      side: 'right',
      // Centered inside Hero Private Compartment (`z = 0.0`, generous 42cm clearance from corridor glass/curtain for full 360° look-around!)
      eye: new THREE.Vector3(berthEyeX, CARRIAGE_FLOOR_Y + (six ? .82 : 1.12), -0.04),
      look: new THREE.Vector3(-2.60, CARRIAGE_FLOOR_Y + 1.04, 0.01),
      maxYawDeg: 180,
      maxPitchDeg: 55
    },
    {
      id: 'sleeper-compartment-upper',
      label: 'Compartment Upper Berth',
      side: 'right',
      // Reclining in the `-Z` upper berth (`z = -0.26`) with clean 360° clearance from the berth frame and corridor glass partition
      eye: new THREE.Vector3(berthEyeX, CARRIAGE_FLOOR_Y + (six ? 1.84 : 1.68), -0.26),
      look: new THREE.Vector3(-1.60, CARRIAGE_FLOOR_Y + 1.56, 0.16),
      maxYawDeg: 180,
      maxPitchDeg: 55
    },
    compartments ? {
      id: six ? 'middle-berth' : 'opposite-berth',
      label: six ? 'Middle Berth' : 'Opposite Berth',
      side: 'right',
      eye: new THREE.Vector3(-.10, CARRIAGE_FLOOR_Y + (six ? 1.25 : .99), -.19),
      look: new THREE.Vector3(-2, CARRIAGE_FLOOR_Y + 1.03, .31),
      maxYawDeg: 180, maxPitchDeg: 55
    } : {
      id: 'sleeper-mini-cabin',
      label: 'Mini Cabin Pod',
      side: 'right',
      // Cozy inside enclosed Upper Solo Mini Cabin #14 (`bz = +6.60`, pod `z = 5.58..6.90`) looking lengthwise toward
      // the small vertical rounded-rectangle private capsule window (`0.44m x 0.48m` at `z = 6.46, y = 1.48..1.96`),
      // framing the red emergency hammer above window, black illuminated digital panel on upper left, perforated alpine
      // mountain-peak right wall, continuous ceiling LED strip, red blanket & folding breakfast tray (`06` & `08-inside`)!
      eye: new THREE.Vector3(0.36, CARRIAGE_FLOOR_Y + 1.64, 6.24),
      look: new THREE.Vector3(-2.40, CARRIAGE_FLOOR_Y + 1.63, 6.32),
      maxYawDeg: 66,
      maxPitchDeg: 18
    },
    {
      id: 'sleeper-corridor',
      label: 'Sleeper Corridor',
      side: 'left',
      // Standing beside the brushed-aluminum corridor window handrail (`z = +7.00`, clear of pod cheek and wall!) looking cleanly
      // down the Nightjet corridor past the stacked Mini Cabin portals (`#13`/`#14`), rounded matte-grey entry collars,
      // glossy black RFID readers, 3 staggered black-tread pull-out steps & shoe/luggage lockers, glass partitions & windows (`07`)!
      eye: new THREE.Vector3(0.90, CARRIAGE_FLOOR_Y + 1.42, 7.00),
      look: new THREE.Vector3(-0.16, CARRIAGE_FLOOR_Y + 0.96, 2.00),
      maxYawDeg: 82,
      maxPitchDeg: 22
    }
  ]

  return {
    role,
    name: root.name,
    root,
    usingBlenderAssets: usingBlender,
    wheelPivots,
    cutawayNodes,
    cutawayUniforms,
    curtainPanels,
    berthCurtainPanels,
    compartmentDoors,
    slidingDoors,
    mountedProps: builtProps.props,
    interiorGroup: interior,
    propsRoot: builtProps.root,
    nightShell,
    interiorOnlyMeshes: collectInteriorOnlyMeshes(shellRoot),
    exteriorBogieNodes,
    exteriorRoofNodes: [],
    interiorLights: [sleepLightA, sleepLightB],
    stoveLight: sleepCoveLight,
    headlightCones: [],
    headlightSpot: null,
    windowPose: {
      eye: sleeperSeats[0].eye.clone(),
      look: sleeperSeats[0].look.clone()
    },
    seatPoses: sleeperSeats,
    cabinCenter: new THREE.Vector3(0, CARRIAGE_FLOOR_Y + 1.05, 1.1)
  }
}

/**
 * Fictional overnight option. Fit the donor's 2.14 m compartments on the
 * upper deck and share the first class reading room below. Keep all doors,
 * lamps, table sockets and hit targets in the same space as their fittings.
 * Called before the car and its cameras receive their rail-relative offset.
 */
export function fitTgvNightDecks(car: BuiltCarriage, lounge: BuiltCarriage): void {
  const readingRoom = lounge.interiorGroup?.getObjectByName('LowerSaloon')
  if (!readingRoom || !car.interiorGroup || !car.propsRoot) return
  const fit = 1.81 / 2.15
  const above = car.interiorGroup
  const decks = new THREE.Group()
  decks.position.y = CARRIAGE_FLOOR_Y
  above.position.y = 0
  above.scale.y = car.propsRoot.scale.y = fit
  decks.add(above, readingRoom.clone())
  car.root.add(decks)
  car.interiorGroup = decks
  const compress = (y: number) => CARRIAGE_FLOOR_Y + (y - CARRIAGE_FLOOR_Y) * fit
  for (const pose of [car.windowPose, ...car.seatPoses]) {
    pose.eye.y = compress(pose.eye.y)
    pose.look.y = compress(pose.look.y)
  }
  for (const light of [...car.interiorLights, car.stoveLight]) {
    if (light) light.position.y = compress(light.position.y)
  }
  const first = car.seatPoses.length
  const lower = lounge.seatPoses.slice(LOUNGE_SEATS.length).map((seat, index) => {
    const { x, facingZ } = LOUNGE_SEATS[index]
    addSeatClickTrigger(decks, first + index, [.4, .7, .42], [x, .7 - TGV_DECK_GAP_M, -.82 * facingZ], seat.label)
    return { ...seat, id: car.role + '-' + seat.id, eye: seat.eye.clone(), look: seat.look.clone() }
  })
  car.seatPoses = [...car.seatPoses, ...lower]
  addSeatClickTrigger(decks, first, [.78, .8, 1.03], [-.95, .42, 6.43], lower[0].label)
  addSeatClickTrigger(decks, 0, [.78, .8, 1.03], [-.95, .42 - TGV_DECK_GAP_M, 6.43], car.seatPoses[0].label)
}

/**
 * 3a-ii. Car 05 — Deluxe Suite (Private En-Suite Soft Sleeper, `deluxe`)
 * Backed by `coach-deluxe.glb` + 3x `sleeper-deluxe.glb` (`z = -5, 0, +5`) with brushed-silver
 * sliding corridor doors, full-height airy ceiling, wide hotel soft bed, panoramic window lounge,
 * curved frosted-glass private en-suite shower/vanity alcove, and 3 unobstructed viewpoints.
 */
export function buildDeluxeSuiteCar(
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null
): BuiltCarriage {
  if ('bayModel' in palette.spec.assetPack) return buildNightEmuCar('deluxe', palette, assets, palette.spec.assetPack.bayModel)
  const root = new THREE.Group()
  const duplex = palette.cabin === 'duplex'
  root.name = getCarInteriorSpec('deluxe', palette.modelId).title
  const wheelPivots: THREE.Object3D[] = []
  const curtainPanels: BuiltCarriage['curtainPanels'] = []
  const berthCurtainPanels: BerthCurtainPanel[] = []
  const compartmentDoors: CompartmentSlidingDoor[] = []
  const slidingDoors: SlidingDoorPanel[] = []
  const cutawayUniforms: CutawayPartUniforms = {
    roof: uniform(1.0),
    wallLeft: uniform(1.0),
    wallRight: uniform(1.0)
  }

  const { shellRoot, nightShell, cutawayNodes, shellSockets, usingBlender, exteriorBogieNodes } = mountCoachShellFromGlb(
    'coach-deluxe',
    assets,
    palette,
    cutawayUniforms,
    wheelPivots,
    curtainPanels,
    slidingDoors,
    { skipCurtains: !duplex, upper: duplex }
  )
  root.add(shellRoot)
  if (nightShell) root.add(nightShell.exterior)
  const resolvedSockets = new Map<string, ResolvedSocketTransform>(shellSockets)

  const interior = new THREE.Group()
  interior.name = 'DeluxeSuiteInterior'
  interior.position.y = CARRIAGE_FLOOR_Y
  const staticFurniture = new THREE.Group()
  staticFurniture.name = 'DeluxeStaticFurniture'
  interior.add(staticFurniture)

  // Clean corridor carpet runner along `-X` outside the private suites (`x = -1.00`)
  const corrRunner = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.012, duplex ? 12.8 : 15.2), palette.oakFloor)
  corrRunner.position.set(-1.00, 0.006, duplex ? -1.2 : 0)
  staticFurniture.add(corrRunner)

  const SUITE_CENTERS = [-5.0, 0.0, 5.0] as const
  const lampsGroup = new THREE.Group()
  lampsGroup.name = 'DeluxeInteractiveLamps'
  const ambientGroup = new THREE.Group()
  ambientGroup.name = 'DeluxeAmbientPanels'
  const shadeWallHost = cutawayNodes.wallLeft ?? interior
  const shadeCasMat = createCutawayStandardMaterial(
    { color: '#c8d0d8', roughness: 0.34, metalness: 0.72 },
    cutawayUniforms.wallLeft
  )
  const shadeBlindMat = createCutawayStandardMaterial(
    { color: '#e4e8ed', roughness: 0.84, metalness: 0.0, side: THREE.DoubleSide },
    cutawayUniforms.wallLeft
  )
  const shadeCassettes = new THREE.Group()
  shadeCassettes.name = 'DeluxeShadeCassettes'
  const wallBlindsPivot = new THREE.Group()
  wallBlindsPivot.name = 'DeluxeRollerBlinds'
  wallBlindsPivot.position.set(1.34, CARRIAGE_FLOOR_Y + 1.76, 0)

  const suiteCurtainRails = new THREE.Group()
  suiteCurtainRails.name = 'DeluxeBerthCurtainRails'
  const suiteCurtainGeom = createCorridorCurtainGeometry(0.94, 1.90, -1, 10, 0.016)
  const suiteCurtainMat = palette.sleeperPrivacyLinen

  for (const sc of SUITE_CENTERS) {
    const suite = cloneInteriorGlb(assets, 'sleeper-deluxe', palette, { upholsteryVariant: 'primary' })
    suite.position.set(0, 0, sc)
    suite.updateMatrixWorld(true)

    // Resolve authoritative Blender surface & corridor-rail sockets directly from `sleeper-deluxe.glb`!
    const suiteCurtainSocket = resolveGlbSocketInInteriorSpace(suite, CORRIDOR_CURTAIN_SOCKET_NAME, 0)
    const suiteLampSocket = resolveGlbSocketInInteriorSpace(suite, TABLE_LAMP_SOCKET_NAME, 0)
    if (sc === 0.0) {
      for (const sName of [
        'socket_tea_service',
        'socket_journal',
        'socket_lantern',
        'socket_fern',
        'socket_throw',
        'socket_speaker'
      ]) {
        const s = resolveGlbSocketInInteriorSpace(suite, sName, 0)
        if (s) resolvedSockets.set(sName, s)
      }
    } else if (sc === 5.0) {
      const s = resolveGlbSocketInInteriorSpace(suite, 'socket_laptop', 0)
      if (s) resolvedSockets.set('socket_laptop', s)
    }

    // Extract bi-parting brushed-silver corridor sliding door leaves (`comp_door_leaf_a` / `comp_door_leaf_b`) from `sleeper-deluxe.glb`!
    const leafAGroup = new THREE.Group()
    leafAGroup.name = `DeluxeSlidingDoorA_${sc}`
    leafAGroup.position.set(0, 0, sc)
    const leafBGroup = new THREE.Group()
    leafBGroup.name = `DeluxeSlidingDoorB_${sc}`
    leafBGroup.position.set(0, 0, sc)
    suite.updateMatrixWorld(true)
    leafAGroup.updateMatrixWorld(true)
    leafBGroup.updateMatrixWorld(true)
    const glbLeafA = suite.getObjectByName('comp_door_leaf_a')
    const glbLeafB = suite.getObjectByName('comp_door_leaf_b')
    if (glbLeafA) {
      leafAGroup.attach(glbLeafA)
    } else {
      const fbA = new THREE.Mesh(new THREE.BoxGeometry(0.036, 1.94, 0.42), palette.nightjetCollarGrey)
      fbA.position.set(-0.585, 0.985, 0.28)
      leafAGroup.add(fbA)
    }
    if (glbLeafB) {
      leafBGroup.attach(glbLeafB)
    } else {
      const fbB = new THREE.Mesh(new THREE.BoxGeometry(0.036, 1.94, 0.42), palette.nightjetCollarGrey)
      fbB.position.set(-0.585, 0.985, 0.72)
      leafBGroup.add(fbB)
    }
    mergeStaticMeshesByMaterial(leafAGroup)
    mergeStaticMeshesByMaterial(leafBGroup)
    tagInteractiveSubtree(leafAGroup, 'compartmentDoor', 'Suite Sliding Door')
    tagInteractiveSubtree(leafBGroup, 'compartmentDoor', 'Suite Sliding Door')
    interior.add(leafAGroup, leafBGroup)
    compartmentDoors.push({
      leaves: [
        { group: leafAGroup, baseX: 0, baseZ: sc, kickX: -0.056, slideZ: -0.36 },
        { group: leafBGroup, baseX: 0, baseZ: sc, kickX: -0.056, slideZ: 0.38 }
      ]
    })

    // Suite Privacy Curtain mounted cleanly along the `-X` corridor-side sliding door rail (`socket_corridor_curtain`)
    // so the sightline between Bed <-> Lounge Armchair <-> Panoramic Window stays 100% open across all 360°!
    const suiteCurtainX = suiteCurtainSocket ? suiteCurtainSocket.pos[0] : -0.52
    const suiteCurtainY = suiteCurtainSocket ? suiteCurtainSocket.pos[1] : 1.965
    const suiteCurtainZ = suiteCurtainSocket ? suiteCurtainSocket.pos[2] : sc + 0.96

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.018, 0.98), palette.brass)
    rail.position.set(suiteCurtainX, suiteCurtainY + 0.010, sc + 0.50)
    suiteCurtainRails.add(rail)

    const drape = new THREE.Mesh(suiteCurtainGeom, suiteCurtainMat)
    drape.name = `DeluxeCorridorCurtain_${sc}`
    drape.position.set(suiteCurtainX, suiteCurtainY, suiteCurtainZ)
    drape.scale.set(1.22, 1, 0.14)
    drape.userData.socketSource = suiteCurtainSocket ? 'glb-socket' : 'fallback-spec'
    tagInteractiveSubtree(drape, 'berthCurtain', 'Suite Privacy Curtain')
    interior.add(drape)
    berthCurtainPanels.push({
      mesh: drape,
      slideAxis: 'z',
      openScaleZ: 0.14,
      closedScaleZ: 0.98,
      openPleatScaleX: 1.22,
      closedPleatScaleX: 0.88
    })

    staticFurniture.add(suite)

    // Diegetic clickable warm architectural table lamp flush on cantilevered window bistro table (`socket_table_lamp`)
    const lamp = cloneInteriorGlb(assets, 'table-lamp', palette, { interactiveKind: 'lamp' })
    if (suiteLampSocket) {
      lamp.position.set(suiteLampSocket.pos[0], suiteLampSocket.pos[1], suiteLampSocket.pos[2])
      lamp.rotation.y = suiteLampSocket.rotY
      lamp.scale.setScalar(suiteLampSocket.scale)
    } else {
      lamp.position.set(1.16, 0.720, sc + 0.96)
      lamp.scale.setScalar(0.84)
    }
    lampsGroup.add(lamp)

    // Bedside light switch plate beside headboard (`-X` partition)
    const swPlate = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.088), palette.brass)
    swPlate.position.set(-0.52, 1.06, sc - 1.14)
    lampsGroup.add(swPlate)

    // Diegetic clickable backlit service & climate cove panel on the brushed-metal service tower
    const cliPanel = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.12, 0.34), palette.matteSlate)
    cliPanel.position.set(-0.342, 0.96, sc - 0.23)
    const cliLed = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.24), palette.coveLedWarm)
    cliLed.position.set(-0.338, 0.96, sc - 0.23)
    ambientGroup.add(cliPanel, cliLed)

    // Top-down motorized roller shades mounted on `wallLeft` so they fade cleanly during Cabin cutaway!
    if (duplex) continue // Shades for both decks follow the actual pane openings.
    for (const [dz, ww] of [
      [-1.35, 1.88],
      [0.72, 1.62]
    ] as const) {
      const cas = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.044, ww + 0.04), shadeCasMat)
      cas.position.set(1.33, CARRIAGE_FLOOR_Y + 1.775, sc + dz)
      shadeCassettes.add(cas)

      const blind = new THREE.Mesh(new THREE.BoxGeometry(0.012, 1.02, ww - 0.02), shadeBlindMat)
      blind.position.set(0, -0.51, sc + dz)
      wallBlindsPivot.add(blind)
    }
  }
  if (!duplex) {
    mergeStaticMeshesByMaterial(wallBlindsPivot)
    tagInteractiveSubtree(wallBlindsPivot, 'curtain', 'Suite Window Shade')
    wallBlindsPivot.scale.set(1, 0.04, 1)
    disableSubtreeShadowCasting(wallBlindsPivot)
    shadeWallHost.add(wallBlindsPivot)
    curtainPanels.push({ mesh: wallBlindsPivot, openX: 0, closedX: 0, openScaleZ: 0.04, closedScaleZ: 0.96, topDown: true })
  }

  // Hero Suite 2 (`z = 0.0`) clickable carafe & mug vignette flush on the cantilevered white bistro table
  const deluxeTeaSpec = resolveTeaServiceTransform('deluxe', resolvedSockets)
  const tea = cloneInteriorGlb(assets, 'tea-service', palette, { interactiveKind: 'tea' })
  tea.name = 'InteractiveTeaService'
  tea.position.set(deluxeTeaSpec.pos[0], deluxeTeaSpec.pos[1], deluxeTeaSpec.pos[2])
  tea.rotation.y = deluxeTeaSpec.rotY
  tea.scale.setScalar(deluxeTeaSpec.scale)
  tea.userData.socketSource = deluxeTeaSpec.fromGlbSocket ? 'glb-socket' : 'fallback-spec'
  consolidateUntexturedStaticMeshes(tea, { preserveMaterials: new Set([palette.brass]) })
  mergeStaticMeshesByMaterial(tea)
  tagInteractiveSubtree(tea, 'tea', 'Suite Tea Service')
  const steam = buildTeaSteam(palette, 0.16, 0.30)
  steam.position.set(-0.06, 0.24, -0.06)
  steam.rotation.y = Math.PI * 0.44
  tea.add(steam)
  interior.add(tea)

  consolidateUntexturedStaticMeshes(staticFurniture, {
    preserveMaterials: new Set<THREE.Material>([
      palette.walnut,
      palette.oakFloor,
      palette.rugNordic,
      palette.velvetTerracotta,
      palette.headrestAccent,
      palette.acousticPanel,
      palette.brass,
      palette.creamCeiling,
      palette.frostedGlass,
      palette.clearPartitionGlass,
      palette.nordicDuvet,
      palette.charcoalWool,
      palette.bistroTableWhite,
      palette.bistroBenchAnthracite,
      palette.nightjetCollarGrey,
      palette.espressoChrome
    ])
  })
  mergeStaticMeshesByMaterial(staticFurniture)
  consolidateUntexturedStaticMeshes(lampsGroup, { preserveMaterials: new Set([palette.brass, palette.lampShadeWarm, palette.lampFilament]) })
  mergeStaticMeshesByMaterial(lampsGroup)
  tagInteractiveSubtree(lampsGroup, 'lamp', 'Suite Lamps')
  mergeStaticMeshesByMaterial(ambientGroup)
  tagInteractiveSubtree(ambientGroup, 'stove', 'Suite Climate & Cove')
  mergeStaticMeshesByMaterial(shadeCassettes)
  tagInteractiveSubtree(shadeCassettes, 'curtain', 'Suite Window Shade')
  disableSubtreeShadowCasting(shadeCassettes)
  shadeWallHost.add(shadeCassettes)
  mergeStaticMeshesByMaterial(suiteCurtainRails)
  tagInteractiveSubtree(suiteCurtainRails, 'berthCurtain', 'Berth Privacy Curtain')
  interior.add(suiteCurtainRails)
  interior.add(lampsGroup, ambientGroup)

  disableSubtreeShadowCasting(interior)
  addSeatClickTrigger(interior, 0, [1.20, 0.86, 2.02], [0.02, 0.52, -1.45], 'Suite Window Bed')
  addSeatClickTrigger(interior, 1, [0.72, 0.96, 0.72], [0.86, 0.52, 0.10], 'Suite Lounge Armchair')
  addSeatClickTrigger(interior, 2, [0.90, 1.50, 0.90], [0.05, 0.95, 1.65], 'Suite Corridor & Alcove')
  root.add(interior)

  const builtProps = buildCarriageCabinProps('deluxe', palette, assets, resolvedSockets)
  disableSubtreeShadowCasting(builtProps.root)
  root.add(builtProps.root)

  // Strictly floor-cleared warm practical interior PointLights (`y - distance >= 0.85m` -> ZERO under-chassis/rail ballast leak!)
  const dlxLightA = new THREE.PointLight(0xffd8a4, 2.5, 1.72, 1.7)
  dlxLightA.position.set(0.30, 2.68, -1.20)
  const dlxLightB = new THREE.PointLight(0xffd292, 2.6, 1.72, 1.7)
  dlxLightB.position.set(0.46, 2.68, 0.76)
  const dlxCoveLight = new THREE.PointLight(0xffbe74, 1.65, 1.65, 1.8)
  dlxCoveLight.position.set(0.24, 2.62, 1.82)
  root.add(dlxLightA, dlxLightB, dlxCoveLight)

  const deluxeSeats: readonly CarriageSeatPose[] = [
    {
      id: 'deluxe-window-bed',
      label: 'Suite Window Bed',
      side: 'left',
      // Centered comfortably on the wide hotel soft bed (`x = +0.06, z = -1.52`) so 0° frames the panoramic
      // window + duvet + Merino Throw while 180° lookback maintains >= 0.65m clearance from the fluted headboard!
      eye: new THREE.Vector3(0.06, CARRIAGE_FLOOR_Y + 1.04, -1.52),
      look: new THREE.Vector3(1.85, CARRIAGE_FLOOR_Y + 0.80, -0.34),
      maxYawDeg: 80,
      maxPitchDeg: 22
    },
    {
      id: 'deluxe-lounge-armchair',
      label: 'Suite Lounge Armchair',
      side: 'left',
      eye: new THREE.Vector3(0.64, CARRIAGE_FLOOR_Y + 1.18, 0.02),
      look: new THREE.Vector3(1.75, CARRIAGE_FLOOR_Y + 0.92, 1.55),
      maxYawDeg: 80,
      maxPitchDeg: 22
    },
    {
      id: 'deluxe-corridor-alcove',
      label: 'Suite Corridor & Alcove',
      side: 'left',
      eye: new THREE.Vector3(0.22, CARRIAGE_FLOOR_Y + 1.36, -1.78),
      look: new THREE.Vector3(-0.18, CARRIAGE_FLOOR_Y + 1.02, 1.55),
      maxYawDeg: 82,
      maxPitchDeg: 22
    }
  ]

  return {
    role: 'deluxe',
    name: root.name,
    root,
    usingBlenderAssets: usingBlender,
    wheelPivots,
    cutawayNodes,
    cutawayUniforms,
    curtainPanels,
    berthCurtainPanels,
    compartmentDoors,
    slidingDoors,
    mountedProps: builtProps.props,
    interiorGroup: interior,
    propsRoot: builtProps.root,
    nightShell,
    interiorOnlyMeshes: collectInteriorOnlyMeshes(shellRoot),
    exteriorBogieNodes,
    exteriorRoofNodes: [],
    interiorLights: [dlxLightA, dlxLightB],
    stoveLight: dlxCoveLight,
    headlightCones: [],
    headlightSpot: null,
    windowPose: {
      eye: deluxeSeats[0].eye.clone(),
      look: deluxeSeats[0].look.clone()
    },
    seatPoses: deluxeSeats,
    cabinCenter: new THREE.Vector3(0.25, CARRIAGE_FLOOR_Y + 1.05, 0.0)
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

/** Forward SBB restaurant bulkhead (`z = +7.72`, matching `04-giruno-restaurant-context.jpg`). */
function buildGirunoRestaurantBulkhead(palette: TrainMaterialPalette, staticFurniture: THREE.Group, interior: THREE.Group, title: string): SbbPidDisplay {
  const bhZ = END_WALL_Z
  // Matte-white architectural bulkhead panels flanking the aisle doorway (0.92 m wide)
  const ax = BISTRO_AISLE_X
  const leftW = 0.92 - ax
  const leftX = 0.92 + ax / 2
  const rightW = 0.92 + ax
  const rightX = -0.92 + ax / 2
  const bhLeft = new THREE.Mesh(new THREE.BoxGeometry(leftW, 2.12, 0.06), palette.walnut)
  bhLeft.position.set(leftX, 1.06, bhZ)
  const bhRight = new THREE.Mesh(new THREE.BoxGeometry(rightW, 2.12, 0.06), palette.walnut)
  bhRight.position.set(rightX, 1.06, bhZ)
  const bhHeader = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.22, 0.06), palette.walnut)
  bhHeader.position.set(ax, 2.02, bhZ)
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
  shieldMesh.position.set(leftX, 1.44, bhZ - 0.048)
  // Crisp Pure-White Swiss Cross centered proud on the red shield
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.068, 0.012), palette.swissWhite)
  crossH.position.set(leftX, 1.45, bhZ - 0.052)
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.22, 0.012), palette.swissWhite)
  crossV.position.set(leftX, 1.45, bhZ - 0.052)
  staticFurniture.add(shieldMesh, crossH, crossV)

  // SBB Cobalt-Blue Directional Wayfinding Strip across top of both bulkhead panels (`↑ 2 WC 🍴`)
  const sbbSignBlueMat = new THREE.MeshStandardNodeMaterial({
    color: '#173e8c',
    roughness: 0.36,
    metalness: 0.06
  })
  const signStripL = new THREE.Mesh(new THREE.BoxGeometry(leftW - 0.06, 0.068, 0.020), sbbSignBlueMat)
  signStripL.position.set(leftX, 1.72, bhZ - 0.036)
  const signStripR = new THREE.Mesh(new THREE.BoxGeometry(rightW - 0.06, 0.068, 0.020), sbbSignBlueMat)
  signStripR.position.set(rightX, 1.72, bhZ - 0.036)
  staticFurniture.add(signStripL, signStripR)

  // DOUBLE GLASS AUTOMATIC CORRIDOR DOORS over the aisle (`04-giruno-restaurant-context.jpg`!)
  // Brushed-aluminum outer portal frame + twin door leaves + vertical black center rubber gasket + frosted privacy mid-band!
  const doorHeaderSensor = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.08, 0.05), palette.bodySlateDark)
  doorHeaderSensor.position.set(ax, 1.94, bhZ - 0.02)
  const doorGasketCenter = new THREE.Mesh(new THREE.BoxGeometry(0.022, 1.88, 0.036), palette.bodySlateDark)
  doorGasketCenter.position.set(ax, 0.94, bhZ - 0.01)
  staticFurniture.add(doorHeaderSensor, doorGasketCenter)
  for (const sx of [-1, 1] as const) {
    const stileOuter = new THREE.Mesh(new THREE.BoxGeometry(0.038, 1.90, 0.042), palette.espressoChrome)
    stileOuter.position.set(ax + sx * 0.44, 0.95, bhZ - 0.01)
    const stileInner = new THREE.Mesh(new THREE.BoxGeometry(0.024, 1.88, 0.034), palette.espressoChrome)
    stileInner.position.set(ax + sx * 0.024, 0.94, bhZ - 0.01)
    const railBot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.034), palette.espressoChrome)
    railBot.position.set(ax + sx * 0.23, 0.045, bhZ - 0.01)
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.034), palette.espressoChrome)
    railTop.position.set(ax + sx * 0.23, 1.87, bhZ - 0.01)
    const pullHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.010, 0.52, 8), palette.espressoChrome)
    pullHandle.position.set(ax + sx * 0.14, 1.06, bhZ - 0.048)
    const pullStandoffA = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.042), palette.espressoChrome)
    pullStandoffA.position.set(ax + sx * 0.14, 0.84, bhZ - 0.026)
    const pullStandoffB = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.042), palette.espressoChrome)
    pullStandoffB.position.set(ax + sx * 0.14, 1.28, bhZ - 0.026)
    staticFurniture.add(stileOuter, stileInner, railBot, railTop, pullHandle, pullStandoffA, pullStandoffB)
  }
  const doorGlassGroup = new THREE.Group()
  doorGlassGroup.name = 'RestaurantBulkheadGlass'
  const doorGlassClear = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.80, 0.014), palette.clearPartitionGlass)
  doorGlassClear.position.set(ax, 0.95, bhZ - 0.01)
  const doorFrostMid = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 0.018), palette.frostedGlass)
  doorFrostMid.position.set(ax, 1.08, bhZ - 0.015)
  doorGlassGroup.add(doorGlassClear, doorFrostMid)
  mergeStaticMeshesByMaterial(doorGlassGroup)
  interior.add(doorGlassGroup)

  // LIVE SBB BLUE/WHITE OVERHEAD PID ROUTE SCREEN on Right Bulkhead (`-X`, `04-giruno-restaurant-context.jpg`!)
  const pidDisplay = new SbbPidDisplay(palette.bodySlateDark, palette.brass, title)
  pidDisplay.group.position.set(-0.82, 1.94, bhZ - 0.06)
  pidDisplay.group.scale.set(0.92, 0.92, 1.0)
  interior.add(pidDisplay.group)
  return pidDisplay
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
  if ('bayModel' in palette.spec.assetPack) return buildNightEmuCar('bistro', palette, assets, palette.spec.assetPack.bayModel)
  const root = new THREE.Group()
  root.name = getCarInteriorSpec('bistro', palette.modelId).title
  const wheelPivots: THREE.Object3D[] = []
  const curtainPanels: BuiltCarriage['curtainPanels'] = []
  const slidingDoors: SlidingDoorPanel[] = []
  const cutawayUniforms: CutawayPartUniforms = {
    roof: uniform(1.0),
    wallLeft: uniform(1.0),
    wallRight: uniform(1.0)
  }

  const { shellRoot, cutawayNodes, shellSockets, usingBlender, exteriorBogieNodes } = mountCoachShellFromGlb(
    'coach-cafe',
    assets,
    palette,
    cutawayUniforms,
    wheelPivots,
    curtainPanels,
    slidingDoors,
    { upper: true }
  )
  root.add(shellRoot)
  const resolvedSockets = new Map<string, ResolvedSocketTransform>(shellSockets)

  // Mount crisp SBB Signal Red `Restaurant` exterior lettering directly onto cutaway walls (`03-giruno-restaurant-dining.jpg`)
  if (palette.swiss && cutawayNodes.wallLeft) {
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
  if (palette.swiss && cutawayNodes.wallRight) {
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
    if (!palette.swiss) return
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
    const round = palette.cabin === 'duplex' && bz !== 0
    const top = new THREE.Mesh(
      round ? new THREE.CylinderGeometry(.32, .32, .028, 32) : new THREE.BoxGeometry(widthX, 0.028, 0.68),
      palette.bistroTableGrey
    )
    top.position.set(cx, 0.736, bz)
    const rim = new THREE.Mesh(
      round ? new THREE.CylinderGeometry(.30, .30, .016, 32) : new THREE.BoxGeometry(widthX - 0.04, 0.016, 0.64),
      palette.matteSlate
    )
    rim.position.set(cx, 0.716, bz)
    // Single slim brushed-steel vertical aisle leg (`04-giruno-restaurant-context.jpg`)
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.019, 0.019, 0.72, 10),
      palette.espressoChrome
    )
    leg.position.set(round ? cx : legX, 0.36, bz)
    const foot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.046, 0.016, 10),
      palette.matteSlate
    )
    foot.position.set(round ? cx : legX, 0.008, bz)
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
  const counter = cloneInteriorGlb(assets, palette.spec.assetPack.counterModel, palette)
  counter.position.set(-0.96, 0, -5.50)
  const counterLanternSock = resolveGlbSocketInInteriorSpace(counter, 'socket_lantern', 0)
  if (counterLanternSock) {
    resolvedSockets.set('socket_lantern', counterLanternSock)
  }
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
  const DINING_BAYS = palette.swiss ? [-2.20, 0.00, 2.20, 4.40, 6.60] : [-2.20, 0, 2.20, 4.40]
  const diningSeat = palette.swiss ? 'bistro-bench' : palette.spec.assetPack.standardSeatModel
  const tub = palette.cabin === 'duplex' && cabinModule(assets, palette, 'inoui_booth')
  const diningChair = () => tub ? tub.clone() : cloneInteriorGlb(assets, diningSeat, palette)
  for (const bz of DINING_BAYS) {
    // LEFT (+X) 1-Person Dining Booth (`width = 0.72m`, x = +0.66 .. +1.38)
    const soloBenchA = diningChair()
    soloBenchA.position.set(1.02, 0, bz - 0.82)
    soloBenchA.rotation.y = 0
    const soloBenchB = diningChair()
    soloBenchB.position.set(1.02, 0, bz + 0.82)
    soloBenchB.rotation.y = Math.PI
    staticFurniture.add(soloBenchA, soloBenchB)

    // Trapezoidal brushed-aluminum aisle grab handles strictly on the aisle top corner (`x = +0.75`)!
    addTrapezoidGrabHandle(0.75, bz - 1.00)
    addTrapezoidGrabHandle(0.75, bz + 1.00)
    addRestaurantTable(1.05, bz, 0.64, 0.79)
    addSbbRestaurantSillLamp(1, bz)

    // RIGHT (-X) 2-Person Dining Booth (`width = 1.06m`, x = -1.38 .. -0.32)
    const dblBenchA = diningChair()
    dblBenchA.position.set(-0.85, 0, bz - 0.82)
    if (palette.swiss) dblBenchA.scale.x = 1.48
    dblBenchA.rotation.y = 0
    const dblBenchB = diningChair()
    dblBenchB.position.set(-0.85, 0, bz + 0.82)
    if (palette.swiss) dblBenchB.scale.x = 1.48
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
      const bistroTeaSpec = resolveTeaServiceTransform('bistro', resolvedSockets)
      const tea = cloneInteriorGlb(assets, 'tea-service', palette, { interactiveKind: 'tea' })
      tea.name = 'InteractiveTeaService'
      tea.position.set(bistroTeaSpec.pos[0], bistroTeaSpec.pos[1], bistroTeaSpec.pos[2])
      tea.rotation.y = bistroTeaSpec.rotY
      tea.scale.setScalar(bistroTeaSpec.scale)
      tea.userData.socketSource = bistroTeaSpec.fromGlbSocket ? 'glb-socket' : 'fallback-spec'
      consolidateUntexturedStaticMeshes(tea, { preserveMaterials: new Set([palette.brass]) })
      mergeStaticMeshesByMaterial(tea)
      tagInteractiveSubtree(tea, 'tea', 'Tea Service')
      const bistroSteam = buildTeaSteam(palette, 0.16, 0.30)
      bistroSteam.position.set(-0.06, 0.24, -0.06)
      bistroSteam.rotation.y = Math.PI * 0.44
      tea.add(bistroSteam)
      interior.add(tea)
    }
  }

  // Rear bulkhead architectural glass corridor door at `z = -8.78` so Espresso Bar view has a crisp finished vestibule door (zero black void!)
  const rearDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.88, 0.032), palette.walnut)
  rearDoorFrame.position.set(0, 0.95, -8.80)
  const rearDoorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.72, 0.022), palette.clearPartitionGlass)
  rearDoorGlass.position.set(0, 0.96, -8.78)
  const rearDoorMullion = new THREE.Mesh(new THREE.BoxGeometry(0.026, 1.82, 0.036), palette.espressoChrome)
  rearDoorMullion.position.set(0, 0.96, -8.77)
  staticFurniture.add(rearDoorFrame, rearDoorMullion)
  interior.add(rearDoorGlass)

  mountEndWalls(assets, palette, interior, [1], BISTRO_AISLE_X)
  const pidDisplay = palette.swiss
    ? buildGirunoRestaurantBulkhead(palette, staticFurniture, interior, root.name)
    : new CabinScreens(interior, palette.modelId)

  mergeStaticMeshesByMaterial(staticFurniture)
  mergeStaticMeshesByMaterial(lampsGroup)
  tagInteractiveSubtree(lampsGroup, 'lamp', 'Window Sill Lamp')

  // Diegetic physical 3D Gallery Lighting Strip & Cove Control Panels in Car 07 (`bistro`)
  const bistroAmbientGroup = new THREE.Group()
  bistroAmbientGroup.name = 'CafeAmbientCovePanels'
  for (const side of [-1, 1] as const) {
    for (const pz of [-1.1, 1.1, 3.3]) {
      const stripPlate = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.096, 0.11), palette.matteSlate)
      stripPlate.position.set(side * 1.345, 1.04, pz)
      const stripLed = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.020, 0.072), palette.coveLedWarm)
      stripLed.position.set(side * 1.336, 1.048, pz)
      bistroAmbientGroup.add(stripPlate, stripLed)
    }
  }
  // Forward bulkhead gallery lighting dimmer strip beside Swiss shield & Espresso Bar pillar dimmer
  const bhDimPlate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.10, 0.030), palette.matteSlate)
  const dimY = palette.cabin === 'duplex' ? 0.98 : 1.1
  bhDimPlate.position.set(0.72, dimY, endWallZ(palette) - 0.045)
  const bhDimLed = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.020, 0.036), palette.coveLedWarm)
  bhDimLed.position.set(0.72, dimY + 0.008, endWallZ(palette) - 0.052)
  const barDimPlate = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.10, 0.11), palette.matteSlate)
  barDimPlate.position.set(-1.26, 1.24, -4.05)
  const barDimLed = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.020, 0.072), palette.coveLedWarm)
  barDimLed.position.set(-1.252, 1.248, -4.05)
  bistroAmbientGroup.add(bhDimPlate, bhDimLed, barDimPlate, barDimLed)
  mergeStaticMeshesByMaterial(bistroAmbientGroup)
  tagInteractiveSubtree(bistroAmbientGroup, 'stove', 'Gallery Cove')
  interior.add(bistroAmbientGroup)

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
  addSeatClickTrigger(interior, 0, [0.76, 1.05, 0.76], [1.00, 0.52, -0.82], 'Window Dining Booth')
  addSeatClickTrigger(interior, 1, [0.80, 1.20, 2.40], [0.16, 0.65, -4.40], 'Espresso Bar')
  root.add(interior)

  const builtProps = buildCarriageCabinProps('bistro', palette, assets, resolvedSockets)
  disableSubtreeShadowCasting(builtProps.root)
  root.add(builtProps.root)

  // Strictly floor-cleared warm practical interior PointLights (`y - distance > 0`)
  const cafeLightA = new THREE.PointLight(0xffd292, 2.5, 2.34, 1.7)
  cafeLightA.position.set(0.18, 2.44, 2.4)
  const cafeLightB = new THREE.PointLight(0xffd292, 2.4, 2.34, 1.7)
  cafeLightB.position.set(-0.22, 2.44, -4.6)
  const cafeCoveLight = new THREE.PointLight(0xffbe74, 1.48, 2.08, 1.8)
  cafeCoveLight.position.set(0.10, 2.42, 0.6)
  root.add(cafeLightA, cafeLightB, cafeCoveLight)

  const bistroSeats: CarriageSeatPose[] = [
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

  if (palette.cabin === 'duplex' && usingBlender) {
    const eyeY = CARRIAGE_FLOOR_Y - TGV_DECK_GAP_M + 1.36
    bistroSeats.push({ id: 'bistro-checkout', label: 'Lower · Boutique', side: 'left',
      eye: new THREE.Vector3(-.02, eyeY, -3.30), look: new THREE.Vector3(.69, eyeY - .17, -5.63) })
    addSeatClickTrigger(interior, 2, [.78, .66, 1.42], [-.90, .34, -5.03], 'Lower · Boutique')
    addSeatClickTrigger(interior, 1, [.76, .82, 1.12], [-.92, .47 - TGV_DECK_GAP_M, -6.16], 'Upper · Le Bistro')
  }

  return {
    role: 'bistro',
    name: root.name,
    root,
    usingBlenderAssets: usingBlender,
    wheelPivots,
    cutawayNodes,
    cutawayUniforms,
    curtainPanels,
    berthCurtainPanels: [],
    compartmentDoors: [],
    slidingDoors,
    mountedProps: builtProps.props,
    interiorGroup: interior,
    propsRoot: builtProps.root,
    interiorOnlyMeshes: collectInteriorOnlyMeshes(shellRoot),
    exteriorBogieNodes,
    exteriorRoofNodes: [],
    interiorLights: [cafeLightA, cafeLightB],
    stoveLight: cafeCoveLight,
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
 * Reuses the power car rotated 180 deg around Y (zero extra GLB weight!) with subtle red LED
 * rear tail-lights instead of forward white headlamps for an authentic double-ended Swiss Giruno EMU!
 */
export function buildRearLocomotive(
  palette: TrainMaterialPalette,
  assets?: AssetRegistry | null
): BuiltCarriage {
  const root = new THREE.Group()
  root.name = 'Rear_' + palette.modelId
  const wheelPivots: THREE.Object3D[] = []
  const exteriorBogieNodes: THREE.Object3D[] = []
  const exteriorRoofNodes: THREE.Object3D[] = []
  const cutawayUniforms: CutawayPartUniforms = {
    roof: uniform(1.0),
    wallLeft: uniform(1.0),
    wallRight: uniform(1.0)
  }

  let usingBlender = false
  const powerKey = palette.spec.assetPack.locomotiveModel
  if (assets && assets.hasModel(powerKey)) {
    const rearLocoGlb = exteriorModel(assets, powerKey)
    palette.bindGlbMaterials(rearLocoGlb)

    bindEndLamps(rearLocoGlb, palette, 'rear')

    const isWheelNode = (o: THREE.Object3D) => /^wheel_axle_\d+$/i.test(o.name || '')
    const bogiesNode = rearLocoGlb.getObjectByName('bogies') ?? null
    const pantographNode = rearLocoGlb.getObjectByName('pantograph') ?? null
    if (bogiesNode) exteriorBogieNodes.push(bogiesNode)
    if (pantographNode) exteriorRoofNodes.push(pantographNode)
    collectWheelPivots(rearLocoGlb, wheelPivots)
    for (const axle of wheelPivots) {
      consolidateUntexturedStaticMeshes(axle)
      mergeStaticMeshesByMaterial(axle)
      disableSubtreeShadowCasting(axle)
    }
    if (bogiesNode) {
      consolidateUntexturedStaticMeshes(bogiesNode, { skipNode: isWheelNode })
      mergeStaticMeshesByMaterial(bogiesNode, isWheelNode)
      disableSubtreeShadowCasting(bogiesNode)
    }
    if (pantographNode) {
      consolidateUntexturedStaticMeshes(pantographNode)
      mergeStaticMeshesByMaterial(pantographNode)
      disableSubtreeShadowCasting(pantographNode)
    }
    consolidateUntexturedStaticMeshes(rearLocoGlb, {
      skipNode: (o) => isWheelNode(o) || o === bogiesNode || o === pantographNode,
      preserveMaterials: new Set<THREE.Material>([
        palette.bodySlate,
        palette.bodySlateDark,
        palette.bodyIvory,
        palette.swissRed,
        palette.swissWhite,
        palette.tailLampLens,
        palette.rearTopBar,
        palette.tailOnlyRear
      ])
    })
    mergeStaticMeshesByMaterial(rearLocoGlb, (o) => isWheelNode(o) || o === bogiesNode || o === pantographNode)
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
    hull.name = 'fallback_rear_loco_hull'
    hull.position.set(0, 2.2, 0)
    const bogies = new THREE.Group()
    bogies.name = 'bogies'
    const bogieMesh = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.56, CARRIAGE_LENGTH_M - 3.6), palette.darkSteel)
    bogieMesh.name = 'fallback_rear_loco_bogies'
    bogieMesh.position.set(0, 0.52, 0)
    bogies.add(bogieMesh)
    const pantograph = new THREE.Group()
    pantograph.name = 'pantograph'
    const pantoMesh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 2.0), palette.darkSteel)
    pantoMesh.name = 'fallback_rear_loco_pantograph'
    pantoMesh.position.set(0, 4.1, 2.0)
    pantograph.add(pantoMesh)
    exteriorBogieNodes.push(bogies)
    exteriorRoofNodes.push(pantograph)
    root.add(hull, bogies, pantograph)
  }

  return {
    role: 'rear-loco',
    name: 'Rear ' + palette.spec.displayName,
    root,
    usingBlenderAssets: usingBlender,
    wheelPivots,
    cutawayNodes: { roof: null, wallLeft: null, wallRight: null, windowLeft: null, windowRight: null },
    cutawayUniforms,
    curtainPanels: [],
    berthCurtainPanels: [],
    compartmentDoors: [],
    slidingDoors: [],
    mountedProps: [],
    interiorGroup: null,
    propsRoot: null,
    interiorOnlyMeshes: [],
    exteriorBogieNodes,
    exteriorRoofNodes,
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
