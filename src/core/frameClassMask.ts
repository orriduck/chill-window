import * as THREE from 'three/webgpu'
import { cameraPosition, float, mix, positionWorld, step, texture, uniform, vec4 } from 'three/tsl'
import { FRAME_CLASSES, classifyMesh, type FrameClassId } from './frameClasses'

export interface ClassMaskRoot {
  tag: string
  root: THREE.Object3D
}

export interface ClassMaskResult {
  /** Opaque scene without glass: what each pixel shows through the windows. */
  png: string | null
  /** Same pose with glass drawn opaque in its class colour (the pixels that look through glass). */
  glassPng: string | null
  /** Visible meshes the classifier left as `other`, by root, mesh and material, most triangles first. */
  unmatched: { key: string; triangles: number }[]
  /** Per class, the visible meshes with the most triangles (root | path | material), to audit the classifier. */
  byClass: Record<string, string[]>
  /** Transparent overlays left out of the mask (haze, beams, mist), by root, path and material. */
  overlays: string[]
}

const NEAR_GROUND_M = 250
const GLASS = /glass|glaz|window_pane|pane_win/i
const OVERLAY = /beam|mote|dust|haze|mist|fog|steam|glow|cloud|halo|spill|shadowproxy/i

type AnyMaterial = THREE.Material & Record<string, unknown>

/**
 * Object-ID render for the scorer's frame-share number: every visible mesh is drawn unlit in the flat colour of its
 * class (sky = clear colour), so each pixel's colour names what fills it. Ground splits by distance into near ground
 * and far terrain. Transparent overlays (haze, beams, mist) are hidden; glass gets its own pass.
 */
