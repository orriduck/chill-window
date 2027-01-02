import {
  Fn,
  color,
  float,
  mix,
  pow,
  smoothstep,
  vec3
} from 'three/tsl'

type Node = any

/**
 * Authentic North Atlantic maritime terrain shading (zero extra draw calls, zero extra texture slots).
 *
 * Strictly scoped to the four treeless North Atlantic maritime island stations so they never inherit
 * Greenland's dry brown/grey bare Arctic moraine scree on snow-free maritime days:
 * - Iceland (`uIcelandVolcanic`: Reykjavik & Hofn): dark volcanic charcoal-basalt rock & black-sand
 *   sandur plains interleaved with muted olive-green Icelandic moss-heath tundra pillows.
 * - Faroe Islands & Shetland (`uAtlanticMoorland`: Torshavn & Lerwick): wind-swept North Atlantic
 *   green/olive moorland turf, damp slate-grey coastal rock terraces, and muted heather/peat patches.
 *
 * Greenland (`sisimiut`-`tasiilaq`), Davis Strait, Hudson Strait, Nunavik, Baffin, and all non-Arctic
 * routes keep `uIcelandVolcanic === 0 && uAtlanticMoorland === 0` and remain bit-for-bit untouched.
 */

export const ICELAND_VOLCANIC_STATIONS: ReadonlySet<string> = new Set(['reykjavik', 'hofn'])
export const ATLANTIC_MOORLAND_STATIONS: ReadonlySet<string> = new Set(['torshavn', 'lerwick'])

export function northAtlanticBiomeWeights(
  primaryStationId: string,
  secondaryStationId: string,
  blend: number
): { iceland: number; moorland: number } {
  const pIce = ICELAND_VOLCANIC_STATIONS.has(primaryStationId) ? 1 : 0
  const sIce = ICELAND_VOLCANIC_STATIONS.has(secondaryStationId) ? 1 : 0
  const pMoor = ATLANTIC_MOORLAND_STATIONS.has(primaryStationId) ? 1 : 0
  const sMoor = ATLANTIC_MOORLAND_STATIONS.has(secondaryStationId) ? 1 : 0
  const t = Math.max(0, Math.min(1, blend))
  return {
    iceland: pIce + (sIce - pIce) * t,
    moorland: pMoor + (sMoor - pMoor) * t
  }
}

export interface NorthAtlanticColorInputs {
  uIcelandVolcanic: Node
  uAtlanticMoorland: Node
  slope: Node
  worldY: Node
  camDist: Node
  macroN: Node
  midN: Node
  detailN: Node
  fleck: Node
  speck: Node
  ridges: Node
  triRock: Node
  triScanDetail: Node
  macroHue: Node
  macroTone: Node
  nearFade: Node
  midFar: Node
  nearGrassMod: Node
  snowField: Node
  snowHeightBlend: Node
  pavedMask: Node
  pavedColor: Node
  uWetness: Node
  uWaterY: Node
  uWaterActive: Node
  uDaylight: Node
  uSkyHorizon: Node
  uSkyZenith: Node
}

/**
 * Pure-ALU North Atlantic ground albedo evaluation reading the terrain shader's existing noise,
 * triplanar granite, and grass-scan detail nodes (0 extra texture fetches; flat `.toVar()` stages).
 */
