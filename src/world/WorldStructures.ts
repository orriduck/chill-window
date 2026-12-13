import * as THREE from 'three/webgpu'
import { abs, color, float, normalView, positionViewDirection, pow, smoothstep, uv } from 'three/tsl'
import type { ProceduralTextureLibrary } from '../core/proceduralPbr'
import type { SplineSample } from './WorldSpline'
import { sampleCorridorTerrainHeight } from './WorldSpline'

export interface AnimatedCrossing {
  s: number
  gateL: THREE.Object3D
  gateR: THREE.Object3D
  lampA: THREE.MeshStandardNodeMaterial
  lampB: THREE.MeshStandardNodeMaterial
}

export interface AnimatedBeacon {
  rotor: THREE.Object3D
}

export interface StructureSharedMaterials {
  stoneMat: THREE.MeshStandardNodeMaterial
  steelBridgeMat: THREE.MeshStandardNodeMaterial
  timberMat: THREE.MeshStandardNodeMaterial
  snowCapMat: THREE.MeshStandardNodeMaterial
  tunnelRockMat: THREE.MeshStandardNodeMaterial
  warmLampMat: THREE.MeshStandardNodeMaterial
  redPaintMat: THREE.MeshStandardNodeMaterial
  whitePaintMat: THREE.MeshStandardNodeMaterial
  windowGlowMat: THREE.MeshStandardNodeMaterial
  beaconConeMat: THREE.MeshBasicNodeMaterial
}

export function createStructureMaterials(
  pbr: ProceduralTextureLibrary | null,
  stoneMat: THREE.MeshStandardNodeMaterial,
  warmLampMat: THREE.MeshStandardNodeMaterial
): StructureSharedMaterials {
  const steelBridgeMat = new THREE.MeshStandardNodeMaterial({
    color: '#3f4b56',
    roughness: 0.46,
    metalness: 0.78
  })

  const timberMat = new THREE.MeshStandardNodeMaterial({
    color: '#6e4a31',
    map: pbr?.timberDeck.albedo ?? null,
    normalMap: pbr?.timberDeck.normal ?? null,
    roughnessMap: pbr?.timberDeck.roughness ?? null,
    roughness: 0.82,
    metalness: 0.04
  })

  const snowCapMat = new THREE.MeshStandardNodeMaterial({
    color: '#ebf2f8',
    normalMap: pbr?.snowMicro.normal ?? null,
    roughnessMap: pbr?.snowMicro.roughness ?? null,
    roughness: 0.72,
    metalness: 0.02
  })

  const tunnelRockMat = new THREE.MeshStandardNodeMaterial({
    color: '#232830',
    normalMap: pbr?.ashlarStone.normal ?? null,
    roughness: 0.94,
    metalness: 0.04,
    side: THREE.DoubleSide
  })

  const redPaintMat = new THREE.MeshStandardNodeMaterial({
    color: '#a82c26',
    roughness: 0.68,
    metalness: 0.06
  })

  const whitePaintMat = new THREE.MeshStandardNodeMaterial({
    color: '#f2ece1',
    roughness: 0.72,
    metalness: 0.04
  })

  const windowGlowMat = new THREE.MeshStandardNodeMaterial({
    color: '#ffe2a8',
    map: pbr?.windowMuntin ?? null,
    emissive: '#ffbc5e',
    emissiveIntensity: 1.8,
    roughness: 0.25,
    metalness: 0.06
  })

  const beaconConeMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    fog: false
  })
  const bUv = uv()
  const bLenFade = smoothstep(float(0.0), float(0.75), bUv.y).mul(
    float(1.0).sub(smoothstep(float(0.90), float(1.0), bUv.y))
  )
  const bNdotV = abs(normalView.normalize().dot(positionViewDirection.normalize())).clamp(0.0, 1.0)
  const bEdgeFade = pow(bNdotV, float(2.2))
  beaconConeMat.colorNode = color('#ffe3a4')
  beaconConeMat.opacityNode = bLenFade.mul(bEdgeFade).mul(0.24).clamp(0.0, 0.24)

  return {
    stoneMat,
    steelBridgeMat,
    timberMat,
    snowCapMat,
    tunnelRockMat,
    warmLampMat,
    redPaintMat,
    whitePaintMat,
    windowGlowMat,
    beaconConeMat
  }
}

/**
 * Riveted Steel/Timber Warren Truss Bridge for Autumn Maple & Pine Valley river crossings.
 */