export function renderClassMask(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  roots: ClassMaskRoot[],
  hide: THREE.Object3D[],
  canvas: HTMLCanvasElement,
  only: string | null = null
): ClassMaskResult {
  const colours = new Map<FrameClassId, THREE.Color>(FRAME_CLASSES.map((c) => [c.id, new THREE.Color(c.hex)]))
  const near = colours.get('near-ground')!
  const far = colours.get('far-terrain')!
  const swaps: { mesh: THREE.Mesh; material: THREE.Material | THREE.Material[] }[] = []
  const hidden: THREE.Object3D[] = []
  const glassMeshes: THREE.Mesh[] = []
  const made = new Map<string, THREE.Material>()
  const unmatched = new Map<string, number>()
  const byClass = new Map<string, Map<string, number>>()
  const overlays = new Set<string>()

  const flat = (src: AnyMaterial | undefined, cls: FrameClassId, ground: boolean): THREE.Material => {
    const key = `${src?.uuid ?? 'none'}|${cls}|${ground}`
    const hit = made.get(key)
    if (hit) return hit
    const m = new THREE.MeshBasicNodeMaterial({ fog: false, toneMapped: false })
    m.side = (src?.side as THREE.Side | undefined) ?? THREE.FrontSide
    if (src?.positionNode) m.positionNode = src.positionNode as never
    const alphaTest = typeof src?.alphaTest === 'number' && src.alphaTest > 0 ? src.alphaTest : src?.transparent ? 0.5 : 0
    if (alphaTest > 0) {
      m.alphaTest = alphaTest
      if (src?.opacityNode) m.opacityNode = src.opacityNode as never
      else if (src?.alphaMap) m.opacityNode = texture(src.alphaMap as THREE.Texture).r
      else if (src?.map) m.opacityNode = texture(src.map as THREE.Texture).a
    }
    if (src?.maskNode) m.maskNode = src.maskNode as never
    const rgb = ground
      ? mix(uniform(near), uniform(far), step(float(NEAR_GROUND_M), positionWorld.distance(cameraPosition)))
      : uniform(colours.get(cls)!)
    m.colorNode = vec4(rgb, 1)
    made.set(key, m)
    return m
  }

  for (const obj of hide) {
    if (obj.visible) {
      obj.visible = false
      hidden.push(obj)
    }
  }
  for (const { tag, root } of roots) {
    if (!root.visible) continue
    const walk = (obj: THREE.Object3D, path: string[]) => {
      if (!obj.visible) return
      const here = obj.name ? [...path, obj.name] : path
      if ((obj as THREE.Points).isPoints || (obj as THREE.Line).isLine || (obj as THREE.Sprite).isSprite) {
        obj.visible = false
        hidden.push(obj)
        return
      }
      if (obj instanceof THREE.Mesh && obj.geometry) {
        const mat = (Array.isArray(obj.material) ? obj.material[0] : obj.material) as AnyMaterial | undefined
        const matName = mat?.name ?? ''
        const text = `${here.join('/')} ${matName}`
        const drawn = mat?.visible !== false && mat?.colorWrite !== false
        if (drawn && GLASS.test(text)) {
          overlays.add(`glass: ${tag} | ${here.slice(-3).join('/')} | ${matName}`)
          glassMeshes.push(obj)
          obj.visible = false
          hidden.push(obj)
        } else if (drawn && mat?.transparent && ((mat.blending !== undefined && mat.blending !== THREE.NormalBlending) || (typeof mat.opacity === 'number' && mat.opacity < 0.5) || OVERLAY.test(text))) {
          overlays.add(`${tag} | ${here.slice(-3).join('/')} | ${matName}`)
          obj.visible = false
          hidden.push(obj)
        } else if (drawn) {
          const cls = classifyMesh(tag, text)
          if (only && !text.includes(only)) {
            obj.visible = false
            hidden.push(obj)
          }
          const g = obj.geometry
          const per = Math.floor((g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3)
          const tris = per * (obj instanceof THREE.InstancedMesh ? obj.count : 1)
          const k = `${tag} | ${here.slice(-3).join('/') || obj.type} | ${matName}`
          if (cls === 'other') unmatched.set(k, (unmatched.get(k) ?? 0) + tris)
          const list = byClass.get(cls) ?? new Map<string, number>()
          list.set(k, (list.get(k) ?? 0) + tris)
          byClass.set(cls, list)
          swaps.push({ mesh: obj, material: obj.material })
          obj.material = flat(mat, cls, cls === 'near-ground')
        }
      }
      for (const c of obj.children) walk(c, here)
    }
    walk(root, [])
  }

  const bg = scene.background
  const env = scene.environment
  const clear = renderer.getClearColor(new THREE.Color())
  const clearAlpha = renderer.getClearAlpha()
  const shadows = renderer.shadowMap.enabled
  const toneMapping = renderer.toneMapping
  const target = renderer.getRenderTarget()
  let png: string | null = null
  let glassPng: string | null = null
  try {
    scene.background = colours.get('sky')!
    scene.environment = null
    renderer.shadowMap.enabled = false
    renderer.toneMapping = THREE.NoToneMapping
    renderer.setRenderTarget(null)
    renderer.setClearColor(colours.get('sky')!, 1)
    const grab = () => {
      renderer.render(scene, camera)
      try {
        return canvas.toDataURL('image/png')
      } catch {
        return null
      }
    }
    png = grab()
    const glass = flat(undefined, 'glass', false)
    glass.side = THREE.DoubleSide
    const glassSwaps = glassMeshes.map((m) => ({ mesh: m, material: m.material }))
    for (const m of glassMeshes) {
      m.visible = true
      m.material = glass
    }
    glassPng = grab()
    for (const s of glassSwaps) {
      s.mesh.material = s.material
      s.mesh.visible = false
    }
  } finally {
    for (const s of swaps) s.mesh.material = s.material
    for (const o of hidden) o.visible = true
    scene.background = bg
    scene.environment = env
    renderer.shadowMap.enabled = shadows
    renderer.toneMapping = toneMapping
    renderer.setClearColor(clear, clearAlpha)
    renderer.setRenderTarget(target)
    for (const m of made.values()) m.dispose()
  }
  const top = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1])
  return {
    png,
    glassPng,
    unmatched: top(unmatched).slice(0, 40).map(([key, triangles]) => ({ key, triangles })),
    overlays: [...overlays].slice(0, 40),
    byClass: Object.fromEntries([...byClass].map(([cls, m]) => [cls, top(m).slice(0, 12).map(([k]) => k)]))
  }
}