export function buildNorthAtlanticTerrainColor(inp: NorthAtlanticColorInputs): Node {
  const {
    uIcelandVolcanic,
    uAtlanticMoorland,
    slope,
    worldY,
    camDist,
    macroN,
    midN,
    detailN,
    fleck,
    speck,
    ridges,
    triRock,
    triScanDetail,
    macroHue,
    macroTone,
    nearFade,
    midFar,
    nearGrassMod,
    snowField,
    snowHeightBlend,
    pavedMask,
    pavedColor,
    uWetness,
    uWaterY,
    uWaterActive,
    uDaylight,
    uSkyHorizon,
    uSkyZenith
  } = inp

  return Fn(() => {
    const flatMask: Node = float(1.0).sub(smoothstep(float(0.08), float(0.30), slope)).toVar()
    const rockSlope: Node = smoothstep(float(0.12), float(0.38), slope.add(ridges.mul(0.24)).sub(0.05)).toVar()
    const coastalDamp: Node = float(1.0)
      .sub(smoothstep(float(-0.2), float(3.8), worldY.sub(uWaterY).add(detailN.sub(0.5).mul(1.4))))
      .mul(uWaterActive)
      .clamp(0.0, 1.0)
      .toVar()
    const farTileFade: Node = float(1.0).sub(smoothstep(float(95.0), float(360.0), camDist)).toVar()
    const grain: Node = mix(float(0.68), float(1.28), detailN.mul(0.45).add(fleck.mul(0.33)).add(speck.mul(0.22))).toVar()
    const rockMicro: Node = mix(grain, triScanDetail.mul(0.76).add(0.24).mul(grain.mul(0.46).add(0.54)), farTileFade).toVar()
    const crispTurfDetail: Node = pow(nearGrassMod.clamp(0.45, 1.75), vec3(1.42, 1.42, 1.42)).toVar()
    const thatchFade: Node = float(1.0).sub(smoothstep(float(85.0), float(290.0), camDist)).toVar()
    const turfMicro: Node = mix(float(0.74), float(1.26), fleck.mul(0.52).add(speck.mul(0.48))).toVar()
    const turfGrain: Node = mix(float(1.0), turfMicro, thatchFade.mul(0.85).add(0.15)).toVar()

    // 1. Iceland (Reykjavik & Hofn): dark volcanic charcoal-basalt rock/sandur + muted olive-green mossy tundra
    const basaltSandur: Node = mix(
      color('#14171c'),
      color('#252a31'),
      midN.mul(0.50).add(triRock.mul(0.28)).add(detailN.mul(0.22))
    ).mul(rockMicro).toVar()
    const basaltOutcrop: Node = mix(
      color('#0f1217'),
      color('#22272e'),
      ridges.mul(0.55).add(triRock.mul(0.45))
    ).mul(rockMicro).toVar()
    const basaltBase: Node = mix(basaltSandur, basaltOutcrop, rockSlope.mul(0.88)).toVar()
    // Broad volcanic ash/gravel/sandur mineral waves across coastal plains
    const ashDrift: Node = smoothstep(float(0.26), float(0.78), macroTone.mul(0.58).add(macroHue.mul(0.42))).toVar()
    basaltBase.assign(basaltBase.mul(mix(vec3(0.80, 0.84, 0.90), vec3(1.16, 1.11, 1.06), ashDrift)))

    // Authentic Icelandic wooly-fringe moss (Racomitrium) & subarctic sedge-heath pillows
    const mossDeep: Node = mix(color('#212e16'), color('#364522'), detailN.mul(0.52).add(fleck.mul(0.48))).toVar()
    const mossOlive: Node = mix(color('#3d4e26'), color('#586733'), midN.mul(0.50).add(speck.mul(0.50))).toVar()
    const mossTurf: Node = mix(mossDeep, mossOlive, smoothstep(float(0.22), float(0.78), macroHue.mul(0.55).add(midN.mul(0.45)))).toVar()
    mossTurf.assign(mossTurf.mul(mix(vec3(1.0, 1.0, 1.0), crispTurfDetail, nearFade.mul(0.65).mul(flatMask))).mul(turfGrain))

    const mossField: Node = macroN.mul(0.44).add(midN.mul(0.34)).add(macroHue.mul(0.22)).toVar()
    const mossMask: Node = smoothstep(float(0.28), float(0.68), mossField)
      .mul(flatMask.mul(0.84).add(0.16))
      .mul(float(1.0).sub(rockSlope.mul(0.86)))
      .mul(float(1.0).sub(coastalDamp.mul(0.90)))
      .clamp(0.0, 0.88)
      .toVar()
    const icelandCol: Node = mix(basaltBase, mossTurf, mossMask).toVar()
    icelandCol.assign(mix(icelandCol, icelandCol.mul(vec3(0.48, 0.52, 0.56)), coastalDamp.mul(0.86)))

    // 2. Faroe Islands & Shetland (Torshavn & Lerwick): wind-swept green/olive moorland, damp slate rock & muted heather
    const moorDeep: Node = mix(color('#193115'), color('#2d4920'), detailN.mul(0.52).add(fleck.mul(0.48))).toVar()
    const moorOlive: Node = mix(color('#345224'), color('#4e6831'), midN.mul(0.48).add(speck.mul(0.52))).toVar()
    const moorTurf: Node = mix(moorDeep, moorOlive, smoothstep(float(0.20), float(0.78), macroN.mul(0.50).add(macroHue.mul(0.50)))).toVar()
    // Carry crisp live grass-scan blade & tussock relief onto foreground moorland turf
    moorTurf.assign(moorTurf.mul(mix(vec3(1.0, 1.0, 1.0), crispTurfDetail, nearFade.mul(0.86).mul(flatMask))).mul(turfGrain))
    // Broad Atlantic hillside sweep separating shadowed peat hollows from wind-swept green crests
    const hillWave: Node = smoothstep(float(0.20), float(0.80), macroTone.mul(0.56).add(macroHue.mul(0.44))).toVar()
    moorTurf.assign(moorTurf.mul(mix(vec3(0.78, 0.88, 0.78), vec3(1.16, 1.11, 0.90), hillWave)))

    // Muted North Atlantic heather-plum & damp peat/sedge patches (gives natural moorland tapestry without turning brown)
    const heatherCol: Node = mix(color('#3a292b'), color('#513936'), midN.mul(0.52).add(fleck.mul(0.48))).mul(turfGrain).toVar()
    const peatSedge: Node = mix(color('#252f1b'), color('#565b30'), detailN.mul(0.50).add(speck.mul(0.50))).mul(turfGrain).toVar()
    const heatherPatch: Node = mix(peatSedge, heatherCol, smoothstep(float(0.36), float(0.78), macroHue)).toVar()
    const heatherMask: Node = smoothstep(float(0.44), float(0.78), macroTone.mul(0.52).add(midN.mul(0.48)))
      .mul(float(1.0).sub(rockSlope.mul(0.70)))
      .mul(0.58)
      .toVar()

    // Damp slate-grey coastal rock & terraced Faroese/Shetland basalt ledges breaking through steeper hillsides
    const slateRock: Node = mix(
      color('#1f262e'),
      color('#3d4650'),
      ridges.mul(0.52).add(triRock.mul(0.48))
    ).mul(rockMicro).toVar()
    const moorRockMask: Node = smoothstep(float(0.12), float(0.38), slope.add(ridges.mul(0.30)).sub(0.06))
      .max(coastalDamp.mul(0.82))
      .clamp(0.0, 0.92)
      .toVar()

    const moorCol: Node = mix(moorTurf, heatherPatch, heatherMask).toVar()
    moorCol.assign(mix(moorCol, slateRock, moorRockMask))
    moorCol.assign(mix(moorCol, moorCol.mul(vec3(0.52, 0.56, 0.60)), coastalDamp.mul(0.78)))

    // Blend Iceland vs Faroe/Shetland cleanly by normalized weight
    const totalW: Node = uIcelandVolcanic.add(uAtlanticMoorland).max(float(0.0001)).toVar()
    const moorShare: Node = uAtlanticMoorland.div(totalW).clamp(0.0, 1.0).toVar()
    const surface: Node = mix(icelandCol, moorCol, moorShare).toVar()

    // Urban town yards/lots keep paved asphalt/concrete tone cleanly
    surface.assign(mix(surface, pavedColor, pavedMask.mul(0.86)))
    // Seasonal snow catches naturally when live snow cover is active
    surface.assign(mix(surface, snowField, snowHeightBlend))
    // Maritime rain darkening on exposed non-snow ground
    const rainWet: Node = uWetness.mul(float(1.0).sub(snowHeightBlend.mul(0.85))).toVar()
    surface.assign(mix(surface, surface.mul(0.66), rainWet.mul(0.56)))

    // Subtle cool North Atlantic maritime aerial perspective on 500 m – 4.5 km hillsides
    const seaHazeDay: Node = mix(color('#70859c'), uSkyHorizon.mul(vec3(0.88, 0.93, 1.02)), float(0.45)).toVar()
    const seaHazeDusk: Node = mix(color('#1c2c42'), uSkyZenith.mul(vec3(0.95, 1.06, 1.20)), float(0.55)).toVar()
    const seaHaze: Node = mix(seaHazeDusk, seaHazeDay, smoothstep(float(0.18), float(0.72), uDaylight)).toVar()
    const aerialW: Node = smoothstep(float(450.0), float(4200.0), camDist).mul(midFar.mul(0.65).add(0.35)).mul(0.22).toVar()
    surface.assign(mix(surface, seaHaze, aerialW))

    return surface
  })()
}

