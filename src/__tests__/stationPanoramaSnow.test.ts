import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { color, float, uniform } from 'three/tsl'
import { decodeStationKitTerrain, type StationKitPanorama } from '../world/stations/stationKits'
import {
  DEFAULT_RIDGE_DIST_M,
  PANORAMA_WIDTH,
  paintStationPanorama,
  stationPanoramaShapes,
  terrainBaseRgb
} from '../world/stations/StationPanorama'
import type { StationKitData } from '../world/stations/StationKitGeometry'
import { CITY_RING_ID, HorizonBandSystem } from '../world/regions/horizons/HorizonBandSystem'
import { createAuditRig } from '../world/regions/RegionWorldAudit'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'

function loadKit(id: string): StationKitData {
  return JSON.parse(readFileSync(resolve('public/stations', `${id}.json`), 'utf8')) as StationKitData
}

function loadTerrain(id: string) {
  const raw = JSON.parse(readFileSync(resolve('public/stations', `${id}.terrain.json`), 'utf8')) as { cellM: number; n: number; h: string }
  return decodeStationKitTerrain(raw)
}

function makeFakeImageContext(w: number, h: number) {
  let stored: { width: number; height: number; data: Uint8ClampedArray } | null = null
  const rects: { x: number; y: number; w: number; h: number; fill: string }[] = []
  const ctx = {
    fillStyle: '#000',
    clearRect: (x: number, y: number, rw: number, rh: number) => {
      if (!stored) return
      const x0 = Math.max(0, Math.floor(x))
      const y0 = Math.max(0, Math.floor(y))
      const x1 = Math.min(w, Math.ceil(x + rw))
      const y1 = Math.min(h, Math.ceil(y + rh))
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          const off = (py * w + px) * 4
          stored.data[off] = 0
          stored.data[off + 1] = 0
          stored.data[off + 2] = 0
          stored.data[off + 3] = 0
        }
      }
    },
    fillRect: (x: number, y: number, rw: number, rh: number) => {
      rects.push({ x, y, w: rw, h: rh, fill: ctx.fillStyle })
      if (!stored) return
      if (ctx.fillStyle === '#000') {
        const x0 = Math.max(0, Math.floor(x))
        const y0 = Math.max(0, Math.floor(y))
        const x1 = Math.min(w, Math.ceil(x + rw))
        const y1 = Math.min(h, Math.ceil(y + rh))
        for (let py = y0; py < y1; py++) {
          for (let px = x0; px < x1; px++) {
            const off = (py * w + px) * 4
            stored.data[off] = 0
            stored.data[off + 1] = 0
            stored.data[off + 2] = 0
            stored.data[off + 3] = 255
          }
        }
      }
    },
    createImageData: (iw: number, ih: number) => ({ width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4) }),
    putImageData: (img: { width: number; height: number; data: Uint8ClampedArray }) => {
      stored = img
    },
    getImage: () => stored,
    rects
  }
  return ctx
}

