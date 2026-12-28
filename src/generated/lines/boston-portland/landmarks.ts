// Dedicated per-leg Boston North -> Portland Downeaster landmarks (`boston-portland`).
// Built via Blender 5.3 + Meshopt (`boston_portland_landmarks.py`)
// + 2048x2048 UASTC KTX2 PBR maps (`build-boston-portland-textures.py`).
// Asset class: Leg (strictly lazy-loaded per leg via Vite ?url imports; 0 bytes in Shared boot / Initial JS).
import type { LegLandmark } from '../../../world/measuredLine'

import lawrenceMillUrl from './landmarks/lawrence-brick-mill-complex.glb?url'
import merrimackBridgeUrl from './landmarks/merrimack-river-haverhill-bridge.glb?url'
import haverhillBlockUrl from './landmarks/haverhill-brick-depot-block.glb?url'
import exeterHallUrl from './landmarks/exeter-phillips-brick-hall.glb?url'
import durhamTowerUrl from './landmarks/durham-unh-clock-tower.glb?url'
import doverMillUrl from './landmarks/dover-cocheco-mill-complex.glb?url'
import doverBridgeUrl from './landmarks/dover-salmon-falls-bridge.glb?url'
import wellsBarnsUrl from './landmarks/wells-coastal-saltbox-barns.glb?url'
import sacoMillUrl from './landmarks/saco-pepperell-mill-complex.glb?url'
import sacoBridgeUrl from './landmarks/saco-river-rail-bridge.glb?url'
import oobPierUrl from './landmarks/old-orchard-beach-pier.glb?url'
import portlandWharfUrl from './landmarks/portland-fore-river-warehouse.glb?url'

import brickAlbedo from './landmarks/bp_merrimack_mill_brick_albedo.ktx2?url'
import brickNormal from './landmarks/bp_merrimack_mill_brick_normal.ktx2?url'
import brickRough from './landmarks/bp_merrimack_mill_brick_roughness.ktx2?url'

import graniteAlbedo from './landmarks/bp_new_england_granite_albedo.ktx2?url'
import graniteNormal from './landmarks/bp_new_england_granite_normal.ktx2?url'
import graniteRough from './landmarks/bp_new_england_granite_roughness.ktx2?url'

import steelAlbedo from './landmarks/bp_riveted_bridge_steel_albedo.ktx2?url'
import steelNormal from './landmarks/bp_riveted_bridge_steel_normal.ktx2?url'
import steelRough from './landmarks/bp_riveted_bridge_steel_roughness.ktx2?url'

import cedarAlbedo from './landmarks/bp_coastal_cedar_shingle_albedo.ktx2?url'
import cedarNormal from './landmarks/bp_coastal_cedar_shingle_normal.ktx2?url'
import cedarRough from './landmarks/bp_coastal_cedar_shingle_roughness.ktx2?url'

import timberAlbedo from './landmarks/bp_oob_pier_timber_albedo.ktx2?url'
import timberNormal from './landmarks/bp_oob_pier_timber_normal.ktx2?url'
import timberRough from './landmarks/bp_oob_pier_timber_roughness.ktx2?url'

import slateAlbedo from './landmarks/bp_slate_hip_roof_albedo.ktx2?url'
import slateNormal from './landmarks/bp_slate_hip_roof_normal.ktx2?url'
import slateRough from './landmarks/bp_slate_hip_roof_roughness.ktx2?url'

import whiteAlbedo from './landmarks/bp_georgian_white_trim_albedo.ktx2?url'
import whiteNormal from './landmarks/bp_georgian_white_trim_normal.ktx2?url'
import whiteRough from './landmarks/bp_georgian_white_trim_roughness.ktx2?url'

import zincAlbedo from './landmarks/bp_standing_seam_zinc_albedo.ktx2?url'
import zincNormal from './landmarks/bp_standing_seam_zinc_normal.ktx2?url'
import zincRough from './landmarks/bp_standing_seam_zinc_roughness.ktx2?url'

import barnAlbedo from './landmarks/bp_red_barn_timber_albedo.ktx2?url'
import barnNormal from './landmarks/bp_red_barn_timber_normal.ktx2?url'
import barnRough from './landmarks/bp_red_barn_timber_roughness.ktx2?url'

import riprapAlbedo from './landmarks/bp_granite_riprap_albedo.ktx2?url'
import riprapNormal from './landmarks/bp_granite_riprap_normal.ktx2?url'
import riprapRough from './landmarks/bp_granite_riprap_roughness.ktx2?url'

import concreteAlbedo from './landmarks/bp_weathered_concrete_albedo.ktx2?url'
import concreteNormal from './landmarks/bp_weathered_concrete_normal.ktx2?url'
import concreteRough from './landmarks/bp_weathered_concrete_roughness.ktx2?url'

import cobbleAlbedo from './landmarks/bp_brick_cobble_apron_albedo.ktx2?url'
import cobbleNormal from './landmarks/bp_brick_cobble_apron_normal.ktx2?url'
import cobbleRough from './landmarks/bp_brick_cobble_apron_roughness.ktx2?url'