export function buildSteelTrussBridge(
  samples: SplineSample[],
  mats: StructureSharedMaterials
): THREE.Group {
  const g = new THREE.Group()
  g.name = 'SteelTrussBridge'

  const rows = samples.length
  const up = new THREE.Vector3(0, 1, 0)
  const tmpFwd = new THREE.Vector3()
  const tmpLeft = new THREE.Vector3()
  const basis = new THREE.Matrix4()

  const deckGeom = new THREE.BoxGeometry(5.2, 0.55, 5.2)
  const topChordGeom = new THREE.BoxGeometry(0.28, 0.32, 5.2)
  const postGeom = new THREE.BoxGeometry(0.24, 5.4, 0.24)
  const diagGeom = new THREE.BoxGeometry(0.20, 7.2, 0.20)
  const crossBracingGeom = new THREE.BoxGeometry(5.1, 0.24, 0.24)
  const pierGeom = new THREE.BoxGeometry(5.8, 22.0, 2.4)

  for (let i = 0; i < rows - 1; i++) {
    const a = samples[i]
    const b = samples[i + 1]
    const midPos = a.pos.clone().add(b.pos).multiplyScalar(0.5)
    tmpFwd.subVectors(b.pos, a.pos).setY(0).normalize()
    tmpLeft.crossVectors(up, tmpFwd).normalize()
    basis.makeBasis(tmpLeft, up, tmpFwd)

    const seg = new THREE.Group()
    seg.position.copy(midPos)
    seg.quaternion.setFromRotationMatrix(basis)

    // Timber-and-steel bridge deck
    const deck = new THREE.Mesh(deckGeom, mats.timberMat)
    deck.position.y = -0.45
    deck.castShadow = true
    deck.receiveShadow = true
    seg.add(deck)

    // Left & right Warren truss girders + diagonal web braces
    for (const side of [-1, 1]) {
      const x = side * 2.52
      const topChord = new THREE.Mesh(topChordGeom, mats.steelBridgeMat)
      topChord.position.set(x, 5.15, 0)
      topChord.castShadow = true
      seg.add(topChord)

      const botChord = new THREE.Mesh(topChordGeom, mats.steelBridgeMat)
      botChord.position.set(x, -0.15, 0)
      seg.add(botChord)

      const post = new THREE.Mesh(postGeom, mats.steelBridgeMat)
      post.position.set(x, 2.5, -2.4)
      post.castShadow = true
      seg.add(post)

      const diag = new THREE.Mesh(diagGeom, mats.steelBridgeMat)
      diag.position.set(x, 2.5, 0)
      diag.rotation.x = i % 2 === 0 ? 0.72 : -0.72
      seg.add(diag)
    }

    // Overhead lateral portal strut connecting left/right top chords
    const portalBar = new THREE.Mesh(crossBracingGeom, mats.steelBridgeMat)
    portalBar.position.set(0, 5.15, -2.4)
    seg.add(portalBar)

    // Stone masonry river piers every 3 segments (~15m)
    if (i % 3 === 0) {
      const pier = new THREE.Mesh(pierGeom, mats.stoneMat)
      pier.position.set(0, -11.5, -2.4)
      pier.castShadow = true
      pier.receiveShadow = true
      seg.add(pier)
    }

    g.add(seg)
  }

  return g
}

/**
 * Real 3D Carved Granite Mountain Tunnel with arched masonry portal walls,
 * vaulted dark interior lining, and warm amber glowing tunnel wall sconces!
 */
