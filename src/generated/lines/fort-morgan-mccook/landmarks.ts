// Dedicated per-leg California Zephyr / BNSF Brush Subdivision landmarks (Fort Morgan, CO <-> McCook, NE).
// Built via Blender 5.3 + Meshopt (`fort_morgan_mccook_landmarks.py`) paired with lazy 2048x2048 UASTC
// KTX2 PBR texture families (`build-fort-morgan-textures.py`).
// Asset class: Leg (bundled in Vite lazy assets and downloaded one leg ahead by `LegDownload`;
// 0 bytes added to Shared boot or Initial JS).
import type { LegLandmark } from '../../../world/measuredLine'

import beaverCreekFmUrl from './landmarks/beaver-creek-fort-morgan-bridge.glb?url'
import brushBeaverCreekUrl from './landmarks/brush-beaver-creek-bridge.glb?url'
import akronArroyoUrl from './landmarks/akron-arroyo-viaduct.glb?url'
import haiglerRiverBridgeUrl from './landmarks/haigler-republican-river-bridge.glb?url'
import parksRiverViaductUrl from './landmarks/parks-republican-river-viaduct.glb?url'
import trentonRiverBridgeUrl from './landmarks/trenton-republican-river-bridge.glb?url'
import frenchmanCreekUrl from './landmarks/frenchman-creek-culbertson-bridge.glb?url'
import sugarMillUrl from './landmarks/colorado-sugar-mill-warehouse.glb?url'
import grainTerminalUrl from './landmarks/high-plains-grain-terminal.glb?url'
import coopSilosUrl from './landmarks/high-plains-coop-silos.glb?url'
import brickMainStUrl from './landmarks/colorado-brick-main-st-block.glb?url'
import yardShopUrl from './landmarks/high-plains-bnsf-yard-shop.glb?url'
import cattleRanchUrl from './landmarks/high-plains-cattle-ranch.glb?url'
import waterTowerUrl from './landmarks/high-plains-water-tower.glb?url'
import substationUrl from './landmarks/high-plains-substation.glb?url'

import hpCoBrickAlb from './landmarks/textures/hp-colorado-brick_albedo.ktx2?url'
import hpCoBrickNrm from './landmarks/textures/hp-colorado-brick_normal.ktx2?url'
import hpCoBrickRgh from './landmarks/textures/hp-colorado-brick_roughness.ktx2?url'

import hpStuccoAlb from './landmarks/textures/hp-plains-stucco_albedo.ktx2?url'
import hpStuccoNrm from './landmarks/textures/hp-plains-stucco_normal.ktx2?url'
import hpStuccoRgh from './landmarks/textures/hp-plains-stucco_roughness.ktx2?url'

import hpTileAlb from './landmarks/textures/hp-clay-tile-roof_albedo.ktx2?url'
import hpTileNrm from './landmarks/textures/hp-clay-tile-roof_normal.ktx2?url'
import hpTileRgh from './landmarks/textures/hp-clay-tile-roof_roughness.ktx2?url'

import hpSiloConcAlb from './landmarks/textures/hp-silo-concrete_albedo.ktx2?url'
import hpSiloConcNrm from './landmarks/textures/hp-silo-concrete_normal.ktx2?url'
import hpSiloConcRgh from './landmarks/textures/hp-silo-concrete_roughness.ktx2?url'

import hpCorrSteelAlb from './landmarks/textures/hp-corrugated-steel_albedo.ktx2?url'
import hpCorrSteelNrm from './landmarks/textures/hp-corrugated-steel_normal.ktx2?url'
import hpCorrSteelRgh from './landmarks/textures/hp-corrugated-steel_roughness.ktx2?url'

import hpBridgeSteelAlb from './landmarks/textures/hp-bridge-steel_albedo.ktx2?url'
import hpBridgeSteelNrm from './landmarks/textures/hp-bridge-steel_normal.ktx2?url'
import hpBridgeSteelRgh from './landmarks/textures/hp-bridge-steel_roughness.ktx2?url'

import hpBridgeConcAlb from './landmarks/textures/hp-bridge-concrete_albedo.ktx2?url'
import hpBridgeConcNrm from './landmarks/textures/hp-bridge-concrete_normal.ktx2?url'
import hpBridgeConcRgh from './landmarks/textures/hp-bridge-concrete_roughness.ktx2?url'

import hpSandstoneAlb from './landmarks/textures/hp-sandstone-trim_albedo.ktx2?url'
import hpSandstoneNrm from './landmarks/textures/hp-sandstone-trim_normal.ktx2?url'
import hpSandstoneRgh from './landmarks/textures/hp-sandstone-trim_roughness.ktx2?url'

