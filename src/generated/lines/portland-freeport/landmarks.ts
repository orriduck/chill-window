// Dedicated per-leg Downeaster Coastal Maine landmarks (`portland-freeport`).
// Built via Blender 5.3 + Meshopt (`portland_freeport_landmarks.py`) + 2048x2048 UASTC KTX2 PBR maps (`build-portland-freeport-leg-textures.py`).
// Asset class: Leg (strictly lazy-loaded per leg via Vite ?url imports; 0 bytes in Shared boot / Initial JS).
import type { LegLandmark } from '../../../world/measuredLine'

import backCoveUrl from './landmarks/portland-back-cove-approach-trestle.glb?url'
import presumpscotUrl from './landmarks/presumpscot-river-falmouth-bridge.glb?url'
import falmouthCreekUrl from './landmarks/falmouth-cumberland-creek-bridge.glb?url'
import royalRiverUrl from './landmarks/yarmouth-royal-river-trestle.glb?url'
import cousinsRiverUrl from './landmarks/cousins-river-yarmouth-trestle.glb?url'
import portlandMillUrl from './landmarks/portland-industrial-brick-mill.glb?url'
import yarmouthBarnUrl from './landmarks/yarmouth-sparrows-mill-barn.glb?url'
import lobsterShackUrl from './landmarks/maine-coastal-lobster-shack.glb?url'
import llbeanUrl from './landmarks/freeport-llbean-flagship-block.glb?url'
import coastalPinesUrl from './landmarks/maine-coastal-pine-groves.glb?url'

import graniteA from './landmarks/casco_granite_ashlar_albedo.ktx2?url'
import graniteN from './landmarks/casco_granite_ashlar_normal.ktx2?url'
import graniteR from './landmarks/casco_granite_ashlar_roughness.ktx2?url'

import steelA from './landmarks/downeaster_riveted_steel_albedo.ktx2?url'
import steelN from './landmarks/downeaster_riveted_steel_normal.ktx2?url'
import steelR from './landmarks/downeaster_riveted_steel_roughness.ktx2?url'

import shingleA from './landmarks/maine_cedar_shingle_albedo.ktx2?url'
import shingleN from './landmarks/maine_cedar_shingle_normal.ktx2?url'
import shingleR from './landmarks/maine_cedar_shingle_roughness.ktx2?url'

import brickA from './landmarks/portland_kiln_brick_albedo.ktx2?url'
import brickN from './landmarks/portland_kiln_brick_normal.ktx2?url'
import brickR from './landmarks/portland_kiln_brick_roughness.ktx2?url'

import slateA from './landmarks/coastal_slate_roof_albedo.ktx2?url'
import slateN from './landmarks/coastal_slate_roof_normal.ktx2?url'
import slateR from './landmarks/coastal_slate_roof_roughness.ktx2?url'

import timberA from './landmarks/tidal_timber_piling_albedo.ktx2?url'
import timberN from './landmarks/tidal_timber_piling_normal.ktx2?url'
import timberR from './landmarks/tidal_timber_piling_roughness.ktx2?url'

import ledgeA from './landmarks/saltmarsh_granite_ledge_albedo.ktx2?url'
import ledgeN from './landmarks/saltmarsh_granite_ledge_normal.ktx2?url'
import ledgeR from './landmarks/saltmarsh_granite_ledge_roughness.ktx2?url'

import forestA from './landmarks/llbean_forest_timber_albedo.ktx2?url'
import forestN from './landmarks/llbean_forest_timber_normal.ktx2?url'
import forestR from './landmarks/llbean_forest_timber_roughness.ktx2?url'

import cobbleA from './landmarks/freeport_street_cobble_albedo.ktx2?url'
import cobbleN from './landmarks/freeport_street_cobble_normal.ktx2?url'
import cobbleR from './landmarks/freeport_street_cobble_roughness.ktx2?url'

