import * as THREE from 'three/webgpu'
import { abs, color, float, sin, smoothstep, uniform, uv } from 'three/tsl'
import type { StationPhase } from '../store/trainStore'
import { disposeObject3D } from '../core/disposeUtils'
import { getProceduralTextureLibrary } from '../core/proceduralPbr'
import {
  STATION_SPACING_M,
  getStationDescriptor,
  type StationDescriptor
} from '../world/BiomeRegistry'
import { WorldSpline, sampleCorridorTerrainHeight } from '../world/WorldSpline'

export const PLATFORM_INNER_EDGE_X = -1.68 // Right side (-X in local [left, up, fwd] frame), 0.16m clear of carriage (1.52m)
export const PLATFORM_WIDTH_M = 5.4
export const PLATFORM_LENGTH_M = 90.0
export const PLATFORM_TOP_Y = 0.96

interface BuiltStation {
  descriptor: StationDescriptor
  group: THREE.Group
  signalGreen: THREE.MeshStandardNodeMaterial
  signalAmber: THREE.MeshStandardNodeMaterial
  signalRed: THREE.MeshStandardNodeMaterial
  canopyLights: THREE.PointLight[]
  worldAnchor: THREE.Vector3
  basisQuat: THREE.Quaternion
}

function createStationSignTexture(stationName: string, subtitle: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 128
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.fillStyle = '#18232d'
  ctx.fillRect(0, 0, 512, 128)
  ctx.strokeStyle = '#d1a65e'
  ctx.lineWidth = 4
  ctx.strokeRect(8, 8, 496, 112)

  ctx.fillStyle = '#f6f3ec'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '500 34px "Iowan Old Style", Georgia, serif'
  ctx.fillText(stationName.toUpperCase(), 256, 52)

  ctx.fillStyle = '#d9a55c'
  ctx.font = '500 15px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText(subtitle.toUpperCase(), 256, 92)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function createStationClockTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  ctx.fillStyle = '#f6f1e4'
  ctx.beginPath()
  ctx.arc(128, 128, 116, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = '#1f262e'
  ctx.lineWidth = 8
  ctx.stroke()

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const r0 = i % 3 === 0 ? 84 : 96
    const r1 = 108
    ctx.strokeStyle = '#1f262e'
    ctx.lineWidth = i % 3 === 0 ? 6 : 3
    ctx.beginPath()
    ctx.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0)
    ctx.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1)
    ctx.stroke()
  }

  ctx.strokeStyle = '#1a2026'
  ctx.lineWidth = 7
  ctx.beginPath()
  ctx.moveTo(128, 128)
  ctx.lineTo(170, 155)
  ctx.stroke()

  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(128, 128)
  ctx.lineTo(74, 178)
  ctx.stroke()

  ctx.fillStyle = '#c43e2d'
  ctx.beginPath()
  ctx.arc(128, 128, 8, 0, Math.PI * 2)
  ctx.fill()

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/**
 * Postcard-grade living Nordic stations & surrounding villages across all 5 global biomes.
 */
export class StationManager {
  public readonly group = new THREE.Group()
  private readonly spline: WorldSpline
  private readonly stations = new Map<number, BuiltStation>()

  private readonly uTime = uniform(0.0)
  private readonly uLampGlow = uniform(1.0)
  private readonly uWindowGlow = uniform(1.0)

  private readonly stoneMat: THREE.MeshStandardNodeMaterial
  private readonly safetyYellowMat: THREE.MeshStandardNodeMaterial
  private readonly timberDarkMat: THREE.MeshStandardNodeMaterial
  private readonly timberDeckMat: THREE.MeshStandardNodeMaterial
  private readonly trimWhiteMat: THREE.MeshStandardNodeMaterial
  private readonly roofSnowMat: THREE.MeshStandardNodeMaterial
  private readonly roofSlateMat: THREE.MeshStandardNodeMaterial
  private readonly glassCanopyMat: THREE.MeshStandardNodeMaterial
  private readonly brassMat: THREE.MeshStandardNodeMaterial
  private readonly ironMat: THREE.MeshStandardNodeMaterial
  private readonly lampBulbMat: THREE.MeshStandardNodeMaterial
  private readonly lampHaloMat: THREE.MeshBasicNodeMaterial
  private readonly villageWindowMat: THREE.MeshStandardNodeMaterial
  private readonly smokeMat: THREE.MeshBasicNodeMaterial
  private readonly contactAoMat: THREE.MeshBasicNodeMaterial
  private readonly chaletPalettes: THREE.MeshStandardNodeMaterial[]
  private readonly coatPalettes: THREE.MeshStandardNodeMaterial[]
  private readonly roadMat: THREE.MeshStandardNodeMaterial
  private readonly clockMat: THREE.MeshStandardNodeMaterial

