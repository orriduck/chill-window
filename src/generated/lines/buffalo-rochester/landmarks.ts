// Dedicated per-leg Empire Corridor landmarks (Buffalo-Depew <-> Rochester).
// Built via Blender 5.3 + Meshopt (`node tools/asset-studio/build-leg-landmarks.mjs --leg buffalo-rochester`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`).
import type { LegLandmark } from '../../../world/measuredLine'
import geneseeRiverHighFallsUrl from './landmarks/genesee-river-high-falls-bridge.glb?url'
import erieCanalBridgeChiliUrl from './landmarks/erie-canal-bridge-chili.glb?url'
import tonawandaCreekBridgeUrl from './landmarks/tonawanda-creek-bridge-batavia.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'tonawanda-creek-bridge-batavia',
    pastM: 45744,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 34,
    excludeSideHalfM: 12,
    url: tonawandaCreekBridgeUrl
  },
  {
    id: 'erie-canal-bridge-chili',
    pastM: 92420,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 32,
    excludeSideHalfM: 14,
    url: erieCanalBridgeChiliUrl
  },
  {
    id: 'genesee-river-high-falls-bridge',
    pastM: 97412.5, // Centre the 186 m deck over both channels.
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 96,
    excludeSideHalfM: 14,
    url: geneseeRiverHighFallsUrl
  }
]
