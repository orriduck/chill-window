import { InstancedMesh, Mesh, Vector3, type Group, type Object3D } from 'three/webgpu'
import { portlandHasCrossing } from '../../crossings'
import { GLOBAL_STATIONS, getStationIndexById, getStationStopS } from '../../GlobalRailNetwork'
import type { WorldSpline } from '../../WorldSpline'
import { BANK_REACH_M, HouseFootprints, setLegHouses } from '../../stations/houseFootprints'
import { insideStationKitWater, setLegTreeWater } from '../../stations/stationKits'
import { setLineJoins } from '../../lineJoins'
import { setTrackClearance } from '../../trackClearance'
import { SOUTH_S } from '../BostonService'
import { portlandStops } from '../portlandStops'
import { coastLand, crossingPoint, northLand, portlandGeometry } from './geometry'
import { portlandStationSites } from './route'
import type { Leg } from './track'
import type { LineFeature } from './lineStructures'
import { pointInPikeRamp } from './pikeRamps'
import { westLand } from './westLand'
import type { CorridorPlan, RailRow, StationPlan } from './stationPlan'
import coastFeatures from './coastFeatures.json'
import charlesRiver from './charlesRiver.json'
import northFeatures from './northFeatures.json'
import sideWater from './sideWater.json'
import westCorridor from './westCorridor.json'

/** Side tracks of a station model, as x, z points in its frame. */
const modelTracks = import.meta.glob<number[][]>('./stationModels/*.tracks.json', { import: 'default' })
const MODEL_REACH_M = 400
const models = import.meta.glob<string>('./stationModels/*.glb', {
  eager: true,
  query: '?url',
  import: 'default',
})
const plans = import.meta.glob<StationPlan | CorridorPlan>('./stationPlans/*.json', { import: 'default' })
export function stationSceneFiles(): Promise<unknown>[] {
  const model = async (url: string) => {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
    return res.arrayBuffer()
  }
  return [...Object.values(plans).map(plan => plan()), ...Object.values(models).map(model)]
}
const AZIMUTH = 20.321733 * Math.PI / 180
const BUILD_SLICE_MS = 3
const LOAD_DISTANCE_M = 760
const KEEP_DISTANCE_M = 870
/** A stop this close to the switch at Allston stays while the train changes ends and leaves on the other leg. */
const FORK_SITE_M = 1_500
const FORK_LOAD_M = 1_900
const FORK_KEEP_M = 2_600
// Fixed scenery only. These tiles must never become stops, speed controls or spline anchors.
const RIVER_AZIMUTH = 20.321733 * Math.PI / 180
/** The Charles west of north-163, as a piece of water of the north arm. Its land gets a bed and no trees. */
const upperCharles = (at: number): LineFeature => {
  const { x: x0, z: z0 } = portlandGeometry.position('north', portlandGeometry.toe - at), c = Math.cos(RIVER_AZIMUTH), s = Math.sin(RIVER_AZIMUTH)
  return { at, level: northFeatures[163].level, water: charlesRiver.map(([x, z]) => [(x - x0) * c - (z - z0) * s, (x - x0) * s + (z - z0) * c]) }
}

const works = [
  ...coastFeatures.map((feature, i) => ({ leg: 'north', coast: true, pack: 'coast-' + i, d: portlandGeometry.junction - feature.at, feature })),
  ...northFeatures.map((feature, i) => ({ leg: 'north', coast: false, pack: 'north-' + i, d: portlandGeometry.toe - feature.at, feature })),
  { leg: 'north', coast: false, pack: 'charles-2', d: portlandGeometry.toe - 0.5, feature: upperCharles(0.5) },
  // The same rivers farther from the line (sideWater.mjs).
  ...sideWater.map(({ leg, d, ...water }, i) => ({ leg, coast: false, pack: `water-${i}`, d, feature: { at: portlandGeometry.toe - d, ...water } as LineFeature }))
]
/** `at` is the x and z of a model that keeps its surveyed place beside another track. */
type Site = Pick<(typeof portlandStationSites)[number], 'd' | 'leg' | 'pack' | 'coast'> & { feature?: LineFeature; at?: number[] }
const scenery: Site[] = [...portlandStationSites, ...westCorridor, ...works]
const armOf = (site: Site): Leg => site.coast ? 'west' : site.leg as Leg
type Footprints = { footprints: HouseFootprints; ground: HouseFootprints; tracks?: number[][] }
type Prepared = { root: Group; corridor?: Record<string, number[][]>; layout?: StationPlan; decks?: number[][]; tracks?: number[][]; heroModel?: boolean }
type PreloadEntry = { site: Site; promise: Promise<Prepared>; prepared?: Prepared; cancelled?: boolean }
type Slot = { site: Site; root?: Group; unbind?: () => void; footprints?: HouseFootprints; ground?: HouseFootprints }
type Bind = (id: string, root: Object3D) => () => void

