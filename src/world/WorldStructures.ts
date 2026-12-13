import * as THREE from 'three/webgpu'
import { abs, color, float, normalView, positionViewDirection, pow, smoothstep, uv } from 'three/tsl'
import type { AssetRegistry, ModelKey } from '../core/Assets'
import { consolidateUntexturedStaticMeshes, mergeStaticMeshesByMaterial } from '../core/Assets'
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
  chaletWallMats: THREE.MeshStandardNodeMaterial[]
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
    metalness: 0.04
  })

  const whitePaintMat = new THREE.MeshStandardNodeMaterial({
    color: '#f2ece1',
    roughness: 0.72,
    metalness: 0.02
  })

  const windowGlowMat = new THREE.MeshStandardNodeMaterial({
    color: '#ffe2a8',
    map: pbr?.windowMuntin ?? null,
    emissive: '#ffbc5e',
    emissiveIntensity: 1.9,
    roughness: 0.25,
    metalness: 0.04
  })

  const makeClap = (hex: string) =>
    new THREE.MeshStandardNodeMaterial({
      color: hex,
      map: pbr?.timberClapboard.albedo ?? null,
      normalMap: pbr?.timberClapboard.normal ?? null,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: pbr?.timberClapboard.roughness ?? null,
      roughness: 0.80,
      metalness: 0.02
    })

  const chaletWallMats = [
    makeClap('#8c382c'),
    makeClap('#be8846'),
    makeClap('#3b5163'),
    makeClap('#dcd4c5')
  ]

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
    beaconConeMat,
    chaletWallMats
  }
}

function bindWorldGlbMaterials(
  root: THREE.Object3D,
  mats: StructureSharedMaterials,
  options?: {
    wallMat?: THREE.MeshStandardNodeMaterial
    hideSnow?: boolean
    castShadow?: boolean
    lampA?: THREE.MeshStandardNodeMaterial
    lampB?: THREE.MeshStandardNodeMaterial
  }
): void {
  const castShadow = options?.castShadow ?? true
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    obj.userData.sharedAssetGeom = true
    obj.castShadow = castShadow
    obj.receiveShadow = true
    const src = Array.isArray(obj.material) ? obj.material[0] : obj.material
    if (!src) return
    const key = (src.name || '').toLowerCase().replace(/\.\d+$/, '')

    if (key === 'wall_primary' && options?.wallMat) {
      obj.material = options.wallMat
    } else if (key === 'stone_ashlar') {
      obj.material = mats.stoneMat
    } else if (key === 'roof_snow') {
      obj.visible = !options?.hideSnow
      obj.material = mats.snowCapMat
    } else if (key === 'window_glow') {
      obj.material = mats.windowGlowMat
      obj.castShadow = false
    } else if (key === 'lamp_glow') {
      obj.material = mats.warmLampMat
      obj.castShadow = false
    } else if (key === 'crossing_lamp_a' && options?.lampA) {
      obj.material = options.lampA
      obj.castShadow = false
    } else if (key === 'crossing_lamp_b' && options?.lampB) {
      obj.material = options.lampB
      obj.castShadow = false
    } else if (key === 'glass_clear' || key === 'glass_canopy') {
      const m = src as THREE.MeshStandardNodeMaterial
      m.transparent = true
      m.depthWrite = false
      m.opacity = 0.30
      m.userData.alwaysTransparent = true
      obj.castShadow = false
    }
  })
}

