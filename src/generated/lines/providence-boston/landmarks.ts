// Dedicated per-leg Northeast Corridor flagship landmarks (Providence <-> Boston South).
// Built via Blender 5.3 + Meshopt (`node tools/asset-studio/build-leg-landmarks.mjs --leg providence-boston`).
// 2K UASTC KTX2 PBR maps built via `uv run tools/asset-studio/build-providence-boston-textures.py`.
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`; 0 bytes in Shared boot).
import type { LegLandmark } from '../../../world/measuredLine'

import cantonViaductUrl from './landmarks/canton-viaduct.glb?url'
import pawtucketMillUrl from './landmarks/pawtucket-central-falls-mill.glb?url'
import attleboroDepotUrl from './landmarks/attleboro-depot.glb?url'
import mansfieldWarehouseUrl from './landmarks/mansfield-mill-warehouse.glb?url'
import neponsetBridgeUrl from './landmarks/hyde-park-neponset-bridge.glb?url'
import route128GarageUrl from './landmarks/route-128-garage-complex.glb?url'
import swCorridorHeadhouseUrl from './landmarks/sw-corridor-headhouse.glb?url'
import backBayBrownstoneUrl from './landmarks/back-bay-brownstone-row.glb?url'

import pbCantonGraniteAlbedo from './landmarks/pb_canton_granite_albedo.ktx2?url'
import pbCantonGraniteNormal from './landmarks/pb_canton_granite_normal.ktx2?url'
import pbCantonGraniteRoughness from './landmarks/pb_canton_granite_roughness.ktx2?url'
import pbCantonRecessAlbedo from './landmarks/pb_canton_recess_albedo.ktx2?url'
import pbCantonRecessNormal from './landmarks/pb_canton_recess_normal.ktx2?url'
import pbCantonRecessRoughness from './landmarks/pb_canton_recess_roughness.ktx2?url'
import pbGraniteCopingAlbedo from './landmarks/pb_granite_coping_albedo.ktx2?url'
import pbGraniteCopingNormal from './landmarks/pb_granite_coping_normal.ktx2?url'
import pbGraniteCopingRoughness from './landmarks/pb_granite_coping_roughness.ktx2?url'
import pbDeckBallastAlbedo from './landmarks/pb_deck_ballast_albedo.ktx2?url'
import pbDeckBallastNormal from './landmarks/pb_deck_ballast_normal.ktx2?url'
import pbDeckBallastRoughness from './landmarks/pb_deck_ballast_roughness.ktx2?url'
import pbRivetedSteelAlbedo from './landmarks/pb_riveted_steel_albedo.ktx2?url'
import pbRivetedSteelNormal from './landmarks/pb_riveted_steel_normal.ktx2?url'
import pbRivetedSteelRoughness from './landmarks/pb_riveted_steel_roughness.ktx2?url'
import pbRedMillBrickAlbedo from './landmarks/pb_red_mill_brick_albedo.ktx2?url'
import pbRedMillBrickNormal from './landmarks/pb_red_mill_brick_normal.ktx2?url'
import pbRedMillBrickRoughness from './landmarks/pb_red_mill_brick_roughness.ktx2?url'
import pbWeatheredConcreteAlbedo from './landmarks/pb_weathered_concrete_albedo.ktx2?url'
import pbWeatheredConcreteNormal from './landmarks/pb_weathered_concrete_normal.ktx2?url'
import pbWeatheredConcreteRoughness from './landmarks/pb_weathered_concrete_roughness.ktx2?url'
import pbSlateRoofAlbedo from './landmarks/pb_slate_roof_albedo.ktx2?url'
import pbSlateRoofNormal from './landmarks/pb_slate_roof_normal.ktx2?url'
import pbSlateRoofRoughness from './landmarks/pb_slate_roof_roughness.ktx2?url'
import pbBrownstoneTrimAlbedo from './landmarks/pb_brownstone_trim_albedo.ktx2?url'
import pbBrownstoneTrimNormal from './landmarks/pb_brownstone_trim_normal.ktx2?url'
import pbBrownstoneTrimRoughness from './landmarks/pb_brownstone_trim_roughness.ktx2?url'
import pbSwCorridorGlassAlbedo from './landmarks/pb_sw_corridor_glass_albedo.ktx2?url'
import pbSwCorridorGlassNormal from './landmarks/pb_sw_corridor_glass_normal.ktx2?url'
import pbSwCorridorGlassRoughness from './landmarks/pb_sw_corridor_glass_roughness.ktx2?url'
import pbCopperPatinaAlbedo from './landmarks/pb_copper_patina_albedo.ktx2?url'
import pbCopperPatinaNormal from './landmarks/pb_copper_patina_normal.ktx2?url'
import pbCopperPatinaRoughness from './landmarks/pb_copper_patina_roughness.ktx2?url'

const textures: NonNullable<LegLandmark['textures']> = {
  pb_canton_granite: { albedo: pbCantonGraniteAlbedo, normal: pbCantonGraniteNormal, roughness: pbCantonGraniteRoughness },
  pb_canton_recess: { albedo: pbCantonRecessAlbedo, normal: pbCantonRecessNormal, roughness: pbCantonRecessRoughness },
  pb_granite_coping: { albedo: pbGraniteCopingAlbedo, normal: pbGraniteCopingNormal, roughness: pbGraniteCopingRoughness },
  pb_deck_ballast: { albedo: pbDeckBallastAlbedo, normal: pbDeckBallastNormal, roughness: pbDeckBallastRoughness },
  pb_riveted_steel: { albedo: pbRivetedSteelAlbedo, normal: pbRivetedSteelNormal, roughness: pbRivetedSteelRoughness },
  pb_red_mill_brick: { albedo: pbRedMillBrickAlbedo, normal: pbRedMillBrickNormal, roughness: pbRedMillBrickRoughness },
  pb_weathered_concrete: { albedo: pbWeatheredConcreteAlbedo, normal: pbWeatheredConcreteNormal, roughness: pbWeatheredConcreteRoughness },
  pb_slate_roof: { albedo: pbSlateRoofAlbedo, normal: pbSlateRoofNormal, roughness: pbSlateRoofRoughness },
  pb_brownstone_trim: { albedo: pbBrownstoneTrimAlbedo, normal: pbBrownstoneTrimNormal, roughness: pbBrownstoneTrimRoughness },
  pb_sw_corridor_glass: { albedo: pbSwCorridorGlassAlbedo, normal: pbSwCorridorGlassNormal, roughness: pbSwCorridorGlassRoughness },
  pb_copper_patina: { albedo: pbCopperPatinaAlbedo, normal: pbCopperPatinaNormal, roughness: pbCopperPatinaRoughness },
}

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'pawtucket-central-falls-mill',
    pastM: 7100,
    lateralM: -48,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 38,
    excludeSideHalfM: 22,
    url: pawtucketMillUrl,
    textures
  },
  {
    id: 'attleboro-depot',
    pastM: 18200,
    lateralM: 32,
    yawDeg: 180,
    anchor: 'ground',
    excludeAlongHalfM: 26,
    excludeSideHalfM: 14,
    url: attleboroDepotUrl,
    textures
  },
  {
    id: 'mansfield-mill-warehouse',
    pastM: 29700,
    lateralM: -42,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 30,
    excludeSideHalfM: 18,
    url: mansfieldWarehouseUrl,
    textures
  },
  {
    id: 'canton-viaduct',
    pastM: 45347,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 118,
    excludeSideHalfM: 16,
    url: cantonViaductUrl,
    textures
  },
  {
    id: 'hyde-park-neponset-bridge',
    pastM: 49790,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludePiers: true,
    excludeAlongHalfM: 30,
    excludeSideHalfM: 14,
    url: neponsetBridgeUrl,
    textures
  },
  {
    id: 'route-128-garage-complex',
    pastM: 51200,
    lateralM: -52,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 46,
    excludeSideHalfM: 24,
    url: route128GarageUrl,
    textures
  },
  {
    id: 'sw-corridor-headhouse',
    pastM: 61800,
    lateralM: 36,
    yawDeg: 180,
    anchor: 'ground',
    excludeAlongHalfM: 18,
    excludeSideHalfM: 14,
    url: swCorridorHeadhouseUrl,
    textures
  },
  {
    id: 'back-bay-brownstone-row',
    pastM: 65800,
    lateralM: -38,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 32,
    excludeSideHalfM: 18,
    url: backBayBrownstoneUrl,
    textures
  }
]
