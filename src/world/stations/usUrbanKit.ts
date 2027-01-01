/**
 * Lazy-loaded US Urban & Town Architecture Meshopt GLB Kit (`Leg` asset class).
 *
 * Dynamically imported ONLY on US open-line legs (`LegTowns.ts`) and US stations
 * (`StationSurroundings.ts`), and prefetched one leg ahead by `LegDownload.ts`.
 * Zero bytes in Initial JS, zero bytes in Shared boot, zero impact on European lines.
 *
 * Each archetype ships as a 3-draw Meshopt GLB (`US_Wall_Main`, `US_Glass_Window`,
 * `US_Detail_Mixed` w/ vertex colors), rendered per tile/station via GPU `THREE.InstancedMesh`
 * with shared lean TSL materials (flat graph, iOS JSC stack depth <= 8, zero extra textures).
 */
import pilots from './usHouseLegs.json'
import * as THREE from 'three/webgpu'
import { color, float, floor, fract, mix, positionWorld, sin, smoothstep, vec3 } from 'three/tsl'
import type { UsUrbanArchetypeId, UsUrbanSlot } from './usUrbanMatch'

import aptModernUrl from './usUrbanModels/us-apt-modern-midrise.glb?url'
import aptPrewarUrl from './usUrbanModels/us-apt-prewar-brick.glb?url'
import commCornerUrl from './usUrbanModels/us-commercial-corner.glb?url'
import commRetailUrl from './usUrbanModels/us-commercial-retail.glb?url'
import officeCurtainUrl from './usUrbanModels/us-office-curtainwall.glb?url'
import officePrecastUrl from './usUrbanModels/us-office-precast.glb?url'
import streetBrownstoneUrl from './usUrbanModels/us-streetfront-brownstone.glb?url'
import streetMainStUrl from './usUrbanModels/us-streetfront-mainst.glb?url'

export const US_URBAN_URLS: Record<UsUrbanArchetypeId, string> = {
  'apt-prewar': aptPrewarUrl,
  'apt-modern': aptModernUrl,
  'office-curtainwall': officeCurtainUrl,
  'office-precast': officePrecastUrl,
  'commercial-corner': commCornerUrl,
  'commercial-retail': commRetailUrl,
  'streetfront-mainst': streetMainStUrl,
  'streetfront-brownstone': streetBrownstoneUrl
}

interface ArchetypeGeos {
  wallMain: THREE.BufferGeometry | null
  glass: THREE.BufferGeometry | null
  detail: THREE.BufferGeometry | null
}

interface UrbanSharedMaterials {
  wallMain: THREE.MeshStandardNodeMaterial
  glass: THREE.MeshStandardNodeMaterial
  detail: THREE.MeshStandardNodeMaterial
}

let loaderPromise: Promise<import('three/addons/loaders/GLTFLoader.js').GLTFLoader> | null = null
const templateCache = new Map<UsUrbanArchetypeId, Promise<ArchetypeGeos>>()
const materialCache = new WeakMap<object, UrbanSharedMaterials>()
let fallbackMaterials: UrbanSharedMaterials | null = null

function getLoader(): Promise<import('three/addons/loaders/GLTFLoader.js').GLTFLoader> {
  loaderPromise ??= Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js')
  ]).then(async ([{ GLTFLoader }, { MeshoptDecoder }]) => {
    await MeshoptDecoder.ready
    const loader = new GLTFLoader()
    loader.setMeshoptDecoder(MeshoptDecoder)
    return loader
  })
  return loaderPromise
}

/** Prefetch the urban set on US legs and the residential set on its two pilot legs. */
export function prefetchUsUrbanKit(legId?: string): Promise<unknown>[] {
  const files: Promise<unknown>[] = Object.values(US_URBAN_URLS).map((url) =>
    fetch(url).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.arrayBuffer()
    })
  )
  if (pilots.includes(legId ?? '')) files.push(import('./usHouseKit').then(m => m.prefetchHouses()))
  return files
}

