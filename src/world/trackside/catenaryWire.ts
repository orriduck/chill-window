import * as THREE from 'three/webgpu'
import { abs, attribute, cameraPosition, color, cross, float, max, mix, modelWorldMatrix, positionGeometry, positionWorld, pow, smoothstep, vec3, vec4 } from 'three/tsl'

/** Physical overhead wire half-width up close (40 mm visual span). */
export const WIRE_PHYSICAL_HALF_WIDTH_M = 0.02
/** Minimum screen-space wire thickness in pixels (>= 1.0 px core + soft AA fringe). */
export const WIRE_MIN_SCREEN_PX = 2.0
/** Camera-to-wire distance where smooth alpha fade-out begins (full opacity <= 180 m). */
export const WIRE_FADE_START_M = 180
/** Camera-to-wire distance where wire reaches alpha 0 (within 250–350 m reach target). */
export const WIRE_FADE_END_M = 340

/** World metres per screen pixel at 1 m from the camera. */
export function wirePxScale(camera: THREE.PerspectiveCamera): number {
  const vh = typeof window !== 'undefined' ? Math.max(480, window.innerHeight) : 800
  return (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5))) / vh
}

/** Camera-facing wire ribbon: `position` on the wire, `aWireTangent` along it, `aWireSide` -1 or 1 across it. */
export function createCatenaryWireMaterial(uWirePxScale: THREE.UniformNode<'float', number>): THREE.MeshBasicNodeMaterial {
  const mat = new THREE.MeshBasicNodeMaterial({
    color: '#252d36',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  mat.name = 'PooledCatenaryWireMat'
  const wireSide = attribute('aWireSide', 'float')
  const wireTan = attribute('aWireTangent', 'vec3')
  const wireWorldCenter = modelWorldMatrix.mul(vec4(positionGeometry, float(1.0))).xyz
  const wireToVert = wireWorldCenter.sub(cameraPosition)
  const wireVertDist = wireToVert.length().max(0.1)
  const wireViewDir = wireToVert.div(wireVertDist)
  const wireRawCross = cross(wireViewDir, wireTan)
  const wireCrossLen = wireRawCross.length()
  const wireSideAxis = wireCrossLen.greaterThan(1e-4).select(
    wireRawCross.div(wireCrossLen.max(1e-4)),
    vec3(0, 1, 0)
  )
  const wirePhysHalfW = float(WIRE_PHYSICAL_HALF_WIDTH_M)
  const wireExpandedHalfW = max(wirePhysHalfW, wireVertDist.mul(uWirePxScale).mul(WIRE_MIN_SCREEN_PX * 0.5))
  mat.positionNode = positionGeometry.add(wireSideAxis.mul(wireSide.mul(wireExpandedHalfW)))

  const wireFragDist = positionWorld.sub(cameraPosition).length()
  const wireFragExpandedHalfW = max(wirePhysHalfW, wireFragDist.mul(uWirePxScale).mul(WIRE_MIN_SCREEN_PX * 0.5))
  const wireCoverage = pow(wirePhysHalfW.div(wireFragExpandedHalfW), float(0.35)).clamp(0.34, 1.0)
  const wireEdgeAA = smoothstep(float(1.0), float(0.45), abs(wireSide))
  const wireDistFade = float(1.0).sub(smoothstep(float(WIRE_FADE_START_M), float(WIRE_FADE_END_M), wireFragDist))
  mat.colorNode = mix(
    color('#181e26'),
    color('#465260'),
    smoothstep(float(110.0), float(330.0), wireFragDist).mul(0.55)
  )
  mat.opacityNode = wireEdgeAA.mul(wireCoverage).mul(wireDistFade)
  return mat
}

/** A pool of wire pieces in one mesh. Fill it between `start` and `finish`. */
export class WireRibbon {
  readonly mesh: THREE.Mesh
  private readonly pos: THREE.BufferAttribute
  private readonly tan: THREE.BufferAttribute
  private readonly side: THREE.BufferAttribute
  private quads = 0

  constructor(private readonly maxQuads: number, material: THREE.Material, name: string) {
    const indices = new Uint32Array(maxQuads * 6)
    for (let q = 0; q < maxQuads; q++) indices.set([0, 1, 2, 1, 3, 2].map((k) => q * 4 + k), q * 6)
    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', (this.pos = new THREE.BufferAttribute(new Float32Array(maxQuads * 12), 3)))
    geom.setAttribute('aWireTangent', (this.tan = new THREE.BufferAttribute(new Float32Array(maxQuads * 12), 3)))
    geom.setAttribute('aWireSide', (this.side = new THREE.BufferAttribute(new Float32Array(maxQuads * 4), 1)))
    geom.setIndex(new THREE.BufferAttribute(indices, 1))
    geom.setDrawRange(0, 0)
    this.mesh = new THREE.Mesh(geom, material)
    this.mesh.name = name
    this.mesh.visible = false
    this.mesh.frustumCulled = false
  }

  start(): void {
    this.quads = 0
  }

  /** `share` is the width as a part of the full wire. */
  push(ax: number, ay: number, az: number, bx: number, by: number, bz: number, share = 1): void {
    const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz)
    if (this.quads >= this.maxQuads || len < 1e-4) return
    const pos = this.pos.array as Float32Array, tan = this.tan.array as Float32Array, side = this.side.array as Float32Array
    const v = this.quads++ * 4
    for (let k = 0; k < 4; k++) {
      const o = (v + k) * 3, far = k % 2 === 1
      pos[o] = far ? bx : ax
      pos[o + 1] = far ? by : ay
      pos[o + 2] = far ? bz : az
      tan[o] = dx / len
      tan[o + 1] = dy / len
      tan[o + 2] = dz / len
      side[v + k] = k < 2 ? -share : share
    }
  }

  finish(): void {
    for (const a of [this.pos, this.tan, this.side]) a.needsUpdate = true
    this.mesh.geometry.setDrawRange(0, this.quads * 6)
    this.mesh.visible = this.quads > 0
  }
}
