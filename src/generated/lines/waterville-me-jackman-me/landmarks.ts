// Dedicated per-leg Kennebec Valley -> Appalachian Pass -> Moose River / Jackman landmarks (Waterville <-> Jackman).
// Built via Blender 5.3 + Meshopt (`waterville_me_jackman_me_landmarks.py`) + 2048x2048 UASTC KTX2 PBR maps (`build-jackman-leg-textures.py`).
// Asset class: Leg (strictly lazy-loaded per leg via Vite ?url imports; 0 bytes in Shared boot / Initial JS).
import type { LegLandmark } from '../../../world/measuredLine'

import shawmutBridgeUrl from './landmarks/shawmut-kennebec-bridge.glb?url'
import skowheganMillUrl from './landmarks/skowhegan-lumber-mill.glb?url'
import madisonMillUrl from './landmarks/madison-kennebec-mill-bridge.glb?url'
import solonQuarryUrl from './landmarks/solon-slate-granite-quarry.glb?url'
import binghamYardUrl from './landmarks/bingham-logging-yard.glb?url'
import wymanDamUrl from './landmarks/wyman-dam-hydro-powerhouse.glb?url'
import theForksTrestleUrl from './landmarks/the-forks-kennebec-trestle.glb?url'
import southPortalUrl from './landmarks/appalachian-pass-south-portal.glb?url'
import northPortalUrl from './landmarks/appalachian-pass-north-portal.glb?url'
import snowShedUrl from './landmarks/appalachian-pass-snow-shed.glb?url'
import mooseRiverViaductUrl from './landmarks/moose-river-appalachian-viaduct.glb?url'
import jackmanCabinsUrl from './landmarks/jackman-logging-camp-cabins.glb?url'

import graniteAlbedo from './landmarks/maine_granite_ashlar_albedo.ktx2?url'
import graniteNormal from './landmarks/maine_granite_ashlar_normal.ktx2?url'
import graniteRough from './landmarks/maine_granite_ashlar_roughness.ktx2?url'

import steelAlbedo from './landmarks/weathered_bridge_steel_albedo.ktx2?url'
import steelNormal from './landmarks/weathered_bridge_steel_normal.ktx2?url'
import steelRough from './landmarks/weathered_bridge_steel_roughness.ktx2?url'

import cedarAlbedo from './landmarks/cedar_lumber_clapboard_albedo.ktx2?url'
import cedarNormal from './landmarks/cedar_lumber_clapboard_normal.ktx2?url'
import cedarRough from './landmarks/cedar_lumber_clapboard_roughness.ktx2?url'

import logsAlbedo from './landmarks/stacked_spruce_logs_albedo.ktx2?url'
import logsNormal from './landmarks/stacked_spruce_logs_normal.ktx2?url'
import logsRough from './landmarks/stacked_spruce_logs_roughness.ktx2?url'

import slateAlbedo from './landmarks/slate_shingle_roof_albedo.ktx2?url'
import slateNormal from './landmarks/slate_shingle_roof_normal.ktx2?url'
import slateRough from './landmarks/slate_shingle_roof_roughness.ktx2?url'

import cliffAlbedo from './landmarks/granite_cliff_lichen_albedo.ktx2?url'
import cliffNormal from './landmarks/granite_cliff_lichen_normal.ktx2?url'
import cliffRough from './landmarks/granite_cliff_lichen_roughness.ktx2?url'

import brickAlbedo from './landmarks/kineo_red_mill_brick_albedo.ktx2?url'
import brickNormal from './landmarks/kineo_red_mill_brick_normal.ktx2?url'
import brickRough from './landmarks/kineo_red_mill_brick_roughness.ktx2?url'

import hydroAlbedo from './landmarks/hydro_weathered_concrete_albedo.ktx2?url'
import hydroNormal from './landmarks/hydro_weathered_concrete_normal.ktx2?url'
import hydroRough from './landmarks/hydro_weathered_concrete_roughness.ktx2?url'

import riprapAlbedo from './landmarks/long_pond_riprap_albedo.ktx2?url'
import riprapNormal from './landmarks/long_pond_riprap_normal.ktx2?url'
import riprapRough from './landmarks/long_pond_riprap_roughness.ktx2?url'

import timberAlbedo from './landmarks/north_woods_timber_albedo.ktx2?url'
import timberNormal from './landmarks/north_woods_timber_normal.ktx2?url'
import timberRough from './landmarks/north_woods_timber_roughness.ktx2?url'