const CASCO_PBR: NonNullable<LegLandmark['textures']> = {
  casco_granite_ashlar: { albedo: graniteA, normal: graniteN, roughness: graniteR, repeat: [1, 1] },
  downeaster_riveted_steel: { albedo: steelA, normal: steelN, roughness: steelR, repeat: [1, 1] },
  maine_cedar_shingle: { albedo: shingleA, normal: shingleN, roughness: shingleR, repeat: [1, 1] },
  portland_kiln_brick: { albedo: brickA, normal: brickN, roughness: brickR, repeat: [1, 1] },
  coastal_slate_roof: { albedo: slateA, normal: slateN, roughness: slateR, repeat: [1, 1] },
  tidal_timber_piling: { albedo: timberA, normal: timberN, roughness: timberR, repeat: [1, 1] },
  saltmarsh_granite_ledge: { albedo: ledgeA, normal: ledgeN, roughness: ledgeR, repeat: [1, 1] },
  llbean_forest_timber: { albedo: forestA, normal: forestN, roughness: forestR, repeat: [1, 1] },
  freeport_street_cobble: { albedo: cobbleA, normal: cobbleN, roughness: cobbleR, repeat: [1, 1] }
}

/** Past distances on the shared coast datum (-junction + atFromJunction). */
const JUNC = 181591.5

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'portland-back-cove-approach-trestle',
    pastM: JUNC + 891.2,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 18,
    excludeSideHalfM: 12,
    url: backCoveUrl,
    textures: CASCO_PBR
  },
  {
    id: 'portland-industrial-brick-mill',
    pastM: JUNC + 2050,
    lateralM: 52,
    yawDeg: 6,
    anchor: 'ground',
    excludeAlongHalfM: 28,
    excludeSideHalfM: 18,
    url: portlandMillUrl,
    textures: CASCO_PBR
  },
  {
    id: 'presumpscot-river-falmouth-bridge',
    pastM: JUNC + 9342.7,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 32,
    excludeSideHalfM: 16,
    url: presumpscotUrl,
    textures: CASCO_PBR
  },
  {
    id: 'falmouth-cumberland-creek-bridge',
    pastM: JUNC + 10306.9,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 10,
    excludeSideHalfM: 10,
    url: falmouthCreekUrl,
    textures: CASCO_PBR
  },
  {
    id: 'maine-coastal-pine-groves-falmouth',
    pastM: JUNC + 12200,
    lateralM: -34,
    yawDeg: 18,
    anchor: 'ground',
    excludeAlongHalfM: 18,
    excludeSideHalfM: 14,
    url: coastalPinesUrl,
    textures: CASCO_PBR
  },
  {
    id: 'yarmouth-royal-river-trestle',
    pastM: JUNC + 15945.7,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 14,
    excludeSideHalfM: 12,
    url: royalRiverUrl,
    textures: CASCO_PBR
  },
  {
    id: 'yarmouth-sparrows-mill-barn',
    pastM: JUNC + 17200,
    lateralM: 46,
    yawDeg: -10,
    anchor: 'ground',
    excludeAlongHalfM: 18,
    excludeSideHalfM: 15,
    url: yarmouthBarnUrl,
    textures: CASCO_PBR
  },
  {
    id: 'cousins-river-yarmouth-trestle',
    pastM: JUNC + 21617.8,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 20,
    excludeSideHalfM: 14,
    url: cousinsRiverUrl,
    textures: CASCO_PBR
  },
  {
    id: 'maine-coastal-lobster-shack-cousins',
    pastM: JUNC + 21780,
    lateralM: -36,
    yawDeg: 22,
    anchor: 'ground',
    excludeAlongHalfM: 14,
    excludeSideHalfM: 12,
    url: lobsterShackUrl,
    textures: CASCO_PBR
  },
  {
    id: 'freeport-llbean-flagship-block',
    pastM: JUNC + 30820,
    lateralM: -56,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 34,
    excludeSideHalfM: 24,
    url: llbeanUrl,
    textures: CASCO_PBR
  }
]
