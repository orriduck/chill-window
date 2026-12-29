/**
 * The houses beside the open European legs: Blender models with real windows, eaves and balconies (leg assets, loaded
 * only there). One type of house in one piece of the line is one instanced draw.
 */
import * as THREE from 'three/webgpu'
import { attribute, float, fract, mix, normalMap, positionGeometry, sin, smoothstep, sqrt, step, texture, uv, varying, vec3 } from 'three/tsl'
import { loadKtx2Texture } from '../../core/ktx2Loader'
import { photo } from './townLooks'
import type { EuHouseSlot } from './euHouseMatch'

const MODELS = import.meta.glob<string>('./euHouseModels/*.glb', { query: '?url', import: 'default', eager: true })
const TEXTURES = import.meta.glob<string>('./euHouseModels/*.ktx2', { query: '?url', import: 'default', eager: true })
type ModelId = EuHouseSlot['id']
const modelUrl = (id: ModelId) => MODELS[`./euHouseModels/${id}.glb`]

/** Metres of wall that one texture covers (TILE_M of build-eu-house-textures.py). */
const TEXTURE_M = 2.4
const TIMBER_TURNED = 2, PARTS = 6
const WOODS = photo(0x7a5434, 0x8c6540, 0x5e4028, 0x6b4a30, 0x94714c, 0x80705c)

export interface EuHousePaint {
  wall: number
  roof: number
}

/** A house that no model fits: clean walls on its real outline, with loose windows on them. */
export interface EuOutline extends EuHousePaint {
  xs: number[]
  zs: number[]
  heightM: number
  baseY: number
  groundY: number
  seed: number
  /** A skirt of roof tiles goes round the flat top. */
  tiled: boolean
}

export function prefetchEuHouseKit(): Promise<unknown>[] {
  return [...Object.values(MODELS), ...Object.values(TEXTURES)].map((url) => fetch(url).then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return r.arrayBuffer()
  }))
}

interface Template {
  index: THREE.BufferAttribute
  /** Arrays that the pieces share; each piece has its own GPU copy, so that it can be released alone. */
  position: Float32Array
  normal: Float32Array
  part: Float32Array
  uv: Float32Array
  sphere: THREE.Sphere
  box: THREE.Box3
}

let loader: Promise<import('three/addons/loaders/GLTFLoader.js').GLTFLoader> | null = null
const templates = new Map<ModelId, Promise<Template>>()

function template(id: ModelId): Promise<Template> {
  let made = templates.get(id)
  if (made) return made
  loader ??= Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/examples/jsm/libs/meshopt_decoder.module.js')])
    .then(async ([{ GLTFLoader }, { MeshoptDecoder }]) => {
      await MeshoptDecoder.ready
      return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    })
  made = loader.then((l) => l.loadAsync(modelUrl(id))).then((gltf) => {
    gltf.scene.updateMatrixWorld(true)
    let mesh: THREE.Mesh | undefined
    gltf.scene.traverse((o) => { if (o instanceof THREE.Mesh) mesh = o })
    const src = mesh!.geometry as THREE.BufferGeometry, pos = src.getAttribute('position'), nor = src.getAttribute('normal'), col = src.getAttribute('color'), n = pos.count
    const out = { position: new Float32Array(n * 3), normal: new Float32Array(n * 3), part: new Float32Array(n * 4), uv: new Float32Array(n * 2) }
    const p = new THREE.Vector3(), m = new THREE.Vector3(), turn = new THREE.Matrix3().getNormalMatrix(mesh!.matrixWorld), box = new THREE.Box3()
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(mesh!.matrixWorld)
      m.fromBufferAttribute(nor, i).applyMatrix3(turn).normalize()
      p.toArray(out.position, i * 3)
      m.toArray(out.normal, i * 3)
      box.expandByPoint(p)
      const part = Math.round(col.getW(i) * PARTS), level = Math.hypot(m.x, m.z)
      out.part.set([col.getX(i), col.getY(i), col.getZ(i), part === TIMBER_TURNED ? 1 : part], i * 4)
      const along = level < 0.2 ? p.x : (p.x * m.z - p.z * m.x) / level, up = level < 0.2 ? -p.z : p.y * level - ((p.x * m.x + p.z * m.z) / level) * m.y
      out.uv.set(part === TIMBER_TURNED ? [up / TEXTURE_M, along / TEXTURE_M] : [along / TEXTURE_M, up / TEXTURE_M], i * 2)
    }
    return { ...out, index: src.index!, box, sphere: box.getBoundingSphere(new THREE.Sphere()) }
  })
  made.catch(() => templates.delete(id))
  templates.set(id, made)
  return made
}

