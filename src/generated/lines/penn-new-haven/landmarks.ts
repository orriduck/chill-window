// Dedicated per-leg Northeast Corridor flagship landmarks (New York Penn <-> New Haven).
// Built via Blender 5.3 + Meshopt (`node tools/asset-studio/build-leg-landmarks.mjs --leg penn-new-haven`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`).
import type { LegLandmark } from '../../../world/measuredLine'
import devonHousatonicBridgeUrl from './landmarks/devon-housatonic-bridge.glb?url'
import hellGateBridgeUrl from './landmarks/hell-gate-bridge.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'hell-gate-bridge',
    pastM: 11563,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 235,
    excludeSideHalfM: 24,
    url: hellGateBridgeUrl
  },
  {
    id: 'devon-housatonic-bridge',
    pastM: 101826,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 170,
    excludeSideHalfM: 18,
    url: devonHousatonicBridgeUrl
  }
]
