// Dedicated per-leg California Zephyr / BNSF Creston & Omaha Subdivision landmarks (Lincoln <-> Omaha).
// Built via Blender 5.3 + Meshopt (`lincoln_ne_omaha_landmarks.py`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`).
import type { LegLandmark } from '../../../world/measuredLine'
import bigPapillionUrl from './landmarks/big-papillion-creek-bridge.glb?url'
import platteAshlandUrl from './landmarks/platte-river-ashland-bridge.glb?url'
import saltCreekAshlandUrl from './landmarks/salt-creek-ashland-bridge.glb?url'
import westPapillionUrl from './landmarks/west-papillion-creek-bridge.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'salt-creek-ashland-bridge',
    pastM: 40804,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 42,
    bridgeDeckHalfM: 38,
    excludeSideHalfM: 16,
    url: saltCreekAshlandUrl
  },
  {
    id: 'platte-river-ashland-bridge',
    pastM: 43052,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 218,
    excludeSideHalfM: 20,
    url: platteAshlandUrl
  },
  {
    id: 'west-papillion-creek-bridge',
    pastM: 70055,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 46,
    bridgeDeckHalfM: 42,
    excludeSideHalfM: 16,
    url: westPapillionUrl
  },
  {
    id: 'big-papillion-creek-bridge',
    pastM: 77366,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 40,
    excludeSideHalfM: 16,
    url: bigPapillionUrl
  }
]
