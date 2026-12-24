import * as THREE from 'three/webgpu'
import {
  atan,
  cameraPosition,
  color,
  float,
  materialColor,
  mix,
  normalWorld,
  positionWorld,
  pow,
  reflect,
  sin,
  smoothstep,
  uniform,
  vec3
} from 'three/tsl'
import type { TrainSharedUniforms } from './TrainMaterials'

export interface SkyReflectionUniforms {
  uSkyZenith: THREE.UniformNode<'color', THREE.Color>
  uSunDir: THREE.UniformNode<'vec3', THREE.Vector3>
  uSunColor: THREE.UniformNode<'color', THREE.Color>
}

export function createSkyReflectionUniforms(): SkyReflectionUniforms {
  return {
    uSkyZenith: uniform(new THREE.Color('#6f9ccc')),
    uSunDir: uniform(new THREE.Vector3(0.5, 0.4, 0.6).normalize()),
    uSunColor: uniform(new THREE.Color('#ffe6bf'))
  }
}

type Finish = {
  /** Share of the reflection that takes the colour of the paint, as metal flakes do. */
  flake?: number
  glass?: boolean
}

/**
 * Lacquered train paint and cab glass. The scene environment is a soft gradient, so a curved nose reads flat under it.
 * The lacquer mirrors a sharp horizon with a tree line, the sky of the hour and the sun. AgX greys strong colours and
 * the sun is warm: the paint is stored a little stronger and cooler than its sample.
 */
export function applyPaintFinish(
  mat: THREE.MeshStandardNodeMaterial,
  shared: TrainSharedUniforms,
  { flake = 0, glass = false }: Finish = {}
): void {
  const view = cameraPosition.sub(positionWorld).normalize()
  const mirror = reflect(view.negate(), normalWorld)
  const facing = normalWorld.dot(view).clamp(0, 1)
  const base = vec3(materialColor)
  const most = base.r.max(base.g).max(base.b)
  const vivid = most.sub(base.r.min(base.g).min(base.b)).div(most.max(0.02)).mul(smoothstep(0.02, 0.2, most))
  const paint = glass
    ? base
    : mix(vec3(base.dot(vec3(0.2126, 0.7152, 0.0722))), base, 1.45).max(0).mul(vec3(0.95, 1, 1.09))
      .mul(mix(0.88, 0.42, vivid)).min(1)

  const heading = atan(mirror.x, mirror.z)
  const treeLine = sin(heading.mul(9)).mul(0.018)
    .add(sin(heading.mul(23).add(1.7)).mul(0.012))
    .add(sin(heading.mul(61)).mul(0.006))
    .add(0.055)
  const day = shared.uDaylight.clamp(0, 1)
  const sky = mix(shared.uSkyHorizon, shared.uSkyZenith, smoothstep(0, 0.75, mirror.y))
  const land = mix(color('#4c5340'), color('#2c3a2a'), smoothstep(-0.45, 0, mirror.y)).mul(day.mul(0.96).add(0.04))
  const scene = mix(land, sky, smoothstep(treeLine.sub(0.012), treeLine.add(0.012), mirror.y))
  const towardsSun = mirror.dot(shared.uSunDir).clamp(0, 1)
  const sun = shared.uSunColor.mul(pow(towardsSun, 900).mul(16).add(pow(towardsSun, 60).mul(0.5))).mul(day)

  const lacquer = pow(float(1).sub(facing), 5).mul(glass ? 1 : 0.6)
  const strength = mix(vec3(0.04).add(paint.mul(flake)), vec3(1), lacquer)
  const outside = shared.uTunnelGlassMask.mul(float(1).sub(shared.uIsInteriorView.mul(0.5)))
  const fill = glass ? vec3(0) : paint.mul(normalWorld.y.mul(0.35).add(0.65)).mul(0.06).mul(day)

  mat.map = null
  mat.normalMap = null
  mat.roughnessMap = null
  mat.metalness = 0
  mat.roughness = glass ? 0.3 : 0.45
  mat.colorNode = paint
  mat.emissiveNode = scene.mul(0.8).add(sun).mul(strength).mul(glass ? 1.5 : 1).add(fill).mul(outside)
}
