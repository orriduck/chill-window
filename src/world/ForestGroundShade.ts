import { DataTexture, LinearFilter, RedFormat, Vector2, type MeshStandardNodeMaterial } from 'three/webgpu'
import { cameraPosition, positionWorld, smoothstep, texture, uniform } from 'three/tsl'
import type { UnifiedWorldSurface } from './UnifiedWorldSurface'

// The forest and the terrain share a surface. Keep independent scenes and CPU-only audits isolated.
export const groundShadeBySurface = new WeakMap<UnifiedWorldSurface, ForestGroundShade>()

// One metre per texel. Keep the fade inside the map even between centre updates.
const SIZE = 384
const SNAP = 32

/** A top-down contact mask sampled by the ground itself, including steep slopes and ring seams. */
export class ForestGroundShade {
  private readonly pixels = new Uint8Array(SIZE * SIZE)
  readonly map = new DataTexture(this.pixels, SIZE, SIZE, RedFormat)
  private readonly offset = uniform(new Vector2())
  private readonly visible = uniform(1)
  private x = NaN
  private z = NaN
  dirty = true

  constructor(material: MeshStandardNodeMaterial) {
    this.map.minFilter = this.map.magFilter = LinearFilter
    this.map.needsUpdate = true
    const uv = positionWorld.xz.sub(this.offset).div(SIZE)
    const distance = positionWorld.xz.sub(cameraPosition.xz).length()
    const shade = texture(this.map, uv).r.mul(smoothstep(120, 172, distance).oneMinus()).mul(this.visible)
    material.colorNode = material.colorNode!.mul(shade.oneMinus())
  }

  /** Snap in absolute metres so neither a moving eye nor a floating origin drags the footprint. */
  begin(eyeX: number, eyeZ: number, originX: number, originZ: number, visible: boolean): boolean {
    const x = Math.round((eyeX + originX) / SNAP) * SNAP - SIZE / 2
    const z = Math.round((eyeZ + originZ) / SNAP) * SNAP - SIZE / 2
    this.offset.value.set(x - originX, z - originZ)
    this.visible.value = visible ? 1 : 0
    if (!this.dirty && x === this.x && z === this.z) return false
    this.x = x
    this.z = z
    this.dirty = false
    this.pixels.fill(0)
    this.map.needsUpdate = true
    return true
  }

  stamp(wx: number, wz: number, crownRadius: number): void {
    const x = wx - this.x - 0.5, z = wz - this.z - 0.5
    const r = crownRadius * 1.55
    if (x < -r || z < -r || x >= SIZE + r || z >= SIZE + r) return
    const minX = Math.max(0, Math.ceil(x - r)), maxX = Math.min(SIZE - 1, Math.floor(x + r))
    const minZ = Math.max(0, Math.ceil(z - r)), maxZ = Math.min(SIZE - 1, Math.floor(z + r))
    const scale = 1 / (r * r)
    for (let j = minZ; j <= maxZ; j++) {
      const dz2 = (j - z) ** 2
      for (let i = minX; i <= maxX; i++) {
        const d2 = ((i - x) ** 2 + dz2) * scale
        if (d2 >= 1) continue
        // Wide canopy penumbra and a tighter trunk core. Overlapping trees cannot black out a grove.
        const shade = 116 * (1 - d2) ** 2 + 76 * Math.max(0, 1 - 10 * d2) ** 2
        const k = j * SIZE + i
        if (shade > this.pixels[k]) this.pixels[k] = shade
      }
    }
  }
}
