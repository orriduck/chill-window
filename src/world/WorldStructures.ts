import { BRIDGE_BED_Y } from './trackBedPattern'
import { hudsonMoleHeight, legLineAt, legWaterY } from './legScape'
import * as THREE from 'three/webgpu'
import {
  abs,
  color,
  float,
  mix,
  normalView,
  normalWorld,
  positionLocal,
  positionViewDirection,
  positionWorld,
  pow,
  sin,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3
} from 'three/tsl'
import { applyWallGroundAndEaveAo, applyWeatherWetnessAlbedo, applyWeatherWetnessRoughness } from './surfaceShading'
import { tslFbm3 } from '../core/tslNoise'
import type { AssetRegistry, ModelKey } from '../core/Assets'
import { consolidateUntexturedStaticMeshes, mergeStaticMeshesByMaterial } from '../core/staticMerge'
import type { ProceduralTextureLibrary } from '../core/proceduralPbr'
import { clonePbrSetWithRepeat, getLoadedPbrLibrary } from '../core/pbrLibrary'
import {
  DOUBLE_TRACK_CENTER_LAT_M,
  getLegAtDistance,
  type SettlementScale,
  type StationStyle,
  type StationTier,
  sceneryFloor,
  sceneryIndex
} from './GlobalRailNetwork'
import type { SplineSample } from './WorldSpline'
import { isCityCover, evaluateTrack2LateralOffset, sampleCorridorTerrainHeight, sampleTerrainMeshSurfaceHeight } from './WorldSpline'
import { SINGLE_TRACK_M, surveyedSecondTrackDrop } from './surveyedRail'
import { worldXZ } from '../core/worldAnchor'
import { regionWeightOf, sampleRegionWeights } from './regions/RegionSampler'

export interface AnimatedCrossing {
  s: number
  gateL: THREE.Object3D
  gateR: THREE.Object3D
  lampA: THREE.MeshStandardNodeMaterial
  lampB: THREE.MeshStandardNodeMaterial
}

export interface AnimatedBeacon {
  rotor: THREE.Object3D
}

export interface StructureSharedMaterials {
  stoneMat: THREE.MeshStandardNodeMaterial
  concreteMat: THREE.MeshStandardNodeMaterial
  /** The same concrete without the tide band: inland structures at a low world height stay dry. */
  dryConcreteMat: THREE.MeshStandardNodeMaterial
  steelBridgeMat: THREE.MeshStandardNodeMaterial
  timberMat: THREE.MeshStandardNodeMaterial
  snowCapMat: THREE.MeshStandardNodeMaterial
  tunnelRockMat: THREE.MeshStandardNodeMaterial
  subseaConcreteMat: THREE.MeshStandardNodeMaterial
  subseaPortalMat: THREE.MeshStandardNodeMaterial
  graniteRiprapMat: THREE.MeshStandardNodeMaterial
  subseaLedStripMat: THREE.MeshStandardNodeMaterial
  subseaExitGreenMat: THREE.MeshStandardNodeMaterial
  warmLampMat: THREE.MeshStandardNodeMaterial
  redPaintMat: THREE.MeshStandardNodeMaterial
  whitePaintMat: THREE.MeshStandardNodeMaterial
  windowGlowMat: THREE.MeshStandardNodeMaterial
  urbanFacadeMat: THREE.MeshStandardNodeMaterial
  urbanRegionalMats: THREE.MeshStandardNodeMaterial[]
  urbanAccentMat: THREE.MeshStandardNodeMaterial
  beaconConeMat: THREE.MeshBasicNodeMaterial
  chaletWallMats: THREE.MeshStandardNodeMaterial[]
  cnTileMat: THREE.MeshStandardNodeMaterial
  uWetness: THREE.UniformNode<'float', number>
  uSnowCover: THREE.UniformNode<'float', number>
}

export function createStructureMaterials(
  pbr: ProceduralTextureLibrary | null,
  stoneMat: THREE.MeshStandardNodeMaterial,
  warmLampMat: THREE.MeshStandardNodeMaterial,
  sharedUniforms?: {
    uWetness: THREE.UniformNode<'float', number>
    uSnowCover: THREE.UniformNode<'float', number>
  }
): StructureSharedMaterials {
  const uWetness = sharedUniforms?.uWetness ?? uniform(0.05)
  const uSnowCover = sharedUniforms?.uSnowCover ?? uniform(0.5)
  const webp = getLoadedPbrLibrary()

  const steelSet = clonePbrSetWithRepeat(webp?.brushedMetal, 0.45, 0.45)
  const concreteSet = clonePbrSetWithRepeat(webp?.archConcrete, 0.35, 0.35)
  const timberSet = clonePbrSetWithRepeat(webp?.smokedWalnut, 0.55, 0.55)
  const clapSet = clonePbrSetWithRepeat(webp?.scandiOak, 0.65, 0.65)
  const snowSet = clonePbrSetWithRepeat(webp?.snowSastrugi, 0.45, 0.45)
  const rockSet = clonePbrSetWithRepeat(webp?.alpineGranite, 0.32, 0.32)

  const steelBridgeMat = new THREE.MeshStandardNodeMaterial({
    color: '#43505c',
    map: steelSet.albedo,
    normalMap: steelSet.normal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: steelSet.roughness,
    roughness: steelSet.roughness ? 0.96 : 0.46,
    metalness: 0.78
  })
  steelBridgeMat.roughnessNode = mix(
    steelSet.roughness ? texture(steelSet.roughness, vec2(positionWorld.x.add(positionWorld.z).mul(0.28), positionWorld.y.mul(0.28))).r.mul(1.05) : float(0.46),
    float(0.18),
    uWetness.mul(0.85)
  )

  const concreteWallUv = mix(
    vec2(positionWorld.x.add(positionWorld.z).mul(0.18), positionWorld.y.mul(0.18)),
    vec2(positionWorld.x.mul(0.18), positionWorld.z.mul(0.18)),
    smoothstep(float(0.55), float(0.85), abs(normalWorld.y))
  )
  const concreteMat = new THREE.MeshStandardNodeMaterial({
    color: '#a4acb4',
    normalMap: concreteSet.normal ?? pbr?.ashlarStone.normal ?? null,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: concreteSet.roughness,
    roughness: 0.84,
    metalness: 0.04
  })
  const concSnowTop = smoothstep(float(0.68), float(0.92), normalWorld.y).mul(uSnowCover).mul(0.75)
  const concTex = concreteSet.albedo
    ? texture(concreteSet.albedo, concreteWallUv).rgb.mul(color('#b7bfc8'))
    : color('#969fa8')
  const concWetBand = float(1.0).sub(smoothstep(float(0.05), float(2.85), positionWorld.y)).clamp(0.0, 1.0)
  const concAo = applyWallGroundAndEaveAo(concTex, {
    heightAboveBase: positionWorld.y.max(float(0.0)),
    normalY: normalWorld.y,
    uWetness,
    tilePitchM: 12.0,
    baseDarken: 0.26,
    baseDesat: 0.24,
    overhangDarken: 0.32,
    tonalAmp: 0.11
  })
  const concRain = applyWeatherWetnessAlbedo(concAo, {
    uWetness,
    snowMask: concSnowTop,
    darkenStrength: 0.28
  })
  const concBase = mix(concRain, concTex.mul(0.32), concWetBand.mul(0.92))
  concreteMat.colorNode = mix(concBase, color('#e6eef6'), concSnowTop.mul(float(1.0).sub(concWetBand)))
  const concBaseRough = concreteSet.roughness
    ? texture(concreteSet.roughness, concreteWallUv).r
    : float(0.84)
  const concWetRough = applyWeatherWetnessRoughness(concBaseRough, {
    uWetness,
    snowMask: concSnowTop,
    wetRoughMin: 0.16,
    wetRoughMax: 0.28
  })
  concreteMat.roughnessNode = mix(
    mix(concWetRough, float(0.70), concSnowTop),
    float(0.12),
    concWetBand.mul(0.92)
  )

  const dryConcreteMat = concreteMat.clone()
  dryConcreteMat.colorNode = mix(concRain.mul(vec3(2.3, 2.1, 1.85)), color('#e6eef6'), concSnowTop)
  dryConcreteMat.roughnessNode = mix(concWetRough, float(0.70), concSnowTop)

  // Weathered textured marine concrete shared across subsea portal headwalls, beveled coping,
  // arch voussoirs, parapets, aprons, and deeply buried wingwalls (lift out of pitch-black crush
  // and add concrete form-tie lifts + vertical drip/ice stains below coping & arch crown).
  const subseaPortalMat = new THREE.MeshStandardNodeMaterial({
    color: '#9ea7b0',
    normalMap: concreteSet.normal ?? pbr?.ashlarStone.normal ?? null,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: concreteSet.roughness,
    roughness: 0.88,
    metalness: 0.04
  })
  const portalGrime = tslFbm3(worldXZ().mul(0.11).add(vec2(1.7, -2.3)))
  const portalDrip = tslFbm3(vec2(positionWorld.x.add(positionWorld.z).mul(0.42), positionWorld.y.mul(0.065)))
  const portalLiftLine = smoothstep(float(0.90), float(0.99), abs(sin(positionLocal.y.mul(Math.PI / 1.45))))
  const portalTex = concreteSet.albedo
    ? texture(concreteSet.albedo, concreteWallUv).rgb.mul(color('#a8b1ba'))
    : color('#9aa3ac')
  const portalWeathered = portalTex
    .mul(float(0.84).add(portalGrime.mul(0.24)))
    .mul(float(1.0).sub(portalLiftLine.mul(0.14)))
    .mul(float(1.0).sub(smoothstep(float(0.55), float(0.86), portalDrip).mul(0.18)))
  const portalAo = applyWallGroundAndEaveAo(portalWeathered, {
    heightAboveBase: positionLocal.y.max(float(0.0)),
    normalY: normalWorld.y,
    uWetness,
    tilePitchM: 10.0,
    baseDarken: 0.22,
    baseDesat: 0.16,
    overhangDarken: 0.22,
    tonalAmp: 0.09
  })
  const portalSnowDust = smoothstep(float(0.76), float(0.96), normalWorld.y).mul(uSnowCover).mul(0.32)
  const portalIceStreak = smoothstep(float(0.68), float(0.88), portalDrip)
    .mul(smoothstep(float(5.5), float(9.2), positionLocal.y))
    .mul(float(1.0).sub(abs(normalWorld.y)))
    .mul(0.26)
  const portalLit = applyWeatherWetnessAlbedo(portalAo, {
    uWetness,
    snowMask: portalSnowDust,
    darkenStrength: 0.24
  })
  subseaPortalMat.colorNode = mix(mix(portalLit, color('#cad8e6'), portalIceStreak), color('#dce6f0'), portalSnowDust)
  subseaPortalMat.roughnessNode = mix(mix(concWetRough.max(float(0.74)), float(0.34), portalIceStreak), float(0.78), portalSnowDust)

  // Angular split Canadian Shield granite armour boulders for coastal breakwater moles,
  // colour-matched to Shield terrain gneiss with triplanar UVs and a darkened wet-rock splash band at y = 0..1.55 m.
  const graniteRiprapMat = new THREE.MeshStandardNodeMaterial({
    color: '#9ca2a8',
    normalMap: rockSet.normal ?? pbr?.ashlarStone.normal ?? null,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: rockSet.roughness,
    roughness: 0.90,
    metalness: 0.03
  })
  const ripUv = mix(
    vec2(positionWorld.x.add(positionWorld.z).mul(0.22), positionWorld.y.mul(0.24)),
    vec2(positionWorld.x.mul(0.22), positionWorld.z.mul(0.22)),
    smoothstep(float(0.42), float(0.76), abs(normalWorld.y))
  )
  const ripTone = tslFbm3(worldXZ().mul(0.24).add(vec2(-3.1, 4.7)))
  const ripBase = (rockSet.albedo ? texture(rockSet.albedo, ripUv).rgb.mul(color('#a6acb2')) : color('#92989e'))
    .mul(float(0.82).add(ripTone.mul(0.32)))
  const ripWetNoise = tslFbm3(worldXZ().mul(0.18)).sub(0.5).mul(0.48)
  const ripWetBand = float(1.0).sub(smoothstep(float(0.10), float(1.58), positionWorld.y.add(ripWetNoise))).clamp(0.0, 1.0)
  const ripSnowDust = smoothstep(float(0.80), float(0.96), normalWorld.y).mul(uSnowCover).mul(0.16).mul(float(1.0).sub(ripWetBand))
  const ripDry = applyWeatherWetnessAlbedo(ripBase, { uWetness, snowMask: ripSnowDust, darkenStrength: 0.26 })
  graniteRiprapMat.colorNode = mix(mix(ripDry, ripBase.mul(0.38), ripWetBand.mul(0.92)), color('#d4dee8'), ripSnowDust)
  const ripBaseRough = rockSet.roughness ? texture(rockSet.roughness, ripUv).r : float(0.90)
  graniteRiprapMat.roughnessNode = mix(
    applyWeatherWetnessRoughness(ripBaseRough, { uWetness, snowMask: ripSnowDust, wetRoughMin: 0.24, wetRoughMax: 0.36 }),
    float(0.18),
    ripWetBand.mul(0.94)
  )

  const timberMat = new THREE.MeshStandardNodeMaterial({
    color: '#886044',
    map: timberSet.albedo ?? pbr?.timberDeck.albedo ?? null,
    normalMap: timberSet.normal ?? pbr?.timberDeck.normal ?? null,
    normalScale: new THREE.Vector2(0.88, 0.88),
    roughnessMap: timberSet.roughness ?? pbr?.timberDeck.roughness ?? null,
    roughness: timberSet.roughness ? 0.96 : 0.82,
    metalness: 0.04
  })
  timberMat.roughnessNode = mix(
    timberSet.roughness ? texture(timberSet.roughness, vec2(positionWorld.x.add(positionWorld.z).mul(0.35), positionWorld.y.mul(0.35))).r : float(0.82),
    float(0.24),
    uWetness.mul(0.82)
  )

  const snowCapMat = new THREE.MeshStandardNodeMaterial({
    color: '#ebf2f8',
    normalMap: snowSet.normal ?? pbr?.snowMicro.normal ?? null,
    normalScale: new THREE.Vector2(0.62, 0.62),
    roughnessMap: snowSet.roughness ?? pbr?.snowMicro.roughness ?? null,
    roughness: 0.72,
    metalness: 0.02
  })
  // Thaw cleanly from snowy white into dark wet slate roof when uSnowCover drops in warm corridors!
  const slateSnow = smoothstep(float(0.22), float(0.62), uSnowCover)
  const slateRoof = applyWeatherWetnessAlbedo(color('#3b444e'), {
    uWetness,
    snowMask: slateSnow,
    darkenStrength: 0.34
  })
  const snowSastrugiTex = snowSet.albedo
    ? texture(snowSet.albedo, worldXZ().mul(0.08)).rgb
    : color('#edf4fb')
  snowCapMat.colorNode = mix(slateRoof, snowSastrugiTex, slateSnow)
  snowCapMat.roughnessNode = mix(
    applyWeatherWetnessRoughness(float(0.74), {
      uWetness,
      snowMask: slateSnow,
      wetRoughMin: 0.09,
      wetRoughMax: 0.20
    }),
    snowSet.roughness ? texture(snowSet.roughness, worldXZ().mul(0.10)).r : float(0.74),
    slateSnow
  )

  const urbanWallUv = vec2(positionWorld.x.add(positionWorld.z).mul(0.14), positionWorld.y.mul(0.16))
  const urbanFacadeMat = new THREE.MeshStandardNodeMaterial({
    color: '#cbc4b8',
    normalMap: concreteSet.normal ?? pbr?.ashlarStone.normal ?? null,
    normalScale: new THREE.Vector2(0.72, 0.72),
    roughnessMap: concreteSet.roughness,
    roughness: 0.80,
    metalness: 0.05
  })
  const urbanSnowTop = smoothstep(float(0.72), float(0.95), normalWorld.y).mul(uSnowCover).mul(0.82)
  const urbanTex = concreteSet.albedo
    ? texture(concreteSet.albedo, urbanWallUv).rgb.mul(color('#d8d0c2'))
    : color('#c7c1b6')
  const urbanAo = applyWallGroundAndEaveAo(urbanTex, {
    heightAboveBase: positionLocal.y.max(float(0.0)),
    normalY: normalWorld.y,
    uWetness,
    tilePitchM: 16.0,
    baseDarken: 0.28,
    baseDesat: 0.24,
    overhangDarken: 0.28,
    tonalAmp: 0.13
  })
  const urbanWall = applyWeatherWetnessAlbedo(urbanAo, {
    uWetness,
    snowMask: urbanSnowTop,
    darkenStrength: 0.22
  })
  urbanFacadeMat.colorNode = mix(urbanWall, color('#e8eff7'), urbanSnowTop)
  const urbanBaseRough = concreteSet.roughness
    ? texture(concreteSet.roughness, urbanWallUv).r
    : float(0.82)
  urbanFacadeMat.roughnessNode = applyWeatherWetnessRoughness(urbanBaseRough, {
    uWetness,
    snowMask: urbanSnowTop,
    wetRoughMin: 0.20,
    wetRoughMax: 0.34
  })

  const urbanRegionalMats = ['#c9baa3', '#8c796c', '#ced5dc', '#cfa97c'].map((hex, idx) => {
    const m = new THREE.MeshStandardNodeMaterial({
      color: hex,
      normalMap: concreteSet.normal ?? pbr?.ashlarStone.normal ?? null,
      normalScale: new THREE.Vector2(0.70, 0.70),
      roughnessMap: concreteSet.roughness,
      roughness: 0.84,
      metalness: 0.04
    })
    const regTex = concreteSet.albedo
      ? texture(concreteSet.albedo, urbanWallUv).rgb.mul(color(hex))
      : color(hex)
    const regAo = applyWallGroundAndEaveAo(regTex, {
      heightAboveBase: positionLocal.y.max(float(0.0)),
      normalY: normalWorld.y,
      seed: float(idx + 1),
      uWetness,
      tilePitchM: 16.0,
      baseDarken: 0.28,
      baseDesat: 0.24,
      overhangDarken: 0.28,
      tonalAmp: 0.13
    })
    const regWall = applyWeatherWetnessAlbedo(regAo, {
      uWetness,
      snowMask: urbanSnowTop,
      darkenStrength: 0.22
    })
    m.colorNode = mix(regWall, color('#e8eff7'), urbanSnowTop)
    m.roughnessNode = applyWeatherWetnessRoughness(urbanBaseRough, {
      uWetness,
      snowMask: urbanSnowTop,
      wetRoughMin: 0.20,
      wetRoughMax: 0.34
    })
    return m
  })

  const urbanAccentMat = new THREE.MeshStandardNodeMaterial({
    color: '#465460',
    map: steelSet.albedo,
    normalMap: steelSet.normal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: steelSet.roughness,
    roughness: steelSet.roughness ? 0.92 : 0.56,
    metalness: 0.32
  })
  urbanAccentMat.roughnessNode = mix(float(0.52), float(0.20), uWetness.mul(0.82))

  const tunnelRockMat = new THREE.MeshStandardNodeMaterial({
    color: '#2c333c',
    map: rockSet.albedo,
    normalMap: rockSet.normal ?? pbr?.ashlarStone.normal ?? null,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: rockSet.roughness,
    roughness: rockSet.roughness ? 0.98 : 0.94,
    metalness: 0.04,
    side: THREE.DoubleSide
  })

  // Modern pressurized precast concrete TBM subsea tunnel lining with recessed ring joints,
  // subtle damp specular sheen, and indirect cool-white walkway/crown LED bounce so rings read crisply inside the bore!
  const subseaConcreteMat = new THREE.MeshStandardNodeMaterial({
    color: '#8e98a2',
    normalMap: concreteSet.normal ?? pbr?.ashlarStone.normal ?? null,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: concreteSet.roughness,
    roughness: 0.66,
    metalness: 0.06,
    side: THREE.DoubleSide
  })
  const subseaUv = uv()
  const ringJointWave = abs(sin(subseaUv.x.mul(Math.PI * 1.15)))
  const ringJointGroove = smoothstep(float(0.92), float(0.992), float(1.0).sub(ringJointWave))
  const segJointWave = abs(sin(subseaUv.y.mul(Math.PI * 4.0)))
  const segJointGroove = smoothstep(float(0.94), float(0.995), float(1.0).sub(segJointWave)).mul(0.62)
  const jointMask = ringJointGroove.max(segJointGroove)
  const dampLowerBand = float(1.0).sub(
    smoothstep(float(0.08), float(0.32), float(1.0).sub(abs(subseaUv.y.sub(0.5)).mul(2.0)))
  )
  const subTex = concreteSet.albedo
    ? texture(concreteSet.albedo, vec2(subseaUv.x.mul(0.35), subseaUv.y.mul(0.65))).rgb.mul(color('#a4aeb8').rgb)
    : color('#8f99a3').rgb
  const subJointed = subTex.mul(mix(float(1.0), float(0.42), jointMask))
  subseaConcreteMat.colorNode = mix(subJointed, subJointed.mul(0.76), dampLowerBand.mul(0.42))
  // Indirect cool-white tunnel LED bounce strongest near flank safety walkway strips (uv.y ~ 0.14 / 0.86) and crown (uv.y ~ 0.5)
  const wallLedBounce = smoothstep(float(0.30), float(0.04), abs(subseaUv.y.sub(0.14))).max(
    smoothstep(float(0.30), float(0.04), abs(subseaUv.y.sub(0.86)))
  )
  const crownLedBounce = smoothstep(float(0.24), float(0.0), abs(subseaUv.y.sub(0.5)))
  const indirectBounce = wallLedBounce.mul(0.34).add(crownLedBounce.mul(0.18)).add(0.11)
  subseaConcreteMat.emissiveNode = subTex
    .mul(color('#bed7ee').rgb)
    .mul(indirectBounce)
    .mul(mix(float(1.0), float(0.18), jointMask))
  const subBaseRough = concreteSet.roughness
    ? texture(concreteSet.roughness, vec2(subseaUv.x.mul(0.35), subseaUv.y.mul(0.65))).r
    : float(0.66)
  subseaConcreteMat.roughnessNode = mix(subBaseRough.mul(0.86), float(0.26), dampLowerBand.mul(0.75))

  const subseaLedStripMat = new THREE.MeshStandardNodeMaterial({
    color: '#f2f7ff',
    emissive: '#dfeeff',
    emissiveIntensity: 2.35,
    roughness: 0.18,
    metalness: 0.05
  })

  const subseaExitGreenMat = new THREE.MeshStandardNodeMaterial({
    color: '#18c97a',
    emissive: '#18c97a',
    emissiveIntensity: 2.85,
    roughness: 0.22,
    metalness: 0.06
  })

  const redPaintMat = new THREE.MeshStandardNodeMaterial({
    color: '#a82c26',
    roughness: 0.68,
    metalness: 0.04
  })

  const whitePaintMat = new THREE.MeshStandardNodeMaterial({
    color: '#f2ece1',
    roughness: 0.72,
    metalness: 0.02
  })

  const windowGlowMat = new THREE.MeshStandardNodeMaterial({
    color: '#ffe2a8',
    map: pbr?.windowMuntin ?? null,
    emissive: '#ffbd68',
    emissiveIntensity: 0.92,
    roughness: 0.25,
    metalness: 0.04
  })

  const makeClap = (hex: string, idx: number) => {
    const m = new THREE.MeshStandardNodeMaterial({
      color: hex,
      map: clapSet.albedo ?? pbr?.timberClapboard.albedo ?? null,
      normalMap: clapSet.normal ?? pbr?.timberClapboard.normal ?? null,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: clapSet.roughness ?? pbr?.timberClapboard.roughness ?? null,
      roughness: clapSet.roughness ? 0.96 : 0.82,
      metalness: 0.02
    })
    const clapTex = clapSet.albedo ?? pbr?.timberClapboard.albedo ?? null
    const clapBase = clapTex ? texture(clapTex, urbanWallUv.mul(1.8)).rgb.mul(color(hex)) : color(hex)
    m.colorNode = applyWeatherWetnessAlbedo(
      applyWallGroundAndEaveAo(clapBase, {
        heightAboveBase: positionLocal.y.max(float(0.0)),
        normalY: normalWorld.y,
        seed: float(idx + 5),
        uWetness,
        tilePitchM: 14.0,
        baseDarken: 0.26,
        baseDesat: 0.22,
        overhangDarken: 0.28,
        tonalAmp: 0.12
      }),
      { uWetness, darkenStrength: 0.20 }
    )
    m.roughnessNode = applyWeatherWetnessRoughness(float(0.82), { uWetness, wetRoughMin: 0.24, wetRoughMax: 0.38 })
    return m
  }

  const cnTileMat = new THREE.MeshStandardNodeMaterial({
    color: '#4a4846',
    roughness: 0.86,
    metalness: 0.02
  })
  cnTileMat.colorNode = applyWeatherWetnessAlbedo(color('#4a4846'), { uWetness, darkenStrength: 0.34 })
  cnTileMat.roughnessNode = applyWeatherWetnessRoughness(float(0.84), { uWetness, wetRoughMin: 0.09, wetRoughMax: 0.20 })

  const chaletWallMats = [
    makeClap('#8c382c', 0),
    makeClap('#be8846', 1),
    makeClap('#3b5163', 2),
    makeClap('#dcd4c5', 3)
  ]

  const beaconConeMat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
    fog: false
  })
  const bUv = uv()
  const bLenFade = smoothstep(float(0.0), float(0.75), bUv.y).mul(
    float(1.0).sub(smoothstep(float(0.90), float(1.0), bUv.y))
  )
  const bNdotV = abs(normalView.normalize().dot(positionViewDirection.normalize())).clamp(0.0, 1.0)
  const bEdgeFade = pow(bNdotV, float(2.2))
  beaconConeMat.colorNode = color('#ffe3a4')
  beaconConeMat.opacityNode = bLenFade.mul(bEdgeFade).mul(0.24).clamp(0.0, 0.24)

  return {
    stoneMat,
    concreteMat,
    dryConcreteMat,
    steelBridgeMat,
    timberMat,
    snowCapMat,
    tunnelRockMat,
    subseaConcreteMat,
    subseaPortalMat,
    graniteRiprapMat,
    subseaLedStripMat,
    subseaExitGreenMat,
    warmLampMat,
    redPaintMat,
    whitePaintMat,
    windowGlowMat,
    urbanFacadeMat,
    urbanRegionalMats,
    urbanAccentMat,
    beaconConeMat,
    chaletWallMats,
    cnTileMat,
    uWetness,
    uSnowCover
  }
}

