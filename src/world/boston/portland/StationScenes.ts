import { Mesh, type Group, type Object3D } from 'three/webgpu'
import type { WorldSpline } from '../../WorldSpline'
import { SOUTH_S } from '../BostonService'
import { portlandStationSites } from './route'

const models = import.meta.glob<string>('./stationModels/*.glb', {
  eager: true,
  query: '?url',
  import: 'default',
})
const LOAD_DISTANCE_M = 760
const KEEP_DISTANCE_M = 870
type Site = (typeof portlandStationSites)[number]
type Slot = { site: Site; root?: Group; unbind?: () => void }
type Bind = (id: string, root: Object3D) => () => void

async function load(id: string) {
  const url = models[`./stationModels/${id}.hero.glb`]
  if (!url) throw new Error(`Missing station model for ${id}`)
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
  ])
  await MeshoptDecoder.ready
  return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)).scene
}

function release(root: Group, sharedMaterials: boolean): void {
  root.removeFromParent()
  root.traverse(object => {
    if (!(object instanceof Mesh)) return
    object.geometry.dispose()
    if (!sharedMaterials) for (const material of [object.material].flat()) material.dispose()
  })
}

export class PortlandStationScenes {
  private readonly slots = new Map<string, Slot>()
  private readonly retryAt = new Map<string, number>()

  update(parent: Group, spline: WorldSpline, bind: Bind | null): void {
    const route = spline.portland
    for (const [id, slot] of this.slots) {
      if (!route || route.leg !== slot.site.leg || Math.abs(route.distance - slot.site.d) > KEEP_DISTANCE_M) {
        this.remove(id, slot)
      } else if (slot.root) {
        slot.root.position.copy(spline.sampleLocal(SOUTH_S - slot.site.d).pos)
      }
    }
    if (!route || !bind) return
    for (const site of portlandStationSites) {
      const id = site.pack
      if (!id || site.leg !== route.leg || Math.abs(route.distance - site.d) > LOAD_DISTANCE_M ||
          this.slots.has(id) || (this.retryAt.get(id) ?? 0) > performance.now()) continue
      const slot: Slot = { site }
      this.slots.set(id, slot)
      void load(id).then(root => {
        if (this.slots.get(id) !== slot || spline.portland !== route ||
            route.leg !== site.leg || Math.abs(route.distance - site.d) > KEEP_DISTANCE_M) {
          release(root, false)
          if (this.slots.get(id) === slot) this.slots.delete(id)
          return
        }
        root.name = `StationHero_${id}`
        root.rotation.y = 20.321733 * Math.PI / 180
        root.position.copy(spline.sampleLocal(SOUTH_S - site.d).pos)
        slot.unbind = bind(id, root)
        slot.root = root
        parent.add(root)
        this.retryAt.delete(id)
      }).catch(error => {
        if (this.slots.get(id) !== slot) return
        this.slots.delete(id)
        this.retryAt.set(id, performance.now() + 15_000)
        console.error(`Could not load Portland route station ${id}`, error)
      })
    }
  }

  private remove(id: string, slot: Slot): void {
    this.slots.delete(id)
    slot.unbind?.()
    if (slot.root) release(slot.root, true)
  }

  dispose(): void {
    for (const [id, slot] of this.slots) this.remove(id, slot)
    this.retryAt.clear()
  }
}
