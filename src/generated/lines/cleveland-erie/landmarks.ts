// Dedicated per-leg Lake Shore / Ohio Corridor landmarks (Cleveland <-> Erie).
// Built via Blender 5.3 + Meshopt (`node tools/asset-studio/build-leg-landmarks.mjs --leg cleveland-erie`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`).
import type { LegLandmark } from '../../../world/measuredLine'
import ashtabulaRiverArchUrl from './landmarks/ashtabula-river-arch-bridge.glb?url'
import chagrinRiverBridgeUrl from './landmarks/chagrin-river-bridge-willoughby.glb?url'
import grandRiverViaductUrl from './landmarks/grand-river-viaduct-painesville.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'chagrin-river-bridge-willoughby',
    pastM: 28906,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 42,
    excludeSideHalfM: 14,
    url: chagrinRiverBridgeUrl
  },
  {
    id: 'grand-river-viaduct-painesville',
    pastM: 46860,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 64,
    excludeSideHalfM: 14,
    url: grandRiverViaductUrl
  },
  {
    id: 'ashtabula-river-arch-bridge',
    pastM: 87008,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 46,
    excludeSideHalfM: 14,
    url: ashtabulaRiverArchUrl
  }
]
