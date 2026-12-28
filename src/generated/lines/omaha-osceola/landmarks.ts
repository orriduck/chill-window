// Dedicated per-leg California Zephyr / BNSF Omaha & Creston Subdivision landmarks (Omaha <-> Osceola).
// Built via Blender 5.3 + Meshopt (`omaha_osceola_landmarks.py`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`).
import type { LegLandmark } from '../../../world/measuredLine'
import eastNishnabotnaUrl from './landmarks/east-nishnabotna-river-bridge.glb?url'
import platteRiverUrl from './landmarks/platte-river-rail-bridge.glb?url'
import plattsmouthHighwayUrl from './landmarks/plattsmouth-highway-bridge.glb?url'
import plattsmouthMissouriUrl from './landmarks/plattsmouth-missouri-river-bridge.glb?url'
import westNodawayUrl from './landmarks/west-nodaway-river-bridge.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'platte-river-rail-bridge',
    pastM: 25747,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 230,
    excludeSideHalfM: 20,
    url: platteRiverUrl
  },
  {
    id: 'plattsmouth-missouri-river-bridge',
    pastM: 35440,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 154,
    bridgeDeckHalfM: 148,
    excludeSideHalfM: 22,
    url: plattsmouthMissouriUrl
  },
  {
    id: 'plattsmouth-highway-bridge',
    pastM: 35467,
    lateralM: 77.2,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 224,
    excludeSideHalfM: 12,
    url: plattsmouthHighwayUrl
  },
  {
    id: 'east-nishnabotna-river-bridge',
    pastM: 93150,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 78,
    excludeSideHalfM: 16,
    url: eastNishnabotnaUrl
  },
  {
    id: 'west-nodaway-river-bridge',
    pastM: 116755,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 68,
    excludeSideHalfM: 16,
    url: westNodawayUrl
  }
]
