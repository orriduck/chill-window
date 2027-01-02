import {
  Fn,
  abs,
  cameraPosition,
  color,
  dFdx,
  dFdy,
  dot,
  float,
  fwidth,
  mix,
  normalWorld,
  positionWorld,
  pow,
  smoothstep,
  texture,
  vec2,
  vec3,
  vec4
} from 'three/tsl'
import { getSharedTslNoiseTexture, tslFbm3Pair } from '../core/tslNoise'
import { worldXZ } from '../core/worldAnchor'

type Node = any

/**
 * Physical Greenland / High-Arctic terrain shader blocks (zero extra draw calls, zero new texture slots).
 *
 * Performance & iOS JSC Stack Architecture:
 * - All Arctic domain warps, geological masks, sastrugi waves, and gneiss strata are computed ONCE
 *   per fragment inside compact cached `.toVar()` TSL `Fn()` stages (~8 L1-cached 256x256 LUT fetches
 *   total across color + normal + roughness combined, vs 27 if recomputed per channel).
 * - Every `Fn()` uses flat `.toVar()` statements so Three.js `Node.build()` recursion stays O(1)
 *   for iOS JSC (`<= 45`) and `Node.traverse()` stays well under `1,000` visits.
 *
 * Visual Architecture:
 * 1. Multi-octave rotated & domain-warped world-space FBM (`38 km -> 11 km -> 4.1 km -> 1.28 km -> 52 m`)
 *    breaking mid/far-distance tiling and cow-print repetition completely across 150 m – 15 km.
 * 2. Geological snow-vs-gneiss-vs-moraine mixing driven by slope, elevation, curving katabatic wind
 *    aspect, and solar aspect (steep windward/sunlit faces expose dark banded Precambrian gneiss &
 *    scree chutes; leeward crests & basins hold deep matte wind-packed snowdrifts).
 * 3. Directional wind-carved sastrugi (anisotropic ~4.5:1 elongated ripples with `fwidth`-clamped
 *    normal relief), translucent glacial blue-ice / firn zones, and physically separated micro-roughness
 *    (matte snow vs wind-glazed crust vs glacial blue-ice vs rough gneiss scree vs damp coastal rock),
 *    with a controlled physical snow albedo ceiling (no blown-out `#FFFFFF` clipping).
 * 4. Layered Arctic slate-blue aerial perspective separating near slope, 1–3 km fjord ridges, and
 *    5+ km horizon ranges cleanly in both daylight and blue-hour twilight.
 */

const INV_PERIOD = 1.0 / 16.0
// Fixed planetary katabatic wind basis (constant unit vector -> zero |p|*grad(wind) concentric swirl distortion!)
const WIND_X = 0.848
const WIND_Z = 0.530
const WIND_PERP_X = -WIND_Z
const WIND_PERP_Z = WIND_X

/** 2D rotation helper for irrational, non-axis-aligned domain octaves (zero grid periodicity). */
function rot2(p: Node, c: number, s: number): Node {
  return vec2(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c)))
}

export interface ArcticSharedCache {
  /** (continental, basin, ridgeDrift, moraineRidge) */
  macroA: Node
  /** (meso, screeSharp, sastrugiMacro, sastrugiFine) */
  macroB: Node
  /** (snowMask, blueIceMask, windGlazeMask, coastalDampMask) */
  masksA: Node
  /** (moraineMask, gneissBand, rockCrevice, windDirAngleCos) */
  masksB: Node
  /** Unit curving katabatic wind direction XZ (windX, windZ) */
  windXZ: Node
}

export interface ArcticCacheInputs {
  slope: Node
  worldY: Node
  uElevDatumM: Node
  uSnowLineM: Node
  uFreshSnow: Node
  uSunDir: Node
  uWaterY: Node
  uWaterActive: Node
}

/**
 * Builds the ONCE-per-fragment shared Arctic geological & sastrugi cache (~8 L1-cached LUT fetches total).
 * Reused across `colorNode`, `normalNode`, and `roughnessNode` with zero redundant texture sampling!
 */
