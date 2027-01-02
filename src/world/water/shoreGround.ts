import { Fn, cameraPosition, exp, float, floor, fract, mix, positionWorld, sin, smoothstep, texture, uniform, vec2, vec3 } from 'three/tsl'
import { tslFbm3 } from '../../core/tslNoise'
import { worldXZ } from '../../core/worldAnchor'
import { shoreAt } from './ShoreMap'
import { WATER_ENV, WAVE_LAYERS } from './waterMaterial'
import { WAVE_CLIP, waveTexture } from './waves'

type Node = any

/** What lies at the water's edge along the line: 1 for a sea shore with sand, 0 for river cobble and lake stones. */
export const uShoreSand = uniform(0)

/** Round stones in cells: colour tone in x, height in y, both 0..1. */
function stones(p: Node): Node {
  const cell = floor(p) as Node, at = fract(p) as Node, h = fract(sin(cell.dot(vec2(127.1, 311.7))).mul(43758.5453)), g = fract(sin(cell.dot(vec2(269.5, 183.3))).mul(43758.5453))
  const d = at.sub(vec2(h, g).mul(0.36).add(0.32)).length()
  return vec2(h, smoothstep(0.5, 0.14, d))
}

export interface ShoreGround { color: Node; roughness: Node; /** 1 on the bed and on the beach, where no grass or road shows. */ share: Node }

/**
 * The ground at the edge of any water: grass gives way to stones or sand, the lowest part is wet, and the bed under the
 * water is dark, green with depth and lit by moving light. It asks the shore map how near the water is, so it works at
 * each lake, river and sea without a list of places.
 */
export function shoreGround(ground: Node, roughness: Node, slope: Node): ShoreGround {
  const p = worldXZ(), dist = cameraPosition.sub(positionWorld).length()
  const shore = shoreAt(positionWorld.xz, 3), close = smoothstep(0.03, 0.22, shore.cover)
  const rough = tslFbm3(p.mul(36 / 450)), fine = tslFbm3(p.mul(180 / 450))
  const over = positionWorld.y.sub(shore.level)
  const uneven = rough.sub(0.5).mul(1.1).add(fine.sub(0.5).mul(0.35))
  const rocky = smoothstep(0.12, 0.3, slope)
  const shoreTop = mix(float(1.15), float(1.95), rocky)
  const share = close.mul(smoothstep(shoreTop, shoreTop.sub(0.65), over.add(uneven))).mul(smoothstep(0.06, 0, shore.quay))
  const flatWet = smoothstep(0.42, 0.1, over.add(uneven.mul(0.3)))
  const rockSplashWet = smoothstep(1.55, 0.18, over.add(uneven.mul(0.45))).mul(rocky)
  const wet = flatWet.max(rockSplashWet)

  const colorOut = Fn(() => {
    const shareV = share.toVar(), wetV = wet.toVar(), depth = over.negate().max(0).toVar()
    const near = smoothstep(90, 25, dist), big = stones(p.mul(2.2)).toVar(), small = stones(p.mul(6.4).add(3.7)).toVar()
    const cobble = mix(vec3(0.1, 0.1, 0.092), vec3(0.27, 0.268, 0.25), big.x.mul(0.6).add(small.x.mul(0.4))).mul(mix(float(0.62), big.y.max(small.y.mul(0.8)).mul(0.62).add(0.48), near))
    const grit = mix(vec3(0.125, 0.115, 0.095), cobble, smoothstep(0.34, 0.6, rough.mul(0.6).add(fine.mul(0.4))))
    const sand = mix(vec3(0.33, 0.28, 0.2), vec3(0.45, 0.395, 0.3), fine).mul(rough.mul(0.24).add(0.86))
    // A line of weed and driftwood where the last high water stood.
    const wrack = smoothstep(0.1, 0.02, over.add(uneven.mul(0.45)).sub(0.62).abs()).mul(smoothstep(0.45, 0.62, fine))
    const beach = mix(sand, vec3(0.085, 0.07, 0.045), wrack.mul(0.8))
    const loose = mix(grit, beach, uShoreSand)
    const rock = mix(vec3(0.12, 0.12, 0.115), vec3(0.27, 0.265, 0.25), rough.mul(0.5).add(fine.mul(0.5)))
    const bare = mix(loose, rock, smoothstep(0.12, 0.3, slope)).toVar()
    bare.assign(mix(bare, bare.mul(mix(vec3(0.38, 0.39, 0.40), vec3(0.62, 0.6, 0.56), uShoreSand)), wetV))
    // Weed on the stones under water, then loss of red light with depth.
    bare.assign(mix(bare, vec3(0.075, 0.085, 0.045), smoothstep(0.1, 0.9, depth).mul(fine.mul(0.5).add(0.25))))
    bare.assign(bare.mul(exp(vec3(0.62, 0.2, 0.17).mul(depth).negate())))
    // Light that the ripples gather on a shallow bed.
    const { a, b } = WAVE_LAYERS[1], swim = texture(waveTexture(), vec2(p.x.mul(a).add(p.y.mul(b)), p.y.mul(a).sub(p.x.mul(b))).div(7200 * 1.7).add(vec2(WATER_ENV.uClock.mul(0.021), WATER_ENV.uClock.mul(0.013)))).b.sub(0.5).mul(2 * WAVE_CLIP)
    const lines = smoothstep(0.34, 0, swim.abs()).mul(smoothstep(0.02, 0.2, depth)).mul(exp(depth.mul(-0.9))).mul(WATER_ENV.uDaylight).mul(float(1).sub(WATER_ENV.uOvercast)).mul(smoothstep(80, 20, dist))
    bare.assign(bare.mul(lines.mul(0.75).add(1)))
    return mix(ground, bare, shareV)
  })()
  return { color: colorOut, roughness: mix(roughness, mix(float(0.93), float(0.3), wet), share), share }
}

