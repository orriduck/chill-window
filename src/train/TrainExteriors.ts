import * as THREE from 'three/webgpu'
import { abs, color, float, mix, positionGeometry, smoothstep, texture, uniform } from 'three/tsl'
import type { AssetRegistry } from '../core/Assets'
import type { TrainModelSpec, TrainModelId } from '../rolling-stock/TrainModelSpec'
import {
  extractInstancedCab,
  extractInstancedCoachExteriorPools,
  type InstancedCoachExteriorPart
} from './CarriageBuilder'
import { TrainMaterialPalette } from './TrainMaterials'

export type TrainCarPart = 'lead' | 'coach' | 'rear'
export type TrainExterior = Readonly<Record<TrainCarPart, readonly InstancedCoachExteriorPart[]>>

const PAINT_MAPS = ['bodySlate', 'bodySlateDark', 'bodyIvory', 'swissRed', 'brass', 'darkSteel', 'wheelSteel'] as const

/** Another operator's colours on the Giruno shell: paint bands by height above the rail. */
function paintBands(palette: TrainMaterialPalette): void {
  const { bodyHex, paintBands: bands } = palette.spec.exteriorLivery
  if (!bands) return
  const y = positionGeometry.y
  const edge = float(0.006)
  const lower = color(bands.lowerHex)
  let paint = mix(lower, color(bodyHex), smoothstep(float(bands.splitHeightM).sub(edge), float(bands.splitHeightM).add(edge), y))
  const half = float(bands.stripeWidthM / 2)
  const off = abs(y.sub(bands.stripeCenterM))
  paint = mix(color(bands.stripeHex), paint, smoothstep(half.sub(edge), half.add(edge), off))
  for (const mat of [palette.bodySlate, palette.swissRed, palette.swissWhite]) {
    mat.colorNode = mat.map ? paint.mul(texture(mat.map).rgb) : paint
  }
}

/**
 * The outside of every train type, built from the one model set the player rides (`assetPack`).
 * Passing, parked and yard trains all draw these parts.
 */
export class TrainExteriors {
  private readonly built = new Map<TrainModelId, TrainExterior>()
  private readonly building = new Map<TrainModelId, Generator<void, TrainExterior>>()
  private readonly palettes: TrainMaterialPalette[] = []

  constructor(
    private readonly base: TrainMaterialPalette,
    private readonly assets: AssetRegistry | null | undefined
  ) {}

  public get(spec: TrainModelSpec): TrainExterior | null {
    if (!this.hasModels(spec)) return null
    let exterior = this.buildStep(spec)
    while (!exterior) exterior = this.buildStep(spec)
    return exterior
  }

  /** Builds one kind of car per call, so a frame of the ride can carry it. Null until all are there. */
  public prepare(spec: TrainModelSpec): TrainExterior | null {
    return this.hasModels(spec) ? this.buildStep(spec) : null
  }

  private hasModels(spec: TrainModelSpec): boolean {
    const { locomotiveModel, saloonModel } = spec.assetPack
    return [locomotiveModel, saloonModel, 'coach-lounge' as const].every((key) => this.assets?.hasModel(key))
  }

  private buildStep(spec: TrainModelSpec): TrainExterior | null {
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

  private *build(spec: TrainModelSpec, assets: AssetRegistry): Generator<void, TrainExterior> {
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
    paintBands(palette)
    this.palettes.push(palette)
    yield
    const { common, lod0 } = extractInstancedCoachExteriorPools(palette, assets)
    yield
    const lead = extractInstancedCab(palette, assets, 'lead')
    yield
    return { lead, coach: [...common, ...lod0], rear: extractInstancedCab(palette, assets, 'rear') }
  }

  /** A standing train shows red lamps at both ends. */
  public getParked(spec: TrainModelSpec): TrainExterior | null {
    const moving = this.get(spec)
    if (!moving) return null
    const red = new Map<THREE.Material, THREE.Material>()
    for (const p of this.palettes) red.set(p.headlampLens, p.tailLampLens).set(p.headlampTopBar, p.rearTopBar)
    return { ...moving, lead: moving.lead.map((part) => ({ ...part, material: red.get(part.material) ?? part.material })) }
  }

  public dispose(): void {
    const materials = new Set<THREE.Material>()
    for (const exterior of this.built.values()) {
      for (const part of [...exterior.lead, ...exterior.coach, ...exterior.rear]) {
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
  return parts.map((part, i) => {
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, count)
    mesh.name = `${name}_${i}`
    mesh.userData.sharedAssetGeom = true
    mesh.receiveShadow = part.receiveShadow
    return mesh
  })
}
