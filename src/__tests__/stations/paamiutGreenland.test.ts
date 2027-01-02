import '../support/embeddedWebp'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { Mesh, MeshStandardMaterial } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { describe, expect, it } from 'vitest'
import { dequantizeLoadedScene } from '../../core/Assets'
import { BIOME_REGISTRY } from '../../world/BiomeRegistry'
import {
  GLOBAL_LEGS,
  SCENERY_LOOP_M,
  getGlobalStationById,
  getStationPlatformSide
} from '../../world/GlobalRailNetwork'
import { isStationOpen } from '../../world/openStations'
import {
  GREENLAND_CLAPBOARD_HEX,
  PAAMIUT_GREENLAND_CONFIG,
  buildPaamiutAccessRoadLocal,
  mountGreenlandStation
} from '../../world/greenland/GreenlandStationMount'
import { TOWN_LOOKS } from '../../world/stations/townLooks'
import { STATION_KIT_IDS } from '../../world/stations/stationKits'

const GLB_PATH = 'public/models/world/greenland_station_kit.glb'

describe('Greenland Wave A #2: Nuuk -> Paamiut corridor', () => {
  it('locks the Paamiut anchor while preserving Nuuk, SCENERY_LOOP_M, and closed status', () => {
    const nuuk = getGlobalStationById('nuuk-greenland')
    const paamiut = getGlobalStationById('paamiut')
    const leg = GLOBAL_LEGS.find((l) => l.fromStationId === 'nuuk-greenland' && l.toStationId === 'paamiut')!

    expect(nuuk.latDeg).toBe(64.18)
    expect(nuuk.lonDeg).toBe(-51.72)
    expect(nuuk.elevationM).toBe(24)
    expect(nuuk.ianaTimeZone).toBe('America/Nuuk')
    expect(getStationPlatformSide(nuuk.stationNumber)).toBe(1)

    expect(paamiut.latDeg).toBeCloseTo(PAAMIUT_GREENLAND_CONFIG.hallLat, 6)
    expect(paamiut.lonDeg).toBeCloseTo(PAAMIUT_GREENLAND_CONFIG.hallLon, 6)
    expect(paamiut.elevationM).toBe(32)
    expect(paamiut.ianaTimeZone).toBe('America/Nuuk')
    expect(getStationPlatformSide(paamiut.stationNumber)).toBe(-1)
    expect(STATION_KIT_IDS).toContain('paamiut')

    expect(leg).toBeDefined()
    expect(leg.sceneryStartS).toBe(39_859_424)
    expect(leg.lengthM).toBeGreaterThan(300_000)
    expect(leg.lengthM).toBeLessThan(315_000)
    expect(SCENERY_LOOP_M).toBe(44_770_521)
    expect(isStationOpen(paamiut.index)).toBe(false)
    expect(isStationOpen(nuuk.index)).toBe(false)
  })

  it('enforces high-Arctic climate and colorful Nordic clapboard house palettes across Greenland', () => {
    for (const id of ['nuuk-greenland', 'paamiut']) {
      const biome = BIOME_REGISTRY.find((b) => b.stationId === id)!
      expect(biome.snowCover).toBeGreaterThanOrEqual(0.88)
      expect(biome.frozenLake).toBeGreaterThanOrEqual(0.72)
      expect(biome.treeDensity).toBe(0)
      expect(biome.treeSpecies.some(([sp]) => sp === 'silver-birch' || sp === 'autumn-maple')).toBe(false)
    }
    expect(GREENLAND_CLAPBOARD_HEX).toContain(0xb9382d)
    expect(GREENLAND_CLAPBOARD_HEX).toContain(0xe89d1c)
    expect(GREENLAND_CLAPBOARD_HEX).toContain(0x245eaa)
    expect(GREENLAND_CLAPBOARD_HEX).toContain(0x287f99)
    expect(GREENLAND_CLAPBOARD_HEX).toContain(0xe5e2da)
    expect(TOWN_LOOKS.greenland.walls.length).toBeGreaterThanOrEqual(5)
    expect(TOWN_LOOKS.greenland.roofs.length).toBeGreaterThanOrEqual(4)
  })

  it('mounts greenland_station_kit.glb read-only with Paamiut moss enamel and Qipoqqaq Aqq. access road', async () => {
    const bytes = readFileSync(GLB_PATH)
    expect(createHash('sha256').update(bytes).digest('hex').slice(0, 8)).toBe('03528f00')

    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
    dequantizeLoadedScene(scene)

    const mounted = mountGreenlandStation(scene, PAAMIUT_GREENLAND_CONFIG)
    expect(mounted.name).toBe('GreenlandStation:paamiut')

    const origRoof = (scene.getObjectByName('SnowRoofAndCladding') as Mesh).material as MeshStandardMaterial
    const origHex = origRoof.color.getHex()
    const mountedRoof = (mounted.getObjectByName('SnowRoofAndCladding') as Mesh).material as MeshStandardMaterial
    expect(mountedRoof).not.toBe(origRoof)
    expect(mountedRoof.color.getHex()).toBe(0x50816b)
    expect(origRoof.color.getHex()).toBe(origHex)

    const lot = mounted.getObjectByName('PolarForecourt')!
    expect(lot.rotation.y).toBeCloseTo(Math.PI, 6)

    const road = buildPaamiutAccessRoadLocal()
    expect(road.length).toBeGreaterThanOrEqual(4)
    expect(road[0]).toEqual([-26.32, -35.9])
    expect(road.at(-1)).toEqual([34.87, -63.61])
  })

  it('keeps refined z11 corridor profile smooth, non-overlapping, and paamiut.terrain.json free of bathymetry cliffs', () => {
    const line = JSON.parse(readFileSync('tools/station-refs/lines/nuuk-greenland-paamiut.json', 'utf8'))
    const prof = line.profile as [number, number, number, number, number][]
    expect(prof.length).toBeGreaterThan(600)
    expect(prof[0][4]).toBeCloseTo(24.0, 2)
    expect(prof.at(-1)![4]).toBeCloseTo(32.0, 2)
    expect(line.datumOffset.nuukZ11Z12PeakM).toBeCloseTo(25.69, 2)
    expect(line.datumOffset.paamiutZ11ModeM).toBeCloseTo(31.62, 2)

    const grades: number[] = []
    for (let i = 1; i < prof.length; i++) {
      grades.push(((prof[i][4] - prof[i - 1][4]) / (prof[i][0] - prof[i - 1][0])) * 1000)
      expect(prof[i][3]).toBeGreaterThanOrEqual(0)
    }
    expect(grades.slice(0, 2).every((g) => Math.abs(g) < 0.01)).toBe(true)
    expect(grades.slice(-2).every((g) => Math.abs(g) < 0.01)).toBe(true)
    expect(Math.max(...grades.map(Math.abs))).toBeLessThanOrEqual(18.0)
    let maxDg = 0
    for (let i = 1; i < grades.length; i++) {
      maxDg = Math.max(maxDg, Math.abs(grades[i] - grades[i - 1]))
    }
    expect(maxDg).toBeLessThanOrEqual(5.0)

    const segs = line.segments as { kind: string; startM: number; endM: number; gorgeCarve: boolean }[]
    expect(segs[0].startM).toBe(0)
    expect(segs.at(-1)!.endM).toBe(line.legM)
    for (let i = 1; i < segs.length; i++) expect(segs[i].startM).toBe(segs[i - 1].endM)
    const tuns = segs.filter((s) => s.kind === 'tunnel')
    const vias = segs.filter((s) => s.kind === 'viaduct')
    for (const t of tuns) {
      for (const b of vias) expect(Math.max(t.startM, b.startM) < Math.min(t.endM, b.endM)).toBe(false)
      const inTun = prof.filter(([s]) => s >= t.startM && s < t.endM)
      expect(inTun[0][3] - inTun[0][4]).toBeGreaterThanOrEqual(8.0)
      expect(inTun.at(-1)![3] - inTun.at(-1)![4]).toBeGreaterThanOrEqual(8.0)
    }

    const ter = JSON.parse(readFileSync('public/stations/paamiut.terrain.json', 'utf8'))
    expect(ter.baseM).toBe(32.0)
    const raw = Buffer.from(ter.h, 'base64')
    for (let i = 0; i < raw.length; i += 2) {
      const absM = ter.baseM + raw.readInt16LE(i) / 10
      expect(absM).toBeGreaterThanOrEqual(-2.05)
    }
  })
})
