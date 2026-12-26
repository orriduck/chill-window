// Dedicated per-leg Northeast Corridor flagship landmark (Providence <-> Boston South).
// Built via Blender 5.3 + Meshopt (`node tools/asset-studio/build-leg-landmarks.mjs --leg providence-boston`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`).
import type { LegLandmark } from '../../../world/measuredLine'
import cantonViaductUrl from './landmarks/canton-viaduct.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'canton-viaduct',
    pastM: 45347,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 118,
    excludeSideHalfM: 16,
    url: cantonViaductUrl
  }
]