const materials = new Map<object | null, Promise<THREE.MeshStandardNodeMaterial>>()

async function makeMaterial(uDaylight?: THREE.Node<'float'>): Promise<THREE.MeshStandardNodeMaterial> {
  const [render, timber, roof, leaves] = await Promise.all(['render', 'timber', 'roof', 'leaf'].map(async (name) => {
    const t = await loadKtx2Texture(TEXTURES[`./euHouseModels/eu-${name}.ktx2`])
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = THREE.NoColorSpace
    t.anisotropy = 8
    return texture(t, uv()).xyz
  }))
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 })
  m.name = 'EuHouse'
  const data = attribute<'vec4'>('part', 'vec4'), part = data.w
  const is = (k: number) => step(k - 0.5, part).mul(step(part, k + 0.5))
  const isTimber = is(1), isRoof = is(3), isDetail = is(4), isGlass = is(5), isLeaf = is(6)
  const wallTint = varying(attribute<'vec4'>('wallTint', 'vec4')), roofTint = varying(attribute<'vec3'>('roofTint', 'vec3')), woodTint = varying(attribute<'vec3'>('woodTint', 'vec3'))
  const surface = mix(mix(mix(render, timber, isTimber), roof, isRoof), leaves, isLeaf)
  const textured = mix(mix(mix(wallTint.xyz, woodTint, isTimber), roofTint, isRoof), data.xyz, isLeaf).mul(surface.x)
  // Rain and earth darken the lowest half metre.
  const low = mix(float(0.8), float(1), smoothstep(float(0.2), float(0.9), positionGeometry.y))
  const curtain = smoothstep(float(0.35), float(0.4), fract(sin(data.x.mul(91.3).add(wallTint.w.mul(3.1))).mul(24634.6345)))
  m.colorNode = mix(mix(textured, data.xyz, isDetail), mix(vec3(0.16, 0.16, 0.15), vec3(0.03, 0.042, 0.055), curtain), isGlass).mul(mix(low, float(1), isRoof))
  m.roughnessNode = mix(mix(float(0.88), float(0.62), isDetail), float(0.1), isGlass)
  m.metalnessNode = isGlass.mul(0.25)
  const flat = isDetail.add(isGlass).clamp(0, 1), x = surface.y.mul(2).sub(1).mul(flat.oneMinus()), y = surface.z.mul(2).sub(1).mul(flat.oneMinus())
  m.normalNode = normalMap(vec3(x, y, sqrt(float(1).sub(x.mul(x)).sub(y.mul(y)).max(0.05))).mul(0.5).add(0.5))
  const night = float(1).sub(smoothstep(float(0.18), float(0.55), uDaylight ?? float(1)))
  const pane = fract(sin(data.x.mul(61.7).add(wallTint.w)).mul(43758.5453)), lit = step(0.55, pane)
  m.emissiveNode = mix(vec3(1, 0.62, 0.24), vec3(1, 0.8, 0.5), fract(pane.mul(7.13))).mul(night.mul(lit).mul(isGlass).mul(1.3))
  return m
}

function sharedMaterial(uDaylight?: THREE.Node<'float'>): Promise<THREE.MeshStandardNodeMaterial> {
  const key = uDaylight ?? null
  let made = materials.get(key)
  if (!made) {
    made = makeMaterial(uDaylight)
    made.catch(() => materials.delete(key))
    materials.set(key, made)
  }
  return made
}

const at = new THREE.Object3D()

const STOREY_M = 3
const WINDOW_M = { pitch: 3.1, margin: 0.9, sill: 0.95, tall: 1.6 }
const BALCONY_MIN_WALL_M = 9
const SKIRT_M = { deep: 2.2, rise: 1.5, eaves: 0.45 }
const PART = { wall: 0, roof: 3, detail: 4 }

