// Dedicated per-leg landmark GLBs for Rochester <-> Syracuse (Leg asset class).
// Built via tools/asset-studio/build-leg-landmarks.mjs --leg rochester-syracuse from tools/asset-studio/blender/landmarks/rochester_syracuse_landmarks.py.
import type { LegLandmark } from '../../../world/measuredLine'
import erieCanalBridgeUrl from './landmarks/erie-canal-bridge-montezuma.glb?url'
import fairportLiftBridgeUrl from './landmarks/fairport-lift-bridge.glb?url'
import nysFairgroundsUrl from './landmarks/nys-fairgrounds-colonnade.glb?url'
import senecaRiverBridgeUrl from './landmarks/seneca-river-bridge.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'fairport-lift-bridge',
    pastM: 15770,
    lateralM: 145,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 36,
    excludeSideHalfM: 32,
    url: fairportLiftBridgeUrl
  },
  {
    id: 'seneca-river-bridge',
    pastM: 82100,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 274,
    bridgeDeckHalfM: 271,
    excludeSideHalfM: 12,
    followTrack: true,
    url: senecaRiverBridgeUrl
  },
  {
    id: 'erie-canal-bridge-montezuma',
    pastM: 83179,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 34,
    excludeSideHalfM: 12,
    url: erieCanalBridgeUrl
  },
  {
    id: 'nys-fairgrounds-colonnade',
    pastM: 122420,
    lateralM: -58,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 52,
    excludeSideHalfM: 24,
    url: nysFairgroundsUrl
  }
]
