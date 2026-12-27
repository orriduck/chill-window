// Dedicated per-leg California Zephyr / BNSF Brush Subdivision landmarks (Denver Union, CO <-> Fort Morgan, CO).
// Built via Blender 5.3 + Meshopt (`denver_union_fort_morgan_landmarks.py`) paired with lazy 2048x2048 UASTC
// KTX2 PBR texture families (`build-denver-union-textures.py`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`;
// 0 bytes added to Shared boot or Initial JS).
import type { LegLandmark } from '../../../world/measuredLine'

import southPlatteI25Url from './landmarks/south-platte-i25-viaduct.glb?url'
import globevilleI70Url from './landmarks/globeville-i70-rail-bridge.glb?url'
import sandCreekViaductUrl from './landmarks/sand-creek-commerce-city-viaduct.glb?url'
import i76BridgeUrl from './landmarks/i76-commerce-city-bridge.glb?url'
import barrLakeBridgeUrl from './landmarks/barr-lake-canal-bridge.glb?url'
import boxElderBridgeUrl from './landmarks/box-elder-creek-hudson-bridge.glb?url'
import kiowaCreekBridgeUrl from './landmarks/kiowa-creek-wiggins-bridge.glb?url'
import bijouCreekViaductUrl from './landmarks/bijou-creek-viaduct.glb?url'
import lodoWarehouseUrl from './landmarks/denver-lodo-brick-warehouse.glb?url'
import refineryUrl from './landmarks/commerce-city-refinery-complex.glb?url'
import yardShopUrl from './landmarks/front-range-bnsf-yard-shop.glb?url'
import grainTerminalUrl from './landmarks/front-range-grain-terminal.glb?url'
import coopSilosUrl from './landmarks/front-range-coop-silos.glb?url'
import brickMainStUrl from './landmarks/front-range-brick-main-st.glb?url'
import cattleRanchUrl from './landmarks/front-range-cattle-ranch.glb?url'
import waterTowerUrl from './landmarks/front-range-water-tower.glb?url'

import frLodoBrickAlb from './landmarks/textures/fr-lodo-brick_albedo.ktx2?url'
import frLodoBrickNrm from './landmarks/textures/fr-lodo-brick_normal.ktx2?url'
import frLodoBrickRgh from './landmarks/textures/fr-lodo-brick_roughness.ktx2?url'

import frLimestoneAlb from './landmarks/textures/fr-beaux-limestone_albedo.ktx2?url'
import frLimestoneNrm from './landmarks/textures/fr-beaux-limestone_normal.ktx2?url'
import frLimestoneRgh from './landmarks/textures/fr-beaux-limestone_roughness.ktx2?url'

import frSandstoneAlb from './landmarks/textures/fr-sandstone-red_albedo.ktx2?url'
import frSandstoneNrm from './landmarks/textures/fr-sandstone-red_normal.ktx2?url'
import frSandstoneRgh from './landmarks/textures/fr-sandstone-red_roughness.ktx2?url'

import frBridgeSteelAlb from './landmarks/textures/fr-bridge-steel_albedo.ktx2?url'
import frBridgeSteelNrm from './landmarks/textures/fr-bridge-steel_normal.ktx2?url'
import frBridgeSteelRgh from './landmarks/textures/fr-bridge-steel_roughness.ktx2?url'

import frBridgeConcAlb from './landmarks/textures/fr-bridge-concrete_albedo.ktx2?url'
import frBridgeConcNrm from './landmarks/textures/fr-bridge-concrete_normal.ktx2?url'
import frBridgeConcRgh from './landmarks/textures/fr-bridge-concrete_roughness.ktx2?url'

import frHighwayDeckAlb from './landmarks/textures/fr-highway-deck_albedo.ktx2?url'
import frHighwayDeckNrm from './landmarks/textures/fr-highway-deck_normal.ktx2?url'
import frHighwayDeckRgh from './landmarks/textures/fr-highway-deck_roughness.ktx2?url'

import frRefineryAlb from './landmarks/textures/fr-refinery-steel_albedo.ktx2?url'
import frRefineryNrm from './landmarks/textures/fr-refinery-steel_normal.ktx2?url'
import frRefineryRgh from './landmarks/textures/fr-refinery-steel_roughness.ktx2?url'