export interface BranchHandoffSite {
  stationId: string
  stationIndex: number
  stopS: number
  packId: string
  site: Site
}

export const BRANCH_HANDOFF_KEEP_M = 150

/** Open mainline stations that hand off to a Portland branch station plan/model on arrival. */
const BRANCH_HANDOFFS: BranchHandoffSite[] = portlandStops.flatMap(({ stationId }) => {
  const stationIndex = getStationIndexById(stationId)
  if (stationIndex < 1) return []
  const desc = GLOBAL_STATIONS[stationIndex - 1]
  if (!desc) return []
  const site = portlandStationSites.find(
    (s) => s.pack && Math.hypot(s.lat - desc.latDeg, s.lon - desc.lonDeg) < 0.01
  )
  return site?.pack
    ? [{ stationId, stationIndex, stopS: getStationStopS(stationIndex), packId: site.pack, site }]
    : []
})
const BRANCH_HANDOFF_BY_STATION_ID = new Map(BRANCH_HANDOFFS.map((h) => [h.stationId, h]))
const BRANCH_HANDOFF_BY_PACK_ID = new Map(BRANCH_HANDOFFS.map((h) => [h.packId, h]))

export function branchHandoffForStation(stationId: string): BranchHandoffSite | null {
  return BRANCH_HANDOFF_BY_STATION_ID.get(stationId) ?? null
}

/** The rail beside a station in the frame of its model: x west, z north. */
export function stationRail(site: Site, reach = 330): { rows: RailRow[]; first: number } {
  const leg = site.leg as 'west' | 'north', c = Math.cos(AZIMUTH), s = Math.sin(AZIMUTH), atD = (d: number) => site.coast ? portlandGeometry.coastPosition(d) : portlandGeometry.position(leg, d), origin = atD(site.d)
  const end = site.coast ? portlandGeometry.coastEnd : leg === 'north' ? portlandGeometry.toe - portlandGeometry.arm.at(-1)!.s : 0
  const first = -reach, last = Math.floor(Math.min(reach, site.d - end - 1))
  const at = (along: number): [number, number] => {
    const p = atD(site.d - along), x = p.x - origin.x, z = p.z - origin.z
    return [x * c - z * s, x * s + z * c]
  }
  const rows = Array.from({ length: last - first + 1 }, (_, i): RailRow => {
    const [x, z] = at(first + i), [a, b] = at(first + i - 0.5), [e, f] = at(first + i + 0.5), n = Math.hypot(e - a, f - b)
    return [x, z, (f - b) / n, -(e - a) / n]
  })
  return { rows, first }
}

const modelTurn = (spline: WorldSpline) => AZIMUTH + spline.surveyTurn

/** Points of a station model, turned to the axes of the world. */
function inWorldAxes(flat: number[], turn: number): [number, number][] {
  const c = Math.cos(turn), s = Math.sin(turn)
  return Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i] * c + flat[2 * i + 1] * s, flat[2 * i + 1] * c - flat[2 * i] * s])
}

/** What trees keep free of, and what grass keeps free of, in world x and z. */
function clearings(site: Site, spline: WorldSpline) {
  const houses = new HouseFootprints(site.feature?.water ? BANK_REACH_M : undefined), ground = new HouseFootprints(1), turn = modelTurn(spline), c = Math.cos(turn), s = Math.sin(turn)
  // Share the model's survey anchor even when the active rail doubles back.
  const origin = siteAnchor(site, spline.portland!, spline).add(spline.originOffset)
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

async function loadModel(url: string) {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
  ])
  await MeshoptDecoder.ready
  return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)).scene
}

