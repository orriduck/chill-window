import { portlandTownFiles } from './towns'
import { stationSceneFiles } from './StationScenes'

/** The files of the line from Boston to Brunswick. Its three legs share them. */
export function coastFiles(): Promise<unknown>[] {
  return [...portlandTownFiles(), ...stationSceneFiles()]
}