import frSiloConcAlb from './landmarks/textures/fr-silo-concrete_albedo.ktx2?url'
import frSiloConcNrm from './landmarks/textures/fr-silo-concrete_normal.ktx2?url'
import frSiloConcRgh from './landmarks/textures/fr-silo-concrete_roughness.ktx2?url'

import frCorrSteelAlb from './landmarks/textures/fr-corrugated-steel_albedo.ktx2?url'
import frCorrSteelNrm from './landmarks/textures/fr-corrugated-steel_normal.ktx2?url'
import frCorrSteelRgh from './landmarks/textures/fr-corrugated-steel_roughness.ktx2?url'

import frTimberAlb from './landmarks/textures/fr-ranch-timber_albedo.ktx2?url'
import frTimberNrm from './landmarks/textures/fr-ranch-timber_normal.ktx2?url'
import frTimberRgh from './landmarks/textures/fr-ranch-timber_roughness.ktx2?url'

import frRoofSlateAlb from './landmarks/textures/fr-roof-slate_albedo.ktx2?url'
import frRoofSlateNrm from './landmarks/textures/fr-roof-slate_normal.ktx2?url'
import frRoofSlateRgh from './landmarks/textures/fr-roof-slate_roughness.ktx2?url'

import frSoilAlb from './landmarks/textures/fr-front-range-soil_albedo.ktx2?url'
import frSoilNrm from './landmarks/textures/fr-front-range-soil_normal.ktx2?url'
import frSoilRgh from './landmarks/textures/fr-front-range-soil_roughness.ktx2?url'

const FR_PBR: NonNullable<LegLandmark['textures']> = {
  fr_lodo_brick: { albedo: frLodoBrickAlb, normal: frLodoBrickNrm, roughness: frLodoBrickRgh },
  fr_beaux_limestone: { albedo: frLimestoneAlb, normal: frLimestoneNrm, roughness: frLimestoneRgh },
  fr_sandstone_red: { albedo: frSandstoneAlb, normal: frSandstoneNrm, roughness: frSandstoneRgh },
  fr_bridge_steel: { albedo: frBridgeSteelAlb, normal: frBridgeSteelNrm, roughness: frBridgeSteelRgh },
  fr_bridge_concrete: { albedo: frBridgeConcAlb, normal: frBridgeConcNrm, roughness: frBridgeConcRgh },
  fr_highway_deck: { albedo: frHighwayDeckAlb, normal: frHighwayDeckNrm, roughness: frHighwayDeckRgh },
  fr_refinery_steel: { albedo: frRefineryAlb, normal: frRefineryNrm, roughness: frRefineryRgh },
  fr_silo_concrete: { albedo: frSiloConcAlb, normal: frSiloConcNrm, roughness: frSiloConcRgh },
  fr_corrugated_steel: { albedo: frCorrSteelAlb, normal: frCorrSteelNrm, roughness: frCorrSteelRgh },
  fr_ranch_timber: { albedo: frTimberAlb, normal: frTimberNrm, roughness: frTimberRgh },
  fr_roof_slate: { albedo: frRoofSlateAlb, normal: frRoofSlateNrm, roughness: frRoofSlateRgh },
  fr_front_range_soil: { albedo: frSoilAlb, normal: frSoilNrm, roughness: frSoilRgh }
}

const bridge = (id: string, pastM: number, halfM: number, url: string): LegLandmark => ({
  id,
  pastM,
  lateralM: 0,
  yawDeg: 0,
  anchor: 'rail',
  excludeAlongHalfM: halfM,
  excludeSideHalfM: 18,
  url,
  textures: FR_PBR
})

const site = (
  id: string,
  pastM: number,
  lateralM: number,
  yawDeg: number,
  alongHalfM: number,
  sideHalfM: number,
  url: string
): LegLandmark => ({
  id,
  pastM,
  lateralM,
  yawDeg,
  anchor: 'ground',
  excludeAlongHalfM: alongHalfM,
  excludeSideHalfM: sideHalfM,
  url,
  textures: FR_PBR
})