async function prepare(site: Site): Promise<Prepared> {
  const id = site.pack!, plan = plans[`./stationPlans/${id}.json`]
  if (site.feature) {
    const legKey = site.coast ? 'coast' : 'north'
    const past = -site.d + 8_000
    // Level crossings and street underpass rail bridges are rendered by LegTowns/legCrossings with full road approaches & US hardware.
    if (site.feature.width && portlandHasCrossing(legKey, past, 'level', 28)) {
      const { Group } = await import('three/webgpu')
      return { root: new Group() }
    }
    if (site.feature.span && (site.coast || portlandHasCrossing(legKey, past, 'under', site.feature.span / 2 + 12))) {
      // Coast rail bridges are replaced by dedicated Blender 5.3 + Meshopt + 2K UASTC KTX2 leg landmarks.
      const { Group } = await import('three/webgpu')
      return { root: new Group() }
    }
    const { buildLineStructure } = await import('./lineStructures')
    return { root: buildLineStructure(id, site.d, site.feature, site.coast === true) }
  }
  if (plan) {
    const url = models[`./stationModels/${id}.frontage.glb`]
    const [{ stationSteps, corridorSteps }, layout, frontage, northCrossings] = await Promise.all([
      import('./stationPlan'), plan(),
      url ? loadModel(url).catch(() => undefined) : undefined, // The regular plan remains usable offline.
      site.leg === 'north'
        ? Promise.all([import('../../crossings'), import('./towns/northCrossings')]).then(([mod, nc]) => {
            const existing = mod.portlandCrossingsOf('north')
            return existing.length ? existing : mod.registerPortlandCrossings('north', nc.CROSSINGS, m => m + 8_000)
          })
        : undefined,
    ])
    frontage?.traverse(obj => { if (obj instanceof Mesh) obj.userData.ownsMaterial = true })
    const steps = 'beams' in layout ? corridorSteps(id, layout) : (() => {
      const { rows, first } = stationRail(site)
      const land = site.coast ? coastLand : northLand
      const start = site.coast ? portlandGeometry.junction : portlandGeometry.toe
      const groundAt = (site.leg === 'north' || site.coast)
        ? (along: number, left: number) => {
            const from = start - site.d + along
            return land.ground(from, left) - land.altitude(from)
          }
        : undefined
      // northCrossings uses LEAD_M = 8_000 in towns.ts (toGame = m => m + 8_000)
      const crossingSitePast = 8_000 - site.d
      const nearUnders = northCrossings?.filter(c => {
        if (c.kind !== 'under') return false
        return c.points.some(p => Math.abs(p.past - crossingSitePast) < 400)
      })
      const inUnderpass = nearUnders?.length
        ? (along: number, left: number) => {
            const past = crossingSitePast + along
            for (const c of nearUnders) {
              const reach = c.halfM + 1.0
              for (let i = 1; i < c.points.length; i++) {
                const a = c.points[i - 1], b = c.points[i]
                const dx = b.past - a.past, dz = b.lat - a.lat
                const len2 = dx * dx + dz * dz || 1
                const t = Math.max(0, Math.min(1, ((past - a.past) * dx + (left - a.lat) * dz) / len2))
                if (Math.hypot(past - (a.past + dx * t), left - (a.lat + dz * t)) <= reach) return true
              }
            }
            return false
          }
        : undefined
      const clearRoad = id === 'r2-lansdowne'
        ? (() => {
            const origin = portlandGeometry.position('west', site.d)
            const c = Math.cos(AZIMUTH), s = Math.sin(AZIMUTH)
            return (lx: number, lz: number) => pointInPikeRamp(origin.x + lx * c + lz * s, origin.z - lx * s + lz * c, 1.0)
          })()
        : undefined
      const landAt = site.leg === 'west' ? (along: number, left: number) => westLand(site.d - along, -left) ?? -Infinity : undefined
      return stationSteps(id, layout, rows, first, SOUTH_S - site.d, frontage, groundAt, inUnderpass, clearRoad, landAt)
    })()
    let step = steps.next()
    for (let until = performance.now() + BUILD_SLICE_MS; !step.done; step = steps.next()) {
      if (performance.now() < until) continue
      await new Promise(resolve => setTimeout(resolve, 12))
      until = performance.now() + BUILD_SLICE_MS
    }
    if ('beams' in layout) return { root: step.value, corridor: (await import('./westGround.json')).default }
    return { root: step.value, layout, decks: step.value.userData.decks, tracks: layout.tracks }
  }
  const url = models[`./stationModels/${id}.hero.glb`]
  if (!url) throw new Error(`Missing station model for ${id}`)
  const root = await loadModel(url)
  // The viaduct sits over the same road plan, which owns the full deck footprint.
  if (id === 'r2-allston-viaduct') return { root }
  const tracks = (await modelTracks[`./stationModels/${id}.tracks.json`]?.()) ?? []
  const { rows, first } = stationRail(site, MODEL_REACH_M), { addSideTracks } = await import('./stationPlan')
  for (const _ of addSideTracks(root, id, tracks, rows, first, SOUTH_S - site.d)) void _
  return { root, tracks, heroModel: true }
}

