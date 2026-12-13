import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import {
  TrainMaterialPalette,
  createCutawayStandardMaterial,
  createWindowGlazingMaterial,
  type CutawayPartUniforms
} from './TrainMaterials'
import { buildLoungeCabinProps, type MountedCabinProp } from './cabinProps'
import { HALF_GAUGE_M } from '../world/WorldStreamer'

export type TrainCarRole = 'loco' | 'lounge' | 'cafe' | 'tail'

export const CARRIAGE_LENGTH_M = 18.0
export const CARRIAGE_GAP_M = 0.85
export const CARRIAGE_PITCH_M = CARRIAGE_LENGTH_M + CARRIAGE_GAP_M
export const CARRIAGE_WIDTH_M = 3.04
export const CARRIAGE_HALF_W = CARRIAGE_WIDTH_M * 0.5 // 1.52m (platform sits at 1.70m -> 0.18m crisp gap!)
export const CARRIAGE_FLOOR_Y = 1.08
export const WHEEL_RADIUS_M = 0.44
export const BOGIE_OFFSET_Z = 6.2

export interface BuiltCarriage {
  role: TrainCarRole
  name: string
  root: THREE.Group
  wheelPivots: THREE.Object3D[]
  cutawayNodes: {
    roof: THREE.Group | null
    wallLeft: THREE.Group | null
    wallRight: THREE.Group | null
    windowLeft: THREE.Group | null
    windowRight: THREE.Group | null
  }
  cutawayUniforms: CutawayPartUniforms
  curtainPanels: { mesh: THREE.Mesh; openX: number; closedX: number; openScaleZ: number; closedScaleZ: number }[]
  mountedProps: MountedCabinProp[]
  interiorLights: THREE.PointLight[]
  stoveLight: THREE.PointLight | null
  headlightCones: THREE.Mesh[]
  headlightSpot: THREE.SpotLight | null
  /** Passenger seated eye & look target in carriage local coordinates */
  windowPose: { eye: THREE.Vector3; look: THREE.Vector3 }
  /** Cutaway orbital focus center in carriage local coordinates */
  cabinCenter: THREE.Vector3
}

/**
 * Build realistic twin-axle rail bogies with spoked steel wheels resting strictly on rail top (y = 0).
 */
function buildBogies(palette: TrainMaterialPalette, wheelPivots: THREE.Object3D[]): THREE.Group {
  const bogiesGroup = new THREE.Group()
  bogiesGroup.name = 'Bogies'

  const wheelGeom = new THREE.CylinderGeometry(WHEEL_RADIUS_M, WHEEL_RADIUS_M, 0.14, 16)
  wheelGeom.rotateZ(Math.PI / 2)
  const flangeGeom = new THREE.CylinderGeometry(WHEEL_RADIUS_M + 0.035, WHEEL_RADIUS_M + 0.035, 0.03, 16)
  flangeGeom.rotateZ(Math.PI / 2)
  const axleGeom = new THREE.CylinderGeometry(0.08, 0.08, HALF_GAUGE_M * 2 + 0.36, 10)
  axleGeom.rotateZ(Math.PI / 2)
  const sideFrameGeom = new THREE.BoxGeometry(0.16, 0.34, 2.75)
  const bolsterGeom = new THREE.BoxGeometry(2.15, 0.26, 0.58)
  const springGeom = new THREE.CylinderGeometry(0.11, 0.11, 0.28, 10)
  const axleBoxGeom = new THREE.BoxGeometry(0.24, 0.24, 0.26)

  for (const bogieZ of [-BOGIE_OFFSET_Z, BOGIE_OFFSET_Z]) {
    const bogie = new THREE.Group()
    bogie.position.set(0, 0, bogieZ)

    const frameL = new THREE.Mesh(sideFrameGeom, palette.darkSteel)
    frameL.position.set(HALF_GAUGE_M + 0.22, 0.52, 0)
    const frameR = new THREE.Mesh(sideFrameGeom, palette.darkSteel)
    frameR.position.set(-(HALF_GAUGE_M + 0.22), 0.52, 0)
    const bolster = new THREE.Mesh(bolsterGeom, palette.darkSteel)
    bolster.position.set(0, 0.68, 0)
    bogie.add(frameL, frameR, bolster)

    // Visible suspension coil springs & outer axle-box housings
    for (const side of [-1, 1]) {
      const spring = new THREE.Mesh(springGeom, palette.brass)
      spring.position.set(side * (HALF_GAUGE_M + 0.22), 0.68, 0)
      bogie.add(spring)
      for (const az of [-0.95, 0.95]) {
        const box = new THREE.Mesh(axleBoxGeom, palette.darkSteel)
        box.position.set(side * (HALF_GAUGE_M + 0.25), WHEEL_RADIUS_M, az)
        bogie.add(box)
      }
    }

    for (const axleZ of [-0.95, 0.95]) {
      const axlePivot = new THREE.Group()
      axlePivot.position.set(0, WHEEL_RADIUS_M, axleZ)
      const axle = new THREE.Mesh(axleGeom, palette.darkSteel)
      const wL = new THREE.Mesh(wheelGeom, palette.wheelSteel)
      wL.position.x = HALF_GAUGE_M
      const fL = new THREE.Mesh(flangeGeom, palette.wheelSteel)
      fL.position.x = HALF_GAUGE_M - 0.075
      const wR = new THREE.Mesh(wheelGeom, palette.wheelSteel)
      wR.position.x = -HALF_GAUGE_M
      const fR = new THREE.Mesh(flangeGeom, palette.wheelSteel)
      fR.position.x = -(HALF_GAUGE_M - 0.075)
      axlePivot.add(axle, wL, fL, wR, fR)
      bogie.add(axlePivot)
      wheelPivots.push(axlePivot)
    }

    bogiesGroup.add(bogie)
  }

  return bogiesGroup
}

/**
 * Shared underframe sill, flexible inter-car gangway bellows, and end bulkheads.
 */
