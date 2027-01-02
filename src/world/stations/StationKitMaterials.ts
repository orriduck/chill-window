import * as THREE from 'three/webgpu'
import { getActiveSharedTextureCache } from '../../core/Assets'
import { withAssetVersion } from '../../core/assetVersion'
import { loadKtx2Texture } from '../../core/ktx2Loader'
import { facadeBrickCoverage } from './facadeBrickFilter'
import { SNOW_BAND_ABOVE_M, SNOW_BAND_BELOW_M } from '../../atmosphere/seasonalSnow'
import { BALLAST_BUMP, RAIL_FAR_SIDE_COLOUR, ballastSurface, bedContactShade, bedSurfaceNode, farRailTop, paintedSleeperShare, sleeperCoverage } from '../trackBedPattern'
import { SLEEPER_PATTERN_COLOUR } from '../trackGeometry'
import { GROUND_PBR_SPECS, getLoadedGroundPbr, groundSurfaceNodes, planarXzNormalWorld } from '../../core/groundPbr'
import { Fn, abs, attribute, cameraPosition, color, dFdx, dFdy, dot, float, floor, fract, frontFacing, fwidth, instanceIndex, mix, modelWorldMatrixInverse, normalGeometry, normalLocal, positionLocal, positionView, positionWorld, pow, screenCoordinate, sin, smoothstep, step, texture, time, transformNormalToView, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { getSharedTslNoiseTexture, tslFbm3 } from '../../core/tslNoise'
import {
  INTERIOR_FACES,
  INTERIOR_SHOP_FIRST,
  INTERIOR_SHOP_VARIANTS,
  INTERIOR_UPPER_VARIANTS,
  INTERIOR_VARIANTS,
  createFacadeInteriorAtlas
} from './facadeInteriorAtlas'
import {
  CENTRE_CLEAR_M,
  EU_MW_LANE_DIV_M,
  EU_MW_LANE_W_M,
  EU_MW_SHOULDER_M,
  ONE_WAY_STREET_LANE_M,
  TWO_WAY_LANE_PAIR_M,
  US_DOUBLE_CENTRE_MAX_CLS,
  US_DOUBLE_CENTRE_MIN_HALF_M,
  US_MW_LANE_M,
  US_MW_SHOULDER_M
} from './roadMarkingRules'
import { APARTMENT_VARIANTS, APARTMENT_MAX_LEVELS, FACADE_STYLES, ARCH_STYLE, EDGE_CONCRETE_CODE, EDGE_HEDGE_CODE, EDGE_HEDGE_LEAF_CODE, EDGE_RIB_CODE, EDGE_STONE_CODE, PAD_EDGE_SPAN, RAIL_BED_CODE, RAIL_STEEL_CODE, ROAD_MARK_CODE, ROAD_ZEBRA_CODE } from './StationKitGeometry'
import { yardGroundColor, yardGroundShare } from './yardGround'
import { trainWindowSpillNode } from '../trainWindowSpill'
import { REGION_PALETTE_UNIFORMS } from '../regions/RegionPaletteUniforms'
import { SEASON_UNIFORMS } from '../SeasonUniforms'
import type { ActiveRoadSplat } from './roadSplat'
import { worldXZ } from '../../core/worldAnchor'
import {
  buildMicroDetailPerturb,
  buildWallGroundAndEaveAo,
  buildWeatherWetnessAlbedo,
  buildWeatherWetnessRoughness,
  sampleHexRgba
} from '../surfaceShading'

type Node = any

/**
 * One material set shared by every station kit for the whole session (no per-station shader compile).
 * The `tint` attribute carries the surface colour (rgb) and the surface class (alpha byte, see StationKitGeometry).
 * `uReveal` fades all kit meshes in and out with a screen-space dither: the meshes stay opaque (depth-written).
 */
export interface StationKitMaterials {
  facade: THREE.MeshStandardNodeMaterial
  /** Ring B near and far blocks: complementary screen-dithered cut at a camera distance inside STATION_KIT_B_LOD_M. */
  facadeNear: THREE.MeshStandardNodeMaterial
  facadeFar: THREE.MeshStandardNodeMaterial
  road: THREE.MeshStandardNodeMaterial
  /** The same edge batches with leaf texture detail and no unused ground normal bindings. */
  hedge: THREE.MeshStandardNodeMaterial
  /** Instanced street props (lamps, parked cars, bollards); colour per instance. */
  props: THREE.MeshStandardNodeMaterial
  /** Instanced intersection signals with simple shader-driven red/amber/green phase cycling (zero extra PointLights). */
  signalProps: THREE.MeshStandardNodeMaterial
  uReveal: THREE.UniformNode<'float', number>
  /** Paint colours and dash rules of the active kit's country (see roadMarkingRules). */
  uZebraColour: THREE.UniformNode<'color', THREE.Color>
  uCentreColour: THREE.UniformNode<'color', THREE.Color>
  uLaneColour: THREE.UniformNode<'color', THREE.Color>
  uDashPitch: THREE.UniformNode<'float', number>
  uMotorwayPitch: THREE.UniformNode<'float', number>
  uDashDuty: THREE.UniformNode<'float', number>
  uDoubleCentre: THREE.UniformNode<'float', number>
  /** Test only: 0 draws everything, 1 only street surfaces and zebras, 2 only zebras (roads scorer masks). */
  uRoadMask: THREE.UniformNode<'float', number>
  /** Road Stage B2: binds or clears the active corridor Road-Splat SDF on corridor `buildGround` paving slabs. */
  setRoadSplat(active: ActiveRoadSplat | null): void
  dispose(): void
}

/** Optional live seasonal snow uniforms aligned with WorldStreamer & HorizonBandSystem (PR #350/#367). */
export interface StationKitSnowUniforms {
  uSnowLineM?: Node
  uElevDatumM?: Node
  uFreshSnow?: Node
  uArcticFactor?: Node
}

/** Kit-local height below which walls show shopfronts instead of storey windows (kit ground is near y = 0). */
/** Paving beside a track is as rough as the railway ground for this much more. */
const PAVED_MORE_M = 11
const GROUND_FLOOR_M = 4.2
/** Dry paving apron roughness floor (no dry-stain gloss reduction). */
export const KIT_PAVING_DRY_ROUGH_MIN = 0.84
/** Wetness range that drives rain puddles on kit paving/lots (strictly dry in clear/lightly damp weather). */
export const KIT_PUDDLE_WETNESS_ONSET = 0.35
export const KIT_PUDDLE_WETNESS_FULL = 0.80
/** Minimum roughness inside kit rain puddles (avoids mirror-flat aprons). */
export const KIT_PUDDLE_ROUGHNESS_FLOOR = 0.08
/** Wall-height band (eave - base, metres) that activates single-storey residential window & clapboard layout. */
export const KIT_ONE_STOREY_MIN_WALL_M = 1.9
export const KIT_ONE_STOREY_MAX_WALL_M = 4.6
/** Seeded storefront facade palettes & mullion pitches (shared between TSL shader and unit checks). */
export const STOREFRONT_FASCIA_PALETTE = [
  '#383d42', // charcoal slate
  '#c9c2b5', // warm limestone
  '#4e3e33', // dark bronze / walnut
  '#74433a', // muted terracotta
  '#344656', // weathered navy
  '#465446', // muted olive-sage
  '#9e9588', // sandstone putty
  '#d6d1c6'  // clean off-white signband
] as const
export const STOREFRONT_AWNING_PALETTE = [
  '#2f3438', // charcoal canvas
  '#3d4d40', // muted forest
  '#5d3733', // weathered burgundy
  '#6b6150', // khaki-taupe
  '#364655'  // slate blue
] as const
export const STOREFRONT_FRAME_PALETTE = [
  '#ece9e0', // ivory-cream
  '#3a3631', // anodized charcoal
  '#5a4030', // dark walnut
  '#4b5349', // painted sage
  '#6b665f', // weathered pewter
  '#4a3b32'  // warm bronze
] as const
export const STOREFRONT_MULLION_PITCHES_M = [0.95, 1.25, 1.65, 2.1] as const

export interface StorefrontVariation {
  hasFascia: boolean
  hasAwning: boolean
  hasMullions: boolean
  hasTransom: boolean
  fasciaColor: string
  awningColor: string
  frameColor: string
  mullionPitchM: number
  transomRatio: number
  shopInteriorVariant: number
}

function unitHash(a: number, b: number, c: number): number {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453
  return s - Math.floor(s)
}

/** Deterministic building/unit-level storefront variation matching `createStationKitMaterials`. */
export function pickStorefrontVariation(style: number, wallH: number, unitIdx = 0): StorefrontVariation {
  const hBucket = Math.floor(wallH * 2)
  const bSeed = unitHash(style + 3.1, hBucket, 7.3)
  const bSeed2 = unitHash(style + 11.7, hBucket, 2.9)
  const sfSeed = unitHash(unitIdx, style + 17.3, hBucket)
  const sfSeed2 = unitHash(unitIdx + 41.9, style + 5.1, hBucket)
  const hasFascia = sfSeed >= 0.32
  const hasAwning = sfSeed2 >= 0.48
  const hasMullions = bSeed2 >= 0.22
  const hasTransom = unitHash(style, 1.7, hBucket) >= 0.42
  const fasciaColor = STOREFRONT_FASCIA_PALETTE[Math.min(STOREFRONT_FASCIA_PALETTE.length - 1, Math.floor(sfSeed * STOREFRONT_FASCIA_PALETTE.length))]
  const awningColor = STOREFRONT_AWNING_PALETTE[Math.min(STOREFRONT_AWNING_PALETTE.length - 1, Math.floor(sfSeed2 * STOREFRONT_AWNING_PALETTE.length))]
  const frameColor = STOREFRONT_FRAME_PALETTE[Math.min(STOREFRONT_FRAME_PALETTE.length - 1, Math.floor(bSeed * STOREFRONT_FRAME_PALETTE.length))]
  const mullionPitchM = STOREFRONT_MULLION_PITCHES_M[Math.min(STOREFRONT_MULLION_PITCHES_M.length - 1, Math.floor(sfSeed2 * STOREFRONT_MULLION_PITCHES_M.length))]
  const transomRatio = 0.66 + 0.14 * bSeed2
  const shopInteriorVariant = INTERIOR_SHOP_FIRST + Math.min(INTERIOR_SHOP_VARIANTS - 1, Math.floor(sfSeed2 * INTERIOR_SHOP_VARIANTS))
  return { hasFascia, hasAwning, hasMullions, hasTransom, fasciaColor, awningColor, frameColor, mullionPitchM, transomRatio, shopInteriorVariant }
}
/** Camera distance band where ring B hands over from per-building massing to merged far blocks (metres). */
export const STATION_KIT_B_LOD_M: [number, number] = [1300, 1700]

/** Sin-free Jorge Jimenez Interleaved Gradient Noise (IGN) for artifact-free screen-space dithering. */
function screenIgn(p: Node): Node {
  return fract(float(52.9829189).mul(fract(dot(p, vec2(0.06711056, 0.00583715)))))
}

function ditherMask(uReveal: Node): Node {
  const n = screenIgn(floor(screenCoordinate.xy))
  return uReveal.greaterThanEqual(0.999).or(n.lessThan(uReveal))
}

export function createStationKitMaterials(
  uDaylight: Node,
  uWetness: Node,
  uSnowCover: Node,
  snowUniforms?: StationKitSnowUniforms
): StationKitMaterials {
  const hasLiveSnowLine = Boolean(snowUniforms?.uSnowLineM && snowUniforms?.uElevDatumM && snowUniforms?.uFreshSnow)
  const uSnowLineM = snowUniforms?.uSnowLineM ?? uniform(4000)
  const uElevDatumM = snowUniforms?.uElevDatumM ?? uniform(0)
  const uFreshSnow = snowUniforms?.uFreshSnow ?? uSnowCover
  const uArcticFactor = snowUniforms?.uArcticFactor ?? uniform(0)
  const uReveal = uniform(0)
  ;(uReveal as unknown as { onObjectUpdate: (fn: (frame: { object?: THREE.Object3D }, self: THREE.UniformNode<'float', number>) => number) => unknown }).onObjectUpdate(({ object }, self) => {
    const v = object?.userData?.kitReveal
    return typeof v === 'number' ? v : self.value
  })
  const uSpanScale = uniform(1)
  ;(uSpanScale as unknown as { onObjectUpdate: (fn: (frame: { object?: THREE.Object3D }) => number) => unknown }).onObjectUpdate(({ object }) => {
    const v = object?.userData?.kitSpanScale
    return typeof v === 'number' ? v : 1
  })
  const uMeshScale = uniform(new THREE.Vector3(1, 1, 1))
  ;(uMeshScale as unknown as { onObjectUpdate: (fn: (frame: { object?: THREE.Object3D }, self: THREE.UniformNode<'vec3', THREE.Vector3>) => void) => unknown }).onObjectUpdate(({ object }, self) => {
    if (object) self.value.copy(object.scale)
    else self.value.set(1, 1, 1)
  })
  const uMeshOffset = uniform(new THREE.Vector3(0, 0, 0))
  ;(uMeshOffset as unknown as { onObjectUpdate: (fn: (frame: { object?: THREE.Object3D }, self: THREE.UniformNode<'vec3', THREE.Vector3>) => void) => unknown }).onObjectUpdate(({ object }, self) => {
    if (object) self.value.copy(object.position)
    else self.value.set(0, 0, 0)
  })
  const noiseTex = getSharedTslNoiseTexture()
  const wXZ = worldXZ()
  // Reuse the single already-bound SharedSeamlessTslNoiseLUT (0 extra texture bindings) at frequencies matching
  // WorldStreamer.ts (0.011 & 0.042 / 16) so kit snow lines and drifts align seamlessly with the surrounding terrain.
  const kitMacro = texture(noiseTex, wXZ.mul(0.011 / 16)).rgba
  const kitMid = texture(noiseTex, wXZ.mul(0.042 / 16)).rgba
  const kitRealElevM = positionWorld.y
    .add(uElevDatumM)
    .add(kitMacro.g.mul(140.0).sub(70.0))
    .add(kitMid.b.mul(40.0).sub(20.0))
  const kitLyingSnow = smoothstep(
    uSnowLineM.sub(SNOW_BAND_BELOW_M),
    uSnowLineM.add(SNOW_BAND_ABOVE_M),
    kitRealElevM
  )
  const kitEffectiveSnow = kitLyingSnow
    .max(uFreshSnow)
    .max(uArcticFactor.mul(0.84))
    .add(kitMacro.g.mul(0.28).sub(0.14))
    .clamp(0.0, 1.0)
  const kitSnowMask = smoothstep(float(0.32), float(0.66), kitEffectiveSnow)
  const activeSnowMask = hasLiveSnowLine ? kitSnowMask : uSnowCover
  const atlas = createFacadeInteriorAtlas()
  const tint = attribute('tint', 'vec4')
  const span = attribute('span', 'vec2').mul(uSpanScale)
  const code = floor(tint.w.mul(255).add(0.5))
  const style = floor(code.div(4))
  const surf = code.sub(style.mul(4))
  const isRoof = step(0.5, surf).mul(step(surf, 1.5))
  const isGlass = step(1.5, surf).mul(step(surf, 2.5))
  const isPlain = step(2.5, surf)
  const blankReturn = isPlain.mul(step(FACADE_STYLES, style))
  const isWall = step(surf, 0.5).add(blankReturn)
  const night = float(1).sub(smoothstep(0.22, 0.62, uDaylight))
  const base = tint.xyz

  const n = normalLocal
  const vertical = step(0.35, n.y.abs().oneMinus())
  const N = vec3(n.x, 0, n.z).div(vec2(n.x, n.z).length().max(0.001))
  const T = vec3(N.z.negate(), 0, N.x)
  const p = positionLocal.mul(uMeshScale).add(uMeshOffset)
  const u = p.x.mul(n.z.negate()).add(p.z.mul(n.x))
  const yb = p.y.sub(span.x)
  const yt = span.y.sub(p.y)
  const wallH = span.y.sub(span.x)
  const dist = positionWorld.sub(cameraPosition).length()
  const camLocal = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz.mul(uMeshScale).add(uMeshOffset)
  const V = p.sub(camLocal).normalize()
  const vt = dot(V, T)
  const vb = V.y
  const vn = dot(V, N)
  const relief = float(1).sub(smoothstep(260, 900, dist))
  const farFade = smoothstep(500, 1600, dist)

  // Per-style layout: bay, storey, window size and frame colour vary with the style seed in the tint alpha byte.
  const sh = (k: number) => fract(style.mul(k).add(0.13))
  const hash3 = (a: Node, b: Node, c: Node) => fract(a.mul(12.9898).add(b.mul(78.233)).add(c.mul(37.719)).sin().mul(43758.5453))
  const facadeOn = isWall.max(isGlass).mul(vertical)
  const isArch = step(ARCH_STYLE - 0.5, style).mul(isWall)
  const bay = mix(mix(float(2.4).add(sh(0.618).mul(1.4)), float(1.5).add(sh(0.618).mul(0.3)), isGlass), float(4.6), isArch)
  // Count rows in the existing street-to-eave span. The tag says nothing about
  // bay dimensions or a commercial ground floor, so keep the ordinary window motif.
  const slot = style.sub(FACADE_STYLES)
  const tagged = step(0, slot).mul(step(slot, (APARTMENT_MAX_LEVELS - 1) * APARTMENT_VARIANTS - 1)).mul(isWall)
  const levels = floor(slot.div(APARTMENT_VARIANTS)).add(2).max(1)
  const isOneStorey = step(wallH, KIT_ONE_STOREY_MAX_WALL_M).mul(step(KIT_ONE_STOREY_MIN_WALL_M, wallH)).mul(isWall).mul(float(1).sub(isArch).sub(tagged))
  const baseStorey = mix(mix(float(3.0).add(sh(0.381).mul(0.6)), float(7.5), isArch), wallH.div(levels).max(0.01), tagged)
  const storey = mix(baseStorey, wallH.clamp(KIT_ONE_STOREY_MIN_WALL_M, 3.6), isOneStorey)
  const groundOn = step(7, wallH).mul(isWall).mul(float(1).sub(isArch).sub(tagged))
  const shopfront = step(0.45, sh(0.53)).mul(groundOn)
  const isGround = groundOn.mul(step(yb, GROUND_FLOOR_M))
  const isShop = isGround.mul(shopfront)
  const yUp = yb.sub(groundOn.mul(GROUND_FLOOR_M))
  const storeyIdx = floor(yUp.div(storey))
  const cy = mix(fract(yUp.div(storey)).mul(storey), yb, isGround)
  const sH = mix(storey, float(GROUND_FLOOR_M), isGround)
  const cellX = floor(u.div(bay))
  const cu = fract(u.div(bay)).sub(0.5).mul(bay)

  const upHalf = mix(mix(float(0.21).add(sh(0.27).mul(0.12)).mul(bay), bay.mul(0.5).sub(0.06), isGlass), float(1.25), isArch)
  const upLow = mix(mix(float(0.28).add(sh(0.73).mul(0.08)).mul(storey), float(0.06), isGlass), float(1.4), isArch)
  const upHigh = mix(mix(float(0.7).add(sh(0.47).mul(0.2)).mul(storey).min(storey.sub(0.35)), storey.sub(0.32), isGlass), float(6.6), isArch)
  const narrowBay = tagged.mul(step(0.69, fract(cellX.mul(0.333333).add(sh(0.31)))))
  const wHalf = mix(upHalf, mix(upHalf, bay.mul(0.46), shopfront), isGround).mul(narrowBay.mul(-0.28).add(1))
  const wl = mix(upLow, mix(float(1.0), float(0.42), shopfront), isGround)
  const wh = mix(mix(upHigh, upHigh.min(storey.sub(0.6)), tagged), mix(float(2.6), float(3.15), shopfront), isGround)
  const roomTop = yb.sub(cy).add(wh)
  const eaveMargin = mix(float(0.55), float(0.28), isOneStorey)
  const allowed = facadeOn.mul(blankReturn.oneMinus()).mul(step(roomTop, wallH.sub(eaveMargin)).max(isGlass))
    .mul(mix(step(1.5, cellX.abs().add(1)), step(0, yb), tagged.max(isOneStorey)))
    // A foundation exposed by sloping ground does not repeat lower storeys.
    .mul(mix(float(1), step(0, yb), isWall))
  const fw = mix(float(0.07), float(0.05), isGlass)
  const archOk = (x: Node, y: Node, half: Node, top: Node) => mix(float(1), step(x.mul(x).add(y.sub(top.sub(half)).max(0).pow(2)), half.mul(half)), isArch)
  const inOpen = allowed.mul(step(cu.abs(), wHalf)).mul(step(wl, cy)).mul(step(cy, wh)).mul(archOk(cu, cy, wHalf, wh))

  // Per-building & per-storefront-unit seeds (seam-free across walls because wallH is constant per wall).
  const wallHBucket = floor(wallH.mul(2))
  const bSeed = hash3(style.add(3.1), wallHBucket, float(7.3))
  const bSeed2 = hash3(style.add(11.7), wallHBucket, float(2.9))
  const shopSpanBays = mix(float(2), float(3), step(0.5, bSeed))
  const shopUnit = floor(cellX.div(shopSpanBays))
  const sfSeed = hash3(shopUnit, style.add(17.3), wallHBucket)
  const sfSeed2 = hash3(shopUnit.add(41.9), style.add(5.1), wallHBucket)

  // Window recess by parallax: where the view ray meets the glass plane decides pane, frame or reveal.
  const kIn = float(1).div(vn.negate().max(0.08))
  const depth = mix(mix(float(0.26), float(0.14), isShop), float(0.04), isGlass)
  const gu = cu.add(vt.mul(depth).mul(kIn))
  const gy = cy.add(vb.mul(depth).mul(kIn))
  const inRect = step(gu.abs(), wHalf).mul(step(wl, gy)).mul(step(gy, wh)).mul(archOk(gu, gy, wHalf, wh))
  const mullionPitch = mix(
    mix(float(STOREFRONT_MULLION_PITCHES_M[0]), float(STOREFRONT_MULLION_PITCHES_M[1]), step(0.25, sfSeed2)),
    mix(float(STOREFRONT_MULLION_PITCHES_M[2]), float(STOREFRONT_MULLION_PITCHES_M[3]), step(0.75, sfSeed2)),
    step(0.5, sfSeed2)
  )
  const shopMullionOn = step(0.22, bSeed2)
  const mullion = step(gu.abs(), fw.mul(0.5)).mul(step(0.62, wHalf))
    .add(step(fract(gu.div(mullionPitch).add(0.5)).sub(0.5).abs().mul(mullionPitch), fw.mul(0.4)).mul(isShop).mul(shopMullionOn))
    .min(1)
  const transomRatio = float(0.66).add(bSeed2.mul(0.14))
  const transomY = wl.add(wh.sub(wl).mul(transomRatio))
  const hasTransom = step(0.42, hash3(style, float(1.7), wallHBucket))
  const transom = step(gy.sub(transomY).abs(), fw.mul(0.5)).mul(hasTransom).mul(float(1).sub(isGlass))
  const inPane = step(gu.abs(), wHalf.sub(fw)).mul(step(wl.add(fw), gy)).mul(step(gy, wh.sub(fw))).mul(archOk(gu, gy, wHalf.sub(fw), wh.sub(fw))).mul(float(1).sub(mullion)).mul(float(1).sub(transom))
  const pane = inOpen.mul(inPane)
  const frame = inOpen.mul(inRect).mul(float(1).sub(inPane))
  const reveal = inOpen.mul(float(1).sub(inRect))
  const jambSide = step(wHalf, gu.abs())
  const revealN = mix(mix(vec3(0, 1, 0), vec3(0, -1, 0), step(wh, gy)), T.mul(gu.sign().negate()), jambSide)

  // Interior mapping: a box room per window behind the glass, faces from the room atlas, picked per window by hash.
  const wid = hash3(cellX, storeyIdx.add(isGround.mul(17)), style)
  const wid2 = hash3(cellX.add(31.7), storeyIdx, style.add(5))
  const rw = mix(bay.mul(0.5), bay.mul(0.5).add(0.6), isShop)
  const D = mix(float(4.2), float(6.5), isShop)
  const dz = vn.negate().max(0.002)
  const sgnT = vt.greaterThan(0).select(float(1), float(-1))
  const tx = rw.sub(gu.mul(sgnT)).div(vt.abs().max(0.0001))
  const ty = vb.greaterThan(0).select(sH.sub(gy), gy).div(vb.abs().max(0.0001))
  const tz = D.div(dz)
  const t = tx.min(ty).min(tz)
  const hx = gu.add(vt.mul(t))
  const hy = gy.add(vb.mul(t))
  const hz = dz.mul(t)
  const isBack = step(tz, tx.min(ty))
  const isSide = step(tx, ty).mul(float(1).sub(isBack))
  const isCeil = float(1).sub(isBack).sub(isSide).max(0).mul(step(0, vb))
  const isFloor = float(1).sub(isBack).sub(isSide).sub(isCeil).max(0)
  const fx = hx.div(rw).mul(0.5).add(0.5)
  const fz = hz.div(D)
  const fyRoom = hy.div(sH)
  const ruv = mix(mix(vec2(fx, fz), vec2(fz, fyRoom), isSide), vec2(fx, fyRoom), isBack)
  const row = isSide.add(isFloor.mul(2)).add(isCeil.mul(3))
  const upperVariant = floor(wid.mul(INTERIOR_UPPER_VARIANTS))
  const shopVariant = float(INTERIOR_SHOP_FIRST).add(floor(sfSeed2.mul(INTERIOR_SHOP_VARIANTS)))
  const variant = mix(upperVariant, shopVariant, isShop)
  const atlasUv = vec2(variant.add(ruv.x.clamp(0.03, 0.97)).div(INTERIOR_VARIANTS), row.add(ruv.y.clamp(0.03, 0.97)).div(INTERIOR_FACES))
  const lod = dist.mul(0.025).max(1).log2().clamp(0, 5)
  const room = texture(atlas, atlasUv).level(lod).rgb.mul(float(1).div(t.mul(0.1).add(1)))
  // Coherent suite & floor occupancy at night (replaces noisy 50/50 single-window static!):
  // Floors share an occupancy bias, horizontal 3-bay office/apartment suites light together, and tall towers
  // carry dark mechanical floors every ~13 storeys. Ground-floor shopfronts stay warmly illuminated.
  const suiteX = floor(cellX.div(3))
  const floorSeed = hash3(float(0.7), storeyIdx.add(isGround.mul(17)), style)
  const suiteSeed = hash3(suiteX.add(19.3), storeyIdx.add(isGround.mul(11)), style.add(7))
  const isTallTower = step(22, wallH).mul(isWall).mul(float(1).sub(isArch)).mul(float(1).sub(isGlass))
  const isMechFloor = step(22, wallH).mul(float(1).sub(isGround)).mul(step(0.92, fract(storeyIdx.add(2).div(13))))
  const floorActive = smoothstep(0.18, 0.78, floorSeed)
  const suiteThresh = mix(float(0.84), float(0.32), floorActive)
  const suiteLit = step(suiteThresh, suiteSeed).mul(step(0.16, wid2))
  const loneLit = step(0.86, wid2).mul(step(0.35, floorSeed))
  const lit = suiteLit.max(loneLit).mul(float(1).sub(isMechFloor)).max(isShop)
  // Office curtain walls lean cooler daylight-white at night; residential & brick facades lean warmer tungsten.
  const coolBias = mix(float(0.78), float(0.24), isGlass.max(isTallTower.mul(0.55)))
  const warm = mix(color('#ffcf8c'), color('#d6e7ff'), step(coolBias, fract(suiteSeed.mul(5.7).add(wid2.mul(1.9)))))
  const roomLight = mix(float(0.05).add(uDaylight.mul(0.28)), mix(float(1.18), float(1.48), isGlass), lit.mul(night)).mul(mix(float(0.82), float(1.18), isCeil))
  const interior = room.mul(roomLight).mul(mix(vec3(1, 1, 1), warm, lit.mul(night)))
  const blindFrac = step(0.45, fract(wid.mul(13.1))).mul(fract(wid2.mul(5.7)).mul(0.65).add(0.15)).mul(float(1).sub(isShop))
  const blind = step(wh.sub(fw).sub(wh.sub(wl).mul(blindFrac)), gy)
  const blindCol = mix(color('#e9e3d2'), color('#b9b2a2'), step(0.5, fract(wid.mul(3.1))))
  const behind = mix(interior, blindCol.mul(mix(float(0.06).add(uDaylight.mul(0.3)), float(0.75), lit.mul(night))), blind)
  const tiltY = vb.add(wid.sub(0.5).mul(0.18))
  // Crisp daytime cerulean sky Fresnel reflection on architectural glass (replaces flat matte grey-black panes).
  const skyDayRefl = mix(color('#3d4e5e'), color('#8ec0e8'), smoothstep(-0.22, 0.38, tiltY.negate()))
  const skyRefl = mix(skyDayRefl, color('#111d30'), night).mul(uDaylight.mul(0.68).add(0.14))
  const fres = mix(float(0.16), float(0.95), vn.abs().oneMinus().pow(3.2)).mul(mix(float(1), float(0.55), blind))
  const glassEmit = mix(behind, skyRefl, fres)

  // Wall surface: floor bands, cornice, plinth, sills, shop fascia, plaster grain and weathering streaks.
  const grain = texture(noiseTex, vec2(u, p.y).mul(0.11)).rgba
  const streakN = texture(noiseTex, vec2(u.mul(0.045), p.y.mul(0.006))).g
  const blotch = texture(noiseTex, vec2(u, p.y).mul(0.013)).a
  const band = float(1).sub(isGround).mul(step(cy, 0.22)).mul(groundOn.max(step(0.5, storeyIdx))).mul(facadeOn).mul(float(1).sub(isGlass))
  const cornice = step(yt, 0.6).mul(isWall).mul(vertical).mul(step(5, wallH))
  const plinth = step(yb, 0.75).mul(isWall).mul(vertical).mul(float(1).sub(isShop))
  const fasciaLo = float(3.32).add(sfSeed.mul(0.18))
  const fasciaHi = float(3.82).add(sfSeed.mul(0.20))
  const fascia = isShop.mul(step(0.32, sfSeed)).mul(step(fasciaLo, yb)).mul(step(yb, fasciaHi))
  const sill = allowed.mul(float(1).sub(isGlass)).mul(float(1).sub(isShop)).mul(step(cu.abs(), wHalf.add(0.07))).mul(step(wl.sub(0.09), cy)).mul(step(cy, wl))
  const underSill = allowed.mul(float(1).sub(isGlass)).mul(step(cu.abs(), wHalf.add(0.05))).mul(smoothstep(wl.sub(1.6), wl.sub(0.1), cy)).mul(step(cy, wl.sub(0.09)))
  const grime = smoothstep(0.5, 0.85, streakN).mul(0.18)
    .add(underSill.mul(smoothstep(0.35, 0.75, streakN).mul(0.24).add(0.08)))
    .add(blotch.sub(0.5).mul(0.14))
    .mul(facadeOn.max(isPlain)).mul(float(1).sub(isGlass.mul(0.7)))
  const uBrickShare = uniform(0)
  ;(uBrickShare as unknown as { onObjectUpdate: (fn: (frame: { object?: THREE.Object3D }, self: THREE.UniformNode<'float', number>) => void) => unknown }).onObjectUpdate(({ object }, self) => {
    const val = object?.userData?.kitBrickShare
    self.value = typeof val === 'number' ? val : 0
  })
  const plaster = float(0.93).add(grain.g.mul(0.14))
  // Region-gated brick, ashlar stone & New England clapboard courses (0 extra textures, pixel-filtered against Moiré):
  // never infer brick from wall colour alone — Alpine plaster kits carry warm cream/ochre tints.
  const isBrick = uBrickShare.mul(step(0.06, base.x.sub(base.z))).mul(float(1).sub(isGlass)).mul(facadeOn)
  const isLowHouse = step(wallH, 11.5).mul(float(1).sub(isArch))
  const isClapboard = uBrickShare.mul(float(1).sub(isBrick)).mul(float(1).sub(isGlass)).mul(isLowHouse).mul(facadeOn)
  const isAshlar = uBrickShare.mul(float(1).sub(isBrick)).mul(float(1).sub(isClapboard)).mul(float(1).sub(isGlass)).mul(step(0.08, float(1).sub(base.x.sub(base.z).abs().mul(6)))).mul(facadeOn)
  const brickPx = fwidth(u).div(0.24).max(fwidth(p.y).div(0.08))
  const brickVis = float(1).sub(smoothstep(0.35, 1.0, brickPx)).mul(float(1).sub(farFade))
  const brickRowI = floor(p.y.div(0.08))
  const brickU = u.div(0.24).add(brickRowI.mul(0.5))
  const brickColI = floor(brickU)
  const brickMortar = facadeBrickCoverage(u, p.y, fwidth(u), fwidth(p.y))
  // A discrete per-brick hash has no spatial average at a cell boundary.
  // Retain its near detail, but remove it before the cells approach Nyquist.
  const brickToneVis = float(1).sub(smoothstep(0.12, 0.45, brickPx))
  const brickTone = hash3(brickColI, brickRowI, style).sub(0.5).mul(0.16).mul(brickToneVis)
  const clapPx = fwidth(p.y).div(0.16)
  const clapVis = float(1).sub(smoothstep(0.28, 0.85, clapPx)).mul(float(1).sub(farFade))
  const clapF = fract(p.y.div(0.16))
  const clapShadow = smoothstep(0.0, 0.18, clapF)
  const ashlarPx = fwidth(u).div(1.2).max(fwidth(p.y).div(0.6))
  const ashlarVis = float(1).sub(smoothstep(0.3, 0.9, ashlarPx)).mul(float(1).sub(farFade))
  const ashlarRowI = floor(p.y.div(0.6))
  const ashlarU = u.div(1.2).add(ashlarRowI.mul(0.5))
  const ashlarColI = floor(ashlarU)
  const ashlarJoint = step(0.035, fract(p.y.div(0.6))).mul(step(0.02, fract(ashlarU)))
  const ashlarTone = hash3(ashlarColI, ashlarRowI, style).sub(0.5).mul(0.12)
  // US ground-floor grounding trim (water-table cap, storefront kickplate/belt course) and roofline parapet coping cap.
  const usWall = uBrickShare.mul(isWall).mul(vertical)
  const usWaterTable = usWall.mul(float(1).sub(isShop)).mul(step(0.68, yb)).mul(step(yb, 0.82))
  const usShopKick = usWall.mul(isShop).mul(step(yb, 0.42))
  const usBeltCourse = usWall.mul(step(7, wallH)).mul(step(4.08, yb)).mul(step(yb, 4.30)).mul(float(1).sub(isArch))
  const parapetH = float(0.26).add(sh(0.41).mul(0.14))
  const usParapetCap = usWall.mul(step(5, wallH)).mul(step(yt, parapetH))
  const usParapetFrieze = usWall.mul(step(5, wallH)).mul(step(parapetH, yt)).mul(step(yt, parapetH.add(0.34)))
  // Dressed limestone/granite lintel header above windows on brick & brownstone facades.
  const lintel = allowed.mul(isBrick).mul(float(1).sub(isShop)).mul(float(1).sub(isArch))
    .mul(step(cu.abs(), wHalf.add(0.08))).mul(step(wh, cy)).mul(step(cy, wh.add(0.16)))
  // Architectural variety for tall urban towers: dark bronze/slate spandrel bands linking ribbon windows
  // and vertical masonry/steel pilasters every 2 bays so skylines read as varied modern + classic towers.
  const ribbonTower = isTallTower.mul(step(0.46, sh(0.67)))
  const ribbonSpandrel = ribbonTower.mul(float(1).sub(isGround)).mul(step(wl, cy)).mul(step(cy, wh)).mul(float(1).sub(inOpen))
  const towerPilaster = isTallTower.mul(float(1).sub(ribbonTower)).mul(step(0.35, sh(0.23)))
    .mul(step(fract(u.div(bay.mul(2))).sub(0.5).abs(), 0.08))
  const curtainRib = isGlass.mul(step(0.08, fract(u.div(1.5).add(0.5)).sub(0.5).abs().mul(1.5).mul(2).oneMinus()).oneMinus())
  const awningLo = float(2.98).add(sfSeed2.mul(0.12))
  const awningHi = float(3.36).add(sfSeed2.mul(0.10))
  const awning = isShop.mul(step(0.48, sfSeed2)).mul(step(awningLo, yb)).mul(step(yb, awningHi))
  const signCol = Fn(() => {
    const c = color(STOREFRONT_FASCIA_PALETTE[0]).toVar()
    c.assign(mix(c, color(STOREFRONT_FASCIA_PALETTE[1]), step(0.125, sfSeed)))
    c.assign(mix(c, color(STOREFRONT_FASCIA_PALETTE[2]), step(0.25, sfSeed)))
    c.assign(mix(c, color(STOREFRONT_FASCIA_PALETTE[3]), step(0.375, sfSeed)))
    c.assign(mix(c, color(STOREFRONT_FASCIA_PALETTE[4]), step(0.5, sfSeed)))
    c.assign(mix(c, color(STOREFRONT_FASCIA_PALETTE[5]), step(0.625, sfSeed)))
    c.assign(mix(c, color(STOREFRONT_FASCIA_PALETTE[6]), step(0.75, sfSeed)))
    c.assign(mix(c, color(STOREFRONT_FASCIA_PALETTE[7]), step(0.875, sfSeed)))
    return c
  })()
  const awningCol = Fn(() => {
    const c = color(STOREFRONT_AWNING_PALETTE[0]).toVar()
    c.assign(mix(c, color(STOREFRONT_AWNING_PALETTE[1]), step(0.2, sfSeed2)))
    c.assign(mix(c, color(STOREFRONT_AWNING_PALETTE[2]), step(0.4, sfSeed2)))
    c.assign(mix(c, color(STOREFRONT_AWNING_PALETTE[3]), step(0.6, sfSeed2)))
    c.assign(mix(c, color(STOREFRONT_AWNING_PALETTE[4]), step(0.8, sfSeed2)))
    return c
  })()
  const frameCol = Fn(() => {
    const c = color(STOREFRONT_FRAME_PALETTE[0]).toVar()
    c.assign(mix(c, color(STOREFRONT_FRAME_PALETTE[1]), step(0.17, bSeed)))
    c.assign(mix(c, color(STOREFRONT_FRAME_PALETTE[2]), step(0.34, bSeed)))
    c.assign(mix(c, color(STOREFRONT_FRAME_PALETTE[3]), step(0.50, bSeed)))
    c.assign(mix(c, color(STOREFRONT_FRAME_PALETTE[4]), step(0.67, bSeed)))
    c.assign(mix(c, color(STOREFRONT_FRAME_PALETTE[5]), step(0.84, bSeed)))
    return c
  })()
  const cover = allowed.mul(wHalf.mul(2).mul(wh.sub(wl)).div(bay.mul(sH))).clamp(0, 0.8)

  // Roofs: clay tile or slate courses on pitched roofs; weathered tar-gravel membrane seams, ponding grime & rooftop mechanical pads on flat roofs.
  const slopeH = vec2(n.x, n.z).length().max(0.05)
  // Smooth slope falloff (low < high for WGSL/Metal) avoids a hard ring cutoff near curved vault crowns.
  const pitched = isRoof.mul(float(1).sub(smoothstep(0.93, 0.985, n.y)))
  const isTile = step(0.08, base.x.sub(base.z))
  const course = mix(float(0.22), float(0.32), isTile)
  const along = p.y.div(slopeH)
  const across = p.x.mul(n.z.negate()).add(p.z.mul(n.x)).div(slopeH)
  const colW = mix(float(0.3), float(0.24), isTile)
  // Filter roof courses by pixel footprint so sub-pixel tiles never form concentric Moiré arcs on vaults or shallow roofs.
  const coursePx = fwidth(along).div(course).max(fwidth(across).div(colW))
  const tileDetail = float(1).sub(smoothstep(0.15, 0.4, coursePx)).mul(float(1).sub(farFade))
  const rowF = fract(along.div(course))
  const rowI = floor(along.div(course))
  const colF = fract(across.div(colW).add(rowI.mul(0.5)))
  const colI = floor(across.div(colW).add(rowI.mul(0.5)))
  const tileJit = hash3(colI, rowI, style).sub(0.5).mul(mix(float(0.1), float(0.22), isTile)).mul(tileDetail)
  const rawGap = float(1).sub(smoothstep(0.0, 0.12, rowF).mul(smoothstep(0.0, 0.07, colF)).mul(smoothstep(1.0, 0.93, colF)))
  const gapMean = float(0.13)
  const gap = mix(gapMean, rawGap, tileDetail)
  const roofGrain = texture(noiseTex, vec2(p.x, p.z).mul(0.05)).g
  const roofFine = texture(noiseTex, vec2(p.x, p.z).mul(0.38)).r
  const roofPx = fwidth(p.x).max(fwidth(p.z))
  const flatMemVis = float(1).sub(smoothstep(0.18, 0.65, roofPx)).mul(float(1).sub(farFade))
  const flatSeam = step(fract(p.x.div(1.45)), float(0.032).add(roofPx.div(1.45))).mul(flatMemVis)
  // Deterministic rooftop HVAC / skylight / mechanical pad footprints & subtle cast-shadow rims (breaks up blank flat roofs!).
  const hvacCellX = floor(p.x.div(7.2))
  const hvacCellZ = floor(p.z.div(7.2))
  const hvacFx = fract(p.x.div(7.2))
  const hvacFz = fract(p.z.div(7.2))
  const hvacSeed = hash3(hvacCellX, hvacCellZ, style.add(23))
  const hvacOn = step(0.68, hvacSeed).mul(float(1).sub(farFade))
  const hvacPad = step(0.26, hvacFx).mul(step(hvacFx, 0.72)).mul(step(0.28, hvacFz)).mul(step(hvacFz, 0.68)).mul(hvacOn)
  const hvacRim = step(0.22, hvacFx).mul(step(hvacFx, 0.78)).mul(step(0.24, hvacFz)).mul(step(hvacFz, 0.74)).mul(float(1).sub(hvacPad)).mul(hvacOn)
  const pondGrime = smoothstep(0.46, 0.80, blotch.mul(0.62).add(roofGrain.mul(0.38))).mul(0.30)
  const tileAlb = base.mul(float(1).add(tileJit)).mul(float(1).sub(gap.mul(0.45))).mul(float(0.9).add(roofGrain.mul(0.2)))
  const flatBase = base
    .mul(float(0.76).add(roofGrain.mul(0.26)).add(roofFine.sub(0.5).mul(0.14)))
    .mul(float(1).sub(pondGrime).sub(flatSeam.mul(0.20)).sub(hvacRim.mul(0.32)))
  const hvacCapCol = mix(color('#8f959c'), color('#666b70'), fract(hvacSeed.mul(9.7))).mul(float(0.9).add(roofFine.mul(0.16)))
  const flatAlb = mix(flatBase, hvacCapCol, hvacPad.mul(0.78))
  const roofAlb = mix(flatAlb, mix(tileAlb, base.mul(0.95), farFade), pitched)
  // Slope-weighted snow caps on pitched/flat roofs (Arctic roofs carry crisp wind-drifted snow caps with bare dark ridge/eave lines).
  const roofSnowSlope = smoothstep(float(0.46), float(0.86), n.y)
  const roofSnowDrift = smoothstep(float(0.22), float(0.76), kitMid.g.mul(0.55).add(roofGrain.mul(0.45)).add(activeSnowMask.mul(0.42)))
  const snowTop = roofSnowSlope.mul(activeSnowMask).mul(mix(float(1.0), roofSnowDrift, uArcticFactor.mul(0.65))).mul(isRoof)

  // Flatten the facade wall/roof albedo chain inside a TSL Fn() stack so Three.js Node.build()
  // stays O(1) depth and avoids exponential Node.traverse() visits on iOS JavaScriptCore.
  const facadeWallAoMask = facadeOn.max(isPlain).mul(float(1).sub(isGlass.mul(0.75)))
  const facadeEaveMask = isWall.mul(vertical).mul(step(2.0, wallH))
  const albedo = Fn(() => {
    const wallAlb = base.mul(plaster).toVar()
    const brickFace = wallAlb.mul(float(0.95).add(grain.r.mul(0.1)).add(brickTone))
    const limeMortar = color('#b9b1a2').mul(float(0.86).add(grain.g.mul(0.16)))
    wallAlb.assign(mix(wallAlb, mix(limeMortar.mul(0.72), brickFace, brickMortar), isBrick.mul(brickVis).mul(0.72)))
    wallAlb.assign(mix(wallAlb, mix(wallAlb.mul(0.78), wallAlb.mul(1.03), clapShadow), isClapboard.mul(clapVis).mul(0.55)))
    const ashlarFace = wallAlb.mul(float(1.02).add(ashlarTone))
    wallAlb.assign(mix(wallAlb, mix(limeMortar.mul(0.78), ashlarFace, ashlarJoint), isAshlar.mul(ashlarVis).mul(0.62)))
    wallAlb.assign(mix(wallAlb, wallAlb.mul(mix(float(1.08), float(0.9), step(0.5, sh(0.29)))), band))
    wallAlb.assign(mix(wallAlb, wallAlb.mul(1.12).min(vec3(0.95, 0.95, 0.95)), cornice))
    wallAlb.assign(mix(wallAlb, wallAlb.mul(0.68), plinth))
    wallAlb.assign(mix(wallAlb, color('#b8b2a6').mul(float(0.9).add(grain.g.mul(0.14))), usWaterTable.mul(0.85)))
    wallAlb.assign(mix(wallAlb, wallAlb.mul(0.42), usShopKick.mul(0.82)))
    wallAlb.assign(mix(wallAlb, color('#c7c0b2').mul(float(0.92).add(grain.r.mul(0.12))), usBeltCourse.mul(0.78)))
    wallAlb.assign(mix(wallAlb, wallAlb.mul(0.74), usParapetFrieze.mul(0.68)))
    wallAlb.assign(mix(wallAlb, color('#cbc5b8').mul(float(0.94).add(grain.g.mul(0.1))), usParapetCap.mul(0.85)))
    wallAlb.assign(mix(wallAlb, color('#d7d0c0'), sill.mul(0.8)))
    wallAlb.assign(mix(wallAlb, color('#c9c3b4'), lintel.mul(0.75)))
    wallAlb.assign(mix(wallAlb, signCol, fascia))
    wallAlb.assign(mix(wallAlb, awningCol, awning.mul(0.82)))
    wallAlb.assign(mix(wallAlb, color('#5c6670'), curtainRib.mul(0.28).mul(float(1).sub(farFade))))
    wallAlb.assign(mix(wallAlb, color('#2a313a'), ribbonSpandrel.mul(0.72)))
    wallAlb.assign(mix(wallAlb, wallAlb.mul(1.10).min(vec3(0.92, 0.92, 0.92)), towerPilaster.mul(0.65)))
    wallAlb.assign(mix(wallAlb, base.mul(0.5), isGlass.mul(float(1).sub(inOpen))))
    wallAlb.assign(wallAlb.mul(float(1).sub(grime)))
    wallAlb.assign(buildWallGroundAndEaveAo(wallAlb, {
      heightAboveBase: yb,
      distanceBelowEave: yt,
      normalY: n.y,
      wallMask: facadeWallAoMask,
      eaveMask: facadeEaveMask,
      seed: style,
      uWetness,
      tilePitchM: 18.0,
      baseDarken: 0.34,
      baseDesat: 0.28,
      eaveDarken: 0.22,
      overhangDarken: 0.36,
      tonalAmp: 0.14
    }))
    wallAlb.assign(buildWeatherWetnessAlbedo(wallAlb, {
      uWetness,
      surfaceMask: facadeWallAoMask,
      sheenNoise: blotch,
      darkenStrength: 0.24
    }))
    const alb = mix(wallAlb, frameCol, frame).toVar()
    alb.assign(mix(alb, wallAlb.mul(0.72), reveal))
    alb.assign(mix(alb, color('#0b0e11'), pane))
    alb.assign(mix(alb, mix(wallAlb, color('#2a333a'), cover.mul(0.8)), farFade))
    const plainBase = buildWallGroundAndEaveAo(base.mul(float(0.9).add(grain.g.mul(0.2))), {
      heightAboveBase: yb,
      normalY: n.y,
      seed: style,
      uWetness,
      tilePitchM: 18.0,
      baseDarken: 0.32,
      baseDesat: 0.26,
      overhangDarken: 0.36,
      tonalAmp: 0.13
    })
    const out = mix(plainBase, alb, facadeOn.max(isPlain)).toVar()
    const wetRoofAlb = buildWeatherWetnessAlbedo(roofAlb, {
      uWetness,
      snowMask: snowTop,
      sheenNoise: roofGrain,
      darkenStrength: 0.36
    })
    out.assign(mix(out, wetRoofAlb, isRoof))
    out.assign(mix(out, color('#eef2f6'), snowTop.mul(0.85)))
    return out
  })()

  const wallRough = float(0.82).add(grain.r.mul(0.14)).sub(cornice.mul(0.1)).sub(sill.mul(0.15))
  // Single shared high-frequency micro-detail tap for facade brick/concrete roughness & normal relief
  const facadeMicro = buildMicroDetailPerturb(vec2(u, p.y), dist, {
    freq: 4.2,
    normalStrength: 0.22,
    roughStrength: 0.08,
    fadeStartM: 12,
    fadeEndM: 46
  })
  const roughness = Fn(() => {
    const wallGrainR = wallRough.add(facadeMicro.dRough.mul(facadeWallAoMask)).clamp(0.32, 0.98).toVar()
    const dryWallR = mix(mix(wallGrainR, float(0.45), frame), float(0.06), pane).toVar()
    const wallR = buildWeatherWetnessRoughness(dryWallR, {
      uWetness,
      surfaceMask: float(1).sub(pane),
      sheenNoise: blotch,
      wetRoughMin: 0.18,
      wetRoughMax: 0.34
    }).toVar()
    const dryRoofR = mix(float(0.88).add(grain.b.mul(0.1)), mix(float(0.62), float(0.76), isTile).add(gap.mul(0.16)), pitched).toVar()
    const wetRoofR = buildWeatherWetnessRoughness(dryRoofR, {
      uWetness,
      snowMask: snowTop,
      sheenNoise: roofGrain,
      wetRoughMin: 0.06,
      wetRoughMax: 0.16
    }).toVar()
    const r = mix(wallR, wetRoofR, isRoof).toVar()
    r.assign(mix(r, float(0.76), snowTop.mul(0.85)))
    return r
  })()

  const bumpU = grain.g.sub(0.5).mul(0.28)
  const bumpV = grain.a.sub(0.5).mul(0.28)
  const bandTilt = smoothstep(0.17, 0.22, cy).mul(band).sub(float(1).sub(smoothstep(0.0, 0.04, cy)).mul(band))
  const corniceTilt = float(1).sub(smoothstep(0.08, 0.14, yt)).sub(smoothstep(0.42, 0.52, yt)).mul(cornice)
  const usCapTilt = usParapetCap.mul(0.42).sub(usParapetFrieze.mul(0.18)).add(usWaterTable.mul(0.32)).add(usBeltCourse.mul(0.28))
  const masonryRecess = float(1).sub(brickMortar).mul(isBrick).mul(brickVis).mul(-0.18)
    .add(float(1).sub(ashlarJoint).mul(isAshlar).mul(ashlarVis).mul(-0.14))
  const sillTilt = sill.mul(0.9).add(lintel.mul(-0.45))
  const clapTilt = clapF.sub(0.5).mul(-0.35).mul(isClapboard).mul(clapVis)
  const tB = bumpV.add(bandTilt.mul(0.6)).add(corniceTilt.mul(0.8)).add(sillTilt).add(clapTilt).add(usCapTilt).add(masonryRecess)
  const nOut = Fn(() => {
    const wallN = N.add(T.mul(bumpU.add(facadeMicro.dNx))).add(vec3(0, 1, 0).mul(tB.add(facadeMicro.dNz).add(0.0001))).normalize().toVar()
    wallN.assign(mix(wallN, revealN, reveal))
    wallN.assign(mix(wallN, N, pane.add(frame).min(1)))
    const upRaw = vec3(n.x.mul(n.y).negate(), n.y.mul(n.y).oneMinus(), n.z.mul(n.y).negate())
    const upS = upRaw.div(upRaw.length().max(0.001))
    const roofN = n.add(upS.mul(rowF.sub(0.5).mul(0.35).add(rawGap.sub(gapMean).mul(-0.2))).mul(tileDetail)).add(vec3(bumpU, 0, bumpV).mul(0.5)).normalize()
    const out = mix(n.add(vec3(bumpU, 0, bumpV).mul(0.4)).normalize(), wallN, facadeOn.max(isPlain.mul(vertical))).toVar()
    out.assign(mix(out, mix(n, roofN, pitched), isRoof))
    out.assign(mix(n, out, relief))
    return out
  })()

  const farLit = cover.mul(suiteLit.max(loneLit)).mul(float(1).sub(isMechFloor)).mul(night).mul(farFade)
  const roofWetDrive = smoothstep(float(0.18), float(0.82), uWetness).mul(isRoof).mul(float(1).sub(snowTop))
  const roofWetFres = float(1).sub(V.y.abs().clamp(0, 1)).pow(3.0)
  const roofWetSheen = mix(color('#2a4262'), color('#8aa4c0'), uDaylight).mul(roofWetDrive.mul(roofWetFres).mul(float(0.11).add(roofGrain.mul(0.08))))
  const emissive = glassEmit.mul(pane).mul(float(1).sub(farFade)).add(mix(color('#ffcf8a'), color('#d6e7ff'), step(coolBias, fract(suiteSeed.mul(5.7)))).mul(farLit.mul(0.92))).add(roofWetSheen)
  const makeFacade = (name: string, mask: Node) => {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.82, metalness: 0.0 })
    m.name = name
    m.colorNode = albedo
    m.roughnessNode = roughness
    m.metalnessNode = float(0)
    m.normalNode = transformNormalToView(nOut)
    m.emissiveNode = emissive
    m.maskNode = mask
    return m
  }
  const lodCut = float(STATION_KIT_B_LOD_M[0]).add(screenIgn(floor(screenCoordinate.xy)).mul(STATION_KIT_B_LOD_M[1] - STATION_KIT_B_LOD_M[0]))
  const facade = makeFacade('StationKitFacade', ditherMask(uReveal))
  const facadeNear = makeFacade('StationKitFacadeNear', ditherMask(uReveal).and(dist.lessThan(lodCut)))
  const facadeFar = makeFacade('StationKitFacadeFar', ditherMask(uReveal).and(dist.greaterThanEqual(lodCut)))

  const road = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0 })
  road.name = 'StationKitRoad'
  const uZebraColour = uniform(new THREE.Color(0xe2e2da))
  const uCentreColour = uniform(new THREE.Color(0xe2e2da))
  const uLaneColour = uniform(new THREE.Color(0xe2e2da))
  const uDashPitch = uniform(9)
  const uMotorwayPitch = uniform(18)
  const uDashDuty = uniform(0.34)
  const uDoubleCentre = uniform(0)
  const bindRoadPaint = (u: THREE.UniformNode<'color', THREE.Color>, key: 'zebra' | 'centre' | 'lane' | 'sleeper') => {
    ;(u as unknown as { onObjectUpdate: (fn: (frame: { object?: THREE.Object3D }, self: THREE.UniformNode<'color', THREE.Color>) => void) => unknown }).onObjectUpdate(({ object }, self) => {
      const hex = object?.userData?.kitRoadPaint?.[key]
      if (typeof hex === 'number') self.value.setHex(hex)
    })
  }
  const bindRoadRule = (u: THREE.UniformNode<'float', number>, key: 'dashPitch' | 'motorwayPitch' | 'dashDuty' | 'doubleCentre') => {
    ;(u as unknown as { onObjectUpdate: (fn: (frame: { object?: THREE.Object3D }, self: THREE.UniformNode<'float', number>) => void) => unknown }).onObjectUpdate(({ object }, self) => {
      const val = object?.userData?.kitRoadPaint?.[key]
      if (typeof val === 'number') self.value = val
      else if (typeof val === 'boolean') self.value = val ? 1 : 0
    })
  }
  bindRoadPaint(uZebraColour, 'zebra')
  bindRoadPaint(uCentreColour, 'centre')
  bindRoadPaint(uLaneColour, 'lane')
  bindRoadRule(uDashPitch, 'dashPitch')
  bindRoadRule(uMotorwayPitch, 'motorwayPitch')
  bindRoadRule(uDashDuty, 'dashDuty')
  bindRoadRule(uDoubleCentre, 'doubleCentre')
  const uSleeperColour = uniform(new THREE.Color(SLEEPER_PATTERN_COLOUR.concrete))
  bindRoadPaint(uSleeperColour, 'sleeper')
  const rTint = attribute('tint', 'vec4')
  const roadCode = floor(rTint.w.mul(255).add(0.5))
  // Marked streets carry [across, along] metres in `span`, half width / 16 in tint.r, oneway (0|1) in tint.g,
  // and junction-fill (0|1) in tint.b (suppresses lane/edge markings & kerb gutter on unified junction polygons).
  const isStreet = step(ROAD_MARK_CODE - 0.5, roadCode)
  const isZebra = step(ROAD_ZEBRA_CODE - 0.5, roadCode).mul(step(roadCode, ROAD_ZEBRA_CODE + 0.5))
  const cls = roadCode.sub(ROAD_MARK_CODE)
  const rAcross = span.x
  const rAlong = span.y
  const halfW = rTint.x.mul(16)
  const isOneway = step(0.5, rTint.y)
  const isJunction = step(0.5, rTint.z).mul(isStreet)
  const aAbs = rAcross.abs()
  const major = step(cls, 4.5).mul(isStreet).mul(float(1).sub(isJunction))
  const w = halfW.mul(2)
  // A carriageway of a motorway has a hard shoulder outside its lanes (EU: 4 m shoulder; US separated: lanes * 3.5 + 1.0 m).
  const hardShoulder = step(cls, 0.5).mul(isStreet).mul(isOneway)
  const usMotorway = hardShoulder.mul(uDoubleCentre)
  const euMotorway = hardShoulder.mul(float(1).sub(uDoubleCentre))
  // Snap two-way streets to even lane counts (>= 2), eliminating odd 3-lane two-way ghosts on ~11 m primaries.
  const twoWayLanes = floor(w.div(TWO_WAY_LANE_PAIR_M)).mul(2).max(2)
  const oneWayStreetLanes = floor(w.div(ONE_WAY_STREET_LANE_M)).max(1)
  const streetLanes = mix(twoWayLanes, oneWayStreetLanes, isOneway)
  const euMwLanes = floor(w.sub(EU_MW_SHOULDER_M).div(EU_MW_LANE_DIV_M)).max(1)
  const usMwLanes = floor(w.sub(US_MW_SHOULDER_M).div(US_MW_LANE_M).add(0.5)).max(1)
  const mwLanes = mix(euMwLanes, usMwLanes, uDoubleCentre)
  const lanes = mix(streetLanes, mwLanes, hardShoulder)
  const usMwLaneW = w.sub(0.9).div(lanes).clamp(2.8, 3.75)
  const laneW = mix(mix(w.div(lanes), float(EU_MW_LANE_W_M), euMotorway), usMwLaneW, usMotorway)
  const paved = laneW.mul(lanes).mul(0.5)
  const dLane = fract(rAcross.add(paved).div(laneW).add(0.5)).sub(0.5).abs().mul(laneW)
  const inner = step(aAbs, paved.sub(0.8))
  const singleCentre = step(aAbs, 0.08)
  const doubleCentreLine = step(aAbs.sub(0.095).abs(), 0.055)
  const arterialTwoWay = step(cls, US_DOUBLE_CENTRE_MAX_CLS).mul(step(US_DOUBLE_CENTRE_MIN_HALF_M, halfW)).mul(step(1.5, lanes)).mul(uDoubleCentre)
  const hasCentre = step(3.5, lanes).max(arterialTwoWay).mul(float(1).sub(isOneway))
  const centre = mix(singleCentre, doubleCentreLine, uDoubleCentre).mul(hasCentre)
  // Suppress dashed lane bars inside the solid/double centerline band so no dash bleeds down the double-yellow gap.
  const clearCentre = float(1).sub(hasCentre.mul(step(aAbs, CENTRE_CLEAR_M)))
  const dash = step(fract(rAlong.div(mix(uDashPitch, uMotorwayPitch, hardShoulder).max(1))), uDashDuty)
  const laneLine = step(dLane, 0.07).mul(inner).mul(clearCentre).mul(dash).max(centre)
  const edgeLine = step(aAbs.sub(mix(halfW.sub(0.45), paved, hardShoulder)).abs(), 0.07)
  const markLine = major.mul(laneLine.max(edgeLine))
  // Crosswalk stripes (rAlong <= 3.25 m) + optional stop line behind crosswalk (rAlong in [4.15, 4.70 m], encoded in rTint.z: 0.5 = approaching half, 1.0 = full oneway width).
  // Add +0.25 phase so the stripe pattern is symmetric around rAcross=0 (avoids half-pitch shift if crossing strips meet).
  // Pixel-filtered smoothstep edges keep US crosswalks crisp close up without harsh stair-stepping.
  const crossPx = fwidth(rAcross).max(0.008)
  const crossInner = step(aAbs, halfW.sub(0.12).max(0.2))
  const zPhase = fract(rAcross.div(1.1).add(0.25))
  const zSharp = smoothstep(float(0.5).add(crossPx.div(1.1)), float(0.5).sub(crossPx.div(1.1)), zPhase)
    .mul(smoothstep(float(0.0), crossPx.div(1.1), zPhase))
  const zEdge = mix(step(zPhase, 0.5), zSharp, uDoubleCentre)
  const zebra = isZebra.mul(step(rAlong, 3.25)).mul(crossInner).mul(zEdge)
  const hasStop = step(0.25, rTint.z)
  const fullStop = step(0.75, rTint.z)
  const stopAcross = mix(step(0.15, rAcross), float(1), fullStop).mul(crossInner)
  const stopBar = isZebra.mul(hasStop).mul(step(4.15, rAlong)).mul(step(rAlong, 4.70)).mul(stopAcross)
  const isTrack = step(10.5, cls).mul(isStreet)
  const gutter = isStreet.mul(float(1).sub(isTrack)).mul(float(1).sub(isJunction)).mul(smoothstep(halfW.sub(0.85), halfW, aAbs))
  const curbSeam = isStreet.mul(float(1).sub(isTrack)).mul(float(1).sub(isJunction)).mul(smoothstep(halfW.sub(0.28), halfW, aAbs))
  // US curb/sidewalk concrete expansion joints (every 3 m) & subtle major-street transverse tar seams (every 15 m), pixel-filtered.
  const alongPx = fwidth(rAlong).max(0.008)
  const curbJointVis = float(1).sub(smoothstep(0.06, 0.28, alongPx)).mul(float(1).sub(farFade))
  const curbJoint = gutter.mul(uDoubleCentre).mul(curbJointVis).mul(step(fract(rAlong.div(3.0)), float(0.025).add(alongPx.div(3.0))))
  const tarSeamVis = float(1).sub(smoothstep(0.05, 0.18, alongPx)).mul(float(1).sub(smoothstep(80, 190, dist)))
  const tarSeam = major.mul(uDoubleCentre).mul(tarSeamVis).mul(step(fract(rAlong.div(15.0)), float(0.008).add(alongPx.div(15.0))))
  const pavers = isStreet.mul(step(6.5, cls)).mul(step(cls, 8.5))
  const scans = getLoadedGroundPbr()
  const asphaltScan = scans ? groundSurfaceNodes(scans.asphalt, worldXZ()) : null
  const grassScan = scans ? groundSurfaceNodes(scans.grass, worldXZ()) : null
  // Second meso-scale tap of the ALREADY-BOUND grass albedo (rotated 37°, ~11.5 m tile): 0 extra texture slots,
  // 0 extra draw calls — breaks up flat aerial solid-green washout across parks and gardens.
  const grassMesoUv = vec2(
    wXZ.x.mul(0.80).sub(wXZ.y.mul(0.60)),
    wXZ.x.mul(0.60).add(wXZ.y.mul(0.80))
  ).mul(0.087)
  const grassMesoDetail = scans
    ? texture(scans.grass.albedo, grassMesoUv).rgb.div(vec3(...GROUND_PBR_SPECS.grass.meanLinear)).clamp(0.42, 1.88)
    : vec3(1, 1, 1)
  const grassMeanTint = vec3(0.68, 0.72, 0.56)
  const roadNoise = sampleHexRgba(noiseTex, p.xz.mul(0.055))
  const grit = texture(noiseTex, p.xz.mul(0.9)).g
  // Subtle wheel-track polishing, stronger aggregate contrast, and paint wear (real-scan asphalt_02 when loaded, 0 extra textures).
  const tireTrackRaw = smoothstep(0.42, 0.0, aAbs.sub(laneW.mul(0.28)).abs()).add(smoothstep(0.42, 0.0, aAbs.sub(laneW.mul(0.72)).abs())).min(1)
  const tireTrack = tireTrackRaw.mul(float(1).sub(isJunction)).mul(float(0.78).add(roadNoise.g.mul(0.32))).clamp(0, 1)
  const paintWear = float(0.84).add(roadNoise.r.mul(0.2)).sub(tireTrack.mul(0.16)).clamp(0.50, 1.0)
  const asphaltDetail = asphaltScan
    ? pow(asphaltScan.detail.clamp(0.26, 2.6), vec3(1.72, 1.72, 1.72))
    : vec3(1, 1, 1)
  const asphaltGrit = float(0.90).add(grit.mul(0.22))
  const asphalt = asphaltScan
    ? vec3(0.078, 0.081, 0.088).mul(asphaltDetail).mul(float(0.84).add(roadNoise.g.mul(0.32))).mul(asphaltGrit).mul(float(1).sub(tireTrack.mul(0.20)))
    : vec3(0.102, 0.106, 0.114).mul(float(0.78).add(roadNoise.g.mul(0.36))).mul(float(0.86).add(grit.mul(0.28))).mul(float(1).sub(tireTrack.mul(0.16)))
  const paverGrid = step(0.06, fract(p.x.mul(2))).mul(step(0.06, fract(p.z.mul(4))))
  const paverCol = mix(color('#6f6a62'), color('#8d877d'), roadNoise.a).mul(mix(float(0.7), float(1), paverGrid))
  const rut = float(1).sub(smoothstep(0.3, 0.55, aAbs.sub(0.78).abs().add(roadNoise.b.sub(0.5).mul(0.35))))
  const gravel = mix(color('#8f8778'), color('#6b5a43'), isOneway).mul(float(0.72).add(grit.mul(0.5)))
  const vergeBase = mix(
    mix(color('#2d3f20'), color('#4e5032'), roadNoise.g).mul(REGION_PALETTE_UNIFORMS.uGrassTint),
    color('#5c4f36'),
    SEASON_UNIFORMS.uDry.mul(0.55)
  ).mul(float(0.78).add(grit.mul(0.44)))
  const verge = grassScan ? vergeBase.mul(pow(grassScan.detail.clamp(0.42, 1.95), vec3(1.35, 1.35, 1.35))) : vergeBase
  // Dutch/EU red cycle-track paint (#6e3a33) does not apply to North American paved concrete/asphalt trails (`uDoubleCentre === 1`).
  const bikeLaneMask = step(9.5, cls).mul(isStreet).mul(float(1).sub(isTrack)).mul(float(1).sub(uDoubleCentre)).mul(0.8)
  const trackGravelW = mix(rut.max(step(aAbs, halfW.sub(0.35)).mul(0.62)), rut, isOneway)
  const paint = markLine.max(zebra).max(stopBar).mul(paintWear)
  // Two-way centerlines use uCentreColour; US/CA one-way left edge lines (rAcross > 0) also use yellow uCentreColour per MUTCD.
  const isCentreCol = step(aAbs, 0.19).mul(float(1).sub(isOneway))
    .max(step(0.0, rAcross).mul(edgeLine).mul(isOneway).mul(uDoubleCentre))
  const lineCol = mix(uLaneColour, uCentreColour, isCentreCol)
  const paintCol = mix(mix(lineCol, uLaneColour, stopBar), uZebraColour, zebra).mul(float(0.8).add(grit.mul(0.25)))
  const streetish = isStreet.max(isZebra)
  const isBed = step(RAIL_BED_CODE - 0.5, roadCode).mul(step(roadCode, RAIL_BED_CODE + 0.5))
  const isSteel = step(RAIL_STEEL_CODE - 0.5, roadCode).mul(step(roadCode, RAIL_STEEL_CODE + 0.5))
  const isRunningTop = isSteel.mul(step(0.5, normalGeometry.y))
  const railTop = farRailTop(span.x, isRunningTop)
  road.positionNode = railTop.position
  // Rail beds carry [across, along] metres in `span`: sleepers every 0.6 m and two rails, box-filtered by the pixel footprint.
  const bAcross = span.x
  const bAlong = span.y
  const acrossPx = fwidth(bAcross).max(0.0005)
  const sleeperCov = sleeperCoverage(bAcross, bAlong).mul(paintedSleeperShare())
  const railD = abs(abs(bAcross).sub(0.7175))
  const railSharp = smoothstep(float(0.036).add(acrossPx), float(0.036).sub(acrossPx), railD)
  const railCov = mix(railSharp, float(0.072).div(acrossPx.mul(2).max(0.072)), smoothstep(0.05, 0.2, acrossPx).mul(step(railD, acrossPx.add(0.036))))
  const stoneGrain = texture(noiseTex, p.xz.mul(2.3)).r
  const shoulder = smoothstep(1.6, 1.9, abs(bAcross))
  const bedStones = ballastSurface(bedSurfaceNode(span.xy), bAcross)
  const ballastCol = getLoadedGroundPbr() ? bedStones.albedo : mix(color('#5e5a55'), color('#8a857d'), stoneGrain.mul(0.7).add(roadNoise.g.mul(0.3)))

  // Zero-texture multi-scale procedural detail + live seasonal snow cohesion for kit ground, lawns, and trackside
  // paving aprons (`roadCode === 3`, upward-facing). Reuses `noiseTex` (0 extra textures, 0 extra draw calls) with
  // pixel-footprint `fwidth` filtering so aggregate grain never aliases at grazing angles or distance.
  const isPlainGround = step(2.5, roadCode).mul(step(roadCode, 3.5))
  // Code 4 is finished ground above the railway (Penn West). The yard
  // coverage texture is two-dimensional and belongs to the lower level.
  const terrace = step(3.5, roadCode).mul(step(roadCode, 4.5))
  const isFlatGround = smoothstep(0.55, 0.9, n.y)
  const isNotRedBuffer = float(1).sub(smoothstep(0.15, 0.3, rTint.x.sub(rTint.y)))
  const isGroundPlane = isPlainGround.max(terrace).mul(isFlatGround).mul(isNotRedBuffer)

  // Semantic ground classes decoded directly from existing vertex tint (0 B pack delta):
  // GRASS ([0x5b6a3c..]), PAVING ([0x8e8a81..]), BALLAST ([0x5c5852..]), LOT_ASPHALT ([0x4c4d4f..]).
  const groundLuma = dot(rTint.xyz, vec3(0.299, 0.587, 0.114))
  const isGrassPad = smoothstep(0.015, 0.04, rTint.y.sub(rTint.x)).mul(smoothstep(0.08, 0.14, rTint.y.sub(rTint.z)))
  const isPavingPad = float(1).sub(isGrassPad).mul(smoothstep(0.42, 0.49, groundLuma))
  const isBallastPad = float(1).sub(isGrassPad).mul(float(1).sub(isPavingPad)).mul(smoothstep(0.005, 0.025, rTint.x.sub(rTint.z)))
  const isLotPad = float(1).sub(isGrassPad).mul(float(1).sub(isPavingPad)).mul(float(1).sub(isBallastPad))

  const groundPx = fwidth(wXZ.x).max(fwidth(wXZ.y))
  const microFade = float(1).sub(smoothstep(0.18, 0.85, groundPx))
  const aggrFade = float(1).sub(smoothstep(1.6, 6.5, groundPx))
  const kitAggr = texture(noiseTex, wXZ.mul(0.2 / 16)).rgba
  const kitSpeckle = texture(noiseTex, wXZ.mul(1.25 / 16)).rgba
  const aggrG = mix(float(0.5), kitAggr.g, aggrFade)
  const aggrB = mix(float(0.5), kitAggr.b, aggrFade)
  const speckR = mix(float(0.5), kitSpeckle.r, microFade)
  const speckG = mix(float(0.5), kitSpeckle.g, microFade)

  const luma = vec3(0.2126, 0.7152, 0.0722)
  // Reuse already-bound ballast scan, stones at their real size, for yard gravel grain so StationKitRoad stays <= 15/16 fragment texture slots.
  const yardGrain = scans
    ? mix(float(1), groundSurfaceNodes(scans.ballast, worldXZ()).albedo.dot(luma).div(vec3(...GROUND_PBR_SPECS.ballast.meanLinear).dot(luma)), float(1.4)).clamp(0.38, 2.1)
    : float(0.35).add(aggrG.mul(0.8)).add(kitSpeckle.r.mul(0.5))
  const rawGroundLin = rTint.xyz

  // 1. Weathered concrete & compacted-gravel trackside paving aprons (3.0 m expansion joints + aggregate grain + macro patina).
  const pavingUnified = mix(rawGroundLin, color('#78746c'), float(0.76))
  const pavingMineral = mix(color('#5c5851'), color('#8e8980'), kitMacro.g.mul(0.5).add(kitMid.g.mul(0.5)))
  const pavingBase = mix(pavingUnified, pavingMineral, float(0.65))
  const pavingScanDetail = asphaltScan ? mix(float(1), asphaltDetail.dot(luma).clamp(0.58, 1.55), float(0.72)) : float(1)
  const pavingGrain = float(0.8).add(aggrG.mul(0.26)).add(speckR.sub(0.5).mul(0.26)).add(speckG.sub(0.5).mul(0.12))
  const pavingStain = smoothstep(0.48, 0.82, kitMid.b.mul(0.55).add(kitMacro.a.mul(0.45))).mul(0.32)
  const pavingCracks = smoothstep(0.62, 0.86, aggrB).mul(aggrFade).mul(0.22)
  const slabVis = float(1).sub(smoothstep(0.10, 0.45, groundPx)).mul(float(1).sub(farFade))
  const slabJointX = step(fract(wXZ.x.div(3.0)), float(0.018).add(groundPx.div(3.0)))
  const slabJointZ = step(fract(wXZ.y.div(3.0)), float(0.018).add(groundPx.div(3.0)))
  const slabJoint = slabJointX.max(slabJointZ).mul(slabVis)
  const slabTone = fract(sin(floor(wXZ.x.div(3.0)).mul(12.9898).add(floor(wXZ.y.div(3.0)).mul(78.233))).mul(43758.5453)).sub(0.5).mul(0.08).mul(slabVis)
  const apronCol = pavingBase.mul(pavingGrain.add(slabTone)).mul(pavingScanDetail).mul(mix(float(1), yardGrain, 0.7)).mul(float(1).sub(pavingStain).sub(pavingCracks).sub(slabJoint.mul(0.24)))

  // Staggered 1.2 x 0.6 m stone flags use the existing mineral scan, with
  // pixel-filtered joints and small block-to-block changes in value.
  const paverCourse = wXZ.y.div(0.6)
  const flag = wXZ.x.div(1.2).add(fract(floor(paverCourse).mul(0.5)))
  const edge = fract(flag).sub(0.5).abs().negate().add(0.5).mul(1.2)
    .min(fract(paverCourse).sub(0.5).abs().negate().add(0.5).mul(0.6))
  const joint = smoothstep(float(0.012).add(groundPx), 0, edge).mul(float(0.01).div(groundPx.max(0.01))).mul(slabVis)
  const tone = fract(sin(floor(flag).mul(12.9898).add(floor(paverCourse).mul(78.233))).mul(43758.5453)).sub(0.5).mul(slabVis)
  const flags = mix(pavingBase, rawGroundLin, 0.24).mul(pavingGrain.add(tone.mul(0.18)))
    .mul(pavingScanDetail).mul(float(1).sub(joint.mul(0.58)).sub(pavingStain.mul(0.45)))
  const pavingCol = mix(apronCol, flags, terrace)

  // 2. Trackside yard ballast apron: crushed-granite speckle + rail corridor oil/soot staining.
  const ballastBase = mix(rawGroundLin, color('#524e48'), float(0.65))
  const ballastSpeck = float(0.74).add(aggrG.mul(0.28)).add(speckR.sub(0.5).mul(0.32)).add(speckG.sub(0.5).mul(0.16))
  const ballastOil = smoothstep(0.5, 0.8, kitMid.b.mul(0.6).add(kitMacro.a.mul(0.4))).mul(0.26)
  const ballastPadCol = (getLoadedGroundPbr() ? ballastSurface().albedo.mul(vec3(0.60, 0.62, 0.66)) : ballastBase.mul(ballastSpeck)).mul(float(1).sub(ballastOil))

  // 3. Asphalt lots: weathered dark tarmac aggregate + fine tar crack-seal veins + faded commuter parking bay stripes & stall oil drips (0 extra textures!).
  const lotBase = mix(rawGroundLin, color('#34373b'), float(0.72))
  const lotGrain = float(0.78).add(kitMacro.g.mul(0.20)).add(aggrG.mul(0.18)).add(speckR.sub(0.5).mul(0.22))
  const lotWear = smoothstep(0.48, 0.80, kitMid.b.mul(0.55).add(kitMid.a.mul(0.45))).mul(0.28)
  const tarCrack = float(1).sub(smoothstep(0.0, 0.022, abs(aggrB.sub(0.5)))).mul(aggrFade).mul(0.18)
  const lotBayVis = float(1).sub(smoothstep(0.12, 0.55, groundPx)).mul(float(1).sub(farFade))
  // A mapped car park beside the open line brings the frame of its own stalls (cityLots.ts).
  const lotXZ = mix(wXZ, span, step(1_000, span.x))
  const lotRowF = fract(lotXZ.y.div(16.5))
  const lotBayF = fract(lotXZ.x.div(2.75))
  const inStallBand = step(0.16, lotRowF).mul(step(lotRowF, 0.84))
  const stallDivider = step(lotBayF, float(0.045).add(groundPx.div(2.75))).mul(inStallBand)
  const stallSpine = step(abs(lotRowF.sub(0.5)), float(0.008).add(groundPx.div(16.5)))
  const stallPaintWear = smoothstep(0.28, 0.68, kitMacro.g.mul(0.65).add(aggrG.mul(0.35)))
  const stallStripe = stallDivider.max(stallSpine).mul(lotBayVis).mul(stallPaintWear).mul(0.52)
  const stallOil = smoothstep(0.24, 0.04, abs(lotBayF.sub(0.5))).mul(smoothstep(0.14, 0.02, abs(lotRowF.sub(0.34)).min(abs(lotRowF.sub(0.66))))).mul(lotBayVis).mul(0.24)
  const lotTarmac = (asphaltScan
    ? vec3(0.072, 0.075, 0.082).mul(asphaltDetail).mul(float(0.78).add(kitMacro.g.mul(0.32))).mul(float(0.90).add(grit.mul(0.20)))
    : lotBase.mul(lotGrain)
  ).mul(float(1).sub(lotWear).sub(tarCrack).sub(stallOil))
  const lotCol = mix(lotTarmac, color('#b8b4a6'), stallStripe)

  // 4. Lawns / gardens / parks: color-matched to BladeGrassField/GroundCoverRing (linear Y ~ 0.064–0.070)
  //    with restrained organic variation (no cloudy camouflage blotches) and extended mid-field blade/thatch grain.
  //    `rTint` stores raw sRGB bytes, so square it before mixing in linear space (fixes chalky blue/luma lift).
  const rawGrassLin = rTint.xyz.mul(rTint.xyz).clamp(0.0, 1.0)
  const kitMicroMottle = texture(noiseTex, wXZ.mul(0.11 / 16)).rgba
  const kitBladeTap = texture(noiseTex, wXZ.mul(2.8 / 16)).rgba
  const grassGrainFade = float(1.0).sub(smoothstep(0.35, 1.6, groundPx))
  const bladeGrain = mix(float(0.5), kitBladeTap.g.mul(0.55).add(kitBladeTap.a.mul(0.45)), grassGrainFade)
  const thatchSpeck = mix(float(0.5), kitSpeckle.g.mul(0.55).add(kitSpeckle.r.mul(0.45)), grassGrainFade)
  const grassToneCore = mix(rawGrassLin.mul(0.52), color('#2f4a1c'), float(0.86)).mul(REGION_PALETTE_UNIFORMS.uGrassTint)
  const grassMacroZone = smoothstep(0.22, 0.78, kitMacro.g)
  const grassMesoPatch = smoothstep(0.22, 0.78, kitMicroMottle.g.mul(0.62).add(kitMid.a.mul(0.38)))
  const grassMeadow = mix(color('#2a3f1d'), color('#4d5e2b'), grassMacroZone.mul(0.50).add(grassMesoPatch.mul(0.50))).mul(REGION_PALETTE_UNIFORMS.uGrassTint)
  const grassCloverHollow = smoothstep(0.48, 0.80, kitAggr.b.mul(0.55).add(kitMicroMottle.a.mul(0.45))).mul(0.18)
  const grassSoilPatch = smoothstep(0.62, 0.88, kitMid.b.mul(0.62).add(kitMacro.a.mul(0.38))).mul(0.18)
  const grassWarmDry = mix(color('#4e4c2a'), color('#786c3e'), kitMid.g)
  const mowBand = sin(wXZ.x.mul(0.55).add(wXZ.y.mul(0.18))).mul(0.024).mul(aggrFade).add(1.0)
  const grassLushBase = mix(
    mix(mix(grassToneCore, grassMeadow, float(0.82)), color('#1f3216'), grassCloverHollow),
    color('#4d3f25'),
    grassSoilPatch
  )
  const grassSummerBase = mix(grassLushBase, grassWarmDry, SEASON_UNIFORMS.uDry.mul(0.78)).mul(mowBand)
  const grassMicroFleck = float(0.76).add(bladeGrain.mul(0.48)).mul(float(0.86).add(thatchSpeck.mul(0.28))).mul(float(0.92).add(aggrG.mul(0.16)))
  const grassMesoContrast = pow(grassMesoDetail, vec3(1.18, 1.18, 1.18)).clamp(0.72, 1.32)
  const grassAerialMottle = mix(float(0.88), float(1.12), smoothstep(0.22, 0.78, kitMid.g))
  const grassSummer = grassScan
    ? mix(
        grassSummerBase,
        grassScan.albedo.mul(grassMeanTint).mul(REGION_PALETTE_UNIFORMS.uGrassTint),
        float(0.48).mul(float(1).sub(SEASON_UNIFORMS.uDry.mul(0.7)))
      )
        .mul(pow(grassScan.detail.clamp(0.36, 2.2), vec3(1.52, 1.52, 1.52)))
        .mul(mix(vec3(1, 1, 1), grassMesoContrast, float(0.38)))
        .mul(grassAerialMottle)
        .mul(grassMicroFleck)
    : grassSummerBase.mul(grassAerialMottle).mul(grassMicroFleck)
  const grassDormant = mix(color('#524b36'), color('#6b6146'), kitMid.g)
  const lawn = mix(grassSummer, grassSummerBase.mul(0.76), terrace.mul(0.55))
  const grassCol = mix(lawn, grassDormant, activeSnowMask.mul(0.8).max(SEASON_UNIFORMS.uDormant.mul(0.72)))

  const dryGroundCol = grassCol
    .mul(isGrassPad)
    .add(pavingCol.mul(isPavingPad))
    .add(ballastPadCol.mul(isBallastPad))
    .add(lotCol.mul(isLotPad))

  // Live seasonal snow blending matching WorldStreamer.ts `snowField` with organic drift breakup (zero rectangular stripes).
  const snowDriftBand = sin(wXZ.x.mul(0.18).add(wXZ.y.mul(0.11)).add(kitMid.g.mul(4.5))).mul(0.5).add(0.5)
  const kitSnowCol = mix(
    color('#b5c5d8'),
    color('#ebf2fa'),
    kitMacro.g.mul(0.45).add(kitMid.g.mul(0.33)).add(snowDriftBand.mul(0.22))
  )
  const driftNoise = kitMacro.a.mul(0.26).add(kitMid.g.mul(0.16)).sub(0.2)
  const driftVar = kitMid.g.mul(0.6).add(kitMacro.a.mul(0.4))
  const grassSnow = smoothstep(float(0.12), float(0.6), activeSnowMask.add(driftNoise.mul(0.75)))
    .mul(smoothstep(float(0.02), float(0.32), activeSnowMask))
    .mul(0.99)
  const pavingSnow = smoothstep(float(0.18), float(0.8), activeSnowMask.add(driftNoise))
    .mul(smoothstep(float(0.05), float(0.42), activeSnowMask))
    .mul(mix(float(0.76), float(0.94), driftVar))
  const ballastSnow = smoothstep(float(0.22), float(0.82), activeSnowMask.add(driftNoise))
    .mul(smoothstep(float(0.06), float(0.46), activeSnowMask))
    .mul(mix(float(0.52), float(0.74), driftVar))
  const lotSnow = smoothstep(float(0.18), float(0.76), activeSnowMask.add(driftNoise))
    .mul(smoothstep(float(0.05), float(0.42), activeSnowMask))
    .mul(mix(float(0.68), float(0.86), driftVar))
  const groundSnowAmt = grassSnow
    .mul(isGrassPad)
    .add(pavingSnow.mul(isPavingPad))
    .add(ballastSnow.mul(isBallastPad))
    .add(lotSnow.mul(isLotPad))
    .clamp(0.0, 0.99)

  const groundRainWet = uWetness.mul(float(1).sub(groundSnowAmt.mul(0.85)))
  // World-anchored rain puddles on kit paving aprons & asphalt lots (reuses already-fetched kitMacro & kitMid: 0 extra fetches/textures/draws!)
  const kitPuddleOnset = smoothstep(float(KIT_PUDDLE_WETNESS_ONSET), float(KIT_PUDDLE_WETNESS_FULL), groundRainWet)
  const kitPuddleBasin = kitMacro.g.mul(0.62).add(kitMid.a.mul(0.38))
  const kitPuddleThresh = mix(float(0.88), float(0.55), kitPuddleOnset)
  const kitPuddleMask = smoothstep(kitPuddleThresh.sub(0.055), kitPuddleThresh.add(0.025), kitPuddleBasin)
    .mul(kitPuddleOnset)
    .mul(isPavingPad.add(isLotPad).clamp(0.0, 1.0))
    .mul(isGroundPlane)
  const dampGroundCol = mix(dryGroundCol, dryGroundCol.mul(0.70), groundRainWet.mul(0.52))
    .mul(mix(float(1.0), float(0.48), kitPuddleMask))
  const snowedGroundCol = mix(dampGroundCol, kitSnowCol, groundSnowAmt)
  const detailedGroundCol = mix(rawGroundLin, snowedGroundCol, isGroundPlane)
  // Subtle weathering, wall-base/overhang AO & tile variation on bridge parapets, piers, girders & soffits (0 extra textures).
  const isBridgeWall = isPlainGround.mul(vertical).mul(isNotRedBuffer)
  const isBridgeSoffit = isPlainGround.mul(smoothstep(float(-0.12), float(-0.72), n.y)).mul(isNotRedBuffer)
  const bridgeStreak = texture(noiseTex, vec2(wXZ.x.add(wXZ.y).mul(0.18), p.y.mul(0.05))).g
  const bridgeWallRaw = rawGroundLin
    .mul(float(0.88).add(aggrG.mul(0.18)).add(speckR.sub(0.5).mul(0.1)))
    .mul(float(1).sub(smoothstep(0.52, 0.86, bridgeStreak).mul(0.16)))
  const bridgeWallMask = isBridgeWall.max(isBridgeSoffit)

  // Subtle winter snow dusting & plowed Arctic snowbank shoulders along curved streets (zero change in warm/no-snow seasons).
  const plowedBerm = smoothstep(float(0.56), float(0.96), aAbs.div(halfW.max(1.0))).mul(uArcticFactor).mul(0.88)
  const streetSnowEdge = gutter.mul(0.55).add(kitMid.g.mul(0.16)).max(plowedBerm).mul(activeSnowMask)
  const bedBaseCol = mix(mix(ballastCol.mul(bedContactShade(bAcross, bAlong)), uSleeperColour, sleeperCov), color('#6b5d52'), railCov.min(1))
  const bedSnowAmt = shoulder.mul(0.55).add(float(1).sub(railCov.min(1)).mul(0.22)).mul(activeSnowMask)
  const bedCol = mix(bedBaseCol, kitSnowCol, bedSnowAmt.clamp(0.0, 0.65))

  // Road Stage B2: sample the active corridor Road-Splat SDF on corridor `buildGround` paving pads (`roadCode < 1.5`,
  // r > 1985 m) so corridor roads remain continuous across built-up `cityTiles` as well as open terrain.
  const roadSplatPlaceholder = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat)
  roadSplatPlaceholder.name = 'StationKitRoadSplatPlaceholder'
  roadSplatPlaceholder.colorSpace = THREE.NoColorSpace
  roadSplatPlaceholder.flipY = false
  roadSplatPlaceholder.wrapS = THREE.ClampToEdgeWrapping
  roadSplatPlaceholder.wrapT = THREE.ClampToEdgeWrapping
  roadSplatPlaceholder.minFilter = THREE.LinearFilter
  roadSplatPlaceholder.magFilter = THREE.LinearFilter
  roadSplatPlaceholder.generateMipmaps = false
  roadSplatPlaceholder.needsUpdate = true
  const uSplatOrigin = uniform(new THREE.Vector2(0, 0))
  const uSplatAxisU = uniform(new THREE.Vector2(0, 0))
  const uSplatAxisV = uniform(new THREE.Vector2(0, 0))
  const uSplatBias = uniform(new THREE.Vector2(-1, -1))
  const uSplatActive = uniform(0)
  const splatRel = positionWorld.xz.sub(uSplatOrigin)
  const splatU = splatRel.dot(uSplatAxisU).add(uSplatBias.x)
  const splatV = splatRel.dot(uSplatAxisV).add(uSplatBias.y)
  const roadSplatNode = texture(roadSplatPlaceholder, vec2(splatU, splatV))
  const isGroundPad = step(roadCode, 1.5)
  const splatInBounds = step(float(0.001), splatU)
    .mul(step(splatU, float(0.999)))
    .mul(step(float(0.001), splatV))
    .mul(step(splatV, float(0.999)))
  const splatInnerFade = smoothstep(float(1985.0), float(2005.0), splatRel.length())
  const splatW = uSplatActive.mul(isGroundPad).mul(splatInBounds).mul(splatInnerFade)
  const splatSdf = roadSplatNode.r
  const splatFw = fwidth(splatSdf).max(float(0.035)).min(float(0.35))
  const splatAsphaltMask = smoothstep(float(0.5).sub(splatFw), float(0.5).add(splatFw), splatSdf).mul(splatW)
  const splatShoulderMask = smoothstep(float(0.10), float(0.48), splatSdf).mul(float(1).sub(splatAsphaltMask)).mul(splatW)
  const splatMajorCenter = smoothstep(float(0.76), float(0.92), splatSdf)
    .mul(float(1).sub(smoothstep(float(350.0), float(1400.0), dist)))
    .mul(splatAsphaltMask)
  const isHead = isRunningTop.mul(step(rTint.x.mul(0.9), rTint.z)).mul(float(1).sub(railTop.far.mul(smoothstep(0.7, 1, abs(railTop.across)))))
  // Edges beside a surveyed line: `span` is [along, height over the rail]. Joints fade before they get thinner than a pixel.
  const isCode = (c: number) => step(c - 0.5, roadCode).mul(step(roadCode, c + 0.5))
  const isStone = isCode(EDGE_STONE_CODE), isRib = isCode(EDGE_RIB_CODE), isCast = isCode(EDGE_CONCRETE_CODE), isHedge = isCode(EDGE_HEDGE_CODE).max(isCode(EDGE_HEDGE_LEAF_CODE))
  const isShoot = isCode(EDGE_HEDGE_LEAF_CODE).toVar()
  const isEdge = isStone.max(isRib).max(isCast).max(isHedge)
  const edgePx = fwidth(span.x).max(fwidth(span.y)).max(0.002)
  const line = (d: Node, half: number) => smoothstep(float(half).add(edgePx), float(half), d).mul(smoothstep(half * 14, half * 4, edgePx))
  const edgeMacro = texture(noiseTex, vec2(span.x.mul(0.045), span.y.mul(0.11))).rgba
  const edgeStreak = texture(noiseTex, vec2(span.x.mul(0.55), span.y.mul(0.035))).g
  const edgeGrain = texture(noiseTex, vec2(span.x, span.y).mul(1.3)).rgba
  const stain = smoothstep(0.5, 0.8, edgeStreak.mul(0.6).add(edgeMacro.b.mul(0.4))).mul(0.45)

  road.colorNode = Fn(() => {
    const bridgeAo = buildWallGroundAndEaveAo(bridgeWallRaw.toVar(), {
      heightAboveBase: p.y.max(float(0)),
      normalY: n.y,
      wallMask: bridgeWallMask.toVar(),
      uWetness,
      tilePitchM: 10.0,
      baseDarken: 0.38,
      baseDesat: 0.30,
      overhangDarken: 0.38,
      tonalAmp: 0.14
    }).toVar()
    const bridgeWet = buildWeatherWetnessAlbedo(bridgeAo, {
      uWetness,
      sheenNoise: bridgeStreak,
      darkenStrength: 0.30
    }).toVar()
    const detailedPlainCol = mix(detailedGroundCol, bridgeWet, bridgeWallMask).toVar()
    const yard = yardGroundShare(undefined, float(1).sub(isGrassPad).mul(PAVED_MORE_M)).mul(isGroundPlane).mul(isPlainGround).mul(float(1).sub(groundSnowAmt.mul(0.7))).toVar()
    const groundPadCol = mix(detailedPlainCol, yardGroundColor(yardGrain), yard).toVar()
    const groundWithShoulder = mix(groundPadCol, groundPadCol.mul(vec3(0.74, 0.73, 0.70)), splatShoulderMask.mul(0.5)).toVar()
    const splatAsphaltBase = mix(asphalt.mul(0.84), vec3(0.16, 0.16, 0.155), splatMajorCenter.mul(0.24)).toVar()
    const splatAsphaltCol = buildWeatherWetnessAlbedo(splatAsphaltBase, {
      uWetness,
      snowMask: activeSnowMask,
      sheenNoise: roadNoise.b,
      darkenStrength: 0.40
    }).toVar()
    const out = mix(groundWithShoulder, mix(splatAsphaltCol, kitSnowCol, activeSnowMask.mul(0.55)), splatAsphaltMask).toVar()

    const sCol = mix(asphalt, paverCol, pavers).toVar()
    sCol.assign(mix(sCol, color('#6e3a33'), bikeLaneMask))
    sCol.assign(mix(sCol, mix(verge, gravel, trackGravelW), isTrack))
    sCol.assign(sCol.mul(float(1).sub(gutter.mul(0.32).add(curbSeam.mul(0.22)).add(curbJoint.mul(0.18)).add(tarSeam.mul(0.24)).clamp(0, 0.55))))
    sCol.assign(buildWeatherWetnessAlbedo(sCol, {
      uWetness,
      snowMask: activeSnowMask,
      sheenNoise: roadNoise.b,
      darkenStrength: 0.40
    }))
    sCol.assign(mix(sCol, kitSnowCol, streetSnowEdge.clamp(0.0, 0.72)))
    out.assign(mix(out, mix(sCol, paintCol, paint.mul(step(0.35, grit.add(0.4)))), streetish))
    out.assign(mix(out, bedCol, isBed))

    const rlGrain = texture(noiseTex, p.xz.mul(0.9).add(p.y.mul(2.3))).g
    const rustCol = mix(vec3(0.05, 0.03, 0.022), vec3(0.155, 0.09, 0.056), rlGrain)
    const headCol = color('#cfd0cd').mul(float(0.84).add(texture(noiseTex, p.xz.mul(1.7)).r.mul(0.3)))
    const trackCol = mix(mix(rustCol, color(RAIL_FAR_SIDE_COLOUR), railTop.far), headCol, isHead)
    out.assign(mix(out, trackCol, isSteel))

    const stoneCourse = floor(span.y.div(0.32))
    const blockX = span.x.div(0.62).add(fract(stoneCourse.mul(0.37)))
    const stoneJoint = line(fract(span.y.div(0.32)).sub(0.5).abs().sub(0.5).abs().mul(0.32), 0.014).max(line(fract(blockX).sub(0.5).abs().sub(0.5).abs().mul(0.62), 0.014))
    const blockTone = fract(sin(floor(blockX).mul(12.9898).add(stoneCourse.mul(78.233))).mul(43758.5453))
    const stoneCol = rTint.xyz.mul(float(0.6).add(blockTone.mul(0.55)).add(edgeGrain.g.mul(0.35))).mul(float(1).sub(stoneJoint.mul(0.55)))
    const panelJoint = line(fract(span.x.div(3)).sub(0.5).abs().sub(0.5).abs().mul(3), 0.02)
    const castCol = rTint.xyz.mul(float(0.72).add(edgeMacro.g.mul(0.3)).add(edgeGrain.g.mul(0.16))).mul(float(1).sub(panelJoint.mul(0.5)))
    const ribWave = sin(span.x.mul(Math.PI * 2 / 0.16)).mul(0.5).add(0.5)
    const rib = mix(float(0.5), ribWave, smoothstep(0.08, 0.02, edgePx))
    const ribPost = line(fract(span.x.div(4)).sub(0.5).abs().sub(0.5).abs().mul(4), 0.07)
    const ribCol = mix(rTint.xyz.mul(float(0.62).add(rib.mul(0.62))), vec3(0.16, 0.165, 0.17), ribPost)
    const leafTone = texture(noiseTex, p.xz.mul(1.4).add(p.y.mul(0.7))).g
    const hedgeLin = rTint.xyz.mul(rTint.xyz)
    const hedgeCol = mix(hedgeLin.mul(vec3(0.40, 0.48, 0.30)), color('#2b3f20'), float(0.55)).mul(REGION_PALETTE_UNIFORMS.uGrassTint).mul(float(0.74).add(leafTone.mul(0.32)))

    const foot = smoothstep(1.8, 0.0, span.y).mul(0.28)
    const masonryRaw = mix(stoneCol, castCol, isCast).mul(float(1).sub(stain)).mul(float(1).sub(foot)).toVar()
    const masonry = buildWallGroundAndEaveAo(masonryRaw, {
      heightAboveBase: span.y.max(float(0)),
      normalY: n.y,
      uWetness,
      tilePitchM: 12.0,
      baseDarken: 0.24,
      baseDesat: 0.26,
      overhangDarken: 0.32,
      tonalAmp: 0.13
    }).toVar()
    const edgeRaw = mix(mix(masonry, ribCol, isRib), hedgeCol, isHedge).toVar()
    const edgeCol = buildWeatherWetnessAlbedo(edgeRaw, {
      uWetness,
      snowMask: activeSnowMask,
      sheenNoise: edgeMacro.g,
      darkenStrength: 0.32
    }).toVar()
    out.assign(mix(out, edgeCol, isEdge))
    return out
  })()

  // Single shared high-frequency micro-detail tap for road asphalt & bridge concrete roughness + normal
  const roadMicro = buildMicroDetailPerturb(p.xz, dist, {
    freq: 5.0,
    normalStrength: 0.24,
    roughStrength: 0.08,
    fadeStartM: 10,
    fadeEndM: 44
  })

  road.roughnessNode = Fn(() => {
    // Derive weathered asphalt micro-roughness directly from real-scan aggregate detail (bright stone = matte 0.94, dark binder = 0.66)
    // to keep StationKitRoad strictly within the 16-texture WebGPU/WebGL2 per-stage sampler limit.
    const asphaltBaseRough = asphaltScan
      ? float(0.56).add(asphaltDetail.dot(luma).mul(0.28)).clamp(0.56, 0.96)
      : float(0.88).add(roadNoise.r.mul(0.08))
    const groundPadDryRough = mix(
      float(KIT_PAVING_DRY_ROUGH_MIN).add(aggrG.mul(0.12)),
      mix(float(0.95), float(0.99), speckG),
      isGrassPad
    )
    const groundDryRough = mix(
      mix(
        groundPadDryRough,
        asphaltBaseRough,
        isLotPad
      ),
      mix(float(0.68), float(0.86), kitMacro.g.mul(0.5).add(aggrG.mul(0.5))),
      groundSnowAmt
    ).toVar()
    const out = mix(float(0.9), groundDryRough, isGroundPlane).toVar()
    const isRoadSurf = streetish.max(splatAsphaltMask).toVar()
    const streetDryRough = mix(asphaltBaseRough.sub(tireTrack.mul(0.16)).add(gutter.mul(0.06)).clamp(0.42, 0.96), float(0.62), paint).toVar()
    out.assign(mix(out, streetDryRough, isRoadSurf))
    const roadSnowGate = groundSnowAmt.mul(isGroundPlane).max(activeSnowMask.mul(isRoadSurf)).toVar()
    const roadSheen = roadNoise.b.mul(0.6).add(kitMid.a.mul(0.4)).toVar()
    const roadWetRough = buildWeatherWetnessRoughness(out, {
      uWetness,
      snowMask: roadSnowGate,
      sheenNoise: roadSheen,
      wetRoughMin: 0.045,
      wetRoughMax: 0.14
    }).toVar()
    const groundWetRough = buildWeatherWetnessRoughness(out, {
      uWetness,
      snowMask: groundSnowAmt.mul(isGroundPlane).toVar(),
      surfaceMask: float(1).sub(isGrassPad).toVar(),
      sheenNoise: kitMid.a,
      wetRoughMin: 0.14,
      wetRoughMax: 0.26
    }).toVar()
    out.assign(mix(groundWetRough, roadWetRough, isRoadSurf))
    out.assign(out.add(roadMicro.dRough.mul(isRoadSurf.max(bridgeWallMask)).mul(float(1).sub(kitPuddleMask))).clamp(0.045, 0.98))
    out.assign(mix(out, float(KIT_PUDDLE_ROUGHNESS_FLOOR), kitPuddleMask))
    const edgeDryRough = mix(
      mix(float(0.84).add(edgeGrain.r.mul(0.10)), float(0.82).add(edgeMacro.g.mul(0.10)).sub(stain.mul(0.1)), isCast),
      mix(float(0.44), float(0.9).add(edgeGrain.g.mul(0.08)), isHedge),
      isRib.max(isHedge)
    ).toVar()
    const edgeRough = buildWeatherWetnessRoughness(edgeDryRough, {
      uWetness,
      snowMask: activeSnowMask,
      surfaceMask: float(1).sub(isHedge).toVar(),
      sheenNoise: edgeMacro.g,
      wetRoughMin: 0.16,
      wetRoughMax: 0.28
    }).toVar()
    out.assign(mix(out, edgeRough, isEdge))
    out.assign(mix(out, float(0.85).sub(uWetness.mul(0.35)), isSteel))
    out.assign(mix(out, mix(float(0.26), float(0.12), uWetness), isHead))
    return out
  })()
  road.metalnessNode = isHead.mul(0.5).max(isRib.mul(0.34))
  const roadNormal = (groundNormals: boolean) => Fn(() => {
    const roadMicroMask = streetish.max(splatAsphaltMask).max(bridgeWallMask).mul(float(1).sub(activeSnowMask.mul(0.85))).mul(float(1).sub(kitPuddleMask)).toVar()
    const bareBump = float(1).sub(groundSnowAmt.mul(0.7)).mul(aggrFade.mul(0.24).add(microFade.mul(0.14))).toVar()
    const snowBump = groundSnowAmt.mul(0.14).toVar()
    const gBumpX = kitAggr.g.sub(0.5).add(kitSpeckle.r.sub(0.5).mul(microFade)).mul(bareBump)
      .add(kitMid.g.sub(0.5).mul(snowBump))
      .mul(isGroundPlane)
      .add(roadMicro.dNx.mul(roadMicroMask)).toVar()
    const gBumpZ = kitAggr.a.sub(0.5).add(kitSpeckle.g.sub(0.5).mul(microFade)).mul(bareBump)
      .add(snowDriftBand.sub(0.5).mul(snowBump))
      .mul(isGroundPlane)
      .add(roadMicro.dNz.mul(roadMicroMask)).toVar()
    const baseN = n.add(vec3(gBumpX, float(0), gBumpZ)).normalize().toVar()
    if (groundNormals && asphaltScan) {
      const dryAsphMask = streetish.max(splatAsphaltMask).max(isLotPad.mul(isGroundPlane)).mul(float(1).sub(activeSnowMask.mul(0.82))).mul(float(1).sub(kitPuddleMask)).toVar()
      const pavingMask = isPavingPad.mul(isGroundPlane).mul(float(1).sub(groundSnowAmt.mul(0.82))).mul(float(1).sub(kitPuddleMask)).toVar()
      const asphN = planarXzNormalWorld(asphaltScan.normalTS, baseN, float(1.58)).toVar()
      baseN.assign(mix(baseN, asphN, dryAsphMask.max(pavingMask.mul(0.62))).normalize())
    }
    if (groundNormals && grassScan) {
      const lawnMask = isGrassPad.mul(isGroundPlane).mul(float(1).sub(groundSnowAmt.mul(0.85))).toVar()
      const lawnN = planarXzNormalWorld(grassScan.normalTS, baseN, float(1.68)).toVar()
      baseN.assign(mix(baseN, lawnN, lawnMask).normalize())
    }
    const foliageN = n.add(vec3(edgeGrain.r.sub(0.5), float(0), edgeGrain.g.sub(0.5)).mul(0.16)).normalize().toVar()
    baseN.assign(mix(baseN, foliageN, isHedge))
    if (!groundNormals) return transformNormalToView(baseN.normalize())
    const stonesBare = float(1).sub(sleeperCov).mul(float(1).sub(railCov.min(1))).mul(float(1).sub(activeSnowMask.mul(0.5))).toVar()
    const bedN = planarXzNormalWorld(bedStones.normalTS, mix(vec3(0, 1, 0), n, isBed), stonesBare.mul(BALLAST_BUMP)).toVar()
    return transformNormalToView(mix(baseN, bedN, isBed).normalize())
  })()
  road.normalNode = roadNormal(true)
  const wetRoadDrive = smoothstep(float(0.16), float(0.80), uWetness).mul(float(1).sub(activeSnowMask.mul(0.85)))
  const wetStreetFres = float(1).sub(V.y.abs().clamp(0, 1)).pow(2.8)
  // No streetlamp positions feed this shared road material: periodic warm pools would light unlit roads too.
  // Keep only the wet sky sheen and the light from the actual train; physical lamp heads glow in props below.
  const wetStreetGlow = mix(color('#2d486c'), color('#94b0cc'), uDaylight).mul(wetStreetFres.mul(0.20))
  const wetStreetSheen = wetStreetGlow.mul(wetRoadDrive).mul(streetish.max(splatAsphaltMask)).mul(float(0.58).add(roadNoise.b.mul(0.62)))
  road.emissiveNode = trainWindowSpillNode(8.0, 0.42).mul(float(0.9).add(uWetness.mul(0.72))).add(wetStreetSheen)
  const props = new THREE.MeshStandardNodeMaterial({ roughness: 0.5, metalness: 0.2 })
  props.name = 'StationKitStreetProps'
  const propGrain = texture(noiseTex, worldXZ().mul(0.7).add(positionWorld.y)).g
  const isLampHead = step(float(6.28), positionLocal.y).mul(step(positionLocal.y, float(6.62))).mul(step(float(0.95), positionLocal.x))
  const isCarBody = step(positionLocal.y, float(1.55)).mul(step(float(0.34), positionLocal.y))
  props.vertexColors = true
  props.colorNode = vec3(1, 1, 1).mul(float(0.85).add(propGrain.mul(0.3)))
  props.roughnessNode = mix(float(0.38).add(propGrain.mul(0.36)), float(0.22).add(propGrain.mul(0.14)), isCarBody).sub(uWetness.mul(0.16)).clamp(0.08, 0.92)
  props.emissiveNode = color('#ffd28c').mul(isLampHead.mul(night).mul(2.1))
  props.maskNode = ditherMask(uReveal)
  // Simple shader-driven red/amber/green phase cycling for intersection signals (0 extra PointLights, 0 CPU ticks).
  // Hash per instanceIndex so every pixel and lens on one signal head shares a single steady phase.
  const signalProps = new THREE.MeshStandardNodeMaterial({ roughness: 0.45, metalness: 0.25 })
  signalProps.name = 'StationKitSignals'
  const sigCol = attribute('color', 'vec3')
  const isRedLens = step(0.75, sigCol.x).mul(step(sigCol.y, 0.35)).mul(step(sigCol.z, 0.3))
  const isAmberLens = step(0.75, sigCol.x).mul(step(0.55, sigCol.y)).mul(step(sigCol.z, 0.3))
  const isGreenLens = step(sigCol.x, 0.3).mul(step(0.7, sigCol.y)).mul(step(0.2, sigCol.z))
  const isAnyLens = isRedLens.max(isAmberLens).max(isGreenLens)
  const sigPhase = fract(time.div(18).add(fract(sin(float(instanceIndex).mul(12.9898)).mul(43758.5453))))
  const greenOn = step(sigPhase, 0.44)
  const amberOn = step(0.44, sigPhase).mul(step(sigPhase, 0.56))
  const redOn = step(0.56, sigPhase)
  const lensOn = isRedLens.mul(redOn).add(isAmberLens.mul(amberOn)).add(isGreenLens.mul(greenOn)).clamp(0, 1)
  const emitStrength = mix(float(1.6), float(3.2), night)
  signalProps.vertexColors = true
  signalProps.colorNode = mix(sigCol, mix(sigCol.mul(0.06), sigCol, lensOn), isAnyLens)
  signalProps.emissiveNode = sigCol.mul(isAnyLens).mul(lensOn).mul(emitStrength)
  signalProps.maskNode = ditherMask(uReveal)
  road.polygonOffset = true
  road.polygonOffsetFactor = -2
  road.polygonOffsetUnits = -4
  const uRoadMask = uniform(0)
  const roadKeep = uRoadMask.lessThan(0.5).or(uRoadMask.lessThan(1.5).and(streetish.greaterThan(0.5))).or(isZebra.greaterThan(0.5))
  const padRag = tslFbm3(worldXZ().mul(0.22)).mul(0.75).add(tslFbm3(worldXZ().mul(1.3)).mul(0.25))
  // On Greenland/Arctic kits, dissolve rectangular buildGround pad tiles softly into the surrounding snowfield/gravel
  // via multi-scale world-space noise so zero sharp square bare-earth rectangles sit under town buildings.
  const arcticPadCut = uArcticFactor.mul(0.52).mul(kitMacro.g.mul(0.65).add(kitMid.b.mul(0.35)))
  const padKeep = isGroundPlane.lessThan(0.5).or(span.y.lessThan(PAD_EDGE_SPAN - 50)).or(span.x.greaterThan(padRag.mul(0.9).add(0.04).add(arcticPadCut)))
  road.maskNode = ditherMask(uReveal).and(roadKeep).and(padKeep)

  // Guarded edge batches contain no ground/ballast faces: their unused normal maps leave room
  // for the already-shared leaf albedo and normal atlases without adding a draw or exhausting StationKitRoad's 15/16 slots.
  const hedge = road.clone()
  hedge.name = 'StationKitHedge'
  hedge.side = THREE.DoubleSide
  hedge.forceSinglePass = true
  hedge.maskNode = frontFacing.or(isHedge.greaterThan(0.5)).and(road.maskNode as Node)
  hedge.normalNode = roadNormal(false)
  const twigUrl = withAssetVersion('/textures/foliage/foliage_birch_albedo.ktx2')
  const twigCache = getActiveSharedTextureCache()
  const residentTwig = twigCache?.peek(twigUrl)
  const twigFallback = residentTwig ? null : new THREE.DataTexture(new Uint8Array([80, 100, 50, 255]), 1, 1)
  if (twigFallback) twigFallback.needsUpdate = true
  let ownedTwig: THREE.Texture | null = null
  const leafTexture = (source: THREE.Texture) => {
    const copy = source.clone()
    copy.colorSpace = THREE.SRGBColorSpace
    copy.needsUpdate = true
    ownedTwig = copy
    return copy
  }
  const twigTexture = residentTwig ? leafTexture(residentTwig) : twigFallback!
  const twigSamples: ReturnType<typeof texture>[] = []
  const twigSample = (at: Node, dx: Node = dFdx(at), dy: Node = dFdy(at)) => {
    const sample = texture(twigTexture, fract(at)).grad(dx, dy)
    twigSamples.push(sample)
    return sample
  }
  const twigWarp = texture(noiseTex, p.xz.mul(0.08)).rg.mul(0.2)
  // One fetch per pixel for the dense cores: the dominant projection.
  const leafAxes = normalLocal.abs()
  const xMajor = leafAxes.x.greaterThanEqual(leafAxes.y).and(leafAxes.x.greaterThanEqual(leafAxes.z))
  const yMajor = leafAxes.y.greaterThanEqual(leafAxes.z)
  const bodyUv = xMajor.select(vec2(p.z, p.y), yMajor.select(p.xz, vec2(p.x, p.y))).mul(4.5).add(twigWarp).toVar()
  const bodyDx = dFdx(bodyUv), bodyDy = dFdy(bodyUv)
  // A leaf card carries its size in sprays and the place on it (see `hedge` in railEdges.ts). The map holds one
  // round spray with a clear margin: turn, move and size it in each cell, let a second set cover the margins,
  // and leave out the sprays near the edge. A plain repeat shows as a grid of dots on a square board.
  const cardSize = floor(span.div(4).add(1e-3)).div(4).max(0.25).toVar()
  const leafUv = span.sub(floor(span.div(4).add(1e-3)).mul(4)).mul(0.5).mul(cardSize).mul(vec2(1, -1)).toVar()
  const leafDx = dFdx(leafUv), leafDy = dFdy(leafUv)
  const spray = (shift: number) => {
    const at = leafUv.add(shift).toVar(), cell = floor(at).toVar()
    const seed = cell.add(cardSize.mul(4)).add(shift * 37)
    const dice = fract(vec3(127.1, 269.5, 419.2).mul(seed.x).add(vec3(311.7, 183.3, 371.9).mul(seed.y)).sin().mul(43758.5)).toVar()
    const angle = dice.x.mul(Math.PI * 2)
    const turn = vec2(angle.cos(), angle.sin()).div(dice.y.mul(0.3).add(0.8)).toVar()
    const turned = (v: Node): Node => vec2(v.x.mul(turn.x).sub(v.y.mul(turn.y)), v.x.mul(turn.y).add(v.y.mul(turn.x)))
    const uv = turned(fract(at).sub(0.5).add(dice.zx.sub(0.5).mul(0.12))).add(0.5).clamp(0, 1).toVar()
    const fromCentre = abs(cell.add(0.5 - shift).mul(vec2(1, -1)).div(cardSize).sub(0.5)).mul(2)
    const inside = fromCentre.add(vec2(1).div(cardSize)).max(0).pow(3)
    const kept = inside.x.add(inside.y).lessThan(dice.z.mul(0.5).add(0.6)).select(float(1), float(0))
    const leaf = shift ? twigSample(uv, turned(leafDx), turned(leafDy)).mul(vec4(1, 1, 1, kept))
      : twigSample(mix(bodyUv, uv, isShoot), mix(bodyDx, turned(leafDx), isShoot), mix(bodyDy, turned(leafDy), isShoot)).mul(vec4(1, 1, 1, mix(float(1), kept, isShoot)))
    return { uv, turn, shade: dice.y.mul(0.4).add(0.8), leaf: leaf.toVar() }
  }
  const upper = spray(0), lower = spray(0.5)
  const onUpper = upper.leaf.a.greaterThanEqual(0.4).or(isShoot.lessThan(0.5)).toVar()
  const sprayUv = onUpper.select(upper.uv, lower.uv), sprayTurn = onUpper.select(upper.turn, lower.turn).normalize()
  const twig = onUpper.select(upper.leaf, lower.leaf).toVar()
  const sprayShade = mix(float(1), onUpper.select(upper.shade, lower.shade), isShoot)
  const normalUrl = withAssetVersion('/textures/foliage/foliage_birch_normal.ktx2')
  const residentNormal = twigCache?.peek(normalUrl)
  const normalFallback = residentNormal ? null : new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1)
  if (normalFallback) normalFallback.needsUpdate = true
  let ownedNormal: THREE.Texture | null = null
  const leafNormalTexture = (source: THREE.Texture) => {
    const copy = source.clone()
    copy.colorSpace = THREE.NoColorSpace
    copy.needsUpdate = true
    ownedNormal = copy
    return copy
  }
  const normalTexture = residentNormal ? leafNormalTexture(residentNormal) : normalFallback!
  const normalSamples: ReturnType<typeof texture>[] = []
  const leafNormalSample = (at: Node, dx: Node, dy: Node) => {
    const sample = texture(normalTexture, fract(at)).grad(dx, dy)
    normalSamples.push(sample)
    return sample
  }
  // One normal fetch per pixel, at the place of the leaf.
  const normalSample = leafNormalSample(mix(bodyUv, sprayUv, isShoot), mix(bodyDx, leafDx, isShoot), mix(bodyDy, leafDy, isShoot))
  const detailNormal = normalSample.xyz.mul(2).sub(1)
  const bodyBump = xMajor.select(vec3(0, detailNormal.y, detailNormal.x), yMajor.select(vec3(detailNormal.x, 0, detailNormal.y), vec3(detailNormal.x, detailNormal.y, 0))).mul(0.65)
  const bodyNormal = transformNormalToView(normalLocal.add(bodyBump).normalize())
  const edgeNormal = hedge.normalNode as Node
  hedge.normalNode = Fn(() => {
    const n = edgeNormal.mul(frontFacing.select(1, -1)).toVar()
    const dx = dFdx(positionView), dy = dFdy(positionView), ux = dFdx(leafUv), uy = dFdy(leafUv)
    const r1 = dy.cross(n), r2 = n.cross(dx)
    const t = r1.mul(ux.x).add(r2.mul(uy.x)).toVar(), b = r1.mul(ux.y).add(r2.mul(uy.y)).toVar()
    const scale = t.dot(t).max(b.dot(b)).max(1e-12).inverseSqrt()
    const bump = normalSample.xyz.mul(2).sub(1)
    const leaf = vec3(bump.x.mul(sprayTurn.x).add(bump.y.mul(sprayTurn.y)), bump.y.mul(sprayTurn.x).sub(bump.x.mul(sprayTurn.y)), bump.z)
    const mapped = t.mul(scale).mul(leaf.x).add(b.mul(scale).mul(leaf.y)).add(n.mul(leaf.z)).normalize()
    return mix(edgeNormal, mix(bodyNormal, mapped, isShoot), isHedge)
  })()
  let hedgeDisposed = false
  if (!residentTwig && typeof window !== 'undefined') {
    ;(twigCache ? twigCache.getOrLoad(twigUrl) : loadKtx2Texture(twigUrl))
      .then((loaded) => {
        if (hedgeDisposed) return
        const loadedTwig = leafTexture(loaded)
        for (const sample of twigSamples) sample.value = loadedTwig
        hedge.needsUpdate = true
      })
      .catch(() => {})
  }
  if (!residentNormal && typeof window !== 'undefined') {
    ;(twigCache ? twigCache.getOrLoad(normalUrl) : loadKtx2Texture(normalUrl))
      .then((loaded) => {
        if (hedgeDisposed) return
        const loadedNormal = leafNormalTexture(loaded)
        for (const sample of normalSamples) sample.value = loadedNormal
        hedge.needsUpdate = true
      })
      .catch(() => {})
  }
  const twigDetail = twig.rgb.div(vec3(0.574, 0.480, 0.202)).clamp(0.25, 2)
  const twigCol = twigDetail.mul(sprayShade).mul(color('#415a30')).mul(REGION_PALETTE_UNIFORMS.uGrassTint).mul(float(0.6).add(rTint.y.mul(1.3)))
  const coreCol = color('#35472a').mul(float(0.55).add(rTint.y.mul(1.2))).mul(REGION_PALETTE_UNIFORMS.uGrassTint)
  const hedgeAlbedo = mix(coreCol, twigCol, twig.a).mul(mix(float(0.35), float(1), isShoot))
  hedge.colorNode = mix(road.colorNode, hedgeAlbedo, isHedge)
  // Cheap thin-leaf sky transmission; keep the inset woody cores dark and leaves unlit at night.
  hedge.emissiveNode = (road.emissiveNode as Node).add(twigCol.mul(float(1).sub(night)).mul(isShoot).mul(frontFacing.select(0.025, 0.11)))
  hedge.opacityNode = mix(float(1), twig.a, isShoot)
  // Reject leaf gaps before the expensive shared road albedo/light work.
  hedge.maskNode = (hedge.maskNode as Node).and(mix(float(1), twig.a, isShoot).greaterThanEqual(0.4))

  let boundRoadSplatTex: THREE.Texture | null = null
  const setRoadSplat = (active: ActiveRoadSplat | null) => {
    if (!active) {
      if (boundRoadSplatTex !== null) {
        boundRoadSplatTex = null
        roadSplatNode.value = roadSplatPlaceholder
      }
      uSplatActive.value = 0
      return
    }
    if (boundRoadSplatTex !== active.texture) {
      boundRoadSplatTex = active.texture
      roadSplatNode.value = active.texture
    }
    uSplatOrigin.value.set(active.originX, active.originZ)
    uSplatAxisU.value.set(active.axisUx, active.axisUz)
    uSplatAxisV.value.set(active.axisVx, active.axisVz)
    uSplatBias.value.set(active.biasU, active.biasV)
    uSplatActive.value = active.reveal
  }

  return {
    facade,
    facadeNear,
    facadeFar,
    road,
    hedge,
    props,
    signalProps,
    uReveal,
    uZebraColour,
    uCentreColour,
    uLaneColour,
    uDashPitch,
    uMotorwayPitch,
    uDashDuty,
    uDoubleCentre,
    uRoadMask,
    setRoadSplat,
    dispose() {
      hedgeDisposed = true
      twigFallback?.dispose()
      ownedTwig?.dispose()
      normalFallback?.dispose()
      ownedNormal?.dispose()
      hedge.dispose()
      setRoadSplat(null)
      facade.dispose()
      facadeNear.dispose()
      facadeFar.dispose()
      road.dispose()
      props.dispose()
      signalProps.dispose()
      atlas.dispose()
      roadSplatPlaceholder.dispose()
    }
  }
}