function finalize(site: Site, prepared: Prepared, spline: WorldSpline): Partial<Footprints> {
  if (prepared.layout) return planFootprints(site, prepared.layout, prepared.decks ?? [], spline)
  if (prepared.heroModel && site.pack !== 'r2-allston-viaduct') return modelFootprints(site, prepared.root, spline)
  return {}
}

function release(root: Group, sharedMaterials: boolean): void {
  root.removeFromParent()
  root.traverse(object => {
    if (!(object instanceof Mesh)) return
    if (object instanceof InstancedMesh) { object.dispose(); return }
    object.geometry.dispose()
    if (!sharedMaterials || object.userData.ownsMaterial) for (const material of [object.material].flat()) if (!material.userData.shared) material.dispose()
  })
}

type Route = NonNullable<WorldSpline['portland']>
function within(site: Site, route: Route, loadM: number, forkM: number): boolean {
  if (route.atPortlandFork) {
    if (site.leg !== 'north') return false
    if (Boolean(site.coast) === route.coast) return Math.abs(route.distance - site.d) <= loadM
    // See into the other arm from the shared stretch, without loading
    // every street of the other town that happens to share a chainage.
    return Math.abs(route.distance - portlandGeometry.junction) + Math.abs(site.d - portlandGeometry.junction) <= loadM
  }
  if (site.coast) return false
  const past = portlandGeometry.toe - site.d
  if (site.at && route.leg === 'north') return Math.abs(route.distance - portlandGeometry.toe) + Math.abs(past) <= forkM
  if (past < 0) return Math.abs(route.distance - site.d) <= loadM
  if (past > FORK_SITE_M) return site.leg === route.leg && Math.abs(route.distance - site.d) <= loadM
  return (site.leg === route.leg ? Math.abs(route.distance - site.d) : Math.abs(route.distance - portlandGeometry.toe) + past) <= forkM
}
const siteAnchor = (site: Site, route: Route, spline: WorldSpline) => {
  const { pos } = route.onLeg(armOf(site), () => spline.sampleLocal(SOUTH_S - site.d))
  if (!site.at) return pos
  const [x, z] = site.at
  return spline.fromSurvey(x, z, pos)
}

const basin = northFeatures[161]
const basinCentre = basin.water!.reduce(([x, z], p, _, ring) =>
  [x + p[0] / ring.length, z + p[1] / ring.length], [0, 0])

/** The first Charles basin sheet duplicates the Boston kit at the same datum.
 * Keep it as a fallback while the kit streams, without dropping its tree mask. */
function placeSite(root: Group, site: Site, route: Route, spline: WorldSpline): void {
  root.position.copy(siteAnchor(site, route, spline))
  if (site.feature === basin) {
    const [x, z] = basinCentre
    const c = Math.cos(root.rotation.y), s = Math.sin(root.rotation.y)
    root.visible = !insideStationKitWater(
      root.position.x + spline.originOffset.x + x * c + z * s,
      root.position.z + spline.originOffset.z + z * c - x * s
    )
  }
}

export class PortlandStationScenes {
  private readonly slots = new Map<string, Slot>()
  private readonly preloaded = new Map<string, PreloadEntry>()
  private readonly retryAt = new Map<string, number>()
  private route: Route | null = null
  private corridor: Slot[] = []
  private clear: Slot[] = []
  private lines = ''

  /** True once a branch station scene (`StationHero_<id>`) is mounted in the scene graph. */
  isStationReady(id: string): boolean {
    return Boolean(this.slots.get(id)?.root)
  }