function buildBaseChassis(
  palette: TrainMaterialPalette,
  lengthM: number,
  includeFrontBellows: boolean,
  includeRearBellows: boolean
): THREE.Group {
  const chassis = new THREE.Group()
  chassis.name = 'Chassis'

  // Heavy underframe skirt & equipment boxes
  const underframe = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.08, 0.28, lengthM - 0.1),
    palette.darkSteel
  )
  underframe.position.set(0, 0.92, 0)
  underframe.castShadow = true
  underframe.receiveShadow = true
  chassis.add(underframe)

  // Under-belly battery/air-brake equipment pods
  const pod = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.42, 6.2), palette.darkSteel)
  pod.position.set(0, 0.60, 0)
  chassis.add(pod)

  // Warm interior oak floor slab (strictly solid opaque to block any light leak downward)
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.14, 0.08, lengthM - 0.25),
    palette.oakFloor
  )
  floor.position.set(0, CARRIAGE_FLOOR_Y - 0.04, 0)
  floor.receiveShadow = true
  chassis.add(floor)

  // Lower exterior livery skirt & brass trim band
  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.34, lengthM - 0.05),
      palette.bodySlate
    )
    skirt.position.set(side * (CARRIAGE_HALF_W - 0.02), 0.96, 0)
    chassis.add(skirt)

    const brassBelt = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.06, lengthM),
      palette.brass
    )
    brassBelt.position.set(side * (CARRIAGE_HALF_W - 0.01), 1.14, 0)
    chassis.add(brassBelt)
  }

  // Flexible ribbed gangway couplers between carriages
  const bellowsGeom = new THREE.BoxGeometry(1.55, 2.25, 0.56)
  if (includeFrontBellows) {
    const b = new THREE.Mesh(bellowsGeom, palette.rubberGangway)
    b.position.set(0, 2.18, lengthM * 0.5 + 0.22)
    chassis.add(b)
  }
  if (includeRearBellows) {
    const b = new THREE.Mesh(bellowsGeom, palette.rubberGangway)
    b.position.set(0, 2.18, -(lengthM * 0.5 + 0.22))
    chassis.add(b)
  }

  return chassis
}

/**
 * Build split cutaway side walls (`wall_left`, `wall_right`), large panoramic windows
 * (`window_left`, `window_right`), arched panorama skylight `roof`, and animated curtains
 * for passenger carriages.
 */
