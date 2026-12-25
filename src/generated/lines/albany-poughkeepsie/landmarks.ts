// Dedicated per-leg landmark GLBs for Albany-Rensselaer <-> Poughkeepsie (Leg asset class).
// Built via tools/asset-studio/build-leg-landmarks.mjs --leg albany-poughkeepsie from tools/asset-studio/blender/landmarks/albany_poughkeepsie_landmarks.py.
import type { LegLandmark } from '../../../world/measuredLine'
import esopusMeadowsUrl from './landmarks/esopus-meadows-lighthouse.glb?url'
import hudsonAthensUrl from './landmarks/hudson-athens-lighthouse.glb?url'
import rhinecliffStationUrl from './landmarks/rhinecliff-station.glb?url'
import ripVanWinkleUrl from './landmarks/rip-van-winkle-bridge.glb?url'
import rondoutUrl from './landmarks/rondout-lighthouse.glb?url'
import saugertiesUrl from './landmarks/saugerties-lighthouse.glb?url'
import walkwayUrl from './landmarks/walkway-over-the-hudson.glb?url'

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'hudson-athens-lighthouse',
    pastM: 45270,
    lateralM: 288,
    yawDeg: 0,
    anchor: 'water',
    excludeAlongHalfM: 24,
    excludeSideHalfM: 18,
    url: hudsonAthensUrl
  },
  {
    id: 'rip-van-winkle-bridge',
    pastM: 49570,
    lateralM: 440,
    yawDeg: 12.3,
    anchor: 'water',
    excludeAlongHalfM: 18,
    excludeSideHalfM: 12,
    url: ripVanWinkleUrl
  },
  {
    id: 'saugerties-lighthouse',
    pastM: 68040,
    lateralM: 593,
    yawDeg: 0,
    anchor: 'water',
    excludeAlongHalfM: 22,
    excludeSideHalfM: 22,
    url: saugertiesUrl
  },
  {
    id: 'rhinecliff-station',
    pastM: 85000,
    lateralM: -36,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 24,
    excludeSideHalfM: 16,
    url: rhinecliffStationUrl
  },
  {
    id: 'rondout-lighthouse',
    pastM: 85310,
    lateralM: 798,
    yawDeg: 0,
    anchor: 'water',
    excludeAlongHalfM: 22,
    excludeSideHalfM: 22,
    url: rondoutUrl
  },
  {
    id: 'esopus-meadows-lighthouse',
    pastM: 91570,
    lateralM: 1140,
    yawDeg: 0,
    anchor: 'water',
    excludeAlongHalfM: 22,
    excludeSideHalfM: 22,
    url: esopusMeadowsUrl
  },
  {
    id: 'walkway-over-the-hudson',
    pastM: 109710,
    lateralM: 380,
    yawDeg: 12.2,
    anchor: 'water',
    excludeAlongHalfM: 16,
    excludeSideHalfM: 10,
    url: walkwayUrl
  }
]
