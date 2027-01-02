import {
  Fn,
  abs,
  color,
  dot,
  float,
  mix,
  normalWorld,
  positionWorld,
  smoothstep,
  vec3
} from 'three/tsl'
import type { ArcticSharedCache } from '../arcticTerrainShading'
import { shoreAt } from '../water/ShoreMap'

type Node = any

/**
 * Northern Canada (Nunavut / Nunavik / Baffin Island) Arctic terrain shading.
 * Strictly scoped to Canadian Arctic stations so Greenland (Swarm 2B), North Atlantic,
 * and all other routes remain bit-for-bit untouched.
 *
 * Zero extra texture slots, zero extra draw calls, flat `.toVar()` stages (iOS JSC stack safe).
 * Replaces binary cow-spot snow/rock masks with 3-zone slope+curvature+wind-drift blending
 * (gneiss/scree -> frost/slush/wet-gravel -> matte snowpack), strong triplanar rock strata on
 * steep portal cuts, and organic wet dark shore / shore-ice slush rims along fjords & ponds.
 */
export const CANADIAN_ARCTIC_STATIONS: ReadonlySet<string> = new Set([
  'kangirsuk',
  'quaqtaq-portal',
  'kimmirut',
  'iqaluit',
  'pangnirtung',
  'qikiqtarjuaq'
])

export function canadianArcticWeight(
  primaryStationId: string,
  secondaryStationId: string,
  blend: number
): number {
  const p = CANADIAN_ARCTIC_STATIONS.has(primaryStationId) ? 1 : 0
  const s = CANADIAN_ARCTIC_STATIONS.has(secondaryStationId) ? 1 : 0
  const t = Math.max(0, Math.min(1, blend))
  return p + (s - p) * t
}

export interface BaffinTerrainInputs {
  cache: ArcticSharedCache
  slope: Node
  camDist: Node
  worldY: Node
  triScanDetail: Node
  triRock: Node
  snowScanRgb: Node
  uSunDir: Node
  uDaylight: Node
  uSkyHorizon: Node
  uSkyZenith: Node
  uWetness: Node
  uWaterY: Node
  uWaterActive: Node
  detailNoise: Node
  microFleck: Node
  pavedMask: Node
  pavedColor: Node
}