export const LANDMARKS: readonly LegLandmark[] = [
  // === 1. Denver RiNo / Globeville / South Platte River & I-25 Corridor (2.2 - 5.5 km) ===
  site('denver-rino-brick-warehouse-south', 2280, -62, 0, 26, 18, lodoWarehouseUrl),
  site('denver-north-bnsf-yard-shop', 2840, 66, 0, 44, 20, yardShopUrl),
  bridge('south-platte-i25-viaduct', 3418, 56, southPlatteI25Url),
  site('globeville-brick-warehouse', 4320, -68, 180, 26, 18, lodoWarehouseUrl),
  bridge('globeville-i70-rail-bridge', 5038, 28, globevilleI70Url),

  // === 2. Commerce City Refinery, Sand Creek Viaduct & I-76 Corridor (6.8 - 11.5 km) ===
  site('commerce-city-refinery-west', 7050, -92, 0, 38, 30, refineryUrl),
  bridge('sand-creek-commerce-city-viaduct', 7790, 66, sandCreekViaductUrl),
  site('commerce-city-refinery-east', 8380, -96, 180, 38, 30, refineryUrl),
  bridge('i76-commerce-city-bridge', 9058, 30, i76BridgeUrl),
  site('commerce-city-bnsf-shop', 10420, 68, 0, 44, 20, yardShopUrl),

  // === 3. Derby / Irondale / Barr Lake & Burlington Canal (16 - 30 km) ===
  site('derby-grain-terminal', 16240, -66, 180, 34, 20, grainTerminalUrl),
  site('irondale-water-tower', 19450, 148, 0, 14, 14, waterTowerUrl),
  bridge('barr-lake-canal-bridge', 25642, 30, barrLakeBridgeUrl),
  site('barr-lake-front-range-ranch', 29800, 88, 90, 28, 24, cattleRanchUrl),

  // === 4. Hudson, CO & Box Elder Creek Crossing (46 - 52 km) ===
  site('hudson-bnsf-rail-shop', 46200, 66, 0, 44, 20, yardShopUrl),
  site('hudson-brick-main-st', 47620, -94, 0, 26, 15, brickMainStUrl),
  site('hudson-water-tower', 47960, -158, 0, 14, 14, waterTowerUrl),
  site('hudson-grain-terminal', 48540, 64, 0, 34, 20, grainTerminalUrl),
  bridge('box-elder-creek-hudson-bridge', 51215, 38, boxElderBridgeUrl),

  // === 5. Keenesburg & Roggen Front Range Plains (58 - 84 km) ===
  site('keenesburg-brick-main-st', 59120, -96, 0, 26, 15, brickMainStUrl),
  site('keenesburg-coop-silos', 59680, 66, 0, 28, 18, coopSilosUrl),
  site('keenesburg-water-tower', 60120, -162, 0, 14, 14, waterTowerUrl),
  site('roggen-front-range-ranch', 74800, 86, 0, 28, 24, cattleRanchUrl),
  site('roggen-coop-silos', 79420, -66, 180, 28, 18, coopSilosUrl),

  // === 6. Wiggins, Kiowa Creek & Bijou Creek Viaduct (96 - 108 km) ===
  site('wiggins-brick-main-st', 96420, -96, 0, 26, 15, brickMainStUrl),
  site('wiggins-grain-terminal', 96940, 64, 0, 34, 20, grainTerminalUrl),
  site('wiggins-water-tower', 97360, -164, 0, 14, 14, waterTowerUrl),
  bridge('kiowa-creek-wiggins-bridge', 100487, 46, kiowaCreekBridgeUrl),
  bridge('bijou-creek-viaduct', 105642, 70, bijouCreekViaductUrl),

  // === 7. Fort Morgan West Approach (cleanly west of Fort Morgan 2 km kit rim at 123,564 m) ===
  site('fort-morgan-west-ranch', 117800, 88, 180, 28, 24, cattleRanchUrl),
  site('fort-morgan-west-coop-silos', 121950, -66, 180, 28, 18, coopSilosUrl),
  site('fort-morgan-west-yard-shop', 122820, 64, 0, 44, 20, yardShopUrl)
]
