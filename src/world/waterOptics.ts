import * as THREE from 'three/webgpu'
import {
  abs,
  cameraPosition,
  color,
  cos,
  exp,
  float,
  mix,
  positionWorld,
  pow,
  reflect,
  sin,
  smoothstep,
  uniform,
  vec2,
  vec3
} from 'three/tsl'
import { tslFbm3, tslFbm3Pair, tslRidgedFbm2 } from '../core/tslNoise'
import { WORLD_ANCHOR_PERIOD_M, worldXZ } from '../core/worldAnchor'

type Node = any

/**
 * Exact periodic wrap span (metres) shared with `worldAnchor.ts` (`7200 m`).
 * Every analytical wave vector and noise frequency below is an exact harmonic of this period
 * so floating-origin rebases (`applyOriginShift` / `setWorldAnchor`) are 100% phase-invariant.
 */
export const WATER_ANCHOR_PERIOD_M = WORLD_ANCHOR_PERIOD_M
const TWO_PI = Math.PI * 2
const GRAVITY_M_S2 = 9.81

export interface WaterWaveBand {
  readonly name: string
  readonly tier: 'swell' | 'chop' | 'capillary'
  /** Integer cycles across `WATER_ANCHOR_PERIOD_M` along X and Z (guarantees exact periodic wrap). */
  readonly cyclesX: number
  readonly cyclesZ: number
  readonly kx: number
  readonly kz: number
  readonly omega: number
  readonly slopeAmp: number
  readonly heightAmp: number
}

function makeWrapWaveBand(
  name: string,
  tier: WaterWaveBand['tier'],
  cyclesX: number,
  cyclesZ: number,
  slopeAmp: number,
  heightAmp: number,
  speedScale = 1.0
): WaterWaveBand {
  const kx = (TWO_PI * cyclesX) / WATER_ANCHOR_PERIOD_M
  const kz = (TWO_PI * cyclesZ) / WATER_ANCHOR_PERIOD_M
  const k = Math.hypot(kx, kz)
  const omega = Math.sqrt(GRAVITY_M_S2 * Math.max(k, 1e-4)) * speedScale
  return { name, tier, cyclesX, cyclesZ, kx, kz, omega, slopeAmp, heightAmp }
}

/**
 * Six directional deep-water dispersion wave bands (2 crossing swells, 2 wind-chop bands, 2 capillary bands).
 * Offshore optics techniques (grazing-angle normal clamp, calm-water attenuation, backlit wave-crest scatter,
 * and lacy crest foam) are adapted from `maxliebscher/WateryJS` (`v0.8.4` `wateryjs/offshore`, MIT — see
 * `THIRD_PARTY_NOTICES.md`) and authored natively in Three.js WebGPU TSL with 0 external dependencies and
 * 0 extra texture bindings.
 */
export const WATER_WAVE_BANDS: readonly WaterWaveBand[] = Object.freeze([
  makeWrapWaveBand('primary-swell', 'swell', 142, 68, 0.030, 0.28, 0.85),
  makeWrapWaveBand('cross-swell', 'swell', -94, 196, 0.026, 0.22, 0.88),
  makeWrapWaveBand('wind-chop-a', 'chop', 368, -284, 0.034, 0.14, 0.92),
  makeWrapWaveBand('wind-chop-b', 'chop', -440, -310, 0.032, 0.12, 0.95),
  makeWrapWaveBand('capillary-a', 'capillary', 1320, 910, 0.032, 0.05, 0.90),
  makeWrapWaveBand('capillary-b', 'capillary', -1140, 1480, 0.028, 0.04, 0.92)
])

/** Exact wrap-invariant noise scales (`N / 450` where `450 = 7200 / 16`, `NOISE_BASE_PERIOD = 16`). */
export const WATER_NOISE_SCALES = Object.freeze({
  bathymetry: 6 / 450,
  swell: 18 / 450,
  capillary: 144 / 450,
  foam: 90 / 450
})

export interface WaterOpticsEnvInput {
  wetness: number
  cloudCover?: number
  mistFactor?: number
  coastWeight: number
  riverWeight: number
  marshWeight: number
  fjordWeight: number
  frozenLake: number
}

