import * as THREE from 'three/webgpu'
import { color, time } from 'three/tsl'
import type { AssetRegistry } from '../../core/Assets'
import { GLOBAL_STATIONS } from '../GlobalRailNetwork'
import { crossingAt, PATH_CLS, type Crossing } from '../crossings'
import type { CrossingPlace } from './legCrossings'
import { pushVert, SURF_PLAIN, type Acc } from './StationKitGeometry'

export function northeast(id?: string): boolean {
  const stop = GLOBAL_STATIONS.find(s => s.id === id)
  return stop?.country === 'USA' && (stop.region === 'us-northeast' || stop.region === 'maritimes')
}

const parts = ['Crossbuck', 'Tracks', 'FlashLeft', 'FlashRight', 'Gate', 'Marker', 'Walk', 'Wayside', 'Power', 'Relay',
  'Timetable', 'Glazing', 'Bin', 'Bollards', 'EndTie', 'Asphalt', 'Hatch', 'Boards'] as const
type Part = typeof parts[number]
type Library = Map<Part, THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>
const libraries = new WeakMap<AssetRegistry, Library>()

export function readNortheast(scene: THREE.Object3D): Library {
  scene.updateMatrixWorld()
  const result: Library = new Map()
  for (const name of parts) {
    const mesh = scene.getObjectByName(name)
    if (!(mesh instanceof THREE.Mesh) || !mesh.geometry.index) throw new Error(`Missing Northeast part: ${name}`)
    if (name === 'FlashLeft' || name === 'FlashRight') {
      const lamp = new THREE.MeshStandardNodeMaterial({ vertexColors: true })
      const phase = time.mul(Math.PI * 2).sin().mul(name === 'FlashLeft' ? 1 : -1)
      lamp.emissiveNode = color('#ff1a06').mul(phase.smoothstep(-0.08, 0.08)).mul(3)
      mesh.material = lamp
    }
    if (name === 'Glazing') mesh.material.depthWrite = false
    result.set(name, mesh)
  }
  return result
}

export async function loadNortheast(assets?: AssetRegistry | null): Promise<Library | undefined> {
  if (!assets || !await assets.loadModel('northeast-kit')) return
  let library = libraries.get(assets)
  if (!library) {
    try {
      library = readNortheast(assets.getTemplate('northeast-kit'))
      libraries.set(assets, library)
    } catch (error) {
      // A partial model must not prevent the surrounding town from loading.
      console.warn('Northeast kit unavailable', error)
      return
    }
  }
  return library
}

/** One batch per part per town tile or station. Keep the Meshopt decode transform on each instance. */
export class NortheastKit {
  private readonly poses = new Map<Part, THREE.Matrix4[]>()
  constructor(private readonly library: Library) {}

  add(name: Part, x: number, y: number, z: number, yaw: number, length = 1): void {
    const pose = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z)
    if (length !== 1) pose.scale(new THREE.Vector3(length, 1, 1))
    const list = this.poses.get(name) ?? []
    list.push(pose.multiply(this.library.get(name)!.matrixWorld))
    this.poses.set(name, list)
  }

  mount(parent: THREE.Object3D): void {
    for (const [name, list] of this.poses) {
      const { geometry, material } = this.library.get(name)!
      const batch = new THREE.InstancedMesh(geometry, material, list.length)
      batch.name = 'Northeast_' + name
      batch.userData.sharedGeo = true
      list.forEach((pose, i) => batch.setMatrixAt(i, pose))
      parent.add(batch)
    }
  }

  /** Panels follow both rail curves and grade, so bake their warped vertices into the tile's one street draw. */
  deck(acc: Acc, c: Crossing, at: CrossingPlace, cuts: number[], half: number): void {
    const foot = c.cls >= PATH_CLS
    for (let k = 0; k < cuts.length; k += 2) {
      const outside = k === 0 || k === cuts.length - 2
      const reverse = k === cuts.length - 2
      const a = cuts[k], b = cuts[k + 1]
      const layers: Part[] = foot ? ['Boards'] : outside ? ['Asphalt', 'Hatch'] : ['Asphalt']
      for (const layer of layers) {
        const { geometry, matrixWorld } = this.library.get(layer)!
        const { position, color } = geometry.attributes, index = geometry.index!
        const start = acc.pos.length / 3, v = new THREE.Vector3(), tint = new THREE.Color()
        for (let i = 0; i < position.count; i++) {
          v.fromBufferAttribute(position, i).applyMatrix4(matrixWorld)
          const lat = a + (b - a) * (reverse ? 1 - v.x : v.x)
          const past = crossingAt(c, lat).past + (-1 - 2 * v.z) * half * (reverse ? -1 : 1)
          const w = at.world(past, lat)
          tint.fromBufferAttribute(color, i).convertLinearToSRGB()
          pushVert(acc, w.x - at.anchor.x, at.railY(past) - at.anchor.y - 0.012 + v.y, w.z - at.anchor.z,
            0, 1, 0, [tint.r, tint.g, tint.b], SURF_PLAIN)
        }
        for (let i = 0; i < index.count; i++) acc.idx.push(start + index.getX(i))
      }
    }
  }

  roadside(c: Crossing, at: CrossingPlace, near: number, track2: number, x: number, y: number, z: number,
    ux: number, uz: number, length: number): void {
    const yaw = Math.atan2(-ux, -uz)
    if (c.cls < PATH_CLS) {
      for (const name of ['Crossbuck', 'FlashLeft', 'FlashRight'] as const) this.add(name, x, y, z, yaw)
      if (track2 > 1) this.add('Tracks', x, y, z, yaw)
      this.add('Gate', x, y, z, yaw, length)
    } else {
      this.add('Walk', x, y, z, yaw)
      return
    }
    // Put equipment on the verge, outside the whole width of even a skew crossing.
    const offset = near < 0 ? 0 : track2
    const equipment = (name: Part, setback: number, along: number, radius: number) => {
      const lat = offset + near * setback
      const past = crossingAt(c, lat).past + near * along
      const p = at.world(past, lat), g = at.ground(p.x, p.z)
      if (!Number.isFinite(g) || g < at.dryM || Math.min(Math.abs(lat), Math.abs(lat - at.track2(past))) < 2.1 + radius) return
      if (at.clearForPier && !at.clearForPier(p.x, p.z, g)) return
      const f = at.world(past + near, lat)
      const turn = Math.atan2(p.x - f.x, p.z - f.z)
      this.add(name, p.x - at.anchor.x, g - at.anchor.y, p.z - at.anchor.z, name === 'Walk' ? yaw : turn)
    }
    const edge = c.halfM + 4
    equipment('Wayside', 6.25, edge + 4, .65)
    if (near < 0) {
      equipment('Relay', 7.8, edge + 5, 1.5)
      equipment('Walk', 10.5, -edge, .62)
    } else if (!at.electrified) equipment('Power', 9, edge, 1.9)
  }
}