export interface NorthAtlanticRoughnessInputs {
  uIcelandVolcanic: Node
  uAtlanticMoorland: Node
  slope: Node
  worldY: Node
  detailN: Node
  ridges: Node
  snowHeightBlend: Node
  uWetness: Node
  uWaterY: Node
  uWaterActive: Node
}

/**
 * Pure-ALU North Atlantic micro-roughness (0 extra texture fetches):
 * - Matte Icelandic moss / North Atlantic moorland turf: `0.88 – 0.97`
 * - Exposed volcanic basalt & coastal slate rock: `0.72 – 0.86`
 * - Damp shoreline rock: `0.30 – 0.46`
 */
export function buildNorthAtlanticTerrainRoughness(inp: NorthAtlanticRoughnessInputs): Node {
  const {
    uIcelandVolcanic,
    uAtlanticMoorland,
    slope,
    worldY,
    detailN,
    ridges,
    snowHeightBlend,
    uWetness,
    uWaterY,
    uWaterActive
  } = inp

  return Fn(() => {
    const rockSlope: Node = smoothstep(float(0.16), float(0.44), slope.add(ridges.mul(0.22)).sub(0.06)).toVar()
    const coastalDamp: Node = float(1.0)
      .sub(smoothstep(float(-0.2), float(3.8), worldY.sub(uWaterY).add(detailN.sub(0.5).mul(1.4))))
      .mul(uWaterActive)
      .clamp(0.0, 1.0)
      .toVar()
    const totalW: Node = uIcelandVolcanic.add(uAtlanticMoorland).max(float(0.0001)).toVar()
    const moorShare: Node = uAtlanticMoorland.div(totalW).clamp(0.0, 1.0).toVar()

    const turfRough: Node = mix(float(0.90), float(0.97), detailN).toVar()
    const rockRough: Node = mix(float(0.72), float(0.86), detailN.mul(0.55).add(ridges.mul(0.45))).toVar()
    const icelandRough: Node = mix(float(0.82), turfRough, float(0.45)).toVar()
    const baseRough: Node = mix(icelandRough, turfRough, moorShare).toVar()
    baseRough.assign(mix(baseRough, rockRough, rockSlope))
    baseRough.assign(mix(baseRough, float(0.36), coastalDamp.mul(0.82)))
    const snowRough: Node = mix(float(0.74), float(0.88), detailN).toVar()
    baseRough.assign(mix(baseRough, snowRough, snowHeightBlend))
    const rainWet: Node = uWetness.mul(float(1.0).sub(snowHeightBlend.mul(0.85))).toVar()
    baseRough.assign(mix(baseRough, float(0.24), rainWet.mul(0.82)))
    return baseRough
  })()
}