export interface WaterOpticsEnvState {
  /** 0..1 wind/wave energy scaling directional swells & chop (low on calm clear inland water, high on breezy/stormy coasts). */
  windStrength: number
  /** 0..1 cloud/mist attenuation damping harsh pinpoint sunpath glitter and backlit crests. */
  overcast: number
  /** 0..1 WateryJS `optics.calm` sheltered-water damping (high on marshes/canals/sheltered water, low on open sea). */
  calmFactor: number
  /** 0..1 lacy whitecap/crest foam energy (rises on breezy open sea, 0 on calm marshes or frozen ice). */
  foamEnergy: number
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0))

/** Computes world-anchored water XZ matching `worldXZ()` modulo `WATER_ANCHOR_PERIOD_M` (rebase-invariant). */
export function anchoredWaterCoords(
  localX: number,
  localZ: number,
  originX: number,
  originZ: number
): { x: number; z: number } {
  const wrap = (v: number) => ((v % WATER_ANCHOR_PERIOD_M) + WATER_ANCHOR_PERIOD_M) % WATER_ANCHOR_PERIOD_M
  return {
    x: wrap(localX + wrap(originX)),
    z: wrap(localZ + wrap(originZ))
  }
}

/** Evaluates a single wave band's cosine phase at world-anchored `(x, z, time)` (CPU mirror for tests). */
export function evaluateWaveBandCos(band: WaterWaveBand, x: number, z: number, timeS: number): number {
  return Math.cos(x * band.kx + z * band.kz + timeS * band.omega)
}

/** Derives weather-, wind-, and landform-driven offshore water optics parameters (pure CPU mirror for tests). */
export function computeWaterOpticsState(input: WaterOpticsEnvInput): WaterOpticsEnvState {
  const wet = clamp01(input.wetness)
  const cloud = input.cloudCover !== undefined ? clamp01(input.cloudCover) : clamp01(wet * 0.72)
  const mist = clamp01(input.mistFactor ?? 0)
  const coast = clamp01(input.coastWeight)
  const river = clamp01(input.riverWeight)
  const marsh = clamp01(input.marshWeight)
  const fjord = clamp01(input.fjordWeight)
  const frozen = clamp01(input.frozenLake)

  const overcast = clamp01(Math.max(cloud, wet * 0.68, mist * 0.85))
  const openExposure = clamp01(coast + fjord * 0.78 + river * 0.34)
  const windStrength = clamp01(0.26 + openExposure * 0.34 + wet * 0.42 + cloud * 0.14 - marsh * 0.36)
  const calmFactor = clamp01(
    marsh * 0.88 + (1.0 - openExposure) * 0.34 * (1.0 - wet * 0.5) + (1.0 - windStrength) * 0.18
  )
  const foamEnergy = clamp01((windStrength - 0.34) * 1.48 * (1.0 - calmFactor * 0.85) * (1.0 - frozen))

  return { windStrength, overcast, calmFactor, foamEnergy }
}

export interface SharedWaterOpticsUniforms {
  uTime: THREE.UniformNode<'float', number>
  uSunDir: THREE.UniformNode<'vec3', THREE.Vector3>
  uSkyHorizon: THREE.UniformNode<'color', THREE.Color>
  uSkyZenith: THREE.UniformNode<'color', THREE.Color>
  uSunColor: THREE.UniformNode<'color', THREE.Color>
  uDaylight: THREE.UniformNode<'float', number>
  uWindStrength: THREE.UniformNode<'float', number>
  uOvercast: THREE.UniformNode<'float', number>
  uCalm: THREE.UniformNode<'float', number>
  uFoamEnergy: THREE.UniformNode<'float', number>
}

let sharedWaterUniforms: SharedWaterOpticsUniforms | null = null

/**
 * Session-wide live water optics uniforms synchronized every frame by `WorldStreamer.update(...)`
 * and consumed by `StationKitMaterials` (`isWater` coastal/bay/river polygons) with zero extra plumbing.
 */