function buildPassengerShell(
  palette: TrainMaterialPalette,
  cutawayUniforms: CutawayPartUniforms,
  options: {
    hasPanoramaSkylight: boolean
    isTailCar: boolean
    curtainPanels: BuiltCarriage['curtainPanels']
  }
): BuiltCarriage['cutawayNodes'] {
  const len = CARRIAGE_LENGTH_M
  const halfL = len * 0.5

  const makeSideWall = (
    sideSign: 1 | -1, // +1 = left (+X), -1 = right (-X)
    uOp: THREE.UniformNode<'float', number>,
    name: string
  ) => {
    const wallGroup = new THREE.Group()
    wallGroup.name = name

    const extSlate = createCutawayStandardMaterial(
      { color: '#2b3a47', roughness: 0.36, metalness: 0.42 },
      uOp
    )
    const extIvory = createCutawayStandardMaterial(
      { color: '#ede5d6', roughness: 0.42, metalness: 0.14 },
      uOp
    )
    const intWalnut = createCutawayStandardMaterial(
      { color: '#5c3923', roughness: 0.55, metalness: 0.05 },
      uOp
    )
    const brassCut = createCutawayStandardMaterial(
      { color: '#c89e57', roughness: 0.28, metalness: 0.85 },
      uOp
    )
    palette.registerThemeCutawayMaterials({ wainscot: intWalnut, metal: brassCut })

    const outerX = sideSign * (CARRIAGE_HALF_W - 0.04)
    const innerX = sideSign * (CARRIAGE_HALF_W - 0.11)

    // Lower exterior slate + ivory stripe + interior walnut wainscoting (y: 1.12 .. 1.84)
    const lowerExt = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.72, len - 0.1), extSlate)
    lowerExt.position.set(outerX, 1.48, 0)
    lowerExt.castShadow = true
    lowerExt.receiveShadow = true
    wallGroup.add(lowerExt)

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.16, len - 0.08), extIvory)
    stripe.position.set(outerX + sideSign * 0.005, 1.72, 0)
    wallGroup.add(stripe)

    const wainscot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, len - 0.28), intWalnut)
    wainscot.position.set(innerX, 1.47, 0)
    wainscot.receiveShadow = true
    wallGroup.add(wainscot)

    // Window sill ledge (warm walnut shelf)
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, len - 0.3), intWalnut)
    sill.position.set(innerX - sideSign * 0.03, 1.85, 0)
    wallGroup.add(sill)

    // Upper header frieze above panoramic windows (y: 3.00 .. 3.24)
    const upperHeader = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, len - 0.1), extSlate)
    upperHeader.position.set(outerX - sideSign * 0.02, 3.12, 0)
    upperHeader.castShadow = true
    wallGroup.add(upperHeader)

    const upperBrass = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.045, len - 0.08), brassCut)
    upperBrass.position.set(outerX - sideSign * 0.02, 3.01, 0)
    wallGroup.add(upperBrass)

    // Vertical structural mullions framing 5 generous panoramic windows (2.9m wide each!)
    const mullionZs = options.isTailCar
      ? [-8.6, -5.2, -1.8, 1.6, 5.0, 8.6]
      : [-8.6, -5.2, -1.75, 1.75, 5.2, 8.6]
    const mullionGeom = new THREE.BoxGeometry(0.12, 1.18, 0.26)
    const brassTrimGeom = new THREE.BoxGeometry(0.135, 1.18, 0.04)
    for (let i = 0; i < mullionZs.length; i++) {
      const mz = mullionZs[i]
      const isEndPillar = i === 0 || i === mullionZs.length - 1
      const m = new THREE.Mesh(
        isEndPillar ? new THREE.BoxGeometry(0.13, 1.18, 0.72) : mullionGeom,
        extSlate
      )
      m.position.set(outerX - sideSign * 0.02, 2.43, mz)
      m.castShadow = true
      wallGroup.add(m)

      const bt = new THREE.Mesh(brassTrimGeom, brassCut)
      bt.position.set(innerX - sideSign * 0.01, 2.43, mz)
      wallGroup.add(bt)
    }

    // Overhead brass luggage rack rail running along interior frieze
    const rackRail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, len - 1.6), brassCut)
    rackRail.position.set(innerX - sideSign * 0.20, 2.94, 0)
    wallGroup.add(rackRail)

    // Framed linen curtains flanking each window bay (animatable open <-> drawn + direct click interactive!)
    const curtainMat = createCutawayStandardMaterial(
      { color: '#e8decb', roughness: 0.90, metalness: 0.0, side: THREE.DoubleSide },
      uOp
    )
    palette.registerThemeCutawayMaterials({ curtain: curtainMat })
    const baySpan = 3.2
    const bayCenters = [-6.9, -3.45, 0.0, 3.45, 6.9]
    const curtainGeom = new THREE.BoxGeometry(0.045, 1.10, 1.0)
    for (const cz of bayCenters) {
      for (const endDir of [-1, 1]) {
        const panel = new THREE.Mesh(curtainGeom, curtainMat)
        panel.userData.interactiveKind = 'curtain'
        const baseEdgeZ = cz + endDir * (baySpan * 0.44)
        const openScaleZ = 0.26
        const closedScaleZ = 1.15
        panel.scale.set(1, 1, openScaleZ)
        panel.position.set(innerX - sideSign * 0.06, 2.42, baseEdgeZ - endDir * (openScaleZ * 0.5))
        wallGroup.add(panel)
        options.curtainPanels.push({
          mesh: panel,
          openX: baseEdgeZ - endDir * (openScaleZ * 0.5),
          closedX: baseEdgeZ - endDir * (closedScaleZ * 0.5),
          openScaleZ,
          closedScaleZ
        })
      }
    }

    // Window glazing group (real TSL glass with frost & dusk/night glow)
    const winGroup = new THREE.Group()
    winGroup.name = name.replace('wall', 'window')
    const winMat = createWindowGlazingMaterial(palette.shared, uOp, false)
    const paneGeom = new THREE.PlaneGeometry(3.25, 1.14)
    for (const cz of bayCenters) {
      const pane = new THREE.Mesh(paneGeom, winMat)
      pane.position.set(outerX - sideSign * 0.025, 2.43, cz)
      pane.rotation.y = sideSign > 0 ? Math.PI / 2 : -Math.PI / 2
      winGroup.add(pane)
    }

    return { wallGroup, winGroup }
  }

  const left = makeSideWall(1, cutawayUniforms.wallLeft, 'wall_left')
  const right = makeSideWall(-1, cutawayUniforms.wallRight, 'wall_right')

  // Roof & Curved Panorama Skylight Dome (`roof`)
  const roofGroup = new THREE.Group()
  roofGroup.name = 'roof'
  const roofSlate = createCutawayStandardMaterial(
    { color: '#26333f', roughness: 0.42, metalness: 0.46 },
    cutawayUniforms.roof
  )
  const roofIvory = createCutawayStandardMaterial(
    { color: '#eae1d0', roughness: 0.72, metalness: 0.05 },
    cutawayUniforms.roof
  )
  const roofBrass = createCutawayStandardMaterial(
    { color: '#c89e57', roughness: 0.28, metalness: 0.85 },
    cutawayUniforms.roof
  )

  // Solid front/rear roof caps
  const capGeom = new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.16, 0.28, 2.4)
  const frontCap = new THREE.Mesh(capGeom, roofSlate)
  frontCap.position.set(0, 3.38, halfL - 1.25)
  frontCap.castShadow = true
  roofGroup.add(frontCap)

  if (!options.isTailCar) {
    const rearCap = new THREE.Mesh(capGeom, roofSlate)
    rearCap.position.set(0, 3.38, -(halfL - 1.25))
    rearCap.castShadow = true
    roofGroup.add(rearCap)
  }

  if (options.hasPanoramaSkylight) {
    // Vaulted glass panorama dome with arched brass structural ribs!
    const domeLen = len - 4.6
    const skyGlassMat = createWindowGlazingMaterial(palette.shared, cutawayUniforms.roof, true)
    const archGeom = new THREE.CylinderGeometry(
      1.42,
      1.42,
      domeLen,
      18,
      1,
      true,
      -Math.PI * 0.42,
      Math.PI * 0.84
    )
    archGeom.rotateZ(Math.PI / 2)
    archGeom.rotateY(Math.PI / 2)
    archGeom.scale(1.0, 0.36, 1.0)
    const domeMesh = new THREE.Mesh(archGeom, skyGlassMat)
    domeMesh.position.set(0, 3.16, 0)
    roofGroup.add(domeMesh)

    // Arched brass ribs framing the overhead glass skylight
    const ribGeom = new THREE.TorusGeometry(1.42, 0.042, 6, 18, Math.PI * 0.84)
    ribGeom.rotateZ(Math.PI * 0.08)
    ribGeom.scale(1.0, 0.36, 1.0)
    for (let rz = -6.2; rz <= 6.2; rz += 2.48) {
      const rib = new THREE.Mesh(ribGeom, roofBrass)
      rib.position.set(0, 3.16, rz)
      roofGroup.add(rib)
    }

    // Spine beam along top center holding hanging ceiling brass lamps
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, domeLen + 0.4), roofIvory)
    spine.position.set(0, 3.64, 0)
    roofGroup.add(spine)
  } else {
    // Sleek full-length Nordic vaulted slate roof with raised brass-trimmed clerestory crown (Dining/Cafe car)
    const roofMain = new THREE.Mesh(
      new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.14, 0.24, len - 0.25),
      roofSlate
    )
    roofMain.position.set(0, 3.34, 0)
    roofMain.castShadow = true
    roofGroup.add(roofMain)

    const clerestory = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.22, len - 2.6),
      roofSlate
    )
    clerestory.position.set(0, 3.54, 0)
    clerestory.castShadow = true
    roofGroup.add(clerestory)

    const clerestoryTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.92, 0.04, len - 2.5),
      roofBrass
    )
    clerestoryTrim.position.set(0, 3.46, 0)
    roofGroup.add(clerestoryTrim)

    const innerVault = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.08, len - 0.6), roofIvory)
    innerVault.position.set(0, 3.22, 0)
    roofGroup.add(innerVault)
  }

  return {
    roof: roofGroup,
    wallLeft: left.wallGroup,
    wallRight: right.wallGroup,
    windowLeft: left.winGroup,
    windowRight: right.winGroup
  }
}

