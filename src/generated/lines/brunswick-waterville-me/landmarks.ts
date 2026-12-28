// Dedicated per-leg Midcoast & Kennebec Valley landmarks (Brunswick <-> Waterville).
// Built via Blender 5.3 + Meshopt (`brunswick_waterville_me_landmarks.py`)
// + 2048x2048 UASTC KTX2 PBR maps (`build-brunswick-waterville-textures.py`).
// Asset class: Leg (strictly lazy-loaded per leg via Vite ?url imports; 0 bytes in Shared boot / Initial JS).
import type { LegLandmark } from '../../../world/measuredLine'

import androscogginUrl from './landmarks/androscoggin-river-brunswick-bridge.glb?url'
import augustaKennebecUrl from './landmarks/augusta-kennebec-rail-bridge.glb?url'
import sebasticookUrl from './landmarks/sebasticook-river-winslow-bridge.glb?url'
import ticonicKennebecUrl from './landmarks/ticonic-kennebec-waterville-bridge.glb?url'
import cabotMillUrl from './landmarks/cabot-mill-brunswick.glb?url'
import bowdoinhamWharfUrl from './landmarks/bowdoinham-cathance-wharf.glb?url'
import ruralBarnUrl from './landmarks/rural-maine-barn-farmstead.glb?url'
import gardinerMillUrl from './landmarks/gardiner-cobbossee-paper-mill.glb?url'
import hallowellBlockUrl from './landmarks/hallowell-granite-wharf-block.glb?url'
import edwardsMillUrl from './landmarks/edwards-mill-augusta.glb?url'
import kennebecArsenalUrl from './landmarks/kennebec-arsenal-augusta.glb?url'
import winslowMillUrl from './landmarks/winslow-paper-mill-complex.glb?url'
import twoCentBridgeUrl from './landmarks/two-cent-footbridge-waterville.glb?url'
import mecFreightHouseUrl from './landmarks/maine-central-freight-house-waterville.glb?url'

import brickAlbedo from './landmarks/kennebec_mill_brick_albedo.ktx2?url'
import brickNormal from './landmarks/kennebec_mill_brick_normal.ktx2?url'
import brickRough from './landmarks/kennebec_mill_brick_roughness.ktx2?url'

import graniteAlbedo from './landmarks/hallowell_granite_ashlar_albedo.ktx2?url'
import graniteNormal from './landmarks/hallowell_granite_ashlar_normal.ktx2?url'
import graniteRough from './landmarks/hallowell_granite_ashlar_roughness.ktx2?url'

import steelAlbedo from './landmarks/maine_bridge_steel_albedo.ktx2?url'
import steelNormal from './landmarks/maine_bridge_steel_normal.ktx2?url'
import steelRough from './landmarks/maine_bridge_steel_roughness.ktx2?url'

import clapboardAlbedo from './landmarks/new_england_clapboard_albedo.ktx2?url'
import clapboardNormal from './landmarks/new_england_clapboard_normal.ktx2?url'
import clapboardRough from './landmarks/new_england_clapboard_roughness.ktx2?url'

import barnAlbedo from './landmarks/red_barn_siding_albedo.ktx2?url'
import barnNormal from './landmarks/red_barn_siding_normal.ktx2?url'
import barnRough from './landmarks/red_barn_siding_roughness.ktx2?url'

import slateAlbedo from './landmarks/kennebec_slate_roof_albedo.ktx2?url'
import slateNormal from './landmarks/kennebec_slate_roof_normal.ktx2?url'
import slateRough from './landmarks/kennebec_slate_roof_roughness.ktx2?url'

import timberAlbedo from './landmarks/mill_timber_plank_albedo.ktx2?url'
import timberNormal from './landmarks/mill_timber_plank_normal.ktx2?url'
import timberRough from './landmarks/mill_timber_plank_roughness.ktx2?url'