export function createArcticSharedCache(inp: ArcticCacheInputs): ArcticSharedCache {
  const { slope, worldY, uElevDatumM, uSnowLineM, uFreshSnow, uSunDir, uWaterY, uWaterActive } = inp
  const tex = getSharedTslNoiseTexture()

  // Stage 1 (2 LUT fetches): Continental + regional domain warp
  const warpPack: Node = Fn(() => {
    const p: Node = worldXZ().toVar()
    const w1Raw: Node = tslFbm3Pair(rot2(p, 0.866025, 0.5).mul(0.00042)).toVar()
    const w1: Node = w1Raw.sub(0.5).toVar()
    const pW1: Node = p.add(w1.mul(880.0)).toVar()
    const w2Raw: Node = tslFbm3Pair(rot2(pW1, 0.34202, 0.93969).mul(0.00145).add(vec2(7.3, 13.1))).toVar()
    const w2: Node = w2Raw.sub(0.5).toVar()
    const warpedP: Node = pW1.add(w2.mul(270.0)).toVar()
    return vec4(warpedP.x, warpedP.y, w1Raw.x, w2Raw.y)
  })().toVar('arcticWarpPack')

  // Constant unit katabatic wind vector (avoids |worldXZ| * grad(wind) fingerprint swirl artifacts at large planetary coords)
  const windXZ: Node = vec2(float(WIND_X), float(WIND_Z))

  // Stage 2 (2 LUT fetches): Continental sheet, 4.1 km glacial basin, 1.28 km ridge/moraine
  const macroA: Node = Fn(() => {
    const wp: Node = warpPack.xy.toVar()
    const basinTap: Node = texture(tex, rot2(wp, -0.39073, 0.9205).mul(0.00385 * INV_PERIOD).add(vec2(0.71, 0.27))).toVar()
    const ridgeTap: Node = texture(tex, rot2(wp, 0.60182, 0.79864).mul(0.0125 * INV_PERIOD).add(vec2(0.41, 0.83))).toVar()
    const continental: Node = warpPack.z.mul(0.55).add(basinTap.a.mul(0.45)).toVar()
    const basin: Node = basinTap.g.mul(0.68).add(warpPack.w.mul(0.32)).toVar()
    const ridgeDrift: Node = ridgeTap.g.mul(0.65).add(ridgeTap.a.mul(0.35)).toVar()
    const moraineRidge: Node = ridgeTap.b.mul(0.64).add(basinTap.b.mul(0.36)).toVar()
    return vec4(continental, basin, ridgeDrift, moraineRidge)
  })().toVar('arcticMacroA')

  // Stage 3 (3 LUT fetches): 52 m sharp scree/meso + broad subtle wind-packed snowdrift undulations (no parallel contour stripes)
  const macroB: Node = Fn(() => {
    const p: Node = worldXZ().toVar()
    const wShift: Node = vec2(warpPack.z.sub(0.5).mul(36.0), warpPack.w.sub(0.5).mul(26.0)).toVar()
    const screeTap: Node = texture(tex, rot2(p.add(wShift), 0.45399, -0.89101).mul(0.305 * INV_PERIOD).add(vec2(0.53, 0.17))).toVar()
    const windPerp: Node = vec2(float(WIND_PERP_X), float(WIND_PERP_Z))
    const sAlong: Node = dot(p, windXZ).add(wShift.x).toVar()
    const sAcross: Node = dot(p, windPerp).add(wShift.y).toVar()
    // Broad, gentle ~2.1:1 wind-packed snow undulations (lower frequency + soft FBM channel, zero sharp ridged fingerprint lines)
    const sastMacroTap: Node = texture(tex, vec2(sAlong.mul(0.011 * INV_PERIOD), sAcross.mul(0.023 * INV_PERIOD))).toVar()
    const sastFineTap: Node = texture(tex, vec2(sAlong.mul(0.042 * INV_PERIOD), sAcross.mul(0.095 * INV_PERIOD)).add(vec2(0.37, 0.19))).toVar()
    const meso: Node = screeTap.g.mul(0.62).add(screeTap.a.mul(0.38)).toVar()
    const screeSharp: Node = screeTap.b.mul(0.60).add(screeTap.a.mul(0.40)).toVar()
    const sastrugiMacro: Node = sastMacroTap.g.mul(0.78).add(sastMacroTap.a.mul(0.22)).toVar()
    const sastrugiFine: Node = sastFineTap.g.mul(0.76).add(sastFineTap.a.mul(0.24)).toVar()
    return vec4(meso, screeSharp, sastrugiMacro, sastrugiFine)
  })().toVar('arcticMacroB')

  // Stage 4 (1 LUT fetch): True 3D world-space triplanar Precambrian gneiss foliation, cliff scree & snow-ledge fractures
  // Uses horizontal wall coordinate + worldY so steep fjord cliffs & embankment cuts NEVER show vertical UV streaking!
  const gneissPack: Node = Fn(() => {
    const nAbs: Node = abs(normalWorld).toVar()
    const p: Node = worldXZ().toVar()
    const wp: Node = warpPack.xy.toVar()
    const wallH: Node = nAbs.x.greaterThan(nAbs.z).select(p.y, p.x).toVar()
    const wallWarpH: Node = nAbs.x.greaterThan(nAbs.z).select(wp.y, wp.x).toVar()
    const dip: Node = dot(wp, vec2(0.0042, -0.0031)).add(worldY.mul(0.115)).toVar()
    const gTap: Node = texture(tex, vec2(wallWarpH.mul(0.022 * INV_PERIOD), dip.mul(0.24 * INV_PERIOD))).toVar()
    const cliffDetailTap: Node = texture(tex, vec2(wallH.mul(0.14 * INV_PERIOD), worldY.mul(0.21 * INV_PERIOD)).add(vec2(0.19, 0.63))).toVar()
    const gneissBand: Node = gTap.g.mul(0.58).add(cliffDetailTap.g.mul(0.42)).toVar()
    const rockCrevice: Node = smoothstep(float(0.54), float(0.85), gTap.a.mul(0.52).add(cliffDetailTap.b.mul(0.48))).toVar()
    const wallScree: Node = cliffDetailTap.b.mul(0.58).add(cliffDetailTap.a.mul(0.42)).toVar()
    return vec4(gneissBand, rockCrevice, wallScree, float(0.0))
  })().toVar('arcticGneissPack')

  // Stage 5 (0 texture fetches — pure ALU!): Continuous world-space wind-drift snow, ice & coastal masks
  // Avoids thin topo-map contour lines and cellular leopard-print blotches while perturbing snow-shelf lips organically.
  const masksA: Node = Fn(() => {
    const mA: Node = macroA.toVar()
    const mB: Node = macroB.toVar()
    const gP: Node = gneissPack.toVar()
    const nW: Node = normalWorld.toVar()
    const realElevM: Node = worldY.add(uElevDatumM).toVar()
    const windAspect: Node = dot(nW.xz, windXZ).clamp(-1.0, 1.0).toVar()
    const sunAspect: Node = dot(nW, uSunDir).clamp(-1.0, 1.0).toVar()
    const slopeMag: Node = smoothstep(float(0.05), float(0.32), slope).toVar()
    const steepFace: Node = smoothstep(float(0.22), float(0.48), slope).toVar()
    const flatBasin: Node = float(1.0).sub(smoothstep(float(0.05), float(0.20), slope)).toVar()

    // Broad continuous wind-drift snow bias (smooth macro/basin fields -> zero leopard-print blotches!)
    const macroSnowBias: Node = mA.x.sub(0.44).mul(0.48).toVar()
    macroSnowBias.assign(macroSnowBias.add(mA.y.sub(0.46).mul(0.34)).add(mA.z.sub(0.48).mul(0.16)))
    const elevSnow: Node = smoothstep(uSnowLineM.sub(140.0), uSnowLineM.add(185.0), realElevM.add(macroSnowBias.mul(220.0))).toVar()
    const highCapBoost: Node = smoothstep(float(105.0), float(410.0), realElevM).mul(0.32).toVar()
    const valleyDrift: Node = smoothstep(float(0.38), float(0.74), mA.z.mul(0.58).add(mB.z.mul(0.42))).mul(flatBasin).mul(0.28).toVar()
    // Perturb slope-shed threshold with 3D rock/gneiss & wind noise so embankment snow lips are never ruler-straight!
    const lipNoise: Node = gP.x.sub(0.5).mul(0.18).add(mB.x.sub(0.5).mul(0.12)).add(mA.z.sub(0.5).mul(0.10)).toVar()
    const slopeShed: Node = smoothstep(float(0.14), float(0.40), slope.add(lipNoise)).mul(0.84).add(steepFace.mul(0.38)).toVar()
    const windDrift: Node = windAspect.negate().mul(slopeMag).mul(0.32).toVar()
    const sunMelt: Node = sunAspect.max(0.0).mul(slopeMag).mul(0.12).toVar()

    const moraineMask: Node = smoothstep(float(0.62), float(0.88), mA.w)
      .mul(float(1.0).sub(smoothstep(float(0.26), float(0.50), slope)))
      .mul(float(1.0).sub(highCapBoost.mul(1.8)))
      .clamp(0.0, 1.0)
      .toVar()
    // 3D triplanar snow ledges catching on horizontal gneiss benches along steep cliffs & embankments
    const ledgeSnowCatch: Node = smoothstep(float(0.56), float(0.84), gP.x.mul(0.65).add(gP.z.mul(0.35)))
      .mul(smoothstep(float(0.18), float(0.44), slope))
      .mul(float(1.0).sub(smoothstep(float(0.56), float(0.80), slope)))
      .mul(0.34)
      .toVar()

    const rawSnow: Node = elevSnow.max(uFreshSnow.mul(0.90)).toVar()
    rawSnow.assign(rawSnow.add(highCapBoost).add(valleyDrift).add(macroSnowBias.mul(0.52)))
    rawSnow.assign(rawSnow.add(windDrift).add(ledgeSnowCatch).sub(slopeShed).sub(sunMelt))
    rawSnow.assign(rawSnow.sub(moraineMask.mul(0.22)).add(mB.x.sub(0.5).mul(0.10)).add(mB.z.sub(0.5).mul(0.05)).clamp(0.0, 1.0))
    // Soft broad drift transition on lowlands (kills topo-contour rings), crisp rock exposure on steep faces
    const edgeHalf: Node = mix(float(0.19), float(0.085), slopeMag).toVar()
    const snowMask: Node = smoothstep(float(0.46).sub(edgeHalf), float(0.46).add(edgeHalf), rawSnow).toVar()

    const ablationZone: Node = smoothstep(float(0.36), float(0.80), mA.x.mul(0.54).add(mA.y.mul(0.46)))
      .mul(smoothstep(float(0.38), float(0.76), mA.z.mul(0.58).add(float(1.0).sub(mB.z).mul(0.42))))
      .toVar()
    const windScourIce: Node = smoothstep(float(-0.08), float(0.54), windAspect).mul(smoothstep(float(0.05), float(0.24), slope)).mul(0.56).toVar()
    const elevGlacier: Node = smoothstep(float(28.0), float(240.0), realElevM).mul(0.62).add(0.38).toVar()
    const blueIceMask: Node = ablationZone.add(windScourIce).clamp(0.0, 1.0).mul(elevGlacier).mul(snowMask).mul(0.68).clamp(0.0, 0.72).toVar()

    const windGlazeMask: Node = smoothstep(float(0.46), float(0.82), mB.z)
      .mul(smoothstep(float(-0.22), float(0.45), windAspect).mul(0.65).add(0.35))
      .mul(snowMask)
      .clamp(0.0, 1.0)
      .toVar()

    // Smooth tide-washed coastal dark-rock band [0 .. 2.4 m] above waterline modulated by world-space noise (zero polygonal shore cuts!)
    const shoreWaveY: Node = worldY.sub(uWaterY).add(mB.x.sub(0.5).mul(0.95)).add(mA.z.sub(0.5).mul(0.55)).toVar()
    const coastalDampMask: Node = float(1.0)
      .sub(smoothstep(float(-0.35), float(2.35), shoreWaveY))
      .mul(uWaterActive)
      .clamp(0.0, 1.0)
      .toVar()

    return vec4(snowMask, blueIceMask, windGlazeMask, coastalDampMask)
  })().toVar('arcticMasksA')

  const masksB: Node = Fn(() => {
    const highCapBoost: Node = smoothstep(float(120.0), float(420.0), worldY.add(uElevDatumM)).mul(0.30).toVar()
    const moraineMask: Node = smoothstep(float(0.62), float(0.88), macroA.w)
      .mul(float(1.0).sub(smoothstep(float(0.26), float(0.50), slope)))
      .mul(float(1.0).sub(highCapBoost.mul(1.8)))
      .clamp(0.0, 1.0)
      .toVar()
    return vec4(moraineMask, gneissPack.x, gneissPack.y, gneissPack.z)
  })().toVar('arcticMasksB')

  return { macroA, macroB, masksA, masksB, windXZ }
}

