import type { ConcentricTerrainStats } from '../world/ConcentricTerrainSystem'
import type { ForestLodStats, GroundContactAudit } from '../world/ForestLodSystem'
import type { RenderedTerrainSample, WorldSurfaceSample } from '../world/UnifiedWorldSurface'

export interface TerrainLayerDescriptor {
  readonly layerNumber: 4
  readonly id: 'terrain'
  readonly name: 'Terrain & Vegetation Foundation'
  readonly rings: readonly ['Ring 0 Corridor (±220 m)', 'Ring 1 Mid (±1,600 m)', 'Ring 2 Far (±5,200 m)']
  readonly hardInvariants: readonly ['floatingTreeCount === 0', 'outOfTerrainBoundsTrees === 0']
}

export const TERRAIN_LAYER_META: TerrainLayerDescriptor = {
  layerNumber: 4,
  id: 'terrain',
  name: 'Terrain & Vegetation Foundation',
  rings: ['Ring 0 Corridor (±220 m)', 'Ring 1 Mid (±1,600 m)', 'Ring 2 Far (±5,200 m)'],
  hardInvariants: ['floatingTreeCount === 0', 'outOfTerrainBoundsTrees === 0']
}

export interface TerrainLayerContract {
  sampleTerrainHeight(wx: number, wz: number): number
  sampleWorldSurface(wx: number, wz: number): WorldSurfaceSample
  sampleRenderedSurface(wx: number, wz: number): RenderedTerrainSample
  getConcentricTerrainStats(): ConcentricTerrainStats
  getForestStats(): ForestLodStats
  auditGroundContact(): GroundContactAudit
}

export function isGroundContactInvariantSatisfied(audit: GroundContactAudit): boolean {
  return audit.floatingTreeCount === 0 && audit.outOfTerrainBoundsTrees === 0
}
