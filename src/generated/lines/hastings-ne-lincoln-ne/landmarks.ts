// Dedicated per-leg California Zephyr / BNSF Hastings Subdivision landmarks (Hastings <-> Lincoln).
// Built via Blender 5.3 + Meshopt (`hastings_ne_lincoln_ne_landmarks.py`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`).
import type { LegLandmark } from '../../../world/measuredLine'
import bigBlueCreteUrl from './landmarks/big-blue-river-crete-bridge.glb?url'
import saltCreekLincolnUrl from './landmarks/salt-creek-lincoln-bridge.glb?url'
import schoolCreekSuttonUrl from './landmarks/school-creek-sutton-bridge.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'school-creek-sutton-bridge',
    pastM: 44329,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 32,
    excludeSideHalfM: 16,
    url: schoolCreekSuttonUrl
  },
  {
    id: 'big-blue-river-crete-bridge',
    pastM: 121714,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 64,
    excludeSideHalfM: 18,
    url: bigBlueCreteUrl
  },
  {
    id: 'salt-creek-lincoln-bridge',
    pastM: 153126,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 54,
    excludeSideHalfM: 18,
    url: saltCreekLincolnUrl
  }
]
