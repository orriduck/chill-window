import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, color, float, floor, fract, mix, normalLocal, positionLocal, positionWorld, screenCoordinate, smoothstep, step, uniform, vec2 } from 'three/tsl'

type Node = any

/**
 * One material set shared by every station kit for the whole session (no per-station shader compile).
 * The `tint` attribute carries the surface colour (rgb) and the surface class (alpha byte, see StationKitGeometry).
 * `uReveal` fades all kit meshes in and out with a screen-space dither: the meshes stay opaque (depth-written).
 */
export interface StationKitMaterials {
  facade: THREE.MeshStandardNodeMaterial
  /** Ring B near and far blocks: complementary screen-dithered cut at a camera distance inside STATION_KIT_B_LOD_M. */
  facadeNear: THREE.MeshStandardNodeMaterial
  facadeFar: THREE.MeshStandardNodeMaterial
  road: THREE.MeshStandardNodeMaterial
  uReveal: THREE.UniformNode<'float', number>
  dispose(): void
}

/** Kit-local height below which walls show shopfronts instead of storey windows (kit ground is near y = 0). */
const GROUND_FLOOR_M = 4.2
/** Camera distance band where ring B hands over from per-building massing to merged far blocks (metres). */
export const STATION_KIT_B_LOD_M: [number, number] = [1300, 1700]

function ditherMask(uReveal: Node): Node {
  const p = floor(screenCoordinate.xy)
  const n = fract(p.x.mul(0.0671).add(p.y.mul(0.00583)).mul(52.98).sin().mul(43758.5453))
  return n.lessThan(uReveal)
}

export function createStationKitMaterials(uDaylight: Node, uWetness: Node, uSnowCover: Node): StationKitMaterials {
  const uReveal = uniform(0)
  const tint = attribute('tint', 'vec4')
  const code = floor(tint.w.mul(255).add(0.5))
  const style = floor(code.div(4))
  const surf = code.sub(style.mul(4))
  const isRoof = step(0.5, surf).mul(step(surf, 1.5))
  const isGlass = step(1.5, surf).mul(step(surf, 2.5))
  const isWall = step(surf, 0.5)
  const night = float(1).sub(smoothstep(0.22, 0.62, uDaylight))

  // Window grid on walls in the kit's local frame (stable under origin shifts); bay, storey and window size vary by style.
  const sh = (k: number) => fract(style.mul(k).add(0.13))
  const bay = float(2.4).add(sh(0.618).mul(1.4))
  const storey = float(3.0).add(sh(0.381).mul(0.6))
  const winHalf = float(0.21).add(sh(0.27).mul(0.12))
  const winLow = float(0.28).add(sh(0.73).mul(0.08))
  const winHigh = winLow.add(float(0.42).add(sh(0.47).mul(0.2)))
  const shopfront = step(0.45, sh(0.53))
  const n = normalLocal
  const u = positionLocal.x.mul(n.z.negate()).add(positionLocal.z.mul(n.x))
  const y = positionLocal.y
  const dist = positionWorld.sub(cameraPosition).length()
  const near = float(1).sub(smoothstep(700, 2200, dist))
  const fu = fract(u.div(bay))
  const fy = fract(y.div(storey))
  const upper = step(fu.sub(0.5).abs(), winHalf).mul(step(winLow, fy)).mul(step(fy, winHigh)).mul(step(GROUND_FLOOR_M, y))
  const shop = step(fu.sub(0.5).abs(), float(0.44)).mul(step(0.5, y)).mul(step(y, GROUND_FLOOR_M - 0.6)).mul(shopfront)
  const win = upper.add(shop).min(1)
  const wallWin = win.mul(isWall).mul(step(0.35, n.y.abs().oneMinus()))
  const glassBands = step(0.86, fy).mul(isGlass)

  const base = tint.xyz
  const snowTop = smoothstep(0.55, 0.9, n.y).mul(uSnowCover).mul(isRoof)
  const windowColour = mix(color('#26323b'), color('#465560'), sh(0.91))
  let albedo: Node = mix(base, windowColour, wallWin.mul(near).mul(0.85))
  albedo = mix(albedo, base.mul(0.55), glassBands)
  albedo = mix(albedo, color('#eef2f6'), snowTop.mul(0.85))
  const cell = floor(vec2(u.div(bay), y.div(storey)))
  const lit = step(0.58, fract(cell.x.mul(12.9898).add(cell.y.mul(78.233)).sin().mul(43758.5453)))
  const roughness = mix(mix(float(0.86), float(0.32), wallWin.mul(near).max(isGlass)), float(0.3), uWetness.mul(0.6))
  const emissive = color('#ffcf8a').mul(lit.mul(wallWin.add(glassBands)).mul(night).mul(0.85))
  const makeFacade = (name: string, mask: Node) => {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.82, metalness: 0.0 })
    m.name = name
    m.colorNode = albedo
    m.roughnessNode = roughness
    m.metalnessNode = isGlass.mul(0.35)
    m.emissiveNode = emissive
    m.maskNode = mask
    return m
  }
  const sp = floor(screenCoordinate.xy)
  const lodCut = float(STATION_KIT_B_LOD_M[0]).add(fract(sp.x.mul(0.1307).add(sp.y.mul(0.0217)).mul(91.7).sin().mul(24634.6345)).mul(STATION_KIT_B_LOD_M[1] - STATION_KIT_B_LOD_M[0]))
  const facade = makeFacade('StationKitFacade', ditherMask(uReveal))
  const facadeNear = makeFacade('StationKitFacadeNear', ditherMask(uReveal).and(dist.lessThan(lodCut)))
  const facadeFar = makeFacade('StationKitFacadeFar', ditherMask(uReveal).and(dist.greaterThanEqual(lodCut)))

  const road = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 })
  road.name = 'StationKitRoad'
  road.colorNode = attribute('tint', 'vec4').xyz
  const roadCode = floor(attribute('tint', 'vec4').w.mul(255).add(0.5))
  const isWater = step(1.5, roadCode).mul(step(roadCode, 2.5))
  road.roughnessNode = mix(mix(float(0.9), float(0.22), uWetness.mul(0.85)), float(0.06), isWater)
  road.polygonOffset = true
  road.polygonOffsetFactor = -2
  road.polygonOffsetUnits = -4
  road.maskNode = ditherMask(uReveal)

  return {
    facade,
    facadeNear,
    facadeFar,
    road,
    uReveal,
    dispose() {
      facade.dispose()
      facadeNear.dispose()
      facadeFar.dispose()
      road.dispose()
    }
  }
}
