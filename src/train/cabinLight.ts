import * as THREE from 'three/webgpu'
import {
  abs,
  cameraPosition,
  cubeTexture,
  float,
  normalWorld,
  positionWorld,
  sign,
  smoothstep,
  step,
  texture,
  uniform,
  vec2,
  vec3,
  vec4
} from 'three/tsl'
import {
  CABIN_MAP_H,
  CABIN_MAP_HALF_X,
  CABIN_MAP_HALF_Z,
  CABIN_MAP_HEIGHT_RANGE,
  CABIN_MAP_W,
  WINDOW_MAP_W,
  type CabinLightBake
} from './CabinLightBake'

type Node = THREE.Node<'float'>
type Vec3Node = THREE.Node<'vec3'>

export const CABIN_REFLECTION_LAYER = 7
const CABIN_REFLECTION_SIZE = 512

export interface CabinLightUniforms {
  uFromWorld: THREE.UniformNode<'mat4', THREE.Matrix4>
  uSunLocal: THREE.UniformNode<'vec3', THREE.Vector3>
  uSunColor: THREE.UniformNode<'color', THREE.Color>
  uWallX: THREE.UniformNode<'float', number>
  uFloorY: THREE.UniformNode<'float', number>
  uTableTopY: THREE.UniformNode<'float', number>
  uBakeOn: THREE.UniformNode<'float', number>
  uReflOn: THREE.UniformNode<'float', number>
  uProbeLocal: THREE.UniformNode<'vec3', THREE.Vector3>
  cabinMap: THREE.DataTexture
  windowMap: THREE.DataTexture
  reflectionTarget: THREE.CubeRenderTarget
}

function dataTexture(w: number, h: number): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.UnsignedByteType)
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearFilter
  t.wrapS = THREE.ClampToEdgeWrapping
  t.wrapT = THREE.ClampToEdgeWrapping
  t.generateMipmaps = false
  t.colorSpace = THREE.NoColorSpace
  t.needsUpdate = true
  return t
}