function bindWorldGlbMaterials(
  root: THREE.Object3D,
  mats: StructureSharedMaterials,
  options?: {
    wallMat?: THREE.MeshStandardNodeMaterial
    roofMat?: THREE.MeshStandardNodeMaterial
    hideSnow?: boolean
    castShadow?: boolean
    lampA?: THREE.MeshStandardNodeMaterial
    lampB?: THREE.MeshStandardNodeMaterial
  }
): void {
  const castShadow = options?.castShadow ?? true
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    obj.userData.sharedAssetGeom = true
    obj.castShadow = castShadow
    obj.receiveShadow = true
    const src = Array.isArray(obj.material) ? obj.material[0] : obj.material
    if (!src) return
    const key = (src.name || '').toLowerCase().replace(/\.\d+$/, '')

    if (key === 'wall_primary' && options?.wallMat) {
      obj.material = options.wallMat
    } else if (key === 'stone_ashlar') {
      obj.material = mats.stoneMat
    } else if (key === 'concrete_arch') {
      obj.material = mats.concreteMat
    } else if (key === 'limestone_warm') {
      obj.material = mats.urbanFacadeMat
    } else if (key === 'steel_brushed' || key === 'steel_painted' || key === 'iron_dark') {
      obj.material = mats.steelBridgeMat
    } else if (key === 'roof_steel') {
      obj.material = options?.roofMat ?? mats.steelBridgeMat
    } else if (key === 'cedar_warm' || key === 'timber_warm' || key === 'timber_dark') {
      obj.material = mats.timberMat
    } else if (key === 'roof_snow') {
      obj.visible = !options?.hideSnow
      obj.material = mats.snowCapMat
    } else if (key === 'window_glow') {
      obj.material = mats.windowGlowMat
      obj.castShadow = false
    } else if (key === 'lamp_glow' || key === 'car_headlight' || key === 'car_amber') {
      obj.material = mats.warmLampMat
      obj.castShadow = false
    } else if (key === 'crossing_lamp_a' && options?.lampA) {
      obj.material = options.lampA
      obj.castShadow = false
    } else if (key === 'crossing_lamp_b' && options?.lampB) {
      obj.material = options.lampB
      obj.castShadow = false
    } else if (key === 'glass_clear' || key === 'glass_canopy') {
      const m = src as THREE.MeshStandardNodeMaterial
      m.transparent = true
      m.depthWrite = false
      m.opacity = 0.30
      m.userData.alwaysTransparent = true
      obj.castShadow = false
    }
  })
}

/**
 * Riveted Steel/Timber Warren Truss Bridge for Autumn Maple & Pine Valley river crossings.
 * Merged by material so each 60m bridge chunk renders in just 3 draw calls!
 */
export function buildSteelTrussBridge(
  samples: SplineSample[],
  mats: StructureSharedMaterials
): THREE.Group {
  const g = new THREE.Group()
  g.name = 'SteelTrussBridge'

  const rows = samples.length
  const up = new THREE.Vector3(0, 1, 0)
  const tmpFwd = new THREE.Vector3()
  const tmpLeft = new THREE.Vector3()
  const basis = new THREE.Matrix4()

  const deckGeom = new THREE.BoxGeometry(9.6, 0.58, 5.2)
  const topChordGeom = new THREE.BoxGeometry(0.32, 0.36, 5.2)
  const postGeom = new THREE.BoxGeometry(0.28, 5.8, 0.28)
  const diagGeom = new THREE.BoxGeometry(0.22, 7.6, 0.22)
  const crossBracingGeom = new THREE.BoxGeometry(9.5, 0.28, 0.28)
  const pierGeom = new THREE.BoxGeometry(10.2, 22.0, 2.8)
  const pierCapGeom = new THREE.BoxGeometry(10.8, 0.78, 3.35)

  for (let i = 0; i < rows - 1; i++) {
    const a = samples[i]
    const b = samples[i + 1]
    const midPos = a.pos.clone().add(b.pos).multiplyScalar(0.5)
    tmpFwd.subVectors(b.pos, a.pos).setY(0).normalize()
    tmpLeft.crossVectors(up, tmpFwd).normalize()
    basis.makeBasis(tmpLeft, up, tmpFwd)
    // Center double-track Warren truss symmetrically over Track 1 (0) & Track 2 (+4.20 m flatRight)
    midPos.addScaledVector(tmpLeft, -DOUBLE_TRACK_CENTER_LAT_M)

    const seg = new THREE.Group()
    seg.position.copy(midPos)
    seg.quaternion.setFromRotationMatrix(basis)

    const deck = new THREE.Mesh(deckGeom, mats.timberMat)
    deck.position.y = BRIDGE_BED_Y - 0.58 / 2
    deck.castShadow = false
    deck.receiveShadow = true
    seg.add(deck)

    for (const side of [-1, 1]) {
      const x = side * 4.72
      const topChord = new THREE.Mesh(topChordGeom, mats.steelBridgeMat)
      topChord.position.set(x, 5.55, 0)
      topChord.castShadow = true
      const botChord = new THREE.Mesh(topChordGeom, mats.steelBridgeMat)
      botChord.position.set(x, -0.15, 0)
      const post = new THREE.Mesh(postGeom, mats.steelBridgeMat)
      post.position.set(x, 2.7, -2.4)
      post.castShadow = false
      const diag = new THREE.Mesh(diagGeom, mats.steelBridgeMat)
      diag.position.set(x, 2.7, 0)
      diag.rotation.x = i % 2 === 0 ? 0.72 : -0.72
      seg.add(topChord, botChord, post, diag)
    }

    const portalBar = new THREE.Mesh(crossBracingGeom, mats.steelBridgeMat)
    portalBar.position.set(0, 5.55, -2.4)
    seg.add(portalBar)

    if (i % 3 === 0) {
      const pier = new THREE.Mesh(pierGeom, mats.stoneMat)
      pier.position.set(0, -11.5, -2.4)
      pier.castShadow = false
      pier.receiveShadow = true
      seg.add(pier)
      const pierCap = new THREE.Mesh(pierCapGeom, mats.stoneMat)
      pierCap.position.set(0, -0.68, -2.4)
      pierCap.receiveShadow = true
      seg.add(pierCap)
      // Cutwater waterline footing at y = 0 when crossing water!
      if (midPos.y > 1.2) {
        const waterlineLocalY = -midPos.y
        const cutwater = new THREE.Mesh(new THREE.BoxGeometry(10.8, 2.4, 3.4), mats.stoneMat)
        cutwater.position.set(0, waterlineLocalY + 0.15, -2.4)
        seg.add(cutwater)
      }
    }
    g.add(seg)
  }

  mergeStaticMeshesByMaterial(g)
  deckGeom.dispose()
  topChordGeom.dispose()
  postGeom.dispose()
  diagGeom.dispose()
  crossBracingGeom.dispose()
  pierGeom.dispose()
  pierCapGeom.dispose()
  return g
}