/**
 * Riveted Steel/Timber Warren Truss Bridge for Autumn Maple & Pine Valley river crossings.
 * Merged by material so each 60m bridge chunk renders in just 3 draw calls!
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

    const deck = new THREE.Mesh(deckGeom, mats.timberMat)
    deck.position.y = -0.45
    deck.castShadow = false
    deck.receiveShadow = true
    seg.add(deck)

    for (const side of [-1, 1]) {
      const x = side * 2.52
      const topChord = new THREE.Mesh(topChordGeom, mats.steelBridgeMat)
      topChord.position.set(x, 5.15, 0)
      topChord.castShadow = true
      const botChord = new THREE.Mesh(topChordGeom, mats.steelBridgeMat)
      botChord.position.set(x, -0.15, 0)
      const post = new THREE.Mesh(postGeom, mats.steelBridgeMat)
      post.position.set(x, 2.5, -2.4)
      post.castShadow = false
      const diag = new THREE.Mesh(diagGeom, mats.steelBridgeMat)
      diag.position.set(x, 2.5, 0)
      diag.rotation.x = i % 2 === 0 ? 0.72 : -0.72
      seg.add(topChord, botChord, post, diag)
    }

    const portalBar = new THREE.Mesh(crossBracingGeom, mats.steelBridgeMat)
    portalBar.position.set(0, 5.15, -2.4)
    seg.add(portalBar)

    if (i % 3 === 0) {
      const pier = new THREE.Mesh(pierGeom, mats.stoneMat)
      pier.position.set(0, -11.5, -2.4)
      pier.castShadow = false
      pier.receiveShadow = true
      seg.add(pier)
    }
    g.add(seg)
  }

  mergeStaticMeshesByMaterial(g)
  deckGeom.dispose()
  topChordGeom.dispose()
  postGeom.dispose()
  diagGeom.dispose()
  crossBracingGeom.dispose()
  pierGeom.dispose()
  return g
}

/**
 * Carved Granite Mountain Tunnel with sculpted Blender cut-stone arched portals (`tunnel-portal.glb`),
 * vaulted dark interior lining & glowing amber wall sconces!
 */
export function buildMountainTunnelSegment(
  samples: SplineSample[],
  mats: StructureSharedMaterials,
  assets?: AssetRegistry | null
): THREE.Group {
  const g = new THREE.Group()
  g.name = 'MountainTunnel'

  const up = new THREE.Vector3(0, 1, 0)
  const tmpFwd = new THREE.Vector3()
  const tmpLeft = new THREE.Vector3()
  const basis = new THREE.Matrix4()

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
  g.add(new THREE.Mesh(vaultGeom, mats.tunnelRockMat))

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

  for (let i = 0; i < rows - 1; i++) {
    const smpA = samples[i]
    const smpB = samples[i + 1]
    const entering = smpA.tunnelFactor < 0.45 && smpB.tunnelFactor >= 0.45
    const exiting = smpA.tunnelFactor >= 0.45 && smpB.tunnelFactor < 0.45
    if (!entering && !exiting) continue

    tmpFwd.set(smpB.tangent.x, 0, smpB.tangent.z).normalize()
    if (entering) tmpFwd.negate()
    tmpLeft.crossVectors(up, tmpFwd).normalize()
    basis.makeBasis(tmpLeft, up, tmpFwd)

    if (assets && assets.hasModel('tunnel-portal')) {
      const portal = assets.cloneModel('tunnel-portal', { cloneMaterials: false })
      bindWorldGlbMaterials(portal, mats, { hideSnow: smpB.snowCover < 0.3, castShadow: false })
      consolidateUntexturedStaticMeshes(portal)
      portal.position.copy(smpB.pos)
      portal.quaternion.setFromRotationMatrix(basis)
      g.add(portal)
    } else {
      const portal = new THREE.Mesh(new THREE.BoxGeometry(12.4, 7.2, 1.5), mats.stoneMat)
      portal.position.set(smpB.pos.x, smpB.pos.y + 3.4, smpB.pos.z)
      portal.quaternion.setFromRotationMatrix(basis)
      g.add(portal)
    }
  }

  mergeStaticMeshesByMaterial(g)
  sconceGeom.dispose()
  return g
}

/**
 * Alpine Timber Snow-Shed Gallery (merged by material for 3 draw calls per segment).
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

    const wall = new THREE.Mesh(backWallGeom, mats.stoneMat)
    wall.position.set(-3.2, 2.8, 0)
    const col = new THREE.Mesh(colGeom, mats.timberMat)
    col.position.set(3.1, 2.9, -2.2)
    col.castShadow = false
    const roof = new THREE.Mesh(roofGeom, mats.timberMat)
    roof.position.set(0, 6.0, 0)
    roof.rotation.z = -0.18
    roof.castShadow = false
    const snowTop = new THREE.Mesh(snowGeom, mats.snowCapMat)
    snowTop.position.set(0, 6.36, 0)
    snowTop.rotation.z = -0.18
    bay.add(wall, col, roof, snowTop)
    g.add(bay)
  }

  mergeStaticMeshesByMaterial(g)
  colGeom.dispose()
  roofGeom.dispose()
  snowGeom.dispose()
  backWallGeom.dispose()
  return g
}

/**
 * Animated Railway Level Crossing using sculpted Blender `level-crossing.glb`
 * with hooded alternating twin red signal lamps, crossbucks, relay box & articulated counterweighted `gate_boom`!
 */
