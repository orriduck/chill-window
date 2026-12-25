// Dedicated per-leg Lake Shore / Erie Corridor landmarks (Erie <-> Buffalo-Depew).
// Built via Blender 5.3 + Meshopt (`node tools/asset-studio/build-leg-landmarks.mjs --leg erie-buffalo`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`).
import type { LegLandmark } from '../../../world/measuredLine'
import buffaloRiverBasculeUrl from './landmarks/buffalo-river-bascule-bridge.glb?url'
import cattaraugusCreekBridgeUrl from './landmarks/cattaraugus-creek-bridge-irving.glb?url'
import lakeShoreMuseumUrl from './landmarks/lake-shore-railway-museum-northeast.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'lake-shore-railway-museum-northeast',
    pastM: 22420,
    lateralM: -22,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 46,
    excludeSideHalfM: 12,
    url: lakeShoreMuseumUrl
  },
  {
    id: 'cattaraugus-creek-bridge-irving',
    pastM: 94262,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 78,
    excludeSideHalfM: 14,
    url: cattaraugusCreekBridgeUrl
  },
  {
    id: 'buffalo-river-bascule-bridge',
    pastM: 136748,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 66,
    excludeSideHalfM: 14,
    url: buffaloRiverBasculeUrl
  }
]