export function getSharedWaterOpticsUniforms(): SharedWaterOpticsUniforms {
  if (!sharedWaterUniforms) {
    sharedWaterUniforms = {
      uTime: uniform(0.0),
      uSunDir: uniform(new THREE.Vector3(0.48, 0.44, 0.62).normalize()),
      uSkyHorizon: uniform(new THREE.Color('#c2dcf0')),
      uSkyZenith: uniform(new THREE.Color('#1f59a4')),
      uSunColor: uniform(new THREE.Color('#fff2cf')),
      uDaylight: uniform(0.88),
      uWindStrength: uniform(0.52),
      uOvercast: uniform(0.08),
      uCalm: uniform(0.24),
      uFoamEnergy: uniform(0.26)
    }
  }
  return sharedWaterUniforms
}

export function syncSharedWaterOpticsUniforms(params: {
  time: number
  sunDir: THREE.Vector3
  skyHorizon: THREE.Color
  skyZenith: THREE.Color
  sunColor: THREE.Color
  daylight: number
  env: WaterOpticsEnvState
}): void {
  const s = getSharedWaterOpticsUniforms()
  s.uTime.value = params.time
  s.uSunDir.value.copy(params.sunDir)
  s.uSkyHorizon.value.copy(params.skyHorizon)
  s.uSkyZenith.value.copy(params.skyZenith)
  s.uSunColor.value.copy(params.sunColor)
  s.uDaylight.value = params.daylight
  s.uWindStrength.value = params.env.windStrength
  s.uOvercast.value = params.env.overcast
  s.uCalm.value = params.env.calmFactor
  s.uFoamEnergy.value = params.env.foamEnergy
}

export interface WaterOpticsUniforms {
  uTime: THREE.UniformNode<'float', number>
  uSunDir: THREE.UniformNode<'vec3', THREE.Vector3>
  uSkyHorizon: THREE.UniformNode<'color', THREE.Color>
  uSkyZenith: THREE.UniformNode<'color', THREE.Color>
  uSunColor: THREE.UniformNode<'color', THREE.Color>
  uDaylight: THREE.UniformNode<'float', number>
  uFrozenLake: THREE.UniformNode<'float', number>
  uAuroraVisibility: THREE.UniformNode<'float', number>
  uMarshWater: THREE.UniformNode<'float', number>
  uWindStrength?: THREE.UniformNode<'float', number>
  uOvercast?: THREE.UniformNode<'float', number>
  uCalm?: THREE.UniformNode<'float', number>
  uFoamEnergy?: THREE.UniformNode<'float', number>
  uBridgeCenter?: THREE.UniformNode<'vec3', THREE.Vector3>
  uBridgeForward?: THREE.UniformNode<'vec3', THREE.Vector3>
  uBridgeShadowActive?: THREE.UniformNode<'float', number>
}

export interface OffshoreWaterEvalParams {
  uTime: Node
  uSunDir: Node
  uSkyHorizon: Node
  uSkyZenith: Node
  uSunColor: Node
  uDaylight: Node
  uWindStrength: Node
  uOvercast: Node
  uCalm: Node
  uFoamEnergy: Node
  uFrozenLake?: Node
  uAuroraVisibility?: Node
  uMarshWater?: Node
  /** Coastal/bay profile used for station-kit seas & harbors (Bosphorus, Baku Bay, İzmit Bay). */
  coastalBayProfile?: boolean
}

export interface OffshoreWaterNodes {
  /** Grazing-clamped world-space perturbed surface normal. */
  waterNormal: Node
  /** Complete physically-based liquid/ice water radiance (ready for AgX + scene fog). */
  finalWater: Node
}

/**
 * Reusable pure-TSL offshore water optics kernel (0 extra texture bindings — uses `SharedSeamlessTslNoiseLUT`
 * and `worldXZ()`). Drives BOTH open-line `FjordWaterPlane` / Jiangnan canals AND station-kit coastal/harbor/river
 * polygons (`StationKitMaterials.ts`).
 */