  private startPreload(site: Site): void {
    const id = site.pack
    if (!id || this.preloaded.has(id) || (this.retryAt.get(id) ?? 0) > performance.now()) return
    const entry: PreloadEntry = { site, promise: prepare(site) }
    this.preloaded.set(id, entry)
    entry.promise.then((prepared) => {
      if (entry.cancelled || this.preloaded.get(id) !== entry) {
        if (entry.cancelled) release(prepared.root, false)
        return
      }
      entry.prepared = prepared
      this.retryAt.delete(id)
    }).catch((error) => {
      if (this.preloaded.get(id) !== entry) return
      this.preloaded.delete(id)
      this.retryAt.set(id, performance.now() + 15_000)
      console.error(`Could not preload Portland route station ${id}`, error)
    })
  }

  private mountPrepared(id: string, slot: Slot, prepared: Prepared, parent: Group, spline: WorldSpline, route: Route, bind: Bind): void {
    const { root, tracks, corridor } = prepared
    const { footprints, ground } = finalize(slot.site, prepared, spline)
    root.name = `StationHero_${id}`
    root.rotation.y = modelTurn(spline)
    placeSite(root, slot.site, route, spline)
    slot.unbind = bind(id, root)
    slot.root = root
    parent.add(root)
    slot.footprints = footprints
    slot.ground = ground
    setLineJoins(`stop:${id}`, root.userData.joins ?? null)
    if (tracks) setTrackClearance(`stop:${id}`, route.onLeg(armOf(slot.site), () => spline.sampleWorldPosition(SOUTH_S - slot.site.d)), tracks.map((flat) => inWorldAxes(flat, modelTurn(spline))))
    // The cut does not move when a neighbouring tile leaves view. Publish
    // its outlines once so crossing a tile edge never replants the forest.
    if (corridor && !this.corridor.length) {
      this.corridor = westCorridor.filter(site => corridor[site.pack]).map(site => {
        const { add, ...prints } = clearings(site, spline)
        for (const ring of corridor[site.pack]) add(ring, true)
        return { site, ...prints }
      })
      this.clearTrees(route)
    } else if (footprints) this.clearTrees(route)
    this.retryAt.delete(id)
  }

  private dropPreload(id: string, entry: PreloadEntry): void {
    this.preloaded.delete(id)
    entry.cancelled = true
    if (entry.prepared) release(entry.prepared.root, false)
  }

