import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import {
  DEFAULT_CRUISE_KMH,
  StationMotion,
  computeDavisDragMps2
} from '../stations/StationMotion'
import {
  CameraRig,
  MIN_CAMERA_TERRAIN_CLEARANCE_M,
  type TerrainHeightSampler
} from '../camera/CameraRig'
import { CabinInteraction, type HoveredInteractable } from '../train/CabinInteraction'
import { TrainConsist } from '../train/TrainConsist'
import { StationManager } from '../stations/StationBuilder'
import { WorldSpline } from '../world/WorldSpline'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import {
  GLOBAL_LOOP_LENGTH_M,
  GLOBAL_STATION_SPACING_M,
  GLOBAL_STATIONS
} from '../world/GlobalRailNetwork'

if (typeof (globalThis as Record<string, unknown>).DOMRect === 'undefined') {
  ;(globalThis as Record<string, unknown>).DOMRect = class DOMRect {
    constructor(
      public x = 0,
      public y = 0,
      public width = 0,
      public height = 0
    ) {}
    get left() {
      return this.x
    }
    get top() {
      return this.y
    }
    get right() {
      return this.x + this.width
    }
    get bottom() {
      return this.y + this.height
    }
  }
}

function createFakeCanvas(): {
  canvas: HTMLCanvasElement
  listeners: Map<string, (ev: any) => void>
} {
  const listeners = new Map<string, (ev: any) => void>()
  const fakeDoc = {
    addEventListener: () => {},
    removeEventListener: () => {},
    pointerLockElement: null
  }
  const canvas = {
    style: { cursor: '', touchAction: '' },
    clientWidth: 1440,
    clientHeight: 900,
    ownerDocument: fakeDoc,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 900 }),
    getRootNode: () => fakeDoc,
    setAttribute: () => {},
    removeAttribute: () => {},
    addEventListener: (type: string, fn: (ev: any) => void) => listeners.set(type, fn),
    removeEventListener: (type: string) => listeners.delete(type),
    setPointerCapture: () => {},
    releasePointerCapture: () => {}
  } as unknown as HTMLCanvasElement
  return { canvas, listeners }
}