export function buildLevelCrossing(
  smp: SplineSample,
  mats: StructureSharedMaterials,
  assets?: AssetRegistry | null
): { group: THREE.Group; animated: AnimatedCrossing } {
  const g = new THREE.Group()
  g.name = 'RailwayLevelCrossing'

  const up = new THREE.Vector3(0, 1, 0)
  const fwdFlat = new THREE.Vector3(smp.tangent.x, 0, smp.tangent.z).normalize()
  const leftFlat = new THREE.Vector3().crossVectors(up, fwdFlat).normalize()
  const basis = new THREE.Matrix4().makeBasis(leftFlat, up, fwdFlat)
  g.position.copy(smp.pos)
  g.quaternion.setFromRotationMatrix(basis)

  const roadMat = new THREE.MeshStandardNodeMaterial({ color: '#454b52', roughness: 0.9, metalness: 0.04 })
  const road = new THREE.Mesh(new THREE.BoxGeometry(36.0, 0.12, 6.4), roadMat)
  road.position.set(0, -0.14, 0)
  road.receiveShadow = true
  g.add(road)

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

  const buildGateAssembly = (sideSign: 1 | -1): THREE.Object3D => {
    const holder = new THREE.Group()
    holder.position.set(sideSign * 4.4, 0, sideSign * 3.6)
    if (sideSign < 0) holder.rotation.y = Math.PI

    if (assets && assets.hasModel('level-crossing')) {
      const glb = assets.cloneModel('level-crossing', { cloneMaterials: false })
      bindWorldGlbMaterials(glb, mats, { lampA, lampB, castShadow: false })
      const gateNode = glb.getObjectByName('gate_boom') ?? null
      if (gateNode) {
        consolidateUntexturedStaticMeshes(gateNode)
        mergeStaticMeshesByMaterial(gateNode)
      }
      consolidateUntexturedStaticMeshes(glb, { skipNode: (o) => o === gateNode })
      mergeStaticMeshesByMaterial(glb, (o) => o === gateNode)
      holder.add(glb)
      g.add(holder)
      return gateNode ?? holder
    }

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 4.1, 8), mats.steelBridgeMat)
    mast.position.y = 2.0
    const pivot = new THREE.Group()
    pivot.position.set(0, 1.05, 0)
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 5.1), mats.redPaintMat)
    arm.position.z = -2.55
    pivot.add(arm)
    holder.add(mast, pivot)
    g.add(holder)
    return pivot
  }

  const gateL = buildGateAssembly(1)
  const gateR = buildGateAssembly(-1)

  return {
    group: g,
    animated: { s: smp.s, gateL, gateR, lampA, lampB }
  }
}

/**
 * Iconic Regional Biome Landmarks built from Wave 2 Blender GLBs (`lighthouse.glb`, `boathouse.glb`,
 * `observatory.glb`, `chalet-a.glb`, `chalet-b.glb`) with Contact AO footprint tags!
 */