const CITY_PORTAL_HALF_M = 13.5
const CITY_SINGLE_BORE_HALF_M = 3.3
const CITY_SINGLE_PORTAL_HALF_M = 7.2
const BORE_FLOOR_M = -0.45
const CITY_SECOND_BORE_HALF_M = 2.9
const CITY_SECOND_BORE_DEPTH_M = 14
const FREE_WALL_M = 0.9
const FREE_ROOF_M = 1.3
const FREE_FOOT_M = -2
const FREE_BUTTRESS_STEP_M = 8
const PORTAL_APRON_M = 8

/** Scale BoxGeometry UVs to world metres so concrete/stone portal aprons tile evenly without stretching. */
function makeWorldTiledBox(w: number, h: number, d: number, uvPerM = 0.22): THREE.BoxGeometry {
  const geom = new THREE.BoxGeometry(w, h, d)
  const norm = geom.getAttribute('normal') as THREE.BufferAttribute
  const uvAttr = geom.getAttribute('uv') as THREE.BufferAttribute
  for (let i = 0; i < uvAttr.count; i++) {
    const nx = Math.abs(norm.getX(i))
    const ny = Math.abs(norm.getY(i))
    const su = nx > 0.5 ? d : w
    const sv = ny > 0.5 ? d : h
    uvAttr.setXY(i, uvAttr.getX(i) * su * uvPerM, uvAttr.getY(i) * sv * uvPerM)
  }
  uvAttr.needsUpdate = true
  return geom
}

function freeCoverShell(
  samples: SplineSample[],
  centerAt: (smp: SplineSample) => number,
  halfAt: (smp: SplineSample) => number,
  top: number,
  mat: THREE.Material
): THREE.Mesh[] {
  const cols = 6
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], out: THREE.Mesh[] = []
  samples.forEach((smp, r) => {
    const center = centerAt(smp)
    const half = halfAt(smp)
    const profile: [number, number][] = [[-half, FREE_FOOT_M], [-half, top], [-half, top], [half, top], [half, top], [half, FREE_FOOT_M]]
    let across = 0
    profile.forEach(([lat, y], c) => {
      if (c > 0) across += Math.hypot(lat - profile[c - 1][0], y - profile[c - 1][1])
      pos.push(smp.pos.x + smp.flatLeft.x * (center + lat), smp.pos.y + y, smp.pos.z + smp.flatLeft.z * (center + lat))
      uv.push((smp.s - samples[0].s) * 0.22, across * 0.22)
    })
    if (r === 0 || samples[r - 1].tunnelFactor < 0.45 || smp.tunnelFactor < 0.45) return
    for (const c of [0, 2, 4]) {
      const a = (r - 1) * cols + c, b = a + cols
      idx.push(a, b, a + 1, a + 1, b, b + 1)
    }
    const prev = samples[r - 1], steps = Math.max(1, Math.round((smp.s - prev.s) / FREE_BUTTRESS_STEP_M))
    const prevCenter = centerAt(prev), prevHalf = halfAt(prev)
    for (let k = 0; k < steps; k++) for (const side of [-1, 1]) {
      const t = (k + 0.5) / steps
      const ribCenter = prevCenter + (center - prevCenter) * t
      const ribHalf = prevHalf + (half - prevHalf) * t
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.5, top - FREE_FOOT_M - 0.5, 0.7), mat)
      rib.position.lerpVectors(prev.pos, smp.pos, t).addScaledVector(smp.flatLeft, ribCenter + side * (ribHalf + 0.2))
      rib.position.y += (top - 0.5 + FREE_FOOT_M) / 2
      rib.rotation.y = Math.atan2(smp.tangent.x, smp.tangent.z)
      out.push(rib)
    }
  })
  if (idx.length === 0) return out
  const shell = new THREE.BufferGeometry()
  shell.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  shell.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  shell.setIndex(idx)
  shell.computeVertexNormals()
  out.push(new THREE.Mesh(shell, mat))
  return out
}

/**
 * Carved Granite Mountain Tunnel with sculpted Blender cut-stone arched portals (`tunnel-portal.glb`),
 * vaulted dark interior lining & glowing amber wall sconces!
 */
export function buildMountainTunnelSegment(
  samples: SplineSample[],
  mats: StructureSharedMaterials,
  assets?: AssetRegistry | null,
  urbanCover = false,
  /** Clear height of a covered city cutting that shows a concrete headwall at each end. */
  cityCeilingM = 0,
  /** The cover stands on open ground: it shows its walls and its roof. */
  free = false,
  /** Clear height of a city cover without a headwall. */
  urbanCeilingM = 6.8
): THREE.Group {
  const g = new THREE.Group()
  g.name = urbanCover ? 'NEC_Cover' : 'MountainTunnel'

  const up = new THREE.Vector3(0, 1, 0)
  const tmpFwd = new THREE.Vector3()
  const tmpLeft = new THREE.Vector3()
  const basis = new THREE.Matrix4()

  // Double-track vaulted granite tunnel bore centered at localX = -2.10 m (+2.10 m flatRight), 11.1 m clear span!
  // A city cover over a line whose second track has its own tunnel holds one track.
  const single = cityCeilingM > 0 && samples.some((smp) => smp.tunnelFactor >= 0.45 && (surveyedSecondTrackDrop(smp.s) > 0 || evaluateTrack2LateralOffset(smp.s) < SINGLE_TRACK_M))
  // The wall of a city cover stands inside the terrain column at 7.5 m, so no ground shows in the bore.
  const baseHalfW = single ? CITY_SINGLE_BORE_HALF_M : cityCeilingM ? 5.35 : 5.55
  const wallClearance = baseHalfW - DOUBLE_TRACK_CENTER_LAT_M
  // Flare the Track 2 wall smoothly when Track 2 widens past standard spacing (e.g. station approach throats)
  // so rails and sleepers always keep full lateral clearance inside the lining.
  const rowBounds = (smp: SplineSample): { center: number; half: number } => {
    if (single) return { center: 0, half: baseHalfW }
    const t2 = Math.max(DOUBLE_TRACK_CENTER_LAT_M * 2, evaluateTrack2LateralOffset(smp.s))
    const leftWall = -DOUBLE_TRACK_CENTER_LAT_M + baseHalfW
    const rightWall = -(t2 + wallClearance)
    return { center: (leftWall + rightWall) * 0.5, half: (leftWall - rightWall) * 0.5 }
  }
  const segs = 14
  const cols = urbanCover ? 6 : segs + 5
  const rows = samples.length
  const surfaceVerts = rows * cols
  const vertexCount = urbanCover ? 2 * surfaceVerts : surfaceVerts
  const positions = new Float32Array(vertexCount * 3)
  const uvs = new Float32Array(vertexCount * 2)
  const indices: number[] = []
  let pIdx = 0
  let uvIdx = 0
  for (let r = 0; r < rows; r++) {
    const smp = samples[r]
    const { center: rowCenter, half: rowHalf } = rowBounds(smp)
    const archPts: [number, number][] = []
    if (urbanCover) {
      // A neutral cut-and-cover clearance envelope at mapped covered intervals.
      // Retain the existing game bore clearance. No invented masonry portals.
      archPts.push(
        [rowCenter - rowHalf, BORE_FLOOR_M],
        [rowCenter - rowHalf, cityCeilingM || urbanCeilingM],
        [rowCenter + rowHalf, cityCeilingM || urbanCeilingM],
        [rowCenter + rowHalf, BORE_FLOOR_M]
      )
    } else {
      archPts.push([rowCenter - rowHalf, BORE_FLOOR_M])
      for (let k = 0; k <= segs; k++) {
        const a = Math.PI - (k / segs) * Math.PI
        archPts.push([rowCenter + Math.cos(a) * rowHalf, 2.75 + Math.sin(a) * 4.05])
      }
      archPts.push([rowCenter + rowHalf, BORE_FLOOR_M])
    }
    // The bed ends at its own foot, so the bore closes the floor from wall to wall. The corner stands twice, or the light of the floor climbs the wall.
    archPts.push([rowCenter + rowHalf, BORE_FLOOR_M], [rowCenter - rowHalf, BORE_FLOOR_M])
    for (let c = 0; c < cols; c++) {
      const [lat, dy] = archPts[c]
      positions[pIdx++] = smp.pos.x + smp.flatLeft.x * lat
      positions[pIdx++] = smp.pos.y + dy
      positions[pIdx++] = smp.pos.z + smp.flatLeft.z * lat
      uvs[uvIdx++] = (smp.s - samples[0].s) * 0.22
      uvs[uvIdx++] = (c / Math.max(1, cols - 1)) * 2.5
    }
  }
  // Strictly clamp dark rock tunnel vault extrusion between entry and exit portals (tunnelFactor >= 0.45)!
  // Prevents bare black tunnel tube from ever protruding out in front of `tunnel-portal.glb`!
  for (let r = 0; r < rows - 1; r++) {
    if (samples[r].tunnelFactor < 0.45 || samples[r + 1].tunnelFactor < 0.45) continue
    for (let c = 0; c < cols - 1; c++) {
      const i0 = r * cols + c
      const i1 = i0 + 1
      const i2 = i0 + cols
      const i3 = i2 + 1
      indices.push(i0, i2, i1, i1, i2, i3)
    }
  }

  if (indices.length > 0) {
    if (urbanCover) {
      // Concrete is front-sided. Keep its exterior and give the inward faces
      // independent vertices so the two sets of normals cannot cancel.
      positions.copyWithin(surfaceVerts * 3, 0, surfaceVerts * 3)
      uvs.copyWithin(surfaceVerts * 2, 0, surfaceVerts * 2)
      const outside = indices.length
      for (let i = 0; i < outside; i += 3) {
        indices.push(indices[i] + surfaceVerts, indices[i + 2] + surfaceVerts, indices[i + 1] + surfaceVerts)
      }
    }
    const vaultGeom = new THREE.BufferGeometry()
    vaultGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    vaultGeom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    vaultGeom.setIndex(indices)
    vaultGeom.computeVertexNormals()
    const vault = new THREE.Mesh(vaultGeom, urbanCover ? mats.dryConcreteMat : mats.tunnelRockMat)
    // The land casts no shadow, so the bore keeps the sun off its own walls, the track and the train.
    vault.castShadow = vault.receiveShadow = true
    g.add(vault)
  }

  if (free) {
    for (const part of freeCoverShell(samples, (smp) => rowBounds(smp).center, (smp) => rowBounds(smp).half + FREE_WALL_M, cityCeilingM + FREE_ROOF_M, mats.dryConcreteMat)) {
      g.add(part)
    }
  }

  const sconceGeom = new THREE.BoxGeometry(0.18, 0.34, 0.14)
  for (let i = 2; i < rows - 1; i += 4) {
    const smp = samples[i]
    // Keep wall sconces out of portal transition rows so no bare glowing box clips out of the headwall edge.
    if (smp.tunnelFactor < 0.72 || samples[i - 1].tunnelFactor < 0.55 || samples[i + 1].tunnelFactor < 0.55) continue
    const { center: rowCenter, half: rowHalf } = rowBounds(smp)
    tmpFwd.set(smp.tangent.x, 0, smp.tangent.z).normalize()
    tmpLeft.crossVectors(up, tmpFwd).normalize()
    basis.makeBasis(tmpLeft, up, tmpFwd)
    for (const side of [-1, 1]) {
      const latLeft = rowCenter + side * (rowHalf - 0.10)
      const sconce = new THREE.Mesh(sconceGeom, mats.warmLampMat)
      sconce.position.set(
        smp.pos.x + smp.flatLeft.x * latLeft,
        smp.pos.y + 2.55,
        smp.pos.z + smp.flatLeft.z * latLeft
      )
      sconce.quaternion.setFromRotationMatrix(basis)
      g.add(sconce)
    }
  }

  for (let i = 0; i < rows - 1; i++) {
    const smpA = samples[i]
    const smpB = samples[i + 1]
    const entering = smpA.tunnelFactor < 0.45 && smpB.tunnelFactor >= 0.45
    const exiting = smpA.tunnelFactor >= 0.45 && smpB.tunnelFactor < 0.45
    if (!entering && !exiting) continue

    if (urbanCover && !cityCeilingM) continue
    const portalSmp = entering ? smpB : smpA
    const { center: boreCenterLeftX, half: boreHalfW } = rowBounds(portalSmp)
    tmpFwd.set(portalSmp.tangent.x, 0, portalSmp.tangent.z).normalize()
    if (entering) tmpFwd.negate()
    tmpLeft.crossVectors(up, tmpFwd).normalize()
    basis.makeBasis(tmpLeft, up, tmpFwd)
    const portalCenter = portalSmp.pos.clone().addScaledVector(portalSmp.flatRight, -boreCenterLeftX)

    if (cityCeilingM) {
      const half = free ? boreHalfW + FREE_WALL_M + 0.4 : single ? CITY_SINGLE_PORTAL_HALF_M : Math.max(CITY_PORTAL_HALF_M, boreHalfW + 2.0), top = cityCeilingM + 2.2, second = evaluateTrack2LateralOffset(portalSmp.s)
      // Openings from left to right as seen by `tmpLeft`, which points right of travel at an entrance and left at an exit.
      const openings: [number, number][] = [[-boreHalfW, boreHalfW]]
      let from = -half, to = half
      if (single && entering && second > boreHalfW + CITY_SECOND_BORE_HALF_M) {
        openings.push([second - CITY_SECOND_BORE_HALF_M, second + CITY_SECOND_BORE_HALF_M])
        to = second + CITY_SECOND_BORE_HALF_M + 2.4
      }
      const parts: [number, number, number, number, number, number][] = [[to - from + 0.3, 0.32, 1.3, (from + to) / 2, top + 0.16, 0]]
      // The land is left open in front of a bank: this apron closes it beside the bed.
      if (!isCityCover(portalSmp.s) && !free) parts.push([2 * half, 0.4, PORTAL_APRON_M, 0, -0.64, PORTAL_APRON_M / 2 - 1.5])
      // Return both wings over the sloping fill between the two portal rows.
      if (entering && !free && legLineAt(portalSmp.s, 0)?.line.id === 'sept-iles-oreway') {
        const depth = smpB.s - smpA.s + 0.5
        for (const side of [-1, 1]) {
          parts.push([half - boreHalfW, top + 0.75, depth, side * (half + boreHalfW) / 2, (top - 0.85) / 2, depth / 2])
        }
      }
      let at = from
      for (const [a, b] of openings) {
        parts.push([a - at, top + 0.8, 0.9, (at + a) / 2, (top - 0.8) / 2, 0], [b - a, top - cityCeilingM, 0.9, (a + b) / 2, (top + cityCeilingM) / 2, 0])
        at = b
      }
      parts.push([to - at, top + 0.8, 0.9, (at + to) / 2, (top - 0.8) / 2, 0])
      for (const [a, b] of openings.slice(1)) {
        for (const x of [a - 0.1, b + 0.1]) parts.push([0.2, cityCeilingM + 0.8, CITY_SECOND_BORE_DEPTH_M, x, (cityCeilingM - 0.8) / 2, -CITY_SECOND_BORE_DEPTH_M / 2])
        parts.push([b - a, 0.2, CITY_SECOND_BORE_DEPTH_M, (a + b) / 2, cityCeilingM + 0.1, -CITY_SECOND_BORE_DEPTH_M / 2], [b - a, cityCeilingM + 0.8, 0.2, (a + b) / 2, (cityCeilingM - 0.8) / 2, -CITY_SECOND_BORE_DEPTH_M])
      }
      for (const [w, h, d, x, y, z] of parts) {
        const part = new THREE.Mesh(makeWorldTiledBox(w, h, d), mats.dryConcreteMat)
        part.position.copy(portalCenter).addScaledVector(tmpLeft, x).addScaledVector(up, y).addScaledVector(tmpFwd, z)
        part.quaternion.setFromRotationMatrix(basis)
        g.add(part)
      }
    } else if (assets && assets.hasModel('tunnel-portal')) {
      const portal = assets.cloneModel('tunnel-portal', { cloneMaterials: false })
      bindWorldGlbMaterials(portal, mats, { hideSnow: portalSmp.snowCover < 0.3, castShadow: false })
      consolidateUntexturedStaticMeshes(portal)
      portal.position.copy(portalCenter)
      portal.quaternion.setFromRotationMatrix(basis)
      portal.scale.set(1.62, 1.14, 1.0)
      g.add(portal)
      // Close the punched Ring 0 portal opening beside the ballast bed (same guard as city-cover portals)
      // plus flared masonry portal wing walls sealing the Ring 0 vertical cut beside the tracks (3.05 m clear of both track centers).
      const apronLen = PORTAL_APRON_M + 1.0
      const apron = new THREE.Mesh(makeWorldTiledBox(19.6, 0.4, apronLen), mats.stoneMat)
      apron.position.copy(portalCenter).addScaledVector(up, -0.64).addScaledVector(tmpFwd, apronLen / 2 - 2.5)
      apron.quaternion.setFromRotationMatrix(basis)
      g.add(apron)
      const wingLen = PORTAL_APRON_M
      const wingDepth = 4.6
      for (const side of [-1, 1]) {
        const shape = new THREE.Shape()
        shape.moveTo(-3.5, -1.6)
        shape.lineTo(wingLen - 1.5, -1.6)
        shape.lineTo(wingLen - 1.5, 1.6)
        shape.lineTo(-3.5, 11.2)
        shape.closePath()
        const wingGeo = new THREE.ExtrudeGeometry(shape, { depth: wingDepth, bevelEnabled: false })
        // Shape lies in XY (X = forward along portal +Z, Y = height +Y); rotate so depth spans local X and shape-X spans local Z.
        wingGeo.rotateY(-Math.PI / 2)
        // Tuck the rear edge into the rock cut (-3.5 m) and keep inner track-facing edge at |x| = 5.15 m
        // so no sky gap opens between the sloped Ring 0 cut and the masonry wing face on either side.
        wingGeo.translate(side > 0 ? 5.15 + wingDepth : -5.15, 0, 0)
        const wing = new THREE.Mesh(wingGeo, mats.stoneMat)
        wing.position.copy(portalCenter)
        wing.quaternion.setFromRotationMatrix(basis)
        g.add(wing)
      }
    } else {
      const portal = new THREE.Mesh(new THREE.BoxGeometry(16.2, 8.2, 1.6), mats.stoneMat)
      portal.position.set(portalCenter.x, portalCenter.y + 3.9, portalCenter.z)
      portal.quaternion.setFromRotationMatrix(basis)
      g.add(portal)
    }
  }

  mergeStaticMeshesByMaterial(g)
  sconceGeom.dispose()
  return g
}