function buildEndBulkhead(palette: TrainMaterialPalette, zPos: number): THREE.Group {
  const g = new THREE.Group()
  g.position.set(0, 0, zPos)
  // Left & right walnut bulkhead panels flanking the central glass-paneled gangway door
  const panelGeom = new THREE.BoxGeometry(0.95, 2.25, 0.14)
  const pL = new THREE.Mesh(panelGeom, palette.walnut)
  pL.position.set(0.96, 2.20, 0)
  const pR = new THREE.Mesh(panelGeom, palette.walnut)
  pR.position.set(-0.96, 2.20, 0)
  const header = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.38, 0.14), palette.walnut)
  header.position.set(0, 3.12, 0)
  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.0, 0.16), palette.brass)
  frameL.position.set(0.48, 2.06, 0)
  const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.0, 0.16), palette.brass)
  frameR.position.set(-0.48, 2.06, 0)
  g.add(pL, pR, header, frameL, frameR)
  return g
}

function buildTableLamp(palette: TrainMaterialPalette): THREE.Group {
  const g = new THREE.Group()
  g.userData.interactiveKind = 'lamp'
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 0.04, 12), palette.brass)
  base.position.y = 0.02
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.28, 8), palette.brass)
  stem.position.y = 0.16
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, 0.15, 14), palette.lampShadeWarm)
  shade.position.y = 0.32
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), palette.brass)
  finial.position.y = 0.41
  g.add(base, stem, shade, finial)
  return g
}

function buildLoungeArmchair(
  palette: TrainMaterialPalette,
  facingZ: 1 | -1,
  upholstery: THREE.MeshStandardNodeMaterial
): THREE.Group {
  const g = new THREE.Group()
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.18, 0.62), palette.walnut)
  base.position.set(0, 0.24, 0)
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.14, 0.56), upholstery)
  cushion.position.set(0, 0.40, 0.02 * facingZ)
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.64, 0.14), upholstery)
  back.position.set(0, 0.72, -0.24 * facingZ)
  back.rotation.x = -0.14 * facingZ
  const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.06), palette.linenCream)
  headrest.position.set(0, 0.94, -0.19 * facingZ)
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.56), palette.walnut)
  armL.position.set(0.32, 0.52, 0)
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.56), palette.walnut)
  armR.position.set(-0.32, 0.52, 0)
  g.add(base, cushion, back, headrest, armL, armR)
  return g
}

/**
 * 1. Lead Streamlined Locomotive — Dignified, Chamfered Snowpiercer-Inspired Grand Express Prow
 * Sculpted via beveled ExtrudeGeometry side fuselage profile + flush integrated V-snowplow +
 * recessed panoramic cab windshield with warm-lit engineer desk inside + chrome headlamp housings.
 */