/** The walls and tops of the outline houses as one mesh. The windows go to `loose`. */
function outlineShells(houses: readonly EuOutline[], loose: (EuHouseSlot & EuHousePaint)[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], tex: number[] = [], part: number[] = [], wall: number[] = [], roof: number[] = [], wood: number[] = [], index: number[] = []
  const grey = [0.24, 0.23, 0.21], trim = [0.42, 0.41, 0.38]
  const rgb = (hex: number) => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]
  for (const h of houses) {
    const tint = rgb(h.wall), tile = rgb(h.roof), plank = rgb(WOODS[h.seed % WOODS.length]), room = (h.seed * 1.618) % 97
    let ring = h.xs.map((x, i) => new THREE.Vector2(x, h.zs[i]))
    ring = ring.filter((p, i) => p.distanceTo(ring[(i + 1) % ring.length]) > 0.3)
    if (ring.length < 3) continue
    // Seen from above, x to the right and z down: outside lies to the right of the way round.
    if (!THREE.ShapeUtils.isClockWise(ring)) ring.reverse()
    const push = (points: number[][], normal: THREE.Vector3, kind: number, colour: number[], along: THREE.Vector3, up: THREE.Vector3) => {
      const at = pos.length / 3, p = new THREE.Vector3()
      for (const q of points) {
        p.fromArray(q)
        pos.push(...q)
        nor.push(normal.x, normal.y, normal.z)
        tex.push(p.dot(along) / TEXTURE_M, p.dot(up) / TEXTURE_M)
        part.push(colour[0], colour[1], colour[2], kind)
        wall.push(tint[0], tint[1], tint[2], room)
        roof.push(...tile)
        wood.push(...plank)
      }
      return at
    }
    const quad = (a: number[], b: number[], c: number[], d: number[], kind: number, colour: number[]) => {
      const along = new THREE.Vector3(b[0] - a[0], 0, b[2] - a[2]).normalize(), side = new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]), n = along.clone().cross(side).normalize(), i = push([a, b, c, d], n, kind, colour, along, n.clone().cross(along))
      index.push(i, i + 1, i + 2, i, i + 2, i + 3)
    }
    const offset = (by: number) => ring.map((p, i) => {
      const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length], u = p.clone().sub(a).normalize(), v = b.clone().sub(p).normalize()
      const n = new THREE.Vector2(-u.y - v.y, u.x + v.x), k = by / Math.max(0.35, n.lengthSq() / 2)
      return p.clone().addScaledVector(n, k)
    })
    const level = (points: THREE.Vector2[], y: number, colour: number[], kind: number) => {
      const i = push(points.map((p) => [p.x, y, p.y]), new THREE.Vector3(0, 1, 0), kind, colour, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1))
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(points, [])) {
        const up = (points[b].x - points[a].x) * (points[c].y - points[a].y) - (points[b].y - points[a].y) * (points[c].x - points[a].x) < 0
        index.push(i + a, i + (up ? b : c), i + (up ? c : b))
      }
    }
    const inner = h.tiled ? offset(-SKIRT_M.deep) : ring
    const whole = h.tiled && ring.every((p, i) => {
      const q = ring[(i + 1) % ring.length], a = inner[i], b = inner[(i + 1) % ring.length]
      return (q.x - p.x) * (b.x - a.x) + (q.y - p.y) * (b.y - a.y) > 0 && p.distanceTo(a) < SKIRT_M.deep * 2.5
    })
    const top = h.groundY + h.heightM - (whole ? SKIRT_M.rise : 0), storeys = Math.max(1, Math.round((top - h.groundY - 0.3) / STOREY_M)), storey = (top - h.groundY - 0.3) / storeys
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], long = p.distanceTo(q), ux = (q.x - p.x) / long, uz = (q.y - p.y) / long, y0 = Math.min(h.baseY, h.groundY) - 1.5
      quad([p.x, y0, p.y], [q.x, y0, q.y], [q.x, top, q.y], [p.x, top, p.y], PART.wall, grey)
      const n = Math.floor((long - 2 * WINDOW_M.margin) / WINDOW_M.pitch + 0.35)
      for (let f = 0; f < storeys && n > 0 && storey > 2.2; f++) {
        for (let k = 0; k < n; k++) {
          const t = WINDOW_M.margin + ((long - 2 * WINDOW_M.margin) * (k + 0.5)) / n, balcony = f > 0 && long > BALCONY_MIN_WALL_M && k % 3 === 1 && (h.seed + i) % 2 === 0
          loose.push({
            id: balcony ? 'loose-balcony' : 'loose-window', x: p.x + ux * t, z: p.y + uz * t, y: h.groundY + 0.3 + f * storey + (balcony ? 0.05 : WINDOW_M.sill * Math.min(1, storey / STOREY_M)), turn: Math.atan2(-uz, ux),
            sx: 1, sy: Math.min(1, storey / 2.7), sz: 1, seed: h.seed * 31 + i * 7 + f * 13 + k * 5, roofKind: 1, wall: h.wall, roof: h.roof
          })
        }
      }
    })
    if (whole) {
      const eaves = offset(SKIRT_M.eaves)
      ring.forEach((_, i) => {
        const j = (i + 1) % ring.length, a = eaves[i], b = eaves[j], c = inner[j], d = inner[i], low = top - 0.2
        quad([a.x, low, a.y], [b.x, low, b.y], [c.x, top + SKIRT_M.rise, c.y], [d.x, top + SKIRT_M.rise, d.y], PART.roof, grey)
        quad([a.x, low - 0.16, a.y], [b.x, low - 0.16, b.y], [b.x, low, b.y], [a.x, low, a.y], PART.detail, trim)
        quad([ring[i].x, top - 0.05, ring[i].y], [ring[j].x, top - 0.05, ring[j].y], [b.x, low - 0.16, b.y], [a.x, low - 0.16, a.y], PART.detail, trim)
      })
      level(inner, top + SKIRT_M.rise, tile, PART.detail)
    } else {
      const rim = offset(0.08)
      rim.forEach((a, i) => { const b = rim[(i + 1) % rim.length]; quad([a.x, top - 0.12, a.y], [b.x, top - 0.12, b.y], [b.x, top + 0.12, b.y], [a.x, top + 0.12, a.y], PART.detail, trim) })
      level(rim, top + 0.12, grey, PART.detail)
    }
  }
  const g = new THREE.BufferGeometry(), set = (name: string, list: number[], size: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(list, size))
  g.setIndex(index)
  set('position', pos, 3); set('normal', nor, 3); set('uv', tex, 2); set('part', part, 4); set('wallTint', wall, 4); set('roofTint', roof, 3); set('woodTint', wood, 3)
  g.computeBoundingBox()
  g.computeBoundingSphere()
  return g
}

