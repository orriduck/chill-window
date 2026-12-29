import * as THREE from 'three/webgpu'
import { abs, float, texture, vec2 } from 'three/tsl'

const NOISE_TEX_SIZE = 256
const NOISE_BASE_PERIOD = 16
const INV_NOISE_PERIOD = 1.0 / NOISE_BASE_PERIOD

let cachedNoiseTexture: THREE.DataTexture | null = null
let targetNoiseAnisotropy = 4

function hashGridPeriodic(ix: number, iy: number, period: number, seed: number): number {
  const wx = ((ix % period) + period) % period
  const wy = ((iy % period) + period) % period
  const h = Math.sin(wx * 127.1 + wy * 311.7 + seed * 74.7) * 43758.5453123
  return h - Math.floor(h)
}

function periodicValueNoise(x: number, y: number, period: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3.0 - 2.0 * fx)
  const uy = fy * fy * (3.0 - 2.0 * fy)

  const a = hashGridPeriodic(ix, iy, period, seed)
  const b = hashGridPeriodic(ix + 1, iy, period, seed)
  const c = hashGridPeriodic(ix, iy + 1, period, seed)
  const d = hashGridPeriodic(ix + 1, iy + 1, period, seed)

  const ab = a + (b - a) * ux
  const cd = c + (d - c) * ux
  return ab + (cd - ab) * uy
}

function bakeSeamlessNoiseTexture(): THREE.DataTexture {
  const data = new Uint8Array(NOISE_TEX_SIZE * NOISE_TEX_SIZE * 4)
  const p0 = NOISE_BASE_PERIOD
  const p1 = p0 * 2
  const p2 = p0 * 4

  let ptr = 0
  for (let py = 0; py < NOISE_TEX_SIZE; py++) {
    const v = py / NOISE_TEX_SIZE
    for (let px = 0; px < NOISE_TEX_SIZE; px++) {
      const u = px / NOISE_TEX_SIZE
      const nx = u * p0
      const ny = v * p0

      // R: Single-octave smooth value noise (matches tslNoise2D frequency 1:1)
      const val = periodicValueNoise(nx, ny, p0, 17.0)

      // G: 3-octave seamless fBM (weights 0.55 / 0.30 / 0.15)
      const fbmA =
        periodicValueNoise(nx, ny, p0, 31.0) * 0.55 +
        periodicValueNoise(nx * 2.0, ny * 2.0, p1, 73.0) * 0.30 +
        periodicValueNoise(nx * 4.0, ny * 4.0, p2, 139.0) * 0.15

      // B: 2-octave seamless ridged fBM (matches tslRidgedFbm2 for granite strata & glacial cracks)
      const r1 = Math.pow(Math.max(0, 1.0 - Math.abs(periodicValueNoise(nx, ny, p0, 193.0) * 2.0 - 1.0)), 1.5)
      const r2 = Math.pow(
        Math.max(0, 1.0 - Math.abs(periodicValueNoise(nx * 2.0, ny * 2.0, p1, 257.0) * 2.0 - 1.0)),
        1.6
      )
      const ridged = r1 * 0.66 + r2 * 0.34

      // A: Independent 3-octave seamless fBM (second channel for 1-fetch domain warping!)
      const fbmB =
        periodicValueNoise(nx, ny, p0, 311.0) * 0.55 +
        periodicValueNoise(nx * 2.0, ny * 2.0, p1, 389.0) * 0.30 +
        periodicValueNoise(nx * 4.0, ny * 4.0, p2, 463.0) * 0.15

      data[ptr++] = Math.max(0, Math.min(255, Math.round(val * 255)))
      data[ptr++] = Math.max(0, Math.min(255, Math.round(fbmA * 255)))
      data[ptr++] = Math.max(0, Math.min(255, Math.round(ridged * 255)))
      data[ptr++] = Math.max(0, Math.min(255, Math.round(fbmB * 255)))
    }
  }

  const tex = new THREE.DataTexture(data, NOISE_TEX_SIZE, NOISE_TEX_SIZE, THREE.RGBAFormat)
  tex.name = 'SharedSeamlessTslNoiseLUT'
  tex.colorSpace = THREE.NoColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = targetNoiseAnisotropy
  tex.needsUpdate = true
  return tex
}

/**
 * Sets renderer-clamped anisotropic filtering (capped at 4x) on the shared procedural noise LUT:
 * noise is isotropic and sampled 10+ times per fragment, so 4x keeps grazing roads & facades crisp
 * while reserving full 16x anisotropy bandwidth for real PBR KTX2 textures (ballast, ground, stone).
 */
export function setSharedTslNoiseAnisotropy(anisotropy: number): void {
  targetNoiseAnisotropy = Math.max(1, Math.min(4, Math.floor(Number.isFinite(anisotropy) ? anisotropy : 4)))
  if (cachedNoiseTexture && cachedNoiseTexture.anisotropy !== targetNoiseAnisotropy) {
    cachedNoiseTexture.anisotropy = targetNoiseAnisotropy
    cachedNoiseTexture.needsUpdate = true
  }
}

/**
 * Shared 256x256 seamless mipmapped RGBA noise lookup texture:
 * Replaces 12-36 transcendental `sin()` ALU ops per procedural fBM call with a SINGLE
 * hardware-filtered bilinear/trilinear texture fetch across terrain, water, sky, glass & rock!
 */
export function getSharedTslNoiseTexture(): THREE.DataTexture {
  if (!cachedNoiseTexture) {
    cachedNoiseTexture = bakeSeamlessNoiseTexture()
  }
  return cachedNoiseTexture
}

export function tslNoise2D(p: any): any {
  return texture(getSharedTslNoiseTexture(), p.mul(INV_NOISE_PERIOD)).r
}

export function tslFbm3(p: any): any {
  return texture(getSharedTslNoiseTexture(), p.mul(INV_NOISE_PERIOD)).g
}

/** Explicit-gradient 3-octave fBM fetch safe inside non-uniform WGSL control flow (`If`). */
export function tslFbm3Grad(p: any, gx: any, gy: any): any {
  return texture(getSharedTslNoiseTexture(), p.mul(INV_NOISE_PERIOD))
    .grad(gx.mul(INV_NOISE_PERIOD), gy.mul(INV_NOISE_PERIOD))
    .g
}

/** Returns two independent 3-octave fBM channels (g, a) from ONE texture fetch for fast domain warping. */
export function tslFbm3Pair(p: any): any {
  const s = texture(getSharedTslNoiseTexture(), p.mul(INV_NOISE_PERIOD))
  return vec2(s.g, s.a)
}

export function tslRidgedFbm2(p: any): any {
  return texture(getSharedTslNoiseTexture(), p.mul(INV_NOISE_PERIOD)).b
}

export function tslTriplanarFbm(worldPos: any, worldNormal: any, scale: number): any {
  const blend: any = abs(worldNormal)
  const wSum: any = blend.x.add(blend.y).add(blend.z).max(float(0.001))
  const wx: any = blend.x.div(wSum)
  const wy: any = blend.y.div(wSum)
  const wz: any = blend.z.div(wSum)

  const s = float(scale * INV_NOISE_PERIOD)
  const tex = getSharedTslNoiseTexture()
  const nx = texture(tex, vec2(worldPos.z.mul(s), worldPos.y.mul(s).mul(2.1))).g
  const ny = texture(tex, worldPos.xz.mul(s)).g
  const nz = texture(tex, vec2(worldPos.x.mul(s), worldPos.y.mul(s).mul(2.1))).g

  return nx.mul(wx).add(ny.mul(wy)).add(nz.mul(wz))
}
