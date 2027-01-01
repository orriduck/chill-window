// Dedicated per-leg Lake Shore / Ohio Corridor landmarks (Toledo <-> Cleveland).
// Built via Blender 5.3 + Meshopt (`node tools/asset-studio/build-leg-landmarks.mjs --leg toledo-cleveland`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`).
import type { LegLandmark } from '../../../world/measuredLine'
import cuyahogaRiverIronCurtainUrl from './landmarks/cuyahoga-river-iron-curtain.glb?url'
import maumeeRiverSwingBridgeUrl from './landmarks/maumee-river-swing-bridge.glb?url'
import sanduskyBayBasculeBridgeUrl from './landmarks/sandusky-bay-bascule-bridge.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'maumee-river-swing-bridge',
    pastM: 1070.5,
    followTrack: true,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 122,
    excludeSideHalfM: 16,
    url: maumeeRiverSwingBridgeUrl
  },
  {
    id: 'sandusky-bay-bascule-bridge',
    pastM: 65764,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 116,
    excludeSideHalfM: 16,
    url: sanduskyBayBasculeBridgeUrl
  },
  {
    id: 'cuyahoga-river-iron-curtain',
    pastM: 170784,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 64,
    excludeSideHalfM: 18,
    url: cuyahogaRiverIronCurtainUrl
  }
]
