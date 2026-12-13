import * as THREE from 'three/webgpu'
import { abs, color, float, sin, smoothstep, uniform, uv } from 'three/tsl'
import type { StationPhase } from '../store/trainStore'
import { disposeObject3D } from '../core/disposeUtils'
import {
  STATION_SPACING_M,
  getStationDescriptor,
  type StationDescriptor
} from '../world/BiomeRegistry'
import { WorldSpline, sampleCorridorTerrainHeight } from '../world/WorldSpline'

export const PLATFORM_INNER_EDGE_X = -1.68 // Right side (-X in local [left, up, fwd] frame), 0.16m clear of carriage (1.52m)!
export const PLATFORM_WIDTH_M = 5.2
export const PLATFORM_LENGTH_M = 88.0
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

  ctx.fillStyle = '#1b2630'
  ctx.fillRect(0, 0, 512, 128)
  ctx.strokeStyle = '#c89e57'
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
    const r0 = i % 3 === 0 ? 86 : 96
    const r1 = 108
    ctx.strokeStyle = '#1f262e'
    ctx.lineWidth = i % 3 === 0 ? 6 : 3
    ctx.beginPath()
    ctx.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0)
    ctx.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1)
    ctx.stroke()
  }

  // Classic railway hands (4:40)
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
 * Streams and animates complete living Nordic stations & surrounding villages
 * along the infinite railway spline (spaced every 2400m).
 */
export class StationManager {
  public readonly group = new THREE.Group()
  private readonly spline: WorldSpline
  private readonly stations = new Map<number, BuiltStation>()

  // Shared station & village materials
  private readonly uTime = uniform(0.0)
  private readonly uLampGlow = uniform(1.0)
  private readonly uWindowGlow = uniform(1.0)

  private readonly stoneMat: THREE.MeshStandardNodeMaterial
  private readonly safetyYellowMat: THREE.MeshStandardNodeMaterial
  private readonly timberDarkMat: THREE.MeshStandardNodeMaterial
  private readonly timberWarmMat: THREE.MeshStandardNodeMaterial
  private readonly roofSnowMat: THREE.MeshStandardNodeMaterial
  private readonly roofSlateMat: THREE.MeshStandardNodeMaterial
  private readonly glassCanopyMat: THREE.MeshStandardNodeMaterial
  private readonly brassMat: THREE.MeshStandardNodeMaterial
  private readonly ironMat: THREE.MeshStandardNodeMaterial
  private readonly lampBulbMat: THREE.MeshStandardNodeMaterial
  private readonly villageWindowMat: THREE.MeshStandardNodeMaterial
  private readonly smokeMat: THREE.MeshBasicNodeMaterial
  private readonly chaletPalettes: THREE.MeshStandardNodeMaterial[]
  private readonly roadMat: THREE.MeshStandardNodeMaterial
  private readonly clockMat: THREE.MeshStandardNodeMaterial