export function buildBiomeLandmark(
  kind: 'lighthouse' | 'boathouse' | 'farmhouse' | 'observatory' | 'lantern-hamlet',
  smp: SplineSample,
  lateralM: number,
  mats: StructureSharedMaterials,
  assets?: AssetRegistry | null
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

  const mountGlb = (
    key: ModelKey,
    opts?: {
      wallMat?: THREE.MeshStandardNodeMaterial
      hideSnow?: boolean
      aoWidth?: number
      aoDepth?: number
      castShadow?: boolean
    }
  ): THREE.Group | null => {
    if (!assets || !assets.hasModel(key)) return null
    const glb = assets.cloneModel(key, { cloneMaterials: false })
    bindWorldGlbMaterials(glb, mats, {
      wallMat: opts?.wallMat,
      hideSnow: opts?.hideSnow,
      castShadow: opts?.castShadow ?? true
    })
    if (opts?.aoWidth && opts?.aoDepth) {
      glb.userData.contactAoFootprint = { width: opts.aoWidth, depth: opts.aoDepth, yOffset: 0.08 }
    }
    consolidateUntexturedStaticMeshes(glb)
    mergeStaticMeshesByMaterial(glb)
    return glb
  }

  if (kind === 'lighthouse') {
    g.name = 'FjordHeadlandLighthouse'
    const lh = mountGlb('lighthouse', { aoWidth: 10.5, aoDepth: 10.5, castShadow: false })
    if (lh) {
      g.add(lh)
    } else {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.2, 18.0, 12), mats.whitePaintMat)
      base.position.y = 9.0
      g.add(base)
    }

    // Slowly rotating twin volumetric lighthouse beams emerging from the Fresnel lantern room (y = 20.6m)!
    const rotor = new THREE.Group()
    rotor.name = 'LighthouseBeamRotor'
    rotor.position.y = 20.6
    const beamLen = 48
    const coneGeom = new THREE.CylinderGeometry(0.35, 5.4, beamLen, 14, 1, true)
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
    g.position.y = 0.05
    const bh = mountGlb('boathouse', {
      wallMat: mats.chaletWallMats[0],
      aoWidth: 8.5,
      aoDepth: 11.2,
      castShadow: false
    })
    if (bh) {
      g.add(bh)
    } else {
      const b = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.4, 7.2), mats.redPaintMat)
      b.position.y = 1.9
      g.add(b)
    }
    return { group: g }
  }

  if (kind === 'observatory') {
    g.name = 'ArcticObservatoryDome'
    const obs = mountGlb('observatory', { aoWidth: 14.5, aoDepth: 14.5, castShadow: false })
    if (obs) {
      g.add(obs)
    } else {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.2, 6.0, 14), mats.stoneMat)
      base.position.y = 3.0
      g.add(base)
    }
    return { group: g }
  }

  if (kind === 'lantern-hamlet') {
    g.name = 'LanternHillsideHamlet'
    const tiers: [number, number, number, number, number][] = [
      [0, 0, 0, 1.02, 0.12],
      [10.2, 2.4, -7.8, 0.92, -0.22],
      [-8.8, 1.8, 8.6, 0.88, 0.28],
      [16.4, 4.9, 5.4, 0.96, -0.14],
      [-13.0, 4.2, -10.2, 0.86, 0.18]
    ]
    const postGeom = new THREE.CylinderGeometry(0.06, 0.08, 3.4, 6)
    const globeGeom = new THREE.SphereGeometry(0.24, 8, 8)
    for (let i = 0; i < tiers.length; i++) {
      const [dx, dy, dz, sc, rotY] = tiers[i]
      const key: ModelKey = i % 2 === 0 ? 'chalet-a' : 'chalet-b'
      const chalet = mountGlb(key, {
        wallMat: mats.chaletWallMats[i % mats.chaletWallMats.length],
        hideSnow: false,
        aoWidth: 8.6 * sc,
        aoDepth: 11.6 * sc,
        castShadow: false
      })
      if (chalet) {
        chalet.position.set(dx, dy, dz)
        chalet.rotation.y = rotY
        chalet.scale.setScalar(sc)
        g.add(chalet)
      }
      const post = new THREE.Mesh(postGeom, mats.steelBridgeMat)
      post.position.set(dx - 4.4, dy + 1.5, dz + 2.8)
      const globe = new THREE.Mesh(globeGeom, mats.warmLampMat)
      globe.position.set(dx - 4.4, dy + 3.25, dz + 2.8)
      g.add(post, globe)
    }
    consolidateUntexturedStaticMeshes(g)
    mergeStaticMeshesByMaterial(g)
    postGeom.dispose()
    globeGeom.dispose()
    return { group: g }
  }

  // Autumn Valley Timber Farmhouse (`chalet-b.glb`, no snow cap!)
  g.name = 'AutumnFarmhouse'
  const fh = mountGlb('chalet-b', {
    wallMat: mats.chaletWallMats[1],
    hideSnow: true,
    aoWidth: 9.2,
    aoDepth: 12.6,
    castShadow: false
  })
  if (fh) {
    fh.scale.setScalar(1.08)
    g.add(fh)
  } else {
    const b = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.2, 10.0), mats.timberMat)
    b.position.y = 2.1
    g.add(b)
  }
  return { group: g }
}