export function buildLocomotive(palette: TrainMaterialPalette): BuiltCarriage {
  const root = new THREE.Group()
  root.name = 'Car_0_Locomotive'
  const wheelPivots: THREE.Object3D[] = []
  const cutawayUniforms: CutawayPartUniforms = {
    roof: uniform(1.0),
    wallLeft: uniform(1.0),
    wallRight: uniform(1.0)
  }

  root.add(buildBogies(palette, wheelPivots))
  root.add(buildBaseChassis(palette, CARRIAGE_LENGTH_M - 1.0, false, true))

  // Sculpted streamlined side-profile fuselage (X=longitudinal Z, Y=vertical Y -> rotated so +X maps to +Z nose!)
  const hullShape = new THREE.Shape()
  hullShape.moveTo(-8.6, 1.04)
  hullShape.lineTo(7.4, 1.04)
  // Smooth aerodynamic swept lower nose & recessed cab brow
  hullShape.quadraticCurveTo(9.15, 1.10, 9.25, 1.72)
  hullShape.lineTo(8.55, 2.24)
  // Recessed raked windshield step back to streamlined crown
  hullShape.lineTo(7.15, 2.42)
  hullShape.lineTo(6.15, 3.24)
  hullShape.quadraticCurveTo(5.6, 3.48, 4.7, 3.48)
  hullShape.lineTo(-8.4, 3.48)
  hullShape.quadraticCurveTo(-8.6, 3.48, -8.6, 3.22)
  hullShape.closePath()

  const hullW = CARRIAGE_WIDTH_M - 0.14
  const hullGeom = new THREE.ExtrudeGeometry(hullShape, {
    depth: hullW,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 3,
    curveSegments: 14
  })
  hullGeom.translate(0, 0, -hullW * 0.5)
  // Rotate -PI/2 around Y so profile +X becomes +Z (forward prow!)
  hullGeom.rotateY(-Math.PI / 2)
  const hullMesh = new THREE.Mesh(hullGeom, palette.bodySlate)
  hullMesh.castShadow = true
  hullMesh.receiveShadow = true
  root.add(hullMesh)

  // Continuous brushed brass & ivory livery pinstripes along hull flanks + nose wrap
  for (const s of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.19, 16.5), palette.bodyIvory)
    stripe.position.set(s * (CARRIAGE_HALF_W - 0.005), 1.82, -0.3)
    const brassBand = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 16.9), palette.brass)
    brassBand.position.set(s * (CARRIAGE_HALF_W + 0.005), 1.67, -0.1)
    const upperBrass = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 14.2), palette.brass)
    upperBrass.position.set(s * (CARRIAGE_HALF_W - 0.005), 3.16, -1.5)
    root.add(stripe, brassBand, upperBrass)

    // Recessed matte engine cooling louver grilles along mid-flanks
    for (let lz = -5.8; lz <= 1.2; lz += 1.75) {
      const grille = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.72, 1.32), palette.darkSteel)
      grille.position.set(s * (CARRIAGE_HALF_W - 0.005), 2.52, lz)
      root.add(grille)
    }

    // Side engineer cab windows
    const cabSideGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 0.62),
      createWindowGlazingMaterial(palette.shared, uniform(1.0), false)
    )
    cabSideGlass.position.set(s * (CARRIAGE_HALF_W + 0.01), 2.74, 5.45)
    cabSideGlass.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2
    root.add(cabSideGlass)
  }

  // Sleek brass nose collar wrapping smoothly across the prow front
  const prowCollar = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.075, 0.16), palette.brass)
  prowCollar.position.set(0, 1.67, 9.26)
  const prowIvory = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.17, 0.14), palette.bodyIvory)
  prowIvory.position.set(0, 1.82, 9.18)
  root.add(prowCollar, prowIvory)

  // Flush integrated heavy V-snowplow skirt hugging the lower prow down to rail clearance
  const plowShape = new THREE.Shape()
  plowShape.moveTo(-1.42, 0)
  plowShape.lineTo(0, 1.35)
  plowShape.lineTo(1.42, 0)
  plowShape.lineTo(1.26, -0.45)
  plowShape.lineTo(-1.26, -0.45)
  plowShape.closePath()
  const plowGeom = new THREE.ExtrudeGeometry(plowShape, {
    depth: 0.90,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2
  })
  plowGeom.rotateX(Math.PI / 2)
  const plow = new THREE.Mesh(plowGeom, palette.darkSteel)
  plow.position.set(0, 1.06, 8.28)
  plow.castShadow = true
  root.add(plow)

  // Recessed angled cab windshield + subtle warm-lit walnut & brass engineer desk visible inside!
  const cabBackdrop = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.84, 1.2), palette.walnut)
  cabBackdrop.position.set(0, 2.72, 6.22)
  const deskGauge = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.18, 0.35), palette.lampShadeWarm)
  deskGauge.position.set(0, 2.48, 6.82)
  const cabGlassMat = createWindowGlazingMaterial(palette.shared, uniform(1.0), false)
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(2.44, 0.96), cabGlassMat)
  windshield.position.set(0, 2.86, 6.96)
  windshield.rotation.x = -0.64
  const centerMullion = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.98, 0.08), palette.darkSteel)
  centerMullion.position.set(0, 2.86, 6.99)
  centerMullion.rotation.x = -0.64
  root.add(cabBackdrop, deskGauge, windshield, centerMullion)

  // Recessed twin circular headlamp housings with polished chrome/brass bezels & glowing lenses
  const bezelGeom = new THREE.CylinderGeometry(0.24, 0.26, 0.14, 16).rotateX(Math.PI / 2)
  const lensGeom = new THREE.CylinderGeometry(0.18, 0.18, 0.08, 16).rotateX(Math.PI / 2)
  for (const hx of [-0.88, 0.88]) {
    const bezel = new THREE.Mesh(bezelGeom, palette.espressoChrome)
    bezel.position.set(hx, 1.44, 9.18)
    const lens = new THREE.Mesh(lensGeom, palette.headlampLens)
    lens.position.set(hx, 1.44, 9.24)
    root.add(bezel, lens)
  }
  const topBezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.19, 0.14, 14).rotateX(Math.PI / 2),
    palette.espressoChrome
  )
  topBezel.position.set(0, 3.26, 6.26)
  const topLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 0.08, 14).rotateX(Math.PI / 2),
    palette.headlampLens
  )
  topLens.position.set(0, 3.26, 6.32)
  root.add(topBezel, topLens)

  // Soft additive volumetric headlight cones (visible at dusk/night)
  const beamLen = 30.0
  const coneGeom = new THREE.CylinderGeometry(0.18, 3.6, beamLen, 16, 1, true)
  coneGeom.translate(0, -beamLen * 0.5, 0)
  coneGeom.rotateX(-Math.PI / 2)
  const coneL = new THREE.Mesh(coneGeom, palette.headlightConeMat)
  coneL.position.set(0.88, 1.44, 9.28)
  coneL.rotation.x = 0.045
  coneL.visible = false
  const coneR = new THREE.Mesh(coneGeom, palette.headlightConeMat)
  coneR.position.set(-0.88, 1.44, 9.28)
  coneR.rotation.x = 0.045
  coneR.visible = false
  root.add(coneL, coneR)

  const headlightSpot = new THREE.SpotLight(0xffe4ae, 0, 82, 0.52, 0.58, 1.25)
  headlightSpot.position.set(0, 1.65, 9.25)
  headlightSpot.target.position.set(0, 0.2, 36)
  root.add(headlightSpot, headlightSpot.target)

  // Sculpted roof equipment shroud, ceramic insulators & articulated pantograph
  const roofCowl = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.28, 11.2), palette.darkSteel)
  roofCowl.position.set(0, 3.62, -1.6)
  root.add(roofCowl)

  const insulGeom = new THREE.CylinderGeometry(0.08, 0.10, 0.26, 10)
  for (const ix of [-0.52, 0.52]) {
    for (const iz of [-4.2, -2.6]) {
      const ins = new THREE.Mesh(insulGeom, palette.ceramicCream)
      ins.position.set(ix, 3.84, iz)
      root.add(ins)
    }
  }
  const pantoBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 1.75), palette.darkSteel)
  pantoBase.position.set(0, 3.98, -3.4)
  const pantoArm1 = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.15, 0.075), palette.brass)
  pantoArm1.position.set(0, 4.46, -3.65)
  pantoArm1.rotation.x = 0.48
  const pantoArm2 = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.15, 0.075), palette.brass)
  pantoArm2.position.set(0, 5.18, -3.65)
  pantoArm2.rotation.x = -0.48
  const pantoShoe = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.06, 0.18), palette.darkSteel)
  pantoShoe.position.set(0, 5.62, -3.4)
  root.add(pantoBase, pantoArm1, pantoArm2, pantoShoe)

  return {
    role: 'loco',
    name: 'Lead Streamlined Locomotive',
    root,
    wheelPivots,
    cutawayNodes: { roof: null, wallLeft: null, wallRight: null, windowLeft: null, windowRight: null },
    cutawayUniforms,
    curtainPanels: [],
    mountedProps: [],
    interiorLights: [],
    stoveLight: null,
    headlightCones: [coneL, coneR],
    headlightSpot,
    windowPose: { eye: new THREE.Vector3(0, 2.75, 6.2), look: new THREE.Vector3(0, 2.35, 28) },
    cabinCenter: new THREE.Vector3(0, 2.1, 0)
  }
}

/**
 * 2. Car 1 — Panorama Observation Lounge (Primary Living Interior)
 * Walnut wainscoting, facing upholstered armchairs, glowing brass table lamps,
 * cast-iron parlor stove with pulsing embers, steaming coffee carafe & tea mugs, open book.
 */