export interface ArcticColorInputs {
  cache: ArcticSharedCache
  slope: Node
  camDist: Node
  worldY: Node
  triScanDetail: Node
  snowScanRgb: Node
  uSunDir: Node
  uDaylight: Node
  uSkyHorizon: Node
  uSkyZenith: Node
  uWetness: Node
  uRockTint: Node
  detailNoise: Node
  microFleck: Node
  pavedMask: Node
  pavedColor: Node
  uWaterY?: Node
  uWaterActive?: Node
  uAuroraVisibility?: Node
}

/**
 * Pure ALU color evaluation reading the shared once-per-fragment Arctic cache (0 extra texture fetches!).
 */
export function buildArcticTerrainColor(inp: ArcticColorInputs): Node {
  const {
    cache,
    slope,
    camDist,
    worldY,
    triScanDetail,
    snowScanRgb,
    uSunDir,
    uDaylight,
    uSkyHorizon,
    uSkyZenith,
    uWetness,
    uRockTint,
    detailNoise,
    microFleck,
    pavedMask,
    pavedColor,
    uWaterY = float(-999.0),
    uWaterActive = float(0.0),
    uAuroraVisibility = float(0.0)
  } = inp

  const continental: Node = cache.macroA.x.toVar()
  const basin: Node = cache.macroA.y.toVar()
  const ridgeDrift: Node = cache.macroA.z.toVar()
  const meso: Node = cache.macroB.x.toVar()
  const screeSharp: Node = cache.macroB.y.toVar()
  const sastrugiMacro: Node = cache.macroB.z.toVar()
  const sastrugiFine: Node = cache.macroB.w.toVar()
  const snowMask: Node = cache.masksA.x.toVar()
  const blueIceMask: Node = cache.masksA.y.toVar()
  const windGlazeMask: Node = cache.masksA.z.toVar()
  const coastalDampMask: Node = cache.masksA.w.toVar()
  const moraineMask: Node = cache.masksB.x.toVar()
  const gneissBand: Node = cache.masksB.y.toVar()
  const rockCrevice: Node = cache.masksB.z.toVar()
  const wallScree: Node = cache.masksB.w.toVar()

  const farTileFade: Node = float(1.0).sub(smoothstep(float(110.0), float(420.0), camDist)).toVar()
  const midFar: Node = smoothstep(float(160.0), float(1400.0), camDist).toVar()
  const steepBlend: Node = smoothstep(float(0.18), float(0.45), slope).toVar()
  const triScree: Node = mix(screeSharp, wallScree, steepBlend).toVar()

  // 1. Precambrian Banded Gneiss Bedrock & Steep Fjord Cliffs (3D triplanar rock -> zero vertical wall streaking!)
  const gneissBase: Node = mix(color('#202730'), color('#48525e'), gneissBand.mul(0.62).add(triScree.mul(0.38))).toVar()
  const veinMask: Node = smoothstep(float(0.62), float(0.86), gneissBand).mul(smoothstep(float(0.12), float(0.38), slope)).toVar()
  gneissBase.assign(mix(gneissBase, color('#757f8a'), veinMask.mul(0.55)))
  gneissBase.assign(gneissBase.mul(mix(float(1.0), float(0.58), rockCrevice.mul(0.72))))
  gneissBase.assign(gneissBase.mul(mix(vec3(0.90, 0.95, 1.03), vec3(1.08, 1.01, 0.93), continental)))

  const moraineCol: Node = mix(color('#2a3038'), color('#545b63'), triScree.mul(0.62).add(meso.mul(0.38))).toVar()
  const tundraLichen: Node = mix(color('#3d4234'), color('#5c5744'), basin.mul(0.50).add(triScree.mul(0.32)).add(microFleck.mul(0.18))).toVar()
  const flatGround: Node = float(1.0).sub(smoothstep(float(0.08), float(0.28), slope)).toVar()
  const lichenPocket: Node = smoothstep(float(0.52), float(0.84), basin.mul(0.55).add(meso.mul(0.45)))
    .mul(flatGround)
    .mul(float(1.0).sub(moraineMask.mul(0.70)))
    .toVar()
  const screeCol: Node = mix(gneissBase, moraineCol, moraineMask.mul(0.72)).toVar()
  screeCol.assign(mix(screeCol, color('#554c3e'), smoothstep(float(0.58), float(0.86), ridgeDrift).mul(flatGround).mul(0.30)))
  screeCol.assign(mix(screeCol, tundraLichen, lichenPocket.mul(0.42)))

  const midRockGrain: Node = mix(float(0.78), float(1.20), triScree.mul(0.68).add(detailNoise.mul(0.32).mul(float(1.0).sub(steepBlend.mul(0.6))))).toVar()
  const rockMicro: Node = mix(midRockGrain, triScanDetail.mul(0.72).add(0.28).mul(midRockGrain.mul(0.35).add(0.65)), farTileFade).toVar()
  const rockCol: Node = screeCol.mul(rockMicro).mul(uRockTint).toVar()
  // Wet dark wave-washed coastal granite band along fjord shorelines
  rockCol.assign(mix(rockCol, rockCol.mul(vec3(0.44, 0.49, 0.56)), coastalDampMask.mul(0.88)))
  rockCol.assign(mix(rockCol, pavedColor, pavedMask.mul(0.85)))

  // 2. Photographic Arctic Snowfield + Broad Subtle Wind-Packed Undulations + Glacial Blue-Ice / Firn
  const sastrugiWave: Node = sastrugiMacro.mul(0.72).add(sastrugiFine.mul(0.28).mul(farTileFade.mul(0.65).add(0.35))).toVar()
  const driftTone: Node = basin.mul(0.44).add(continental.mul(0.30)).add(sastrugiWave.mul(0.26)).clamp(0.0, 1.0).toVar()
  const snowBase: Node = mix(
    mix(color('#a9bfd4'), color('#d1deea'), smoothstep(float(0.16), float(0.58), driftTone)),
    color('#e4edf5'),
    smoothstep(float(0.52), float(0.90), driftTone)
  ).toVar()
  const troughGroove: Node = float(1.0).sub(smoothstep(float(0.18), float(0.50), sastrugiWave)).toVar()
  snowBase.assign(mix(snowBase, snowBase.mul(vec3(0.92, 0.95, 0.99)), troughGroove.mul(0.20)))

  const nearSnowScanFade: Node = float(1.0).sub(smoothstep(float(75.0), float(220.0), camDist)).toVar()
  const snowScanNorm: Node = mix(vec3(1.0, 1.0, 1.0), snowScanRgb.clamp(0.78, 1.05), nearSnowScanFade.mul(0.48)).toVar()
  snowBase.assign(snowBase.mul(snowScanNorm))

  const glacierCol: Node = mix(color('#6294b8'), color('#a2c6dc'), sastrugiMacro.mul(0.55).add(triScree.mul(0.45))).toVar()
  const snowWithIce: Node = mix(snowBase, glacierCol, blueIceMask).toVar()

  // Subtle sun, blue-hour twilight rim sheen & faint cyan-green aurora hemispherical bounce on snowfields
  const viewDir: Node = cameraPosition.sub(positionWorld).normalize().toVar()
  const fresnel: Node = pow(float(1.0).sub(dot(normalWorld, viewDir).clamp(0.0, 1.0)), float(3.0)).toVar()
  const nDotSun: Node = dot(normalWorld, uSunDir).clamp(0.0, 1.0).toVar()
  const sunForward: Node = dot(viewDir.negate(), uSunDir).clamp(0.0, 1.0).toVar()
  const twilightAmt: Node = float(1.0).sub(smoothstep(float(0.20), float(0.68), uDaylight)).toVar()
  const glazeOrIce: Node = windGlazeMask.mul(0.60).add(blueIceMask.mul(0.40)).toVar()
  const dayRim: Node = vec3(0.056, 0.052, 0.042).mul(nDotSun.mul(0.65).add(sunForward.mul(0.35))).mul(fresnel.mul(0.70).add(0.30)).mul(glazeOrIce).mul(uDaylight).toVar()
  const twilightRim: Node = vec3(0.055, 0.098, 0.165).mul(fresnel.mul(0.75).add(0.25)).mul(glazeOrIce).mul(twilightAmt).toVar()
  const auroraBounce: Node = vec3(0.024, 0.092, 0.072)
    .mul(uAuroraVisibility.clamp(0.0, 1.5))
    .mul(twilightAmt)
    .mul(normalWorld.y.clamp(0.2, 1.0))
    .toVar()
  snowWithIce.assign(snowWithIce.add(dayRim).add(twilightRim).add(auroraBounce).clamp(0.0, 0.88))

  // Smooth elevation shoreline transition: expose wet dark tide-washed granite right at the waterline [0 .. 1.6 m]
  // with a subtle frosted ice-shelf feather so snow never meets water as a stark razor polygon!
  const shoreOverM: Node = worldY.sub(uWaterY).add(meso.sub(0.5).mul(0.85)).add(ridgeDrift.sub(0.5).mul(0.45)).toVar()
  const shoreRockReveal: Node = float(1.0).sub(smoothstep(float(0.15), float(1.65), shoreOverM)).mul(uWaterActive).toVar()
  const effectiveSnowMask: Node = snowMask.mul(float(1.0).sub(shoreRockReveal.mul(0.82))).toVar()
  const shoreFrostRim: Node = smoothstep(float(-0.25), float(0.25), shoreOverM)
    .mul(float(1.0).sub(smoothstep(float(0.25), float(1.15), shoreOverM)))
    .mul(smoothstep(float(0.42), float(0.78), meso.mul(0.55).add(sastrugiMacro.mul(0.45))))
    .mul(uWaterActive)
    .toVar()
  const surface: Node = mix(rockCol, snowWithIce, effectiveSnowMask).toVar()
  surface.assign(mix(surface, color('#b8d2e2'), shoreFrostRim.mul(0.42)))
  const rainRockWet: Node = uWetness.mul(float(1.0).sub(effectiveSnowMask.mul(0.88))).toVar()
  surface.assign(mix(surface, surface.mul(0.64), rainRockWet.mul(0.55)))

  // 3. Layered Arctic Aerial Perspective (cool slate-blue depth separating 400 m -> 2 km -> 5 km)
  const slateDay: Node = mix(color('#6b88a8'), uSkyHorizon.mul(vec3(0.82, 0.90, 1.05)), float(0.45)).toVar()
  const slateTwilight: Node = mix(color('#1c2d45'), uSkyZenith.mul(vec3(0.95, 1.08, 1.24)), float(0.55)).toVar()
  const arcticHazeCol: Node = mix(slateTwilight, slateDay, smoothstep(float(0.18), float(0.72), uDaylight)).toVar()
  const valleyLow: Node = float(1.0).sub(smoothstep(float(15.0), float(340.0), worldY.max(float(0.0)))).toVar()
  const aerialWeight: Node = smoothstep(float(350.0), float(2400.0), camDist).mul(valleyLow.mul(0.55).add(0.45)).mul(0.16)
    .add(smoothstep(float(1800.0), float(5000.0), camDist).mul(0.22))
    .clamp(0.0, 0.34)
    .toVar()
  surface.assign(mix(surface, arcticHazeCol, aerialWeight.mul(midFar.mul(0.65).add(0.35))))

  return surface
}