export function buildMountainTunnelSegment(
  samples: SplineSample[],
  mats: StructureSharedMaterials
): THREE.Group {
  const g = new THREE.Group()
  g.name = 'MountainTunnel'

  const up = new THREE.Vector3(0, 1, 0)
  const tmpFwd = new THREE.Vector3()
  const tmpLeft = new THREE.Vector3()
  const basis = new THREE.Matrix4()

  // Horseshoe tunnel cross-section: radius 3.4m centered at y = 2.65m (generous clearance for train & pantograph!)
  const archPts: [number, number][] = []
  const segs = 12
  archPts.push([-3.35, -0.3])
  for (let k = 0; k <= segs; k++) {
    const a = Math.PI - (k / segs) * Math.PI
    archPts.push([Math.cos(a) * 3.35, 2.65 + Math.sin(a) * 3.25])
  }
  archPts.push([3.35, -0.3])

  const rows = samples.length
  const cols = archPts.length
  const positions = new Float32Array(rows * cols * 3)
  const indices: number[] = []
  let pIdx = 0
  for (let r = 0; r < rows; r++) {
    const smp = samples[r]
    for (let c = 0; c < cols; c++) {
      const [lat, dy] = archPts[c]
      positions[pIdx++] = smp.pos.x + smp.flatLeft.x * lat
      positions[pIdx++] = smp.pos.y + dy
      positions[pIdx++] = smp.pos.z + smp.flatLeft.z * lat
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const i0 = r * cols + c
      const i1 = i0 + 1
      const i2 = i0 + cols
      const i3 = i2 + 1
      indices.push(i0, i2, i1, i1, i2, i3)
    }
  }

  const vaultGeom = new THREE.BufferGeometry()
  vaultGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  vaultGeom.setIndex(indices)
  vaultGeom.computeVertexNormals()
  const vaultMesh = new THREE.Mesh(vaultGeom, mats.tunnelRockMat)
  g.add(vaultMesh)

  // Warm glowing amber tunnel wall sconces every 15m (3 per 60m chunk)
  const sconceGeom = new THREE.BoxGeometry(0.18, 0.34, 0.14)
  for (let i = 2; i < rows - 1; i += 3) {
    const smp = samples[i]
    tmpFwd.set(smp.tangent.x, 0, smp.tangent.z).normalize()
    tmpLeft.crossVectors(up, tmpFwd).normalize()
    basis.makeBasis(tmpLeft, up, tmpFwd)
    for (const side of [-1, 1]) {
      const sconce = new THREE.Mesh(sconceGeom, mats.warmLampMat)
      sconce.position.set(
        smp.pos.x + smp.flatLeft.x * (side * 3.16),
        smp.pos.y + 2.45,
        smp.pos.z + smp.flatLeft.z * (side * 3.16)
      )
      sconce.quaternion.setFromRotationMatrix(basis)
      g.add(sconce)
    }
  }

  // Dressed ashlar masonry portal headwalls whenever entering or exiting a tunnel!
  const checkPortal = (smpA: SplineSample, smpB: SplineSample) => {
    const isPortalEdge = (smpA.tunnelFactor < 0.45 && smpB.tunnelFactor >= 0.45) ||
      (smpA.tunnelFactor >= 0.45 && smpB.tunnelFactor < 0.45)
    if (!isPortalEdge) return

    const shape = new THREE.Shape()
    shape.moveTo(-6.6, -1.2)
    shape.lineTo(6.6, -1.2)
    shape.lineTo(6.2, 7.6)
    shape.lineTo(-6.2, 7.6)
    shape.closePath()

    const hole = new THREE.Path()
    hole.moveTo(-3.3, -1.2)
    hole.lineTo(-3.3, 2.65)
    hole.absarc(0, 2.65, 3.3, Math.PI, 0, true)
    hole.lineTo(3.3, -1.2)
    hole.closePath()
    shape.holes.push(hole)

    const portalGeom = new THREE.ExtrudeGeometry(shape, { depth: 1.6, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, curveSegments: 14 })
    portalGeom.translate(0, 0, -0.8)
    const portal = new THREE.Mesh(portalGeom, mats.stoneMat)
    tmpFwd.set(smpB.tangent.x, 0, smpB.tangent.z).normalize()
    tmpLeft.crossVectors(up, tmpFwd).normalize()
    basis.makeBasis(tmpLeft, up, tmpFwd)
    portal.position.copy(smpB.pos)
    portal.quaternion.setFromRotationMatrix(basis)
    portal.castShadow = true
    portal.receiveShadow = true
    g.add(portal)
  }

  for (let i = 0; i < rows - 1; i++) {
    checkPortal(samples[i], samples[i + 1])
  }

  return g
}

/**
 * Alpine Timber Snow-Shed Gallery (sloped snow-laden timber roof sheltering rails on steep rock slopes).
 */
