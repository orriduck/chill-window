// Dedicated per-leg Freeport -> Brunswick Midcoast Maine landmarks (`freeport-brunswick`).
// Built via Blender 5.3 + Meshopt (`freeport_brunswick_landmarks.py`) + 2048x2048 UASTC KTX2 PBR maps (`build-freeport-brunswick-leg-textures.py`).
// Asset class: Leg (strictly lazy-loaded per leg via Vite ?url imports; 0 bytes in Shared boot / Initial JS).
import type { LegLandmark } from '../../../world/measuredLine'

import freeportRetailUrl from './landmarks/freeport-downtown-retail-block.glb?url'
import graniteCutUrl from './landmarks/freeport-granite-outcrop-cut.glb?url'
import saltBarnUrl from './landmarks/brunswick-coastal-salt-barn.glb?url'
import lobsterCoopUrl from './landmarks/downeaster-lobster-coop-shack.glb?url'
import bowdoinUrl from './landmarks/brunswick-bowdoin-chapel-hall.glb?url'
import maineStUrl from './landmarks/brunswick-maine-street-block.glb?url'
import cabotMillUrl from './landmarks/brunswick-cabot-mill-complex.glb?url'
import stationFurnUrl from './landmarks/brunswick-station-approach-furniture.glb?url'

import bowdoinA from './landmarks/bowdoin_granite_ashlar_albedo.ktx2?url'
import bowdoinN from './landmarks/bowdoin_granite_ashlar_normal.ktx2?url'
import bowdoinR from './landmarks/bowdoin_granite_ashlar_roughness.ktx2?url'

import cabotA from './landmarks/cabot_mill_brick_albedo.ktx2?url'
import cabotN from './landmarks/cabot_mill_brick_normal.ktx2?url'
import cabotR from './landmarks/cabot_mill_brick_roughness.ktx2?url'

import clapA from './landmarks/brunswick_mainst_clapboard_albedo.ktx2?url'
import clapN from './landmarks/brunswick_mainst_clapboard_normal.ktx2?url'
import clapR from './landmarks/brunswick_mainst_clapboard_roughness.ktx2?url'

import slateA from './landmarks/federal_slate_mansard_albedo.ktx2?url'
import slateN from './landmarks/federal_slate_mansard_normal.ktx2?url'
import slateR from './landmarks/federal_slate_mansard_roughness.ktx2?url'

import steelA from './landmarks/downeaster_rail_steel_albedo.ktx2?url'
import steelN from './landmarks/downeaster_rail_steel_normal.ktx2?url'
import steelR from './landmarks/downeaster_rail_steel_roughness.ktx2?url'

import barnA from './landmarks/maine_barn_timber_albedo.ktx2?url'
import barnN from './landmarks/maine_barn_timber_normal.ktx2?url'
import barnR from './landmarks/maine_barn_timber_roughness.ktx2?url'

import fieldA from './landmarks/midcoast_fieldstone_albedo.ktx2?url'
import fieldN from './landmarks/midcoast_fieldstone_normal.ktx2?url'
import fieldR from './landmarks/midcoast_fieldstone_roughness.ktx2?url'

import paverA from './landmarks/station_granite_paver_albedo.ktx2?url'
import paverN from './landmarks/station_granite_paver_normal.ktx2?url'
import paverR from './landmarks/station_granite_paver_roughness.ktx2?url'

import copperA from './landmarks/brunswick_copper_patina_albedo.ktx2?url'
import copperN from './landmarks/brunswick_copper_patina_normal.ktx2?url'
import copperR from './landmarks/brunswick_copper_patina_roughness.ktx2?url'

const MIDCOAST_PBR: NonNullable<LegLandmark['textures']> = {
  bowdoin_granite_ashlar: { albedo: bowdoinA, normal: bowdoinN, roughness: bowdoinR, repeat: [1, 1] },
  cabot_mill_brick: { albedo: cabotA, normal: cabotN, roughness: cabotR, repeat: [1, 1] },
  brunswick_mainst_clapboard: { albedo: clapA, normal: clapN, roughness: clapR, repeat: [1, 1] },
  federal_slate_mansard: { albedo: slateA, normal: slateN, roughness: slateR, repeat: [1, 1] },
  downeaster_rail_steel: { albedo: steelA, normal: steelN, roughness: steelR, repeat: [1, 1] },
  maine_barn_timber: { albedo: barnA, normal: barnN, roughness: barnR, repeat: [1, 1] },
  midcoast_fieldstone: { albedo: fieldA, normal: fieldN, roughness: fieldR, repeat: [1, 1] },
  station_granite_paver: { albedo: paverA, normal: paverN, roughness: paverR, repeat: [1, 1] },
  brunswick_copper_patina: { albedo: copperA, normal: copperN, roughness: copperR, repeat: [1, 1] }
}

/** Past distances on the shared coast datum (-freeport + offset). */
const FREEPORT = 212642.4

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'freeport-downtown-retail-block',
    pastM: FREEPORT + 210,
    lateralM: 42,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 22,
    excludeSideHalfM: 14,
    url: freeportRetailUrl,
    textures: MIDCOAST_PBR
  },
  {
    id: 'freeport-granite-outcrop-cut',
    pastM: FREEPORT + 1950,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 24,
    excludeSideHalfM: 14,
    url: graniteCutUrl,
    textures: MIDCOAST_PBR
  },
  {
    id: 'brunswick-coastal-salt-barn',
    pastM: FREEPORT + 5400,
    lateralM: -48,
    yawDeg: 14,
    anchor: 'ground',
    excludeAlongHalfM: 18,
    excludeSideHalfM: 16,
    url: saltBarnUrl,
    textures: MIDCOAST_PBR
  },
  {
    id: 'downeaster-lobster-coop-shack',
    pastM: FREEPORT + 8600,
    lateralM: 38,
    yawDeg: -8,
    anchor: 'ground',
    excludeAlongHalfM: 12,
    excludeSideHalfM: 12,
    url: lobsterCoopUrl,
    textures: MIDCOAST_PBR
  },
  {
    id: 'brunswick-bowdoin-chapel-hall',
    pastM: FREEPORT + 13120,
    lateralM: 68,
    yawDeg: 8,
    anchor: 'ground',
    excludeAlongHalfM: 28,
    excludeSideHalfM: 28,
    url: bowdoinUrl,
    textures: MIDCOAST_PBR
  },
  {
    id: 'brunswick-maine-street-block',
    pastM: FREEPORT + 13520,
    lateralM: -44,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 26,
    excludeSideHalfM: 14,
    url: maineStUrl,
    textures: MIDCOAST_PBR
  },
  {
    id: 'brunswick-station-approach-furniture',
    pastM: FREEPORT + 13720,
    lateralM: 18,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 28,
    excludeSideHalfM: 6,
    url: stationFurnUrl,
    textures: MIDCOAST_PBR
  },
  {
    id: 'brunswick-cabot-mill-complex',
    pastM: FREEPORT + 13840,
    lateralM: -86,
    yawDeg: 12,
    anchor: 'ground',
    excludeAlongHalfM: 40,
    excludeSideHalfM: 20,
    url: cabotMillUrl,
    textures: MIDCOAST_PBR
  }
]