export interface PlatformSite {
  kind: 'info' | 'end' | 'case'
  x: number
  y: number
  z: number
  yaw: number
}

/** The back strip of a side platform, or the centre strip of a two-sided island. */
export function platformSites(from: number, to: number, inner: number, outer: number, height: number,
  point: (along: number, lateral: number) => readonly [number, number],
  clear: (along: number) => boolean, island = false): PlatformSite[] {
  const width = Math.abs(outer - inner), side = Math.sign(outer - inner)
  if (width < (island ? 5 : 2.72) || to - from < 12) return []
  const compact = width < 3.16
  const lateral = island ? (outer + inner) / 2 : outer - side * (compact ? .34 : .62)
  const sites: PlatformSite[] = []
  function place(kind: PlatformSite['kind'], along: number) {
    const [x, z] = point(along, lateral), [a, b] = point(along, inner)
    sites.push({ kind, x, y: height, z, yaw: Math.atan2(a - x, b - z) })
  }
  const bays: number[] = []
  for (let a = from + 12; a < to - 3; a += 22) if (clear(a)) bays.push(a)
  if (bays.length) place(compact ? 'case' : 'info', bays.sort((a, b) => Math.abs(a) - Math.abs(b))[0])
  for (const a of [from + 2, to - 2]) {
    if (clear(a) && sites.every(s => {
      const [x, z] = point(a, lateral)
      return Math.hypot(s.x - x, s.z - z) > 4
    })) place('end', a)
  }
  return sites
}

/** Authored stations keep their own platform lengths. Use the actually modelled asphalt
 * below the proposed footprint and skip bays occupied by columns or furniture. */
export function heroSites(root: THREE.Object3D, side: number): PlatformSite[] {
  root.updateWorldMatrix(true, true)
  const inverse = root.matrixWorld.clone().invert()
  const platform: THREE.Mesh[] = [], blocked = new Set<number>()
  const v = new THREE.Vector3()
  let from = Infinity, to = -Infinity
  const strip = side > 0 ? 6.4 : -4.38
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return
    const deck = /asphalt_platform|platform_asphalt/.test(obj.name)
    const local = new THREE.Matrix4().multiplyMatrices(inverse, obj.matrixWorld)
    const pos = obj.geometry.attributes.position
    if (deck) platform.push(obj)
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(local)
      if (deck && Math.abs(v.y - .96) < .025 && v.x * side > 0 && Math.abs(v.x) < 7.5) {
        from = Math.min(from, v.z)
        to = Math.max(to, v.z)
      }
      if (Math.abs(v.x - strip) < .65 && v.y > 1 && v.y < 3.3) blocked.add(Math.round(v.z))
    }
  })
  if (!platform.length || !Number.isFinite(from)) return []
  const ray = new THREE.Raycaster()
  ray.ray.direction.set(0, -1, 0)
  ray.far = .12
  return platformSites(from, to, side * 1.68, side > 0 ? 7.02 : -7.08, .96, (z, x) => [x, z], z => {
    for (let i = -2; i <= 2; i++) if (blocked.has(Math.round(z) + i)) return false
    return [-1.6, 1.6].every(offset => {
      ray.ray.origin.set(strip, 1.06, z + offset).applyMatrix4(root.matrixWorld)
      const hit = ray.intersectObjects(platform, false)[0]
      return hit && Math.abs(hit.distance - .1) < .012
    })
  }, side < 0)
}

export function bindNortheastPlatform(root: THREE.Object3D, sites: PlatformSite[], assets: AssetRegistry | null): () => void {
  const group = new THREE.Group()
  const parent = root.getObjectByName('hero_detail') ?? root
  parent.add(group)
  void loadNortheast(assets).then(library => {
    if (!library || !group.parent) return
    const kit = new NortheastKit(library)
    for (const { kind, x, y, z, yaw } of sites) {
      const add = (name: Part, offset: number) => kit.add(name, x + Math.cos(yaw) * offset, y, z - Math.sin(yaw) * offset, yaw)
      if (kind !== 'end') {
        add('Timetable', 0)
        add('Glazing', 0)
        if (kind === 'info') add('Bin', 1.23)
      } else {
        add('Bollards', -.28)
        add('EndTie', .74)
      }
    }
    kit.mount(group)
  })
  return () => {
    group.removeFromParent()
    for (const batch of group.children) if (batch instanceof THREE.InstancedMesh) batch.dispose()
  }
}
