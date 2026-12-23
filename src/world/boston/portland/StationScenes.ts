import { InstancedMesh, Mesh, Vector3, type Group, type Object3D } from 'three/webgpu'
import type { WorldSpline } from '../../WorldSpline'
import { HouseFootprints, setLegHouses } from '../../stations/houseFootprints'
import { setTrackClearance } from '../../trackClearance'
import { SOUTH_S } from '../BostonService'
import { portlandGeometry } from './geometry'
import { portlandStationSites } from './route'
import type { RailRow, StationPlan } from './stationPlan'

const models = import.meta.glob<string>('./stationModels/*.glb', {
  eager: true,
  query: '?url',
  import: 'default',
})
const plans = import.meta.glob<StationPlan>('./stationPlans/*.json', { import: 'default' })
const AZIMUTH = 20.321733 * Math.PI / 180
const BUILD_SLICE_MS = 3
const LOAD_DISTANCE_M = 760
const KEEP_DISTANCE_M = 870
type Site = (typeof portlandStationSites)[number]
type Footprints = { footprints: HouseFootprints; ground: HouseFootprints; tracks?: number[][] }
type Slot = { site: Site; root?: Group; unbind?: () => void; footprints?: HouseFootprints; ground?: HouseFootprints }
type Bind = (id: string, root: Object3D) => () => void

/** The rail beside a station in the frame of its model: x west, z north. */
export function stationRail(site: Site, reach = 330): { rows: RailRow[]; first: number } {
  const leg = site.leg as 'worcester' | 'north', c = Math.cos(AZIMUTH), s = Math.sin(AZIMUTH), origin = portlandGeometry.position(leg, site.d)
  const end = leg === 'north' ? portlandGeometry.toe - portlandGeometry.arm.at(-1)!.s : 0
  const first = -reach, last = Math.floor(Math.min(reach, site.d - end - 1))
  const at = (along: number): [number, number] => {
    const p = portlandGeometry.position(leg, site.d - along), x = p.x - origin.x, z = p.z - origin.z
    return [x * c - z * s, x * s + z * c]
  }
  const rows = Array.from({ length: last - first + 1 }, (_, i): RailRow => {
    const [x, z] = at(first + i), [a, b] = at(first + i - 0.5), [e, f] = at(first + i + 0.5), n = Math.hypot(e - a, f - b)
    return [x, z, (f - b) / n, -(e - a) / n]
  })
  return { rows, first }
}

/** Points of a station model, turned to the axes of the world. */
function inWorldAxes(flat: number[]): [number, number][] {
  const c = Math.cos(AZIMUTH), s = Math.sin(AZIMUTH)
  return Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i] * c + flat[2 * i + 1] * s, flat[2 * i + 1] * c - flat[2 * i] * s])
}

/** What trees keep free of, and what grass keeps free of, in world x and z. */
function clearings(site: Site, spline: WorldSpline) {
  const houses = new HouseFootprints(), ground = new HouseFootprints(1), c = Math.cos(AZIMUTH), s = Math.sin(AZIMUTH), origin = spline.sampleWorldPosition(SOUTH_S - site.d)
  const add = (ring: number[], trees: boolean) => {
    const world = ring.map((v, i) => i % 2 ? origin.z - ring[i - 1] * s + v * c : origin.x + v * c + ring[i + 1] * s)
    ground.add(world)
    if (trees) houses.add(world)
  }
  return { add, footprints: houses, ground }
}

function planFootprints(site: Site, plan: StationPlan, decks: number[][], spline: WorldSpline): Footprints {
  const { add, ...out } = clearings(site, spline)
  const line = (p: number[], w: number, trees: boolean) => {
    for (let i = 2; i < p.length; i += 2) {
      const [a, b, e, f] = p.slice(i - 2, i + 2), n = Math.hypot(e - a, f - b) || 1, x = (f - b) / n * w / 2, z = (a - e) / n * w / 2
      add([a + x, b + z, e + x, f + z, e - x, f - z, a - x, b - z], trees)
    }
  }
  for (const { p } of plan.buildings) add(p, true)
  for (const p of plan.parking) add(p, true)
  for (const p of decks) add(p, false)
  for (const { p, w } of plan.roads) line(p, w, true)
  for (const p of plan.paths) line(p, 1.6, false)
  return out
}