import hpTimberAlb from './landmarks/textures/hp-ranch-timber_albedo.ktx2?url'
import hpTimberNrm from './landmarks/textures/hp-ranch-timber_normal.ktx2?url'
import hpTimberRgh from './landmarks/textures/hp-ranch-timber_roughness.ktx2?url'

import hpRoofGravelAlb from './landmarks/textures/hp-roof-gravel_albedo.ktx2?url'
import hpRoofGravelNrm from './landmarks/textures/hp-roof-gravel_normal.ktx2?url'
import hpRoofGravelRgh from './landmarks/textures/hp-roof-gravel_roughness.ktx2?url'

import hpBallastAlb from './landmarks/textures/hp-yard-ballast_albedo.ktx2?url'
import hpBallastNrm from './landmarks/textures/hp-yard-ballast_normal.ktx2?url'
import hpBallastRgh from './landmarks/textures/hp-yard-ballast_roughness.ktx2?url'

import hpHopperAlb from './landmarks/textures/hp-hopper-steel_albedo.ktx2?url'
import hpHopperNrm from './landmarks/textures/hp-hopper-steel_normal.ktx2?url'
import hpHopperRgh from './landmarks/textures/hp-hopper-steel_roughness.ktx2?url'

import hpSoilAlb from './landmarks/textures/hp-high-plains-soil_albedo.ktx2?url'
import hpSoilNrm from './landmarks/textures/hp-high-plains-soil_normal.ktx2?url'
import hpSoilRgh from './landmarks/textures/hp-high-plains-soil_roughness.ktx2?url'

const HP_PBR: NonNullable<LegLandmark['textures']> = {
  hp_colorado_brick: { albedo: hpCoBrickAlb, normal: hpCoBrickNrm, roughness: hpCoBrickRgh },
  hp_plains_stucco: { albedo: hpStuccoAlb, normal: hpStuccoNrm, roughness: hpStuccoRgh },
  hp_clay_tile_roof: { albedo: hpTileAlb, normal: hpTileNrm, roughness: hpTileRgh },
  hp_silo_concrete: { albedo: hpSiloConcAlb, normal: hpSiloConcNrm, roughness: hpSiloConcRgh },
  hp_corrugated_steel: { albedo: hpCorrSteelAlb, normal: hpCorrSteelNrm, roughness: hpCorrSteelRgh },
  hp_bridge_steel: { albedo: hpBridgeSteelAlb, normal: hpBridgeSteelNrm, roughness: hpBridgeSteelRgh },
  hp_bridge_concrete: { albedo: hpBridgeConcAlb, normal: hpBridgeConcNrm, roughness: hpBridgeConcRgh },
  hp_bridge_deck: { albedo: hpRoofGravelAlb, normal: hpRoofGravelNrm, roughness: hpRoofGravelRgh },
  hp_sandstone_trim: { albedo: hpSandstoneAlb, normal: hpSandstoneNrm, roughness: hpSandstoneRgh },
  hp_ranch_timber: { albedo: hpTimberAlb, normal: hpTimberNrm, roughness: hpTimberRgh },
  hp_roof_gravel: { albedo: hpRoofGravelAlb, normal: hpRoofGravelNrm, roughness: hpRoofGravelRgh },
  hp_yard_ballast: { albedo: hpBallastAlb, normal: hpBallastNrm, roughness: hpBallastRgh },
  hp_hopper_steel: { albedo: hpHopperAlb, normal: hpHopperNrm, roughness: hpHopperRgh },
  hp_high_plains_soil: { albedo: hpSoilAlb, normal: hpSoilNrm, roughness: hpSoilRgh }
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
  textures: HP_PBR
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
  textures: HP_PBR
})