describe('Wave 1 High-Speed 160–200 km/h Kinematics, Coasting Drag & 25-Min Leg Timing', () => {
  it('accelerates smoothly to 180–200 km/h, exhibits genuine coasting drag bleed + re-power cycles, and preserves ~25 min leg ETA', () => {
    expect(GLOBAL_STATION_SPACING_M).toBe(72000)
    expect(GLOBAL_LOOP_LENGTH_M).toBe(1656000)
    expect(DEFAULT_CRUISE_KMH).toBeGreaterThanOrEqual(185)
    expect(DEFAULT_CRUISE_KMH).toBeLessThanOrEqual(200)

    // Verify Davis aerodynamic + rolling drag increases monotonically with speed & tunnel piston factor
    const drag100 = computeDavisDragMps2(100 / 3.6, 0)
    const drag190 = computeDavisDragMps2(190 / 3.6, 0)
    const drag190Tunnel = computeDavisDragMps2(190 / 3.6, 1.0)
    expect(drag190).toBeGreaterThan(drag100 * 2.2)
    expect(drag190Tunnel).toBeGreaterThan(drag190)

    // Start in open corridor of Leg 1 (Zurich -> Bergen) at cruising speed and step 140 seconds
    const motion = new StationMotion(GLOBAL_STATION_SPACING_M + 4000, DEFAULT_CRUISE_KMH)
    let peakKmh = 0
    let enteredCoast = false
    let coastStartKmh = 0
    let minCoastKmh = Infinity
    let repoweredAfterCoast = false
    let maxDrag = 0

    for (let i = 0; i < 1400; i++) {
      motion.step(0.1)
      const snap = motion.getSnapshot()
      if (snap.speedKmh > peakKmh) peakKmh = snap.speedKmh
      if (snap.dragDecelMps2 > maxDrag) maxDrag = snap.dragDecelMps2

      if (!enteredCoast && snap.isCoasting) {
        enteredCoast = true
        coastStartKmh = snap.speedKmh
      }
      if (enteredCoast && snap.isCoasting) {
        if (snap.speedKmh < minCoastKmh) minCoastKmh = snap.speedKmh
      }
      if (enteredCoast && !snap.isCoasting && snap.tractionEffort > 0.25) {
        repoweredAfterCoast = true
      }
    }

    expect(peakKmh).toBeGreaterThanOrEqual(178)
    expect(peakKmh).toBeLessThanOrEqual(201)
    expect(maxDrag).toBeGreaterThan(0.12)
    expect(enteredCoast).toBe(true)
    // Speed genuinely bleeds downward during coasting before re-powering
    expect(coastStartKmh - minCoastKmh).toBeGreaterThanOrEqual(6.0)
    expect(repoweredAfterCoast).toBe(true)

    // Verify tunnel & curve moderation keeps target speed smoothly inside 145–175 km/h
    const [t0, t1] = GLOBAL_STATIONS[0].tunnelRangeInLeg!
    const tunnelMidS = (t0 + t1) * 0.5
    const tunMotion = new StationMotion(tunnelMidS, DEFAULT_CRUISE_KMH)
    expect(tunMotion.getSnapshot().effectiveTargetKmh).toBeLessThanOrEqual(162)
    expect(tunMotion.getSnapshot().effectiveTargetKmh).toBeGreaterThanOrEqual(145)

    // Verify full 72 km leg departure -> arrival stays ~25 minutes
    const legMotion = new StationMotion(GLOBAL_STATION_SPACING_M, DEFAULT_CRUISE_KMH)
    legMotion.startAtStationDwell(1, 16)
    legMotion.departNow()
    let elapsedSec = 0
    let arrived = false
    for (let i = 0; i < 22000; i++) {
      const ev = legMotion.step(0.1)
      elapsedSec += 0.1
      if (ev.arrivedAtStation) {
        arrived = true
        break
      }
    }
    expect(arrived).toBe(true)
    const legMin = elapsedSec / 60
    expect(legMin).toBeGreaterThanOrEqual(23.5)
    expect(legMin).toBeLessThanOrEqual(26.5)
  })
})

