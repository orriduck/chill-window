import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import type { AssetRegistry, ModelKey } from '../core/Assets'
import type { TrainModelSpec, FleetModelId } from '../rolling-stock/TrainModelSpec'
import {
  extractInstancedCab,
  extractInstancedCoachExteriorPools,
  type InstancedCoachExteriorPart
} from './CarriageBuilder'
import { TrainMaterialPalette } from './TrainMaterials'

export type TrainCarPart = 'lead' | 'coach' | 'rear'
export type TrainExterior = Readonly<Record<TrainCarPart, readonly InstancedCoachExteriorPart[]>>
type MovingExterior = TrainExterior & { readonly collectors: readonly InstancedCoachExteriorPart[] }

const PAINT_MAPS = ['bodyIvory', 'brass', 'darkSteel', 'wheelSteel'] as const

const outsideKeys = ({ assetPack }: TrainModelSpec): ModelKey[] => [assetPack.locomotiveModel, assetPack.saloonModel, 'coach-lounge']

/**
 * The outside of every train type, built from the one model set the player rides (`assetPack`).
 * Passing, parked and yard trains all draw these parts.
 */
export class TrainExteriors {
  private readonly built = new Map<FleetModelId, MovingExterior>()
  private readonly building = new Map<FleetModelId, Generator<void, MovingExterior>>()
  private readonly requests = new Map<FleetModelId, Promise<boolean>>()
  private readonly palettes: TrainMaterialPalette[] = []

  constructor(
    private readonly base: TrainMaterialPalette,
    private readonly assets: AssetRegistry | null | undefined
  ) {}

  public get(spec: TrainModelSpec): MovingExterior | null {
    if (!this.hasModels(spec)) return null
    let exterior = this.buildStep(spec)
    while (!exterior) exterior = this.buildStep(spec)
    return exterior
  }

  /** Builds one kind of car per call, so a frame of the ride can carry it. Null until all are there. */
  public prepare(spec: TrainModelSpec): MovingExterior | null {
    if (this.hasModels(spec)) return this.buildStep(spec)
    void this.load(spec)
    return null
  }

  /** Loads the models of a type once. The passing, parked and yard trains of that type wait for it. */
  public load(spec: TrainModelSpec): Promise<boolean> {
    let request = this.requests.get(spec.id)
    if (!request) this.requests.set(spec.id, (request = this.assets?.loadModels(outsideKeys(spec)) ?? Promise.resolve(false)))
    return request
  }

  public hasModels(spec: TrainModelSpec): boolean {
    return this.assets?.hasModels(outsideKeys(spec)) ?? false
  }

  private buildStep(spec: TrainModelSpec): MovingExterior | null {
    const known = this.built.get(spec.id)
    if (known) return known
    let job = this.building.get(spec.id)
    if (!job) this.building.set(spec.id, (job = this.build(spec, this.assets!)))
    const step = job.next()
    if (!step.done) return null
    this.building.delete(spec.id)
    this.built.set(spec.id, step.value)
    return step.value
  }

  private *build(spec: TrainModelSpec, assets: AssetRegistry): Generator<void, MovingExterior> {
    const palette = new TrainMaterialPalette(spec.id, {
      ...this.base.shared,
      uConsistReversed: uniform(0),
      uIsInteriorView: uniform(0)
    })
    for (const key of PAINT_MAPS) {
      palette[key].map = this.base[key].map
      palette[key].normalMap = this.base[key].normalMap
      palette[key].roughnessMap = this.base[key].roughnessMap
    }
    this.palettes.push(palette)
    yield
    const { common, lod0, collectors } = extractInstancedCoachExteriorPools(palette, assets)
    yield
    const lead = extractInstancedCab(palette, assets, 'lead')
    yield
    return { lead, collectors, coach: [...common, ...lod0], rear: extractInstancedCab(palette, assets, 'rear') }
  }

  /** A standing train shows red lamps at both ends. */
  public getParked(spec: TrainModelSpec): TrainExterior | null {
    const moving = this.get(spec)
    if (!moving) return null
    const red = new Map<THREE.Material, THREE.Material>()
    for (const p of this.palettes) red.set(p.headlampLens, p.tailLampLens).set(p.headlampTopBar, p.rearTopBar).set(p.tailOnlyLead, p.tailOnlyRear)
    return { ...moving, lead: moving.lead.map((part) => ({ ...part, material: red.get(part.material) ?? part.material })) }
  }

  public dispose(): void {
    const materials = new Set<THREE.Material>()
    for (const exterior of this.built.values()) {
      for (const part of [...exterior.lead, ...exterior.coach, ...exterior.collectors, ...exterior.rear]) {
        part.geometry.dispose()
        materials.add(part.material)
      }
    }
    for (const mat of materials) mat.dispose()
    this.built.clear()
  }
}

/** One instanced mesh per part. The geometry and materials belong to `TrainExteriors`. */
export function instanceCarParts(
  parts: readonly InstancedCoachExteriorPart[],
  count: number,
  name: string
): THREE.InstancedMesh[] {
  return parts
    .filter((part) => !part.shadowOnlyLayer)
    .map((part, i) => {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, count)
      mesh.name = `${name}_${i}`
      mesh.userData.sharedAssetGeom = true
      mesh.receiveShadow = part.receiveShadow
      return mesh
    })
}