export function buildPanoramaLoungeCar(palette: TrainMaterialPalette): BuiltCarriage {
  const root = new THREE.Group()
  root.name = 'Car_1_PanoramaLounge'
  const wheelPivots: THREE.Object3D[] = []
  const curtainPanels: BuiltCarriage['curtainPanels'] = []
  const cutawayUniforms: CutawayPartUniforms = {
    roof: uniform(1.0),
    wallLeft: uniform(1.0),
    wallRight: uniform(1.0)
  }

  root.add(buildBogies(palette, wheelPivots))
  root.add(buildBaseChassis(palette, CARRIAGE_LENGTH_M, true, true))

  const cutawayNodes = buildPassengerShell(palette, cutawayUniforms, {
    hasPanoramaSkylight: true,
    isTailCar: false,
    curtainPanels
  })
  if (cutawayNodes.roof) root.add(cutawayNodes.roof)
  if (cutawayNodes.wallLeft) root.add(cutawayNodes.wallLeft)
  if (cutawayNodes.wallRight) root.add(cutawayNodes.wallRight)
  if (cutawayNodes.windowLeft) root.add(cutawayNodes.windowLeft)
  if (cutawayNodes.windowRight) root.add(cutawayNodes.windowRight)

  root.add(buildEndBulkhead(palette, CARRIAGE_LENGTH_M * 0.5 - 0.12))
  root.add(buildEndBulkhead(palette, -(CARRIAGE_LENGTH_M * 0.5 - 0.12)))

  // Interior Living Lounge Group
  const interior = new THREE.Group()
  interior.name = 'LoungeInterior'
  interior.position.y = CARRIAGE_FLOOR_Y

  // Woven Nordic aisle runner rug
  const rug = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.018, 15.6), palette.rugNordic)
  rug.position.set(0, 0.01, 0)
  rug.receiveShadow = true
  interior.add(rug)

  // 4 pairs of facing upholstered lounge seating bays + walnut window tables + brass lamps
  // Aligned cleanly inside the wide panoramic window bays (z = -6.9, -3.45, 0.0, 3.45, 6.9) so zero pillars split the window view!
  const bayZs = [-6.9, -3.45, 0.0, 3.45, 6.9]
  for (let i = 0; i < bayZs.length; i++) {
    const bz = bayZs[i]
    for (const side of [-1, 1]) {
      // Leave center-right bay open at (side -1, z = 0.0) for the cast-iron parlor stove alcove!
      if (i === 2 && side === -1) continue
      const seatX = side * 0.96
      const upholstery = i % 2 === 0 ? palette.velvetTerracotta : palette.velvetForest

      const chairA = buildLoungeArmchair(palette, 1, upholstery)
      chairA.position.set(seatX, 0, bz - 0.88)
      const chairB = buildLoungeArmchair(palette, -1, upholstery)
      chairB.position.set(seatX, 0, bz + 0.88)
      interior.add(chairA, chairB)

      // Walnut window table between facing chairs
      const tableTop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.045, 0.72), palette.walnut)
      tableTop.position.set(side * 1.02, 0.70, bz)
      const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.68, 8), palette.brass)
      tableLeg.position.set(side * 1.02, 0.34, bz)
      interior.add(tableTop, tableLeg)

      // Glowing brass Nordic table lamp on window edge
      const lamp = buildTableLamp(palette)
      lamp.position.set(side * 1.16, 0.72, bz + 0.16)
      interior.add(lamp)

      // Hero tabletop vignette on the primary center passenger window table (side +1, z = 0.0):
      // Interactive Tea/Coffee service (triggers fresh steam puff ritual on click!) + open hardcover book
      if (side === 1 && bz === 0.0) {
        const teaGroup = new THREE.Group()
        teaGroup.name = 'InteractiveTeaService'
        teaGroup.userData.interactiveKind = 'tea'
        const carafe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.068, 0.21, 12), palette.brass)
        carafe.position.set(1.02, 0.83, bz + 0.08)
        const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.105, 12), palette.ceramicCream)
        mug.position.set(0.92, 0.78, bz - 0.14)
        const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.015, 12), palette.ceramicCream)
        saucer.position.set(0.92, 0.73, bz - 0.14)
        const steam = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.36), palette.steamMat)
        steam.position.set(0.92, 1.02, bz - 0.14)
        steam.rotation.y = Math.PI * 0.44
        teaGroup.add(carafe, mug, saucer, steam)
        const book = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.036, 0.18), palette.bookCover)
        book.position.set(1.12, 0.74, bz - 0.24)
        book.rotation.y = 0.24
        interior.add(teaGroup, book)
      }
    }
  }

  // Hero Cast-Iron Parlor Stove Alcove (direct click toggles firelight & window frost melting!)
  const stoveGroup = new THREE.Group()
  stoveGroup.name = 'ParlorStove'
  stoveGroup.userData.interactiveKind = 'stove'
  stoveGroup.position.set(-1.02, 0, 0.0)
  const hearth = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 0.92), palette.darkSteel)
  hearth.position.y = 0.03
  const stoveBody = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.31, 0.86, 12), palette.castIron)
  stoveBody.position.y = 0.49
  const stoveCap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.12, 12), palette.brass)
  stoveCap.position.y = 0.96
  const fluePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 1.55, 10), palette.castIron)
  fluePipe.position.y = 1.75
  // Glowing ember firebox window facing inward into the lounge
  const emberWindow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.26), palette.stoveEmber)
  emberWindow.position.set(0.23, 0.48, 0)
  stoveGroup.add(hearth, stoveBody, stoveCap, fluePipe, emberWindow)
  interior.add(stoveGroup)

  root.add(interior)

  // Mount the 6 curated cozy cabin props with spring-pop scale animation!
  const builtProps = buildLoungeCabinProps(palette)
  root.add(builtProps.root)

  // Permanently mounted practical interior PointLights (strict floor clearance: y - distance >= +0.10m > 0 -> ZERO under-train leak!)
  const lampLightA = new THREE.PointLight(0xffcb82, 2.2, 2.42, 1.8)
  lampLightA.position.set(0, 2.58, 3.2)
  const lampLightB = new THREE.PointLight(0xffcb82, 2.2, 2.42, 1.8)
  lampLightB.position.set(0, 2.58, -3.2)
  const stoveLight = new THREE.PointLight(0xff7828, 1.8, 1.55, 2.0)
  stoveLight.position.set(-0.62, 1.68, 0.0)
  root.add(lampLightA, lampLightB, stoveLight)

  return {
    role: 'lounge',
    name: 'Panorama Observation Lounge',
    root,
    wheelPivots,
    cutawayNodes,
    cutawayUniforms,
    curtainPanels,
    mountedProps: builtProps.props,
    interiorLights: [lampLightA, lampLightB],
    stoveLight,
    headlightCones: [],
    headlightSpot: null,
    // Cozy Window-Seat Framing: angled slightly back across the cabin so the beveled walnut window frame,
    // upper brass cornice & skylight arch, soft left linen curtain edge, warm brass reading lamp,
    // steaming ceramic teacup & open book naturally frame the vast sweeping panorama outside!
    windowPose: {
      eye: new THREE.Vector3(-0.24, CARRIAGE_FLOOR_Y + 1.24, -0.58),
      look: new THREE.Vector3(10.0, CARRIAGE_FLOOR_Y + 1.26, 0.32)
    },
    cabinCenter: new THREE.Vector3(0, CARRIAGE_FLOOR_Y + 1.05, 0.0)
  }
}

