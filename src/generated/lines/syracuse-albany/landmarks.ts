// Dedicated per-leg landmark GLBs for Syracuse <-> Albany-Rensselaer (Leg asset class).
// Built via tools/asset-studio/build-leg-landmarks.mjs --leg syracuse-albany from tools/asset-studio/blender/landmarks/syracuse_albany_landmarks.py.
import type { LegLandmark } from '../../../world/measuredLine'
import livingstonBridgeUrl from './landmarks/livingston-avenue-bridge.glb?url'
import lockE10DamUrl from './landmarks/lock-e10-cranesville-dam.glb?url'
import mohawkBridgeUrl from './landmarks/mohawk-river-bridge-schenectady.glb?url'
import uticaStationUrl from './landmarks/utica-union-station.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'utica-union-station',
    pastM: 86861,
    lateralM: 45,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 44,
    excludeSideHalfM: 22,
    url: uticaStationUrl
  },
  {
    id: 'lock-e10-cranesville-dam',
    pastM: 190894,
    lateralM: 76,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 42,
    excludeSideHalfM: 88,
    url: lockE10DamUrl
  },
  {
    id: 'mohawk-river-bridge-schenectady',
    pastM: 210726,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 112,
    excludeSideHalfM: 12,
    url: mohawkBridgeUrl
  },
  {
    id: 'livingston-avenue-bridge',
    pastM: 238575,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 142,
    excludeSideHalfM: 12,
    url: livingstonBridgeUrl
  }
]