const CELL_M = 4
/** The outline of a finished model, in square cells. */
function modelFootprints(site: Site, root: Object3D, spline: WorldSpline): Footprints {
  const { add, ...out } = clearings(site, spline), cells = new Set<string>(), v = [new Vector3(), new Vector3(), new Vector3()]
  root.updateMatrixWorld(true)
  root.traverse(object => {
    if (!(object instanceof Mesh)) return
    const { index, attributes: { position } } = object.geometry
    for (let i = 0, count = index?.count ?? position.count; i < count; i += 3) {
      v.forEach((p, k) => p.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(object.matrixWorld))
      const n = Math.max(1, Math.ceil(Math.max(v[0].distanceTo(v[1]), v[1].distanceTo(v[2]), v[2].distanceTo(v[0])) / CELL_M))
      for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) {
        const at = (key: 'x' | 'z') => Math.floor((v[0][key] * a + v[1][key] * b + v[2][key] * (n - a - b)) / n / CELL_M)
        cells.add(`${at('x')},${at('z')}`)
      }
    }
  })
  for (const cell of cells) {
    const [x, z] = cell.split(',').map(c => Number(c) * CELL_M)
    add([x, z, x + CELL_M, z, x + CELL_M, z + CELL_M, x, z + CELL_M], true)
  }
  return out
}

async function load(site: Site, spline: WorldSpline): Promise<{ root: Group } & Footprints> {
  const id = site.pack!, plan = plans[`./stationPlans/${id}.json`]
  if (plan) {
    const [{ stationSteps }, layout] = await Promise.all([import('./stationPlan'), plan()]), { rows, first } = stationRail(site)
    const steps = stationSteps(id, layout, rows, first)
    let step = steps.next()
    for (let until = performance.now() + BUILD_SLICE_MS; !step.done; step = steps.next()) {
      if (performance.now() < until) continue
      await new Promise(resolve => setTimeout(resolve, 12))
      until = performance.now() + BUILD_SLICE_MS
    }
    return { root: step.value, tracks: layout.tracks, ...planFootprints(site, layout, step.value.userData.decks, spline) }
  }
  const url = models[`./stationModels/${id}.hero.glb`]
  if (!url) throw new Error(`Missing station model for ${id}`)
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
  ])
  await MeshoptDecoder.ready
  const root = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)).scene
  return { root, ...modelFootprints(site, root, spline) }
}

function release(root: Group, sharedMaterials: boolean): void {
  root.removeFromParent()
  root.traverse(object => {
    if (!(object instanceof Mesh)) return
    if (object instanceof InstancedMesh) { object.dispose(); return }
    object.geometry.dispose()
    if (!sharedMaterials) for (const material of [object.material].flat()) if (!material.userData.shared) material.dispose()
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
      void load(site, spline).then(({ root, footprints, ground, tracks }) => {
        if (this.slots.get(id) !== slot || spline.portland !== route ||
            route.leg !== site.leg || Math.abs(route.distance - site.d) > KEEP_DISTANCE_M) {
          release(root, false)
          if (this.slots.get(id) === slot) this.slots.delete(id)
          return
        }
        root.name = `StationHero_${id}`
        root.rotation.y = AZIMUTH
        root.position.copy(spline.sampleLocal(SOUTH_S - site.d).pos)
        slot.unbind = bind(id, root)
        slot.root = root
        parent.add(root)
        slot.footprints = footprints
        slot.ground = ground
        if (tracks) setTrackClearance(`stop:${id}`, spline.sampleWorldPosition(SOUTH_S - site.d), tracks.map(inWorldAxes))
        this.clearTrees()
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
    setTrackClearance(`stop:${id}`, null)
    if (slot.root) release(slot.root, true)
    if (slot.footprints) this.clearTrees()
  }

  private clearTrees(): void {
    const near = [...this.slots.values()].filter(slot => slot.footprints)
    const at = (from: number, to: number) => near.find(({ site }) => SOUTH_S - site.d > from - 400 && SOUTH_S - site.d < to + 400)
    setLegHouses(near.length ? (from, to) => at(from, to)?.footprints ?? null : null,
      near.length ? (from, to) => at(from, to)?.ground ?? null : null, 'stops')
  }

  dispose(): void {
    for (const [id, slot] of this.slots) this.remove(id, slot)
    this.retryAt.clear()
  }
}