export function buildSnowShedSegment(
  samples: SplineSample[],
  mats: StructureSharedMaterials
): THREE.Group {
  const g = new THREE.Group()
  g.name = 'AlpineSnowShed'

  const up = new THREE.Vector3(0, 1, 0)
  const tmpFwd = new THREE.Vector3()
  const tmpLeft = new THREE.Vector3()
  const basis = new THREE.Matrix4()

  const colGeom = new THREE.BoxGeometry(0.32, 6.2, 0.32)
  const roofGeom = new THREE.BoxGeometry(7.2, 0.38, 5.4)
  const snowGeom = new THREE.BoxGeometry(7.0, 0.45, 5.4)
  const backWallGeom = new THREE.BoxGeometry(0.45, 6.2, 5.4)

  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i]
    const b = samples[i + 1]
    if (a.snowShedFactor < 0.35) continue
    const mid = a.pos.clone().add(b.pos).multiplyScalar(0.5)
    tmpFwd.subVectors(b.pos, a.pos).setY(0).normalize()
    tmpLeft.crossVectors(up, tmpFwd).normalize()
    basis.makeBasis(tmpLeft, up, tmpFwd)

    const bay = new THREE.Group()
    bay.position.copy(mid)
    bay.quaternion.setFromRotationMatrix(basis)

    // Solid uphill retaining wall on right (-X), open timber colonnade on scenic left (+X)
    const wall = new THREE.Mesh(backWallGeom, mats.stoneMat)
    wall.position.set(-3.2, 2.8, 0)
    bay.add(wall)

    const col = new THREE.Mesh(colGeom, mats.timberMat)
    col.position.set(3.1, 2.9, -2.2)
    col.castShadow = true
    bay.add(col)

    const roof = new THREE.Mesh(roofGeom, mats.timberMat)
    roof.position.set(0, 6.0, 0)
    roof.rotation.z = -0.18
    roof.castShadow = true
    bay.add(roof)

    const snowTop = new THREE.Mesh(snowGeom, mats.snowCapMat)
    snowTop.position.set(0, 6.36, 0)
    snowTop.rotation.z = -0.18
    bay.add(snowTop)

    g.add(bay)
  }

  return g
}

/**
 * Animated Railway Level Crossing with perpendicular road, red-and-white striped
 * barrier gates that lower on train approach, crossbucks & alternating flashing red lamps!
 */
export function buildLevelCrossing(
  smp: SplineSample,
  mats: StructureSharedMaterials
): { group: THREE.Group; animated: AnimatedCrossing } {
  const g = new THREE.Group()
  g.name = 'RailwayLevelCrossing'

  const up = new THREE.Vector3(0, 1, 0)
  const fwdFlat = new THREE.Vector3(smp.tangent.x, 0, smp.tangent.z).normalize()
  const leftFlat = new THREE.Vector3().crossVectors(up, fwdFlat).normalize()
  const basis = new THREE.Matrix4().makeBasis(leftFlat, up, fwdFlat)
  g.position.copy(smp.pos)
  g.quaternion.setFromRotationMatrix(basis)

  // Crossing road deck spanning perpendicular across the tracks
  const roadMat = new THREE.MeshStandardNodeMaterial({ color: '#454b52', roughness: 0.9, metalness: 0.04 })
  const road = new THREE.Mesh(new THREE.BoxGeometry(36.0, 0.12, 6.4), roadMat)
  road.position.set(0, -0.14, 0)
  road.receiveShadow = true
  g.add(road)

  // Timber flangeway planks right between the steel rails
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 6.6), mats.timberMat)
  deck.position.set(0, -0.05, 0)
  g.add(deck)

  const lampA = new THREE.MeshStandardNodeMaterial({
    color: '#6b1414',
    emissive: '#ff2820',
    emissiveIntensity: 3.6,
    roughness: 0.2
  })
  const lampB = new THREE.MeshStandardNodeMaterial({
    color: '#6b1414',
    emissive: '#ff2820',
    emissiveIntensity: 0.1,
    roughness: 0.2
  })

  const buildGateAssembly = (sideSign: 1 | -1) => {
    const postGroup = new THREE.Group()
    postGroup.position.set(sideSign * 4.4, 0, sideSign * 3.6)

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 4.1, 8), mats.steelBridgeMat)
    mast.position.y = 2.0
    postGroup.add(mast)

    // Classic St. Andrew's crossbuck sign
    const crossA = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 0.06), mats.whitePaintMat)
    crossA.position.set(0, 3.35, 0)
    crossA.rotation.z = 0.65
    const crossB = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 0.06), mats.whitePaintMat)
    crossB.position.set(0, 3.35, 0)
    crossB.rotation.z = -0.65
    postGroup.add(crossA, crossB)

    // Twin alternating red signal heads
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.12), mats.steelBridgeMat)
    bar.position.set(0, 2.65, 0)
    const lA = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), lampA)
    lA.position.set(-0.36, 2.65, 0)
    const lB = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), lampB)
    lB.position.set(0.36, 2.65, 0)
    postGroup.add(bar, lA, lB)

    // Striped barrier arm pivot (rotates around X from vertical up to horizontal lowered across road!)
    const gatePivot = new THREE.Group()
    gatePivot.position.set(0, 1.05, 0)
    const segCount = 6
    const segLen = 0.85
    for (let k = 0; k < segCount; k++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.11, segLen),
        k % 2 === 0 ? mats.redPaintMat : mats.whitePaintMat
      )
      stripe.position.set(0, 0, -sideSign * (k + 0.5) * segLen)
      gatePivot.add(stripe)
    }
    postGroup.add(gatePivot)
    g.add(postGroup)
    return gatePivot
  }

  const gateL = buildGateAssembly(1)
  const gateR = buildGateAssembly(-1)

  return {
    group: g,
    animated: { s: smp.s, gateL, gateR, lampA, lampB }
  }
}