/**
 * De-quantizes a KHR_mesh_quantization / Meshopt geometry into fresh Float32 attributes and bakes
 * `matrixWorld` cleanly into metric coordinates (calling `applyMatrix4` directly on normalized
 * Int16BufferAttribute clamps/corrupts vertex positions!).
 */
function bakeMetricGeometry(src: THREE.BufferGeometry, matrixWorld: THREE.Matrix4): THREE.BufferGeometry {
  const dst = new THREE.BufferGeometry()
  const posAttr = src.getAttribute('position')
  const n = posAttr.count
  const pos = new Float32Array(n * 3)
  const v = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(posAttr, i).applyMatrix4(matrixWorld)
    pos[i * 3] = v.x
    pos[i * 3 + 1] = v.y
    pos[i * 3 + 2] = v.z
  }
  dst.setAttribute('position', new THREE.BufferAttribute(pos, 3))

  const normAttr = src.getAttribute('normal')
  if (normAttr) {
    const nm = new THREE.Matrix3().getNormalMatrix(matrixWorld)
    const norm = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(normAttr, i).applyMatrix3(nm).normalize()
      norm[i * 3] = v.x
      norm[i * 3 + 1] = v.y
      norm[i * 3 + 2] = v.z
    }
    dst.setAttribute('normal', new THREE.BufferAttribute(norm, 3))
  }

  const colAttr = src.getAttribute('color')
  if (colAttr) {
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      col[i * 3] = colAttr.getX(i)
      col[i * 3 + 1] = colAttr.getY(i)
      col[i * 3 + 2] = colAttr.getZ(i)
    }
    dst.setAttribute('color', new THREE.BufferAttribute(col, 3))
  }

  if (src.index) dst.setIndex(src.index.clone())
  dst.computeBoundingBox()
  dst.computeBoundingSphere()
  return dst
}

function loadArchetypeGeos(id: UsUrbanArchetypeId): Promise<ArchetypeGeos> {
  let pending = templateCache.get(id)
  if (!pending) {
    pending = getLoader().then(async (loader) => {
      const gltf = await loader.loadAsync(US_URBAN_URLS[id])
      gltf.scene.updateMatrixWorld(true)
      const geos: ArchetypeGeos = { wallMain: null, glass: null, detail: null }
      gltf.scene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || !obj.geometry) return
        const matName = Array.isArray(obj.material) ? obj.material[0]?.name : obj.material?.name
        const g = bakeMetricGeometry(obj.geometry, obj.matrixWorld)
        if (matName === 'US_Wall_Main') geos.wallMain = g
        else if (matName === 'US_Glass_Window') geos.glass = g
        else geos.detail = g
      })
      return geos
    })
    pending.catch((err) => {
      console.warn(`[usUrbanKit] failed to load ${id}:`, err)
      templateCache.delete(id)
    })
    templateCache.set(id, pending)
  }
  return pending
}

function getSharedMaterials(uDaylight?: THREE.Node<'float'>): UrbanSharedMaterials {
  if (uDaylight) {
    const cached = materialCache.get(uDaylight)
    if (cached) return cached
  } else if (fallbackMaterials) {
    return fallbackMaterials
  }

  // 1. Primary masonry/cladding wall: subtle world-space brick/course tonal breakup; auto-multiplied by instanceColor.
  const wallMain = new THREE.MeshStandardNodeMaterial({
    color: '#ffffff',
    roughness: 0.86,
    metalness: 0.02
  })
  wallMain.name = 'UsUrban_WallMain'
  const wp = positionWorld
  const course = sin(wp.y.mul(16.0)).mul(0.025).add(sin(wp.x.add(wp.z).mul(5.2)).mul(0.025))
  const shade = float(0.96).add(course)
  wallMain.colorNode = vec3(shade, shade, shade)

  // 2. Glazing: dark reflective architectural glass by day + warm per-room interior glow at dusk/night.
  const glass = new THREE.MeshStandardNodeMaterial({
    color: '#253545',
    roughness: 0.14,
    metalness: 0.28
  })
  glass.name = 'UsUrban_Glass'
  const daylight = uDaylight ?? float(1.0)
  const nightMask = float(1.0).sub(smoothstep(float(0.18), float(0.55), daylight))
  const roomX = floor(wp.x.mul(0.36).add(wp.z.mul(0.36)))
  const roomY = floor(wp.y.mul(0.32))
  const roomHash = fract(sin(roomX.mul(12.9898).add(roomY.mul(78.233))).mul(43758.5453))
  const litRoom = smoothstep(float(0.42), float(0.48), roomHash)
  const warmTone = mix(color('#ffcf86'), color('#ffe8be'), fract(roomHash.mul(7.13)))
  glass.emissiveNode = warmTone.mul(nightMask.mul(litRoom).mul(1.35))

  // 3. Vertex-colored trim, stone plinths, precast piers, dark iron mullions/fire-escapes, awnings & roof membranes.
  const detail = new THREE.MeshStandardNodeMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.14
  })
  detail.name = 'UsUrban_DetailMixed'

  const created = { wallMain, glass, detail }
  if (uDaylight) materialCache.set(uDaylight, created)
  else fallbackMaterials = created
  return created
}