/**
 * 3. Car 2 — Dining & Cafe Salon
 * Warm walnut booths, white linen table runners, brass candle lamps, espresso & pastry counter.
 */
export function buildDiningCafeCar(palette: TrainMaterialPalette): BuiltCarriage {
  const root = new THREE.Group()
  root.name = 'Car_2_DiningCafe'
  const wheelPivots: THREE.Object3D[] = []
  const curtainPanels: BuiltCarriage['curtainPanels'] = []
  const cutawayUniforms: CutawayPartUniforms = {
    roof: uniform(1.0),
    wallLeft: uniform(1.0),
    wallRight: uniform(1.0)
  }

  root.add(buildBogies(palette, wheelPivots))
  root.add(buildBaseChassis(palette, CARRIAGE_LENGTH_M, true, true))

  const cutawayNodes = buildPassengerShell(palette, cutawayUniforms, {
    hasPanoramaSkylight: false,
    isTailCar: false,
    curtainPanels
  })
  if (cutawayNodes.roof) root.add(cutawayNodes.roof)
  if (cutawayNodes.wallLeft) root.add(cutawayNodes.wallLeft)
  if (cutawayNodes.wallRight) root.add(cutawayNodes.wallRight)
  if (cutawayNodes.windowLeft) root.add(cutawayNodes.windowLeft)
  if (cutawayNodes.windowRight) root.add(cutawayNodes.windowRight)

  root.add(buildEndBulkhead(palette, CARRIAGE_LENGTH_M * 0.5 - 0.12))
  root.add(buildEndBulkhead(palette, -(CARRIAGE_LENGTH_M * 0.5 - 0.12)))

  const interior = new THREE.Group()
  interior.name = 'CafeInterior'
  interior.position.y = CARRIAGE_FLOOR_Y

  // Espresso & Pastry Bar Counter along right side (-X, z: -4.5 .. +0.5)
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.98, 4.8), palette.walnut)
  counterBase.position.set(-0.98, 0.49, -2.0)
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.06, 4.92), palette.linenCream)
  counterTop.position.set(-0.96, 1.00, -2.0)
  const espressoMachine = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.68), palette.espressoChrome)
  espressoMachine.position.set(-1.05, 1.24, -2.2)
  const pastryDome = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), palette.ceramicCream)
  pastryDome.position.set(-0.92, 1.03, -0.85)
  interior.add(counterBase, counterTop, espressoMachine, pastryDome)

  // Brass bar stools facing the cafe counter
  for (const sz of [-3.4, -2.1, -0.8]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.68, 8), palette.brass)
    leg.position.set(-0.22, 0.34, sz)
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.19, 0.08, 12), palette.velvetTerracotta)
    seat.position.set(-0.22, 0.70, sz)
    interior.add(leg, seat)
  }

  // Dining booths along +X window side and forward section
  const boothZs = [-5.4, -1.6, 2.2, 5.8]
  for (const bz of boothZs) {
    for (const side of [1, -1]) {
      if (side === -1 && bz < 1.0) continue
      const table = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.05, 0.86), palette.walnut)
      table.position.set(side * 0.96, 0.74, bz)
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.018, 0.48), palette.linenCream)
      cloth.position.set(side * 0.96, 0.77, bz)
      const lamp = buildTableLamp(palette)
      lamp.position.set(side * 1.18, 0.78, bz)
      const benchA = buildLoungeArmchair(palette, 1, palette.velvetForest)
      benchA.position.set(side * 0.96, 0, bz - 0.86)
      const benchB = buildLoungeArmchair(palette, -1, palette.velvetForest)
      benchB.position.set(side * 0.96, 0, bz + 0.86)
      interior.add(table, cloth, lamp, benchA, benchB)
    }
  }

  // Warm hanging pendant shades along center aisle
  for (const pz of [-5.2, -1.5, 2.2, 5.6]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6), palette.brass)
    rod.position.set(0, 2.08, pz)
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), palette.lampShadeWarm)
    bulb.position.set(0, 1.84, pz)
    interior.add(rod, bulb)
  }

  root.add(interior)

  const cafeLightA = new THREE.PointLight(0xffcb82, 2.3, 2.42, 1.8)
  cafeLightA.position.set(0, 2.58, 2.8)
  const cafeLightB = new THREE.PointLight(0xffcb82, 2.3, 2.42, 1.8)
  cafeLightB.position.set(0, 2.58, -2.8)
  root.add(cafeLightA, cafeLightB)

  return {
    role: 'cafe',
    name: 'Dining & Cafe Salon',
    root,
    wheelPivots,
    cutawayNodes,
    cutawayUniforms,
    curtainPanels,
    mountedProps: [],
    interiorLights: [cafeLightA, cafeLightB],
    stoveLight: null,
    headlightCones: [],
    headlightSpot: null,
    windowPose: {
      eye: new THREE.Vector3(-0.22, CARRIAGE_FLOOR_Y + 1.22, 1.65),
      look: new THREE.Vector3(10.0, CARRIAGE_FLOOR_Y + 1.20, 2.55)
    },
    cabinCenter: new THREE.Vector3(0, CARRIAGE_FLOOR_Y + 1.05, 0)
  }
}

