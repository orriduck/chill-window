import '../support/embeddedWebp'
import { readFileSync } from 'node:fs'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { describe, expect, it } from 'vitest'
import { ASSET_MANIFEST, dequantizeLoadedScene, type AssetRegistry } from '../../core/Assets'
import { StationManager, type ExternalHeroPoolRegistration } from '../../stations/StationBuilder'
import { getStationIndexById, getStationPlatformSide, getStationStopS } from '../../world/GlobalRailNetwork'
import { WorldSpline } from '../../world/WorldSpline'
import {
  NORTH_ATLANTIC_STATION_SPECS,
  NorthAtlanticStationStreamer
} from '../../world/northAtlantic/NorthAtlanticStationStreamer'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

async function loadTemplate(urlPath: string): Promise<THREE.Group> {
  const cleanPath = urlPath.split('?')[0]
  const bytes = readFileSync('public' + cleanPath)
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
  dequantizeLoadedScene(scene)
  return scene
}

describe('NorthAtlanticStationStreamer runtime mounting', () => {
  it('mounts Reykjavík, Höfn, and Tórshavn heroes aligned to railhead & platformSide, wires canopy/traveler pools, and suppresses generic stations', async () => {
    const templates = new Map<string, THREE.Group>()
    for (const spec of NORTH_ATLANTIC_STATION_SPECS) {
      const url = ASSET_MANIFEST[spec.modelKey].url
      templates.set(url, await loadTemplate(url))
    }

    const released: string[] = []
    const mockAssets = {
      loadRegionAsset: async () => {},
      releaseRegionAsset: (u: string) => { released.push(u) },
      getRegionTemplate: (u: string) => templates.get(u) ?? null
    } as unknown as AssetRegistry

    const spline = new WorldSpline()
    const stationManager = new StationManager(spline, null)
    const streamer = new NorthAtlanticStationStreamer(mockAssets)
    const pools = new Map<string, ExternalHeroPoolRegistration>()
    streamer.setPoolCallbacks(
      (entry) => {
        pools.set(entry.stationId, entry)
        stationManager.setExternalHeroPool(entry)
      },
      (id) => {
        pools.delete(id)
        stationManager.clearExternalHeroPool(id)
      }
    )

    for (const spec of NORTH_ATLANTIC_STATION_SPECS) {
      const idx = getStationIndexById(spec.stationId)
      const stopS = getStationStopS(idx)
      expect(getStationPlatformSide(idx)).toBe(spec.platformSide)

      // StationManager must suppress generic procedural station-arctic-modern/halt at all 3 hero stops
      stationManager.rebuildAround(stopS)
      const proceduralStationGroups = stationManager.group.children.filter((c) => c.name.startsWith('Station_'))
      expect(proceduralStationGroups.length, `${spec.stationId} should suppress generic procedural station`).toBe(0)

      // Streamer mounts hero cleanly at railhead datum and registers canopy/traveler pools
      streamer.update(spline, stopS, 0.15)
      const heroNode = streamer.group.getObjectByName(`NorthAtlanticHero_${spec.stationId}`)
      expect(heroNode?.visible, `${spec.stationId} hero mounted`).toBe(true)

      const pool = pools.get(spec.stationId)
      expect(pool, `${spec.stationId} pool registered`).toBeDefined()
      expect(pool!.canopyLights.length).toBeGreaterThanOrEqual(1)
      expect(pool!.canopyLights.length).toBeLessThanOrEqual(2)
      expect(pool!.travelers.length).toBe(4)

      // All canopy lights and travelers sit on the exact platform side (+X for Reykjavík/Tórshavn, -X for Höfn)
      for (const pt of pool!.canopyLights) {
        expect(Math.sign(pt.x)).toBe(spec.platformSide)
      }
      for (const tr of pool!.travelers) {
        expect(Math.sign(tr.localX)).toBe(spec.platformSide)
      }

      // Updating StationManager drives the permanent light pool cleanly without error
      stationManager.update(stopS, 1.0, 0.12, 'dwelling', idx, 0.1, 0.2, 21.5)
    }

    // Moving far away releases all region hero assets cleanly
    streamer.update(spline, 0, 0.85)
    expect(released.length).toBe(3)
    expect(pools.size).toBe(0)

    streamer.dispose()
    stationManager.dispose()
  })
})