import tinAlbedo from './landmarks/standing_seam_copper_tin_albedo.ktx2?url'
import tinNormal from './landmarks/standing_seam_copper_tin_normal.ktx2?url'
import tinRough from './landmarks/standing_seam_copper_tin_roughness.ktx2?url'

import bluffAlbedo from './landmarks/kennebec_granite_bluff_albedo.ktx2?url'
import bluffNormal from './landmarks/kennebec_granite_bluff_normal.ktx2?url'
import bluffRough from './landmarks/kennebec_granite_bluff_roughness.ktx2?url'

import cobbleAlbedo from './landmarks/cobblestone_yard_apron_albedo.ktx2?url'
import cobbleNormal from './landmarks/cobblestone_yard_apron_normal.ktx2?url'
import cobbleRough from './landmarks/cobblestone_yard_apron_roughness.ktx2?url'

import concreteAlbedo from './landmarks/kennebec_weathered_concrete_albedo.ktx2?url'
import concreteNormal from './landmarks/kennebec_weathered_concrete_normal.ktx2?url'
import concreteRough from './landmarks/kennebec_weathered_concrete_roughness.ktx2?url'

import fieldstoneAlbedo from './landmarks/maine_fieldstone_wall_albedo.ktx2?url'
import fieldstoneNormal from './landmarks/maine_fieldstone_wall_normal.ktx2?url'
import fieldstoneRough from './landmarks/maine_fieldstone_wall_roughness.ktx2?url'

import creosoteAlbedo from './landmarks/railroad_creosote_timber_albedo.ktx2?url'
import creosoteNormal from './landmarks/railroad_creosote_timber_normal.ktx2?url'
import creosoteRough from './landmarks/railroad_creosote_timber_roughness.ktx2?url'