  update(parent: Group, spline: WorldSpline, bind: Bind | null, trainS?: number): void {
    const route = spline.portland
    if (this.corridor.length && route !== this.route) {
      this.corridor = []
      this.clearTrees(route)
    }
    // Road and water footprints remain fixed as their meshes enter and leave view.
    // Both legs at Allston run beside the Charles.
    // Publishing each one separately rebuilt the entire station grass ring.
    const lines = !route ? '' : route.atPortlandFork ? 'coast' : 'north'
    if (lines && (lines !== this.lines || route !== this.route)) {
      // Release any previously registered water clearings before rebuilding.
      for (const slot of this.clear) {
        if (slot.site.feature?.water && slot.footprints) {
          setLegTreeWater(SOUTH_S - slot.site.d, slot.footprints, false)
        }
      }
      this.clear = works.flatMap(site => {
        const { width, angle, water } = site.feature as LineFeature
        if (!(width || water) || (site.coast && lines === 'north')) return []
        const { add, ...prints } = clearings(site, spline)
        if (water) {
          add(water.flat(), true)
          // Register directly into ForestLodSystem's unconditional inRiver() water mask (B28).
          setLegTreeWater(SOUTH_S - site.d, prints.footprints, true)
        }
        else {
          const at = crossingPoint(angle!), half = width! / 2
          add([...at(-24, half), ...at(24, half), ...at(24, -half), ...at(-24, -half)], true)
        }
        return [{ site, ...prints }]
      })
      this.clearTrees(route)
    } else if (!lines && this.clear.length) {
      for (const slot of this.clear) {
        if (slot.site.feature?.water && slot.footprints) {
          setLegTreeWater(SOUTH_S - slot.site.d, slot.footprints, false)
        }
      }
      this.clear = []
      this.clearTrees(route)
    }
    this.lines = lines
    for (const [id, slot] of this.slots) {
      if (!route || !within(slot.site, route, KEEP_DISTANCE_M, FORK_KEEP_M)) {
        this.remove(id, slot)
      } else if (slot.root) {
        placeSite(slot.root, slot.site, route, spline)
      }
    }
    if (!route) {
      if (bind && trainS !== undefined && Number.isFinite(trainS)) {
        for (const handoff of BRANCH_HANDOFFS) {
          if (Math.abs(trainS - handoff.stopS) <= LOAD_DISTANCE_M) this.startPreload(handoff.site)
        }
        for (const [id, entry] of this.preloaded) {
          const handoff = BRANCH_HANDOFF_BY_PACK_ID.get(id)
          if (!handoff || Math.abs(trainS - handoff.stopS) > KEEP_DISTANCE_M) this.dropPreload(id, entry)
        }
      }
      return
    }
    for (const [id, entry] of this.preloaded) {
      if (!within(entry.site, route, KEEP_DISTANCE_M, FORK_KEEP_M)) this.dropPreload(id, entry)
    }
    if (!bind) return
    for (const site of scenery) {
      const id = site.pack
      if (!id || !within(site, route, LOAD_DISTANCE_M, FORK_LOAD_M) ||
          this.slots.has(id) || (this.retryAt.get(id) ?? 0) > performance.now()) continue
      const slot: Slot = { site }
      this.slots.set(id, slot)
      const preloaded = this.preloaded.get(id)
      if (preloaded?.prepared) {
        this.preloaded.delete(id)
        this.mountPrepared(id, slot, preloaded.prepared, parent, spline, route, bind)
        continue
      }
      const promise = preloaded ? preloaded.promise : prepare(site)
      if (preloaded) this.preloaded.delete(id)
      void promise.then((prepared) => {
        if (this.slots.get(id) !== slot || spline.portland !== route || !within(site, route, KEEP_DISTANCE_M, FORK_KEEP_M)) {
          release(prepared.root, false)
          if (this.slots.get(id) === slot) this.slots.delete(id)
          return
        }
        this.mountPrepared(id, slot, prepared, parent, spline, route, bind)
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
    setLineJoins(`stop:${id}`, null)
    // The viaduct retains its own vertex-colour material after binding.
    if (slot.root) release(slot.root, id !== 'r2-allston-viaduct')
    if (slot.footprints) this.clearTrees(this.route)
  }

  private clearTrees(route: Route | null): void {
    this.route = route
    const near = [...this.corridor, ...this.clear, ...this.slots.values()].filter(slot => slot.footprints)
    // A station and the roads on either side can occupy the same tree block.
    const at = (key: 'footprints' | 'ground') => (from: number, to: number) => {
      const hits = near.filter(({ site }) => {
        // On the north arm, decreasing distance can put a tree block far
        // from the west tile's chainage while still directly under its deck.
        if (site.at) return from <= SOUTH_S - portlandGeometry.toe + FORK_KEEP_M && to >= SOUTH_S - portlandGeometry.toe - FORK_KEEP_M
        const margin = site.feature?.water ? 1000 : 400
        return (armOf(site) === route?.leg || (site.feature?.water && !site.coast)) && SOUTH_S - site.d > from - margin && SOUTH_S - site.d < to + margin
      })
        .map(slot => slot[key]!)
      if (hits.length < 2) return hits[0] ?? null
      return {
        near: (x: number, z: number, m: number) => hits.some(outline => outline.near(x, z, m)),
        cover: (x: number, z: number) => Math.max(...hits.map(outline => outline.cover(x, z)))
      }
    }
    setLegHouses(near.length ? at('footprints') : null, near.length ? at('ground') : null, 'stops')
  }

  dispose(): void {
    for (const [id, entry] of this.preloaded) this.dropPreload(id, entry)
    for (const [id, slot] of this.slots) this.remove(id, slot)
    if (this.corridor.length || this.clear.length) {
      for (const slot of this.clear) {
        if (slot.site.feature?.water && slot.footprints) {
          setLegTreeWater(SOUTH_S - slot.site.d, slot.footprints, false)
        }
      }
      this.corridor = []
      this.clear = []
      this.clearTrees(null)
    }
    this.retryAt.clear()
  }
}
