import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import * as EngineLayer from '../engine'
import * as AssetsLayer from '../assets'
import * as RollingStockLayer from '../rolling-stock'
import * as TrainExteriorLayer from '../train-exterior'
import * as TrainInteriorLayer from '../train-interior'
import * as TerrainLayer from '../terrain'
import * as EnvironmentLayer from '../environment'
import * as MapLayer from '../map'
import {
  loadPersistedCameraMode,
  resolveCameraMode,
  useTrainStore
} from '../store/trainStore'
import { WorldSpline } from '../world/WorldSpline'

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial))
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
    dump: () => Object.fromEntries(map.entries())
  }
}

describe('7-Layer Composable Architecture, 3-Mode Camera & 7 Interior Interactables', () => {
  it('exposes clean typed contracts across all 7 domain layers without circular failures', () => {
    // Layer 1: Engine
    expect(EngineLayer.RenderFoundation).toBeTypeOf('function')
    expect(EngineLayer.computeAdaptiveCameraClip).toBeTypeOf('function')
    expect(EngineLayer.computeLodState).toBeTypeOf('function')

    // Layer 2: Rolling Stock
    expect(RollingStockLayer.TRAIN_MODEL_LIST.length).toBeGreaterThanOrEqual(4)
    expect(RollingStockLayer.getPlayerFlagshipSpec().id).toBe('sbb-giruno-rabe501')

    // Layer 3A: Train Exterior
    expect(TrainExteriorLayer.TrainConsist).toBeTypeOf('function')
    expect(TrainExteriorLayer.resolveExteriorLodDecision).toBeTypeOf('function')

    // Layer 3B: Train Interior
    expect(TrainInteriorLayer.SELECTABLE_CAR_INTERIOR_SPECS).toHaveLength(4)
    expect(TrainInteriorLayer.addTravelJournalEntry).toBeTypeOf('function')

    // Layer 4: Terrain
    expect(TerrainLayer.TERRAIN_LAYER_META.layerNumber).toBe(4)
    expect(TerrainLayer.UnifiedWorldSurface).toBeTypeOf('function')
    expect(TerrainLayer.ConcentricTerrainSystem).toBeTypeOf('function')
    expect(TerrainLayer.ForestLodSystem).toBeTypeOf('function')
    expect(
      TerrainLayer.isGroundContactInvariantSatisfied({
        floatingTreeCount: 0,
        outOfTerrainBoundsTrees: 0,
        maxTreeGapM: 0,
        checkedTrees: 240,
        byTier: { near: 40, mid: 100, far: 100 }
      })
    ).toBe(true)

    // Layer 5: Assets
    expect(AssetsLayer.DEFAULT_ANISOTROPY_CAP).toBe(8)
    expect(AssetsLayer.AssetRegistry).toBeTypeOf('function')

    // Layer 6: Environment
    expect(EnvironmentLayer.ENVIRONMENT_LAYER_META.layerNumber).toBe(6)
    expect(EnvironmentLayer.ENVIRONMENT_LAYER_META.audioBootPolicy).toBe('strictly-muted-on-boot')
    expect(EnvironmentLayer.Atmosphere).toBeTypeOf('function')
    expect(EnvironmentLayer.GlobalClimateClock).toBeTypeOf('function')
    expect(EnvironmentLayer.Soundscape).toBeTypeOf('function')

    // Layer 7: Map
    expect(MapLayer.MAP_LAYER_META.layerNumber).toBe(7)
    expect(MapLayer.MAP_LAYER_META.atlasPolicy).toBe('station-boarding-lazy-loaded')
    expect(MapLayer.GLOBAL_STATIONS.length).toBeGreaterThanOrEqual(100)
    expect(MapLayer.StationManager).toBeTypeOf('function')
    expect(MapLayer.StationMotion).toBeTypeOf('function')
    expect(MapLayer.createLazyRouteAtlasLoader).toBeTypeOf('function')
  })

  it('enforces strictly 3 immersive camera modes and migrates legacy cabin cutaway state cleanly', () => {
    expect(resolveCameraMode('window')).toBe('window')
    expect(resolveCameraMode('exterior')).toBe('exterior')
    expect(resolveCameraMode('platform')).toBe('window')
    expect(resolveCameraMode('cabin')).toBe('window')
    expect(resolveCameraMode('unknown')).toBe('window')

    const storage = createMemoryStorage({ 'chill-window:camera-mode:v1': 'cabin' })
    expect(loadPersistedCameraMode(storage)).toBe('window')
    expect(storage.getItem('chill-window:camera-mode:v1')).toBe('window')

    // Runtime store guard also migrates legacy `'cabin'` safely to `'window'`
    useTrainStore.getState().setCameraMode('cabin' as unknown as 'window')
    expect(useTrainStore.getState().cameraMode).toBe('window')
  })

  it('registers all 7 interactable capability flags across Car 02, Car 04, Car 05 and Car 07', () => {
    const { CAR_INTERIOR_REGISTRY } = TrainInteriorLayer

    for (const id of ['lounge', 'sleeper', 'deluxe', 'bistro'] as const) {
      const cap = CAR_INTERIOR_REGISTRY[id].capabilities
      expect(cap.lights).toBe(true)
      expect(cap.seats).toBe(true)
      expect(cap.coffee).toBe(true)
      expect(cap.journal).toBe(true)
      expect(cap.windowBlind).toBe(true)
    }

    // Berth privacy curtains & compartment sliding doors exist specifically on Car 04 & Car 05
    expect(CAR_INTERIOR_REGISTRY.lounge.capabilities.berthCurtain).toBe(false)
    expect(CAR_INTERIOR_REGISTRY.lounge.capabilities.compartmentDoor).toBe(false)
    expect(CAR_INTERIOR_REGISTRY.bistro.capabilities.berthCurtain).toBe(false)
    expect(CAR_INTERIOR_REGISTRY.bistro.capabilities.compartmentDoor).toBe(false)

    expect(CAR_INTERIOR_REGISTRY.sleeper.capabilities.berthCurtain).toBe(true)
    expect(CAR_INTERIOR_REGISTRY.sleeper.capabilities.compartmentDoor).toBe(true)
    expect(CAR_INTERIOR_REGISTRY.deluxe.capabilities.berthCurtain).toBe(true)
    expect(CAR_INTERIOR_REGISTRY.deluxe.capabilities.compartmentDoor).toBe(true)
  })

  it('animates berth privacy curtains and compartment sliding doors cleanly on Car 04 and Car 05', () => {
    const spline = new WorldSpline()
    const consist = new TrainExteriorLayer.TrainConsist(null)
    const sleeper = consist.getCarriageById('sleeper')
    const deluxe = consist.getCarriageById('deluxe')

    expect(sleeper.berthCurtainPanels.length).toBeGreaterThan(0)
    expect(sleeper.compartmentDoors.length).toBeGreaterThan(0)
    expect(deluxe.berthCurtainPanels.length).toBeGreaterThan(0)
    expect(deluxe.compartmentDoors.length).toBeGreaterThan(0)

    const baseUpdate = {
      dt: 0,
      elapsed: 0,
      speedMs: 0,
      accelerationMs2: 0,
      daylightFactor: 0.8,
      weather: 'clear' as const,
      skyHorizon: new THREE.Color('#c2dcf0'),
      cameraMode: 'window' as const,
      cameraWorldPos: new THREE.Vector3(),
      activeCarriage: 'deluxe' as const,
      cabinLampsOn: true,
      stoveLit: true,
      curtainsClosed: false
    }

    // Closed door & open corridor-parallel privacy curtain baseline
    consist.update(spline, 0, {
      ...baseUpdate,
      berthCurtainsClosed: false,
      compartmentDoorOpen: false
    })
    expect(sleeper.berthCurtainPanels[0].slideAxis).toBe('z')
    expect(deluxe.berthCurtainPanels[0].slideAxis).toBe('z')
    const openScaleZ = deluxe.berthCurtainPanels[0].mesh.scale.z
    const openSleeperScaleZ = sleeper.berthCurtainPanels[0].mesh.scale.z
    const closedDoorLeafAZ = deluxe.compartmentDoors[0].leaves[0].group.position.z
    const closedSleeperDoorZ = sleeper.compartmentDoors[0].leaves[0].group.position.z
    expect(consist.getInteriorInteractableState().berthCurtainProgress).toBe(0)
    expect(consist.getInteriorInteractableState().compartmentDoorProgress).toBe(0)

    // Toggle berth curtain CLOSED and compartment sliding door OPEN
    consist.update(spline, 0, {
      ...baseUpdate,
      berthCurtainsClosed: true,
      compartmentDoorOpen: true
    })
    expect(consist.getInteriorInteractableState().berthCurtainProgress).toBe(1)
    expect(consist.getInteriorInteractableState().compartmentDoorProgress).toBe(1)
    expect(deluxe.berthCurtainPanels[0].mesh.scale.z).toBeGreaterThan(openScaleZ + 0.5)
    expect(sleeper.berthCurtainPanels[0].mesh.scale.z).toBe(openSleeperScaleZ)
    expect(sleeper.compartmentDoors[0].leaves[0].group.position.z).toBe(closedSleeperDoorZ)
    consist.update(spline, 0, {
      ...baseUpdate,
      activeCarriage: 'sleeper',
      berthCurtainsClosed: true,
      compartmentDoorOpen: true
    })
    expect(sleeper.berthCurtainPanels[0].mesh.scale.z).toBeGreaterThan(openSleeperScaleZ + 0.5)
    expect(deluxe.compartmentDoors[0].leaves[0].group.position.z).toBeLessThan(closedDoorLeafAZ - 0.25)
    expect(sleeper.compartmentDoors[0].leaves[0].group.position.z).toBeGreaterThan(closedSleeperDoorZ + 0.5)

    // Verify all carriage shells remain permanently solid & opaque (no cutaway fading!)
    const shellDiag = consist.getCutawayDiagnostics('deluxe')
    expect(shellDiag.roofOpacity).toBe(1)
    expect(shellDiag.wallLeftOpacity).toBe(1)
    expect(shellDiag.wallRightOpacity).toBe(1)
    expect(shellDiag.allExteriorOpaque).toBe(true)

    consist.dispose()
  })

  it('persists, stamps, lists newest-first, and deletes Travel Journal notes cleanly in localStorage', () => {
    const storage = createMemoryStorage()
    expect(TrainInteriorLayer.loadTravelJournalEntries(storage)).toEqual([])

    const res1 = TrainInteriorLayer.addTravelJournalEntry(
      {
        text: 'Morning coffee departing Zürich HB.',
        stationName: 'Zürich HB',
        localTimeLabel: '8:15 AM',
        localZoneLabel: 'CET',
        ianaTimeZone: 'Europe/Zurich',
        latitudeDeg: 47.38,
        longitudeDeg: 8.54,
        weather: 'snow',
        temperatureC: -2,
        carriageTitle: 'Car 05 · Deluxe Suite',
        now: new Date('2026-12-14T07:15:00.000Z')
      },
      storage
    )
    expect(res1.entry).not.toBeNull()
    expect(res1.entries).toHaveLength(1)
    expect(res1.entry?.stationName).toBe('Zürich HB')
    expect(res1.entry?.ianaTimeZone).toBe('Europe/Zurich')
    expect(res1.entry?.localTimeLabel).toBe('8:15 AM')
    expect(res1.entry?.weather).toBe('snow')

    const res2 = TrainInteriorLayer.addTravelJournalEntry(
      {
        text: 'Clear alpine ridge above the Gotthard viaduct.',
        stationName: 'Arth-Goldau',
        localTimeLabel: '9:04 AM',
        localZoneLabel: 'CET',
        ianaTimeZone: 'Europe/Zurich',
        latitudeDeg: 47.05,
        longitudeDeg: 8.55,
        weather: 'clear',
        temperatureC: 1,
        carriageTitle: 'Car 04 · Nightjet Sleeper',
        now: new Date('2026-12-14T08:04:00.000Z')
      },
      storage
    )
    expect(res2.entries).toHaveLength(2)
    // Newest-first ordering
    expect(res2.entries[0].stationName).toBe('Arth-Goldau')
    expect(res2.entries[1].stationName).toBe('Zürich HB')

    // Reload from storage verifies persistence
    const reloaded = TrainInteriorLayer.loadTravelJournalEntries(storage)
    expect(reloaded).toHaveLength(2)
    expect(reloaded[0].text).toContain('Gotthard')

    // Blank notes are ignored
    const blank = TrainInteriorLayer.addTravelJournalEntry(
      {
        text: '   ',
        stationName: 'Zürich HB',
        localTimeLabel: '9:10 AM',
        localZoneLabel: 'CET',
        ianaTimeZone: 'Europe/Zurich',
        latitudeDeg: 47.38,
        longitudeDeg: 8.54,
        weather: 'clear',
        temperatureC: 0,
        carriageTitle: 'Car 02 · 1st Class Saloon'
      },
      storage
    )
    expect(blank.entry).toBeNull()
    expect(blank.entries).toHaveLength(2)

    // Delete first entry
    const afterDelete = TrainInteriorLayer.deleteTravelJournalEntry(res2.entry!.id, storage)
    expect(afterDelete).toHaveLength(1)
    expect(afterDelete[0].id).toBe(res1.entry!.id)
  })
})
