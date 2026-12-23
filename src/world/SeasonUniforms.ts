import { uniform } from 'three/tsl'
import type { Season } from '../atmosphere/season'

/** The season at the train, for every ground and plant material. */
export const SEASON_UNIFORMS = {
  uDry: uniform(0),
  uDormant: uniform(0),
  uColour: uniform(0),
  uLitter: uniform(0),
  uRootLeaf: uniform(0),
  uGrainGreen: uniform(0),
  uGrainRipe: uniform(0),
  uStubble: uniform(0)
}

export function updateSeasonUniforms(season: Season): void {
  SEASON_UNIFORMS.uDry.value = season.grassDry
  SEASON_UNIFORMS.uDormant.value = season.grassDormant
  SEASON_UNIFORMS.uColour.value = season.colour
  SEASON_UNIFORMS.uLitter.value = season.litter
  SEASON_UNIFORMS.uRootLeaf.value = season.crops.rootLeaf
  SEASON_UNIFORMS.uGrainGreen.value = season.crops.grainGreen
  SEASON_UNIFORMS.uGrainRipe.value = season.crops.grainRipe
  SEASON_UNIFORMS.uStubble.value = season.crops.stubble
}
