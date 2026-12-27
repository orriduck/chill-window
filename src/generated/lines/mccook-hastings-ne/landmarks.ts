// Dedicated per-leg California Zephyr / BNSF Hastings Subdivision landmarks (McCook <-> Hastings, NE).
// Built via Blender 5.3 + Meshopt (`mccook_hastings_ne_landmarks.py`) paired with lazy 2048x2048 UASTC
// KTX2 PBR texture families (`build-mccook-textures.py`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`;
// 0 bytes added to Shared boot or Initial JS).
import type { LegLandmark } from '../../../world/measuredLine'

import redWillowBridgeUrl from './landmarks/red-willow-creek-bridge.glb?url'
import coonCreekBridgeUrl from './landmarks/coon-creek-indianola-bridge.glb?url'
import medicineCreekBridgeUrl from './landmarks/medicine-creek-cambridge-bridge.glb?url'
import muddyCreekBridgeUrl from './landmarks/muddy-creek-arapahoe-bridge.glb?url'
import turkeyCreekBridgeUrl from './landmarks/turkey-creek-oxford-bridge.glb?url'
import sandCreekBridgeUrl from './landmarks/sand-creek-kenesaw-bridge.glb?url'
import grainElevatorUrl from './landmarks/concrete-grain-elevator-complex.glb?url'
import coopSilosUrl from './landmarks/coop-steel-silo-battery.glb?url'
import brickMainStUrl from './landmarks/nebraska-brick-main-st-block.glb?url'
import yardShopUrl from './landmarks/bnsf-yard-shop-and-hoppers.glb?url'
import ranchFarmsteadUrl from './landmarks/plains-ranch-farmstead.glb?url'
import waterTowerUrl from './landmarks/plains-water-tower.glb?url'
import substationUrl from './landmarks/plains-utility-substation.glb?url'

import neRedBrickAlb from './landmarks/textures/ne-red-brick_albedo.ktx2?url'
import neRedBrickNrm from './landmarks/textures/ne-red-brick_normal.ktx2?url'
import neRedBrickRgh from './landmarks/textures/ne-red-brick_roughness.ktx2?url'

import neBuffBrickAlb from './landmarks/textures/ne-buff-brick_albedo.ktx2?url'
import neBuffBrickNrm from './landmarks/textures/ne-buff-brick_normal.ktx2?url'
import neBuffBrickRgh from './landmarks/textures/ne-buff-brick_roughness.ktx2?url'

import neSiloConcAlb from './landmarks/textures/ne-silo-concrete_albedo.ktx2?url'
import neSiloConcNrm from './landmarks/textures/ne-silo-concrete_normal.ktx2?url'
import neSiloConcRgh from './landmarks/textures/ne-silo-concrete_roughness.ktx2?url'

import neCorrugatedAlb from './landmarks/textures/ne-corrugated-steel_albedo.ktx2?url'
import neCorrugatedNrm from './landmarks/textures/ne-corrugated-steel_normal.ktx2?url'
import neCorrugatedRgh from './landmarks/textures/ne-corrugated-steel_roughness.ktx2?url'

import neBridgeSteelAlb from './landmarks/textures/ne-bridge-steel_albedo.ktx2?url'
import neBridgeSteelNrm from './landmarks/textures/ne-bridge-steel_normal.ktx2?url'
import neBridgeSteelRgh from './landmarks/textures/ne-bridge-steel_roughness.ktx2?url'

import neBridgeConcAlb from './landmarks/textures/ne-bridge-concrete_albedo.ktx2?url'
import neBridgeConcNrm from './landmarks/textures/ne-bridge-concrete_normal.ktx2?url'
import neBridgeConcRgh from './landmarks/textures/ne-bridge-concrete_roughness.ktx2?url'

import neLimestoneAlb from './landmarks/textures/ne-limestone-trim_albedo.ktx2?url'
import neLimestoneNrm from './landmarks/textures/ne-limestone-trim_normal.ktx2?url'
import neLimestoneRgh from './landmarks/textures/ne-limestone-trim_roughness.ktx2?url'

import neBarnWoodAlb from './landmarks/textures/ne-barn-wood_albedo.ktx2?url'
import neBarnWoodNrm from './landmarks/textures/ne-barn-wood_normal.ktx2?url'
import neBarnWoodRgh from './landmarks/textures/ne-barn-wood_roughness.ktx2?url'

