import * as THREE from 'three/webgpu'
import { abs, float, mix, positionWorld, smoothstep, texture, uniform, vec4 } from 'three/tsl'
import { yardGroundShare } from '../stations/yardGround'

type Node = any

const NO_LAND_M = -90
/** Water levels are stored over this, because the blending keeps the larger value. */
const LEVEL_BIAS_M = 64
const EYE_M = 4_000
/** Mapped city water lies on the ground. Near the train the ground opens over it, and it stands this much lower between walls. */
export const QUAY_DROP_M = 1.1
const QUAY_BED_M = 3

interface Layer {
  target: THREE.RenderTarget
  spanM: number
  snapM: number
  every: number
  /** Middle of the map in the frame of the scene, then the height that counts as 0. */
  centre: THREE.UniformNode<'vec3', THREE.Vector3>
  worldX: number
  worldZ: number
  age: number
}

function layer(size: number, spanM: number, snapM: number, every: number): Layer {
  const target = new THREE.RenderTarget(size, size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true })
  target.texture.name = `ShoreMap_${spanM}`
  return { target, spanM, snapM, every, centre: uniform(new THREE.Vector3()), worldX: Number.NaN, worldZ: Number.NaN, age: Infinity }
}

/** 1.5 m and 21 m for each texel: the shore beside the train, and the land that far water mirrors. */
const near = layer(1024, 1536, 48, 12)
const far = layer(512, 10_752, 336, 90)

export interface ShoreSample {
  /** Height of the land or of the bed under the water, in the frame of the scene. */
  bed: Node
  /** 1 on water, 0 on land; between them near a shore when `lod` is over 0. */
  cover: Node
  /** Height of the water; only right where `cover` is over 0. */
  level: Node
  /** 1 where the ground is open over city water. */
  quay: Node
  /** Over 0.4 on all mapped water of a station: 0.5 where the land has a bed for it, 1 where it has none. */
  laid: Node
}

function read(l: Layer, xz: Node, lod: Node): ShoreSample {
  const s = texture(l.target.texture, xz.sub(l.centre.xy).div(l.spanM).add(0.5)).level(lod).toVar()
  const quay = smoothstep(0.55, 0.9, s.a)
  return { quay, laid: s.a, bed: s.r.add(l.centre.z).sub(quay.mul(QUAY_BED_M)), cover: s.g, level: s.b.div(s.g.max(0.001)).sub(LEVEL_BIAS_M).add(l.centre.z) }
}

/** 1 inside the near map, falling to 0 at its rim. */
export function nearShoreShare(xz: Node): Node {
  const d = abs(xz.sub(near.centre.xy)) as Node
  return float(1).sub(smoothstep(near.spanM * 0.4, near.spanM * 0.47, d.x.max(d.y)))
}

export const shoreNear = (xz: Node, lod: Node = float(0)): ShoreSample => read(near, xz, lod)
export const shoreFar = (xz: Node, lod: Node = float(0)): ShoreSample => read(far, xz, lod)

/** 1 where the land is drawn: nothing of it may stand in city water. Outside a map its rim would repeat, so each map counts only inside. */
export function landMask(xz: Node): Node {
  const inside = nearShoreShare(xz).greaterThan(0.01), d = abs(xz.sub(far.centre.xy)) as Node
  // Coarse land far from the line loses a narrow bed and would stand over the river.
  const standsIn = (s: ShoreSample) => s.laid.greaterThan(0.45).and(positionWorld.y.greaterThan(s.level.sub(0.03)))
  const a = shoreNear(xz), b = shoreFar(xz)
  const farOpen = b.cover.greaterThan(0.98).and(b.quay.greaterThan(0.98).or(standsIn(b))).and(d.x.max(d.y).lessThan(far.spanM * 0.49))
  return inside.select(a.laid.lessThan(0.7).and(standsIn(a).not()), farOpen.not())
}

export function shoreAt(xz: Node, lod: number): ShoreSample {
  const a = shoreNear(xz, float(lod)), b = shoreFar(xz, float(Math.max(0, lod - 3))), t = nearShoreShare(xz)
  return { quay: a.quay.mul(t), laid: a.laid.mul(t), bed: mix(b.bed, a.bed, t), cover: mix(b.cover, a.cover, t), level: mix(b.level, a.level, step05(t)) }
}

const step05 = (t: Node): Node => smoothstep(0.49, 0.51, t)

/**
 * The land and all water of the scene, drawn from above into two textures: height of the bed, water cover, water level.
 * The water reads its depth here and the land its distance to the water, so both meet at one line. It draws the same
 * meshes as the scene, so a new kind of land or water needs only to be in the list.
 */