const MAINE_PBR: NonNullable<LegLandmark['textures']> = {
  maine_granite_ashlar: { albedo: graniteAlbedo, normal: graniteNormal, roughness: graniteRough, repeat: [1, 1] },
  weathered_bridge_steel: { albedo: steelAlbedo, normal: steelNormal, roughness: steelRough, repeat: [1, 1] },
  cedar_lumber_clapboard: { albedo: cedarAlbedo, normal: cedarNormal, roughness: cedarRough, repeat: [1, 1] },
  stacked_spruce_logs: { albedo: logsAlbedo, normal: logsNormal, roughness: logsRough, repeat: [1, 1] },
  slate_shingle_roof: { albedo: slateAlbedo, normal: slateNormal, roughness: slateRough, repeat: [1, 1] },
  granite_cliff_lichen: { albedo: cliffAlbedo, normal: cliffNormal, roughness: cliffRough, repeat: [1, 1] },
  kineo_red_mill_brick: { albedo: brickAlbedo, normal: brickNormal, roughness: brickRough, repeat: [1, 1] },
  hydro_weathered_concrete: { albedo: hydroAlbedo, normal: hydroNormal, roughness: hydroRough, repeat: [1, 1] },
  long_pond_riprap: { albedo: riprapAlbedo, normal: riprapNormal, roughness: riprapRough, repeat: [1, 1] },
  north_woods_timber: { albedo: timberAlbedo, normal: timberNormal, roughness: timberRough, repeat: [1, 1] }
}

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'shawmut-kennebec-bridge',
    pastM: 9310,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 118,
    excludeSideHalfM: 20,
    url: shawmutBridgeUrl,
    textures: MAINE_PBR
  },
  {
    id: 'skowhegan-lumber-mill',
    pastM: 27510,
    lateralM: -44,
    yawDeg: 6,
    anchor: 'ground',
    excludeAlongHalfM: 42,
    excludeSideHalfM: 34,
    url: skowheganMillUrl,
    textures: MAINE_PBR
  },
  {
    id: 'madison-kennebec-mill-bridge',
    pastM: 35500,
    lateralM: 46,
    yawDeg: -8,
    anchor: 'ground',
    excludeAlongHalfM: 40,
    excludeSideHalfM: 32,
    url: madisonMillUrl,
    textures: MAINE_PBR
  },
  {
    id: 'solon-slate-granite-quarry',
    pastM: 49500,
    lateralM: -52,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 44,
    excludeSideHalfM: 38,
    url: solonQuarryUrl,
    textures: MAINE_PBR
  },
  {
    id: 'bingham-logging-yard',
    pastM: 64000,
    lateralM: 42,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 48,
    excludeSideHalfM: 34,
    url: binghamYardUrl,
    textures: MAINE_PBR
  },
  {
    id: 'wyman-dam-hydro-powerhouse',
    pastM: 72500,
    lateralM: -54,
    yawDeg: 4,
    anchor: 'ground',
    excludeAlongHalfM: 46,
    excludeSideHalfM: 32,
    url: wymanDamUrl,
    textures: MAINE_PBR
  },
  {
    id: 'the-forks-kennebec-trestle',
    pastM: 100610,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 118,
    excludeSideHalfM: 22,
    url: theForksTrestleUrl,
    textures: MAINE_PBR
  },
  {
    id: 'appalachian-pass-south-portal',
    pastM: 109000,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 36,
    excludeSideHalfM: 28,
    url: southPortalUrl,
    textures: MAINE_PBR
  },
  {
    id: 'appalachian-pass-north-portal',
    pastM: 127500,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 36,
    excludeSideHalfM: 28,
    url: northPortalUrl,
    textures: MAINE_PBR
  },
  {
    id: 'appalachian-pass-snow-shed',
    pastM: 127920,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    excludeAlongHalfM: 74,
    excludeSideHalfM: 18,
    url: snowShedUrl,
    textures: MAINE_PBR
  },
  {
    id: 'moose-river-appalachian-viaduct',
    pastM: 130230,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 142,
    excludeSideHalfM: 28,
    url: mooseRiverViaductUrl,
    textures: MAINE_PBR
  },
  {
    id: 'jackman-logging-camp-cabins',
    pastM: 145200,
    lateralM: -42,
    yawDeg: -5,
    anchor: 'ground',
    excludeAlongHalfM: 38,
    excludeSideHalfM: 30,
    url: jackmanCabinsUrl,
    textures: MAINE_PBR
  }
]
