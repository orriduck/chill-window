// Dedicated per-leg California Zephyr / BNSF Mendota & Chicago Sub landmarks (Galesburg <-> Chicago Union).
// Built via Blender 5.3 + Meshopt (`galesburg_chicago_union_landmarks.py`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`).
import type { LegLandmark } from '../../../world/measuredLine'
import bigBureauCreekUrl from './landmarks/big-bureau-creek-viaduct.glb?url'
import desPlainesRiverUrl from './landmarks/des-plaines-river-bridge.glb?url'
import foxRiverAuroraUrl from './landmarks/fox-river-aurora-bridge.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'big-bureau-creek-viaduct',
    pastM: 89892,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 64,
    excludeSideHalfM: 14,
    url: bigBureauCreekUrl
  },
  {
    id: 'fox-river-aurora-bridge',
    pastM: 199894,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 44,
    excludeSideHalfM: 16,
    url: foxRiverAuroraUrl
  },
  {
    id: 'des-plaines-river-bridge',
    pastM: 242880,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 50,
    excludeSideHalfM: 14,
    url: desPlainesRiverUrl
  }
]
