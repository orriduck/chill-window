import { existsSync, readFileSync } from 'node:fs'
import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import { afterEach, describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { WorldSpline } from '../world/WorldSpline'
import { buildWater, newAcc } from '../world/stations/StationKitGeometry'
import { stationPanoramaShapes } from '../world/stations/StationPanorama'
import { makePlacer, StationSurroundingsSystem } from '../world/stations/StationSurroundings'
import {
  applyStationKitFlatten, decodeStationKitTerrain, sampleStationKitTerrain,
  setStationKitTerrain, stationKitTreeKeep, stationTerrainRadius
} from '../world/stations/stationKits'
// @ts-expect-error offline ESM reference generator
import { writeTerrainGrid } from '../../tools/station-refs/lib/terrainGrid.mjs'

const id = 'boston-south'
const stopS = getStationStopS(getStationIndexById(id))
const kit = JSON.parse(readFileSync('public/stations/boston-south.json', 'utf8'))
const raw = JSON.parse(readFileSync('public/stations/boston-south.terrain.json', 'utf8'))
const dem = decodeStationKitTerrain(raw)

describe('Boston South MassGIS disk', () => {
  afterEach(() => setStationKitTerrain(id, null))

  it('drops a pending through kit even at identical chainage and invalidates the old terrain frame', () => {
    const spline = new WorldSpline(stopS)
    const surface = new UnifiedWorldSurface(spline)
    const sys = new StationSurroundingsSystem(
      spline, surface, { uDaylight: uniform(1), uWetness: uniform(0), uSnowCover: uniform(0) },
      null, () => new Promise<string>(() => {})
    )
    try {
      const through = surface.getStopWorldPos()
      sys.update(stopS, 1 / 45)
      expect(sys.getDiagnostics().stations).toHaveLength(1)
      spline.bostonDeparture = true
      sys.dropUnlessNear(stopS)
      expect(sys.getDiagnostics().stations).toHaveLength(0)
      spline.rebaseToS(stopS)
      const local = surface.getStopWorldPos()
      expect(local).not.toBe(through)
      expect(local(stopS)).toMatchObject({ x: 0, z: 0, fx: 0, fz: 1 })
      expect(spline.sampleLocal(stopS).worldPos.z).toBeCloseTo(81.96)
      spline.bostonDeparture = false
      spline.rebaseToS(stopS)
      expect(surface.getStopWorldPos()).not.toBe(local)
    } finally {
      sys.dispose()
    }
  })

  it('retains the aligned survey on ordinary kit refresh and resolves both sides of the island shore', async () => {
    expect(await writeTerrainGrid(id, 'docs/landscape/stations/osm', 'public/stations')).toMatchObject({ n: 309, cellM: 75, source: raw.source })
    expect(stationTerrainRadius(dem)).toBe(11500)
    expect(sampleStationKitTerrain(dem, 0, 0)).toBe(0)
    expect(sampleStationKitTerrain(dem, -750, -6600)).toBeCloseTo(-5.5)
    expect(sampleStationKitTerrain(dem, -750, -6525)).toBeCloseTo(5.3)
    expect(sampleStationKitTerrain(dem, -750, -6450)).toBeCloseTo(22.7)
    expect(sampleStationKitTerrain(dem, -5475, 6375)).toBeCloseTo(103.7)
  })

  it('preserves the bed, terrace, rail grade, full 10 km radius and smooth outer fade', () => {
    setStationKitTerrain(id, dem)
    const stop = () => ({ x: 0, y: 10.8, z: 0, fx: 1, fz: 0, lx: 0, lz: -1 })
    const at = (a: number, l: number, side = 300) => applyStationKitFlatten(80, stopS, side, 10.8, a, -l, stop)
    expect(at(0, 0, 8)).toBe(80)
    expect(at(0, 16, 16)).toBeCloseTo(10.4)
    expect(at(0, 2100)).toBeCloseTo(10.4)
    expect(at(-750, -6450, 60)).toBe(80)
    for (const r of [2800, 5000, 10000, 10750, 11500]) {
      for (let i = 0; i < 72; i++) {
        const a = r * Math.cos(i * Math.PI / 36), l = r * Math.sin(i * Math.PI / 36)
        const y = 10.4 + sampleStationKitTerrain(dem, a, l)
        expect(at(a, l)).toBeCloseTo(r === 11500 ? 80 : r === 10750 ? (y + 80) / 2 : y, 6)
      }
    }
  })

  it('keeps the existing water vertices on the rendered terrace and uses the disk for the horizon', () => {
    setStationKitTerrain(id, dem)
    const spline = new WorldSpline(stopS)
    const placer = makePlacer(spline, new UnifiedWorldSurface(spline), stopS, spline.sampleLocal(stopS).worldPos.clone())
    const acc = newAcc()
    Array.from(buildWater(kit, placer, acc, 2000))
    expect(acc.idx.length).toBeGreaterThan(0)
    for (let i = 0; i < acc.pos.length; i += 3) {
      const [x, y, z] = acc.pos.slice(i, i + 3)
      expect(y - placer.ground(x, z).high).toBeCloseTo(0.02, 6)
    }
    const frame = { fx: 1, fz: 0, lx: 0, lz: -1, travelBearingDeg: kit.travelBearingDeg }
    const p = stationPanoramaShapes(kit, frame, dem)
    const stripped = stationPanoramaShapes({ ...kit, skyline: { ...kit.skyline, terrain: [] } }, frame, dem)
    expect(p.terrain).toEqual(stripped.terrain)
    expect(p.ridgeDistM).toEqual(stripped.ridgeDistM)
    expect(Math.max(...p.terrain)).toBeGreaterThan(0.6)
  })

  // Like stationPacks.test, exercise the streamed files only after a local pack build.
  it.skipIf(!existsSync('public/packs/index.json'))('streams the surveyed water separately from the terrain and preserves the island and core', async () => {
    const index = JSON.parse(readFileSync('public/packs/index.json', 'utf8'))
    const pack = index.packs.find((p: { id: string }) => p.id === id)
    const dir = 'public/packs/' + pack.path
    const text = readFileSync(dir + 'kit.json', 'utf8')
    expect(JSON.parse(text).harbour).toEqual(raw.harbour)
    const load = (file: string) => async () => Uint8Array.from(readFileSync(dir + file)).buffer
    setStationKitTerrain(id, dem)
    const spline = new WorldSpline(stopS)
    spline.bostonDeparture = true
    const surface = new UnifiedWorldSurface(spline)
    surface.syncActiveRingBounds({ focusS: stopS })
    const sys = new StationSurroundingsSystem(
      spline, surface, { uDaylight: uniform(1), uWetness: uniform(0), uSnowCover: uniform(0) },
      null, async () => text, undefined, undefined, load(pack.files.scene.file), load(pack.files.hero.file),
      null, undefined, undefined, null, load(pack.files.corridor.file)
    )
    try {
      for (let f = 0; f < 1000; f++) {
        sys.update(stopS, 1 / 45)
        if (sys.getDiagnostics().stations[0]?.state === 'ready') break
        await new Promise(resolve => setTimeout(resolve, 0))
      }
      expect(sys.getDiagnostics().stations[0]?.state).toBe('ready')
      sys.group.updateMatrixWorld(true)
      const meshes: THREE.Mesh[] = []
      sys.group.traverse(obj => {
        if (obj instanceof THREE.Mesh && obj.name === 'StationKit_boston-south_roads' &&
            obj.geometry.index?.count === raw.harbour.indices.length) meshes.push(obj)
      })
      expect(meshes).toHaveLength(1)
      const mesh = meshes[0]
      expect(sys.group.getObjectsByProperty('name', 'BostonSouth')).toHaveLength(1)
      expect(sys.group.getObjectsByProperty('name', 'Frontage_Road')).toHaveLength(1)
      const anchor = new THREE.Vector3(0, spline.sampleLocal(stopS).worldPos.y, 0)
      const at = (a: number, l: number) => {
        const origin = anchor.clone().add(new THREE.Vector3(l, 100, a))
        return new THREE.Raycaster(origin, new THREE.Vector3(0, -1, 0)).intersectObject(mesh)[0]?.point.y
      }
      expect(at(0, 0)).toBeUndefined()
      expect(at(0, -1500)).toBeUndefined()
      expect(at(-750, -6450)).toBeUndefined()
      expect(at(0, -6000)).toBeCloseTo(4.92, 4)
      expect(at(-934, 3047)).toBeCloseTo(6.52, 4)
      expect(stationKitTreeKeep(anchor.x - 6000, anchor.z)).toBe(0)
      expect(stationKitTreeKeep(anchor.x - 6450, anchor.z - 750)).toBe(1)
      expect(mesh.geometry.getAttribute('tint').getW(0)).toBeCloseTo(2 / 255, 6)
    } finally {
      sys.dispose()
    }
  }, 30_000)
})
