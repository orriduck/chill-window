// Dedicated per-leg Maine -> US-Canada Border (The Slash / Armstrong) -> Beauce / Chaudiere River landmarks (`jackman-me-saint-georges-qc`).
// Built via Blender 5.3 + Meshopt (`jackman_me_saint_georges_qc_landmarks.py`) + 2048x2048 UASTC KTX2 PBR maps (`build-saint-georges-leg-textures.py`).
// Asset class: Leg (strictly lazy-loaded per leg via Vite ?url imports; 0 bytes in Shared boot / Initial JS).
import type { LegLandmark } from '../../../world/measuredLine'

import mooseBridgeUrl from './landmarks/jackman-moose-river-bridge.glb?url'
import southPortalUrl from './landmarks/boundary-mountains-south-portal.glb?url'
import northPortalUrl from './landmarks/boundary-mountains-north-portal.glb?url'
import snowShedUrl from './landmarks/sandy-bay-snow-shed.glb?url'
import usCbpUrl from './landmarks/us-cbp-jackman-customs-post.glb?url'
import cbsaArmstrongUrl from './landmarks/cbsa-armstrong-customs-station.glb?url'
import stTheophileMillUrl from './landmarks/saint-theophile-spruce-mill.glb?url'
import beauceSugarShackUrl from './landmarks/beauce-sugar-shack-and-barn.glb?url'
import rdlBridgeUrl from './landmarks/riviere-du-loup-liniere-bridge.glb?url'
import stComeDepotUrl from './landmarks/saint-come-timber-depot.glb?url'
import chaudiereBridgeUrl from './landmarks/saint-georges-chaudiere-bridge.glb?url'
import beauceBrickMillUrl from './landmarks/beauce-brick-textile-mill.glb?url'

import stoneAlbedo from './landmarks/quebec_greystone_ashlar_albedo.ktx2?url'
import stoneNormal from './landmarks/quebec_greystone_ashlar_normal.ktx2?url'
import stoneRough from './landmarks/quebec_greystone_ashlar_roughness.ktx2?url'

import steelAlbedo from './landmarks/chaudiere_riveted_steel_albedo.ktx2?url'
import steelNormal from './landmarks/chaudiere_riveted_steel_normal.ktx2?url'
import steelRough from './landmarks/chaudiere_riveted_steel_roughness.ktx2?url'

import cedarAlbedo from './landmarks/beauce_cedar_clapboard_albedo.ktx2?url'
import cedarNormal from './landmarks/beauce_cedar_clapboard_normal.ktx2?url'
import cedarRough from './landmarks/beauce_cedar_clapboard_roughness.ktx2?url'

import brickAlbedo from './landmarks/quebec_red_kiln_brick_albedo.ktx2?url'
import brickNormal from './landmarks/quebec_red_kiln_brick_normal.ktx2?url'
import brickRough from './landmarks/quebec_red_kiln_brick_roughness.ktx2?url'

import tinAlbedo from './landmarks/standing_seam_tin_roof_albedo.ktx2?url'
import tinNormal from './landmarks/standing_seam_tin_roof_normal.ktx2?url'
import tinRough from './landmarks/standing_seam_tin_roof_roughness.ktx2?url'

import logsAlbedo from './landmarks/snow_dusted_spruce_logs_albedo.ktx2?url'
import logsNormal from './landmarks/snow_dusted_spruce_logs_normal.ktx2?url'
import logsRough from './landmarks/snow_dusted_spruce_logs_roughness.ktx2?url'

import cliffAlbedo from './landmarks/border_granite_outcrop_albedo.ktx2?url'
import cliffNormal from './landmarks/border_granite_outcrop_normal.ktx2?url'
import cliffRough from './landmarks/border_granite_outcrop_roughness.ktx2?url'

import concAlbedo from './landmarks/customs_concrete_panel_albedo.ktx2?url'
import concNormal from './landmarks/customs_concrete_panel_normal.ktx2?url'
import concRough from './landmarks/customs_concrete_panel_roughness.ktx2?url'

import riprapAlbedo from './landmarks/chaudiere_slate_riprap_albedo.ktx2?url'
import riprapNormal from './landmarks/chaudiere_slate_riprap_normal.ktx2?url'
import riprapRough from './landmarks/chaudiere_slate_riprap_roughness.ktx2?url'

import timberAlbedo from './landmarks/border_cedar_timber_albedo.ktx2?url'
import timberNormal from './landmarks/border_cedar_timber_normal.ktx2?url'
import timberRough from './landmarks/border_cedar_timber_roughness.ktx2?url'