export class ShoreMap {
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2 * EYE_M)
  private readonly uRef = uniform(0)
  private readonly landMat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  private readonly waterMat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  private readonly quayMat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  private readonly bedMat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  private readonly uOpen = uniform(1)
  private readonly proxies = new Map<THREE.Mesh, THREE.Mesh>()
  private readonly floor: THREE.Mesh

  constructor(private readonly sources: () => { land: THREE.Mesh[]; water: THREE.Mesh[] }) {
    this.landMat.fragmentNode = vec4(positionWorld.y.sub(this.uRef), 0, 0, 0)
    this.waterMat.fragmentNode = vec4(-1000, 1, positionWorld.y.sub(this.uRef).add(LEVEL_BIAS_M), 0)
    this.bedMat.fragmentNode = vec4(-1000, 1, positionWorld.y.sub(this.uRef).add(LEVEL_BIAS_M), 0.5)
    // The fill that carries a track lies over mapped water.
    this.quayMat.fragmentNode = vec4(-1000, 1, positionWorld.y.sub(this.uOpen.mul(QUAY_DROP_M)).sub(this.uRef).add(LEVEL_BIAS_M), 1)
    this.quayMat.maskNode = yardGroundShare().lessThan(0.3)
    this.quayMat.depthTest = this.bedMat.depthTest = false
    for (const m of [this.waterMat, this.bedMat, this.quayMat]) {
      m.transparent = true
      m.depthWrite = false
      m.blending = THREE.CustomBlending
      m.blendEquation = THREE.MaxEquation
      m.blendSrc = m.blendDst = THREE.OneFactor
    }
    for (const m of [this.landMat, this.waterMat, this.bedMat, this.quayMat]) { m.fog = false; m.toneMapped = false }
    this.camera.up.set(0, 0, -1)
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(far.spanM * 1.2, far.spanM * 1.2).rotateX(-Math.PI / 2), this.landMat)
    this.scene.add(this.floor)
    this.scene.matrixWorldAutoUpdate = false
  }

  /** Call once for each frame before the scene is drawn. `focus` is in the frame of the scene, `origin` its offset to the world. */
  update(renderer: THREE.WebGPURenderer, focus: THREE.Vector3, origin: THREE.Vector3, heightRef: number): void {
    let listed = false
    for (const l of [near, far]) {
      const x = Math.round((focus.x + origin.x) / l.snapM) * l.snapM, z = Math.round((focus.z + origin.z) / l.snapM) * l.snapM
      const jumped = !(Math.hypot(x - l.worldX, z - l.worldZ) < l.spanM / 4)
      if (++l.age < l.every && !jumped) { l.centre.value.set(l.worldX - origin.x, l.worldZ - origin.z, l.centre.value.z); continue }
      if (!listed) { this.collect(); listed = true }
      l.worldX = x
      l.worldZ = z
      l.age = 0
      l.centre.value.set(x - origin.x, z - origin.z, Math.round(heightRef))
      this.draw(renderer, l)
    }
  }

  /** The next frame draws both maps again. */
  invalidate(): void {
    near.age = far.age = Infinity
  }

  dispose(): void {
    this.floor.geometry.dispose()
    this.landMat.dispose()
    this.waterMat.dispose()
    this.quayMat.dispose()
    this.bedMat.dispose()
    this.proxies.clear()
    this.scene.clear()
  }

  private collect(): void {
    const { land, water } = this.sources(), live = new Set<THREE.Mesh>()
    for (const [list, mat] of [[land, this.landMat], [water, this.waterMat]] as const) {
      for (const src of list) {
        if (!shown(src) || !(src.geometry.getAttribute('position')?.count > 0)) continue
        live.add(src)
        let p = this.proxies.get(src)
        if (p && p.geometry !== src.geometry) { p.removeFromParent(); p = undefined }
        if (!p) {
          p = new THREE.Mesh(src.geometry, src.userData.quay ? this.quayMat : src.userData.laid ? this.bedMat : mat)
          p.frustumCulled = false
          p.matrixAutoUpdate = false
          this.proxies.set(src, p)
          this.scene.add(p)
        }
        src.updateWorldMatrix(true, false)
        p.matrix.copy(src.matrixWorld)
        p.matrixWorld.copy(src.matrixWorld)
      }
    }
    for (const [src, p] of this.proxies) if (!live.has(src)) { p.removeFromParent(); this.proxies.delete(src) }
  }

  private draw(renderer: THREE.WebGPURenderer, l: Layer): void {
    const { x, y, z } = l.centre.value, half = l.spanM / 2, cam = this.camera
    this.uRef.value = z
    this.uOpen.value = l === near ? 1 : 0
    cam.left = cam.bottom = -half
    cam.right = cam.top = half
    cam.position.set(x, z + EYE_M, y)
    cam.lookAt(x, z, y)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    this.floor.position.set(x, z + NO_LAND_M, y)
    this.floor.updateMatrix()
    this.floor.matrixWorld.copy(this.floor.matrix)
    const target = renderer.getRenderTarget(), clear = renderer.autoClear
    renderer.autoClear = true
    renderer.setRenderTarget(l.target)
    renderer.render(this.scene, cam)
    renderer.setRenderTarget(target)
    renderer.autoClear = clear
  }
}

function shown(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false
  return true
}
