// Dedicated per-leg Northeast Corridor flagship landmarks (New York Penn <-> New Haven Union).
// Built via Blender 5.3 + Meshopt (`node tools/asset-studio/build-leg-landmarks.mjs --leg penn-new-haven`).
// 2K UASTC KTX2 PBR maps built via `uv run tools/asset-studio/build-penn-new-haven-textures.py`.
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`; 0 bytes in Shared boot).
import type { LegLandmark } from '../../../world/measuredLine'

import hellGateBridgeUrl from './landmarks/hell-gate-bridge.glb?url'
import devonHousatonicBridgeUrl from './landmarks/devon-housatonic-bridge.glb?url'
import bronxRiverBridgeUrl from './landmarks/bronx-river-bridge.glb?url'
import cosCobBasculeBridgeUrl from './landmarks/cos-cob-bascule-bridge.glb?url'
import norwalkSwingBridgeUrl from './landmarks/norwalk-swing-bridge.glb?url'
import saugatuckBasculeBridgeUrl from './landmarks/saugatuck-bascule-bridge.glb?url'
import bridgeportPequonnockBridgeUrl from './landmarks/bridgeport-pequonnock-bridge.glb?url'
import milfordWepawaugBridgeUrl from './landmarks/milford-wepawaug-bridge.glb?url'
import newRochelleDepotUrl from './landmarks/new-rochelle-depot.glb?url'
import stamfordDepotUrl from './landmarks/stamford-depot.glb?url'
import ctShorelineBoathouseUrl from './landmarks/ct-shoreline-boathouse.glb?url'
import fairfieldBrickMillUrl from './landmarks/fairfield-brick-mill.glb?url'

import pnhHellgateSteelAlbedo from './landmarks/pnh_hellgate_steel_albedo.ktx2?url'
import pnhHellgateSteelNormal from './landmarks/pnh_hellgate_steel_normal.ktx2?url'
import pnhHellgateSteelRoughness from './landmarks/pnh_hellgate_steel_roughness.ktx2?url'
import pnhGraniteViaductAlbedo from './landmarks/pnh_granite_viaduct_albedo.ktx2?url'
import pnhGraniteViaductNormal from './landmarks/pnh_granite_viaduct_normal.ktx2?url'
import pnhGraniteViaductRoughness from './landmarks/pnh_granite_viaduct_roughness.ktx2?url'
import pnhRailSteelAlbedo from './landmarks/pnh_rail_steel_albedo.ktx2?url'
import pnhRailSteelNormal from './landmarks/pnh_rail_steel_normal.ktx2?url'
import pnhRailSteelRoughness from './landmarks/pnh_rail_steel_roughness.ktx2?url'
import pnhWeatheredConcAlbedo from './landmarks/pnh_weathered_conc_albedo.ktx2?url'
import pnhWeatheredConcNormal from './landmarks/pnh_weathered_conc_normal.ktx2?url'
import pnhWeatheredConcRoughness from './landmarks/pnh_weathered_conc_roughness.ktx2?url'
import pnhDeckBallastAlbedo from './landmarks/pnh_deck_ballast_albedo.ktx2?url'
import pnhDeckBallastNormal from './landmarks/pnh_deck_ballast_normal.ktx2?url'
import pnhDeckBallastRoughness from './landmarks/pnh_deck_ballast_roughness.ktx2?url'
import pnhRedBrickAlbedo from './landmarks/pnh_red_brick_albedo.ktx2?url'
import pnhRedBrickNormal from './landmarks/pnh_red_brick_normal.ktx2?url'
import pnhRedBrickRoughness from './landmarks/pnh_red_brick_roughness.ktx2?url'
import pnhBrownstoneAlbedo from './landmarks/pnh_brownstone_albedo.ktx2?url'
import pnhBrownstoneNormal from './landmarks/pnh_brownstone_normal.ktx2?url'
import pnhBrownstoneRoughness from './landmarks/pnh_brownstone_roughness.ktx2?url'
import pnhClapboardWoodAlbedo from './landmarks/pnh_clapboard_wood_albedo.ktx2?url'
import pnhClapboardWoodNormal from './landmarks/pnh_clapboard_wood_normal.ktx2?url'
import pnhClapboardWoodRoughness from './landmarks/pnh_clapboard_wood_roughness.ktx2?url'
import pnhSlateShingleAlbedo from './landmarks/pnh_slate_shingle_albedo.ktx2?url'
import pnhSlateShingleNormal from './landmarks/pnh_slate_shingle_normal.ktx2?url'
import pnhSlateShingleRoughness from './landmarks/pnh_slate_shingle_roughness.ktx2?url'
import pnhCoastalRiprapAlbedo from './landmarks/pnh_coastal_riprap_albedo.ktx2?url'
import pnhCoastalRiprapNormal from './landmarks/pnh_coastal_riprap_normal.ktx2?url'
import pnhCoastalRiprapRoughness from './landmarks/pnh_coastal_riprap_roughness.ktx2?url'
import pnhCopperPatinaAlbedo from './landmarks/pnh_copper_patina_albedo.ktx2?url'
import pnhCopperPatinaNormal from './landmarks/pnh_copper_patina_normal.ktx2?url'
import pnhCopperPatinaRoughness from './landmarks/pnh_copper_patina_roughness.ktx2?url'
import pnhMarinaTimberAlbedo from './landmarks/pnh_marina_timber_albedo.ktx2?url'
import pnhMarinaTimberNormal from './landmarks/pnh_marina_timber_normal.ktx2?url'
import pnhMarinaTimberRoughness from './landmarks/pnh_marina_timber_roughness.ktx2?url'
import pnhGalvCatenaryAlbedo from './landmarks/pnh_galv_catenary_albedo.ktx2?url'
import pnhGalvCatenaryNormal from './landmarks/pnh_galv_catenary_normal.ktx2?url'
import pnhGalvCatenaryRoughness from './landmarks/pnh_galv_catenary_roughness.ktx2?url'

const textures: NonNullable<LegLandmark['textures']> = {
  pnh_hellgate_steel: { albedo: pnhHellgateSteelAlbedo, normal: pnhHellgateSteelNormal, roughness: pnhHellgateSteelRoughness },
  pnh_granite_viaduct: { albedo: pnhGraniteViaductAlbedo, normal: pnhGraniteViaductNormal, roughness: pnhGraniteViaductRoughness },
  pnh_rail_steel: { albedo: pnhRailSteelAlbedo, normal: pnhRailSteelNormal, roughness: pnhRailSteelRoughness },
  pnh_weathered_conc: { albedo: pnhWeatheredConcAlbedo, normal: pnhWeatheredConcNormal, roughness: pnhWeatheredConcRoughness },
  pnh_deck_ballast: { albedo: pnhDeckBallastAlbedo, normal: pnhDeckBallastNormal, roughness: pnhDeckBallastRoughness },
  pnh_red_brick: { albedo: pnhRedBrickAlbedo, normal: pnhRedBrickNormal, roughness: pnhRedBrickRoughness },
  pnh_brownstone: { albedo: pnhBrownstoneAlbedo, normal: pnhBrownstoneNormal, roughness: pnhBrownstoneRoughness },
  pnh_clapboard_wood: { albedo: pnhClapboardWoodAlbedo, normal: pnhClapboardWoodNormal, roughness: pnhClapboardWoodRoughness },
  pnh_slate_shingle: { albedo: pnhSlateShingleAlbedo, normal: pnhSlateShingleNormal, roughness: pnhSlateShingleRoughness },
  pnh_coastal_riprap: { albedo: pnhCoastalRiprapAlbedo, normal: pnhCoastalRiprapNormal, roughness: pnhCoastalRiprapRoughness },
  pnh_copper_patina: { albedo: pnhCopperPatinaAlbedo, normal: pnhCopperPatinaNormal, roughness: pnhCopperPatinaRoughness },
  pnh_marina_timber: { albedo: pnhMarinaTimberAlbedo, normal: pnhMarinaTimberNormal, roughness: pnhMarinaTimberRoughness },
  pnh_galv_catenary: { albedo: pnhGalvCatenaryAlbedo, normal: pnhGalvCatenaryNormal, roughness: pnhGalvCatenaryRoughness },
}

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'hell-gate-bridge',
    pastM: 11563,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 235,
    excludeSideHalfM: 24,
    url: hellGateBridgeUrl,
    textures
  },
  {
    id: 'bronx-river-bridge',
    pastM: 18221,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludePiers: true,
    excludeAlongHalfM: 38,
    excludeSideHalfM: 14,
    url: bronxRiverBridgeUrl,
    textures
  },
  {
    id: 'new-rochelle-depot',
    pastM: 31250,
    lateralM: -32,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 28,
    excludeSideHalfM: 16,
    url: newRochelleDepotUrl,
    textures
  },
  {
    id: 'cos-cob-bascule-bridge',
    pastM: 52736,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludePiers: true,
    excludeAlongHalfM: 170,
    excludeSideHalfM: 18,
    url: cosCobBasculeBridgeUrl,
    textures
  },
  {
    id: 'stamford-depot',
    pastM: 57900,
    lateralM: 34,
    yawDeg: 180,
    anchor: 'ground',
    excludeAlongHalfM: 32,
    excludeSideHalfM: 16,
    url: stamfordDepotUrl,
    textures
  },
  {
    id: 'norwalk-swing-bridge',
    pastM: 71407,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludePiers: true,
    excludeAlongHalfM: 90,
    excludeSideHalfM: 18,
    url: norwalkSwingBridgeUrl,
    textures
  },
  {
    id: 'saugatuck-bascule-bridge',
    pastM: 75918,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludePiers: true,
    excludeAlongHalfM: 74,
    excludeSideHalfM: 16,
    url: saugatuckBasculeBridgeUrl,
    textures
  },
  {
    id: 'fairfield-brick-mill',
    pastM: 83800,
    lateralM: -52,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 38,
    excludeSideHalfM: 22,
    url: fairfieldBrickMillUrl,
    textures
  },
  {
    id: 'bridgeport-pequonnock-bridge',
    pastM: 94349,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludePiers: true,
    excludeAlongHalfM: 124,
    excludeSideHalfM: 18,
    url: bridgeportPequonnockBridgeUrl,
    textures
  },
  {
    id: 'devon-housatonic-bridge',
    pastM: 101826,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludeAlongHalfM: 170,
    excludeSideHalfM: 18,
    url: devonHousatonicBridgeUrl,
    textures
  },
  {
    id: 'milford-wepawaug-bridge',
    pastM: 106817,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludePiers: true,
    excludeAlongHalfM: 28,
    excludeSideHalfM: 14,
    url: milfordWepawaugBridgeUrl,
    textures
  },
  {
    id: 'ct-shoreline-boathouse',
    pastM: 101280,
    lateralM: 84,
    yawDeg: 180,
    anchor: 'water',
    excludeAlongHalfM: 22,
    excludeSideHalfM: 22,
    url: ctShorelineBoathouseUrl,
    textures
  }
]
