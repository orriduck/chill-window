import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { WorldSpline } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { LegTowns, decodeTowns } from '../../world/stations/LegTowns'
import { StationSurroundingsSystem } from '../../world/stations/StationSurroundings'
import {
  setStationKitBuiltUpFor,
  setStationKitTerrain,
  stationKitBuiltUpChangedStops,
  stationKitBuiltUpVersion
} from '../../world/stations/stationKits'
import { legLineAt, legScapePast, loadScapes } from '../../world/legScape'
import { TOWNS } from '../../generated/lines/zurich-sargans/towns'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'

beforeAll(loadScapes)

afterEach(() => {
  setStationKitTerrain('innsbruck-hbf', null)
  setStationKitBuiltUpFor('sargans@90050', null)
  setStationKitBuiltUpFor('zurich-hb@0', null)
})

describe('in-window scenery stability (zero pop-in / mid-view wipe)', () => {
  it('does not wipe visible LegTowns tiles when a distant station pack loads or evicts terrain.bin', () => {
    const at = 13_000 + 13_000 - legScapePast(13_000, 0)!
    const spline = new WorldSpline(at)
    const surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(at)
    const { line } = legLineAt(at, 0)!
    const houses = decodeTowns(TOWNS).filter((h) => h.past > 12_000 && h.past < 12_400)
    const towns = new LegTowns(spline, surface, new THREE.MeshStandardNodeMaterial())
    Object.assign(towns, { line, houses })

    towns.update(at, 1, 60_000)
    const visibleTile = towns.group.children[0]
    expect(visibleTile).toBeDefined()

    // Innsbruck is >250 km away from s = 13 km: prefetching or evicting its terrain.bin must NOT wipe visible tiles!
    setStationKitTerrain('innsbruck-hbf', { cellM: 100, n: 3, h: new Int16Array(9) })
    towns.update(at, 1 / 45, 60_000)
    expect(towns.group.children[0]).toBe(visibleTile)

    setStationKitTerrain('innsbruck-hbf', null)
    towns.update(at, 1 / 45, 60_000)
    expect(towns.group.children[0]).toBe(visibleTile)
  })

  it('tracks built-up kit changes per station stop so distant kit loads never invalidate in-view forest slices', () => {
    const v0 = stationKitBuiltUpVersion()
    const dummyBuiltUp = {
      originX: 0,
      originZ: 0,
      fx: 0,
      fz: 1,
      lx: 1,
      lz: 0,
      tileM: 100,
      cover: new Map<number, number>(),
      green: [],
      houses: { near: () => false } as never,
      yardAt: () => false
    }

    setStationKitBuiltUpFor('sargans@90050', dummyBuiltUp)
    const changed = stationKitBuiltUpChangedStops(v0)
    expect(changed).toEqual([90050])
    // A train near Zurich (s = 1000) is >80 km away from Sargans (90050), so its slices are unaffected
    expect(changed!.some((stopS) => Math.abs(1000 - stopS) <= 6_000)).toBe(false)
  })

  it('evaluates Ring B visibility in rotated bakedRoot space so non-North stations never pop city blocks', () => {
    const stopS = getStationStopS(getStationIndexById('zurich-hb'))
    const spline = new WorldSpline(stopS)
    const surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(stopS)

    const sys = new StationSurroundingsSystem(
      spline,
      surface,
      { uDaylight: uniform(1), uWetness: uniform(0), uSnowCover: uniform(0) },
      null
    )

    // Create a synthetic kit whose bakedRoot is rotated 90 deg (+Z local maps to +X world).
    const group = new THREE.Group()
    const bakedRoot = new THREE.Group()
    bakedRoot.rotation.y = Math.PI / 2
    group.add(bakedRoot)

    // Place a Ring B block at bakedRoot-local z = +1400 m (which is world x = +1400 m, z = 0).
    const geom = new THREE.BoxGeometry(200, 30, 200)
    geom.translate(0, 15, 1400)
    geom.computeBoundingBox()
    geom.computeBoundingSphere()
    const ringBMesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial())
    bakedRoot.add(ringBMesh)

    const fakeKit = {
      key: 'rot-test@0',
      id: 'rot-test',
      stopS: 0,
      state: 'ready',
      group,
      bakedRoot,
      heroRoot: null,
      heroDetailGroup: null,
      ringMeshes: { A: [], B: [ringBMesh], Bfar: [], C: [], D: [], roads: [] },
      streetPropCaches: []
    }

    // Camera stands right next to the block in world space: (x = +1350, y = 5, z = 0) -> distance 50 m (< 1700 m)!
    // Without the rotation fix, unrotated distance to (0, 15, 1400) was sqrt(1350^2 + 1400^2) = 1945 m > 1700 m (HIDDEN!).
    ;(sys as unknown as { cameraPos: THREE.Vector3 }).cameraPos = new THREE.Vector3(1350, 5, 0)
    ;(sys as unknown as { applyRingVisibility: (k: unknown) => void }).applyRingVisibility(fakeKit)

    expect(ringBMesh.visible).toBe(true)
    geom.dispose()
    ;(ringBMesh.material as THREE.Material).dispose()
    sys.dispose()
  })
})