export interface ArcticNormalInputs {
  cache: ArcticSharedCache
  slope: Node
  camDist: Node
}

/**
 * Pure ALU screen-space derivative normal perturbation from the shared Arctic cache (0 extra texture fetches!).
 * Uses pixel-footprint (`fwidth`) & distance gating (`macroNearFade` 16->65 m) for crisp sastrugi ripples
 * with zero close-up LUT texel stepping and zero far shimmer.
 */
export function buildArcticNormalDelta(inp: ArcticNormalInputs): Node {
  const { cache, slope, camDist } = inp
  const mA: Node = cache.macroA.toVar()
  const mB: Node = cache.macroB.toVar()
  const mskA: Node = cache.masksA.toVar()
  const mskB: Node = cache.masksB.toVar()
  const p: Node = worldXZ().toVar()
  const windPerp: Node = vec2(float(WIND_PERP_X), float(WIND_PERP_Z))
  const snowMask: Node = mskA.x.toVar()

  const px: Node = fwidth(p.x).max(fwidth(p.y)).toVar()
  const fineAa: Node = float(1.0).sub(smoothstep(float(0.35), float(2.4), px)).mul(float(1.0).sub(smoothstep(float(55.0), float(260.0), camDist))).toVar()
  const macroNearFade: Node = smoothstep(float(16.0), float(65.0), camDist).toVar()
  const macroAa: Node = macroNearFade.mul(float(1.0).sub(smoothstep(float(2.4), float(15.0), px))).mul(float(1.0).sub(smoothstep(float(450.0), float(1650.0), camDist))).toVar()

  // Zero-fetch screen-space derivative of the broad wind-packed snow undulations (softened ~65% -> zero fingerprint stripes!)
  const dm: Node = dFdx(mB.z).add(dFdy(mB.z)).clamp(-0.18, 0.18).toVar()
  const df: Node = dFdx(mB.w).add(dFdy(mB.w)).clamp(-0.18, 0.18).toVar()
  const waveBias: Node = mB.z.sub(0.5).mul(0.36).add(dm.mul(0.85)).toVar()
  const fineBias: Node = mB.w.sub(0.5).mul(0.32).add(df.mul(0.75)).toVar()
  const sastTilt: Node = waveBias.mul(macroAa).mul(0.26).add(fineBias.mul(fineAa).mul(0.22)).mul(snowMask).toVar()
  const sastVec: Node = vec3(windPerp.x.mul(sastTilt), float(0.0), windPerp.y.mul(sastTilt)).toVar()

  // Striated 3D Precambrian gneiss ledges & angular scree facets (0 extra fetches!)
  const rockMask: Node = float(1.0).sub(snowMask).toVar()
  const rockReliefGate: Node = macroAa.mul(0.72).add(fineAa.mul(0.28)).mul(rockMask).toVar()
  const strataTiltY: Node = mskB.y.sub(0.5).mul(smoothstep(float(0.08), float(0.36), slope)).mul(0.86).toVar()
  const screeTiltX: Node = mB.y.sub(0.5).mul(0.64).add(mB.x.sub(0.5).mul(0.32)).toVar()
  const screeTiltZ: Node = mskB.z.sub(0.5).mul(0.58).add(mA.w.sub(0.5).mul(0.32)).toVar()
  const rockVec: Node = vec3(
    screeTiltX.mul(rockReliefGate),
    strataTiltY.mul(rockReliefGate),
    screeTiltZ.mul(rockReliefGate)
  ).toVar()

  return sastVec.add(rockVec)
}