  constructor(spline: WorldSpline) {
    this.spline = spline
    this.group.name = 'StationManager'
    const pbr = getProceduralTextureLibrary()

    this.stoneMat = new THREE.MeshStandardNodeMaterial({
      color: '#89919b',
      map: pbr?.ashlarStone.albedo ?? null,
      normalMap: pbr?.ashlarStone.normal ?? null,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: pbr?.ashlarStone.roughness ?? null,
      roughness: 0.86,
      metalness: 0.05
    })

    this.safetyYellowMat = new THREE.MeshStandardNodeMaterial({
      color: '#dbb052',
      roughness: 0.70,
      metalness: 0.04
    })

    this.timberDarkMat = new THREE.MeshStandardNodeMaterial({
      color: '#4a3322',
      normalMap: pbr?.timberClapboard.normal ?? null,
      roughness: 0.78,
      metalness: 0.05
    })

    this.timberDeckMat = new THREE.MeshStandardNodeMaterial({
      color: '#a88160',
      map: pbr?.timberDeck.albedo ?? null,
      normalMap: pbr?.timberDeck.normal ?? null,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: pbr?.timberDeck.roughness ?? null,
      roughness: 0.76,
      metalness: 0.04
    })

    this.trimWhiteMat = new THREE.MeshStandardNodeMaterial({
      color: '#efeae0',
      roughness: 0.74,
      metalness: 0.02
    })

    this.roofSnowMat = new THREE.MeshStandardNodeMaterial({
      color: '#edf3f9',
      normalMap: pbr?.snowMicro.normal ?? null,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: pbr?.snowMicro.roughness ?? null,
      roughness: 0.74,
      metalness: 0.02
    })

    this.roofSlateMat = new THREE.MeshStandardNodeMaterial({
      color: '#2c3844',
      normalMap: pbr?.ashlarStone.normal ?? null,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.68,
      metalness: 0.16
    })

    this.glassCanopyMat = new THREE.MeshStandardNodeMaterial({
      color: '#a8c4da',
      roughness: 0.16,
      metalness: 0.16,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      side: THREE.DoubleSide
    })

    this.brassMat = new THREE.MeshStandardNodeMaterial({ color: '#d1a65e', roughness: 0.28, metalness: 0.85 })
    this.ironMat = new THREE.MeshStandardNodeMaterial({ color: '#20262d', roughness: 0.54, metalness: 0.68 })
    this.roadMat = new THREE.MeshStandardNodeMaterial({ color: '#454c54', roughness: 0.92, metalness: 0.03 })

    this.lampBulbMat = new THREE.MeshStandardNodeMaterial({ color: '#fff3d6', roughness: 0.22, metalness: 0.04 })
    this.lampBulbMat.emissiveNode = color('#ffc46b').mul(this.uLampGlow.mul(3.8))

    // Soft additive warm volumetric lantern haze cone beneath canopy pendant lamps
    this.lampHaloMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      fog: false
    })
    const haloV = float(1.0).sub(uv().y)
    const haloFalloff = smoothstep(float(0.0), float(0.22), haloV).mul(
      float(1.0).sub(smoothstep(float(0.18), float(1.0), haloV))
    )
    this.lampHaloMat.colorNode = color('#ffca74')
    this.lampHaloMat.opacityNode = haloFalloff.mul(this.uLampGlow).mul(0.16).clamp(0.0, 0.22)

    // Multi-pane glowing muntin windows
    this.villageWindowMat = new THREE.MeshStandardNodeMaterial({
      color: '#f8dfaa',
      map: pbr?.windowMuntin ?? null,
      roughness: 0.22,
      metalness: 0.06
    })
    this.villageWindowMat.emissiveNode = color('#ffbc5e').mul(this.uWindowGlow.mul(2.4))

    // Clapboard-textured Nordic architectural wall palettes
    const makeClapboardMat = (hex: string) =>
      new THREE.MeshStandardNodeMaterial({
        color: hex,
        map: pbr?.timberClapboard.albedo ?? null,
        normalMap: pbr?.timberClapboard.normal ?? null,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: pbr?.timberClapboard.roughness ?? null,
        roughness: 0.80,
        metalness: 0.02
      })

    this.chaletPalettes = [
      makeClapboardMat('#8c382c'), // Classic Nordic Falu red
      makeClapboardMat('#be8846'), // Warm Swedish ochre
      makeClapboardMat('#3b5163'), // Fjord slate blue
      makeClapboardMat('#dcd4c5') // Archival cream timber
    ]

    this.coatPalettes = [
      new THREE.MeshStandardNodeMaterial({ color: '#273a4c', roughness: 0.88 }),
      new THREE.MeshStandardNodeMaterial({ color: '#8f392c', roughness: 0.88 }),
      new THREE.MeshStandardNodeMaterial({ color: '#395543', roughness: 0.88 }),
      new THREE.MeshStandardNodeMaterial({ color: '#b88542', roughness: 0.88 })
    ]

    // Grounded Contact AO skirt material for buildings & station foundations
    this.contactAoMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4
    })
    const aoP = uv().sub(0.5).mul(2.0)
    const qx = abs(aoP.x).sub(0.62).max(0.0)
    const qy = abs(aoP.y).sub(0.62).max(0.0)
    const aoDist = qx.mul(qx).add(qy.mul(qy)).sqrt()
    const aoAlpha = float(1.0).sub(smoothstep(float(0.0), float(0.38), aoDist))
    this.contactAoMat.colorNode = color('#0c131d')
    this.contactAoMat.opacityNode = aoAlpha.mul(0.46)

    // Animated chimney smoke ribbon
    this.smokeMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    })
    const smUv = uv()
    const sway = sin(smUv.y.mul(6.0).sub(this.uTime.mul(1.6))).mul(0.18).mul(smUv.y)
    const cx = abs(smUv.x.sub(0.5).add(sway)).mul(2.0)
    const fx = float(1.0).sub(smoothstep(float(0.0), float(0.9), cx))
    const fy = smoothstep(float(0.0), float(0.18), smUv.y).mul(
      float(1.0).sub(smoothstep(float(0.24), float(1.0), smUv.y))
    )
    this.smokeMat.colorNode = color('#dbe2ea')
    this.smokeMat.opacityNode = fx.mul(fy).mul(0.32)

    const clockTex = createStationClockTexture()
    this.clockMat = new THREE.MeshStandardNodeMaterial({
      color: '#f5efe2',
      map: clockTex,
      roughness: 0.35,
      metalness: 0.05
    })
    this.clockMat.emissiveNode = color('#ffe2ad').mul(this.uLampGlow.mul(0.65))
  }

  public applyOriginShift(delta: THREE.Vector3): void {
    for (const st of this.stations.values()) {
      st.group.position.sub(delta)
      st.worldAnchor.sub(delta)
    }
  }

  public rebuildAround(trainS: number): void {
    for (const st of this.stations.values()) {
      this.group.remove(st.group)
      this.disposeStation(st)
    }
    this.stations.clear()
    this.ensureStationsNear(trainS)
  }

  public update(
    trainS: number,
    elapsed: number,
    daylightFactor: number,
    activePhase: StationPhase,
    activeStationIndex: number
  ): void {
    this.uTime.value = elapsed

    const duskStrength = THREE.MathUtils.clamp((0.88 - daylightFactor) / 0.72, 0.25, 1.0)
    this.uLampGlow.value = THREE.MathUtils.lerp(0.52, 1.4, duskStrength)
    this.uWindowGlow.value = THREE.MathUtils.lerp(0.45, 1.38, duskStrength)

    this.ensureStationsNear(trainS)

    for (const st of this.stations.values()) {
      const isTarget = st.descriptor.index === activeStationIndex
      const isDwelling = isTarget && activePhase === 'dwelling'
      const isApproaching = isTarget && (activePhase === 'approaching' || activePhase === 'braking')
      const isClear = !isDwelling && !isApproaching

      st.signalGreen.emissive.set(isClear ? '#2ae87c' : '#061a0e')
      st.signalGreen.emissiveIntensity = isClear ? 3.2 : 0.1
      st.signalAmber.emissive.set(isApproaching ? '#ffae2b' : '#1a1104')
      st.signalAmber.emissiveIntensity = isApproaching ? 3.4 : 0.1
      st.signalRed.emissive.set(isDwelling ? '#ff3a2d' : '#1a0605')
      st.signalRed.emissiveIntensity = isDwelling ? 3.4 : 0.1

      const distToTrain = Math.abs(st.descriptor.stopS - trainS)
      const activeLight = distToTrain < 260 ? THREE.MathUtils.lerp(1.6, 7.2, duskStrength) : 0
      for (const l of st.canopyLights) {
        l.intensity = activeLight
      }
    }
  }

  /**
   * Cinematic 3/4 Postcard Platform Diorama Camera:
   * Stands gracefully down the platform looking back at the glowing Panorama Lounge & Cafe carriages
   * aligned at the yellow platform edge, framed beneath the timber-truss canopy with warm lamps,
   * railway clock, bundled waiting passengers, clapboard station house, and hillside village!
   */
  public getNearestPlatformCameraPose(trainS: number): {
    station: StationDescriptor
    eye: THREE.Vector3
    look: THREE.Vector3
  } | null {
    let best: BuiltStation | null = null
    let bestDist = Number.POSITIVE_INFINITY
    for (const st of this.stations.values()) {
      const d = Math.abs(st.descriptor.stopS - trainS)
      if (d < bestDist) {
        bestDist = d
        best = st
      }
    }
    if (!best || bestDist > 340) return null

    // Clear of canopy columns (-4.58) and squarely framing Lounge/Cafe glowing windows + station house + clock + passengers!
    const eyeLocal = new THREE.Vector3(-6.0, PLATFORM_TOP_Y + 2.0, 12.8)
    const lookLocal = new THREE.Vector3(-3.2, 2.35, -9.5)
    best.group.updateMatrixWorld(true)
    const eye = eyeLocal.applyMatrix4(best.group.matrixWorld)
    const look = lookLocal.applyMatrix4(best.group.matrixWorld)
    return { station: best.descriptor, eye, look }
  }

  private ensureStationsNear(trainS: number): void {
    const nearestIdx = Math.max(1, Math.round(trainS / STATION_SPACING_M))
    const keepIndices = new Set<number>()
    for (let idx = Math.max(1, nearestIdx - 1); idx <= nearestIdx + 1; idx++) {
      const desc = getStationDescriptor(idx)
      if (Math.abs(desc.stopS - trainS) <= 1350) {
        keepIndices.add(idx)
      }
    }

    for (const [idx, st] of this.stations.entries()) {
      if (!keepIndices.has(idx)) {
        this.group.remove(st.group)
        this.disposeStation(st)
        this.stations.delete(idx)
      }
    }

    for (const idx of keepIndices) {
      if (!this.stations.has(idx)) {
        const built = this.buildStation(getStationDescriptor(idx))
        this.stations.set(idx, built)
        this.group.add(built.group)
      }
    }
  }

  private buildWaitingPassenger(
    x: number,
    z: number,
    yaw: number,
    coatIdx: number,
    hasSuitcase: boolean
  ): THREE.Group {
    const p = new THREE.Group()
    p.position.set(x, PLATFORM_TOP_Y, z)
    p.rotation.y = yaw

    const coatMat = this.coatPalettes[coatIdx % this.coatPalettes.length]
    const scarfMat = this.coatPalettes[(coatIdx + 1) % this.coatPalettes.length]

    // Boots & legs
    const legGeom = new THREE.CylinderGeometry(0.065, 0.058, 0.68, 8)
    const legL = new THREE.Mesh(legGeom, this.ironMat)
    legL.position.set(-0.09, 0.34, 0)
    const legR = new THREE.Mesh(legGeom, this.ironMat)
    legR.position.set(0.09, 0.34, 0)

    // Bundled winter wool overcoat
    const coat = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.78, 10), coatMat)
    coat.position.y = 0.94
    coat.castShadow = true

    // Knit scarf collar & warm head + winter beanie hat
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.045, 6, 12).rotateX(Math.PI / 2), scarfMat)
    scarf.position.y = 1.34
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 8), this.trimWhiteMat)
    head.position.y = 1.50
    const hat = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), coatMat)
    hat.position.y = 1.54
    p.add(legL, legR, coat, scarf, head, hat)

    if (hasSuitcase) {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.52), this.timberDarkMat)
      bag.position.set(0.32, 0.21, 0.05)
      bag.castShadow = true
      p.add(bag)
    }

    return p
  }

  private buildStation(desc: StationDescriptor): BuiltStation {
    const smp = this.spline.sampleLocal(desc.stopS)
    const group = new THREE.Group()
    group.name = `Station_${desc.index}_${desc.name.replace(/\s+/g, '')}`

    const up = new THREE.Vector3(0, 1, 0)
    const fwdFlat = new THREE.Vector3(smp.tangent.x, 0, smp.tangent.z).normalize()
    const leftFlat = new THREE.Vector3().crossVectors(up, fwdFlat).normalize()
    const basis = new THREE.Matrix4().makeBasis(leftFlat, up, fwdFlat)
    group.position.copy(smp.pos)
    group.quaternion.setFromRotationMatrix(basis)

    const isSnowy = desc.snowCover > 0.45
    const roofMat = isSnowy ? this.roofSnowMat : this.roofSlateMat

    // 1. Weathered Ashlar Stone & Timber Deck Platform (localX: -7.08 .. -1.68, zero overlap with carriage!)
    const platCenterX = PLATFORM_INNER_EDGE_X - PLATFORM_WIDTH_M * 0.5
    const platBody = new THREE.Mesh(
      new THREE.BoxGeometry(PLATFORM_WIDTH_M, PLATFORM_TOP_Y + 0.9, PLATFORM_LENGTH_M),
      this.stoneMat
    )
    platBody.position.set(platCenterX, (PLATFORM_TOP_Y - 0.9) * 0.5, -4.0)
    platBody.receiveShadow = true
    platBody.castShadow = true
    group.add(platBody)

    const deckPlanks = new THREE.Mesh(
      new THREE.BoxGeometry(PLATFORM_WIDTH_M - 0.72, 0.045, PLATFORM_LENGTH_M - 1.0),
      this.timberDeckMat
    )
    deckPlanks.position.set(platCenterX - 0.20, PLATFORM_TOP_Y + 0.015, -4.0)
    deckPlanks.receiveShadow = true
    group.add(deckPlanks)

    const safetyEdge = new THREE.Mesh(
      new THREE.BoxGeometry(0.20, 0.035, PLATFORM_LENGTH_M - 0.6),
      this.safetyYellowMat
    )
    safetyEdge.position.set(PLATFORM_INNER_EDGE_X - 0.26, PLATFORM_TOP_Y + 0.02, -4.0)
    group.add(safetyEdge)

    // Soft snowbanks tucked neatly along the outer platform edge in winter biomes
    if (isSnowy) {
      for (const sz of [-28, -14, 16, 26]) {
        const drift = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8), this.roofSnowMat)
        drift.scale.set(0.9, 0.32, 2.2)
        drift.position.set(PLATFORM_INNER_EDGE_X - PLATFORM_WIDTH_M + 0.35, PLATFORM_TOP_Y + 0.14, sz)
        group.add(drift)
      }
    }

    // Sloped stone access ramps at both ends
    const rampGeom = new THREE.BoxGeometry(PLATFORM_WIDTH_M, 0.25, 5.4)
    for (const endSign of [-1, 1]) {
      const ramp = new THREE.Mesh(rampGeom, this.stoneMat)
      ramp.position.set(platCenterX, PLATFORM_TOP_Y * 0.45, -4.0 + endSign * (PLATFORM_LENGTH_M * 0.5 + 2.4))
      ramp.rotation.x = endSign * 0.20
      group.add(ramp)
    }

    // 2. Detailed Timber-Truss Platform Canopy with Knee Braces, Skylight Ridge & Warm Volumetric Lamps
    const canopyLen = 50.0
    const canopyColX = PLATFORM_INNER_EDGE_X - 2.95
    const colGeom = new THREE.BoxGeometry(0.24, 3.7, 0.24)
    const archBeamGeom = new THREE.BoxGeometry(5.1, 0.22, 0.24)
    const braceGeom = new THREE.BoxGeometry(1.15, 0.12, 0.16)
    const haloConeGeom = new THREE.CylinderGeometry(0.14, 1.85, 2.9, 14, 1, true)
    haloConeGeom.translate(0, -1.45, 0)
    const canopyLights: THREE.PointLight[] = []

    for (let cz = -20; cz <= 20; cz += 8) {
      const col = new THREE.Mesh(colGeom, this.timberDarkMat)
      col.position.set(canopyColX, PLATFORM_TOP_Y + 1.85, cz)
      col.castShadow = true
      group.add(col)

      // Stone column plinth shoe
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.35, 0.42), this.stoneMat)
      shoe.position.set(canopyColX, PLATFORM_TOP_Y + 0.18, cz)
      group.add(shoe)

      const beam = new THREE.Mesh(archBeamGeom, this.timberDarkMat)
      beam.position.set(canopyColX + 0.28, PLATFORM_TOP_Y + 3.68, cz)
      beam.rotation.z = 0.08
      beam.castShadow = true
      group.add(beam)

      // Diagonal timber knee-braces supporting the canopy truss
      const braceL = new THREE.Mesh(braceGeom, this.timberDarkMat)
      braceL.position.set(canopyColX + 0.45, PLATFORM_TOP_Y + 3.22, cz)
      braceL.rotation.z = 0.72
      const braceR = new THREE.Mesh(braceGeom, this.timberDarkMat)
      braceR.position.set(canopyColX - 0.45, PLATFORM_TOP_Y + 3.22, cz)
      braceR.rotation.z = -0.72
      group.add(braceL, braceR)

      // Warm hanging tungsten lantern globe + soft volumetric glow cone
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.58, 6), this.ironMat)
      stem.position.set(canopyColX + 1.25, PLATFORM_TOP_Y + 3.36, cz)
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.15, 10), this.ironMat)
      hood.position.set(canopyColX + 1.25, PLATFORM_TOP_Y + 3.06, cz)
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), this.lampBulbMat)
      globe.position.set(canopyColX + 1.25, PLATFORM_TOP_Y + 2.94, cz)
      const halo = new THREE.Mesh(haloConeGeom, this.lampHaloMat)
      halo.position.set(canopyColX + 1.25, PLATFORM_TOP_Y + 2.94, cz)
      group.add(stem, hood, globe, halo)

      if (cz === -12 || cz === 4 || cz === 20) {
        const pt = new THREE.PointLight(0xffc168, 5.2, 24, 1.5)
        pt.position.set(canopyColX + 1.25, PLATFORM_TOP_Y + 2.75, cz)
        group.add(pt)
        canopyLights.push(pt)
      }
    }

    // Translucent glass skylight canopy + snow-dusted overhanging timber roof eaves
    const canopyGlass = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, canopyLen), this.glassCanopyMat)
    canopyGlass.position.set(canopyColX + 0.35, PLATFORM_TOP_Y + 3.82, 0)
    canopyGlass.rotation.z = 0.08
    group.add(canopyGlass)

    const eaveFront = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.14, canopyLen + 0.4), roofMat)
    eaveFront.position.set(canopyColX + 2.1, PLATFORM_TOP_Y + 3.94, 0)
    eaveFront.rotation.z = 0.08
    const eaveBack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, canopyLen + 0.4), roofMat)
    eaveBack.position.set(canopyColX - 1.5, PLATFORM_TOP_Y + 3.68, 0)
    eaveBack.rotation.z = 0.08
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.30, canopyLen + 0.4), this.timberDarkMat)
    fascia.position.set(PLATFORM_INNER_EDGE_X - 0.22, PLATFORM_TOP_Y + 3.94, 0)
    group.add(eaveFront, eaveBack, fascia)

    // 3. Illuminated Station Nameplate & Hanging Double-Sided Analog Railway Clock
    const signTex = createStationSignTexture(desc.name, desc.subtitle)
    const signMat = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      map: signTex,
      roughness: 0.42,
      metalness: 0.05
    })
    signMat.emissiveNode = color('#ffe3b5').mul(this.uLampGlow.mul(0.55))
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.94, 4.0), signMat)
    signBoard.position.set(canopyColX + 0.02, PLATFORM_TOP_Y + 3.12, -2.0)
    group.add(signBoard)

    const clockRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.44, 0.44, 0.16, 18).rotateX(Math.PI / 2),
      this.ironMat
    )
    clockRim.position.set(canopyColX + 1.25, PLATFORM_TOP_Y + 2.75, 4.0)
    const clockFaceF = new THREE.Mesh(new THREE.CircleGeometry(0.38, 18), this.clockMat)
    clockFaceF.position.set(canopyColX + 1.25, PLATFORM_TOP_Y + 2.75, 4.09)
    const clockFaceB = new THREE.Mesh(new THREE.CircleGeometry(0.38, 18), this.clockMat)
    clockFaceB.position.set(canopyColX + 1.25, PLATFORM_TOP_Y + 2.75, 3.91)
    clockFaceB.rotation.y = Math.PI
    group.add(clockRim, clockFaceF, clockFaceB)

    // 4. Waiting Benches, Vintage Brass Luggage Trolley & Cozy Bundled Waiting Passengers!
    const benchSeatGeom = new THREE.BoxGeometry(0.56, 0.08, 2.3)
    const benchBackGeom = new THREE.BoxGeometry(0.08, 0.48, 2.3)
    for (const bz of [-14, -4, 12]) {
      const seat = new THREE.Mesh(benchSeatGeom, this.timberDeckMat)
      seat.position.set(canopyColX - 0.55, PLATFORM_TOP_Y + 0.48, bz)
      const back = new THREE.Mesh(benchBackGeom, this.timberDeckMat)
      back.position.set(canopyColX - 0.80, PLATFORM_TOP_Y + 0.74, bz)
      group.add(seat, back)
    }

    // Luggage trolley with vintage leather suitcases
    const cartDeck = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 1.5), this.timberDarkMat)
    cartDeck.position.set(canopyColX - 0.35, PLATFORM_TOP_Y + 0.28, 1.8)
    const suitcase1 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.74), this.chaletPalettes[0])
    suitcase1.position.set(canopyColX - 0.35, PLATFORM_TOP_Y + 0.49, 1.65)
    const suitcase2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.56), this.chaletPalettes[1])
    suitcase2.position.set(canopyColX - 0.36, PLATFORM_TOP_Y + 0.79, 1.72)
    suitcase2.rotation.y = 0.22
    group.add(cartDeck, suitcase1, suitcase2)

    // Stylized cozy waiting passengers bundled in winter coats & scarves along the platform!
    group.add(
      this.buildWaitingPassenger(PLATFORM_INNER_EDGE_X - 1.55, 5.2, Math.PI * 0.42, 0, true),
      this.buildWaitingPassenger(PLATFORM_INNER_EDGE_X - 2.05, 4.1, Math.PI * 0.55, 1, false),
      this.buildWaitingPassenger(PLATFORM_INNER_EDGE_X - 1.65, -6.4, Math.PI * 0.48, 2, true),
      this.buildWaitingPassenger(PLATFORM_INNER_EDGE_X - 2.3, -10.8, Math.PI * 0.35, 3, false)
    )

    // 5. Animated 3-Aspect Trackside Signal Gantry (+48m ahead)
    const signalGreen = new THREE.MeshStandardNodeMaterial({ color: '#1b5932', emissive: '#2ae87c', emissiveIntensity: 3.0 })
    const signalAmber = new THREE.MeshStandardNodeMaterial({ color: '#593d12', emissive: '#ffae2b', emissiveIntensity: 0.1 })
    const signalRed = new THREE.MeshStandardNodeMaterial({ color: '#591614', emissive: '#ff3a2d', emissiveIntensity: 0.1 })

    const sigGroup = new THREE.Group()
    sigGroup.name = 'SignalGantry'
    sigGroup.position.set(-2.55, 0, 46.5)
    const sigMast = new THREE.Mesh(new THREE.BoxGeometry(0.22, 6.2, 0.22), this.ironMat)
    sigMast.position.y = 3.1
    sigMast.castShadow = true
    const sigBox = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.45, 0.38), this.ironMat)
    sigBox.position.set(0.18, 5.15, 0)
    const lensGeom = new THREE.SphereGeometry(0.13, 10, 8)
    const lRed = new THREE.Mesh(lensGeom, signalRed)
    lRed.position.set(0.18, 5.55, -0.18)
    const lAmber = new THREE.Mesh(lensGeom, signalAmber)
    lAmber.position.set(0.18, 5.15, -0.18)
    const lGreen = new THREE.Mesh(lensGeom, signalGreen)
    lGreen.position.set(0.18, 4.75, -0.18)
    sigGroup.add(sigMast, sigBox, lRed, lAmber, lGreen)
    group.add(sigGroup)

    // 6. Craft Clapboard Nordic Station House & Hillside Village (with white corner trim, muntin windows & Contact AO!)
    const buildNordicHouse = (
      localX: number,
      localZ: number,
      w: number,
      h: number,
      d: number,
      wallMat: THREE.MeshStandardNodeMaterial,
      yaw: number,
      hasChimney: boolean,
      isHeroStationHouse = false
    ) => {
      const latM = -localX
      const groundY =
        sampleCorridorTerrainHeight(
          desc.stopS + localZ,
          latM,
          smp.elevation,
          0,
          1,
          desc.hasPier ? 1 : 0
        ) - smp.elevation

      const hGroup = new THREE.Group()
      hGroup.position.set(localX, groundY, localZ)
      hGroup.rotation.y = yaw

      // Grounded Contact AO skirt anchoring building solidly to snow/ground
      const aoPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(w + 2.4, d + 2.4).rotateX(-Math.PI / 2),
        this.contactAoMat
      )
      aoPlane.position.y = 0.06
      hGroup.add(aoPlane)

      // Weathered ashlar stone foundation plinth plunging 2.8m into slope (zero floating corners!)
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 3.1, d + 0.35), this.stoneMat)
      plinth.position.y = -0.9
      plinth.receiveShadow = true
      hGroup.add(plinth)

      // Vertical timber clapboard walls
      const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat)
      walls.position.y = 0.65 + h * 0.5
      walls.castShadow = true
      walls.receiveShadow = true
      hGroup.add(walls)

      // Crisp Nordic white vertical corner trim boards & fascia belt!
      const trimGeom = new THREE.BoxGeometry(0.18, h + 0.1, 0.18)
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const trim = new THREE.Mesh(trimGeom, this.trimWhiteMat)
          trim.position.set(sx * (w * 0.5 - 0.02), 0.65 + h * 0.5, sz * (d * 0.5 - 0.02))
          hGroup.add(trim)
        }
      }

      // Steep pitched snow/slate gable roof with overhanging eaves
      const roofOverhang = 0.78
      const roofSlopeLen = Math.hypot(w * 0.5 + roofOverhang, h * 0.66)
      const slopeAngle = Math.atan2(h * 0.66, w * 0.5 + roofOverhang)
      const planeGeom = new THREE.BoxGeometry(roofSlopeLen, 0.28, d + roofOverhang * 2)
      const roofL = new THREE.Mesh(planeGeom, roofMat)
      roofL.position.set(-(w * 0.25 + roofOverhang * 0.3), 0.65 + h + h * 0.30, 0)
      roofL.rotation.z = slopeAngle
      roofL.castShadow = true
      const roofR = new THREE.Mesh(planeGeom, roofMat)
      roofR.position.set(w * 0.25 + roofOverhang * 0.3, 0.65 + h + h * 0.30, 0)
      roofR.rotation.z = -slopeAngle
      roofR.castShadow = true
      hGroup.add(roofL, roofR)

      // Gable end fill + crisp white bargeboard trim
      const gableGeom = new THREE.ConeGeometry(w * 0.52, h * 0.68, 4)
      gableGeom.rotateY(Math.PI / 4)
      gableGeom.scale(1.0, 1.0, (d / w) * 0.98)
      const gableFill = new THREE.Mesh(gableGeom, wallMat)
      gableFill.position.y = 0.65 + h + h * 0.32
      hGroup.add(gableFill)

      // Framed multi-pane glowing muntin windows with projecting white wooden frames & sills.
      // On the Hero Station House platform-facing facade (side === +1), leave the central doorway bay (|wz| < 2.6m)
      // open for the recessed entry porch & timber door so the porch beam NEVER crosses in front of any window!
      const winCount = Math.max(2, Math.floor(d / 3.2))
      const winGeom = new THREE.BoxGeometry(0.14, 1.32, 1.02)
      const sillGeom = new THREE.BoxGeometry(0.24, 0.09, 1.18)
      for (let wi = 0; wi < winCount; wi++) {
        const wz = ((wi + 0.5) / winCount - 0.5) * (d - 2.0)
        for (const side of [-1, 1]) {
          if (isHeroStationHouse && side === 1 && Math.abs(wz) < 2.75) continue
          const win = new THREE.Mesh(winGeom, this.villageWindowMat)
          win.position.set(side * (w * 0.5 + 0.02), 0.65 + h * 0.52, wz)
          const sill = new THREE.Mesh(sillGeom, this.trimWhiteMat)
          sill.position.set(side * (w * 0.5 + 0.06), 0.65 + h * 0.52 - 0.69, wz)
          hGroup.add(win, sill)
        }
      }

      // Hero Station House: aligned entrance doorway + timber porch awning strictly over doorway bay (|z| <= 2.15m)
      if (isHeroStationHouse) {
        const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.55, 1.56), this.trimWhiteMat)
        doorFrame.position.set(w * 0.5 + 0.02, 1.92, 0)
        const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.38, 1.32), this.timberDarkMat)
        doorLeaf.position.set(w * 0.5 + 0.04, 1.85, 0)
        const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.72, 0.86), this.villageWindowMat)
        doorGlass.position.set(w * 0.5 + 0.05, 2.48, 0)

        const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.18, 3.9), roofMat)
        porchRoof.position.set(w * 0.5 + 0.85, 3.62, 0)
        porchRoof.rotation.z = -0.18
        const porchFascia = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 3.96), this.trimWhiteMat)
        porchFascia.position.set(w * 0.5 + 1.72, 3.44, 0)
        const porchPostA = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.85, 0.16), this.trimWhiteMat)
        porchPostA.position.set(w * 0.5 + 1.62, 2.02, -1.78)
        const porchPostB = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.85, 0.16), this.trimWhiteMat)
        porchPostB.position.set(w * 0.5 + 1.62, 2.02, 1.78)
        const porchLamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), this.lampBulbMat)
        porchLamp.position.set(w * 0.5 + 0.88, 3.22, 0)
        hGroup.add(doorFrame, doorLeaf, doorGlass, porchRoof, porchFascia, porchPostA, porchPostB, porchLamp)
      }

      if (hasChimney) {
        const chim = new THREE.Mesh(new THREE.BoxGeometry(0.82, 2.4, 0.82), this.stoneMat)
        chim.position.set(w * 0.2, 0.65 + h + h * 0.56, d * 0.22)
        hGroup.add(chim)

        const smoke = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 5.6), this.smokeMat)
        smoke.position.set(w * 0.2, 0.65 + h + h * 0.56 + 3.8, d * 0.22)
        smoke.rotation.y = Math.PI * 0.25
        hGroup.add(smoke)
      }

      group.add(hGroup)
    }

    // Hero Regional Station House directly behind platform center
    const stationHousePalette =
      desc.biomeId === 'fjord-coast' || desc.biomeId === 'aurora-tundra'
        ? this.chaletPalettes[2]
        : desc.biomeId === 'autumn-valley'
          ? this.chaletPalettes[1]
          : this.chaletPalettes[0]
    buildNordicHouse(-12.2, -3.5, 7.4, 4.6, 17.5, stationHousePalette, 0, true, true)

    // Approach village lane behind Station House + warm streetlamps with soft glow
    const road = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 124), this.roadMat)
    road.position.set(-20.0, -0.08, -2.0)
    road.receiveShadow = true
    group.add(road)

    for (let lz = -44; lz <= 44; lz += 15) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.10, 4.7, 8), this.ironMat)
      pole.position.set(-16.6, 2.25, lz)
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), this.lampBulbMat)
      head.position.set(-16.6, 4.65, lz)
      group.add(pole, head)
    }

    // Clustered hillside Nordic village chalets & lantern cottages
    const villageSpecs: [number, number, number, number, number, number, number, boolean][] = [
      [-28.5, -34.0, 6.4, 3.9, 9.4, 1, 0.08, true],
      [-32.0, -16.5, 6.8, 4.2, 10.6, 2, -0.05, true],
      [-29.5, 6.0, 6.0, 3.7, 8.8, 3, 0.12, false],
      [-33.5, 26.0, 6.6, 4.0, 9.8, 0, -0.10, true],
      [-45.0, -24.0, 6.2, 3.9, 9.0, 3, 0.14, true],
      [-47.5, -2.0, 7.2, 4.4, 11.2, 1, -0.06, true],
      [-45.5, 20.0, 5.8, 3.6, 8.6, 2, 0.09, false]
    ]
    for (const [vx, vz, vw, vh, vd, pIdx, yaw, chim] of villageSpecs) {
      buildNordicHouse(
        vx,
        vz,
        vw,
        vh,
        vd,
        this.chaletPalettes[pIdx % this.chaletPalettes.length],
        yaw,
        chim
      )
    }

    // Fjordhaven Pier: Scenic timber coastal ferry quay extending over Beer-Lambert fjord water
    if (desc.hasPier) {
      const pierGroup = new THREE.Group()
      pierGroup.name = 'FjordTimberPier'
      const pierY = -smp.elevation + 1.85
      const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(28.0, 0.26, 5.4), this.timberDeckMat)
      pierDeck.position.set(22.0, pierY, -6.0)
      pierDeck.receiveShadow = true
      pierGroup.add(pierDeck)

      for (let px = 11; px <= 34; px += 4.6) {
        for (const pz of [-8.2, -3.8]) {
          const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 6.5, 8), this.timberDarkMat)
          piling.position.set(px, pierY - 2.9, pz)
          pierGroup.add(piling)
        }
        if (px % 9 < 5) {
          const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 1.35, 8), this.ironMat)
          bollard.position.set(px, pierY + 0.72, -3.6)
          const bLamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), this.lampBulbMat)
          bLamp.position.set(px, pierY + 1.45, -3.6)
          pierGroup.add(bollard, bLamp)
        }
      }

      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.65, 5.6), this.chaletPalettes[0])
      hull.position.set(31.5, -smp.elevation + 0.25, 1.4)
      hull.rotation.y = 0.18
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 1.8), this.trimWhiteMat)
      cabin.position.set(31.5, -smp.elevation + 0.85, 0.8)
      cabin.rotation.y = 0.18
      pierGroup.add(hull, cabin)
      group.add(pierGroup)
    }

    return {
      descriptor: desc,
      group,
      signalGreen,
      signalAmber,
      signalRed,
      canopyLights,
      worldAnchor: smp.pos.clone(),
      basisQuat: group.quaternion.clone()
    }
  }

  private disposeStation(st: BuiltStation): void {
    const sharedMats = new Set<THREE.Material>([
      this.stoneMat,
      this.safetyYellowMat,
      this.timberDarkMat,
      this.timberDeckMat,
      this.trimWhiteMat,
      this.roofSnowMat,
      this.roofSlateMat,
      this.glassCanopyMat,
      this.brassMat,
      this.ironMat,
      this.lampBulbMat,
      this.lampHaloMat,
      this.villageWindowMat,
      this.smokeMat,
      this.contactAoMat,
      this.roadMat,
      this.clockMat,
      ...this.chaletPalettes,
      ...this.coatPalettes
    ])
    st.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose()
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
        for (const m of mats) {
          if (m && !sharedMats.has(m)) m.dispose()
        }
      }
    })
  }

  public dispose(): void {
    for (const st of this.stations.values()) {
      this.disposeStation(st)
    }
    this.stations.clear()
    disposeObject3D(this.group)
  }
}
