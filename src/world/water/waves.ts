import * as THREE from 'three/webgpu'

const SIZE = 256
const WAVES = 56
/** The texture holds slopes and heights with an rms of 1, clipped at this value. */
export const WAVE_CLIP = 4

function random(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * One tile of a wind sea, seamless in both directions, with the wind along +u. RG is the slope, B the height, A the
 * squared slope. The mip levels of A keep the roughness that the levels of RG lose, so far water stays bright and calm.
 */
export function bakeWaves(size = SIZE): Uint8Array {
  const rnd = random(1709), sine = Float32Array.from({ length: size }, (_, i) => Math.sin((i / size) * Math.PI * 2))
  const slopeU = new Float32Array(size * size), slopeV = new Float32Array(size * size), height = new Float32Array(size * size)
  const quarter = size / 4, seen = new Set<string>()
  for (let w = 0; w < WAVES; w++) {
    const k = 2 * Math.pow(20, w / (WAVES - 1)), turn = (rnd() + rnd() + rnd() - 1.5) * 1.15
    const cu = Math.round(k * Math.cos(turn)), cv = Math.round(k * Math.sin(turn)), phase = Math.floor(rnd() * size)
    const len = Math.hypot(cu, cv)
    if (len === 0 || seen.has(`${cu},${cv}`)) continue
    seen.add(`${cu},${cv}`)
    const slope = Math.pow(len, -0.22) * (0.7 + 0.6 * rnd()), high = slope / len
    for (let j = 0, p = 0; j < size; j++) {
      for (let i = 0; i < size; i++, p++) {
        const at = (((cu * i + cv * j + phase) % size) + size) % size
        const s = slope * sine[(at + quarter) % size]
        slopeU[p] += (s * cu) / len
        slopeV[p] += (s * cv) / len
        height[p] += high * sine[at]
      }
    }
  }
  let slopes = 0, heights = 0
  for (let p = 0; p < height.length; p++) { slopes += slopeU[p] ** 2 + slopeV[p] ** 2; heights += height[p] ** 2 }
  const bySlope = 1 / Math.sqrt(slopes / height.length), byHeight = 1 / Math.sqrt(heights / height.length)
  const out = new Uint8Array(size * size * 4), signed = (v: number) => Math.round(Math.min(1, Math.max(0, 0.5 + v / (2 * WAVE_CLIP))) * 255)
  for (let p = 0; p < height.length; p++) {
    const u = slopeU[p] * bySlope, v = slopeV[p] * bySlope
    out[4 * p] = signed(u)
    out[4 * p + 1] = signed(v)
    out[4 * p + 2] = signed(height[p] * byHeight)
    out[4 * p + 3] = Math.round(Math.min(1, (u * u + v * v) / (WAVE_CLIP * WAVE_CLIP)) * 255)
  }
  return out
}

let shared: THREE.DataTexture | null = null

export function waveTexture(): THREE.DataTexture {
  if (shared) return shared
  shared = new THREE.DataTexture(bakeWaves(), SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType)
  shared.name = 'WaterWaves'
  shared.wrapS = shared.wrapT = THREE.RepeatWrapping
  shared.minFilter = THREE.LinearMipmapLinearFilter
  shared.magFilter = THREE.LinearFilter
  shared.generateMipmaps = true
  shared.anisotropy = 8
  shared.needsUpdate = true
  return shared
}
