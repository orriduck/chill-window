import type { StationSourceMapping } from './kitSourceMapping'

const mappings = new WeakMap<object, StationSourceMapping>()

/** Terrain grids remain in their original surveyed frame. Geometry uses the
 * forward map, while all classifications and grid samples use this inverse. */
export function setStationTerrainSourceMapping(terrain: object, mapping: StationSourceMapping): boolean {
  if(mappings.get(terrain)===mapping) return false
  mappings.set(terrain, mapping)
  return true
}

export function toSourceStationPoint(terrain: object, along: number, left: number): { along: number; left: number } {
  return mappings.get(terrain)?.toSourceAL(along, left) ?? { along, left }
}

/** Conservative refinement halo inside the local deformation. This only adds
 * sampling detail; the original source height and shoreline remain intact. */
export function sourceStationReach(terrain:object,along:number,left:number,reach:number):number {
  return mappings.has(terrain)&&Math.hypot(along,left)<2000+reach?4*reach:reach
}