export function createCabinLightUniforms(): CabinLightUniforms {
  const reflectionTarget = new THREE.CubeRenderTarget(CABIN_REFLECTION_SIZE, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  reflectionTarget.texture.minFilter = THREE.LinearFilter
  reflectionTarget.texture.magFilter = THREE.LinearFilter
  return {
    uFromWorld: uniform(new THREE.Matrix4()),
    uSunLocal: uniform(new THREE.Vector3(0, 1, 0)),
    uSunColor: uniform(new THREE.Color(0, 0, 0)),
    uWallX: uniform(1.33),
    uFloorY: uniform(1.08),
    uTableTopY: uniform(1.88),
    uBakeOn: uniform(0.0),
    uReflOn: uniform(0.0),
    uProbeLocal: uniform(new THREE.Vector3(0, 2.3, 0)),
    cabinMap: dataTexture(CABIN_MAP_W, CABIN_MAP_H),
    windowMap: dataTexture(WINDOW_MAP_W, 2),
    reflectionTarget
  }
}

export function loadCabinLightBake(u: CabinLightUniforms, bake: CabinLightBake | null | undefined): void {
  if (!bake) {
    u.uBakeOn.value = 0
    return
  }
  ;(u.cabinMap.image.data as Uint8Array).set(bake.cabin)
  ;(u.windowMap.image.data as Uint8Array).set(bake.windows)
  u.cabinMap.needsUpdate = true
  u.windowMap.needsUpdate = true
  u.uWallX.value = bake.wallX
  u.uTableTopY.value = bake.tableTopY
  u.uBakeOn.value = 1
}

function cabinLocal(u: CabinLightUniforms, p: Vec3Node, w: number): Vec3Node {
  return u.uFromWorld.mul(vec4(p, w)).xyz
}

function mapUv(p: Vec3Node) {
  return vec2(p.x.add(CABIN_MAP_HALF_X).div(CABIN_MAP_HALF_X * 2), p.z.add(CABIN_MAP_HALF_Z).div(CABIN_MAP_HALF_Z * 2))
}

/**
 * Contact shadow (R floor, G table top) and sun patches through the windows for a cabin surface, both in the active
 * car's local frame, plus the daylight each surface sees through the nearest windows. Returns the AO factor, the
 * sun radiance to add (before albedo) and the window-sky weight.
 */
export function cabinLightTerms(u: CabinLightUniforms): { ao: Node; sun: Vec3Node; windowSky: Node } {
  const p = cabinLocal(u, positionWorld, 1.0)
  const inCabin = step(abs(p.x), u.uWallX.add(0.01))
    .mul(step(abs(p.z), float(CABIN_MAP_HALF_Z - 0.05)))
    .mul(step(p.y, u.uFloorY.add(2.3)))
    .mul(u.uBakeOn)

  const cm = texture(u.cabinMap, mapUv(p))
  const hFloor = p.y.sub(u.uFloorY)
  const floorW = float(1.0).sub(smoothstep(float(0.0), float(0.45), hFloor))
  const tableW = step(u.uTableTopY.sub(0.012), p.y).mul(float(1.0).sub(smoothstep(float(0.0), float(0.09), p.y.sub(u.uTableTopY))))
  const contact = cm.r.mul(floorW).mul(0.78).add(cm.g.mul(tableW).mul(0.9)).mul(inCabin).clamp(0.0, 0.85)
  const ao = float(1.0).sub(contact)

  const L = u.uSunLocal
  const side = sign(L.x)
  const t = u.uWallX.sub(p.x.mul(side)).div(abs(L.x).max(0.04))
  const h = p.add(L.mul(t))
  const wm = texture(u.windowMap, vec2(h.z.add(CABIN_MAP_HALF_Z).div(CABIN_MAP_HALF_Z * 2), side.mul(0.25).add(0.5)))
  const sill = wm.r.mul(CABIN_MAP_HEIGHT_RANGE)
  const head = wm.g.mul(CABIN_MAP_HEIGHT_RANGE)
  const soft = t.mul(0.01).add(0.012)
  const open = wm.b
    .mul(smoothstep(sill.sub(soft), sill.add(soft), h.y))
    .mul(float(1.0).sub(smoothstep(head.sub(soft), head.add(soft), h.y)))

  let lit: Node = float(1.0)
  for (const f of [0.1, 0.3, 0.55, 0.8]) {
    const s = p.add(L.mul(t.mul(f).add(0.04)))
    const oc = texture(u.cabinMap, mapUv(s))
    const topY = oc.b.mul(CABIN_MAP_HEIGHT_RANGE)
    const botY = oc.a.mul(CABIN_MAP_HEIGHT_RANGE)
    const inside = smoothstep(botY.sub(0.03), botY.add(0.03), s.y).mul(float(1.0).sub(smoothstep(topY.sub(0.03), topY.add(0.03), s.y)))
    lit = lit.mul(float(1.0).sub(inside))
  }

  const nL = cabinLocal(u, normalWorld, 0.0).normalize()
  const lambert = nL.dot(L).max(0.0)
  const sun = u.uSunColor.mul(lambert.mul(open).mul(lit).mul(inCabin).mul(smoothstep(float(0.02), float(0.08), L.y)))

  let windowSky: Node = float(0.0)
  for (const s of [-1, 1]) {
    const row = s * 0.25 + 0.5
    const zu = p.z.add(CABIN_MAP_HALF_Z).div(CABIN_MAP_HALF_Z * 2)
    const there = texture(u.windowMap, vec2(zu, row)).b
      .add(texture(u.windowMap, vec2(zu.add(0.6 / (CABIN_MAP_HALF_Z * 2)), row)).b)
      .add(texture(u.windowMap, vec2(zu.sub(0.6 / (CABIN_MAP_HALF_Z * 2)), row)).b)
      .div(3.0)
    const winMid = texture(u.windowMap, vec2(zu, row))
    const midY = winMid.r.add(winMid.g).mul(CABIN_MAP_HEIGHT_RANGE * 0.5)
    const dist = u.uWallX.sub(p.x.mul(s)).max(0.05)
    const toWin = vec3(dist.mul(s), midY.sub(p.y), float(0.0)).normalize()
    const facing = nL.dot(toWin).max(0.0)
    const nearness = float(1.0).div(dist.div(0.85).pow(2.0).add(1.0))
    windowSky = windowSky.add(facing.mul(nearness).mul(there))
  }
  return { ao, sun, windowSky: windowSky.mul(inCabin) }
}

/** The cabin as seen in the glass: the captured cube map, box-projected inside the active car. */
export function cabinReflectionSample(u: CabinLightUniforms): Vec3Node {
  const p = cabinLocal(u, positionWorld, 1.0)
  const cam = cabinLocal(u, cameraPosition, 1.0)
  const n = cabinLocal(u, normalWorld, 0.0).normalize()
  const v = p.sub(cam).normalize()
  const r = v.sub(n.mul(v.dot(n).mul(2.0)))
  const rSafe = r.add(sign(r).mul(1e-4)).add(vec3(1e-5))
  const boxMax = vec3(u.uWallX, u.uFloorY.add(2.15), float(CABIN_MAP_HALF_Z - 0.1))
  const boxMin = vec3(u.uWallX.negate(), u.uFloorY, float(-(CABIN_MAP_HALF_Z - 0.1)))
  const t1 = boxMax.sub(p).div(rSafe)
  const t2 = boxMin.sub(p).div(rSafe)
  const tFar = t1.max(t2)
  const dist = tFar.x.min(tFar.y).min(tFar.z).max(0.0)
  const dir = p.add(r.mul(dist)).sub(u.uProbeLocal)
  return cubeTexture(u.reflectionTarget.texture, dir).rgb
}