describe('Wave 1 Smooth Camera Transitions & Mountain/Tunnel Obstacle Avoidance', () => {
  it('smoothly interpolates Window <-> Cabin and Seat-to-Seat transitions with synchronized cutaway choreography', () => {
    const { canvas } = createFakeCanvas()
    const spline = new WorldSpline()
    const surface = new UnifiedWorldSurface(spline)
    const consist = new TrainConsist(null)
    const stations = new StationManager(spline, null)
    const trainS = 11200
    spline.recenterOriginImmediate(trainS)
    surface.ensureCacheAround(trainS)

    const sky = new THREE.Color('#c2dcf0')
    consist.update(spline, trainS, {
      dt: 0,
      elapsed: 0,
      speedMs: 50,
      accelerationMs2: 0,
      daylightFactor: 0.8,
      weather: 'clear',
      skyHorizon: sky,
      cameraMode: 'window',
      cameraWorldPos: new THREE.Vector3(),
      activeCarriage: 'lounge',
      cabinLampsOn: true,
      stoveLit: true,
      curtainsClosed: false
    })

    const rig = new CameraRig(canvas, 1440 / 900)
    rig.setMode('window', 'lounge', consist, spline, stations, trainS, true, 0, surface)
    const seat0Pos = rig.camera.position.clone()

    // 1. Seat-to-seat glide (Seat 0 -> Seat 1): non-zero intermediate blend, converges cleanly
    rig.setMode('window', 'lounge', consist, spline, stations, trainS, false, 1, surface)
    rig.update(0.20, 0.20, 50, consist, spline, stations, trainS, surface)
    const midSeatDiag = rig.getDiagnostics()
    const midSeatPos = rig.camera.position.clone()
    expect(midSeatDiag.isTransitioning).toBe(true)
    expect(midSeatDiag.transitionProgress).toBeGreaterThan(0.25)
    expect(midSeatDiag.transitionProgress).toBeLessThan(0.85)
    expect(midSeatPos.distanceTo(seat0Pos)).toBeGreaterThan(0.1)

    for (let i = 0; i < 40; i++) {
      rig.update(0.02, 0.20 + i * 0.02, 50, consist, spline, stations, trainS, surface)
    }
    expect(rig.getDiagnostics().isTransitioning).toBe(false)

    // 2. Mode switch Window -> Cabin: smooth FOV & synchronized cutaway opening
    rig.setMode('cabin', 'lounge', consist, spline, stations, trainS, false, 1, surface)
    rig.update(0.26, 1.26, 50, consist, spline, stations, trainS, surface)
    const midModeDiag = rig.getDiagnostics()
    expect(midModeDiag.isTransitioning).toBe(true)
    expect(midModeDiag.cutawayBlend).toBeGreaterThan(0.2)
    expect(rig.camera.fov).toBeLessThan(53.5)
    expect(rig.camera.fov).toBeGreaterThan(42.5)

    for (let i = 0; i < 45; i++) {
      rig.update(0.02, 1.26 + i * 0.02, 50, consist, spline, stations, trainS, surface)
    }
    expect(rig.getDiagnostics().isTransitioning).toBe(false)
    expect(rig.getCutawayBlend()).toBeCloseTo(1.0, 3)

    // 3. Mode switch Cabin -> Window: keeps cutaway open while gliding inside, closes cleanly at end!
    rig.setMode('window', 'lounge', consist, spline, stations, trainS, false, 0, surface)
    rig.update(0.22, 2.5, 50, consist, spline, stations, trainS, surface)
    expect(rig.getCutawayBlend()).toBeGreaterThan(0.9) // still open while outside wall!
    for (let i = 0; i < 45; i++) {
      rig.update(0.02, 2.5 + i * 0.02, 50, consist, spline, stations, trainS, surface)
    }
    expect(rig.getDiagnostics().isTransitioning).toBe(false)
    expect(rig.getCutawayBlend()).toBe(0)

    rig.dispose()
    consist.dispose()
    stations.dispose()
  })

  it('resolves simulated steep mountainside terrain intrusion with >= 2.2m vertical clearance and zero clipping', () => {
    const { canvas } = createFakeCanvas()
    const spline = new WorldSpline()
    const consist = new TrainConsist(null)
    const stations = new StationManager(spline, null)
    const trainS = 14000
    spline.recenterOriginImmediate(trainS)

    const sky = new THREE.Color('#c2dcf0')
    consist.update(spline, trainS, {
      dt: 0,
      elapsed: 0,
      speedMs: 52,
      accelerationMs2: 0,
      daylightFactor: 0.8,
      weather: 'clear',
      skyHorizon: sky,
      cameraMode: 'exterior',
      cameraWorldPos: new THREE.Vector3(),
      activeCarriage: 'lounge',
      cabinLampsOn: true,
      stoveLit: true,
      curtainsClosed: false
    })

    // Simulated sheer 78m Alpine cliff rising straight through the exterior camera's footprint!
    const steepCliffHeight = 78.0
    const mockMountainSurface: TerrainHeightSampler = {
      sampleTerrainHeight: () => steepCliffHeight
    }

    const rig = new CameraRig(canvas, 1440 / 900)
    rig.setMode('exterior', 'lounge', consist, spline, stations, trainS, true, 0, mockMountainSurface)

    for (let i = 0; i < 30; i++) {
      rig.update(1 / 30, i / 30, 52, consist, spline, stations, trainS + i * 1.5, mockMountainSurface)
      const diag = rig.getDiagnostics()
      expect(rig.camera.position.y).toBeGreaterThanOrEqual(steepCliffHeight + MIN_CAMERA_TERRAIN_CLEARANCE_M - 0.01)
      expect(diag.clearanceM).toBeGreaterThanOrEqual(MIN_CAMERA_TERRAIN_CLEARANCE_M - 0.05)
    }

    // Verify 180m tunnel portal lookahead initiates automatic tunnel clearance glide BEFORE portal arrival
    const [t0] = GLOBAL_STATIONS[0].tunnelRangeInLeg!
    const prePortalS = t0 - 110
    spline.recenterOriginImmediate(prePortalS)
    const realSurface = new UnifiedWorldSurface(spline)
    realSurface.ensureCacheAround(prePortalS)
    rig.setMode('exterior', 'lounge', consist, spline, stations, prePortalS, true, 0, realSurface)
    for (let i = 0; i < 35; i++) {
      rig.update(1 / 30, i / 30, 48, consist, spline, stations, prePortalS + i * 1.6, realSurface)
    }
    expect(rig.getDiagnostics().tunnelAvoidBlend).toBeGreaterThan(0.5)

    // Verify UnifiedWorldSurface.sampleTerrainHeight matches evaluateWorldSurface identically
    const wp = spline.sampleWorldPosition(prePortalS)
    expect(realSurface.sampleTerrainHeight(wp.x + 42, wp.z - 18)).toBeCloseTo(
      realSurface.evaluateWorldSurface(wp.x + 42, wp.z - 18).height,
      5
    )

    rig.dispose()
    consist.dispose()
    stations.dispose()
  })
})