export function buildBaffinTerrainColor(inp: BaffinTerrainInputs): Node {
  const {
    cache,
    slope,
    camDist,
    worldY,
    triScanDetail,
    triRock,
    snowScanRgb,
    uDaylight,
    uSkyHorizon,
    uSkyZenith,
    uWetness,
    uWaterY,
    uWaterActive,
    detailNoise,
    microFleck,
    pavedMask,
    pavedColor
  } = inp

  return Fn(() => {
    const cont: Node = cache.macroA.x.toVar()
    const basin: Node = cache.macroA.y.toVar()
    const ridge: Node = cache.macroA.z.toVar()
    const meso: Node = cache.macroB.x.toVar()
    const scree: Node = cache.macroB.y.toVar()
    const sastM: Node = cache.macroB.z.toVar()
    const baseSnow: Node = cache.masksA.x.toVar()
    const gneiss: Node = cache.masksB.y.toVar()
    const crevice: Node = cache.masksB.z.toVar()

    const farFade: Node = float(1.0).sub(smoothstep(float(120.0), float(480.0), camDist)).toVar()
    const steepCut: Node = smoothstep(float(0.22), float(0.56), slope).toVar()
    const flatMask: Node = float(1.0).sub(smoothstep(float(0.06), float(0.24), slope)).toVar()

    // 1. Triplanar Canadian Shield gneiss + fractured scree (crisp rock strata on steep portal cuts, zero clay smear)
    const strataWave: Node = abs(normalWorld.y).lessThan(0.88).select(
      gneiss.mul(0.50).add(triRock.mul(0.50)),
      scree.mul(0.55).add(meso.mul(0.45))
    ).toVar()
    const rockDark: Node = mix(color('#1c222a'), color('#363f49'), strataWave).toVar()
    const rockLight: Node = mix(color('#4e5761'), color('#747e88'), triRock.mul(0.56).add(gneiss.mul(0.44))).toVar()
    const rockBase: Node = mix(rockDark, rockLight, smoothstep(float(0.24), float(0.80), scree.mul(0.48).add(ridge.mul(0.32)).add(triRock.mul(0.20)))).toVar()
    // Strong triplanar granite micro-grain + fracture banding on steep rock cuts (a5, a6)
    const triGrain: Node = mix(float(0.60), float(1.36), triScanDetail.clamp(0.42, 1.62)).toVar()
    rockBase.assign(rockBase.mul(mix(float(0.76).add(scree.mul(0.44)), triGrain, steepCut.mul(0.92).add(farFade.mul(0.48)).clamp(0.0, 1.0))))
    rockBase.assign(rockBase.mul(mix(float(1.0), float(0.46), crevice.mul(steepCut.mul(0.75).add(0.32)))))
    // Sheltered tundra moss/lichen pockets on low gentle slopes
    const lichenMask: Node = smoothstep(float(0.48), float(0.82), basin.mul(0.55).add(cont.mul(0.45))).mul(flatMask).mul(0.45).toVar()
    rockBase.assign(mix(rockBase, color('#42463a').mul(float(0.84).add(microFleck.mul(0.32))), lichenMask))
    rockBase.assign(mix(rockBase, pavedColor, pavedMask.mul(0.82)))

    // 2. Continuous 3-zone snow/frost-slush/rock blending (no harsh cow-spot cutouts or parallel grid banding)
    const windAspect: Node = dot(normalWorld.xz, cache.windXZ).clamp(-1.0, 1.0).toVar()
    const macroField: Node = cont.mul(0.34).add(basin.mul(0.32)).add(ridge.mul(0.20)).add(meso.mul(0.14)).toVar()
    const driftField: Node = baseSnow.mul(0.62)
      .add(macroField.sub(0.46).mul(0.52))
      .add(windAspect.negate().mul(0.14))
      .add(sastM.sub(0.5).mul(0.10))
      .sub(steepCut.mul(0.58))
      .clamp(0.0, 1.0)
      .toVar()
    // Intermediate frost / wet-gravel / wind-packed slush band spanning driftField 0.24..0.68
    const slushMask: Node = smoothstep(float(0.20), float(0.52), driftField)
      .mul(float(1.0).sub(smoothstep(float(0.54), float(0.84), driftField)))
      .toVar()
    const deepSnowMask: Node = smoothstep(float(0.44), float(0.78), driftField).toVar()

    const frostSlushCol: Node = mix(
      rockBase.mul(vec3(0.78, 0.82, 0.87)),
      color('#aebcc9'),
      smoothstep(float(0.22), float(0.76), meso.mul(0.55).add(detailNoise.mul(0.45)))
    ).toVar()
    const snowTone: Node = basin.mul(0.44).add(cont.mul(0.28)).add(sastM.mul(0.28)).clamp(0.0, 1.0).toVar()
    const snowCol: Node = mix(color('#adc0d3'), color('#dee7f0'), smoothstep(float(0.18), float(0.86), snowTone))
      .mul(mix(vec3(1.0, 1.0, 1.0), snowScanRgb.clamp(0.80, 1.05), farFade.mul(0.45)))
      .toVar()

    const surf: Node = mix(rockBase, frostSlushCol, slushMask.mul(0.85)).toVar()
    surf.assign(mix(surf, snowCol, deepSnowMask))

    // 3. Organic wet dark shore margin & shore-ice slush rim along coastlines & upland meltwater ponds (a1, a2, a3, a5)
    const sh = shoreAt(positionWorld.xz, 2)
    const nearWater: Node = smoothstep(float(0.02), float(0.24), sh.cover).toVar()
    const overSea: Node = worldY.sub(uWaterY).toVar()
    const overPond: Node = worldY.sub(sh.level).toVar()
    const overW: Node = nearWater.greaterThan(0.05).select(overPond, overSea).toVar()
    const shoreWarp: Node = meso.sub(0.5).mul(1.45).add(scree.sub(0.5).mul(0.65)).toVar()
    const waterGate: Node = uWaterActive.max(nearWater).clamp(0.0, 1.0).toVar()
    const wetMargin: Node = float(1.0).sub(smoothstep(float(-0.15), float(2.15), overW.add(shoreWarp))).mul(waterGate).toVar()
    const iceRim: Node = smoothstep(float(-0.10), float(0.35), overW.add(shoreWarp.mul(0.6)))
      .mul(float(1.0).sub(smoothstep(float(0.45), float(1.35), overW.add(shoreWarp.mul(0.6)))))
      .mul(waterGate)
      .mul(deepSnowMask.mul(0.65).add(slushMask.mul(0.35)))
      .toVar()
    surf.assign(mix(surf, color('#252d35').mul(float(0.75).add(scree.mul(0.42))), wetMargin.mul(0.84)))
    surf.assign(mix(surf, color('#b8cbd9'), iceRim.mul(0.62)))

    // Rain wetness darkening on exposed rock/gravel
    const rainWet: Node = uWetness.mul(float(1.0).sub(deepSnowMask.mul(0.85))).toVar()
    surf.assign(mix(surf, surf.mul(0.68), rainWet.mul(0.52)))

    // Subtle Arctic aerial perspective for fjord depth separation
    const slateDay: Node = mix(color('#708ba7'), uSkyHorizon.mul(vec3(0.86, 0.92, 1.03)), float(0.45)).toVar()
    const slateNight: Node = mix(color('#1d2e44'), uSkyZenith.mul(vec3(0.95, 1.06, 1.20)), float(0.55)).toVar()
    const hazeCol: Node = mix(slateNight, slateDay, smoothstep(float(0.18), float(0.72), uDaylight)).toVar()
    const hazeW: Node = smoothstep(float(420.0), float(3800.0), camDist).mul(0.28).clamp(0.0, 0.30).toVar()
    surf.assign(mix(surf, hazeCol, hazeW))
    return surf
  })()
}

