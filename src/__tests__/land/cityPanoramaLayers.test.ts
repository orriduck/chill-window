import * as THREE from 'three/webgpu'
import { color, float, uniform } from 'three/tsl'
import { expect, it, vi } from 'vitest'
import { HorizonBandSystem } from '../../world/regions/horizons/HorizonBandSystem'
import { PANORAMA_WIDTH, paintStationPanorama, stationPanoramaTerrainLayer, type StationPanoramaData } from '../../world/stations/StationPanorama'

class Canvas {
  readonly ctx: Context
  constructor(readonly width: number, readonly height: number) { this.ctx = new Context(this) }
  getContext() { return this.ctx }
}
class Context {
  fillStyle = '#000'
  readonly data: Uint8ClampedArray
  constructor(readonly canvas: Canvas) { this.data = new Uint8ClampedArray(canvas.width * canvas.height * 4) }
  createImageData(w: number, h: number) { return { data: new Uint8ClampedArray(w * h * 4) } }
  putImageData(img: { data: Uint8ClampedArray }) { this.data.set(img.data) }
  drawImage(source: Canvas) { this.data.set(source.ctx.data) }
  clearRect(x: number, y: number, w: number, h: number) { this.rect(x, y, w, h, [0, 0, 0, 0]) }
  fillRect(x: number, y: number, w: number, h: number) {
    const rgb = this.fillStyle.startsWith('rgb') ? this.fillStyle.match(/\d+/g)!.map(Number) : [0, 0, 0]
    this.rect(x, y, w, h, [...rgb, 255])
  }
  private rect(x: number, y: number, w: number, h: number, rgba: number[]) {
    for (let j = Math.max(0, Math.floor(y)); j < Math.min(this.canvas.height, Math.ceil(y + h)); j++)
      for (let i = Math.max(0, Math.floor(x)); i < Math.min(this.canvas.width, Math.ceil(x + w)); i++)
        this.data.set(rgba, (j * this.canvas.width + i) * 4)
  }
}

it('hands flat city paint to the 3D city above the source eye, retaining the unobscured measured hills', () => {
  vi.stubGlobal('OffscreenCanvas', Canvas)
  let system: HorizonBandSystem | undefined
  try {
    const w = PANORAMA_WIDTH, h = 128
    const albedo = new Canvas(w, h), emissive = new Canvas(w, h)
    const data: StationPanoramaData = {
      height: h, groundV: 0.875, maxElevDeg: 9.84375,
      terrain: new Float32Array(w).fill(1), ridgeDistM: new Float32Array(w).fill(1500),
      ridgeTopElevM: new Float32Array(w).fill(120), profile: new Float32Array(w).fill(3),
      shapes: [{ c0: 0, c1: w, topDeg: 3, distM: 2000, wall: 0xcc3322, roof: 0x663322, windows: false }]
    }
    for (const _ of paintStationPanorama(data, albedo.ctx as unknown as OffscreenCanvasRenderingContext2D, emissive.ctx as unknown as OffscreenCanvasRenderingContext2D)) void _
    const terrain = stationPanoramaTerrainLayer(albedo as unknown as OffscreenCanvas) as unknown as Canvas
    const aboveHill = (90 * w + w / 2) * 4
    const belowHill = (110 * w + w / 2) * 4
    expect(albedo.ctx.data[aboveHill + 3]).toBe(255)
    expect(terrain.ctx.data[aboveHill + 3]).toBe(0)
    expect(terrain.ctx.data[belowHill + 3]).toBe(255)
    expect(Array.from(terrain.ctx.data.slice(belowHill, belowHill + 3))).not.toEqual(Array.from(albedo.ctx.data.slice(belowHill, belowHill + 3)))

    const p = { stopS: 0, albedo: albedo as unknown as OffscreenCanvas, emissive: emissive as unknown as OffscreenCanvas, maxElevDeg: data.maxElevDeg, groundV: data.groundV, profile: data.profile, ridgeDistM: data.ridgeDistM }
    const pos = new THREE.Vector3(), tangent = new THREE.Vector3(0, 0, 1), flatRight = new THREE.Vector3(1, 0, 0)
    system = new HorizonBandSystem({ originOffset: new THREE.Vector3(), sampleLocal: s => ({ pos: pos.set(0, 0, s), tangent, flatRight }) }, { sampleTerrainHeight: () => 0 }, { texture: () => null, isRegionReady: () => false, cityPanorama: () => p }, { fogColor: color('#c8d4dc'), fogFactor: float(0.95), fogDensity: uniform(0.00004), mist: uniform(0), night: uniform(0), light: color('#fff') })
    system.update(0, new THREE.Vector3(0, 4, 0), 0)
    expect(system.getStats().find(x => x.id === 'city-ring')?.atlasBuildingsWeight).toBe(1)
    system.update(0, new THREE.Vector3(0, 205, 0), 0)
    expect(system.getStats().find(x => x.id === 'city-ring')?.atlasBuildingsWeight).toBe(0)
    expect(system.ringCoverage()).toBeGreaterThan(0.999)
  } finally { system?.dispose(); vi.unstubAllGlobals() }
})