/**
 * Modern Pressurized Double-Track Subsea Bored Rail Tunnel (Channel Tunnel / Seikan / Marmaray / Bering Strait):
 * - Circular/horseshoe segmented precast concrete lining rings with recessed TBM joint ribs & subtle damp sheen
 * - Continuous recessed cool-white/warm-amber LED safety walkway strips along BOTH flanks
 * - Periodic emerald-green (`#18c97a`) illuminated emergency cross-passage exit doors/alcoves every ~180 m
 * - Overhead rigid aluminum catenary conductor beams & periodic subsea kilometer markers
 * - Monumental reinforced concrete coastal dive portals with flared coastal retaining walls
 * Merged strictly by material for ~5 draw calls per 60 m chunk and ZERO Z-fighting!
 */
export function buildSubseaTunnelSegment(
  samples: SplineSample[],
  mats: StructureSharedMaterials
): THREE.Group {
  const g = new THREE.Group()
  g.name = 'SubseaBoredTunnel'

  const up = new THREE.Vector3(0, 1, 0)
  const tmpFwd = new THREE.Vector3()
  const tmpLeft = new THREE.Vector3()
  const basis = new THREE.Matrix4()

  // The island at Tadoussac starts just beyond the north portal. Follow
  // the turnout through the lining while preserving the two walkway widths.
  const saguenay = samples.length > 0 && getLegAtDistance(samples[0].s).leg.toStationId === 'tadoussac'
  const halfSpacing = (s: number) => saguenay ? evaluateTrack2LateralOffset(s) / 2 : DOUBLE_TRACK_CENTER_LAT_M
  const upOnGrade = new THREE.Vector3()
  const boreRadius = 5.95
  const radiusAt = (half: number) => boreRadius + half - DOUBLE_TRACK_CENTER_LAT_M
  const boreCenterY = 2.35
  const ringSegs = 20
  const archPts: [number, number][] = []
  archPts.push([-boreRadius, BORE_FLOOR_M])
  for (let k = 0; k <= ringSegs; k++) {
    const a = Math.PI - (k / ringSegs) * Math.PI
    archPts.push([
      Math.cos(a) * boreRadius,
      boreCenterY + Math.sin(a) * boreRadius
    ])
  }
  archPts.push([boreRadius, BORE_FLOOR_M], [boreRadius, BORE_FLOOR_M], [-boreRadius, BORE_FLOOR_M])

  const rows = samples.length
  const cols = archPts.length
  const positions = new Float32Array(rows * cols * 3)
  const uvs = new Float32Array(rows * cols * 2)
  const indices: number[] = []
  let pIdx = 0
  let uvIdx = 0
  const sOriginUv = sceneryFloor(samples[0]?.s ?? 0, 1000)
  for (let r = 0; r < rows; r++) {
    const smp = samples[r]
    const half = halfSpacing(smp.s)
    const scale = radiusAt(half) / boreRadius
    for (let c = 0; c < cols; c++) {
      const [x, dy] = archPts[c]
      const lat = x * scale - half
      positions[pIdx++] = smp.pos.x + smp.flatLeft.x * lat
      positions[pIdx++] = smp.pos.y + dy
      positions[pIdx++] = smp.pos.z + smp.flatLeft.z * lat
      uvs[uvIdx++] = (smp.s - sOriginUv) * 0.25
      uvs[uvIdx++] = c / Math.max(1, cols - 1)
    }
  }
  for (let r = 0; r < rows - 1; r++) {
    if (samples[r].tunnelFactor < 0.45 || samples[r + 1].tunnelFactor < 0.45) continue
    for (let c = 0; c < cols - 1; c++) {
      const i0 = r * cols + c
      const i1 = i0 + 1
      const i2 = i0 + cols
      const i3 = i2 + 1
      indices.push(i0, i2, i1, i1, i2, i3)
    }
  }

  if (indices.length > 0) {
    const vaultGeom = new THREE.BufferGeometry()
    vaultGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    vaultGeom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    vaultGeom.setIndex(indices)
    vaultGeom.computeVertexNormals()
    g.add(new THREE.Mesh(vaultGeom, mats.subseaConcreteMat))
  }

  // Reusable small segment geometries (ALL disposed cleanly AFTER mergeStaticMeshesByMaterial!)
  const tempGeoms: THREE.BufferGeometry[] = []
  const trackGeom = <T extends THREE.BufferGeometry>(geom: T): T => {
    tempGeoms.push(geom)
    return geom
  }
  const walkGeom = trackGeom(new THREE.BoxGeometry(0.92, 0.96, 3.18))
  const railBarGeom = trackGeom(new THREE.BoxGeometry(0.06, 0.06, 3.18))
  const ledStripGeom = trackGeom(new THREE.BoxGeometry(0.12, 0.14, 3.18))
  const curbLedGeom = trackGeom(new THREE.BoxGeometry(0.08, 0.07, 3.18))
  const conductorBeamGeom = trackGeom(new THREE.BoxGeometry(0.16, 0.14, 3.18))
  const bracketGeom = trackGeom(new THREE.BoxGeometry(0.14, 2.25, 0.18))
  const ringRibSegGeom = trackGeom(new THREE.BoxGeometry(1.18, 0.14, 0.28))
  const markerPlaqueGeom = trackGeom(new THREE.BoxGeometry(0.08, 0.44, 0.72))

  // Continuous raised safety walkways, recessed LED safety strips, overhead rigid aluminum conductor beams & precast ring ribs
  // Consolidated onto strictly 3 bore materials (`subseaConcreteMat`, `steelBridgeMat`, `subseaLedStripMat`) + optional emerald exit alcoves!
  for (let i = 0; i < rows - 1; i++) {
    const a = samples[i]
    const b = samples[i + 1]
    if (a.tunnelFactor < 0.46 || b.tunnelFactor < 0.46) continue
    const mid = a.pos.clone().add(b.pos).multiplyScalar(0.5)
    const half = halfSpacing((a.s + b.s) / 2)
    const radius = radiusAt(half)
    // Pitch the continuous lights, conductors and handrails with the grade on every subsea ramp
    // so three-metre segments meet flush without visible stair-step joints.
    tmpFwd.subVectors(b.pos, a.pos)
    tmpFwd.normalize()
    tmpLeft.crossVectors(up, tmpFwd).normalize()
    basis.makeBasis(tmpLeft, upOnGrade.crossVectors(tmpFwd, tmpLeft), tmpFwd)

    const seg = new THREE.Group()
    seg.position.copy(mid)
    seg.quaternion.setFromRotationMatrix(basis)

    // Raised concrete emergency walkways + handrails + continuous recessed cool-white LED safety strips on BOTH sides
    for (const side of [-1, 1]) {
      const wallX = -half + side * (radius - 0.56)
      const curbX = -half + side * (radius - 0.98)

      const walk = new THREE.Mesh(walkGeom, mats.subseaConcreteMat)
      walk.position.set(wallX, 0.36, 0)
      walk.receiveShadow = true
      seg.add(walk)

      const handrail = new THREE.Mesh(railBarGeom, mats.steelBridgeMat)
      handrail.position.set(-half + side * (radius - 0.34), 1.48, 0)
      seg.add(handrail)

      // Continuous recessed cool-white upper safety walkway LED strip (crisp modern subsea lighting!)
      const led = new THREE.Mesh(ledStripGeom, mats.subseaLedStripMat)
      led.position.set(-half + side * (radius - 0.26), 1.96, 0)
      seg.add(led)

      // Continuous lower walkway curb LED guide strip (merged into subseaLedStripMat for 0 extra draw calls!)
      const curbLed = new THREE.Mesh(curbLedGeom, mats.subseaLedStripMat)
      curbLed.position.set(curbX, 0.86, 0)
      seg.add(curbLed)
    }

    // Twin overhead rigid aluminum catenary conductor beams (Track 1 at x = 0, Track 2 at x = -4.20)
    for (const tx of [0, -half * 2]) {
      const beam = new THREE.Mesh(conductorBeamGeom, mats.steelBridgeMat)
      beam.position.set(tx, 5.64, 0)
      seg.add(beam)
    }

    // Ceiling insulator drop brackets & subtle crown LED strip every 4 steps (~12 m)
    if (i % 4 === 0) {
      for (const tx of [0, -half * 2]) {
        const br = new THREE.Mesh(bracketGeom, mats.steelBridgeMat)
        br.position.set(tx, 6.72, 0)
        seg.add(br)
      }
      const crownLed = new THREE.Mesh(ledStripGeom, mats.subseaLedStripMat)
      crownLed.position.set(-half, boreCenterY + boreRadius - 0.16, 0)
      crownLed.scale.set(2.2, 0.8, 0.72)
      seg.add(crownLed)
    }

    // Physical segmented precast concrete ring ribs every 2 steps (~6 m) — merged directly into subseaConcreteMat!
    if (i % 2 === 0) {
      const ribSegs = 12
      for (let k = 0; k < ribSegs; k++) {
        const ang = Math.PI - ((k + 0.5) / ribSegs) * Math.PI
        const rx = -half + Math.cos(ang) * (radius - 0.20)
        const ry = boreCenterY + Math.sin(ang) * (boreRadius - 0.20)
        const rib = new THREE.Mesh(ringRibSegGeom, mats.subseaConcreteMat)
        rib.position.set(rx, ry, 0)
        const dx = Math.sin(ang) * radius / boreRadius
        rib.rotation.z = Math.atan2(-Math.cos(ang), dx)
        rib.scale.x = Math.hypot(dx, Math.cos(ang))
        seg.add(rib)
      }
    }

    g.add(seg)
  }

  // Periodic backlit subsea kilometer marker plaques (every 60 m chunk) & emerald-green emergency cross-passage exit alcoves (every ~180 m)!
  const midIdx = Math.floor(rows / 2)
  const midSmp = samples[midIdx]
  if (midSmp && midSmp.tunnelFactor >= 0.62) {
    const half = halfSpacing(midSmp.s)
    const radius = radiusAt(half)
    tmpFwd.set(midSmp.tangent.x, 0, midSmp.tangent.z).normalize()
    tmpLeft.crossVectors(up, tmpFwd).normalize()
    basis.makeBasis(tmpLeft, up, tmpFwd)

    // Backlit kilometer marker plaque on both walls (merged into subseaLedStripMat -> 0 extra draws!)
    for (const side of [-1, 1]) {
      const mk = new THREE.Mesh(markerPlaqueGeom, mats.subseaLedStripMat)
      const latX = -half + side * (radius - 0.24)
      mk.position.set(
        midSmp.pos.x + midSmp.flatLeft.x * latX,
        midSmp.pos.y + 2.48,
        midSmp.pos.z + midSmp.flatLeft.z * latX
      )
      mk.quaternion.setFromRotationMatrix(basis)
      g.add(mk)
    }

    // Emerald-green illuminated emergency cross-passage exit alcove every ~180 m (3 chunks)!
    const chunkIdx = sceneryIndex(Math.floor(midSmp.s / 60), 60)
    if (Math.abs(chunkIdx) % 3 === 0) {
      const alcoveFrameGeom = trackGeom(new THREE.BoxGeometry(0.52, 2.75, 2.65))
      const pressureDoorGeom = trackGeom(new THREE.BoxGeometry(0.18, 2.28, 1.56))
      const exitSignGeom = trackGeom(new THREE.BoxGeometry(0.16, 0.42, 1.98))
      const exitPillarGeom = trackGeom(new THREE.BoxGeometry(0.14, 2.42, 0.16))
      const exitSillGeom = trackGeom(new THREE.BoxGeometry(0.28, 0.10, 2.10))

      for (const side of [-1, 1]) {
        const alc = new THREE.Group()
        const wallX = -half + side * (radius - 0.42)
        alc.position.set(
          midSmp.pos.x + midSmp.flatLeft.x * wallX,
          midSmp.pos.y + 0.84,
          midSmp.pos.z + midSmp.flatLeft.z * wallX
        )
        alc.quaternion.setFromRotationMatrix(basis)

        const frame = new THREE.Mesh(alcoveFrameGeom, mats.subseaConcreteMat)
        frame.position.set(0, 1.38, 0)
        const door = new THREE.Mesh(pressureDoorGeom, mats.steelBridgeMat)
        door.position.set(-side * 0.18, 1.18, 0)
        const exitSign = new THREE.Mesh(exitSignGeom, mats.subseaExitGreenMat)
        exitSign.position.set(-side * 0.28, 2.54, 0)
        const barA = new THREE.Mesh(exitPillarGeom, mats.subseaExitGreenMat)
        barA.position.set(-side * 0.28, 1.24, -0.94)
        const barB = new THREE.Mesh(exitPillarGeom, mats.subseaExitGreenMat)
        barB.position.set(-side * 0.28, 1.24, 0.94)
        const sill = new THREE.Mesh(exitSillGeom, mats.subseaExitGreenMat)
        sill.position.set(-side * 0.34, 0.08, 0)

        alc.add(frame, door, exitSign, barA, barB, sill)
        g.add(alc)
      }
    }
  }

  // Monumental Reinforced Concrete Coastal Dive Portals with Flared Retaining Walls & Green Portal Beacons
  for (let i = 0; i < rows - 1; i++) {
    const smpA = samples[i]
    const smpB = samples[i + 1]
    const entering = smpA.tunnelFactor < 0.45 && smpB.tunnelFactor >= 0.45
    const exiting = smpA.tunnelFactor >= 0.45 && smpB.tunnelFactor < 0.45
    if (!entering && !exiting) continue

    const portalSmp = entering ? smpB : smpA
    tmpFwd.set(portalSmp.tangent.x, 0, portalSmp.tangent.z).normalize()
    // Orient portal local +Z outward toward the open coastal approach!
    if (entering) tmpFwd.negate()
    tmpLeft.crossVectors(up, tmpFwd).normalize()
    basis.makeBasis(tmpLeft, up, tmpFwd)
    const half = halfSpacing(portalSmp.s)
    const portalCenter = portalSmp.pos.clone().addScaledVector(portalSmp.flatRight, half)

    const portalGroup = new THREE.Group()
    portalGroup.position.copy(portalCenter)
    portalGroup.scale.x = radiusAt(half) / boreRadius
    portalGroup.quaternion.setFromRotationMatrix(basis)

    // True arched reinforced-concrete coastal portal headwall (zero bore occlusion,
    // widened & skirted 7.5 m below grade so outer corners & wingwalls stay strictly buried).
    const hwHalfW = 16.4
    const hwTopY = 9.75
    const hwBotY = -7.5
    const archR = 5.88
    const headShape = new THREE.Shape()
    headShape.moveTo(-hwHalfW, hwBotY)
    headShape.lineTo(-archR, hwBotY)
    headShape.lineTo(-archR, boreCenterY)
    headShape.absarc(0, boreCenterY, archR, Math.PI, 0, true)
    headShape.lineTo(archR, hwBotY)
    headShape.lineTo(hwHalfW, hwBotY)
    headShape.lineTo(hwHalfW, hwTopY)
    headShape.lineTo(-hwHalfW, hwTopY)
    headShape.closePath()

    const headwallGeom = trackGeom(
      new THREE.ExtrudeGeometry(headShape, {
        depth: 3.6,
        bevelEnabled: false,
        curveSegments: 20
      })
    )
    headwallGeom.translate(0, 0, -1.8)
    const headwall = new THREE.Mesh(headwallGeom, mats.subseaPortalMat)
    headwall.castShadow = false
    headwall.receiveShadow = true
    portalGroup.add(headwall)

    // Stepped concrete arch collar rib (voussoir reveal) framing the tunnel mouth
    const collarShape = new THREE.Shape()
    collarShape.absarc(0, boreCenterY, archR + 0.62, Math.PI, 0, true)
    collarShape.lineTo(archR + 0.62, -1.2)
    collarShape.lineTo(archR - 0.02, -1.2)
    collarShape.lineTo(archR - 0.02, boreCenterY)
    collarShape.absarc(0, boreCenterY, archR - 0.02, 0, Math.PI, false)
    collarShape.lineTo(-(archR - 0.02), -1.2)
    collarShape.lineTo(-(archR + 0.62), -1.2)
    collarShape.closePath()
    const collarGeom = trackGeom(new THREE.ExtrudeGeometry(collarShape, { depth: 0.42, bevelEnabled: false, curveSegments: 20 }))
    const collar = new THREE.Mesh(collarGeom, mats.subseaPortalMat)
    collar.position.set(0, 0, 1.72)
    portalGroup.add(collar)

    // Solid concrete portal-throat floor apron closing the punched Ring 0 portal row
    // beside both ballast shoulders so sky/water never shows through the mouth footings.
    const apronGeom = trackGeom(new THREE.BoxGeometry(hwHalfW * 2, 1.4, 16.0))
    const apron = new THREE.Mesh(apronGeom, mats.subseaPortalMat)
    apron.position.set(0, -1.22, 4.5)
    apron.receiveShadow = true
    portalGroup.add(apron)

    // Multi-tiered beveled concrete coping cornice + drip edge + frost-dusted top cap
    const capLowerGeom = trackGeom(new THREE.BoxGeometry(hwHalfW * 2 + 0.6, 0.34, 4.1))
    const capLower = new THREE.Mesh(capLowerGeom, mats.subseaPortalMat)
    capLower.position.set(0, hwTopY + 0.16, 0.12)
    const capUpperGeom = trackGeom(new THREE.BoxGeometry(hwHalfW * 2 + 1.15, 0.44, 4.55))
    const capUpper = new THREE.Mesh(capUpperGeom, mats.subseaPortalMat)
    capUpper.position.set(0, hwTopY + 0.52, 0.18)
    const capTopGeom = trackGeom(new THREE.BoxGeometry(hwHalfW * 2 + 0.4, 0.18, 3.85))
    const capTop = new THREE.Mesh(capTopGeom, mats.snowCapMat)
    capTop.position.set(0, hwTopY + 0.80, 0.12)
    portalGroup.add(capLower, capUpper, capTop)

    // Recessed brushed-steel portal nameplate / elevation plaque & hooded dark-steel beacon housings
    const plaqueBackGeom = trackGeom(new THREE.BoxGeometry(5.8, 1.05, 0.22))
    const plaqueBack = new THREE.Mesh(plaqueBackGeom, mats.steelBridgeMat)
    plaqueBack.position.set(0, 8.78, 1.88)
    const plaquePlateGeom = trackGeom(new THREE.BoxGeometry(5.2, 0.72, 0.08))
    const plaquePlate = new THREE.Mesh(plaquePlateGeom, mats.concreteMat)
    plaquePlate.position.set(0, 8.78, 2.00)
    const plaqueTrimGeom = trackGeom(new THREE.BoxGeometry(4.5, 0.10, 0.08))
    const plaqueTrimTop = new THREE.Mesh(plaqueTrimGeom, mats.steelBridgeMat)
    plaqueTrimTop.position.set(0, 8.92, 2.05)
    const plaqueTrimBot = new THREE.Mesh(plaqueTrimGeom, mats.steelBridgeMat)
    plaqueTrimBot.position.set(0, 8.64, 2.05)
    portalGroup.add(plaqueBack, plaquePlate, plaqueTrimTop, plaqueTrimBot)

    // Hooded steel fixture frames & visors for the two green portal entry beacons (no bare floating squares)
    const housingGeom = trackGeom(new THREE.BoxGeometry(0.76, 0.76, 0.34))
    const visorGeom = trackGeom(new THREE.BoxGeometry(0.80, 0.10, 0.46))
    const beaconGeom = trackGeom(new THREE.BoxGeometry(0.42, 0.42, 0.12))
    for (const bx of [-3.9, 3.9]) {
      const hsg = new THREE.Mesh(housingGeom, mats.steelBridgeMat)
      hsg.position.set(bx, 8.78, 1.88)
      const visor = new THREE.Mesh(visorGeom, mats.steelBridgeMat)
      visor.position.set(bx, 9.15, 2.08)
      const bcn = new THREE.Mesh(beaconGeom, mats.subseaExitGreenMat)
      bcn.position.set(bx, 8.78, 2.03)
      portalGroup.add(hsg, visor, bcn)
    }

    // Rigid overhead catenary portal suspension bracket transitioning open-line wires into the tunnel bore
    const catBeamGeom = trackGeom(new THREE.BoxGeometry(archR * 1.82, 0.22, 0.26))
    const catBeam = new THREE.Mesh(catBeamGeom, mats.steelBridgeMat)
    catBeam.position.set(0, 6.95, 1.98)
    portalGroup.add(catBeam)
    const catDropGeom = trackGeom(new THREE.BoxGeometry(0.14, 1.35, 0.16))
    const catShoeGeom = trackGeom(new THREE.BoxGeometry(0.48, 0.16, 1.9))
    for (const cx of [-half, half]) {
      const drop = new THREE.Mesh(catDropGeom, mats.steelBridgeMat)
      drop.position.set(cx, 6.28, 1.98)
      const shoe = new THREE.Mesh(catShoeGeom, mats.steelBridgeMat)
      shoe.position.set(cx, 5.66, 1.55)
      portalGroup.add(drop, shoe)
    }

    // Trackside concrete signal equipment pad & continuous precast concrete cable trough along the cut approach
    const sigPadGeom = trackGeom(new THREE.BoxGeometry(3.2, 0.55, 4.4))
    const sigPad = new THREE.Mesh(sigPadGeom, mats.subseaPortalMat)
    sigPad.position.set(-(archR + 1.8), -0.35, 18.0)
    const troughGeom = trackGeom(new THREE.BoxGeometry(0.62, 0.34, 34.0))
    const troughLidGeom = trackGeom(new THREE.BoxGeometry(0.68, 0.08, 34.0))
    for (const side of [-1, 1]) {
      const tr = new THREE.Mesh(troughGeom, mats.subseaPortalMat)
      tr.position.set(side * (archR - 0.55), -0.38, 18.5)
      const lid = new THREE.Mesh(troughLidGeom, mats.concreteMat)
      lid.position.set(side * (archR - 0.55), -0.19, 18.5)
      portalGroup.add(tr, lid)
    }
    portalGroup.add(sigPad)

    // Continuous flared weathered marine-concrete retaining wing walls extending 22 m outward
    // and buried 7.5 m below track grade so both toes embed cleanly into the cut floor with zero overhang.
    const wingShape = new THREE.Shape()
    wingShape.moveTo(-1.8, -7.5)
    wingShape.lineTo(22.0, -7.5)
    wingShape.lineTo(22.0, 0.25)
    wingShape.lineTo(11.5, 4.4)
    wingShape.lineTo(-1.8, hwTopY)
    wingShape.closePath()
    const wingThick = 2.15
    for (const side of [-1, 1]) {
      const wingGeom = trackGeom(new THREE.ExtrudeGeometry(wingShape, { depth: wingThick, bevelEnabled: false }))
      wingGeom.rotateY(-Math.PI / 2)
      wingGeom.translate(side > 0 ? wingThick : 0, 0, 0)
      const wing = new THREE.Mesh(wingGeom, mats.subseaPortalMat)
      wing.position.set(side * (archR + 0.35), 0, 0)
      wing.rotation.y = side * 0.14
      wing.receiveShadow = true
      portalGroup.add(wing)
      // Stepped concrete coping cap following the sloped wing crest
      const capLen = 14.8
      const wingCapGeom = trackGeom(new THREE.BoxGeometry(wingThick + 0.32, 0.30, capLen))
      const wingCap = new THREE.Mesh(wingCapGeom, mats.subseaPortalMat)
      wingCap.position.set(side * (archR + 0.35 + wingThick * 0.5 + 0.85), (hwTopY + 4.4) * 0.5 + 0.10, 4.8)
      wingCap.rotation.order = 'YXZ'
      wingCap.rotation.y = side * 0.14
      wingCap.rotation.x = Math.atan2(hwTopY - 4.4, 13.3)
      portalGroup.add(wingCap)
    }

    // Grounded low angular fractured granite talus skirts lining both cut-slope toes along the wingwalls
    // (strictly embedded at y = -0.55..+1.35 m so zero rocks ever perch or float on upper ridges).
    const makeRock = (seed: number) => {
      const geo = new THREE.IcosahedronGeometry(1.0, 1)
      const pos = geo.getAttribute('position') as THREE.BufferAttribute
      for (let vi = 0; vi < pos.count; vi++) {
        const vx = pos.getX(vi), vy = pos.getY(vi), vz = pos.getZ(vi)
        const n = Math.sin(vx * 3.9 + vy * 2.7 + seed * 9.7) * Math.cos(vz * 4.3 - vx * 2.1 + seed * 5.3)
        const s = 0.78 + 0.34 * (n * 0.5 + 0.5)
        pos.setXYZ(vi, vx * s, vy * s * (vy > 0.25 ? 0.65 : 0.96), vz * s)
      }
      geo.computeVertexNormals()
      return trackGeom(geo)
    }
    const talusGeos = [makeRock(1.3), makeRock(3.1), makeRock(5.7)]
    const pHash = (k: number) => {
      const v = Math.sin(k * 91.7 + 13.3) * 43758.5453
      return v - Math.floor(v)
    }
    for (const side of [-1, 1]) {
      for (let k = 0; k < 26; k++) {
        const h1 = pHash(k * 23 + side * 7 + 41)
        const h2 = pHash(k * 37 + side * 13 + 73)
        const h3 = pHash(k * 53 + side * 19 + 19)
        const zOff = 4.5 + k * 1.65 + (h1 - 0.5) * 1.1
        const wingLat = archR + 2.35 + zOff * 0.145
        const row = k % 3
        const xOff = side * (wingLat + row * 1.8 + h2 * 1.4)
        const yOff = -0.45 + row * 0.65 + h3 * 0.45
        const rad = 0.78 + h1 * 1.05 + row * 0.32
        const rock = new THREE.Mesh(talusGeos[(k + (side > 0 ? 2 : 0)) % talusGeos.length], mats.graniteRiprapMat)
        rock.position.set(xOff, yOff, zOff)
        rock.scale.set(rad * (1.0 + h2 * 0.35), rad * (0.48 + h3 * 0.26), rad * (0.95 + h1 * 0.38))
        rock.rotation.set((h1 - 0.5) * 0.35, h2 * Math.PI * 2, (h3 - 0.5) * 0.35)
        rock.receiveShadow = true
        portalGroup.add(rock)
      }
    }

    g.add(portalGroup)
  }

  // Angular split-granite breakwater riprap boulders along Hudson Strait's emergent subsea mole flanks
  // and waterline (merged into 1 graniteRiprapMat draw call per 60 m chunk, zero floating boulders).
  if (samples.length > 0 && legLineAt(samples[0].s, 0)?.line.id === 'quaqtaq-portal-kimmirut') {
    const seaY = legWaterY(samples[0].s)
    if (Number.isFinite(seaY)) {
      const makeBoulder = (seed: number): THREE.BufferGeometry => {
        const geo = new THREE.IcosahedronGeometry(1.0, 1).toNonIndexed()
        const pos = geo.getAttribute('position') as THREE.BufferAttribute
        for (let vi = 0; vi < pos.count; vi++) {
          const vx = pos.getX(vi)
          const vy = pos.getY(vi)
          const vz = pos.getZ(vi)
          const n1 = Math.sin(vx * 3.7 + vy * 2.9 + seed * 11.3) * Math.cos(vz * 4.1 - vx * 2.3 + seed * 5.7)
          const n2 = Math.sin(vz * 6.3 + vy * 5.1 + seed * 19.1) * 0.5
          const sScale = 0.80 + 0.30 * (n1 * 0.65 + n2 * 0.35 + 0.5)
          const flatY = vy > 0.3 ? 0.82 : 0.94
          pos.setXYZ(vi, vx * sScale, vy * sScale * flatY, vz * sScale)
        }
        geo.computeVertexNormals()
        return trackGeom(geo)
      }
      const boulders = [makeBoulder(1.1), makeBoulder(2.7), makeBoulder(4.3)]
      const hash = (a: number, b: number) => {
        const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
        return v - Math.floor(v)
      }
      const { leg: hudsonLeg } = getLegAtDistance(samples[0].s)
      const tRange = hudsonLeg.tunnelRangeInLeg
      for (let i = 0; i < rows; i++) {
        const smp = samples[i]
        if (smp.tunnelFactor < 0.85) continue
        if (tRange) {
          const localS = smp.s - hudsonLeg.startS
          // Keep riprap strictly out on the narrow emergent breakwater mole past the wide portal island headwalls.
          if (localS < tRange[0] + 72 || localS > tRange[1] - 72) continue
        }
        const moleTop = smp.pos.y + 9.4
        if (moleTop <= seaY - 0.6) continue
        const sKey = Math.round(smp.s * 0.5)
        for (const side of [-1, 1] as const) {
          // Interlocking quarry-granite armour revetment: low embedded stones on shoulder, dense coarse
          // granite boulders packed along the lower revetment slope and waterline wave-splash toe.
          const bands = [
            [11.0, 16.0, 0.95, 1.55],
            [15.5, 21.0, 1.25, 1.95],
            [20.0, 26.0, 1.45, 2.25],
            [24.5, 30.5, 1.55, 2.45],
            [28.5, 34.0, 1.60, 2.55],
            [31.5, 37.5, 1.45, 2.35]
          ] as const
          for (let b = 0; b < bands.length; b++) {
            const h1 = hash(sKey * 13 + b * 7 + side * 3, 17.3)
            const h2 = hash(sKey * 19 + b * 11 + side * 5, 43.1)
            const h3 = hash(sKey * 29 + b * 17 + side * 9, 89.7)
            const [latMin, latMax, rMin, rMax] = bands[b]
            const latC = latMin + h1 * (latMax - latMin)
            const lateralM = 2.1 + side * latC
            const alongJitter = (h2 - 0.5) * 2.8
            const lx = smp.pos.x + smp.flatRight.x * lateralM + smp.tangent.x * alongJitter
            const lz = smp.pos.z + smp.flatRight.z * lateralM + smp.tangent.z * alongJitter
            const wx = smp.worldPos.x + smp.flatRight.x * lateralM + smp.tangent.x * alongJitter
            const wz = smp.worldPos.z + smp.flatRight.z * lateralM + smp.tangent.z * alongJitter
            const wy = hudsonMoleHeight(smp.pos.y, lateralM, wx, wz)
            if (wy < seaY - 0.85 || wy > moleTop - 0.55) continue
            const rad = rMin + h3 * (rMax - rMin)
            const ry = rad * (0.40 + h1 * 0.22)
            const rock = new THREE.Mesh(boulders[(Math.abs(sKey) + b + (side > 0 ? 1 : 0)) % boulders.length], mats.graniteRiprapMat)
            rock.position.set(lx, wy - ry * 0.52, lz)
            rock.rotation.set((h1 - 0.5) * 0.35, h2 * Math.PI * 2, (h3 - 0.5) * 0.35)
            rock.scale.set(rad * (0.95 + h2 * 0.34), ry, rad * (0.90 + h1 * 0.38))
            rock.receiveShadow = true
            g.add(rock)
          }
        }
      }
    }
  }

  mergeStaticMeshesByMaterial(g)
  for (const geom of tempGeoms) geom.dispose()
  return g
}