export function buildBaffinTerrainRoughness(inp: {
  cache: ArcticSharedCache
  slope: Node
  worldY: Node
  uWaterY: Node
  uWaterActive: Node
  uWetness: Node
  snowScanR: Node
  detailNoise: Node
}): Node {
  const { cache, slope, worldY, uWaterY, uWaterActive, uWetness, snowScanR, detailNoise } = inp
  return Fn(() => {
    const snowM: Node = cache.masksA.x.mul(float(1.0).sub(smoothstep(float(0.24), float(0.56), slope))).toVar()
    const sh = shoreAt(positionWorld.xz, 2)
    const nearWater: Node = smoothstep(float(0.02), float(0.24), sh.cover).toVar()
    const overW: Node = nearWater.greaterThan(0.05).select(worldY.sub(sh.level), worldY.sub(uWaterY)).toVar()
    const wetMargin: Node = float(1.0).sub(smoothstep(float(-0.15), float(2.0), overW.add(cache.macroB.x.sub(0.5).mul(1.2))))
      .mul(uWaterActive.max(nearWater).clamp(0.0, 1.0))
      .toVar()
    const rockR: Node = mix(float(0.86), float(0.96), cache.macroB.y.mul(0.55).add(detailNoise.mul(0.45))).toVar()
    const snowR: Node = mix(float(0.82), float(0.94), snowScanR.mul(0.45).add(detailNoise.mul(0.55))).toVar()
    const out: Node = mix(rockR, snowR, snowM).toVar()
    out.assign(mix(out, float(0.26), wetMargin.mul(0.85)))
    out.assign(mix(out, float(0.24), uWetness.mul(float(1.0).sub(snowM.mul(0.85))).mul(0.80)))
    return out
  })()
}
