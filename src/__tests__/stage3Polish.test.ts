import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { Soundscape, computeTrainSoundMix } from '../audio/Soundscape'
import { formatStationStatus } from '../ui/nordicFormat'
import { resolveAtlasHighlightedStation } from '../ui/RouteAtlasModal'
import { getGlobalStationById, getStationStopS, sampleGlobalLocation } from '../world/GlobalRailNetwork'
import { isLevelCrossingActiveForConsist } from '../world/WorldStreamer'
import { CabinInteraction } from '../train/CabinInteraction'
import {
  appendUniqueStationStamp,
  computeFocusPacedCruiseKmh
} from '../systems/focusJourney'
import { loadPersistedCabinPrefs } from '../train/cabinThemes'
import { TrainConsist } from '../train/TrainConsist'
import { Atmosphere } from '../atmosphere/Atmosphere'
import { StationMotion } from '../stations/StationMotion'

const ROOT = resolve(process.cwd())

describe('Stage 3 Polish Contracts: Audio, UI, Focus, Raycast, Crossings, Aurora & Prod Hygiene', () => {
  it('separates exterior rail muffling from crisp interior radio/hearth presence and rolls back failed unlock', async () => {
    const winMix = computeTrainSoundMix({
      speedRatio: 0.75,
      acceleration: -0.6,
      weather: 'clear',
      cameraMode: 'window',
      tunnelFactor: 0,
      stoveLit: true
    })
    const tunMix = computeTrainSoundMix({
      speedRatio: 0.75,
      acceleration: 0,
      weather: 'clear',
      cameraMode: 'window',
      tunnelFactor: 1.0,
      stoveLit: true
    })
    const extMix = computeTrainSoundMix({
      speedRatio: 0.75,
      acceleration: 0,
      weather: 'clear',
      cameraMode: 'exterior',
      tunnelFactor: 0,
      stoveLit: true
    })

    // Exterior rails/wind filter: muffled inside (840Hz), deeper in tunnel (~436Hz), wide open outside (14.5kHz)
    expect(winMix.exteriorCutoffHz).toBe(840)
    expect(tunMix.exteriorCutoffHz).toBeCloseTo(436.8, 1)
    expect(extMix.exteriorCutoffHz).toBe(14500)

    // Cabin radio & stove presence filter: crisp inside (12kHz, 0 dB) vs muffled outside (650Hz, -10 dB)
    expect(winMix.interiorPresenceCutoffHz).toBe(12000)
    expect(winMix.interiorPresenceGain).toBe(1.0)
    expect(extMix.interiorPresenceCutoffHz).toBe(650)
    expect(extMix.interiorPresenceGain).toBeLessThan(0.35)

    // Independent stove hearth crackle active whenever stoveLit && isInterior
    expect(winMix.stoveHearthActive).toBe(true)
    expect(extMix.stoveHearthActive).toBe(false)
    expect(
      computeTrainSoundMix({
        speedRatio: 0.5,
        acceleration: 0,
        weather: 'clear',
        cameraMode: 'window',
        stoveLit: false
      }).stoveHearthActive
    ).toBe(false)

    // Verify unlockAndUnmute fails safely when AudioContext is unavailable in Node (muted stays true)
    const s = new Soundscape()
    const ok = await s.unlockAndUnmute()
    expect(ok).toBe(false)
    expect(s.isMuted).toBe(true)
    expect(s.getTopologyDiagnostics().masterTargetGain).toBe(0)
    s.dispose()
  })

  it('formats departing station name accurately and keeps Atlas dwell highlight consistent', () => {
    const dep = formatStationStatus({
      phase: 'departing',
      hold: false,
      dwellRemainingSec: 0,
      nextStationName: 'Wien Hauptbahnhof',
      nextStationDistanceM: 34950,
      currentStationName: 'Zürich HB'
    })
    expect(dep.primary).toBe('DEPARTING Zürich HB')
    expect(dep.detail).toContain('Wien Hauptbahnhof')

    const dwellingHighlight = resolveAtlasHighlightedStation({
      stationPhase: 'dwelling',
      currentStationName: 'Zürich HB',
      nextStationName: 'Wien Hauptbahnhof',
      currentLegIndex: 1
    })
    expect(dwellingHighlight.name).toBe('Zürich HB')
    expect(dwellingHighlight.index).toBe(0)

    const wien = getGlobalStationById('wien-hbf')
    const cruisingHighlight = resolveAtlasHighlightedStation({
      stationPhase: 'cruising',
      currentStationName: null,
      nextStationName: 'Wien Hauptbahnhof',
      currentLegIndex: wien.index
    })
    expect(cruisingHighlight.name).toBe('Wien Hauptbahnhof')
    expect(cruisingHighlight.index).toBe(wien.index)
  })

  it('resolves real authored station timezoneOffsetHours & IANA zones (Zürich UTC+1, Shanghai UTC+8, Sapporo UTC+9, NYC UTC-5, Edinburgh UTC+0)', () => {
    expect(sampleGlobalLocation(getGlobalStationById('zurich-hb').stationDistanceM).timezoneOffsetHours).toBe(1)
    expect(sampleGlobalLocation(getGlobalStationById('zurich-hb').stationDistanceM).ianaTimeZone).toBe('Europe/Zurich')
    expect(sampleGlobalLocation(getGlobalStationById('shanghai-hongqiao').stationDistanceM).timezoneOffsetHours).toBe(8)
    expect(sampleGlobalLocation(getGlobalStationById('shanghai-hongqiao').stationDistanceM).ianaTimeZone).toBe('Asia/Shanghai')
    expect(sampleGlobalLocation(getGlobalStationById('sapporo-station').stationDistanceM).timezoneOffsetHours).toBe(9)
    expect(sampleGlobalLocation(getGlobalStationById('sapporo-station').stationDistanceM).ianaTimeZone).toBe('Asia/Tokyo')
    expect(sampleGlobalLocation(getGlobalStationById('new-york-penn').stationDistanceM).timezoneOffsetHours).toBe(-5)
    expect(sampleGlobalLocation(getGlobalStationById('new-york-penn').stationDistanceM).ianaTimeZone).toBe('America/New_York')
    expect(sampleGlobalLocation(getGlobalStationById('edinburgh-waverley').stationDistanceM).timezoneOffsetHours).toBe(0)
    expect(sampleGlobalLocation(getGlobalStationById('edinburgh-waverley').stationDistanceM).ianaTimeZone).toBe('Europe/London')
  })

  it('keeps level-crossing gates lowered across the full 301m 16-car consist clearance interval', () => {
    const crS = 10000
    expect(isLevelCrossingActiveForConsist(crS - 181, crS)).toBe(false)
    expect(isLevelCrossingActiveForConsist(crS - 180, crS)).toBe(true)
    expect(isLevelCrossingActiveForConsist(crS, crS)).toBe(true)
    // Previously broke at +176m while Cars 10..16 were still crossing!
    expect(isLevelCrossingActiveForConsist(crS + 176, crS)).toBe(true)
    expect(isLevelCrossingActiveForConsist(crS + 295, crS)).toBe(true)
    expect(isLevelCrossingActiveForConsist(crS + 305, crS)).toBe(true)
    expect(isLevelCrossingActiveForConsist(crS + 306, crS)).toBe(false)
  })

  it('stops CabinInteraction raycasting immediately at the first opaque non-interactive wall', () => {
    const root = new THREE.Group()
    const opaqueWall = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 0.2),
      new THREE.MeshStandardNodeMaterial({ color: '#333333', transparent: false })
    )
    opaqueWall.position.set(0, 0, -2)

    const behindCurtain = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 0.2),
      new THREE.MeshStandardNodeMaterial({ color: '#eeeeee', transparent: false })
    )
    behindCurtain.position.set(0, 0, -4)
    behindCurtain.userData.interactiveKind = 'curtain'
    root.add(opaqueWall, behindCurtain)
    root.updateMatrixWorld(true)

    const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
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

    const hits: string[] = []
    let emptyClicks = 0
    const ci = new CabinInteraction(fakeCanvas, cam, root, {
      getCameraMode: () => 'window',
      getActiveCarriageRoot: () => root,
      onInteract: (k) => hits.push(k),
      onEmptyClick: () => {
        emptyClicks++
      }
    })

    // Click straight through center: opaqueWall blocks behindCurtain!
    listeners.get('pointerdown')?.({ button: 0, clientX: 50, clientY: 50 })
    listeners.get('pointerup')?.({ button: 0, clientX: 50, clientY: 50 })
    expect(hits).toEqual([])
    expect(emptyClicks).toBe(1)

    // Hide the cutaway opaqueWall -> now behindCurtain is cleanly clickable!
    opaqueWall.visible = false
    listeners.get('pointerdown')?.({ button: 0, clientX: 50, clientY: 50 })
    listeners.get('pointerup')?.({ button: 0, clientX: 50, clientY: 50 })
    expect(hits).toEqual(['curtain'])

    ci.dispose()
  })

  it('paces Focus Journey speed gently in final 60s, deduplicates passport stamps & persisted props', () => {
    expect(
      computeFocusPacedCruiseKmh({
        active: true,
        remainingSec: 52,
        distanceToNextStationM: 1600,
        phase: 'cruising'
      })
    ).toBe(144) // 1600m / (52-12)s = 40 m/s = 144 km/h
    // Clamped to [80..200 km/h]
    expect(
      computeFocusPacedCruiseKmh({
        active: true,
        remainingSec: 30,
        distanceToNextStationM: 3200,
        phase: 'cruising'
      })
    ).toBe(200)
    expect(
      computeFocusPacedCruiseKmh({
        active: true,
        remainingSec: 60,
        distanceToNextStationM: 700,
        phase: 'cruising'
      })
    ).toBe(80)
    // Out of range or > 60s -> null (no abrupt speed change)
    expect(
      computeFocusPacedCruiseKmh({
        active: true,
        remainingSec: 90,
        distanceToNextStationM: 1600,
        phase: 'cruising'
      })
    ).toBeNull()

    let stamps = appendUniqueStationStamp(['zurich-alpen'], 'zurich-alpen')
    expect(stamps).toEqual(['zurich-alpen'])
    stamps = appendUniqueStationStamp(stamps, 'bergen-fjord')
    expect(stamps).toEqual(['zurich-alpen', 'bergen-fjord'])

    // Deduplicate tampered localStorage enabledProps
    const fakeStorage = {
      getItem: () =>
        JSON.stringify({
          theme: 'sbb-giruno',
          enabledProps: ['fern', 'lantern', 'fern', 'bogus-id', 'lantern']
        })
    }
    expect(loadPersistedCabinPrefs(fakeStorage).enabledProps).toEqual(['fern', 'lantern'])
  })

  it('mounts 6 cozy props in ALL 4 selectable carriages, preserves positive floor clearance, gates aurora at >=58deg, and opens dwell doors after 0.8s', () => {
    const consist = new TrainConsist()
    for (const id of ['lounge', 'sleeper', 'deluxe', 'bistro'] as const) {
      const car = consist.getCarriageById(id)
      expect(car.mountedProps, `${id} should mount 6 cozy props`).toHaveLength(6)
      expect(car.propsRoot).not.toBeNull()
    }
    const lounge = consist.getCarriageById('lounge')
    const lampA = lounge.interiorLights[0]
    expect(lampA.position.x).toBeCloseTo(0.55, 2)
    expect(lampA.position.y).toBeCloseTo(2.38, 2)
    expect(lampA.position.z).toBeCloseTo(0.25, 2)
    expect(lampA.position.y - lampA.distance).toBeGreaterThan(0)
    expect(consist.getCutawayDiagnostics('lounge').minLightFloorClearanceM).toBeGreaterThan(0)
    consist.dispose()

    // Strict Arctic aurora latitude & clear-sky gate
    const scene = new THREE.Scene()
    const atm = new Atmosphere(scene)
    const origin = new THREE.Vector3()
    atm.update(1, 23.0, 'clear', origin, 0.8, 0.8, 46.8, 0) // Zurich 46.8°N -> ZERO aurora
    expect(atm.auroraVisibility).toBe(0)
    atm.update(1, 23.0, 'rain', origin, 0.0, 0.9, 65.7, 0) // Rainy Bering -> ZERO aurora
    expect(atm.auroraVisibility).toBe(0)
    atm.update(1, 23.0, 'clear', origin, 0.9, 0.9, 65.7, 0) // Clear Bering 65.7°N -> vivid aurora
    expect(atm.auroraVisibility).toBeGreaterThan(0.5)
    atm.dispose()

    // Sliding door timing: closed during braking/first 0.7s of dwell, open after 0.8s, closes on departure chime!
    const st2StopS = getStationStopS(2)
    const motion = new StationMotion(st2StopS - 8, 60)
    motion.jumpToStationApproach(2)
    motion.s = motion.getNextStation().stopS - 0.05
    motion.step(0.05) // arrives -> dwellElapsedSec = 0
    expect(motion.getSnapshot().phase).toBe('dwelling')
    expect(motion.getSnapshot().doorsOpen).toBe(false)
    for (let i = 0; i < 6; i++) motion.step(0.1) // 0.6s elapsed
    expect(motion.getSnapshot().doorsOpen).toBe(false)
    for (let i = 0; i < 3; i++) motion.step(0.1) // 0.9s elapsed -> doors open!
    expect(motion.getSnapshot().doorsOpen).toBe(true)

    // Cloudflare immutable cache headers for /models/* and /textures/*
    const headers = readFileSync(resolve(ROOT, 'public/_headers'), 'utf8')
    expect(headers).toMatch(/\/models\/\*/)
    expect(headers).toMatch(/\/textures\/\*/)
  })
})
