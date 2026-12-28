// Dedicated per-leg Northeast Corridor flagship landmarks (New Haven <-> Providence).
// Built via Blender 5.3 + Meshopt (`node tools/asset-studio/build-leg-landmarks.mjs --leg new-haven-providence`).
// 2K UASTC KTX2 PBR maps built via `uv run tools/asset-studio/build-new-haven-providence-textures{,-ext}.py`.
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`; 0 bytes in Shared boot).
import type { LegLandmark } from '../../../world/measuredLine'

import connecticutRiverBridgeUrl from './landmarks/connecticut-river-bridge.glb?url'
import thamesRiverBridgeUrl from './landmarks/thames-river-bridge.glb?url'
import goldStarBridgeUrl from './landmarks/gold-star-bridge.glb?url'
import mysticRiverBasculeUrl from './landmarks/mystic-river-bascule.glb?url'
import newLondonUnionStationUrl from './landmarks/new-london-union-station.glb?url'
import westerlyDepotUrl from './landmarks/westerly-depot.glb?url'
import kingstonDepotUrl from './landmarks/kingston-depot.glb?url'
import coastalMillComplexUrl from './landmarks/coastal-mill-complex.glb?url'
import coastalChurchSteepleUrl from './landmarks/coastal-church-steeple.glb?url'
import coastalMarinaBoathouseUrl from './landmarks/coastal-marina-boathouse.glb?url'

import nhpRivetedSteelAlbedo from './landmarks/nhp_riveted_steel_albedo.ktx2?url'
import nhpRivetedSteelNormal from './landmarks/nhp_riveted_steel_normal.ktx2?url'
import nhpRivetedSteelRoughness from './landmarks/nhp_riveted_steel_roughness.ktx2?url'
import nhpLiftSteelAlbedo from './landmarks/nhp_lift_steel_albedo.ktx2?url'
import nhpLiftSteelNormal from './landmarks/nhp_lift_steel_normal.ktx2?url'
import nhpLiftSteelRoughness from './landmarks/nhp_lift_steel_roughness.ktx2?url'
import nhpGranitePierAlbedo from './landmarks/nhp_granite_pier_albedo.ktx2?url'
import nhpGranitePierNormal from './landmarks/nhp_granite_pier_normal.ktx2?url'
import nhpGranitePierRoughness from './landmarks/nhp_granite_pier_roughness.ktx2?url'
import nhpWeatheredConcreteAlbedo from './landmarks/nhp_weathered_concrete_albedo.ktx2?url'
import nhpWeatheredConcreteNormal from './landmarks/nhp_weathered_concrete_normal.ktx2?url'
import nhpWeatheredConcreteRoughness from './landmarks/nhp_weathered_concrete_roughness.ktx2?url'
import nhpDeckBallastAlbedo from './landmarks/nhp_deck_ballast_albedo.ktx2?url'
import nhpDeckBallastNormal from './landmarks/nhp_deck_ballast_normal.ktx2?url'
import nhpDeckBallastRoughness from './landmarks/nhp_deck_ballast_roughness.ktx2?url'
import nhpRedBrickAlbedo from './landmarks/nhp_red_brick_albedo.ktx2?url'
import nhpRedBrickNormal from './landmarks/nhp_red_brick_normal.ktx2?url'
import nhpRedBrickRoughness from './landmarks/nhp_red_brick_roughness.ktx2?url'
import nhpClapboardWoodAlbedo from './landmarks/nhp_clapboard_wood_albedo.ktx2?url'
import nhpClapboardWoodNormal from './landmarks/nhp_clapboard_wood_normal.ktx2?url'
import nhpClapboardWoodRoughness from './landmarks/nhp_clapboard_wood_roughness.ktx2?url'
import nhpSlateShingleAlbedo from './landmarks/nhp_slate_shingle_albedo.ktx2?url'
import nhpSlateShingleNormal from './landmarks/nhp_slate_shingle_normal.ktx2?url'
import nhpSlateShingleRoughness from './landmarks/nhp_slate_shingle_roughness.ktx2?url'
import nhpCoastalRiprapAlbedo from './landmarks/nhp_coastal_riprap_albedo.ktx2?url'
import nhpCoastalRiprapNormal from './landmarks/nhp_coastal_riprap_normal.ktx2?url'
import nhpCoastalRiprapRoughness from './landmarks/nhp_coastal_riprap_roughness.ktx2?url'
import nhpMarinaTimberAlbedo from './landmarks/nhp_marina_timber_albedo.ktx2?url'
import nhpMarinaTimberNormal from './landmarks/nhp_marina_timber_normal.ktx2?url'
import nhpMarinaTimberRoughness from './landmarks/nhp_marina_timber_roughness.ktx2?url'
import nhpCopperPatinaAlbedo from './landmarks/nhp_copper_patina_albedo.ktx2?url'
import nhpCopperPatinaNormal from './landmarks/nhp_copper_patina_normal.ktx2?url'
import nhpCopperPatinaRoughness from './landmarks/nhp_copper_patina_roughness.ktx2?url'

const textures: NonNullable<LegLandmark['textures']> = {
  nhp_riveted_steel: { albedo: nhpRivetedSteelAlbedo, normal: nhpRivetedSteelNormal, roughness: nhpRivetedSteelRoughness },
  nhp_lift_steel: { albedo: nhpLiftSteelAlbedo, normal: nhpLiftSteelNormal, roughness: nhpLiftSteelRoughness },
  nhp_granite_pier: { albedo: nhpGranitePierAlbedo, normal: nhpGranitePierNormal, roughness: nhpGranitePierRoughness },
  nhp_weathered_concrete: { albedo: nhpWeatheredConcreteAlbedo, normal: nhpWeatheredConcreteNormal, roughness: nhpWeatheredConcreteRoughness },
  nhp_deck_ballast: { albedo: nhpDeckBallastAlbedo, normal: nhpDeckBallastNormal, roughness: nhpDeckBallastRoughness },
  nhp_red_brick: { albedo: nhpRedBrickAlbedo, normal: nhpRedBrickNormal, roughness: nhpRedBrickRoughness },
  nhp_clapboard_wood: { albedo: nhpClapboardWoodAlbedo, normal: nhpClapboardWoodNormal, roughness: nhpClapboardWoodRoughness },
  nhp_slate_shingle: { albedo: nhpSlateShingleAlbedo, normal: nhpSlateShingleNormal, roughness: nhpSlateShingleRoughness },
  nhp_coastal_riprap: { albedo: nhpCoastalRiprapAlbedo, normal: nhpCoastalRiprapNormal, roughness: nhpCoastalRiprapRoughness },
  nhp_marina_timber: { albedo: nhpMarinaTimberAlbedo, normal: nhpMarinaTimberNormal, roughness: nhpMarinaTimberRoughness },
  nhp_copper_patina: { albedo: nhpCopperPatinaAlbedo, normal: nhpCopperPatinaNormal, roughness: nhpCopperPatinaRoughness },
}

export const LANDMARKS: readonly LegLandmark[] = [
  {
    id: 'connecticut-river-bridge',
    pastM: 55856,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludePiers: true,
    excludeAlongHalfM: 248,
    excludeSideHalfM: 18,
    url: connecticutRiverBridgeUrl,
    textures
  },
  {
    id: 'coastal-marina-boathouse',
    pastM: 55350,
    lateralM: 95,
    yawDeg: 180,
    anchor: 'water',
    excludeAlongHalfM: 24,
    excludeSideHalfM: 24,
    url: coastalMarinaBoathouseUrl,
    textures
  },
  {
    id: 'new-london-union-station',
    pastM: 81880,
    lateralM: -34,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 34,
    excludeSideHalfM: 18,
    url: newLondonUnionStationUrl,
    textures
  },
  {
    id: 'thames-river-bridge',
    pastM: 83521,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludePiers: true,
    excludeAlongHalfM: 220,
    excludeSideHalfM: 20,
    url: thamesRiverBridgeUrl,
    textures
  },
  {
    id: 'gold-star-bridge',
    pastM: 83521,
    lateralM: 215,
    yawDeg: 0,
    anchor: 'water',
    excludeAlongHalfM: 270,
    excludeSideHalfM: 22,
    url: goldStarBridgeUrl,
    textures
  },
  {
    id: 'mystic-river-bascule',
    pastM: 96470,
    lateralM: 0,
    yawDeg: 0,
    anchor: 'rail',
    followTrack: true,
    excludePiers: true,
    excludeAlongHalfM: 70,
    excludeSideHalfM: 16,
    url: mysticRiverBasculeUrl,
    textures
  },
  {
    id: 'coastal-church-steeple',
    pastM: 102740,
    lateralM: 68,
    yawDeg: 90,
    anchor: 'ground',
    excludeAlongHalfM: 20,
    excludeSideHalfM: 14,
    url: coastalChurchSteepleUrl,
    textures
  },
  {
    id: 'westerly-depot',
    pastM: 111080,
    lateralM: -28,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 24,
    excludeSideHalfM: 14,
    url: westerlyDepotUrl,
    textures
  },
  {
    id: 'kingston-depot',
    pastM: 138120,
    lateralM: 32,
    yawDeg: 180,
    anchor: 'ground',
    excludeAlongHalfM: 22,
    excludeSideHalfM: 12,
    url: kingstonDepotUrl,
    textures
  },
  {
    id: 'coastal-mill-complex',
    pastM: 160340,
    lateralM: -58,
    yawDeg: 0,
    anchor: 'ground',
    excludeAlongHalfM: 36,
    excludeSideHalfM: 22,
    url: coastalMillComplexUrl,
    textures
  }
]