  constructor(spline: WorldSpline) {
    this.spline = spline
    this.group.name = 'StationManager'

    this.stoneMat = new THREE.MeshStandardNodeMaterial({ color: '#78808a', roughness: 0.88, metalness: 0.05 })
    this.safetyYellowMat = new THREE.MeshStandardNodeMaterial({ color: '#d4a64a', roughness: 0.72, metalness: 0.04 })
    this.timberDarkMat = new THREE.MeshStandardNodeMaterial({ color: '#4c3525', roughness: 0.78, metalness: 0.05 })
    this.timberWarmMat = new THREE.MeshStandardNodeMaterial({ color: '#8a5d3b', roughness: 0.72, metalness: 0.04 })
    this.roofSnowMat = new THREE.MeshStandardNodeMaterial({ color: '#e6eef6', roughness: 0.80, metalness: 0.02 })
    this.roofSlateMat = new THREE.MeshStandardNodeMaterial({ color: '#2b3642', roughness: 0.68, metalness: 0.16 })
    this.glassCanopyMat = new THREE.MeshStandardNodeMaterial({
      color: '#a8c2d6',
      roughness: 0.18,
      metalness: 0.15,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide
    })
    this.brassMat = new THREE.MeshStandardNodeMaterial({ color: '#c89e57', roughness: 0.30, metalness: 0.82 })
    this.ironMat = new THREE.MeshStandardNodeMaterial({ color: '#22282e', roughness: 0.56, metalness: 0.65 })
    this.roadMat = new THREE.MeshStandardNodeMaterial({ color: '#495058', roughness: 0.92, metalness: 0.03 })

    this.lampBulbMat = new THREE.MeshStandardNodeMaterial({ color: '#fff0cf', roughness: 0.25, metalness: 0.05 })
    this.lampBulbMat.emissiveNode = color('#ffc46b').mul(this.uLampGlow.mul(3.6))

    this.villageWindowMat = new THREE.MeshStandardNodeMaterial({ color: '#f7d89d', roughness: 0.22, metalness: 0.08 })
    this.villageWindowMat.emissiveNode = color('#ffb85c').mul(this.uWindowGlow.mul(2.8))

    this.chaletPalettes = [
      new THREE.MeshStandardNodeMaterial({ color: '#7d342a', roughness: 0.80, metalness: 0.02 }), // Nordic Falu red
      new THREE.MeshStandardNodeMaterial({ color: '#b48244', roughness: 0.78, metalness: 0.02 }), // Warm ochre
      new THREE.MeshStandardNodeMaterial({ color: '#394c5c', roughness: 0.76, metalness: 0.04 }), // Fjord slate
      new THREE.MeshStandardNodeMaterial({ color: '#d8cfc0', roughness: 0.82, metalness: 0.02 }) // Warm archival cream
    ]

    // Gentle animated chimney smoke ribbon
    this.smokeMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    })
    const smUv = uv()
    const sway = sin(smUv.y.mul(6.0).sub(this.uTime.mul(1.6))).mul(0.18).mul(smUv.y)
    const cx = abs(smUv.x.sub(0.5).add(sway)).mul(2.0)
    const fx = float(1.0).sub(smoothstep(float(0.0), float(0.9), cx))
    const fy = smoothstep(float(0.0), float(0.18), smUv.y).mul(smoothstep(float(1.0), float(0.24), smUv.y))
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

    // Warm station canopies & village windows glow richly at golden hour, dusk, and night (and softly in snow/day)
    const duskStrength = THREE.MathUtils.clamp((0.88 - daylightFactor) / 0.72, 0.25, 1.0)
    this.uLampGlow.value = THREE.MathUtils.lerp(0.45, 1.35, duskStrength)
    this.uWindowGlow.value = THREE.MathUtils.lerp(0.38, 1.35, duskStrength)

    this.ensureStationsNear(trainS)

    // Update signal gantry aspects & practical canopy light intensities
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
      const activeLight = distToTrain < 260 ? THREE.MathUtils.lerp(1.2, 6.5, duskStrength) : 0
      for (const l of st.canopyLights) {
        l.intensity = activeLight
      }
    }
  }

  /**
   * Return an atmospheric ground-level platform vantage point when near a station.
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

    // Stand cleanly on the open front platform deck (x = -3.05, z = 29.5 — well clear of canopy columns at x = -4.58!)
    // looking diagonally back along the locomotive prow, glowing carriages, vaulted canopy, station sign, clock & hillside village!
    const eyeLocal = new THREE.Vector3(-3.05, PLATFORM_TOP_Y + 2.05, 31.5)
    const lookLocal = new THREE.Vector3(-4.2, 2.75, -2.5)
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

  private buildStation(desc: StationDescriptor): BuiltStation {
    const smp = this.spline.sampleLocal(desc.stopS)
    const group = new THREE.Group()
    group.name = `Station_${desc.index}_${desc.name.replace(/\s+/g, '')}`

    // Place station strictly level on the flat straight station zone using det=+1 basis [flatLeft, up, fwdFlat]
    const up = new THREE.Vector3(0, 1, 0)
    const fwdFlat = new THREE.Vector3(smp.tangent.x, 0, smp.tangent.z).normalize()
    const leftFlat = new THREE.Vector3().crossVectors(up, fwdFlat).normalize()
    const basis = new THREE.Matrix4().makeBasis(leftFlat, up, fwdFlat)
    group.position.copy(smp.pos)
    group.quaternion.setFromRotationMatrix(basis)

    const isSnowy = desc.biomeId === 'nordic-alpine'
    const roofMat = isSnowy ? this.roofSnowMat : this.roofSlateMat

    // 1. Raised Stone & Timber Platform (localX: -6.88 .. -1.68, zero clipping with carriage at -1.52!)
    const platCenterX = PLATFORM_INNER_EDGE_X - PLATFORM_WIDTH_M * 0.5
    const platBody = new THREE.Mesh(
      new THREE.BoxGeometry(PLATFORM_WIDTH_M, PLATFORM_TOP_Y + 0.85, PLATFORM_LENGTH_M),
      this.stoneMat
    )
    platBody.position.set(platCenterX, (PLATFORM_TOP_Y - 0.85) * 0.5, -4.0)
    platBody.receiveShadow = true
    platBody.castShadow = true
    group.add(platBody)

    // Warm timber platform deck inlay + crisp yellow safety tactile edge
    const deckPlanks = new THREE.Mesh(
      new THREE.BoxGeometry(PLATFORM_WIDTH_M - 0.85, 0.04, PLATFORM_LENGTH_M - 1.2),
      this.timberWarmMat
    )
    deckPlanks.position.set(platCenterX - 0.25, PLATFORM_TOP_Y + 0.01, -4.0)
    deckPlanks.receiveShadow = true
    group.add(deckPlanks)

    const safetyEdge = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.03, PLATFORM_LENGTH_M - 0.6),
      this.safetyYellowMat
    )
    safetyEdge.position.set(PLATFORM_INNER_EDGE_X - 0.24, PLATFORM_TOP_Y + 0.015, -4.0)
    group.add(safetyEdge)

    // Sloped platform access ramps at both ends
    const rampGeom = new THREE.BoxGeometry(PLATFORM_WIDTH_M, 0.25, 5.4)
    for (const endSign of [-1, 1]) {
      const ramp = new THREE.Mesh(rampGeom, this.stoneMat)
      ramp.position.set(platCenterX, PLATFORM_TOP_Y * 0.45, -4.0 + endSign * (PLATFORM_LENGTH_M * 0.5 + 2.4))
      ramp.rotation.x = endSign * 0.20
      group.add(ramp)
    }

    // 2. Vaulted Timber-and-Glass Platform Canopy (z: -24 .. +24)
    const canopyLen = 48.0
    const canopyColX = PLATFORM_INNER_EDGE_X - 2.9
    const colGeom = new THREE.BoxGeometry(0.24, 3.65, 0.24)
    const archBeamGeom = new THREE.BoxGeometry(4.8, 0.22, 0.24)
    const canopyLights: THREE.PointLight[] = []

    for (let cz = -20; cz <= 20; cz += 8) {
      const col = new THREE.Mesh(colGeom, this.timberDarkMat)
      col.position.set(canopyColX, PLATFORM_TOP_Y + 1.82, cz)
      col.castShadow = true
      group.add(col)

      const beam = new THREE.Mesh(archBeamGeom, this.timberDarkMat)
      beam.position.set(canopyColX + 0.25, PLATFORM_TOP_Y + 3.65, cz)
      beam.rotation.z = 0.08
      beam.castShadow = true
      group.add(beam)

      // Warm hanging tungsten lantern globe under every canopy bay
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.55, 6), this.ironMat)
      stem.position.set(canopyColX + 1.15, PLATFORM_TOP_Y + 3.35, cz)
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.14, 10), this.ironMat)
      hood.position.set(canopyColX + 1.15, PLATFORM_TOP_Y + 3.06, cz)
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), this.lampBulbMat)
      globe.position.set(canopyColX + 1.15, PLATFORM_TOP_Y + 2.94, cz)
      group.add(stem, hood, globe)

      // Mount 3 warm practical canopy PointLights across the station length
      if (cz === -12 || cz === 4 || cz === 20) {
        const pt = new THREE.PointLight(0xffc168, 4.5, 22, 1.55)
        pt.position.set(canopyColX + 1.2, PLATFORM_TOP_Y + 2.75, cz)
        group.add(pt)
        canopyLights.push(pt)
      }
    }

    // Translucent glass skylight canopy roof + solid snow-dusted timber ridge beams
    const canopyGlass = new THREE.Mesh(
      new THREE.BoxGeometry(4.75, 0.06, canopyLen),
      this.glassCanopyMat
    )
    canopyGlass.position.set(canopyColX + 0.25, PLATFORM_TOP_Y + 3.78, 0)
    canopyGlass.rotation.z = 0.08
    group.add(canopyGlass)

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, canopyLen), this.timberDarkMat)
    fascia.position.set(PLATFORM_INNER_EDGE_X - 0.35, PLATFORM_TOP_Y + 3.88, 0)
    group.add(fascia)

    // 3. Illuminated Station Name Board & Double-Sided Analog Clock
    const signTex = createStationSignTexture(desc.name, desc.subtitle)
    const signMat = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      map: signTex,
      roughness: 0.42,
      metalness: 0.05
    })
    signMat.emissiveNode = color('#ffe3b5').mul(this.uLampGlow.mul(0.55))
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 3.8), signMat)
    signBoard.position.set(canopyColX + 0.05, PLATFORM_TOP_Y + 3.12, 0)
    group.add(signBoard)

    // Suspended double-sided railway clock facing down the platform
    const clockRim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.16, 18).rotateX(Math.PI / 2),
      this.ironMat
    )
    clockRim.position.set(canopyColX + 1.25, PLATFORM_TOP_Y + 2.85, 8.0)
    const clockFaceF = new THREE.Mesh(new THREE.CircleGeometry(0.36, 18), this.clockMat)
    clockFaceF.position.set(canopyColX + 1.25, PLATFORM_TOP_Y + 2.85, 8.09)
    const clockFaceB = new THREE.Mesh(new THREE.CircleGeometry(0.36, 18), this.clockMat)
    clockFaceB.position.set(canopyColX + 1.25, PLATFORM_TOP_Y + 2.85, 7.91)
    clockFaceB.rotation.y = Math.PI
    group.add(clockRim, clockFaceF, clockFaceB)

    // 4. Platform Waiting Benches & Vintage Brass Luggage Cart
    const benchSeatGeom = new THREE.BoxGeometry(0.56, 0.08, 2.2)
    const benchBackGeom = new THREE.BoxGeometry(0.08, 0.48, 2.2)
    for (const bz of [-14, -4, 12]) {
      const seat = new THREE.Mesh(benchSeatGeom, this.timberWarmMat)
      seat.position.set(canopyColX - 0.55, PLATFORM_TOP_Y + 0.48, bz)
      const back = new THREE.Mesh(benchBackGeom, this.timberWarmMat)
      back.position.set(canopyColX - 0.80, PLATFORM_TOP_Y + 0.74, bz)
      group.add(seat, back)
    }

    // Luggage cart with stacked vintage leather valises
    const cartDeck = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 1.45), this.timberDarkMat)
    cartDeck.position.set(canopyColX - 0.3, PLATFORM_TOP_Y + 0.28, 5.2)
    const suitcase1 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.72), this.chaletPalettes[0])
    suitcase1.position.set(canopyColX - 0.3, PLATFORM_TOP_Y + 0.49, 5.05)
    const suitcase2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.54), this.chaletPalettes[1])
    suitcase2.position.set(canopyColX - 0.32, PLATFORM_TOP_Y + 0.79, 5.10)
    suitcase2.rotation.y = 0.24
    group.add(cartDeck, suitcase1, suitcase2)

    // 5. Animated 3-Aspect Trackside Signal Gantry (+48m ahead of station center)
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

    // 6. Gabled Nordic Timber Station House & Surrounding Hillside Village!
    const buildNordicHouse = (
      localX: number,
      localZ: number,
      w: number,
      h: number,
      d: number,
      wallMat: THREE.MeshStandardNodeMaterial,
      yaw: number,
      hasChimney: boolean
    ) => {
      // Sample exact graded terrain height in station coordinates (+lateralM = -localX!)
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

      // Grounded stone foundation plinth extending 2.4m into hillside so zero corners float!
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 2.8, d + 0.3), this.stoneMat)
      plinth.position.y = -0.9
      plinth.receiveShadow = true
      hGroup.add(plinth)

      // Timber walls
      const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat)
      walls.position.y = 0.5 + h * 0.5
      walls.castShadow = true
      walls.receiveShadow = true
      hGroup.add(walls)

      // Steep pitched Nordic gable roof (prism via 4-sided rotated cylinder/extrude approximation with twin roof planes)
      const roofOverhang = 0.65
      const roofSlopeLen = Math.hypot(w * 0.5 + roofOverhang, h * 0.65)
      const slopeAngle = Math.atan2(h * 0.65, w * 0.5 + roofOverhang)
      const planeGeom = new THREE.BoxGeometry(roofSlopeLen, 0.24, d + roofOverhang * 2)
      const roofL = new THREE.Mesh(planeGeom, roofMat)
      roofL.position.set(-(w * 0.25 + roofOverhang * 0.3), 0.5 + h + h * 0.30, 0)
      roofL.rotation.z = slopeAngle
      roofL.castShadow = true
      const roofR = new THREE.Mesh(planeGeom, roofMat)
      roofR.position.set(w * 0.25 + roofOverhang * 0.3, 0.5 + h + h * 0.30, 0)
      roofR.rotation.z = -slopeAngle
      roofR.castShadow = true
      hGroup.add(roofL, roofR)

      // Triangular gable end caps
      const gableGeom = new THREE.ConeGeometry(w * 0.52, h * 0.68, 4)
      gableGeom.rotateY(Math.PI / 4)
      gableGeom.scale(1.0, 1.0, (d / w) * 0.98)
      const gableFill = new THREE.Mesh(gableGeom, wallMat)
      gableFill.position.y = 0.5 + h + h * 0.32
      hGroup.add(gableFill)

      // Glowing warm amber windows along both faces
      const winCount = Math.max(2, Math.floor(d / 3.4))
      const winGeom = new THREE.BoxGeometry(0.12, 1.25, 0.95)
      for (let wi = 0; wi < winCount; wi++) {
        const wz = ((wi + 0.5) / winCount - 0.5) * (d - 1.8)
        for (const side of [-1, 1]) {
          const win = new THREE.Mesh(winGeom, this.villageWindowMat)
          win.position.set(side * (w * 0.5 + 0.02), 0.5 + h * 0.52, wz)
          hGroup.add(win)
        }
      }

      if (hasChimney) {
        const chim = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.2, 0.75), this.stoneMat)
        chim.position.set(w * 0.2, 0.5 + h + h * 0.55, d * 0.22)
        hGroup.add(chim)

        const smoke = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 5.2), this.smokeMat)
        smoke.position.set(w * 0.2, 0.5 + h + h * 0.55 + 3.6, d * 0.22)
        smoke.rotation.y = Math.PI * 0.25
        hGroup.add(smoke)
      }

      group.add(hGroup)
    }

    // Hero Station House directly behind platform center
    buildNordicHouse(-11.8, -2.0, 7.2, 4.4, 16.5, this.chaletPalettes[0], 0, true)

    // Approach street running behind Station House + warm streetlamps
    const road = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 118), this.roadMat)
    road.position.set(-19.5, -0.08, -2.0)
    road.receiveShadow = true
    group.add(road)

    for (let lz = -44; lz <= 44; lz += 16) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.10, 4.6, 8), this.ironMat)
      pole.position.set(-16.2, 2.2, lz)
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), this.lampBulbMat)
      head.position.set(-16.2, 4.6, lz)
      group.add(pole, head)
    }

    // Clustered hillside Nordic village chalets & cottages
    const villageSpecs: [number, number, number, number, number, number, number, boolean][] = [
      [-28.0, -34.0, 6.2, 3.8, 9.2, 1, 0.08, true],
      [-31.5, -16.5, 6.8, 4.2, 10.4, 2, -0.05, true],
      [-29.0, 6.0, 5.8, 3.6, 8.6, 3, 0.12, false],
      [-33.0, 26.0, 6.6, 4.0, 9.8, 0, -0.10, true],
      [-44.5, -24.0, 6.0, 3.8, 8.8, 3, 0.14, true],
      [-47.0, -2.0, 7.2, 4.4, 11.0, 1, -0.06, true],
      [-45.0, 20.0, 5.8, 3.5, 8.4, 2, 0.09, false]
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

    // Fjordhaven Pier: Scenic timber coastal pier extending over emerald fjord water on opposite (+X) side!
    if (desc.hasPier) {
      const pierGroup = new THREE.Group()
      pierGroup.name = 'FjordTimberPier'
      const pierY = -smp.elevation + 1.85
      const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(28.0, 0.26, 5.4), this.timberWarmMat)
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

      // Moored wooden Nordic fjord boat beside pier
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.65, 5.6), this.chaletPalettes[0])
      hull.position.set(31.5, -smp.elevation + 0.25, 1.4)
      hull.rotation.y = 0.18
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 1.8), this.chaletPalettes[3])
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
      this.timberWarmMat,
      this.roofSnowMat,
      this.roofSlateMat,
      this.glassCanopyMat,
      this.brassMat,
      this.ironMat,
      this.lampBulbMat,
      this.villageWindowMat,
      this.smokeMat,
      this.roadMat,
      this.clockMat,
      ...this.chaletPalettes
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