/**
 * Iconic Regional Biome Landmarks:
 * - Fjord Coast: Red-and-White Striped Headland Lighthouse with rotating volumetric beam + wooden boathouses
 * - Autumn Valley: Warm timber & stone valley farmhouse
 * - Aurora Tundra: Hilltop Arctic Observatory Dome with warm glowing slit
 */
export function buildBiomeLandmark(
  kind: 'lighthouse' | 'boathouse' | 'farmhouse' | 'observatory' | 'lantern-hamlet',
  smp: SplineSample,
  lateralM: number,
  mats: StructureSharedMaterials
): { group: THREE.Group; beacon?: AnimatedBeacon } {
  const groundY = sampleCorridorTerrainHeight(
    smp.s,
    lateralM,
    smp.elevation,
    smp.viaductFactor,
    smp.stationFactor,
    smp.fjordWeight,
    smp.tunnelFactor,
    smp.frozenLake
  )
  const g = new THREE.Group()
  g.position.set(
    smp.pos.x + smp.flatRight.x * lateralM,
    groundY,
    smp.pos.z + smp.flatRight.z * lateralM
  )

  if (kind === 'lighthouse') {
    g.name = 'FjordHeadlandLighthouse'
    // Grounded stone headland plinth
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.2, 4.0, 10), mats.stoneMat)
    base.position.y = 0.4
    base.castShadow = true
    g.add(base)

    // Tapered alternating red-and-white Nordic lighthouse bands
    const bands = 5
    for (let b = 0; b < bands; b++) {
      const rBot = 2.4 - b * 0.22
      const rTop = 2.4 - (b + 1) * 0.22
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBot, 3.1, 14),
        b % 2 === 0 ? mats.whitePaintMat : mats.redPaintMat
      )
      seg.position.y = 3.8 + b * 3.05
      seg.castShadow = true
      g.add(seg)
    }

    // Gallery deck, glowing glass lantern room & conical cap
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.65, 0.35, 14), mats.steelBridgeMat)
    gallery.position.y = 18.8
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.08, 2.2, 12), mats.warmLampMat)
    lantern.position.y = 20.0
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.45, 1.9, 12), mats.redPaintMat)
    cap.position.y = 22.0
    g.add(gallery, lantern, cap)

    // Slowly rotating twin volumetric lighthouse beams!
    const rotor = new THREE.Group()
    rotor.position.y = 20.1
    const beamLen = 46
    const coneGeom = new THREE.CylinderGeometry(0.35, 5.2, beamLen, 14, 1, true)
    coneGeom.translate(0, -beamLen * 0.5, 0)
    coneGeom.rotateX(Math.PI / 2)
    const beamA = new THREE.Mesh(coneGeom, mats.beaconConeMat)
    const beamB = new THREE.Mesh(coneGeom, mats.beaconConeMat)
    beamB.rotation.y = Math.PI
    rotor.add(beamA, beamB)
    g.add(rotor)

    return { group: g, beacon: { rotor } }
  }

  if (kind === 'boathouse') {
    g.name = 'FjordBoathouse'
    g.position.y = 0.2
    const pilings = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, 7.6), mats.timberMat)
    pilings.position.y = -1.2
    const body = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.4, 7.2), mats.redPaintMat)
    body.position.y = 1.9
    body.castShadow = true
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 2.4, 4), mats.steelBridgeMat)
    roof.rotation.y = Math.PI / 4
    roof.scale.set(0.95, 1.0, 1.35)
    roof.position.y = 4.7
    const win = new THREE.Mesh(new THREE.BoxGeometry(5.1, 1.1, 1.2), mats.windowGlowMat)
    win.position.y = 2.0
    g.add(pilings, body, roof, win)
    return { group: g }
  }

  if (kind === 'observatory') {
    g.name = 'ArcticObservatoryDome'
    const base = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 6.6, 5.2, 16), mats.stoneMat)
    base.position.y = 1.6
    base.castShadow = true
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.5, 2.6, 16), mats.whitePaintMat)
    drum.position.y = 5.4
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(5.35, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      mats.whitePaintMat
    )
    dome.position.y = 6.6
    dome.castShadow = true
    const slit = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.4, 5.6), mats.warmLampMat)
    slit.position.set(0, 8.9, 1.6)
    slit.rotation.x = 0.28
    g.add(base, drum, dome, slit)
    return { group: g }
  }

  if (kind === 'lantern-hamlet') {
    g.name = 'LanternHillsideHamlet'
    const tiers: [number, number, number, number, number][] = [
      [0, 0, 0, 1.05, 0.12],
      [9.5, 2.2, -7.2, 0.92, -0.22],
      [-8.2, 1.6, 8.4, 0.88, 0.28],
      [15.8, 4.8, 5.2, 0.96, -0.14],
      [-12.5, 4.2, -9.8, 0.84, 0.18]
    ]
    for (let i = 0; i < tiers.length; i++) {
      const [dx, dy, dz, sc, rotY] = tiers[i]
      const chalet = new THREE.Group()
      chalet.position.set(dx, dy, dz)
      chalet.rotation.y = rotY
      chalet.scale.setScalar(sc)

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.2, 8.0), mats.stoneMat)
      plinth.position.y = -1.6
      const bodyMat = i % 2 === 0 ? mats.redPaintMat : mats.timberMat
      const body = new THREE.Mesh(new THREE.BoxGeometry(6.0, 3.8, 7.6), bodyMat)
      body.position.y = 2.1
      body.castShadow = true
      const roof = new THREE.Mesh(new THREE.ConeGeometry(5.5, 2.9, 4), mats.snowCapMat)
      roof.rotation.y = Math.PI / 4
      roof.scale.set(0.96, 1.0, 1.28)
      roof.position.y = 5.35
      const winF = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.15, 7.72), mats.windowGlowMat)
      winF.position.set(0, 2.2, 0)
      const winS1 = new THREE.Mesh(new THREE.BoxGeometry(6.14, 1.15, 1.3), mats.windowGlowMat)
      winS1.position.set(0, 2.2, -1.7)
      const winS2 = new THREE.Mesh(new THREE.BoxGeometry(6.14, 1.15, 1.3), mats.windowGlowMat)
      winS2.position.set(0, 2.2, 1.7)
      chalet.add(plinth, body, roof, winF, winS1, winS2)
      g.add(chalet)

      // Warm hanging street lantern post along terraced lane
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.4, 6), mats.steelBridgeMat)
      post.position.set(dx - 4.2, dy + 1.5, dz + 2.6)
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), mats.warmLampMat)
      globe.position.set(dx - 4.2, dy + 3.25, dz + 2.6)
      g.add(post, globe)
    }
    return { group: g }
  }

  // Autumn Timber Farmhouse
  g.name = 'AutumnFarmhouse'
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(7.8, 3.0, 10.6), mats.stoneMat)
  plinth.position.y = -0.8
  const body = new THREE.Mesh(new THREE.BoxGeometry(7.4, 4.2, 10.2), mats.timberMat)
  body.position.y = 2.5
  body.castShadow = true
  const roof = new THREE.Mesh(new THREE.ConeGeometry(6.4, 3.2, 4), mats.steelBridgeMat)
  roof.rotation.y = Math.PI / 4
  roof.scale.set(0.95, 1.0, 1.32)
  roof.position.y = 6.1
  const winA = new THREE.Mesh(new THREE.BoxGeometry(7.55, 1.3, 1.2), mats.windowGlowMat)
  winA.position.set(0, 2.6, -2.2)
  const winB = new THREE.Mesh(new THREE.BoxGeometry(7.55, 1.3, 1.2), mats.windowGlowMat)
  winB.position.set(0, 2.6, 2.2)
  g.add(plinth, body, roof, winA, winB)
  return { group: g }
}