const KENNEBEC_PBR: NonNullable<LegLandmark['textures']> = {
  kennebec_mill_brick: { albedo: brickAlbedo, normal: brickNormal, roughness: brickRough, repeat: [1, 1] },
  hallowell_granite_ashlar: { albedo: graniteAlbedo, normal: graniteNormal, roughness: graniteRough, repeat: [1, 1] },
  maine_bridge_steel: { albedo: steelAlbedo, normal: steelNormal, roughness: steelRough, repeat: [1, 1] },
  new_england_clapboard: { albedo: clapboardAlbedo, normal: clapboardNormal, roughness: clapboardRough, repeat: [1, 1] },
  red_barn_siding: { albedo: barnAlbedo, normal: barnNormal, roughness: barnRough, repeat: [1, 1] },
  kennebec_slate_roof: { albedo: slateAlbedo, normal: slateNormal, roughness: slateRough, repeat: [1, 1] },
  mill_timber_plank: { albedo: timberAlbedo, normal: timberNormal, roughness: timberRough, repeat: [1, 1] },
  standing_seam_copper_tin: { albedo: tinAlbedo, normal: tinNormal, roughness: tinRough, repeat: [1, 1] },
  kennebec_granite_bluff: { albedo: bluffAlbedo, normal: bluffNormal, roughness: bluffRough, repeat: [1, 1] },
  cobblestone_yard_apron: { albedo: cobbleAlbedo, normal: cobbleNormal, roughness: cobbleRough, repeat: [1, 1] },
  kennebec_weathered_concrete: { albedo: concreteAlbedo, normal: concreteNormal, roughness: concreteRough, repeat: [1, 1] },
  maine_fieldstone_wall: { albedo: fieldstoneAlbedo, normal: fieldstoneNormal, roughness: fieldstoneRough, repeat: [1, 1] },
  railroad_creosote_timber: { albedo: creosoteAlbedo, normal: creosoteNormal, roughness: creosoteRough, repeat: [1, 1] }
}

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'cabot-mill-brunswick',
    pastM: 1520,
    lateralM: 48,
    yawDeg: -10,
    anchor: 'ground',
    excludeAlongHalfM: 36,
    excludeSideHalfM: 22,
    url: cabotMillUrl,
    textures: KENNEBEC_PBR
  },
  {
    id: 'androscoggin-river-brunswick-bridge',
    pastM: 1759,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 146,
    excludeSideHalfM: 20,
    url: androscogginUrl,
    textures: KENNEBEC_PBR
  },
  {
    id: 'bowdoinham-cathance-wharf',
    pastM: 12780,
    lateralM: -36,
    yawDeg: 4,
    anchor: 'ground',
    excludeAlongHalfM: 22,
    excludeSideHalfM: 16,
    url: bowdoinhamWharfUrl,
    textures: KENNEBEC_PBR
  },
  {
    id: 'rural-maine-barn-farmstead',
    pastM: 28400,
    lateralM: 46,
    yawDeg: 12,
    anchor: 'ground',
    excludeAlongHalfM: 24,
    excludeSideHalfM: 20,
    url: ruralBarnUrl,
    textures: KENNEBEC_PBR
  },
  {
    id: 'gardiner-cobbossee-paper-mill',
    pastM: 43380,
    lateralM: -46,
    yawDeg: -6,
    anchor: 'ground',
    excludeAlongHalfM: 28,
    excludeSideHalfM: 20,
    url: gardinerMillUrl,
    textures: KENNEBEC_PBR
  },
  {
    id: 'hallowell-granite-wharf-block',
    pastM: 49650,
    lateralM: -38,
    yawDeg: 3,
    anchor: 'ground',
    excludeAlongHalfM: 28,
    excludeSideHalfM: 18,
    url: hallowellBlockUrl,
    textures: KENNEBEC_PBR
  },
  {
    id: 'edwards-mill-augusta',
    pastM: 53820,
    lateralM: -52,
    yawDeg: 8,
    anchor: 'ground',
    excludeAlongHalfM: 38,
    excludeSideHalfM: 22,
    url: edwardsMillUrl,
    textures: KENNEBEC_PBR
  },
  {
    id: 'augusta-kennebec-rail-bridge',
    pastM: 54241,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 208,
    excludeSideHalfM: 20,
    url: augustaKennebecUrl,
    textures: KENNEBEC_PBR
  },
  {
    id: 'kennebec-arsenal-augusta',
    pastM: 54680,
    lateralM: 54,
    yawDeg: -4,
    anchor: 'ground',
    excludeAlongHalfM: 32,
    excludeSideHalfM: 24,
    url: kennebecArsenalUrl,
    textures: KENNEBEC_PBR
  },
  {
    id: 'sebasticook-river-winslow-bridge',
    pastM: 82205,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 48,
    excludeSideHalfM: 16,
    url: sebasticookUrl,
    textures: KENNEBEC_PBR
  },
  {
    id: 'winslow-paper-mill-complex',
    pastM: 82460,
    lateralM: 52,
    yawDeg: 6,
    anchor: 'ground',
    excludeAlongHalfM: 38,
    excludeSideHalfM: 22,
    url: winslowMillUrl,
    textures: KENNEBEC_PBR
  },
  {
    id: 'ticonic-kennebec-waterville-bridge',
    pastM: 83425,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 104,
    excludeSideHalfM: 20,
    url: ticonicKennebecUrl,
    textures: KENNEBEC_PBR
  },
  {
    id: 'two-cent-footbridge-waterville',
    pastM: 83680,
    lateralM: -54,
    yawDeg: 90,
    anchor: 'ground',
    excludeAlongHalfM: 14,
    excludeSideHalfM: 46,
    url: twoCentBridgeUrl,
    textures: KENNEBEC_PBR
  },
  {
    id: 'maine-central-freight-house-waterville',
    pastM: 84050,
    lateralM: -38,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 32,
    excludeSideHalfM: 18,
    url: mecFreightHouseUrl,
    textures: KENNEBEC_PBR
  }
]