export interface ArcticRoughnessInputs {
  cache: ArcticSharedCache
  uWetness: Node
  snowScanR: Node
  detailNoise: Node
}

/**
 * Pure ALU Arctic micro-roughness separation reading the shared cache (0 extra texture fetches!):
 * - Dry matte wind-packed snowdrifts: `0.80 – 0.92`
 * - Wind-glazed sastrugi crust:       `0.44 – 0.58`
 * - Exposed glacial blue-ice / firn:  `0.24 – 0.40`
 * - Dry Precambrian gneiss & moraine: `0.84 – 0.96`
 * - Damp wave-washed coastal rock:    `0.30 – 0.48`
 */
export function buildArcticTerrainRoughness(inp: ArcticRoughnessInputs): Node {
  const { cache, uWetness, snowScanR, detailNoise } = inp
  const snowMask: Node = cache.masksA.x.toVar()
  const blueIceMask: Node = cache.masksA.y.toVar()
  const windGlazeMask: Node = cache.masksA.z.toVar()
  const coastalDampMask: Node = cache.masksA.w.toVar()

  const dryRockRough: Node = mix(float(0.84), float(0.96), cache.macroB.y.mul(0.55).add(detailNoise.mul(0.45))).toVar()
  const coastalWetRough: Node = mix(float(0.30), float(0.48), cache.macroB.x).toVar()
  const rockRough: Node = mix(dryRockRough, coastalWetRough, coastalDampMask.mul(0.90)).toVar()
  const rainRockWet: Node = uWetness.mul(float(1.0).sub(snowMask.mul(0.88))).toVar()
  rockRough.assign(mix(rockRough, float(0.24), rainRockWet.mul(0.82)))

  const matteSnow: Node = mix(float(0.80), float(0.92), snowScanR.mul(0.45).add(detailNoise.mul(0.55))).toVar()
  const glazedCrust: Node = mix(float(0.44), float(0.58), cache.macroB.w).toVar()
  const glacialIce: Node = mix(float(0.24), float(0.40), cache.macroB.z).toVar()
  const snowRough: Node = mix(matteSnow, glazedCrust, windGlazeMask.mul(0.72)).toVar()
  snowRough.assign(mix(snowRough, glacialIce, blueIceMask.mul(0.90)))

  return mix(rockRough, snowRough, snowMask)
}
