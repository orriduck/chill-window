// Dedicated per-leg landmark GLBs for Poughkeepsie <-> New York Penn (Leg asset class).
// Built via tools/asset-studio/build-leg-landmarks.mjs from tools/asset-studio/blender/landmarks/hudson_landmarks.py.
import type { LegLandmark } from '../../../world/measuredLine'
import bannermanCastleUrl from './landmarks/bannerman-castle.glb?url'
import bearMountainBridgeUrl from './landmarks/bear-mountain-bridge.glb?url'
import diaBeaconUrl from './landmarks/dia-beacon.glb?url'
import northRiverUrl from './landmarks/north-river-riverbank.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'dia-beacon',
    pastM: 24029,
    lateralM: -99,
    yawDeg: 0.6,
    anchor: 'ground',
    excludeAlongHalfM: 105,
    excludeSideHalfM: 65,
    url: diaBeaconUrl
  },
  {
    id: 'bannerman-castle',
    pastM: 28921,
    lateralM: 285,
    yawDeg: 1.6,
    anchor: 'water',
    excludeAlongHalfM: 70,
    excludeSideHalfM: 90,
    url: bannermanCastleUrl
  },
  {
    id: 'bear-mountain-bridge',
    pastM: 45785.5,
    lateralM: 35,
    yawDeg: -2.27,
    anchor: 'water',
    excludeAlongHalfM: 28,
    excludeSideHalfM: 240,
    excludePiers: true,
    url: bearMountainBridgeUrl
  },
  {
    id: 'north-river-riverbank',
    pastM: 107056,
    lateralM: 192,
    yawDeg: 0,
    anchor: 'water',
    excludeAlongHalfM: 335,
    excludeSideHalfM: 120,
    url: northRiverUrl
  }
]