const QUEBEC_BORDER_PBR: NonNullable<LegLandmark['textures']> = {
  quebec_greystone_ashlar: { albedo: stoneAlbedo, normal: stoneNormal, roughness: stoneRough, repeat: [1, 1] },
  chaudiere_riveted_steel: { albedo: steelAlbedo, normal: steelNormal, roughness: steelRough, repeat: [1, 1] },
  beauce_cedar_clapboard: { albedo: cedarAlbedo, normal: cedarNormal, roughness: cedarRough, repeat: [1, 1] },
  quebec_red_kiln_brick: { albedo: brickAlbedo, normal: brickNormal, roughness: brickRough, repeat: [1, 1] },
  standing_seam_tin_roof: { albedo: tinAlbedo, normal: tinNormal, roughness: tinRough, repeat: [1, 1] },
  snow_dusted_spruce_logs: { albedo: logsAlbedo, normal: logsNormal, roughness: logsRough, repeat: [1, 1] },
  border_granite_outcrop: { albedo: cliffAlbedo, normal: cliffNormal, roughness: cliffRough, repeat: [1, 1] },
  customs_concrete_panel: { albedo: concAlbedo, normal: concNormal, roughness: concRough, repeat: [1, 1] },
  chaudiere_slate_riprap: { albedo: riprapAlbedo, normal: riprapNormal, roughness: riprapRough, repeat: [1, 1] },
  border_cedar_timber: { albedo: timberAlbedo, normal: timberNormal, roughness: timberRough, repeat: [1, 1] }
}

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'jackman-moose-river-bridge',
    pastM: 2300,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 76,
    excludeSideHalfM: 18,
    url: mooseBridgeUrl,
    textures: QUEBEC_BORDER_PBR
  },
  {
    id: 'boundary-mountains-south-portal',
    pastM: 5200,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 36,
    excludeSideHalfM: 28,
    url: southPortalUrl,
    textures: QUEBEC_BORDER_PBR
  },
  {
    id: 'boundary-mountains-north-portal',
    pastM: 17345,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 36,
    excludeSideHalfM: 28,
    url: northPortalUrl,
    textures: QUEBEC_BORDER_PBR
  },
  {
    id: 'sandy-bay-snow-shed',
    pastM: 17760,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 66,
    excludeSideHalfM: 18,
    url: snowShedUrl,
    textures: QUEBEC_BORDER_PBR
  },
  {
    id: 'us-cbp-jackman-customs-post',
    pastM: 25220,
    lateralM: -44,
    yawDeg: 4,
    anchor: 'ground',
    excludeAlongHalfM: 32,
    excludeSideHalfM: 28,
    url: usCbpUrl,
    textures: QUEBEC_BORDER_PBR
  },
  {
    id: 'cbsa-armstrong-customs-station',
    pastM: 26130,
    lateralM: 44,
    yawDeg: -4,
    anchor: 'ground',
    excludeAlongHalfM: 34,
    excludeSideHalfM: 28,
    url: cbsaArmstrongUrl,
    textures: QUEBEC_BORDER_PBR
  },
  {
    id: 'saint-theophile-spruce-mill',
    pastM: 34500,
    lateralM: -46,
    yawDeg: 6,
    anchor: 'ground',
    excludeAlongHalfM: 38,
    excludeSideHalfM: 32,
    url: stTheophileMillUrl,
    textures: QUEBEC_BORDER_PBR
  },
  {
    id: 'beauce-sugar-shack-and-barn',
    pastM: 43200,
    lateralM: 44,
    yawDeg: -5,
    anchor: 'ground',
    excludeAlongHalfM: 32,
    excludeSideHalfM: 28,
    url: beauceSugarShackUrl,
    textures: QUEBEC_BORDER_PBR
  },
  {
    id: 'saint-come-timber-depot',
    pastM: 54800,
    lateralM: -46,
    yawDeg: 4,
    anchor: 'ground',
    excludeAlongHalfM: 38,
    excludeSideHalfM: 32,
    url: stComeDepotUrl,
    textures: QUEBEC_BORDER_PBR
  },
  {
    id: 'riviere-du-loup-liniere-bridge',
    pastM: 62710,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 102,
    excludeSideHalfM: 22,
    url: rdlBridgeUrl,
    textures: QUEBEC_BORDER_PBR
  },
  {
    id: 'saint-georges-chaudiere-bridge',
    pastM: 68830,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 146,
    excludeSideHalfM: 24,
    url: chaudiereBridgeUrl,
    textures: QUEBEC_BORDER_PBR
  },
  {
    id: 'beauce-brick-textile-mill',
    pastM: 69550,
    lateralM: -48,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 36,
    excludeSideHalfM: 30,
    url: beauceBrickMillUrl,
    textures: QUEBEC_BORDER_PBR
  }
]
