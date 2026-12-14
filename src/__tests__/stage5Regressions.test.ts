import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { StationMotion } from '../stations/StationMotion'
import { TrainConsist } from '../train/TrainConsist'
import { WorldSpline } from '../world/WorldSpline'
import { CabinInteraction } from '../train/CabinInteraction'
import {
  GLOBAL_STATION_SPACING_M,
  GLOBAL_STATIONS,
  sampleGlobalLocation
} from '../world/GlobalRailNetwork'
import { useTrainStore } from '../store/trainStore'
import { KEYBIND_HINTS } from '../ui/nordicFormat'

describe('Stage 5 Regression Guards: Departure Wall Lock, Arctic Bridge Latitude, Active-Seat Raycast & UX Polish', () => {
  it('locks lastDoorPlatformSide to +1 while Zurich doors close on departure and never hides platform-facing wallLeft', () => {
    const spline = new WorldSpline()
    const motion = new StationMotion(GLOBAL_STATION_SPACING_M, 85)
    const zurich = motion.startAtStationDwell(1, 16)
    expect(zurich.name).toBe('Zürich HB')
    expect(zurich.platformSide).toBe(1)

    spline.recenterOriginImmediate(motion.s)
    const consist = new TrainConsist(null)
    const lounge = consist.getCarriageById('lounge')
    const camPos = new THREE.Vector3(3.12, 2.86, 13.8)
    const skyHorizon = new THREE.Color('#c2dcf0')

    // 1. Dwelling at Zurich (platformSide = +1) in Platform view -> doors open, platform-facing wallLeft visible!
    const dwellSnap = motion.getSnapshot()
    expect(dwellSnap.phase).toBe('dwelling')
    expect(dwellSnap.doorsOpen).toBe(true)
    expect((dwellSnap.currentStation ?? dwellSnap.nextStation).platformSide).toBe(1)

    consist.update(spline, dwellSnap.s, {
      dt: 0,
      elapsed: 1.0,
      speedMs: dwellSnap.speedMs,
      accelerationMs2: 0,
      daylightFactor: 0.72,
      weather: 'snow',
      skyHorizon,
      cameraMode: 'platform',
      cameraWorldPos: camPos,
      activeCarriage: 'lounge',
      cabinLampsOn: true,
      stoveLit: true,
      curtainsClosed: false,
      stationPhase: dwellSnap.phase,
      stationPlatformSide: (dwellSnap.currentStation ?? dwellSnap.nextStation).platformSide,
      doorsCommandOpen: dwellSnap.doorsOpen
    })

    expect(consist.getDoorDiagnostics().doorOpenProgress).toBeGreaterThan(0.95)
    expect(consist.getDoorDiagnostics().lastDoorPlatformSide).toBe(1)
    expect(lounge.cutawayNodes.wallLeft?.visible).toBe(true)

    // 2. Trigger Depart -> nextStation flips to Wien Hauptbahnhof (platformSide = -1), currentStation remains Zürich HB (+1)
    motion.departNow()
    const depSnap0 = motion.getSnapshot()
    expect(depSnap0.phase).toBe('departing')
    expect(depSnap0.nextStation.name).toBe('Wien Hauptbahnhof')
    expect(depSnap0.nextStation.platformSide).toBe(-1)
    expect(depSnap0.currentStation?.name).toBe('Zürich HB')
    expect(depSnap0.currentStation?.platformSide).toBe(1)

    // Even if a caller passes the opposite nextStation.platformSide (-1) mid-close,
    // TrainConsist must keep lastDoorPlatformSide locked to +1 and wallLeft visible until doors finish closing!
    let sawMidClose = false
    for (let i = 0; i < 90; i++) {
      motion.step(1 / 30)
      const snap = motion.getSnapshot()
      consist.update(spline, snap.s, {
        dt: 1 / 30,
        elapsed: 1.0 + (i + 1) / 30,
        speedMs: snap.speedMs,
        accelerationMs2: snap.accelerationMs2,
        daylightFactor: 0.72,
        weather: 'snow',
        skyHorizon,
        cameraMode: 'platform',
        cameraWorldPos: camPos,
        activeCarriage: 'lounge',
        cabinLampsOn: true,
        stoveLit: true,
        curtainsClosed: false,
        stationPhase: snap.phase,
        stationPlatformSide: snap.nextStation.platformSide,
        doorsCommandOpen: snap.doorsOpen
      })

      const doorDiag = consist.getDoorDiagnostics()
      if (doorDiag.doorOpenProgress > 0.01) {
        sawMidClose = true
        expect(doorDiag.lastDoorPlatformSide).toBe(1)
        expect(lounge.cutawayNodes.wallLeft?.visible).toBe(true)
      }
    }

    expect(sawMidClose).toBe(true)
    expect(consist.getDoorDiagnostics().doorOpenProgress).toBe(0)
    consist.dispose()
  })

  it('places Bering Strait subsea tunnel above 61°N with full Arctic aurora while keeping Edinburgh strictly below 58°N', () => {
    const bering = GLOBAL_STATIONS[13]
    expect(bering.id).toBe('anchorage-depot')
    expect(bering.tunnelStyle).toBe('subsea')
    const [tStart, tEnd] = bering.tunnelRangeInLeg!
    const midS = bering.index * GLOBAL_STATION_SPACING_M + (tStart + tEnd) * 0.5
    const startS = bering.index * GLOBAL_STATION_SPACING_M + tStart
    const endS = bering.index * GLOBAL_STATION_SPACING_M + tEnd

    const midLoc = sampleGlobalLocation(midS)
    const startLoc = sampleGlobalLocation(startS)
    const endLoc = sampleGlobalLocation(endS)

    expect(startLoc.lat).toBeGreaterThanOrEqual(61.0)
    expect(midLoc.lat).toBeGreaterThanOrEqual(61.0)
    expect(endLoc.lat).toBeGreaterThanOrEqual(61.0)
    expect(midLoc.isTunnelZone).toBe(true)
    expect(midLoc.tunnelStyle).toBe('subsea')
    expect(midLoc.corridorClimate.auroraFactor).toBeGreaterThanOrEqual(0.85)

    const edinburgh = GLOBAL_STATIONS[21]
    expect(edinburgh.id).toBe('edinburgh-waverley')
    expect(edinburgh.latDeg).toBeLessThan(58.0)
    const edinLoc = sampleGlobalLocation(22 * GLOBAL_STATION_SPACING_M)
    expect(edinLoc.lat).toBeLessThan(58.0)
    expect(edinLoc.corridorClimate.auroraFactor).toBe(0)
  })

  it('ignores the occupied SeatTrigger in window mode while keeping other seats and cozy props interactive', () => {
    const root = new THREE.Group()

    // Invisible SeatTrigger_0 (occupied seat) sits directly in front of the window sill
    const seat0Trigger = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 0.2),
      new THREE.MeshBasicNodeMaterial({ visible: false })
    )
    seat0Trigger.position.set(0, 0, -1.5)
    seat0Trigger.userData.interactiveSeatIndex = 0

    // Opaque wooden window sill behind SeatTrigger_0
    const windowSill = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 0.2),
      new THREE.MeshStandardNodeMaterial({ color: '#8b6a48', transparent: false })
    )
    windowSill.position.set(0, 0, -3.0)

    // Another seat (SeatTrigger_1) offset to the right
    const seat1Trigger = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 0.2),
      new THREE.MeshBasicNodeMaterial({ visible: false })
    )
    seat1Trigger.position.set(2.0, 0, -2.0)
    seat1Trigger.userData.interactiveSeatIndex = 1

    // Cozy curtain prop behind SeatTrigger_0 when sill is not blocking
    const curtainProp = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 0.2),
      new THREE.MeshStandardNodeMaterial({ color: '#e6dcc8', transparent: false })
    )
    curtainProp.position.set(-2.0, 0, -2.5)
    curtainProp.userData.interactiveKind = 'curtain'

    root.add(seat0Trigger, windowSill, seat1Trigger, curtainProp)
    root.updateMatrixWorld(true)

    const cam = new THREE.PerspectiveCamera(70, 1, 0.1, 100)
    cam.position.set(0, 0, 0)
    cam.lookAt(0, 0, -5)
    cam.updateMatrixWorld(true)

    const listeners = new Map<string, (ev: any) => void>()
    const fakeCanvas = {
      style: { cursor: '' },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }),
      addEventListener: (type: string, fn: (ev: any) => void) => listeners.set(type, fn),
      removeEventListener: () => {}
    } as unknown as HTMLCanvasElement

    let mode: 'window' | 'cabin' = 'window'
    let activeSeat = 0
    const selectedSeats: number[] = []
    const interactedProps: string[] = []
    let emptyClicks = 0

    const ci = new CabinInteraction(fakeCanvas, cam, root, {
      getCameraMode: () => mode,
      getActiveCarriageRoot: () => root,
      getActiveSeatIndex: () => activeSeat,
      onInteract: (k) => interactedProps.push(k),
      onSelectSeat: (idx) => selectedSeats.push(idx),
      onEmptyClick: () => {
        emptyClicks++
      }
    })

    // 1. In `window` mode at seat 0, clicking center hits invisible SeatTrigger_0 -> skipped -> hits opaque sill -> null!
    listeners.get('pointerdown')?.({ button: 0, clientX: 50, clientY: 50 })
    listeners.get('pointerup')?.({ button: 0, clientX: 50, clientY: 50 })
    expect(selectedSeats).toEqual([])
    expect(emptyClicks).toBe(1)

    // 2. Clicking SeatTrigger_1 (another seat) in `window` mode still works!
    cam.lookAt(2.0, 0, -2.0)
    cam.updateMatrixWorld(true)
    listeners.get('pointerdown')?.({ button: 0, clientX: 50, clientY: 50 })
    listeners.get('pointerup')?.({ button: 0, clientX: 50, clientY: 50 })
    expect(selectedSeats).toEqual([1])

    // 3. Clicking a cozy prop (curtain) in `window` mode still works!
    cam.lookAt(-2.0, 0, -2.5)
    cam.updateMatrixWorld(true)
    listeners.get('pointerdown')?.({ button: 0, clientX: 50, clientY: 50 })
    listeners.get('pointerup')?.({ button: 0, clientX: 50, clientY: 50 })
    expect(interactedProps).toEqual(['curtain'])

    // 4. In `cabin` cutaway mode, clicking SeatTrigger_0 IS allowed (lets user sit in Seat 0 from Cabin view!)
    mode = 'cabin'
    cam.lookAt(0, 0, -5)
    cam.updateMatrixWorld(true)
    listeners.get('pointerdown')?.({ button: 0, clientX: 50, clientY: 50 })
    listeners.get('pointerup')?.({ button: 0, clientX: 50, clientY: 50 })
    expect(selectedSeats).toEqual([1, 0])

    ci.dispose()
  })

  it('clears any stale seat toast immediately on carriage switch and keeps Recenter shortcut concise', () => {
    const store = useTrainStore.getState()
    store.showToast('Left Stern Armchair')
    expect(useTrainStore.getState().toastMessage).toBe('Left Stern Armchair')

    store.setActiveCarriage('sleeper')
    expect(useTrainStore.getState().toastMessage).toBeNull()

    const dblHint = KEYBIND_HINTS.find(([k]) => k === 'Dbl-click')
    expect(dblHint?.[1]).toBe('Recenter')
  })
})
