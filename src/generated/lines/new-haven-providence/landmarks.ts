// Dedicated per-leg Northeast Corridor flagship landmarks (New Haven <-> Providence).
// Built via Blender 5.3 + Meshopt (`node tools/asset-studio/build-leg-landmarks.mjs --leg new-haven-providence`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`).
import type { LegLandmark } from '../../../world/measuredLine'
import connecticutRiverBridgeUrl from './landmarks/connecticut-river-bridge.glb?url'
import thamesRiverBridgeUrl from './landmarks/thames-river-bridge.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'connecticut-river-bridge',
    pastM: 55856,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 248,
    excludeSideHalfM: 18,
    url: connecticutRiverBridgeUrl
  },
  {
    id: 'thames-river-bridge',
    pastM: 83521,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 220,
    excludeSideHalfM: 20,
    url: thamesRiverBridgeUrl
  }
]