describe('Wave 1 Diegetic In-Cabin 3D Fixtures, Cozy Props & Hover Micro-Cue', () => {
  it('mounts physical clickable lamp, ambient cove, window shade & prop fixtures in ALL 3 carriages', () => {
    const consist = new TrainConsist(null)
    for (const id of ['lounge', 'sleeper', 'bistro'] as const) {
      const root = consist.getActiveCarriageRoot(id)
      const foundKinds = new Set<string>()
      const foundPropIds = new Set<string>()
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.userData?.interactiveKind) {
          foundKinds.add(obj.userData.interactiveKind)
          if (obj.userData?.interactivePropId) {
            foundPropIds.add(obj.userData.interactivePropId)
          }
        }
      })
      expect(foundKinds.has('lamp'), `${id} must have clickable lamp fixtures`).toBe(true)
      expect(foundKinds.has('stove'), `${id} must have clickable ambient cove fixtures`).toBe(true)
      expect(foundKinds.has('curtain'), `${id} must have clickable window shade fixtures`).toBe(true)
      expect(foundKinds.has('prop'), `${id} must have clickable cozy props`).toBe(true)
      expect(foundPropIds.size, `${id} must tag all 6 cozy props`).toBe(6)
    }
    consist.dispose()
  })

  it('hits diegetic lamps, ambient cove, shades, cozy props & non-occupied seats while skipping occupied SeatTrigger and emitting hover metadata', () => {
    const root = new THREE.Group()

    const occupiedSeat = new THREE.Mesh(
      new THREE.BoxGeometry(3, 3, 0.2),
      new THREE.MeshBasicNodeMaterial({ visible: false })
    )
    occupiedSeat.position.set(0, 0, -1.2)
    occupiedSeat.userData.interactiveSeatIndex = 0
    occupiedSeat.userData.interactiveLabel = 'Platform Window Seat'

    const lampSwitch = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.6, 0.2),
      new THREE.MeshStandardNodeMaterial({ color: '#d0d6dc' })
    )
    lampSwitch.position.set(0, 0, -2.5)
    lampSwitch.userData.interactiveKind = 'lamp'
    lampSwitch.userData.interactiveLabel = 'Cabin Lights'

    const covePanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.6, 0.2),
      new THREE.MeshStandardNodeMaterial({ color: '#242a32' })
    )
    covePanel.position.set(1.5, 0, -2.5)
    covePanel.userData.interactiveKind = 'stove'
    covePanel.userData.interactiveLabel = 'Ambient Cove Panel'

    const shadeCassette = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.4, 0.2),
      new THREE.MeshStandardNodeMaterial({ color: '#c8d0d8' })
    )
    shadeCassette.position.set(-1.5, 0, -2.5)
    shadeCassette.userData.interactiveKind = 'curtain'
    shadeCassette.userData.interactiveLabel = 'Window Shade'

    const journalProp = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.4, 0.2),
      new THREE.MeshStandardNodeMaterial({ color: '#2e3c48' })
    )
    journalProp.position.set(0, 1.5, -2.5)
    journalProp.userData.interactiveKind = 'prop'
    journalProp.userData.interactivePropId = 'sketchbook'
    journalProp.userData.interactiveLabel = 'Travel Journal'

    const otherSeat = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.8, 0.2),
      new THREE.MeshBasicNodeMaterial({ visible: false })
    )
    otherSeat.position.set(0, -1.5, -2.5)
    otherSeat.userData.interactiveSeatIndex = 1
    otherSeat.userData.interactiveLabel = 'Opposite Bay Seat'

    root.add(occupiedSeat, lampSwitch, covePanel, shadeCassette, journalProp, otherSeat)
    root.updateMatrixWorld(true)

    const cam = new THREE.PerspectiveCamera(60, 1440 / 900, 0.1, 50)
    cam.position.set(0, 0, 0)
    const { canvas, listeners } = createFakeCanvas()

    const interactions: Array<{ kind: string; propId?: string }> = []
    const seats: number[] = []
    const hovers: Array<HoveredInteractable | null> = []

    const ci = new CabinInteraction(canvas, cam, root, {
      getCameraMode: () => 'window',
      getActiveCarriageRoot: () => root,
      getActiveSeatIndex: () => 0,
      resolveHoverMeta: (hit) => {
        if (hit.type === 'seat') return { label: hit.label ?? 'Seat' }
        return {
          label: hit.label ?? hit.kind,
          stateText: hit.kind === 'lamp' ? 'ON' : hit.kind === 'stove' ? 'ON' : hit.kind === 'curtain' ? 'OPEN' : undefined
        }
      },
      onHoverChange: (h) => hovers.push(h),
      onInteract: (kind, propId) => interactions.push({ kind, propId }),
      onSelectSeat: (idx) => seats.push(idx)
    })

    const clickCenter = (target: THREE.Vector3) => {
      cam.lookAt(target)
      cam.updateMatrixWorld(true)
      listeners.get('pointerdown')?.({ button: 0, clientX: 720, clientY: 450 })
      listeners.get('pointerup')?.({ button: 0, clientX: 720, clientY: 450 })
    }

    // Center looks right through occupied SeatTrigger_0 -> skips it and clicks lampSwitch!
    clickCenter(lampSwitch.position)
    clickCenter(covePanel.position)
    clickCenter(shadeCassette.position)
    clickCenter(journalProp.position)
    clickCenter(otherSeat.position)

    expect(interactions).toEqual([
      { kind: 'lamp', propId: undefined },
      { kind: 'stove', propId: undefined },
      { kind: 'curtain', propId: undefined },
      { kind: 'prop', propId: 'sketchbook' }
    ])
    expect(seats).toEqual([1])
    expect(hovers.some((h) => h?.label === 'Cabin Lights' && h?.stateText === 'ON')).toBe(true)
    expect(hovers.some((h) => h?.label === 'Ambient Cove Panel' && h?.stateText === 'ON')).toBe(true)
    expect(hovers.some((h) => h?.label === 'Window Shade' && h?.stateText === 'OPEN')).toBe(true)

    ci.dispose()
  })
})
