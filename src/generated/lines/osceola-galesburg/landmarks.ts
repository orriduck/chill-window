// Dedicated per-leg California Zephyr / BNSF Ottumwa Subdivision landmarks (Osceola <-> Galesburg).
// Built via Blender 5.3 + Meshopt (`osceola_galesburg_landmarks.py`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`).
import type { LegLandmark } from '../../../world/measuredLine'
import burlingtonLiftUrl from './landmarks/burlington-mississippi-lift-bridge.glb?url'
import desMoinesViaductUrl from './landmarks/des-moines-river-viaduct.glb?url'
import skunkRiverUrl from './landmarks/skunk-river-bridge.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'des-moines-river-viaduct',
    pastM: 121546,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 82,
    bridgeDeckHalfM: 77,
    excludeSideHalfM: 16,
    url: desMoinesViaductUrl
  },
  {
    id: 'skunk-river-bridge',
    pastM: 193736,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 74,
    bridgeDeckHalfM: 68,
    excludeSideHalfM: 16,
    url: skunkRiverUrl
  },
  {
    id: 'burlington-mississippi-lift-bridge',
    pastM: 249124,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 132,
    bridgeDeckHalfM: 127,
    excludeSideHalfM: 20,
    url: burlingtonLiftUrl
  }
]
