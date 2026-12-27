// Dedicated per-leg Maine Central Lower Road & Kennebec Valley landmarks (Brunswick <-> Waterville).
// Built via Blender 5.3 + Meshopt (`brunswick_waterville_me_landmarks.py`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`).
import type { LegLandmark } from '../../../world/measuredLine'
import androscogginUrl from './landmarks/androscoggin-river-brunswick-bridge.glb?url'
import augustaKennebecUrl from './landmarks/augusta-kennebec-rail-bridge.glb?url'
import sebasticookUrl from './landmarks/sebasticook-river-winslow-bridge.glb?url'
import ticonicKennebecUrl from './landmarks/ticonic-kennebec-waterville-bridge.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'androscoggin-river-brunswick-bridge',
    pastM: 1759,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 146,
    excludeSideHalfM: 20,
    url: androscogginUrl
  },
  {
    id: 'augusta-kennebec-rail-bridge',
    pastM: 54241,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 208,
    excludeSideHalfM: 20,
    url: augustaKennebecUrl
  },
  {
    id: 'sebasticook-river-winslow-bridge',
    pastM: 82205,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 48,
    excludeSideHalfM: 16,
    url: sebasticookUrl
  },
  {
    id: 'ticonic-kennebec-waterville-bridge',
    pastM: 83425,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 104,
    excludeSideHalfM: 20,
    url: ticonicKennebecUrl
  }
]
