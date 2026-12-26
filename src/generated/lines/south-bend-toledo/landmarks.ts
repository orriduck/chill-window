// Dedicated per-leg Lake Shore / NS Chicago Line landmarks (South Bend <-> Toledo).
// Built via Blender 5.3 + Meshopt (`south_bend_toledo_landmarks.py`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`).
import type { LegLandmark } from '../../../world/measuredLine'
import elkhartRiverBridgeUrl from './landmarks/elkhart-river-bridge-elkhart.glb?url'
import stJosephRiverBridgeUrl from './landmarks/st-joseph-river-bridge-south-bend.glb?url'
import tiffinRiverBridgeUrl from './landmarks/tiffin-river-bridge-stryker.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'st-joseph-river-bridge-south-bend',
    pastM: 3932,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 80,
    excludeSideHalfM: 14,
    url: stJosephRiverBridgeUrl
  },
  {
    id: 'elkhart-river-bridge-elkhart',
    pastM: 13042,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 52,
    excludeSideHalfM: 14,
    url: elkhartRiverBridgeUrl
  },
  {
    id: 'tiffin-river-bridge-stryker',
    pastM: 165404,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 36,
    excludeSideHalfM: 14,
    url: tiffinRiverBridgeUrl
  }
]
