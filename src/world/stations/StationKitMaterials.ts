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
  road: THREE.MeshStandardNodeMaterial
  uReveal: THREE.UniformNode<'float', number>
  dispose(): void
}

function ditherMask(uReveal: Node): Node {
  const p = floor(screenCoordinate.xy)
  const n = fract(p.x.mul(0.0671).add(p.y.mul(0.00583)).mul(52.98).sin().mul(43758.5453))
  return n.lessThan(uReveal)
}

export function createStationKitMaterials(uDaylight: Node, uWetness: Node, uSnowCover: Node): StationKitMaterials {
  const uReveal = uniform(0)
  const tint = attribute('tint', 'vec4')
  const surf = floor(tint.w.mul(255).add(0.5))
  const isRoof = step(0.5, surf).mul(step(surf, 1.5))
  const isGlass = step(1.5, surf).mul(step(surf, 2.5))
  const isWall = step(surf, 0.5)
  const night = float(1).sub(smoothstep(0.22, 0.62, uDaylight))

  // Window grid on walls in the kit's local frame (stable under origin shifts): storeys 3.2 m, bays 2.8 m.
  const n = normalLocal
  const u = positionLocal.x.mul(n.z.negate()).add(positionLocal.z.mul(n.x))
  const y = positionLocal.y
  const dist = positionWorld.sub(cameraPosition).length()
  const near = float(1).sub(smoothstep(700, 2200, dist))
  const fu = fract(u.div(2.8))
  const fy = fract(y.div(3.2))
  const win = step(0.22, fu).mul(step(fu, 0.78)).mul(step(0.3, fy)).mul(step(fy, 0.82))
  const wallWin = win.mul(isWall).mul(step(0.35, n.y.abs().oneMinus()))
  const glassBands = step(0.86, fy).mul(isGlass)

  const base = tint.xyz
  const snowTop = smoothstep(0.55, 0.9, n.y).mul(uSnowCover).mul(isRoof)
  const windowColour = color('#2d3a44')
  let albedo: Node = mix(base, windowColour, wallWin.mul(near).mul(0.85))
  albedo = mix(albedo, base.mul(0.55), glassBands)
  albedo = mix(albedo, color('#eef2f6'), snowTop.mul(0.85))
  const facade = new THREE.MeshStandardNodeMaterial({ roughness: 0.82, metalness: 0.0 })
  facade.name = 'StationKitFacade'
  facade.colorNode = albedo
  facade.roughnessNode = mix(mix(float(0.86), float(0.32), wallWin.mul(near).max(isGlass)), float(0.3), uWetness.mul(0.6))
  facade.metalnessNode = isGlass.mul(0.35)
  const cell = floor(vec2(u.div(2.8), y.div(3.2)))
  const lit = step(0.58, fract(cell.x.mul(12.9898).add(cell.y.mul(78.233)).sin().mul(43758.5453)))
  facade.emissiveNode = color('#ffcf8a').mul(lit.mul(wallWin.add(glassBands)).mul(night).mul(0.85))
  facade.maskNode = ditherMask(uReveal)

  const road = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 })
  road.name = 'StationKitRoad'
  road.colorNode = attribute('tint', 'vec4').xyz
  road.roughnessNode = mix(float(0.9), float(0.22), uWetness.mul(0.85))
  road.polygonOffset = true
  road.polygonOffsetFactor = -2
  road.polygonOffsetUnits = -4
  road.maskNode = ditherMask(uReveal)

  return {
    facade,
    road,
    uReveal,
    dispose() {
      facade.dispose()
      road.dispose()
    }
  }
}
