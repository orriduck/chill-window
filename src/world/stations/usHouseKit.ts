import * as THREE from 'three/webgpu'
import {
  attribute,
  float,
  floor,
  fract,
  mix,
  normalMap,
  sin,
  smoothstep,
  sqrt,
  step,
  texture,
  uv,
  varying,
  vec2,
  vec3
} from 'three/tsl'
import { loadKtx2Texture } from '../../core/ktx2Loader'
import atlas from './usHouseModels/us-grain.ktx2?url'
import type { Model, Slot } from './usYards'

const urls = import.meta.glob<string>('./usHouseModels/*.glb', { query: '?url&no-inline', import: 'default', eager: true })
export async function prefetchHouses() {
  await Promise.all(
    [...Object.values(urls), atlas].map(async (url) => {
      const r = await fetch(url)
      if (!r.ok) throw new Error('US house asset ' + r.status)
      await r.arrayBuffer()
    })
  )
}

const cache = new Map<Model, Promise<THREE.BufferGeometry>>()
async function decode(id: Model) {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js')
  ])
  await MeshoptDecoder.ready
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(urls['./usHouseModels/' + id + '.glb'])
  gltf.scene.updateMatrixWorld(true)
  const mesh = gltf.scene.getObjectByProperty('isMesh', true) as THREE.Mesh
  const g = mesh.geometry,
    pos = g.getAttribute('position'),
    col = g.getAttribute('color')
  const p = new THREE.Vector3(),
    box = new THREE.Box3(),
    xyz = [],
    parts = []
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
    box.expandByPoint(p)
    xyz.push(p.x, p.y, p.z)
    parts.push(col.getX(i), col.getY(i), col.getZ(i), Math.round(col.getW(i) * 7))
  }
  // Unit X/Z extents include every eave and porch. Keep metres vertically and in the UVs.
  const c = box.getCenter(new THREE.Vector3()),
    size = box.getSize(new THREE.Vector3())
  for (let i = 0; i < xyz.length; i += 3) {
    xyz[i] = (xyz[i] - c.x) / size.x
    xyz[i + 2] = (xyz[i + 2] - c.z) / size.z
  }
  const out = new THREE.BufferGeometry()
  out.setIndex(g.index)
  out.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  out.setAttribute('part', new THREE.Float32BufferAttribute(parts, 4))
  out.setAttribute('uv', g.getAttribute('uv'))
  out.computeVertexNormals()
  return out
}

function template(id: Model) {
  let value = cache.get(id)
  if (!value) {
    value = decode(id)
    cache.set(id, value)
    value.catch(() => cache.delete(id))
  }
  return value
}

async function material(day?: THREE.Node<'float'>) {
  const t = await loadKtx2Texture(atlas)
  t.colorSpace = THREE.NoColorSpace
  const m = new THREE.MeshStandardNodeMaterial()
  m.name = 'US houses and yards'
  const data = attribute<'vec4'>('part', 'vec4'),
    part = data.w
  const wall = varying(attribute<'vec4'>('wall', 'vec4')),
    roof = varying(attribute<'vec3'>('roof', 'vec3'))
  const row = floor(part.div(4)),
    origin = vec2(part.sub(row.mul(4)), row)
  const grain = texture(t, origin.add(fract(uv().mul(0.5)).mul(0.9375).add(0.03125)).mul(vec2(0.25, 0.5))).xyz
  const glass = step(6.5, part),
    metal = step(4.5, part).mul(step(part, 5.5))
  // Coloured brick piers keep their own masonry tint. White faces receive the town palette.
  const skin = mix(data.xyz, wall.xyz, step(0.99, data.x))
  const base = mix(mix(skin, roof, step(1.5, part)), data.xyz, step(2.5, part))
  const room = fract(sin(wall.w.add(data.x.mul(92.7))).mul(37181))
  const pane = mix(vec3(0.022, 0.045, 0.065), vec3(0.21, 0.195, 0.16), step(0.72, room))
  m.colorNode = mix(base.mul(grain.x), pane, glass)
  m.metalnessNode = metal.mul(0.46).add(glass.mul(0.24))
  m.roughnessNode = mix(float(0.86), float(0.14), glass).sub(metal.mul(0.34))
  const x = grain.y.mul(2).sub(1),
    y = grain.z.mul(2).sub(1)
  m.normalNode = normalMap(
    vec3(x, y, sqrt(float(1).sub(x.mul(x)).sub(y.mul(y)).max(0.05)))
      .mul(0.5)
      .add(0.5)
  )
  const night = smoothstep(float(0.15), float(0.54), day ?? float(1)).oneMinus()
  m.emissiveNode = vec3(1, 0.58, 0.21).mul(night.mul(glass).mul(step(0.58, room)).mul(1.25))
  return m
}

const materials = new Map<object | undefined, ReturnType<typeof material>>()
export async function buildHouses(slots: Slot[], day: THREE.Node<'float'> | undefined, name: string) {
  const groups = new Map<Model, Slot[]>()
  for (const slot of slots) {
    const group = groups.get(slot.id)
    if (group) group.push(slot)
    else groups.set(slot.id, [slot])
  }
  let mat = materials.get(day)
  if (!mat) {
    mat = material(day)
    materials.set(day, mat)
    mat.catch(() => materials.delete(day))
  }
  const [shared, ...models] = await Promise.all([mat, ...[...groups.keys()].map(template)])
  const at = new THREE.Object3D(),
    color = new THREE.Color()
  return [...groups].map(([id, list], k) => {
    const g = models[k].clone()
    const wall = new Float32Array(list.length * 4),
      roof = new Float32Array(list.length * 3)
    const mesh = new THREE.InstancedMesh(g, shared, list.length)
    list.forEach((s, i) => {
      at.position.set(s.x, s.y, s.z)
      at.rotation.y = Math.atan2(-s.uz, s.ux)
      at.scale.set(2 * s.hu, s.sy, 2 * s.hv)
      at.updateMatrix()
      // Shear along local Z, keeping both long edges in the tested XZ envelope.
      if (s.rise) at.matrix.elements[9] = s.rise
      mesh.setMatrixAt(i, at.matrix)
      color.setHex(s.wall, THREE.LinearSRGBColorSpace).toArray(wall, 4 * i)
      wall[4 * i + 3] = s.seed % 997
      color.setHex(s.roof, THREE.LinearSRGBColorSpace).toArray(roof, 3 * i)
    })
    g.setAttribute('wall', new THREE.InstancedBufferAttribute(wall, 4))
    g.setAttribute('roof', new THREE.InstancedBufferAttribute(roof, 3))
    mesh.name = name + '_' + id
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    mesh.computeBoundingSphere()
    return mesh
  })
}