export function evaluateOffshoreWaterOptics(p: OffshoreWaterEvalParams): OffshoreWaterNodes {
  const wPos = positionWorld
  const wXZ = worldXZ()
  const t = p.uTime
  const frozenLake = p.uFrozenLake ?? float(0.0)
  const marshWater = p.uMarshWater ?? float(0.0)
  const auroraVis = p.uAuroraVisibility ?? float(0.0)
  const liquidMask = float(1.0).sub(frozenLake)

  // Station-kit coastal seas (Bosphorus, Baku Bay, İzmit Bay) keep open-bay wind energy even if the surrounding
  // open-line landform tile is inland urban; overcast/rain damping still applies live.
  const effectiveWind = p.coastalBayProfile ? p.uWindStrength.max(float(0.56)) : p.uWindStrength
  const effectiveCalm = p.coastalBayProfile ? p.uCalm.mul(0.38) : p.uCalm
  const effectiveFoam = p.coastalBayProfile
    ? p.uFoamEnergy.max(float(0.24)).mul(float(1.0).sub(p.uOvercast.mul(0.25)))
    : p.uFoamEnergy

  const viewVec = cameraPosition.sub(wPos)
  const camDist = viewVec.length()
  const viewDir = viewVec.div(camDist.max(float(0.001)))

  // Distance-filtered LOD envelopes (WateryJS `seaLod` / `pitch` fade): crisp foreground ripples, silky alias-free horizon.
  const swellDistFade = mix(float(1.0), float(0.24), smoothstep(float(360.0), float(1750.0), camDist))
  const midFade = float(1.0).sub(smoothstep(float(180.0), float(1150.0), camDist))
  const microFade = float(1.0).sub(smoothstep(float(60.0), float(420.0), camDist))

  const swellGain = float(0.50)
    .add(effectiveWind.mul(0.65))
    .mul(float(1.0).sub(effectiveCalm.mul(0.56)))
    .mul(swellDistFade)
    .mul(mix(float(1.0), float(0.08), frozenLake))
  const chopGain = float(0.46)
    .add(effectiveWind.mul(0.76))
    .mul(float(1.0).sub(effectiveCalm.mul(0.64)))
    .mul(midFade)
    .mul(liquidMask)
  const microGain = float(0.42)
    .add(effectiveWind.mul(0.74))
    .mul(float(1.0).sub(effectiveCalm.mul(0.72)))
    .mul(microFade)
    .mul(liquidMask)

  // 1. Dual-scale organic wave breakup + domain warp (2 pair-fetches + 1 bathymetry fetch, 0 extra texture bindings!)
  const swellPair = tslFbm3Pair(wXZ.mul(WATER_NOISE_SCALES.swell).add(vec2(t.mul(0.036), t.mul(0.022))))
  const capPair = tslFbm3Pair(wXZ.mul(WATER_NOISE_SCALES.capillary).add(vec2(t.mul(-0.18), t.mul(0.23))))
  const bathyPair = tslFbm3Pair(wXZ.mul(WATER_NOISE_SCALES.bathymetry).add(vec2(1.7, -2.3)))

  // Organic wrap-invariant phase warp breaks planar wave bands into natural curved sea/river wavelets (0 stripes!)
  const warpSwellA = swellPair.x.sub(0.5).mul(3.4)
  const warpSwellB = swellPair.y.sub(0.5).mul(3.4)
  const warpCap = capPair.x.sub(0.5).mul(2.1)

  // 2. Directional deep-water dispersion wave bank (6 wrap-exact harmonics: 2 swells, 2 wind chop, 2 capillary)
  let dx: Node = float(0.0)
  let dz: Node = float(0.0)
  let waveH: Node = float(0.0)
  let crestAccum: Node = float(0.0)

  for (let i = 0; i < WATER_WAVE_BANDS.length; i++) {
    const band = WATER_WAVE_BANDS[i]
    const warp = band.tier === 'capillary' ? warpCap : i % 2 === 0 ? warpSwellA : warpSwellB
    const phase = wXZ.x.mul(band.kx).add(wXZ.y.mul(band.kz)).add(t.mul(band.omega)).add(warp)
    const s = sin(phase)
    const c = cos(phase)
    const tierGain = band.tier === 'swell' ? swellGain : band.tier === 'chop' ? chopGain : microGain
    const kLen = Math.hypot(band.kx, band.kz)
    const dirX = band.kx / kLen
    const dirZ = band.kz / kLen
    const slope = c.mul(band.slopeAmp).mul(tierGain)
    dx = dx.add(slope.mul(dirX))
    dz = dz.add(slope.mul(dirZ))
    waveH = waveH.add(s.mul(band.heightAmp).mul(tierGain))
    if (band.tier !== 'capillary') {
      crestAccum = crestAccum.add(s.max(float(0.0)).mul(band.heightAmp).mul(tierGain))
    }
  }

  const noiseSwellAmp = float(0.14).mul(swellGain)
  const noiseCapAmp = float(0.12).mul(microGain)
  const nx = dx.add(swellPair.x.sub(0.5).mul(noiseSwellAmp)).add(capPair.x.sub(0.5).mul(noiseCapAmp))
  const nz = dz.add(swellPair.y.sub(0.5).mul(noiseSwellAmp)).add(capPair.y.sub(0.5).mul(noiseCapAmp))

  // WateryJS grazing-angle normal clamp: prevents edge-on crests from flipping reflections into dashed horizon bands.
  const rawNormal = vec3(nx, float(1.0), nz).normalize()
  const rawNdotV = rawNormal.dot(viewDir)
  const clampPush = float(0.045).sub(rawNdotV).max(float(0.0))
  const waterNormal = rawNormal.add(viewDir.mul(clampPush)).normalize()

  // 3. Physically-based Schlick Fresnel (F0 = 0.02) + far slope-variance softening
  const ndotv = waterNormal.dot(viewDir).clamp(0.0, 1.0)
  const schlick = float(0.02).add(float(0.98).mul(pow(float(1.0).sub(ndotv), float(5.0))))
  const farSoften = mix(float(0.88), float(0.76), smoothstep(float(450.0), float(2400.0), camDist))
  const liquidFresnel = schlick.mul(farSoften).clamp(0.03, 0.86)
  const fresnel = mix(liquidFresnel, schlick.mul(0.72).add(0.18).clamp(0.18, 0.92), frozenLake)

  // 4. Spectral Beer-Lambert Coastal/River Absorption + WateryJS Backlit Wave-Crest Scatter + Lacy Foam
  const directSun = smoothstep(float(0.02), float(0.22), p.uSunDir.y)
    .mul(float(1.0).sub(p.uOvercast.mul(0.84)))
    .mul(mix(float(0.08), float(1.0), p.uDaylight))

  const bathyDepth = bathyPair.x.mul(0.65).add(bathyPair.y.mul(0.35))
  const estDepth = float(p.coastalBayProfile ? 1.8 : 1.6)
    .add(bathyDepth.mul(p.coastalBayProfile ? 6.8 : 5.2))
    .add(waveH.mul(1.3))
    .max(float(0.5))
  const transR = exp(estDepth.mul(-0.76))
  const transG = exp(estDepth.mul(-0.27))
  const transB = exp(estDepth.mul(-0.15))

  const shallowCol = p.coastalBayProfile ? color('#19626b') : color('#235552')
  const deepCol = p.coastalBayProfile ? color('#05182b') : color('#071d2f')
  const sunFace = float(0.54).add(waterNormal.dot(p.uSunDir).clamp(0.0, 1.0).mul(0.46))
  let bodyCol: Node = vec3(
    mix(deepCol.r, shallowCol.r, transR),
    mix(deepCol.g, shallowCol.g, transG),
    mix(deepCol.b, shallowCol.b, transB)
  )
    .mul(sunFace)
    .mul(mix(float(0.22), float(1.06), p.uDaylight))

  // WateryJS backlit emerald-teal translucent wave-crest glow when crests catch sunlight!
  const crestFactor = smoothstep(float(0.08), float(0.42), crestAccum)
  const forwardLit = float(0.35).add(smoothstep(float(-0.35), float(0.55), viewDir.negate().dot(p.uSunDir)).mul(0.65))
  const subsurfaceCol = p.coastalBayProfile ? vec3(0.026, 0.128, 0.120) : vec3(0.020, 0.095, 0.084)
  bodyCol = bodyCol.add(
    subsurfaceCol.mul(crestFactor).mul(forwardLit).mul(directSun).mul(liquidMask).mul(float(1.0).sub(marshWater.mul(0.85)))
  )

  // Lacy wind-crest & shallow-current foam (WateryJS `patches * lace`: delicate wispy glints, zero milky blobs)
  const foamLace = capPair.y.mul(0.55).add(swellPair.x.mul(0.45))
  const crestFoam = smoothstep(float(0.54), float(0.86), crestFactor.mul(0.60).add(foamLace.mul(0.52)))
    .mul(effectiveFoam)
    .mul(midFade.mul(0.85).add(0.15))
    .mul(liquidMask)
    .mul(float(1.0).sub(marshWater.mul(0.94)))
    .mul(p.coastalBayProfile ? 0.30 : 0.20)
  const foamTint = mix(color('#d8e6f0'), p.uSkyHorizon, float(0.35)).mul(mix(float(0.28), float(1.02), p.uDaylight))
  const marineWithFoam = mix(bodyCol, foamTint, crestFoam)

  // Standing wetland peat-marsh bog water: dark reflective tannin-olive mirror pools
  const marshBogTint = mix(color('#131914'), color('#2a281a'), swellPair.x.mul(0.65).add(capPair.y.mul(0.35))).mul(
    mix(float(0.26), float(0.92), p.uDaylight)
  )
  const liquidBody = mix(marineWithFoam, marshBogTint, marshWater.mul(0.88))

  // Fractured Arctic sea-ice floe field (anchored to `wXZ` so ice floes stay fixed across origin rebases!)
  let waterBody: Node = liquidBody
  let snowDriftMask: Node = float(0.0)
  if (p.uFrozenLake) {
    const floeWarp = tslFbm3(wXZ.mul(6 / 450).add(vec2(1.9, -3.4)))
    const floeUv = wXZ.add(vec2(floeWarp.sub(0.5).mul(16.0), floeWarp.sub(0.5).mul(-12.0)))
    const ridgeMacro = tslRidgedFbm2(floeUv.mul(10 / 450))
    const ridgeMid = tslRidgedFbm2(floeUv.mul(30 / 450).add(vec2(5.1, -2.3)))
    const ridgeFine = tslRidgedFbm2(wXZ.mul(81 / 450).add(vec2(-3.7, 6.2)))
    const leadSeam = float(1.0).sub(smoothstep(float(0.06), float(0.19), float(1.0).sub(ridgeMacro)))
    const pressureRidge = smoothstep(float(0.74), float(0.93), ridgeMid.mul(0.68).add(ridgeFine.mul(0.32)))
    const driftUv = vec2(wXZ.x.mul(25 / 450).add(wXZ.y.mul(8 / 450)), wXZ.y.mul(43 / 450).sub(wXZ.x.mul(11 / 450)))
    snowDriftMask = smoothstep(float(0.42), float(0.78), tslFbm3(driftUv))
      .mul(float(1.0).sub(leadSeam.mul(0.92)))
      .mul(0.72)
    const leadWaterCol = color('#0c1f33')
    const plateIceCol = mix(color('#2a4864'), color('#84a9c7'), ridgeMid.mul(0.62))
    const fracturedPlate = mix(plateIceCol, leadWaterCol, leadSeam.mul(0.82))
    const ridgeFrost = mix(fracturedPlate, color('#d8e7f4'), snowDriftMask)
    const frozenIce = mix(ridgeFrost, color('#eef5fc'), pressureRidge.mul(0.78)).mul(
      mix(float(0.38), float(1.04), p.uDaylight)
    )
    waterBody = mix(liquidBody, frozenIce, frozenLake)
  }

  // 5. Analytical Sky Dome Reflection + Subtle Sun-Halo Glow + Horizon Cloud Wisps + Aurora
  const reflDir = reflect(viewDir.negate(), waterNormal).normalize()
  const reflElev = reflDir.y.clamp(0.0, 1.0)
  const skyGrad = mix(p.uSkyHorizon, p.uSkyZenith, pow(reflElev, float(0.58)))
  // Overcast softens sky contrast toward diffuse silver-slate horizon
  let skyReflect: Node = mix(skyGrad, p.uSkyHorizon.mul(0.92), p.uOvercast.mul(0.45))

  // WateryJS reflected solar forward-scatter halo near the reflected sun direction
  const reflSunCos = reflDir.dot(p.uSunDir).clamp(0.0, 1.0)
  const sunHalo = pow(reflSunCos, float(7.0)).mul(0.24).add(pow(reflSunCos, float(36.0)).mul(0.28)).mul(directSun)
  skyReflect = skyReflect.add(p.uSunColor.mul(sunHalo))

  // Subtle high-altitude sky-wisp reflection (replaces old heavy blobby clouds that muddied river views)
  const reflCloudUv = vec2(reflDir.x.mul(0.32), reflDir.z.mul(0.62))
    .div(reflElev.add(0.38))
    .add(vec2(t.mul(0.008), float(0.0)))
  const reflCloud = smoothstep(float(0.54), float(0.86), tslFbm3(reflCloudUv))
    .mul(smoothstep(float(0.05), float(0.34), reflElev))
    .mul(p.uDaylight)
    .mul(float(1.0).sub(p.uOvercast.mul(0.65)))
  const cloudTint = mix(p.uSkyHorizon, p.uSunColor, float(0.42))
  skyReflect = mix(skyReflect, cloudTint, reflCloud.mul(0.11))

  if (p.uAuroraVisibility) {
    const tAur = t.mul(0.28)
    const aurWave = sin(reflDir.x.mul(3.6).add(reflDir.z.mul(2.4)).add(tAur))
      .mul(0.08)
      .add(cos(reflDir.x.mul(6.2).sub(reflDir.z.mul(4.5)).sub(tAur.mul(0.7))).mul(0.04))
    const aurBand = exp(reflElev.sub(float(0.16).add(aurWave)).abs().mul(-7.5)).mul(
      sin(reflDir.x.mul(16.0).add(reflDir.z.mul(12.0)).add(tAur.mul(1.6))).mul(0.30).add(0.70)
    )
    const aurCol = mix(
      mix(color('#2ef5a8'), color('#26d6e6'), smoothstep(float(0.04), float(0.18), reflElev)),
      color('#9c5cf6'),
      smoothstep(float(0.16), float(0.38), reflElev)
    )
    const auroraRefl = aurCol.mul(aurBand).mul(auroraVis).mul(mix(float(1.15), float(0.95), snowDriftMask))
    skyReflect = skyReflect.add(auroraRefl)
  }

  // 6. Overcast-Damped Dual-Lobe GGX Sunpath Sparkle & Cool Silver Moonlight Path
  const ggxLobe = (ndoth: Node, alpha: Node) => {
    const a2 = alpha.mul(alpha)
    const denom = ndoth.mul(ndoth).mul(a2.sub(1.0)).add(1.0)
    return a2.div(denom.mul(denom).mul(Math.PI).max(float(0.0005)))
  }

  const sunHalf = p.uSunDir.add(viewDir).normalize()
  const sunNdotH = waterNormal.dot(sunHalf).clamp(0.0, 1.0)
  const iceGlintDamp = float(1.0).sub(snowDriftMask.mul(frozenLake).mul(0.75))
  const alphaSharp = mix(float(0.032), float(0.078), p.uOvercast)
  const alphaBroad = mix(float(0.14), float(0.28), p.uOvercast)
  const sparkleBoost = p.coastalBayProfile ? float(1.14) : float(1.0)
  const ggxSharp = ggxLobe(sunNdotH, alphaSharp).mul(0.085).mul(microFade.mul(0.68).add(0.32))
  const ggxBroad = ggxLobe(sunNdotH, alphaBroad).mul(0.17)
  const sunSpec = p.uSunColor
    .mul(ggxSharp.add(ggxBroad))
    .mul(directSun)
    .mul(sparkleBoost)
    .mul(iceGlintDamp)
    .clamp(0.0, 2.8)

  const moonDir = vec3(-0.35, 0.65, -0.45).normalize()
  const moonHalf = moonDir.add(viewDir).normalize()
  const moonNdotH = waterNormal.dot(moonHalf).clamp(0.0, 1.0)
  const nightMask = float(1.0).sub(p.uDaylight).clamp(0.0, 1.0).mul(float(1.0).sub(p.uOvercast.mul(0.75)))
  const moonSpec = color('#a8ccf5')
    .mul(ggxLobe(moonNdotH, float(0.08)).mul(0.055).add(ggxLobe(moonNdotH, float(0.26)).mul(0.14)))
    .mul(nightMask)
    .mul(iceGlintDamp)
    .clamp(0.0, 1.3)

  const reflBlend = mix(fresnel, fresnel.mul(float(1.0).sub(snowDriftMask.mul(0.68))), frozenLake)
  const finalWater = mix(waterBody, skyReflect, reflBlend).add(sunSpec).add(moonSpec)

  return { waterNormal, finalWater }
}