/**
 * Alpine Timber Snow-Shed Gallery (merged by material for 3 draw calls per segment).
 */
export function buildSnowShedSegment(
  samples: SplineSample[],
  mats: StructureSharedMaterials
): THREE.Group {
  const g = new THREE.Group()
  g.name = 'AlpineSnowShed'

  const up = new THREE.Vector3(0, 1, 0)
  const tmpFwd = new THREE.Vector3()
  const tmpLeft = new THREE.Vector3()
  const basis = new THREE.Matrix4()

  const colGeom = new THREE.BoxGeometry(0.36, 6.4, 0.36)
  const roofGeom = new THREE.BoxGeometry(11.6, 0.42, 5.4)
  const snowGeom = new THREE.BoxGeometry(11.4, 0.48, 5.4)
  const backWallGeom = new THREE.BoxGeometry(0.48, 6.4, 5.4)

  for (let i = 0; i < samples.length - 1; i++) {
    const a = samples[i]
    const b = samples[i + 1]
    if (a.snowShedFactor < 0.35) continue
    const mid = a.pos.clone().add(b.pos).multiplyScalar(0.5)
    tmpFwd.subVectors(b.pos, a.pos).setY(0).normalize()
    tmpLeft.crossVectors(up, tmpFwd).normalize()
    basis.makeBasis(tmpLeft, up, tmpFwd)
    mid.addScaledVector(tmpLeft, -DOUBLE_TRACK_CENTER_LAT_M)

    const bay = new THREE.Group()
    bay.position.copy(mid)
    bay.quaternion.setFromRotationMatrix(basis)

    const wall = new THREE.Mesh(backWallGeom, mats.stoneMat)
    wall.position.set(-5.4, 2.9, 0)
    const col = new THREE.Mesh(colGeom, mats.timberMat)
    col.position.set(5.3, 3.0, -2.2)
    col.castShadow = false
    const roof = new THREE.Mesh(roofGeom, mats.timberMat)
    roof.position.set(0, 6.2, 0)
    roof.rotation.z = -0.15
    roof.castShadow = false
    const snowTop = new THREE.Mesh(snowGeom, mats.snowCapMat)
    snowTop.position.set(0, 6.58, 0)
    snowTop.rotation.z = -0.15
    bay.add(wall, col, roof, snowTop)
    g.add(bay)
  }

  mergeStaticMeshesByMaterial(g)
  colGeom.dispose()
  roofGeom.dispose()
  snowGeom.dispose()
  backWallGeom.dispose()
  return g
}