/** The houses of one piece of the line, in the axes of its tile. Each mesh owns its geometry; the material is shared. */
export async function buildEuHouses(houses: readonly (EuHouseSlot & EuHousePaint)[], outlines: readonly EuOutline[], uDaylight: THREE.Node<'float'> | undefined, name: string): Promise<THREE.Mesh[]> {
  const all = [...houses], shells = outlines.length ? outlineShells(outlines, all) : null
  const byModel = new Map<ModelId, (EuHouseSlot & EuHousePaint)[]>()
  for (const h of all) {
    const list = byModel.get(h.id)
    if (list) list.push(h)
    else byModel.set(h.id, [h])
  }
  const [material, ...made] = await Promise.all([sharedMaterial(uDaylight), ...[...byModel.keys()].map(template)])
  const meshes: THREE.Mesh[] = [...byModel].map(([id, list], k) => {
    const t = made[k], g = new THREE.BufferGeometry(), n = list.length
    g.setIndex(new THREE.BufferAttribute(t.index.array, 1))
    g.setAttribute('position', new THREE.BufferAttribute(t.position, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(t.normal, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(t.uv, 2))
    g.setAttribute('part', new THREE.BufferAttribute(t.part, 4))
    g.boundingBox = t.box
    g.boundingSphere = t.sphere
    const wall = new Float32Array(n * 4), roof = new Float32Array(n * 3), wood = new Float32Array(n * 3), mesh = new THREE.InstancedMesh(g, material, n)
    list.forEach((h, i) => {
      at.position.set(h.x, h.y, h.z)
      at.rotation.set(0, h.turn, 0)
      at.scale.set(h.sx, h.sy, h.sz)
      at.updateMatrix()
      mesh.setMatrixAt(i, at.matrix)
      const tint = (hex: number, into: Float32Array, step: number) => into.set([(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255], i * step)
      tint(h.wall, wall, 4)
      wall[i * 4 + 3] = (h.seed * 1.618) % 97
      tint(h.roof, roof, 3)
      tint(WOODS[h.seed % WOODS.length], wood, 3)
    })
    g.setAttribute('wallTint', new THREE.InstancedBufferAttribute(wall, 4))
    g.setAttribute('roofTint', new THREE.InstancedBufferAttribute(roof, 3))
    g.setAttribute('woodTint', new THREE.InstancedBufferAttribute(wood, 3))
    mesh.name = `${name}_${id}`
    // Hedges, fences, and loose window frames on walls are sub-pixel shadow noise;
    // primary house bodies and outline shells cast crisp architectural shadows.
    const isMinorDetail = id.startsWith('yard-') || id.startsWith('loose-')
    mesh.castShadow = !isMinorDetail
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    mesh.computeBoundingSphere()
    return mesh
  })
  if (shells) {
    const mesh = new THREE.Mesh(shells, material)
    mesh.name = `${name}_outlines`
    mesh.castShadow = mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    meshes.push(mesh)
  }
  return meshes
}