const _dummy = new THREE.Object3D()
const _col = new THREE.Color()

/**
 * Builds GPU-instanced `THREE.InstancedMesh` batches (max 3 draws per represented archetype) for a
 * collection of matched US urban footprints inside one `LegTowns` tile or `StationSurroundings` kit.
 * Shared geometries are tagged `userData.sharedGeo = true` so tile teardown never disposes cached templates.
 */
export async function buildUsUrbanInstancedMeshes(
  slots: readonly UsUrbanSlot[],
  uDaylight: THREE.Node<'float'> | undefined,
  namePrefix: string
): Promise<THREE.InstancedMesh[]> {
  if (slots.length === 0) return []

  const byArch = new Map<UsUrbanArchetypeId, UsUrbanSlot[]>()
  for (const slot of slots) {
    let list = byArch.get(slot.archetype)
    if (!list) {
      list = []
      byArch.set(slot.archetype, list)
    }
    list.push(slot)
  }

  const mats = getSharedMaterials(uDaylight)
  const entries = [...byArch.entries()]
  const loaded = await Promise.all(entries.map(([id]) => loadArchetypeGeos(id)))

  const out: THREE.InstancedMesh[] = []
  for (let ei = 0; ei < entries.length; ei++) {
    const [archId, list] = entries[ei]
    const geos = loaded[ei]
    const n = list.length

    const makeBatch = (
      geo: THREE.BufferGeometry | null,
      mat: THREE.Material,
      part: string,
      withWallColor: boolean
    ) => {
      if (!geo) return
      const mesh = new THREE.InstancedMesh(geo, mat, n)
      mesh.name = `${namePrefix}_${archId}_${part}`
      mesh.userData.sharedGeo = true
      mesh.userData.isUsUrbanKit = true
      // Only primary building walls cast directional shadows into CSM cascades;
      // glazing and thin mullions/fire-escapes/trim (`detail`) are sub-pixel shadow noise.
      mesh.castShadow = part === 'wallMain'
      mesh.receiveShadow = true
      mesh.matrixAutoUpdate = false
      for (let i = 0; i < n; i++) {
        const s = list[i]
        _dummy.position.set(s.x, s.y, s.z)
        _dummy.rotation.set(0, s.rotY, 0)
        _dummy.scale.set(s.sx, s.sy, s.sz)
        _dummy.updateMatrix()
        mesh.setMatrixAt(i, _dummy.matrix)
        if (withWallColor) {
          _col.setHex(s.wallHex, THREE.LinearSRGBColorSpace)
          mesh.setColorAt(i, _col)
        }
      }
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
      out.push(mesh)
    }

    makeBatch(geos.wallMain, mats.wallMain, 'wall', true)
    makeBatch(geos.glass, mats.glass, 'glass', false)
    makeBatch(geos.detail, mats.detail, 'detail', false)
  }

  return out
}