/**
 * Build a contoured, terrain-hugging Nordic country lane mesh extending cleanly out on BOTH sides
 * of the railway crossing (`-62m .. +62m`) with feathered snow-dusted gravel shoulders, recessed
 * tire ruts, and zero floating slab edges!
 */
function buildContouredCountryLane(
  smp: SplineSample,
  carLocalX: number,
  carLocalZ: number
): THREE.BufferGeometry {
  // Dense lateral samples near the crossing, extending seamlessly 62m into both snowy flanks
  const xSamples = [
    -62, -52, -42, -33, -25, -19, -14, -10.5, -7.5, -5.2, -3.4, -1.8, 0,
    1.8, 3.4, 5.2, 7.5, 10.5, 14, 19, 25, 33, 42, 52, 62
  ]
  // Cross-section across lane width: outer feathered snow skirts (+/-4.6m), gravel shoulders (+/-3.2m), travel lanes
  const zProfile: [number, number][] = [
    [-4.6, -0.16],
    [-3.3, 0.01],
    [-2.2, 0.06],
    [-1.1, 0.075],
    [0.0, 0.085],
    [1.1, 0.075],
    [2.2, 0.06],
    [3.3, 0.01],
    [4.6, -0.16]
  ]

  const rows = xSamples.length
  const cols = zProfile.length
  const positions = new Float32Array(rows * cols * 3)
  const uvs = new Float32Array(rows * cols * 2)
  const indices: number[] = []

  let pIdx = 0
  let uvIdx = 0
  for (let r = 0; r < rows; r++) {
    const lx = xSamples[r]
    const absX = Math.abs(lx)
    // Smoothly feather far road ends into terrain so no crisp edge is ever visible!
    const endSink = absX > 44 ? ((absX - 44) / 18) * 0.22 : 0
    // Keep double-track clearance flush beneath timber crossing deck (lx in [-6.4 .. +2.4])
    const distFromTrackCenter = Math.abs(lx + DOUBLE_TRACK_CENTER_LAT_M)
    const trackFlatten = 1.0 - Math.min(1.0, Math.max(0.0, (distFromTrackCenter - 4.4) / 2.8))

    for (let c = 0; c < cols; c++) {
      const [lz, crownDy] = zProfile[c]
      const terrainY =
        sampleTerrainMeshSurfaceHeight(
          smp.s + lz,
          -lx,
          smp.elevation,
          smp.viaductFactor,
          smp.stationFactor,
          smp.fjordWeight,
          smp.tunnelFactor,
          smp.frozenLake
        ) - smp.elevation

      // Under the tracks keep level at -0.11m; outside tracks hug terrain contours cleanly!
      const baseY = terrainY * (1.0 - trackFlatten) + -0.11 * trackFlatten
      const y = baseY + crownDy * (1.0 - trackFlatten * 0.85) - endSink

      positions[pIdx++] = lx
      positions[pIdx++] = y
      positions[pIdx++] = lz

      // uv.x encodes localX normalized [0..1] along -62..+62; uv.y encodes across lane [0..1]
      uvs[uvIdx++] = (lx + 62) / 124
      uvs[uvIdx++] = (lz + 4.6) / 9.2
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const i0 = r * cols + c
      const i1 = i0 + 1
      const i2 = i0 + cols
      const i3 = i2 + 1
      indices.push(i0, i2, i1, i1, i2, i3)
    }
  }

  const geom = new THREE.BufferGeometry()
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geom.setIndex(indices)
  geom.computeVertexNormals()
  void carLocalX
  void carLocalZ
  return geom
}

/**
 * Animated Railway Level Crossing using sculpted Blender `level-crossing.glb` & Vintage Nordic Country Car
 * (`nordic-car.glb`) parked behind the lowered striped crossing gate on a terrain-hugging snow-dusted lane
 * lined with red-tipped Nordic snow-stakes!
 */
export function buildLevelCrossing(
  smp: SplineSample,
  mats: StructureSharedMaterials,
  assets?: AssetRegistry | null
): { group: THREE.Group; animated: AnimatedCrossing } {
  const g = new THREE.Group()
  g.name = 'RailwayLevelCrossing'

  const up = new THREE.Vector3(0, 1, 0)
  const fwdFlat = new THREE.Vector3(smp.tangent.x, 0, smp.tangent.z).normalize()
  const leftFlat = new THREE.Vector3().crossVectors(up, fwdFlat).normalize()
  const basis = new THREE.Matrix4().makeBasis(leftFlat, up, fwdFlat)
  g.position.copy(smp.pos)
  g.quaternion.setFromRotationMatrix(basis)

  // Parked Vintage Nordic Station Wagon sits politely behind the foreground (+X) lowered gate!
  const carLocalX = 10.6
  const carLocalZ = 1.35

  // 1. Contoured terrain-hugging winter country lane with feathered snow-dusted gravel shoulders,
  //    recessed dark tire ruts, and analytical warm headlight illumination spilling onto the snow!
  const laneUv = uv()
  const laneDistCenter = abs(laneUv.y.sub(0.5)).mul(2.0) // 0 at center, 1 at +/-4.6m skirt
  const laneEndMask = smoothstep(float(0.74), float(0.96), abs(laneUv.x.sub(0.5)).mul(2.0))
  const roadNoiseA = tslFbm3(worldXZ().mul(0.28))
  const roadNoiseB = tslFbm3(worldXZ().mul(1.15))

  // Two-lane packed winter tire ruts (left & right wheel pairs)
  const rutRightLane = abs(abs(laneUv.y.sub(0.65)).sub(0.068))
  const rutLeftLane = abs(abs(laneUv.y.sub(0.35)).sub(0.068))
  const rutMask = float(1.0)
    .sub(smoothstep(float(0.015), float(0.065), rutRightLane.min(rutLeftLane)))
    .mul(float(1.0).sub(smoothstep(float(0.55), float(0.78), laneDistCenter)))

  const gravelCol = mix(color('#3d444d'), color('#5b646f'), roadNoiseB.mul(0.7).add(roadNoiseA.mul(0.3)))
  const rutCol = mix(color('#262c34'), color('#363e47'), roadNoiseB)
  const roadCore = mix(gravelCol, rutCol, rutMask.mul(0.78))

  // Feathered snow-dusted gravel shoulders & wind-blown snowdrifts blending seamlessly into snowfield,
  // while keeping the central packed winter wheel-rut track cleanly legible!
  const snowCoverFac = float(smp.snowCover)
  const shoulderSnow = smoothstep(
    float(0.54),
    float(0.90),
    laneDistCenter.add(roadNoiseA.mul(0.24).sub(0.08))
  )
  const centerDusting = smoothstep(float(0.52), float(0.84), roadNoiseA)
    .mul(float(1.0).sub(rutMask.mul(0.92)))
    .mul(0.32)
  const totalSnowBlend = shoulderSnow.max(centerDusting).max(laneEndMask).mul(snowCoverFac).clamp(0.0, 1.0)
  const laneSnowCol = mix(color('#c6d6e6'), color('#e7f0f9'), roadNoiseB.mul(0.5).add(0.5))

  const roadMat = new THREE.MeshStandardNodeMaterial({
    roughness: 0.88,
    metalness: 0.03
  })
  roadMat.userData.chunkOwned = true
  roadMat.colorNode = mix(roadCore, laneSnowCol, totalSnowBlend)
  roadMat.roughnessNode = mix(float(0.86), float(0.36), rutMask.mul(0.85))

  // Analytical warm car headlight pool cast forward onto the snowy country lane ahead of the parked car!
  // Car nose sits at localX = carLocalX - 2.25 = +8.35 -> uv.x = (8.35 + 62) / 124 = 0.5673
  // Beams reach toward the gate at localX = +3.2 -> uv.x = 0.5258, centered on localZ = +1.35 -> uv.y = 0.647
  const hlDeltaX = float((carLocalX - 2.15 + 62) / 124).sub(laneUv.x)
  const hlForwardMask = smoothstep(float(-0.004), float(0.012), hlDeltaX).mul(
    float(1.0).sub(smoothstep(float(0.025), float(0.072), hlDeltaX))
  )
  const hlSpread = float(0.085).add(hlDeltaX.max(float(0.0)).mul(1.65))
  const hlLatDist = abs(laneUv.y.sub((carLocalZ + 4.6) / 9.2)).div(hlSpread)
  const hlPool = hlForwardMask.mul(float(1.0).sub(smoothstep(float(0.18), float(1.0), hlLatDist)))
  roadMat.emissiveNode = color('#ffd282').mul(hlPool.mul(0.58))

  const road = new THREE.Mesh(buildContouredCountryLane(smp, carLocalX, carLocalZ), roadMat)
  road.name = 'ContouredCountryLane'
  road.receiveShadow = true
  road.castShadow = false
  g.add(road)

  // Static crossing group merged cleanly by material so stakes + deck + gate housings + car stay ultra-low draw calls!
  const staticCrossing = new THREE.Group()
  staticCrossing.name = 'CrossingStaticMerged'
  g.add(staticCrossing)

  const deck = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.08, 6.4), mats.timberMat)
  deck.position.set(-DOUBLE_TRACK_CENTER_LAT_M, -0.05, 0)
  deck.receiveShadow = true
  staticCrossing.add(deck)

  // 2. Wooden red-tipped Nordic road snow-stakes (brøytestikker) lining both gravel shoulders!
  const stakeShaftGeom = new THREE.CylinderGeometry(0.036, 0.044, 1.34, 6)
  const stakeTipGeom = new THREE.CylinderGeometry(0.040, 0.040, 0.42, 6)
  const stakeCollarGeom = new THREE.CylinderGeometry(0.044, 0.044, 0.11, 6)
  const stakeXs = [-44, -34, -24, -15, -11.5, 8.5, 16.5, 25, 34, 44]
  for (const sx of stakeXs) {
    for (const szSign of [-1, 1]) {
      const sz = szSign * 3.45
      const sy =
        sampleTerrainMeshSurfaceHeight(
          smp.s + sz,
          -sx,
          smp.elevation,
          smp.viaductFactor,
          smp.stationFactor,
          smp.fjordWeight,
          smp.tunnelFactor,
          smp.frozenLake
        ) - smp.elevation
      const shaft = new THREE.Mesh(stakeShaftGeom, mats.timberMat)
      shaft.position.set(sx, sy + 0.54, sz)
      const tip = new THREE.Mesh(stakeTipGeom, mats.redPaintMat)
      tip.position.set(sx, sy + 1.32, sz)
      const collar = new THREE.Mesh(stakeCollarGeom, mats.whitePaintMat)
      collar.position.set(sx, sy + 1.15, sz)
      staticCrossing.add(shaft, tip, collar)
    }
  }

  // 3. Sculpted Blender Vintage Nordic Country Car (`nordic-car.glb`) waiting politely behind lowered gate!
  if (assets && assets.hasModel('nordic-car')) {
    const carYCenter =
      sampleTerrainMeshSurfaceHeight(
        smp.s + carLocalZ,
        -carLocalX,
        smp.elevation,
        smp.viaductFactor,
        smp.stationFactor,
        smp.fjordWeight,
        smp.tunnelFactor,
        smp.frozenLake
      ) - smp.elevation
    const carYFront =
      sampleTerrainMeshSurfaceHeight(
        smp.s + carLocalZ,
        -(carLocalX - 1.8),
        smp.elevation,
        smp.viaductFactor,
        smp.stationFactor,
        smp.fjordWeight,
        smp.tunnelFactor,
        smp.frozenLake
      ) - smp.elevation
    const carYRear =
      sampleTerrainMeshSurfaceHeight(
        smp.s + carLocalZ,
        -(carLocalX + 1.8),
        smp.elevation,
        smp.viaductFactor,
        smp.stationFactor,
        smp.fjordWeight,
        smp.tunnelFactor,
        smp.frozenLake
      ) - smp.elevation
    const roadPitch = Math.atan2(carYFront - carYRear, 3.6)

    const carAnchor = new THREE.Group()
    carAnchor.name = 'WaitingNordicCar'
    carAnchor.position.set(carLocalX, carYCenter + 0.06, carLocalZ)
    carAnchor.rotation.set(0, -Math.PI * 0.5, 0)
    carAnchor.rotateX(-roadPitch)
    g.add(carAnchor)

    const carGlb = assets.cloneModel('nordic-car', { cloneMaterials: false })
    bindWorldGlbMaterials(carGlb, mats, { hideSnow: smp.snowCover < 0.35, castShadow: false })
    consolidateUntexturedStaticMeshes(carGlb)
    mergeStaticMeshesByMaterial(carGlb)
    carGlb.position.copy(carAnchor.position)
    carGlb.quaternion.copy(carAnchor.quaternion)
    staticCrossing.add(carGlb)

    // Twin soft volumetric warm car headlight cones illuminating the snow behind the crossing gate!
    const hlConeGeom = new THREE.CylinderGeometry(0.11, 1.35, 6.4, 12, 1, true)
    hlConeGeom.translate(0, -3.2, 0)
    hlConeGeom.rotateX(-Math.PI * 0.5)
    for (const sideX of [-0.60, 0.60]) {
      const cone = new THREE.Mesh(hlConeGeom, mats.beaconConeMat)
      cone.position.set(sideX, 0.68, 2.26)
      cone.rotation.x = 0.09
      carAnchor.add(cone)
    }
    mergeStaticMeshesByMaterial(carAnchor)
    hlConeGeom.dispose()
  }

  const lampA = new THREE.MeshStandardNodeMaterial({
    color: '#6b1414',
    emissive: '#ff2820',
    emissiveIntensity: 3.6,
    roughness: 0.2
  })
  lampA.userData.chunkOwned = true
  const lampB = new THREE.MeshStandardNodeMaterial({
    color: '#6b1414',
    emissive: '#ff2820',
    emissiveIntensity: 0.1,
    roughness: 0.2
  })
  lampB.userData.chunkOwned = true

  const buildGateAssembly = (sideSign: 1 | -1): THREE.Object3D => {
    const holder = new THREE.Group()
    const gateX = -DOUBLE_TRACK_CENTER_LAT_M + sideSign * 6.4
    holder.position.set(gateX, 0, sideSign * 3.6)
    if (sideSign < 0) holder.rotation.y = Math.PI

    if (assets && assets.hasModel('level-crossing')) {
      const glb = assets.cloneModel('level-crossing', { cloneMaterials: false })
      bindWorldGlbMaterials(glb, mats, { lampA, lampB, castShadow: false })
      const gateNode = glb.getObjectByName('gate_boom') ?? null
      if (gateNode) {
        consolidateUntexturedStaticMeshes(gateNode)
        mergeStaticMeshesByMaterial(gateNode)
        // Reparent animated boom into holder directly so static mast can be merged across both gates!
        holder.add(gateNode)
      }
      glb.position.copy(holder.position)
      glb.quaternion.copy(holder.quaternion)
      staticCrossing.add(glb)
      g.add(holder)
      return gateNode ?? holder
    }

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 4.1, 8), mats.steelBridgeMat)
    mast.position.set(gateX, 2.0, sideSign * 3.6)
    staticCrossing.add(mast)
    const pivot = new THREE.Group()
    pivot.position.set(0, 1.05, 0)
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 5.1), mats.redPaintMat)
    arm.position.z = -2.55
    pivot.add(arm)
    holder.add(pivot)
    g.add(holder)
    return pivot
  }

  const gateL = buildGateAssembly(1)
  const gateR = buildGateAssembly(-1)

  // Consolidate & merge ALL static crossing assemblies (both gate posts, stakes, timber deck & parked car!)
  consolidateUntexturedStaticMeshes(staticCrossing, {
    preserveMaterials: new Set([lampA, lampB, mats.timberMat, mats.stoneMat, mats.snowCapMat])
  })
  mergeStaticMeshesByMaterial(staticCrossing)
  stakeShaftGeom.dispose()
  stakeTipGeom.dispose()
  stakeCollarGeom.dispose()

  return {
    group: g,
    animated: { s: smp.s, gateL, gateR, lampA, lampB }
  }
}