import neRoofGravelAlb from './landmarks/textures/ne-roof-gravel_albedo.ktx2?url'
import neRoofGravelNrm from './landmarks/textures/ne-roof-gravel_normal.ktx2?url'
import neRoofGravelRgh from './landmarks/textures/ne-roof-gravel_roughness.ktx2?url'

import neYardBallastAlb from './landmarks/textures/ne-yard-ballast_albedo.ktx2?url'
import neYardBallastNrm from './landmarks/textures/ne-yard-ballast_normal.ktx2?url'
import neYardBallastRgh from './landmarks/textures/ne-yard-ballast_roughness.ktx2?url'

import neHopperSteelAlb from './landmarks/textures/ne-hopper-steel_albedo.ktx2?url'
import neHopperSteelNrm from './landmarks/textures/ne-hopper-steel_normal.ktx2?url'
import neHopperSteelRgh from './landmarks/textures/ne-hopper-steel_roughness.ktx2?url'

import nePlainsGroundAlb from './landmarks/textures/ne-plains-ground_albedo.ktx2?url'
import nePlainsGroundNrm from './landmarks/textures/ne-plains-ground_normal.ktx2?url'
import nePlainsGroundRgh from './landmarks/textures/ne-plains-ground_roughness.ktx2?url'

const NE_PBR: NonNullable<LegLandmark['textures']> = {
  ne_red_brick: { albedo: neRedBrickAlb, normal: neRedBrickNrm, roughness: neRedBrickRgh },
  ne_buff_brick: { albedo: neBuffBrickAlb, normal: neBuffBrickNrm, roughness: neBuffBrickRgh },
  ne_silo_concrete: { albedo: neSiloConcAlb, normal: neSiloConcNrm, roughness: neSiloConcRgh },
  ne_corrugated_steel: { albedo: neCorrugatedAlb, normal: neCorrugatedNrm, roughness: neCorrugatedRgh },
  ne_bridge_steel: { albedo: neBridgeSteelAlb, normal: neBridgeSteelNrm, roughness: neBridgeSteelRgh },
  ne_bridge_concrete: { albedo: neBridgeConcAlb, normal: neBridgeConcNrm, roughness: neBridgeConcRgh },
  ne_bridge_deck: { albedo: neRoofGravelAlb, normal: neRoofGravelNrm, roughness: neRoofGravelRgh },
  ne_limestone_trim: { albedo: neLimestoneAlb, normal: neLimestoneNrm, roughness: neLimestoneRgh },
  ne_barn_wood: { albedo: neBarnWoodAlb, normal: neBarnWoodNrm, roughness: neBarnWoodRgh },
  ne_roof_gravel: { albedo: neRoofGravelAlb, normal: neRoofGravelNrm, roughness: neRoofGravelRgh },
  ne_yard_ballast: { albedo: neYardBallastAlb, normal: neYardBallastNrm, roughness: neYardBallastRgh },
  ne_hopper_steel: { albedo: neHopperSteelAlb, normal: neHopperSteelNrm, roughness: neHopperSteelRgh },
  ne_plains_ground: { albedo: nePlainsGroundAlb, normal: nePlainsGroundNrm, roughness: nePlainsGroundRgh }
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
  textures: NE_PBR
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
  textures: NE_PBR
})