const BP_PBR: NonNullable<LegLandmark['textures']> = {
  bp_merrimack_mill_brick: { albedo: brickAlbedo, normal: brickNormal, roughness: brickRough, repeat: [1, 1] },
  bp_new_england_granite: { albedo: graniteAlbedo, normal: graniteNormal, roughness: graniteRough, repeat: [1, 1] },
  bp_riveted_bridge_steel: { albedo: steelAlbedo, normal: steelNormal, roughness: steelRough, repeat: [1, 1] },
  bp_coastal_cedar_shingle: { albedo: cedarAlbedo, normal: cedarNormal, roughness: cedarRough, repeat: [1, 1] },
  bp_oob_pier_timber: { albedo: timberAlbedo, normal: timberNormal, roughness: timberRough, repeat: [1, 1] },
  bp_slate_hip_roof: { albedo: slateAlbedo, normal: slateNormal, roughness: slateRough, repeat: [1, 1] },
  bp_georgian_white_trim: { albedo: whiteAlbedo, normal: whiteNormal, roughness: whiteRough, repeat: [1, 1] },
  bp_standing_seam_zinc: { albedo: zincAlbedo, normal: zincNormal, roughness: zincRough, repeat: [1, 1] },
  bp_red_barn_timber: { albedo: barnAlbedo, normal: barnNormal, roughness: barnRough, repeat: [1, 1] },
  bp_granite_riprap: { albedo: riprapAlbedo, normal: riprapNormal, roughness: riprapRough, repeat: [1, 1] },
  bp_weathered_concrete: { albedo: concreteAlbedo, normal: concreteNormal, roughness: concreteRough, repeat: [1, 1] },
  bp_brick_cobble_apron: { albedo: cobbleAlbedo, normal: cobbleNormal, roughness: cobbleRough, repeat: [1, 1] }
}

export const LANDMARKS: readonly LegLandmark[] = [
  { id: 'lawrence-brick-mill-complex', pastM: 51700, lateralM: 48, yawDeg: -6, anchor: 'ground', excludeAlongHalfM: 38, excludeSideHalfM: 22, url: lawrenceMillUrl, textures: BP_PBR },
  { id: 'merrimack-river-haverhill-bridge', pastM: 61780, lateralM: 0, yawDeg: 0, anchor: 'rail', excludeAlongHalfM: 136, excludeSideHalfM: 20, url: merrimackBridgeUrl, textures: BP_PBR },
  { id: 'haverhill-brick-depot-block', pastM: 62200, lateralM: -44, yawDeg: 4, anchor: 'ground', excludeAlongHalfM: 24, excludeSideHalfM: 18, url: haverhillBlockUrl, textures: BP_PBR },
  { id: 'exeter-phillips-brick-hall', pastM: 90200, lateralM: 46, yawDeg: -4, anchor: 'ground', excludeAlongHalfM: 24, excludeSideHalfM: 18, url: exeterHallUrl, textures: BP_PBR },
  { id: 'durham-unh-clock-tower', pastM: 108400, lateralM: -48, yawDeg: 6, anchor: 'ground', excludeAlongHalfM: 24, excludeSideHalfM: 18, url: durhamTowerUrl, textures: BP_PBR },
  { id: 'dover-cocheco-mill-complex', pastM: 116900, lateralM: 52, yawDeg: -5, anchor: 'ground', excludeAlongHalfM: 32, excludeSideHalfM: 22, url: doverMillUrl, textures: BP_PBR },
  { id: 'dover-salmon-falls-bridge', pastM: 117350, lateralM: 0, yawDeg: 0, anchor: 'rail', excludeAlongHalfM: 50, excludeSideHalfM: 16, url: doverBridgeUrl, textures: BP_PBR },
  { id: 'wells-coastal-saltbox-barns', pastM: 143900, lateralM: -48, yawDeg: 10, anchor: 'ground', excludeAlongHalfM: 22, excludeSideHalfM: 18, url: wellsBarnsUrl, textures: BP_PBR },
  { id: 'saco-river-rail-bridge', pastM: 169050, lateralM: 0, yawDeg: 0, anchor: 'rail', excludeAlongHalfM: 110, excludeSideHalfM: 20, url: sacoBridgeUrl, textures: BP_PBR },
  { id: 'saco-pepperell-mill-complex', pastM: 169350, lateralM: -54, yawDeg: 5, anchor: 'ground', excludeAlongHalfM: 36, excludeSideHalfM: 22, url: sacoMillUrl, textures: BP_PBR },
  { id: 'old-orchard-beach-pier', pastM: 175800, lateralM: -68, yawDeg: 90, anchor: 'ground', excludeAlongHalfM: 18, excludeSideHalfM: 46, url: oobPierUrl, textures: BP_PBR },
  { id: 'portland-fore-river-warehouse', pastM: 193400, lateralM: 52, yawDeg: -4, anchor: 'ground', excludeAlongHalfM: 32, excludeSideHalfM: 20, url: portlandWharfUrl, textures: BP_PBR }
]