/**
 * Iconic Regional Biome Landmarks built from Wave 2 Blender GLBs (`lighthouse.glb`, `boathouse.glb`,
 * `observatory.glb`, `chalet-a.glb`, `chalet-b.glb`) with Contact AO footprint tags!
 */
export function buildBiomeLandmark(
  kind: 'lighthouse' | 'boathouse' | 'farmhouse' | 'observatory' | 'lantern-hamlet',
  smp: SplineSample,
  lateralM: number,
  mats: StructureSharedMaterials,
  assets?: AssetRegistry | null
): { group: THREE.Group; beacon?: AnimatedBeacon } {
  const groundY = sampleCorridorTerrainHeight(
    smp.s,
    lateralM,
    smp.elevation,
    smp.viaductFactor,
    smp.stationFactor,
    smp.fjordWeight,
    smp.tunnelFactor,
    smp.frozenLake
  )
  const g = new THREE.Group()
  g.position.set(
    smp.pos.x + smp.flatRight.x * lateralM,
    groundY,
    smp.pos.z + smp.flatRight.z * lateralM
  )

  const mountGlb = (
    key: ModelKey,
    opts?: {
      wallMat?: THREE.MeshStandardNodeMaterial
      hideSnow?: boolean
      aoWidth?: number
      aoDepth?: number
      castShadow?: boolean
    }
  ): THREE.Group | null => {
    if (!assets || !assets.hasModel(key)) return null
    const glb = assets.cloneModel(key, { cloneMaterials: false })
    bindWorldGlbMaterials(glb, mats, {
      wallMat: opts?.wallMat,
      hideSnow: opts?.hideSnow,
      castShadow: opts?.castShadow ?? true
    })
    consolidateUntexturedStaticMeshes(glb)
    mergeStaticMeshesByMaterial(glb)
    return glb
  }

  if (kind === 'lighthouse') {
    g.name = 'FjordHeadlandLighthouse'
    const lh = mountGlb('lighthouse', { aoWidth: 10.5, aoDepth: 10.5, castShadow: false })
    if (lh) {
      g.add(lh)
    } else {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.2, 18.0, 12), mats.whitePaintMat)
      base.position.y = 9.0
      g.add(base)
    }

    // Slowly rotating twin volumetric lighthouse beams emerging from the Fresnel lantern room (y = 20.6m)!
    const rotor = new THREE.Group()
    rotor.name = 'LighthouseBeamRotor'
    rotor.position.y = 20.6
    const beamLen = 48
    const coneGeom = new THREE.CylinderGeometry(0.35, 5.4, beamLen, 14, 1, true)
    coneGeom.translate(0, -beamLen * 0.5, 0)
    coneGeom.rotateX(Math.PI / 2)
    const beamA = new THREE.Mesh(coneGeom, mats.beaconConeMat)
    const beamB = new THREE.Mesh(coneGeom, mats.beaconConeMat)
    beamB.rotation.y = Math.PI
    rotor.add(beamA, beamB)
    g.add(rotor)

    return { group: g, beacon: { rotor } }
  }

  if (kind === 'boathouse') {
    g.name = 'FjordBoathouse'
    g.position.y = 0.05
    const bh = mountGlb('boathouse', {
      wallMat: mats.chaletWallMats[0],
      aoWidth: 8.5,
      aoDepth: 11.2,
      castShadow: false
    })
    if (bh) {
      g.add(bh)
    } else {
      const b = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.4, 7.2), mats.redPaintMat)
      b.position.y = 1.9
      g.add(b)
    }
    return { group: g }
  }

  if (kind === 'observatory') {
    g.name = 'ArcticObservatoryDome'
    const obs = mountGlb('observatory', { aoWidth: 14.5, aoDepth: 14.5, castShadow: false })
    if (obs) {
      g.add(obs)
    } else {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.2, 6.0, 14), mats.stoneMat)
      base.position.y = 3.0
      g.add(base)
    }
    return { group: g }
  }

  if (kind === 'lantern-hamlet') {
    g.name = 'LanternHillsideHamlet'
    const tiers: [number, number, number, number, number][] = [
      [0, 0, 0, 1.02, 0.12],
      [10.2, 2.4, -7.8, 0.92, -0.22],
      [-8.8, 1.8, 8.6, 0.88, 0.28],
      [16.4, 4.9, 5.4, 0.96, -0.14],
      [-13.0, 4.2, -10.2, 0.86, 0.18]
    ]
    const postGeom = new THREE.CylinderGeometry(0.06, 0.08, 3.4, 6)
    const globeGeom = new THREE.SphereGeometry(0.24, 8, 8)
    for (let i = 0; i < tiers.length; i++) {
      const [dx, dy, dz, sc, rotY] = tiers[i]
      const key: ModelKey = i % 2 === 0 ? 'chalet-a' : 'chalet-b'
      const chalet = mountGlb(key, {
        wallMat: mats.chaletWallMats[i % mats.chaletWallMats.length],
        hideSnow: false,
        aoWidth: 8.6 * sc,
        aoDepth: 11.6 * sc,
        castShadow: false
      })
      if (chalet) {
        chalet.position.set(dx, dy, dz)
        chalet.rotation.y = rotY
        chalet.scale.setScalar(sc)
        g.add(chalet)
      }
      const post = new THREE.Mesh(postGeom, mats.steelBridgeMat)
      post.position.set(dx - 4.4, dy + 1.5, dz + 2.8)
      const globe = new THREE.Mesh(globeGeom, mats.warmLampMat)
      globe.position.set(dx - 4.4, dy + 3.25, dz + 2.8)
      g.add(post, globe)
    }
    consolidateUntexturedStaticMeshes(g)
    mergeStaticMeshesByMaterial(g)
    postGeom.dispose()
    globeGeom.dispose()
    return { group: g }
  }

  if (isJiangnanAt(smp, lateralM)) {
    g.name = 'JiangnanFarmhouse'
    addJiangnanHouse(g, mats, 0, 0, 0, Math.PI * 0.5, 2)
    addJiangnanHouse(g, mats, -7.5 * Math.sign(lateralM), 0, 13, Math.PI * 0.5 + 0.12, 1)
    consolidateUntexturedStaticMeshes(g)
    mergeStaticMeshesByMaterial(g)
    return { group: g }
  }

  if (isHokkaidoAt(smp, lateralM)) {
    const hideSnow = smp.snowCover < 0.35
    const h1 = mountHokkaidoHouse(assets, mats, 1, hideSnow, 0, 0, 0, Math.PI * 0.5)
    const h2 = mountHokkaidoHouse(assets, mats, 4, hideSnow, -9 * Math.sign(lateralM), 0, 14, Math.PI * 0.5 + 0.1)
    if (h1 || h2) {
      g.name = 'HokkaidoFarmhouse'
      if (h1) g.add(h1)
      if (h2) g.add(h2)
      consolidateUntexturedStaticMeshes(g)
      mergeStaticMeshesByMaterial(g)
      return { group: g }
    }
  }

  // Autumn Valley Timber Farmhouse (`chalet-b.glb`, no snow cap!)
  g.name = 'AutumnFarmhouse'
  const fh = mountGlb('chalet-b', {
    wallMat: mats.chaletWallMats[1],
    hideSnow: true,
    aoWidth: 9.2,
    aoDepth: 12.6,
    castShadow: false
  })
  if (fh) {
    fh.scale.setScalar(1.08)
    g.add(fh)
  } else {
    const b = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.2, 10.0), mats.timberMat)
    b.position.y = 2.1
    g.add(b)
  }
  return { group: g }
}

/**
 * Contemporary Civil-Engineering Cable-Stayed Rail Bridge (for Bering Strait Crossing & Bosphorus Arch):
 * Tapered architectural concrete H-pylons, streamlined steel box girder deck, taut fan of steel stay
 * cables, and warm maritime deck lights — merged strictly by material for ~3 draw calls per bridge chunk!
 */
