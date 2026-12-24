import * as THREE from 'three/webgpu'
import { SOUTH } from '../world/boston/BostonService'
import { portlandStops } from '../world/boston/portlandStops'
import { PROVIDENCE } from '../world/boston/BostonService'
import { GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { sectionAhead } from '../world/openStations'
import type { StationPhase } from '../store/trainStore'

// Motion supplies one-based, lap-aware station numbers.
export function pidItinerary(anchor: number, local: boolean, heading: 1 | -1 = 1) {
  const count = GLOBAL_STATIONS.length
  const index = ((anchor - 1) % count + count) % count
  const remaining = (PROVIDENCE - 1 - index + count) % count
  const route = local || index === SOUTH - 1
    ? portlandStops.slice(index - (SOUTH - 1))
    : sectionAhead(index, heading)?.slice(0, 5).map((i) => GLOBAL_STATIONS[i])
      ?? Array.from({ length: 1 + Math.min(4, remaining) }, (_, i) => GLOBAL_STATIONS[(index + i) % count])
  return { headerStation: route[0], stops: route.slice(1, -1), terminus: route[route.length - 1], atEnd: route.length === 1 }
}

export interface SbbPidRouteState {
  bostonDeparture?: boolean
  heading?: 1 | -1
  currentStationIndex: number | null
  nextStationIndex: number
  nextStationDistanceM: number
  speedMs: number
  localSolarTime: number
  phase: StationPhase
  /** Minutes to the next stop of the timetable, where the line has one. */
  rideMin?: number
}

/**
 * Live Ceiling-Mounted SBB Giruno Blue/White Passenger Information Display (`SbbPidDisplay`):
 * Faithfully styled after real SBB Giruno overhead route screens (`03` & `04`):
 *   - SBB deep cobalt blue header (`#163a84`) with red `EC` badge & live station/destination title
 *   - Crisp light ice-blue route panel (`#e9f2fb`) with vertical stop timeline & live clock ETAs
 *   - Miniature Swiss Railway Clock (white dial, crisp black ticks, red paddle second hand)
 *
 * Performance contract:
 *   - Single pooled `512×256` CanvasTexture & single double-sided screen quad (1 draw call!)
 *   - Redrawn ONLY when station, phase, clock minute, or ETA minute actually changes (zero per-frame allocations!)
 *   - Graceful headless no-op in Node/Vitest environments without DOM `<canvas>`.
 */
export class SbbPidDisplay {
  public readonly group = new THREE.Group()
  private readonly canvas: HTMLCanvasElement | null = null
  private readonly ctx: CanvasRenderingContext2D | null = null
  private readonly texture: THREE.CanvasTexture | null = null
  private readonly screenMat: THREE.MeshBasicNodeMaterial
  private lastRenderKey = ''

  constructor(bezelMat: THREE.Material, aluMat: THREE.Material, private readonly operator = 'SBB CFF FFS', private readonly cabin = '1st Class') {
    this.group.name = 'SbbCeilingPidDisplay'

    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas')
      c.width = 512
      c.height = 256
      const ctx = c.getContext('2d')
      if (ctx) {
        this.canvas = c
        this.ctx = ctx
        const tex = new THREE.CanvasTexture(c)
        tex.colorSpace = THREE.SRGBColorSpace
        tex.anisotropy = 8
        tex.minFilter = THREE.LinearMipmapLinearFilter
        tex.magFilter = THREE.LinearFilter
        this.texture = tex
      }
    }

    this.screenMat = new THREE.MeshBasicNodeMaterial({
      color: '#ffffff',
      map: this.texture,
      side: THREE.FrontSide
    })

    // Slim matte-black aluminum SBB ceiling display housing (0.64m wide x 0.34m tall x 0.036m thin)
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.36, 0.038), bezelMat)
    housing.name = 'PidBezelHousing'
    housing.castShadow = false
    housing.receiveShadow = false
    this.group.add(housing)

    // Twin slim brushed-aluminum vertical ceiling hanger rods connecting cleanly to ceiling/bulkhead
    for (const hx of [-0.22, 0.22]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.44, 8), aluMat)
      rod.position.set(hx, 0.39, 0)
      rod.castShadow = false
      rod.receiveShadow = false
      this.group.add(rod)
    }

    // Back-to-back single-geometry screen faces (facing -Z toward the saloon AND +Z toward vestibule!)
    // Merged into ONE 2-quad BufferGeometry so the live display uses exactly 1 draw call total!
    const screenW = 0.61
    const screenH = 0.305
    const halfW = screenW * 0.5
    const halfH = screenH * 0.5
    const zOff = 0.0205

    const positions = new Float32Array([
      // Rear-facing (-Z, visible looking forward down the saloon from Car 02 seats & cutaway!)
      halfW, -halfH, -zOff,
      -halfW, -halfH, -zOff,
      -halfW, halfH, -zOff,
      halfW, halfH, -zOff,
      // Front-facing (+Z, visible looking back from front vestibule!)
      -halfW, -halfH, zOff,
      halfW, -halfH, zOff,
      halfW, halfH, zOff,
      -halfW, halfH, zOff
    ])
    const normals = new Float32Array([
      0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1,
      0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1
    ])
    const uvs = new Float32Array([
      0, 0, 1, 0, 1, 1, 0, 1,
      0, 0, 1, 0, 1, 1, 0, 1
    ])
    const indices = new Uint16Array([
      0, 1, 2, 0, 2, 3,
      4, 5, 6, 4, 6, 7
    ])
    const screenGeom = new THREE.BufferGeometry()
    screenGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    screenGeom.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
    screenGeom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    screenGeom.setIndex(new THREE.BufferAttribute(indices, 1))

    const screenMesh = new THREE.Mesh(screenGeom, this.screenMat)
    screenMesh.name = 'PidScreenFaces'
    screenMesh.castShadow = false
    screenMesh.receiveShadow = false
    this.group.add(screenMesh)

    // Initial boot paint (Zurich Alpenbahnhof)
    this.update({
      currentStationIndex: 1,
      nextStationIndex: 1,
      nextStationDistanceM: 0,
      speedMs: 0,
      localSolarTime: 16.48,
      phase: 'dwelling'
    })
  }

  public update(state: SbbPidRouteState): void {
    if (!this.ctx || !this.canvas || !this.texture) return

    const totalMinutes = Math.floor((((state.localSolarTime % 24) + 24) % 24) * 60)
    const speedEst = Math.max(18, state.speedMs > 4 ? state.speedMs : 23.6)
    const etaMin =
      state.phase === 'dwelling'
        ? 0
        : state.rideMin ?? Math.max(1, Math.round(state.nextStationDistanceM / speedEst / 60))

    const anchorIdx =
      state.phase === 'dwelling' && state.currentStationIndex !== null
        ? state.currentStationIndex
        : state.nextStationIndex

    const key = `${state.bostonDeparture}|${state.heading}|${anchorIdx}|${state.nextStationIndex}|${state.phase}|${totalMinutes}|${etaMin}|${state.rideMin}`
    if (key === this.lastRenderKey) return
    this.lastRenderKey = key

    this.paint(anchorIdx, totalMinutes, etaMin, state.phase, state.bostonDeparture, state.rideMin, state.heading)
    this.texture.needsUpdate = true
  }

  private formatClock24(totalMinutes: number): string {
    const norm = ((totalMinutes % 1440) + 1440) % 1440
    const hh = Math.floor(norm / 60)
    const mm = norm % 60
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
  }

  private paint(anchorIdx: number, totalMinutes: number, etaMin: number, phase: StationPhase, local = false, legStepMin = 24, heading: 1 | -1 = 1): void {
    const ctx = this.ctx!
    const W = 512
    const H = 256
    const { headerStation, stops, terminus, atEnd } = pidItinerary(anchorIdx, local, heading)

    // 1. Background — Crisp SBB Ice-Blue/White Display Body
    ctx.fillStyle = '#e7f0f9'
    ctx.fillRect(0, 0, W, H)

    // 2. Top SBB Deep Cobalt Blue Header Bar (`#153b87`, directly from `03` & `04`!)
    ctx.fillStyle = '#153b87'
    ctx.fillRect(0, 0, W, 62)

    // SBB Signal Red `EC` Express Badge on top-left
    ctx.fillStyle = '#df001b'
    ctx.fillRect(14, 13, 62, 34)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(this.operator === 'Amtrak' ? 'AC' : this.operator.startsWith('SNCF') ? 'TGV' : this.operator === 'China Railway' ? 'CR' : 'EC', 45, 31)

    // Header Station Name (bold crisp white)
    ctx.textAlign = 'left'
    ctx.font = 'bold 26px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
    ctx.fillStyle = '#ffffff'
    ctx.fillText(headerStation.name, 90, 27)

    // Header Subtitle (phase / departure clock)
    ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
    ctx.fillStyle = '#bcd3f5'
    const subText =
      phase === 'dwelling'
        ? `Departure ${this.formatClock24(totalMinutes + 1)}  ·  ${this.cabin}  ·  ${this.operator}`
        : `Next stop in ${etaMin} min  ·  ${this.cabin}  ·  ${this.operator}`
    const subtitle = atEnd && phase === 'dwelling' ? 'End of route · Choose a station in the Atlas'
      : subText
    ctx.fillText(subtitle, 90, 49, W - 100)

    // 3. Vertical Route Timeline & Next 3 Stops (`03-seat-giruno-1st-class.jpg` & `04-seat-giruno-2nd-class.jpg`!)
    const lineX = 104
    ctx.strokeStyle = '#1d4088'
    ctx.lineWidth = 3.5
    ctx.beginPath()
    ctx.moveTo(lineX, 74)
    ctx.lineTo(lineX, 224)
    ctx.stroke()

    const baseMinute = totalMinutes + etaMin
    for (let i = 0; i < stops.length; i++) {
      const y = 92 + i * 36
      const stopMin = baseMinute + (i + 1) * legStepMin

      // Stop time in dark navy
      ctx.fillStyle = '#1a2740'
      ctx.font = '600 18px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
      ctx.textAlign = 'left'
      ctx.fillText(this.formatClock24(stopMin), 18, y)

      // Crisp white-filled navy stop ring on vertical timeline
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(lineX, y, 6.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#153b87'
      ctx.lineWidth = 3
      ctx.stroke()

      // Stop name
      ctx.fillStyle = '#111a2b'
      ctx.font = '600 19px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
      ctx.fillText(stops[i].name, 124, y)
    }

    // 4. Bottom Terminus Row (Bold Destination + Larger Stop Ring)
    ctx.fillStyle = '#d3e3f5'
    ctx.fillRect(0, 196, W, 60)
    ctx.fillStyle = '#153b87'
    ctx.fillRect(0, 196, W, 2)

    const termY = 226
    const termMin = baseMinute + (stops.length + 1) * legStepMin
    ctx.fillStyle = '#111a2b'
    ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
    ctx.textAlign = 'left'
    if (!atEnd) ctx.fillText(this.formatClock24(termMin), 18, termY)

    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(lineX, termY, 8.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#153b87'
    ctx.lineWidth = 3.5
    ctx.stroke()

    ctx.fillStyle = '#0e1726'
    ctx.font = 'bold 24px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
    ctx.fillText(terminus.name, 124, termY)

    // 5. Miniature Iconic SBB Swiss Railway Clock in Bottom-Right Corner (`03` & `04`!)
    const cx = 468
    const cy = 226
    const cr = 22
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(cx, cy, cr, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#1e2836'
    ctx.lineWidth = 2.2
    ctx.stroke()

    // 12 crisp Swiss clock tick marks
    for (let t = 0; t < 12; t++) {
      const a = (t / 12) * Math.PI * 2 - Math.PI * 0.5
      const r0 = t % 3 === 0 ? cr - 6.5 : cr - 4.2
      const r1 = cr - 2.0
      ctx.strokeStyle = '#11161d'
      ctx.lineWidth = t % 3 === 0 ? 2.2 : 1.2
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0)
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1)
      ctx.stroke()
    }

    const hh = ((totalMinutes / 60) % 12) / 12
    const mm = (totalMinutes % 60) / 60
    const hAng = hh * Math.PI * 2 - Math.PI * 0.5
    const mAng = mm * Math.PI * 2 - Math.PI * 0.5

    // Hour & Minute hands
    ctx.strokeStyle = '#11161d'
    ctx.lineWidth = 2.6
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + Math.cos(hAng) * (cr * 0.52), cy + Math.sin(hAng) * (cr * 0.52))
    ctx.stroke()

    ctx.lineWidth = 1.9
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + Math.cos(mAng) * (cr * 0.76), cy + Math.sin(mAng) * (cr * 0.76))
    ctx.stroke()

    // Iconic SBB Red Paddle Second Hand
    const sAng = -Math.PI * 0.25
    ctx.strokeStyle = '#df001b'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(cx - Math.cos(sAng) * 4, cy - Math.sin(sAng) * 4)
    ctx.lineTo(cx + Math.cos(sAng) * (cr * 0.68), cy + Math.sin(sAng) * (cr * 0.68))
    ctx.stroke()
    ctx.fillStyle = '#df001b'
    ctx.beginPath()
    ctx.arc(cx + Math.cos(sAng) * (cr * 0.68), cy + Math.sin(sAng) * (cr * 0.68), 2.5, 0, Math.PI * 2)
    ctx.fill()
  }

  public dispose(): void {
    this.texture?.dispose()
    this.screenMat.dispose()
  }
}
