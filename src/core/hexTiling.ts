import type * as THREE from 'three/webgpu'
import { dFdx, dFdy, dot, floor, fract, max, pow, sin, step, texture, vec2, vec3 } from 'three/tsl'

/**
 * Hex-tiling anti-repetition (Mikkelsen, "Practical Real-Time Hex-Tiling", JCGT 11(3), 2022).
 * Three reads per sample on a triangle grid, each with its own random offset, blended with sharpened
 * barycentric weights. Offsets only (no rotation), so tangent-space normal maps stay valid.
 */
export interface HexTileCoords {
  uv1: any
  uv2: any
  uv3: any
  w: any
  dx: any
  dy: any
}

function hash2(p: any): any {
  return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))).mul(43758.5453))
}

export function hexTileCoords(uv: any, cellsPerTile = 1, contrast = 4): HexTileCoords {
  const g = uv.mul(3.4641016 / cellsPerTile)
  const skew = vec2(g.x.sub(g.y.mul(0.57735027)), g.y.mul(1.15470054))
  const base = floor(skew)
  const f = fract(skew)
  const tz = f.x.add(f.y).oneMinus()
  const s = step(0.0, tz.negate())
  const s2 = s.mul(2.0).sub(1.0)
  const w1 = tz.negate().mul(s2)
  const w2 = s.sub(f.y.mul(s2))
  const w3 = s.sub(f.x.mul(s2))
  const v1 = base.add(vec2(s, s))
  const v2 = base.add(vec2(s, s.oneMinus()))
  const v3 = base.add(vec2(s.oneMinus(), s))
  const wp = vec3(pow(max(w1, 0.0), contrast), pow(max(w2, 0.0), contrast), pow(max(w3, 0.0), contrast))
  const w = wp.div(wp.x.add(wp.y).add(wp.z).max(1e-5))
  return { uv1: uv.add(hash2(v1)), uv2: uv.add(hash2(v2)), uv3: uv.add(hash2(v3)), w, dx: dFdx(uv), dy: dFdy(uv) }
}

export function hexSample(tex: THREE.Texture, c: HexTileCoords): any {
  return texture(tex, c.uv1)
    .grad(c.dx, c.dy)
    .mul(c.w.x)
    .add(texture(tex, c.uv2).grad(c.dx, c.dy).mul(c.w.y))
    .add(texture(tex, c.uv3).grad(c.dx, c.dy).mul(c.w.z))
}