export function buildCableStayedBridge(
  samples: SplineSample[],
  mats: StructureSharedMaterials,
  assets?: AssetRegistry | null
): THREE.Group {
  const g = new THREE.Group()
  g.name = 'CableStayedRailBridge'

  const rows = samples.length
  const up = new THREE.Vector3(0, 1, 0)
  const tmpFwd = new THREE.Vector3()
  const tmpLeft = new THREE.Vector3()
  const basis = new THREE.Matrix4()

  const deckGeom = new THREE.BoxGeometry(11.0, 1.42, 5.4)
  // Keep the top at the handrail mounting height while the foot meets the recessed deck.
  const parapetTop = 0.94
  const parapetGeom = new THREE.BoxGeometry(0.32, parapetTop - BRIDGE_BED_Y, 5.4)
  const lampHeadGeom = new THREE.BoxGeometry(0.16, 0.24, 0.32)
  const lampPostGeom = new THREE.BoxGeometry(0.10, 3.6, 0.10)

  // Place one monumental architectural H-pylon every ~120m (so every 2nd bridge chunk gets a soaring tower!)
  const midSmp = samples[Math.floor(rows / 2)]
  const pylonChunk = sceneryIndex(Math.floor(midSmp.s / 60), 60) % 2 === 0

  for (let i = 0; i < rows - 1; i++) {
    const a = samples[i]
    const b = samples[i + 1]
    const midPos = a.pos.clone().add(b.pos).multiplyScalar(0.5)
    tmpFwd.subVectors(b.pos, a.pos).setY(0).normalize()
    tmpLeft.crossVectors(up, tmpFwd).normalize()
    basis.makeBasis(tmpLeft, up, tmpFwd)
    // Center double-track cable-stayed girder symmetrically over Track 1 (0) & Track 2 (+4.20 m flatRight)
    midPos.addScaledVector(tmpLeft, -DOUBLE_TRACK_CENTER_LAT_M)

    const seg = new THREE.Group()
    seg.position.copy(midPos)
    seg.quaternion.setFromRotationMatrix(basis)

    const deck = new THREE.Mesh(deckGeom, mats.concreteMat)
    deck.position.y = BRIDGE_BED_Y - 1.42 / 2
    deck.receiveShadow = true
    deck.castShadow = false
    seg.add(deck)

    for (const side of [-1, 1]) {
      const parapet = new THREE.Mesh(parapetGeom, mats.steelBridgeMat)
      parapet.position.set(side * 5.34, (parapetTop + BRIDGE_BED_Y) / 2, 0)
      seg.add(parapet)

      if (i % 4 === 1) {
        const post = new THREE.Mesh(lampPostGeom, mats.steelBridgeMat)
        post.position.set(side * 5.40, 1.85, 0)
        const lamp = new THREE.Mesh(lampHeadGeom, mats.warmLampMat)
        lamp.position.set(side * 5.24, 3.55, 0)
        seg.add(post, lamp)
      }
    }

    g.add(seg)
  }

  if (pylonChunk) {
    tmpFwd.set(midSmp.tangent.x, 0, midSmp.tangent.z).normalize()
    tmpLeft.crossVectors(up, tmpFwd).normalize()
    basis.makeBasis(tmpLeft, up, tmpFwd)

    const pylonGroup = new THREE.Group()
    pylonGroup.position.copy(midSmp.pos).addScaledVector(tmpLeft, -DOUBLE_TRACK_CENTER_LAT_M)
    pylonGroup.quaternion.setFromRotationMatrix(basis)

    if (assets && assets.hasModel('cable-stayed-pylon')) {
      const glb = assets.cloneModel('cable-stayed-pylon', { cloneMaterials: false })
      bindWorldGlbMaterials(glb, mats, { hideSnow: true, castShadow: true })
      glb.scale.set(1.52, 1.06, 1.04)
      pylonGroup.add(glb)
    } else {
      const legGeom = new THREE.BoxGeometry(1.65, 58.0, 2.2)
      const crossLowerGeom = new THREE.BoxGeometry(13.6, 1.8, 2.0)
      const crossUpperGeom = new THREE.BoxGeometry(12.2, 1.6, 1.8)
      const pierFootGeom = new THREE.BoxGeometry(15.0, 22.0, 4.6)
      const marinePier = new THREE.Mesh(pierFootGeom, mats.concreteMat)
      marinePier.position.set(0, -12.2, 0)
      pylonGroup.add(marinePier)
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(legGeom, mats.concreteMat)
        leg.position.set(side * 6.3, 14.5, 0)
        leg.rotation.z = side * 0.045
        pylonGroup.add(leg)
      }
      const crossLower = new THREE.Mesh(crossLowerGeom, mats.concreteMat)
      crossLower.position.set(0, 12.8, 0)
      const crossUpper = new THREE.Mesh(crossUpperGeom, mats.concreteMat)
      crossUpper.position.set(0, 35.5, 0)
      pylonGroup.add(crossLower, crossUpper)
      legGeom.dispose()
      crossLowerGeom.dispose()
      crossUpperGeom.dispose()
      pierFootGeom.dispose()
    }

    if (midSmp.pos.y > 1.5) {
      const waterlineLocalY = -midSmp.pos.y
      const marineCollar = new THREE.Mesh(new THREE.BoxGeometry(15.8, 2.6, 5.4), mats.concreteMat)
      marineCollar.position.set(0, waterlineLocalY + 0.25, 0)
      pylonGroup.add(marineCollar)
    }

    g.add(pylonGroup)
  }

  consolidateUntexturedStaticMeshes(g, {
    preserveMaterials: new Set([mats.concreteMat, mats.steelBridgeMat, mats.warmLampMat])
  })
  mergeStaticMeshesByMaterial(g)
  deckGeom.dispose()
  parapetGeom.dispose()
  lampHeadGeom.dispose()
  lampPostGeom.dispose()
  return g
}

/**
 * Grounded contemporary distance-to-station settlement approach clusters (`180..500m` from station),
 * scaled organically to `village`, `town`, `city`, or `arctic-hub` — merged strictly by material
 * so urban & town approaches stay lean on draw calls while preparing exact footprints for Wave 2 GLBs!
 */
/** Whitewashed Jiangnan farmhouse: plaster walls, dark tile gable roof, stepped horse-head firewalls on the gable ends. */
function addJiangnanHouse(
  g: THREE.Group,
  mats: StructureSharedMaterials,
  x: number,
  y: number,
  z: number,
  rotY: number,
  seed: number
): void {
  const h = new THREE.Group()
  h.position.set(x, y, z)
  h.rotation.y = rotY
  const twoFloor = seed % 3 !== 1
  const w = 7.2 + (seed % 2) * 1.6
  const d = 9.6 + (seed % 3) * 1.2
  const eave = twoFloor ? 6.0 : 3.4
  const rise = 1.5
  const box = (bw: number, bh: number, bd: number, px: number, py: number, pz: number, m: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m)
    mesh.position.set(px, py, pz)
    h.add(mesh)
    return mesh
  }
  box(w + 0.16, 0.95, d + 0.16, 0, 0.4, 0, mats.stoneMat)
  box(w, eave, d, 0, eave * 0.5, 0, mats.whitePaintMat)
  const halfW = w * 0.5 + 0.55
  const slope = Math.hypot(halfW, rise)
  const tilt = Math.atan2(rise, halfW)
  for (const side of [-1, 1]) {
    const r = box(slope, 0.22, d - 0.1, side * halfW * 0.5, eave + rise * 0.5, 0, mats.cnTileMat)
    r.rotation.z = -side * tilt
  }
  box(0.5, 0.36, d - 0.1, 0, eave + rise + 0.08, 0, mats.cnTileMat)
  const steps = twoFloor ? 3 : 2
  for (const end of [-1, 1]) {
    const zEnd = end * (d * 0.5 + 0.12)
    for (let i = 0; i < steps; i++) {
      const sw = w * (1 - i / steps) + 0.2
      const top = eave + rise * (0.35 + 0.65 * (i / Math.max(1, steps - 1))) + 0.35
      const base = i === 0 ? 0 : eave
      box(sw, top - base, 0.34, 0, base + (top - base) * 0.5, zEnd, mats.whitePaintMat)
      box(sw + 0.5, 0.22, 0.66, 0, top + 0.11, zEnd, mats.cnTileMat)
    }
  }
  const floors = twoFloor ? 2 : 1
  for (let f = 0; f < floors; f++) {
    const wy = 1.7 + f * 2.7
    for (const wz of [-d * 0.28, d * 0.28]) {
      for (const side of [-1, 1]) {
        box(0.08, 1.05, 1.0, side * (w * 0.5 + 0.03), wy, wz, mats.cnTileMat)
      }
    }
    for (const end of [-1, 1]) {
      box(0.9, 0.9, 0.08, (f % 2 === 0 ? 1 : -1) * w * 0.18, wy, end * (d * 0.5 + 0.3), mats.cnTileMat)
    }
  }
  if (twoFloor) {
    for (const side of [-1, 1]) {
      const r = box(0.9, 0.12, d + 0.2, side * (w * 0.5 + 0.38), 3.25, 0, mats.cnTileMat)
      r.rotation.z = -side * 0.42
    }
  }
  g.add(h)
}

function isJiangnanAt(smp: SplineSample, lateralM: number): boolean {
  return regionWeightOf(sampleRegionWeights(smp.s, lateralM), 'jiangnan') > 0.5
}

function isHokkaidoAt(smp: SplineSample, lateralM: number): boolean {
  return regionWeightOf(sampleRegionWeights(smp.s, lateralM), 'hokkaido') > 0.5
}

/**
 * Mount a sculpted Blender Hokkaido detached house (`hokkaido-house-flat.glb` or `hokkaido-house-gable.glb`):
 * pale cream, white or slate-blue siding on a deep concrete plinth; grey steel gable roof (or red on 1 in 4).
 */
function mountHokkaidoHouse(
  assets: AssetRegistry | null | undefined,
  mats: StructureSharedMaterials,
  seed: number,
  hideSnow: boolean,
  x: number,
  y: number,
  z: number,
  rotY: number
): THREE.Group | null {
  const key: ModelKey = seed % 2 === 0 ? 'hokkaido-house-flat' : 'hokkaido-house-gable'
  if (!assets || !assets.hasModel(key)) return null
  const house = assets.cloneModel(key, { cloneMaterials: false })
  const wallMat = seed % 3 === 2 ? mats.chaletWallMats[2] : seed % 3 === 1 ? mats.chaletWallMats[3] : mats.whitePaintMat
  const roofMat = seed % 4 === 1 ? mats.redPaintMat : mats.steelBridgeMat
  bindWorldGlbMaterials(house, mats, { wallMat, roofMat, hideSnow, castShadow: false })
  house.position.set(x, y, z)
  house.rotation.y = rotY
  return house
}

export function buildSettlementApproachCluster(
  scale: SettlementScale,
  style: StationStyle,
  smp: SplineSample,
  lateralM: number,
  mats: StructureSharedMaterials,
  assets?: AssetRegistry | null,
  seed = 1,
  stationTier: StationTier = scale === 'city' ? 'hub' : scale === 'village' ? 'halt' : 'regional',
  surfaceAt?: (lateralM: number, ds: number) => number
): THREE.Group {
  const g = new THREE.Group()
  g.name = `SettlementApproach_${scale}_${style}`

  const up = new THREE.Vector3(0, 1, 0)
  const fwdFlat = new THREE.Vector3(smp.tangent.x, 0, smp.tangent.z).normalize()
  const leftFlat = new THREE.Vector3().crossVectors(up, fwdFlat).normalize()
  const basis = new THREE.Matrix4().makeBasis(leftFlat, up, fwdFlat)

  const groundAt = surfaceAt ?? ((lat: number, ds: number) =>
    sampleCorridorTerrainHeight(
      smp.s + ds,
      lat,
      smp.elevation,
      smp.viaductFactor,
      smp.stationFactor,
      smp.fjordWeight,
      smp.tunnelFactor,
      smp.frozenLake
    ))

  const anchorY = groundAt(lateralM, 0)
  g.position.set(smp.pos.x + smp.flatRight.x * lateralM, anchorY, smp.pos.z + smp.flatRight.z * lateralM)
  g.quaternion.setFromRotationMatrix(basis)

  const hideSnow = smp.snowCover < 0.35

  const addLampPost = (lx: number, ly: number, lz: number) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.2, 6), mats.steelBridgeMat)
    post.position.set(lx, ly + 2.1, lz)
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.24), mats.warmLampMat)
    head.position.set(lx, ly + 4.2, lz)
    g.add(post, head)
  }

  if (scale === 'city' || stationTier === 'hub') {
    // Sculpted Wave 2 Contemporary Mid-Rise Urban Approach Buildings (`city-block-a/b/c.glb`) with Contact AO!
    const cityKeys: ModelKey[] = ['city-block-a', 'city-block-b', 'city-block-c']
    const blockCount = stationTier === 'hub' ? 3 : 2
    for (let i = 0; i < blockCount; i++) {
      const dz = (i - (blockCount - 1) * 0.5) * 18.5
      const dx = (i % 2 === 0 ? 0 : -11.5) * Math.sign(lateralM)
      const localY = groundAt(lateralM - dx, dz) - anchorY
      const key = cityKeys[(seed + i) % cityKeys.length]

      const bAnchor = new THREE.Group()
      bAnchor.position.set(dx, localY, dz)
      g.add(bAnchor)

      if (assets && assets.hasModel(key)) {
        const blk = assets.cloneModel(key, { cloneMaterials: false })
        const regMat =
          style === 'na-brick-hub'
            ? mats.urbanRegionalMats[1]
            : style === 'cn-hsr-canopy' || style === 'jp-concourse'
              ? mats.urbanRegionalMats[2]
              : style === 'swiss-gleishalle' || style === 'paris-vault' || style === 'victorian-iron'
                ? mats.urbanRegionalMats[0]
                : mats.urbanRegionalMats[3]
        bindWorldGlbMaterials(blk, mats, { wallMat: regMat, hideSnow, castShadow: false })
        blk.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.material === mats.urbanFacadeMat) {
            obj.material = regMat
          }
        })
        const scXZ = 0.96 + ((seed + i) % 3) * 0.06
        const scY = stationTier === 'hub' ? 1.02 + ((seed + i * 2) % 4) * 0.12 : scXZ
        blk.position.set(dx, localY, dz)
        blk.scale.set(scXZ, scY, scXZ)
        g.add(blk)
      } else {
        const body = new THREE.Mesh(new THREE.BoxGeometry(12, 16, 14), mats.urbanFacadeMat)
        body.position.set(dx, localY + 8, dz)
        g.add(body)
      }
      addLampPost(dx + Math.sign(lateralM) * 9.5, localY, dz)
    }
  } else if (scale === 'arctic-hub') {
    // Grounded contemporary insulated Nordic steel-timber-glass Arctic transit maintenance sheds & warm beacons
    for (let i = 0; i < 2; i++) {
      const dz = (i - 0.5) * 22.0
      const localY = groundAt(lateralM, dz) - anchorY
      const w = 12.5
      const h = 6.4
      const d = 16.0

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 3.6, d + 0.8), mats.concreteMat)
      plinth.position.set(0, localY - 1.0, dz)
      g.add(plinth)

      const hall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.urbanAccentMat)
      hall.position.set(0, localY + h * 0.5 + 0.7, dz)
      hall.receiveShadow = true
      g.add(hall)

      const timberClad = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 2.2, d - 1.6), mats.timberMat)
      timberClad.position.set(0, localY + 2.2, dz)
      g.add(timberClad)

      const windowStrip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 1.45, d - 2.4), mats.windowGlowMat)
      windowStrip.position.set(0, localY + 4.8, dz)
      g.add(windowStrip)

      const pitchedRoof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.72, d + 1.0), mats.snowCapMat)
      pitchedRoof.position.set(0, localY + h + 1.05, dz)
      pitchedRoof.rotation.z = 0.08 * Math.sign(lateralM)
      g.add(pitchedRoof)

      addLampPost(Math.sign(lateralM) * (w * 0.5 + 3.6), localY, dz)
    }
  } else {
    // Regional town clusters (2-3 houses) vs sparse rural halt cabin (1 cabin, ZERO city blocks!)
    const count = stationTier === 'halt' ? 1 : 3
    const jiangnan = isJiangnanAt(smp, lateralM)
    const hokkaido = !jiangnan && isHokkaidoAt(smp, lateralM)
    for (let i = 0; i < count; i++) {
      const dz = (i - (count - 1) * 0.5) * 15.5
      const dx = (i % 2 === 0 ? 0 : -6.8) * Math.sign(lateralM)
      const localY = groundAt(lateralM - dx, dz) - anchorY
      if (jiangnan) {
        addJiangnanHouse(g, mats, dx, localY, dz, (i % 2 === 0 ? 0.06 : -0.1) + Math.PI * 0.5, seed + i)
        continue
      }
      if (hokkaido) {
        const hk = mountHokkaidoHouse(
          assets,
          mats,
          seed + i,
          hideSnow,
          dx,
          localY,
          dz,
          (i % 2 === 0 ? 0.08 : -0.12) + Math.PI * 0.5
        )
        if (hk) {
          g.add(hk)
          addLampPost(dx + Math.sign(lateralM) * 6.8, localY, dz + 2.4)
          continue
        }
      }
      const key: ModelKey = (seed + i) % 2 === 0 ? 'chalet-a' : 'chalet-b'

      if (assets && assets.hasModel(key)) {
        const ch = assets.cloneModel(key, { cloneMaterials: false })
        bindWorldGlbMaterials(ch, mats, {
          wallMat: mats.chaletWallMats[(seed + i) % mats.chaletWallMats.length],
          hideSnow,
          castShadow: false
        })
        ch.position.set(dx, localY, dz)
        ch.rotation.y = (i % 2 === 0 ? 0.14 : -0.18) + Math.PI * 0.5
        ch.scale.setScalar(0.94 + (i % 2) * 0.10)
        g.add(ch)
      }
      addLampPost(dx + Math.sign(lateralM) * 6.8, localY, dz + 2.4)
    }
  }

  consolidateUntexturedStaticMeshes(g, {
    preserveMaterials: new Set([mats.windowGlowMat, mats.warmLampMat])
  })
  mergeStaticMeshesByMaterial(g)
  return g
}
