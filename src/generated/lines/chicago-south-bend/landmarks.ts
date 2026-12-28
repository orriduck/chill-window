// Dedicated per-leg Lake Shore / NS Chicago Line landmarks (Chicago Union <-> South Bend).
// Built via Blender 5.3 + Meshopt (`chicago_south_bend_landmarks.py`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`).
import type { LegLandmark } from '../../../world/measuredLine'
import calumetRiverLiftUrl from './landmarks/calumet-river-lift-bridge.glb?url'
import englewoodViaductUrl from './landmarks/englewood-corridor-viaduct.glb?url'
import southBranchChicagoRiverUrl from './landmarks/south-branch-chicago-river-bridge.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'south-branch-chicago-river-bridge',
    pastM: 2529,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 46,
    excludeSideHalfM: 16,
    url: southBranchChicagoRiverUrl
  },
  {
    id: 'englewood-corridor-viaduct',
    pastM: 10950,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 102,
    excludeSideHalfM: 14,
    url: englewoodViaductUrl
  },
  {
    id: 'calumet-river-lift-bridge',
    pastM: 20968,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 56,
    bridgeDeckHalfM: 52,
    excludeSideHalfM: 16,
    url: calumetRiverLiftUrl
  }
]