/**
 * Cinema-grade WebGPU/TSL Fjord, River, Coastal Bay & Frozen Arctic Mirror Lake Water Material:
 * - World-anchored (`worldXZ()`, 7200 m exact periodic wrap) 6-band directional dispersion waves + dual-scale TSL chop
 * - Grazing-angle normal clamp (WateryJS horizon anti-dash guard) + distance-filtered capillary ripples
 * - Weather/wind/calm-bay attenuation + backlit emerald wave-crest scatter + lacy crest foam
 * - Beer-Lambert coastal/river spectral absorption + overcast-damped dual-lobe GGX sunpath & aurora reflections
 */
export function createCinematicWaterMaterial(u: WaterOpticsUniforms): THREE.MeshBasicNodeMaterial {
  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: false,
    depthWrite: true,
    fog: true
  })

  const shared = getSharedWaterOpticsUniforms()
  const evalRes = evaluateOffshoreWaterOptics({
    uTime: u.uTime,
    uSunDir: u.uSunDir,
    uSkyHorizon: u.uSkyHorizon,
    uSkyZenith: u.uSkyZenith,
    uSunColor: u.uSunColor,
    uDaylight: u.uDaylight,
    uWindStrength: u.uWindStrength ?? shared.uWindStrength,
    uOvercast: u.uOvercast ?? shared.uOvercast,
    uCalm: u.uCalm ?? shared.uCalm,
    uFoamEnergy: u.uFoamEnergy ?? shared.uFoamEnergy,
    uFrozenLake: u.uFrozenLake,
    uAuroraVisibility: u.uAuroraVisibility,
    uMarshWater: u.uMarshWater,
    coastalBayProfile: false
  })

  let finalWater: Node = evalRes.finalWater

  // Analytical soft bridge-deck shadow darkening band cast onto water & sea ice beneath active viaducts/bridges!
  if (u.uBridgeCenter && u.uBridgeForward && u.uBridgeShadowActive) {
    const wPos = positionWorld
    const sunY = u.uSunDir.y.max(float(0.24))
    const deckH = u.uBridgeCenter.y.clamp(float(3.0), float(28.0))
    const shadowShiftX = u.uSunDir.x.negate().div(sunY).mul(deckH).clamp(float(-26.0), float(26.0))
    const shadowShiftZ = u.uSunDir.z.negate().div(sunY).mul(deckH).clamp(float(-26.0), float(26.0))
    const relX = wPos.x.sub(u.uBridgeCenter.x.add(shadowShiftX))
    const relZ = wPos.z.sub(u.uBridgeCenter.z.add(shadowShiftZ))
    const along = relX.mul(u.uBridgeForward.x).add(relZ.mul(u.uBridgeForward.z))
    const rightX = u.uBridgeForward.z.negate()
    const rightZ = u.uBridgeForward.x
    const perp = abs(relX.mul(rightX).add(relZ.mul(rightZ)))
    const deckBand = float(1.0).sub(smoothstep(float(3.4), float(10.5), perp))
    const spanFade = float(1.0).sub(smoothstep(float(140.0), float(280.0), abs(along)))
    const bridgeShadowMask = deckBand
      .mul(spanFade)
      .mul(u.uBridgeShadowActive)
      .mul(mix(float(0.25), float(0.56), u.uDaylight))
    finalWater = finalWater.mul(float(1.0).sub(bridgeShadowMask))
  }

  mat.colorNode = finalWater

  return mat
}