describe('station panorama terrain albedo and snow alignment', () => {
  it('uses un-hazed dark forest tones low and alpine granite tones high without vertical striping', () => {
    const low = terrainBaseRgb(100, 0.1, 400, 180)
    const high = terrainBaseRgb(1450, 0.9, 400, 30)
    const lum = (rgb: [number, number, number]) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]

    // Old baked mixHex(0x5b6a52, 0xc9d2d8, 0.35) was rgb(130, 142, 128) (lum ~138).
    // Low forest must be genuinely dark green, not pale sage-grey.
    expect(lum(low)).toBeLessThan(85)
    expect(low[1]).toBeGreaterThan(low[0])
    expect(low[1]).toBeGreaterThan(low[2])

    // High alpine elevation shifts to neutral-cool rock (blue close to or above green/red).
    expect(lum(high)).toBeGreaterThan(lum(low))
    expect(high[2]).toBeGreaterThanOrEqual(high[1])

    // Seamless horizontal wrap across column 0 / PANORAMA_WIDTH - 1.
    const edgeA = terrainBaseRgb(900, 0.6, 0, 80)
    const edgeB = terrainBaseRgb(900, 0.6, PANORAMA_WIDTH - 1, 80)
    for (let c = 0; c < 3; c++) expect(Math.abs(edgeA[c] - edgeB[c])).toBeLessThanOrEqual(4)
  })

  it('derives real ridge distances from DEM terrain so Innsbruck peaks reach alpine height while Zurich stays low', () => {
    const ibKit = loadKit('innsbruck-hbf')
    const zhKit = loadKit('zurich-hb')
    const frameOf = (deg: number) => ({ fx: 1, fz: 0, lx: 0, lz: -1, travelBearingDeg: deg })
    const innsbruck = stationPanoramaShapes(ibKit, frameOf(ibKit.travelBearingDeg), loadTerrain('innsbruck-hbf'))
    const zurich = stationPanoramaShapes(zhKit, frameOf(zhKit.travelBearingDeg), loadTerrain('zurich-hb'))
    const fallback = stationPanoramaShapes({ ...ibKit, skyline: { ...ibKit.skyline!, mountains: undefined } }, frameOf(ibKit.travelBearingDeg))

    const ibMaxM = Math.max(...innsbruck.ridgeTopElevM)
    const zhMaxM = Math.max(...zurich.ridgeTopElevM)
    expect(ibMaxM).toBeGreaterThan(1500)
    expect(ibMaxM).toBeLessThan(2300)
    expect(zhMaxM).toBeLessThan(700)
    expect(fallback.ridgeDistM[0]).toBe(DEFAULT_RIDGE_DIST_M)
  })

  it('uses the streamed full disk for both the Zurich ridge silhouette and its distance', () => {
    const kit = loadKit('zurich-hb')
    const frame = { fx: 1, fz: 0, lx: 0, lz: -1, travelBearingDeg: kit.travelBearingDeg }
    const withoutReference = { ...kit, skyline: { ...kit.skyline!, terrain: [] } }
    const dem = loadTerrain(kit.id)
    const ridge = stationPanoramaShapes(withoutReference, frame, dem)
    expect(Math.max(...ridge.terrain)).toBeGreaterThan(3)
    expect(Math.min(...ridge.terrain)).toBeGreaterThan(0)
    expect(ridge.terrain).toEqual(stationPanoramaShapes(kit, frame, dem).terrain)
  })

  it('raises the Zurich silhouette to the mountains beyond the ground disk and never lowers it', () => {
    const kit = loadKit('zurich-hb')
    const frame = { fx: 1, fz: 0, lx: 0, lz: -1, travelBearingDeg: kit.travelBearingDeg }
    const dem = loadTerrain(kit.id)
    const full = stationPanoramaShapes(kit, frame, dem)
    const near = stationPanoramaShapes({ ...kit, skyline: { ...kit.skyline!, mountains: undefined } }, frame, dem)
    const low = (deg: Float32Array) => deg.reduce((n, v) => n + (v < 1.5 ? 1 : 0), 0) / PANORAMA_WIDTH
    expect(full.terrain.every((v, x) => v >= near.terrain[x])).toBe(true)
    expect(low(full.terrain)).toBeLessThan(low(near.terrain) * 0.6)
    const raised = full.terrain.findIndex((v, x) => v > near.terrain[x] + 0.5)
    expect(full.ridgeDistM[raised]).toBeGreaterThan(10_000)
    if (process.env.PRINT_LOW) console.log('low share before/after', low(near.terrain) * 180, low(full.terrain) * 180, 'max raise', Math.max(...full.terrain.map((v, x) => v - near.terrain[x])))
  })

  it('encodes terrain in emissive alpha=0 and restores building silhouettes to alpha=1', () => {
    const kit = loadKit('innsbruck-hbf')
    const frame = { fx: 1, fz: 0, lx: 0, lz: -1, travelBearingDeg: kit.travelBearingDeg }
    const data = stationPanoramaShapes(kit, frame, loadTerrain('innsbruck-hbf'))
    // Keep only one synthetic tall building far out so we verify terrain vs building alpha separation cleanly.
    const synthetic = {
      ...data,
      shapes: [{ c0: 200, c1: 260, topDeg: 10, distM: 2500, wall: 0xd0c4b0, roof: 0x7c4334, windows: false }]
    }
    const aCtx = makeFakeImageContext(PANORAMA_WIDTH, synthetic.height)
    const eCtx = makeFakeImageContext(PANORAMA_WIDTH, synthetic.height)
    for (const _ of paintStationPanorama(synthetic, aCtx as unknown as CanvasRenderingContext2D, eCtx as unknown as CanvasRenderingContext2D)) {
      // run generator to completion
    }
    const aImg = aCtx.getImage()!
    const eImg = eCtx.getImage()!
    const groundRow = synthetic.height - 16
    const pxPerDeg = PANORAMA_WIDTH / 360

    // Pick a column with high terrain outside the synthetic building.
    const tx = 1500
    const peakY = Math.max(0, Math.round(groundRow - synthetic.terrain[tx] * pxPerDeg))
    const terrainOff = (Math.min(synthetic.height - 1, peakY + 4) * PANORAMA_WIDTH + tx) * 4
    expect(aImg.data[terrainOff + 3]).toBe(255)
    expect(eImg.data[terrainOff + 3]).toBe(0)
    // Sky well above ridge stays alpha=0 in albedo and alpha=255 in emissive.
    if (peakY > 10) {
      const skyOff = (2 * PANORAMA_WIDTH + tx) * 4
      expect(aImg.data[skyOff + 3]).toBe(0)
      expect(eImg.data[skyOff + 3]).toBe(255)
    }

    // Inside the synthetic building silhouette, emissive alpha is restored to 255 (never snowed as mountain).
    const bldgY = Math.min(synthetic.height - 1, Math.round(groundRow - 4 * pxPerDeg))
    const bldgOff = (bldgY * PANORAMA_WIDTH + 230) * 4
    expect(eImg.data[bldgOff + 3]).toBe(255)
  })

  it('wires snowLineM, freshSnow, stopElevM and ridgeDistM into CityRing cleanly', () => {
    const rig = createAuditRig()
    try {
      const stopS = getStationStopS(getStationIndexById('innsbruck-hbf'))
      const ridgeDistM = new Float32Array(PANORAMA_WIDTH).fill(6500)
      const canvas = { width: PANORAMA_WIDTH, height: 224 } as unknown as OffscreenCanvas
      const p: StationKitPanorama = {
        stopS,
        albedo: canvas,
        emissive: canvas,
        maxElevDeg: 19,
        groundV: 0.92,
        profile: new Float32Array(PANORAMA_WIDTH).fill(10),
        stopElevM: 582,
        ridgeDistM
      }
      const atm = {
        fogColor: color('#c8d4dc'),
        fogFactor: float(0.95),
        fogDensity: uniform(0.0002),
        mist: uniform(0.1),
        night: uniform(0),
        light: uniform(new THREE.Color(1, 1, 1))
      }
      const sys = new HorizonBandSystem(
        rig.spline,
        rig.surface,
        { texture: () => null, isRegionReady: () => false, cityPanorama: () => p },
        atm
      )
      const cam = rig.spline.sampleLocal(stopS).pos.clone()
      sys.update(stopS, cam, 0, 0.25, { snowLineM: 1008, trackElevationM: 582, freshSnow: 0.1 })
      const stat = sys.getStats().find((b) => b.id === CITY_RING_ID)!
      expect(stat).toMatchObject({ bound: true, weight: 1, arcDeg: 360 })
      const mesh = sys.group.getObjectByName(`HorizonBand_${CITY_RING_ID}`) as THREE.Mesh
      expect(mesh.visible).toBe(true)
      sys.dispose()
    } finally {
      rig.dispose()
    }
  })
})

describe('far mountains of a kit', () => {
  it.each([['innsbruck-hbf', 1], ['sargans', 0], ['zurich-hb', 17]])('%s keeps a closed horizon', (id, open) => {
    const { terrain, mountains } = loadKit(id).skyline as { terrain: (number | null)[]; mountains?: (number | null)[] }
    expect(terrain.filter((deg, i) => Math.max(deg ?? 0, mountains?.[i] ?? 0) < 1.5).length).toBeLessThanOrEqual(open)
  })

  it('survives a new kit run', async () => {
    // @ts-expect-error ESM build tool helper without TS declaration
    const { keepAdded } = await import('../../tools/station-refs/lib/kit.mjs')
    expect(keepAdded({ skyline: { terrain: [1] } }, { gardenCover: 0.3, skyline: { terrain: [2], mountains: [3] } })).toEqual({ gardenCover: 0.3, skyline: { terrain: [1], mountains: [3] } })
  })
})