export const LANDMARKS: readonly LegLandmark[] = [
  // === 1. Fort Morgan East Rim: Great Western Sugar Factory, Grain Elevator & BNSF Yard (2.1 - 7.6 km) ===
  site('fort-morgan-sugar-factory', 2180, 68, 0, 38, 28, sugarMillUrl),
  site('fort-morgan-east-grain-terminal', 2520, -64, 180, 36, 20, grainTerminalUrl),
  site('fort-morgan-east-yard-shop', 2880, 58, 0, 44, 20, yardShopUrl),
  site('fort-morgan-east-substation', 3240, -82, 0, 20, 18, substationUrl),
  bridge('beaver-creek-fort-morgan-bridge', 7485, 28, beaverCreekFmUrl),

  // === 2. Brush, CO: Sugar Warehouse, Brick Main St, Grain Terminal & Beaver Creek Bridge (14.8 - 17.5 km) ===
  site('brush-brick-main-st', 14950, -96, 0, 26, 15, brickMainStUrl),
  site('brush-water-tower', 15220, -165, 0, 14, 14, waterTowerUrl),
  site('brush-sugar-warehouse', 15540, 74, 180, 38, 28, sugarMillUrl),
  site('brush-grain-terminal', 16120, -58, 180, 36, 20, grainTerminalUrl),
  bridge('brush-beaver-creek-bridge', 17310, 26, brushBeaverCreekUrl),

  // === 3. Morgan / Washington County High Plains Climb & Akron Summit (36 - 68.5 km) ===
  site('morgan-plains-cattle-ranch', 36400, 88, 90, 28, 24, cattleRanchUrl),
  site('akron-brick-main-st', 53650, -98, 0, 26, 15, brickMainStUrl),
  site('akron-water-tower', 53920, -155, 0, 14, 14, waterTowerUrl),
  site('akron-grain-terminal', 54320, 64, 0, 36, 20, grainTerminalUrl),
  site('akron-substation', 54880, 92, 0, 20, 18, substationUrl),
  bridge('akron-arroyo-viaduct', 68312, 44, akronArroyoUrl),

  // === 4. Otis, Yuma & Eckley (Eastern Colorado Wheat & Cattle Plains, 75 - 122 km) ===
  site('otis-coop-silos', 75480, -64, 180, 30, 18, coopSilosUrl),
  site('otis-cattle-ranch', 82400, 86, 0, 28, 24, cattleRanchUrl),
  site('yuma-brick-main-st', 95720, -95, 0, 26, 15, brickMainStUrl),
  site('yuma-grain-terminal', 96140, 62, 0, 36, 20, grainTerminalUrl),
  site('yuma-water-tower', 96480, -172, 0, 14, 14, waterTowerUrl),
  site('eckley-coop-silos', 116180, -66, 180, 30, 18, coopSilosUrl),
  site('eckley-cattle-ranch', 122800, 90, 180, 28, 24, cattleRanchUrl),

  // === 5. Wray, CO & CO/NE Border Descent into North Fork Republican River Valley (139 - 167 km) ===
  site('wray-brick-main-st', 139420, -96, 0, 26, 15, brickMainStUrl),
  site('wray-grain-terminal', 139880, 66, 0, 36, 20, grainTerminalUrl),
  site('wray-water-tower', 140250, -158, 0, 14, 14, waterTowerUrl),
  site('laird-border-cattle-ranch', 154600, 88, 90, 28, 24, cattleRanchUrl),
  bridge('haigler-republican-river-bridge', 165002, 82, haiglerRiverBridgeUrl),
  site('haigler-coop-silos', 166220, -68, 180, 30, 18, coopSilosUrl),

  // === 6. Parks Republican River Viaduct & Benkelman, NE (182 - 216 km) ===
  bridge('parks-republican-river-viaduct', 182356, 94, parksRiverViaductUrl),
  site('parks-cattle-ranch', 185240, 84, 0, 28, 24, cattleRanchUrl),
  site('benkelman-brick-main-st', 201640, -98, 0, 26, 15, brickMainStUrl),
  site('benkelman-grain-terminal', 202080, 64, 0, 36, 20, grainTerminalUrl),
  site('benkelman-water-tower', 202460, -162, 0, 14, 14, waterTowerUrl),
  site('benkelman-substation', 203120, 88, 0, 20, 18, substationUrl),
  site('max-coop-silos', 215520, -64, 180, 30, 18, coopSilosUrl),

  // === 7. Stratton, Trenton Republican River Bridge & Culbertson Frenchman Creek (230 - 267 km) ===
  site('stratton-coop-silos', 230840, 68, 0, 30, 18, coopSilosUrl),
  site('stratton-cattle-ranch', 236200, -86, 180, 28, 24, cattleRanchUrl),
  bridge('trenton-republican-river-bridge', 246142, 58, trentonRiverBridgeUrl),
  site('trenton-grain-terminal', 249680, -62, 180, 36, 20, grainTerminalUrl),
  site('trenton-water-tower', 250100, -168, 0, 14, 14, waterTowerUrl),
  site('culbertson-coop-silos', 265540, 66, 0, 30, 18, coopSilosUrl),
  bridge('frenchman-creek-culbertson-bridge', 266031, 36, frenchmanCreekUrl),

  // === 8. McCook West Approach (cleanly west of McCook 2 km kit rim at 282,309 m) ===
  site('mccook-west-cattle-ranch', 279200, -88, 0, 28, 24, cattleRanchUrl),
  site('mccook-west-yard-shop', 280650, 62, 0, 44, 20, yardShopUrl),
  site('mccook-west-grain-terminal', 281320, -64, 180, 36, 20, grainTerminalUrl),
  site('mccook-west-substation', 281780, 86, 0, 20, 18, substationUrl)
]