/**
 * 4. Car 3 — Rear Observation Tail Car
 * Sweeping panoramic curved stern window looking back down the receding twin steel rails,
 * semi-circular observation salon, brass telescope, and twin crimson tail lanterns.
 */
export function buildRearTailCar(palette: TrainMaterialPalette): BuiltCarriage {
  const root = new THREE.Group()
  root.name = 'Car_3_ObservationTail'
  const wheelPivots: THREE.Object3D[] = []
  const curtainPanels: BuiltCarriage['curtainPanels'] = []
  const cutawayUniforms: CutawayPartUniforms = {
    roof: uniform(1.0),
    wallLeft: uniform(1.0),
    wallRight: uniform(1.0)
  }

  root.add(buildBogies(palette, wheelPivots))
  root.add(buildBaseChassis(palette, CARRIAGE_LENGTH_M, true, false))

  const cutawayNodes = buildPassengerShell(palette, cutawayUniforms, {
    hasPanoramaSkylight: true,
    isTailCar: true,
    curtainPanels
  })
  if (cutawayNodes.roof) root.add(cutawayNodes.roof)
  if (cutawayNodes.wallLeft) root.add(cutawayNodes.wallLeft)
  if (cutawayNodes.wallRight) root.add(cutawayNodes.wallRight)
  if (cutawayNodes.windowLeft) root.add(cutawayNodes.windowLeft)
  if (cutawayNodes.windowRight) root.add(cutawayNodes.windowRight)

  // Forward bulkhead only; rear end (-Z) is an iconic open panoramic stern window!
  root.add(buildEndBulkhead(palette, CARRIAGE_LENGTH_M * 0.5 - 0.12))

  // Stern rounded rear apron + grand curved rear observation window + crimson tail lanterns
  const halfL = CARRIAGE_LENGTH_M * 0.5
  const sternBase = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.12, 0.78, 0.24),
    palette.bodySlate
  )
  sternBase.position.set(0, 1.48, -halfL + 0.08)
  const sternHeader = new THREE.Mesh(
    new THREE.BoxGeometry(CARRIAGE_WIDTH_M - 0.14, 0.34, 0.24),
    palette.bodySlate
  )
  sternHeader.position.set(0, 3.16, -halfL + 0.08)
  const sternGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(2.68, 1.24),
    createWindowGlazingMaterial(palette.shared, uniform(1.0), false)
  )
  sternGlass.position.set(0, 2.46, -halfL + 0.04)
  sternGlass.rotation.y = Math.PI
  root.add(sternBase, sternHeader, sternGlass)

  // Glowing twin crimson tail lanterns + upper ruby marker
  const tailGeom = new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12)
  tailGeom.rotateX(Math.PI / 2)
  const tailL = new THREE.Mesh(tailGeom, palette.tailLampLens)
  tailL.position.set(1.04, 1.54, -halfL - 0.05)
  const tailR = new THREE.Mesh(tailGeom, palette.tailLampLens)
  tailR.position.set(-1.04, 1.54, -halfL - 0.05)
  const tailTop = new THREE.Mesh(tailGeom, palette.tailLampLens)
  tailTop.position.set(0, 3.20, -halfL - 0.05)
  root.add(tailL, tailR, tailTop)

  // Interior Observation Tail Salon
  const interior = new THREE.Group()
  interior.name = 'TailSalonInterior'
  interior.position.y = CARRIAGE_FLOOR_Y

  const rug = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.018, 14.2), palette.rugNordic)
  rug.position.set(0, 0.01, 0)
  interior.add(rug)

  // Club chairs angled toward the sweeping rear panorama window (-Z)
  for (const side of [-1, 1]) {
    const chairRear = buildLoungeArmchair(palette, -1, palette.velvetTerracotta)
    chairRear.position.set(side * 0.84, 0, -5.8)
    chairRear.rotation.y = side * 0.24
    const chairMid = buildLoungeArmchair(palette, -1, palette.velvetForest)
    chairMid.position.set(side * 0.92, 0, -2.0)
    const table = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.30, 0.045, 14), palette.walnut)
    table.position.set(side * 0.96, 0.68, -4.0)
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.66, 8), palette.brass)
    leg.position.set(side * 0.96, 0.33, -4.0)
    const lamp = buildTableLamp(palette)
    lamp.position.set(side * 0.96, 0.70, -4.0)
    interior.add(chairRear, chairMid, table, leg, lamp)
  }

  // Brass spotting telescope on walnut tripod near stern window
  const scopeTripod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.14, 1.05, 6), palette.walnut)
  scopeTripod.position.set(-0.62, 0.52, -7.6)
  const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.64, 10), palette.brass)
  scopeTube.rotation.x = Math.PI / 2 - 0.12
  scopeTube.position.set(-0.62, 1.12, -7.75)
  interior.add(scopeTripod, scopeTube)

  root.add(interior)

  const tailLightA = new THREE.PointLight(0xffcb82, 2.2, 2.42, 1.8)
  tailLightA.position.set(0, 2.58, -4.2)
  const tailLightB = new THREE.PointLight(0xffcb82, 2.0, 2.42, 1.8)
  tailLightB.position.set(0, 2.58, 2.6)
  root.add(tailLightA, tailLightB)

  return {
    role: 'tail',
    name: 'Rear Observation Tail Car',
    root,
    wheelPivots,
    cutawayNodes,
    cutawayUniforms,
    curtainPanels,
    mountedProps: [],
    interiorLights: [tailLightA, tailLightB],
    stoveLight: null,
    headlightCones: [],
    headlightSpot: null,
    // Seated in the rear salon gazing straight back through the grand stern glass down the receding rails!
    windowPose: {
      eye: new THREE.Vector3(0.18, CARRIAGE_FLOOR_Y + 1.24, -4.8),
      look: new THREE.Vector3(0.0, CARRIAGE_FLOOR_Y + 1.02, -24.0)
    },
    cabinCenter: new THREE.Vector3(0, CARRIAGE_FLOOR_Y + 1.05, -2.5)
  }
}