export const LANDMARKS: readonly LegLandmark[] = [
  // === 1. McCook East Approach (just past 2 km kit rim) ===
  site('mccook-east-brick-main', 2080, -115, 0, 26, 15, brickMainStUrl),
  site('mccook-east-grain-elevator', 2160, -52, 180, 36, 20, grainElevatorUrl),
  site('mccook-east-yard-shop', 2380, 52, 0, 44, 20, yardShopUrl),
  site('mccook-east-substation', 2650, 72, 0, 20, 18, substationUrl),

  // === 2. Red Willow Valley & Creek Bridge (10.8 - 12.4 km) ===
  site('red-willow-ranch-farmstead', 10850, 82, 90, 30, 24, ranchFarmsteadUrl),
  bridge('red-willow-creek-bridge', 12325, 46, redWillowBridgeUrl),

  // === 3. Indianola & Coon Creek Bridge (18.0 - 18.8 km) ===
  bridge('coon-creek-indianola-bridge', 18011, 42, coonCreekBridgeUrl),
  site('indianola-grain-elevator', 18480, 76, 0, 36, 20, grainElevatorUrl),
  site('indianola-coop-silos', 18720, -64, 180, 30, 18, coopSilosUrl),

  // === 4. Bartley & Republican River Valley Ranchland (28 - 33 km) ===
  site('bartley-coop-silos', 28190, -62, 180, 30, 18, coopSilosUrl),
  site('bartley-ranch-farmstead', 32600, 78, 0, 30, 24, ranchFarmsteadUrl),

  // === 5. Cambridge & Medicine Creek Pratt Truss Bridge (40.5 - 41.6 km) ===
  site('cambridge-brick-main-st', 40540, -95, 0, 26, 15, brickMainStUrl),
  site('cambridge-substation', 40870, 92, 0, 20, 18, substationUrl),
  bridge('medicine-creek-cambridge-bridge', 41466, 46, medicineCreekBridgeUrl),

  // === 6. Holbrook 13-Silo Co-op Terminal & Water Tower (54.2 - 54.7 km) ===
  site('holbrook-grain-elevator', 54370, -58, 180, 36, 20, grainElevatorUrl),
  site('holbrook-water-tower', 54630, -195, 0, 14, 14, waterTowerUrl),

  // === 7. Arapahoe & Muddy Creek Bridge (62.9 - 64.1 km) ===
  bridge('muddy-creek-arapahoe-bridge', 62966, 46, muddyCreekBridgeUrl),
  site('arapahoe-substation', 63590, -135, 0, 20, 18, substationUrl),
  site('arapahoe-brick-main-st', 63820, -92, 0, 26, 15, brickMainStUrl),
  site('arapahoe-grain-elevator', 64050, 62, 0, 36, 20, grainElevatorUrl),

  // === 8. Edison Co-op & Ranchland (74.5 - 79.4 km) ===
  site('edison-coop-silos', 74510, 72, 0, 30, 18, coopSilosUrl),
  site('edison-ranch-farmstead', 79400, -85, 180, 30, 24, ranchFarmsteadUrl),

  // === 9. Oxford & Turkey Creek Bridge (86.5 - 87.9 km) ===
  site('oxford-substation', 86540, 145, 0, 20, 18, substationUrl),
  site('oxford-grain-elevator', 87090, 82, 0, 36, 20, grainElevatorUrl),
  bridge('turkey-creek-oxford-bridge', 87783, 32, turkeyCreekBridgeUrl),

  // === 10. Phelps County Divide & Atlanta (104.8 - 119 km) ===
  site('phelps-ranch-farmstead', 104800, -84, 90, 30, 24, ranchFarmsteadUrl),
  site('atlanta-water-tower', 112100, -190, 0, 14, 14, waterTowerUrl),
  site('holdrege-west-grain-elevator', 118770, 88, 0, 36, 20, grainElevatorUrl),

  // === 11. Holdrege Division Town: Brick Main St, Yard, Water Tower & Grain Terminals (122 - 130 km) ===
  site('holdrege-west-substation', 122120, -68, 0, 20, 18, substationUrl),
  site('holdrege-water-tower', 123865, -105, 0, 14, 14, waterTowerUrl),
  site('holdrege-brick-main-st', 124200, -95, 0, 26, 15, brickMainStUrl),
  site('holdrege-yard-shop', 124600, 58, 0, 44, 20, yardShopUrl),
  site('holdrege-east-grain-elevator', 129770, -54, 180, 36, 20, grainElevatorUrl),

  // === 12. Funk, Axtell & Minden (134 - 166 km) ===
  site('funk-coop-silos', 134610, -72, 180, 30, 18, coopSilosUrl),
  site('axtell-ranch-farmstead', 145520, 84, 0, 30, 24, ranchFarmsteadUrl),
  site('minden-brick-main-st', 160500, -98, 0, 26, 15, brickMainStUrl),
  site('minden-water-tower', 160854, 145, 0, 14, 14, waterTowerUrl),
  site('minden-substation', 165580, 68, 0, 20, 18, substationUrl),

  // === 13. Kenesaw, Sand Creek Bridge, Juniata & West Hastings Approach (188 - 209.5 km) ===
  site('kenesaw-water-tower', 188072, -78, 0, 14, 14, waterTowerUrl),
  site('kenesaw-coop-silos', 188530, 66, 0, 30, 18, coopSilosUrl),
  bridge('sand-creek-kenesaw-bridge', 194676, 36, sandCreekBridgeUrl),
  site('juniata-grain-elevator', 201930, 86, 0, 36, 20, grainElevatorUrl),
  site('hastings-west-substation', 209400, -76, 0, 20, 18, substationUrl)
]
