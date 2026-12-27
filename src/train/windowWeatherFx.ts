import * as THREE from 'three/webgpu'
import {
  abs,
  clamp,
  color,
  float,
  floor,
  fract,
  mix,
  positionLocal,
  sin,
  smoothstep,
  sqrt,
  uv,
  vec2
} from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { WeatherPreset } from '../store/trainStore'
import { tslFbm3, tslNoise2D } from '../core/tslNoise'

/** Temporarily suspend glass rain and condensation overlays; world weather stays active. */
export const ENABLE_WINDOW_WEATHER_EFFECTS = false

/** Wetness below this threshold is strictly dry clear weather (zero wet-window streaks & condensation). */
export const DRY_WETNESS_CUTOFF = 0.22
/** Wetness threshold above which cozy beverage steam receives a wet-weather atmosphere lift. */
export const COZY_STEAM_WETNESS_THRESHOLD = 0.25
/** Maximum slipstream shear tangent (`vz / vy`) reached at high-speed express cruise. */
export const MAX_SLIPSTREAM_SHEAR = 1.45

export interface WindowWeatherInput {
  weather: WeatherPreset
  /** Live climate surface wetness (`0..1`). When omitted, inferred from `weather`. */
  wetness?: number
  /** Current train forward speed in m/s (`>= 0`). */
  speedMs: number
  /** True when the consist is running reversed after a terminus reversal. */
  reversed: boolean
  /** Scene daylight factor (`0` night .. `1` bright midday). */
  daylightFactor: number
  /** Whether cabin lamps are switched on. */
  cabinLampsOn: boolean
  /** Whether the cabin ambient warmth / stove glow is active. */
  stoveLit: boolean
}

export interface WindowWeatherState {
  /** Exterior raindrop streak intensity (`0` in dry clear weather .. `1` steady rain). */
  rainGlass: number
  /** Subtle lower-edge interior condensation fog (`0` in dry clear weather .. `1` humid/cool). */
  condensation: number
  /**
   * Signed slipstream shear (`vz / vy`) in carriage-local space:
   * `0` at standstill (pure vertical gravity drops), positive when normal consist pushes
   * drops toward `-Z`, negative when reversed consist pushes drops toward `+Z`.
   */
  slipstreamShear: number
  /** Normalized drop glide speed multiplier (`0.45` standstill .. `1.65` express cruise). */
  rainFlowSpeed: number
  /** Cozy tea/coffee steam atmosphere enhancement (`0` dry bright midday .. `1` wet/warm/dusk/night). */
  cozySteam: number
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0
  return v <= 0 ? 0 : v >= 1 ? 1 : v
}

function smooth(edge0: number, edge1: number, x: number): number {
  if (edge1 === edge0) return x >= edge1 ? 1 : 0
  if (edge0 > edge1) return 1 - smooth(edge1, edge0, x)
  const t = clamp01((x - edge0) / (edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function inferDefaultWetness(weather: WeatherPreset): number {
  switch (weather) {
    case 'rain':
      return 0.92
    case 'mist':
      return 0.44
    case 'snow':
      return 0.22
    default:
      return 0.04
  }
}

/**
 * Compute live wet-window rain streak, lower-edge condensation, slipstream shear,
 * and cozy beverage steam uniforms from climate & train kinematics.
 *
 * Contract:
 * - In dry clear weather (`weather === 'clear'` and `wetness <= 0.22`), BOTH `rainGlass`
 *   and `condensation` are strictly `0.0` so dry baseline renders remain untouched.
 * - Slipstream shear scales smoothly with `speedMs` and flips sign on terminus reversal
 *   so droplets sweep consistently backward on both flanks of the carriage.
 * - `cozySteam` gently lifts tea/coffee wisps when `wetness > 0.25` or the cabin is
 *   warm/dusk/night.
 */
export function computeWindowWeatherState(input: WindowWeatherInput): WindowWeatherState {
  const effectiveWetness = clamp01(
    typeof input.wetness === 'number' && Number.isFinite(input.wetness)
      ? input.wetness
      : inferDefaultWetness(input.weather)
  )
  const speed = Number.isFinite(input.speedMs) ? Math.max(0, input.speedMs) : 0
  const daylight = clamp01(input.daylightFactor)
  const travelSign = input.reversed ? -1 : 1

  // 1. Exterior rain streaks: strictly 0 in dry weather; full range in rain, subtle drizzle sheen in wet mist.
  let rainGlass = 0
  if (input.weather === 'rain') {
    rainGlass = smooth(DRY_WETNESS_CUTOFF, 0.85, effectiveWetness)
  } else if (input.weather === 'mist' && effectiveWetness > 0.34) {
    rainGlass = smooth(0.34, 0.85, effectiveWetness) * 0.24
  } else if (input.weather === 'clear' && effectiveWetness > 0.55) {
    // Transitional post-rain damp glass while wetness decays smoothly
    rainGlass = smooth(0.55, 0.92, effectiveWetness) * 0.45
  }

  // 2. Lower-edge condensation fog: strictly 0 when wetness <= 0.22 (dry clear baseline untouched).
  const wetCond = smooth(DRY_WETNESS_CUTOFF, 0.86, effectiveWetness)
  const coolExterior = smooth(0.72, 0.12, daylight)
  const warmCabinDelta =
    (input.cabinLampsOn ? 0.16 : 0.0) +
    (input.stoveLit ? 0.14 : 0.0) +
    coolExterior * 0.24
  const weatherCondBoost =
    input.weather === 'rain' ? 1.0 : input.weather === 'mist' ? 0.78 : input.weather === 'snow' ? 0.62 : 0.45
  const condensation =
    wetCond <= 0 ? 0 : clamp01(wetCond * weatherCondBoost * (0.64 + warmCabinDelta))

  // 3. Slipstream shear & flow speed (gravity straight down at 0 m/s, swept backward at cruise)
  const speedNorm = clamp01(speed / 32.0)
  const slipstreamShear = travelSign * Math.min(MAX_SLIPSTREAM_SHEAR, (speed / 32.0) * 1.15)
  const rainFlowSpeed = 0.48 + speedNorm * 1.15

  // 4. Cozy beverage steam enhancement: wetness > 0.25 OR warm/dusk/night cabin
  const wetSteamCue = smooth(COZY_STEAM_WETNESS_THRESHOLD, 0.85, effectiveWetness)
  const duskSteamCue = smooth(0.62, 0.12, daylight)
  const cabinWarmCue =
    (input.stoveLit ? 0.34 : 0.0) + duskSteamCue * (input.cabinLampsOn ? 0.54 : 0.24)
  const cozySteam = clamp01(wetSteamCue * 0.72 + cabinWarmCue)

  return {
    rainGlass: ENABLE_WINDOW_WEATHER_EFFECTS ? rainGlass : 0,
    condensation: ENABLE_WINDOW_WEATHER_EFFECTS ? condensation : 0,
    slipstreamShear,
    rainFlowSpeed,
    cozySteam
  }
}

export interface WetWindowRainNodes {
  /** Tapered rivulet streak trail mask (`0..1`, strictly `0` when `uRainGlass === 0`). */
  streakMask: THREE.Node<'float'>
  /** Crisp leading droplet bead highlight mask (`0..1`, strictly `0` when `uRainGlass === 0`). */
  beadHeadMask: THREE.Node<'float'>
  /** Combined wet-glass rain mask (`0..1`, strictly `0` when `uRainGlass === 0`). */
  totalRainMask: THREE.Node<'float'>
}

export interface WetWindowShaderUniforms {
  uTime: THREE.UniformNode<'float', number>
  uRainGlass: THREE.UniformNode<'float', number>
  uRainSlipstream: THREE.UniformNode<'float', number>
  uRainFlowSpeed: THREE.UniformNode<'float', number>
  uWindowCondensation: THREE.UniformNode<'float', number>
  uTunnelGlassMask: THREE.UniformNode<'float', number>
}

/**
 * Zero-texture WebGPU/TSL procedural wet-window raindrop beads & slipstream-angled streaks.
 *
 * Uses carriage-local metric coordinates (`positionLocal.z` longitudinal, `positionLocal.y` vertical)
 * rotated into an orthonormal `(across, along)` slipstream frame so streaks:
 * - fall vertically under gravity when stopped (`uRainSlipstream === 0`),
 * - sweep cleanly backward along the carriage on BOTH left (`+X`) and right (`-X`) flanks as speed rises,
 * - stay unique across adjacent window bays without tiling artifacts,
 * - evaluate to exact `0` whenever `uRainGlass === 0` or inside tunnels (`uTunnelGlassMask === 0`).
 */
export function buildWetWindowRainEffect(
  u: WetWindowShaderUniforms,
  isSkylight: boolean
): WetWindowRainNodes {
  const shear = u.uRainSlipstream
  const invLen = float(1.0).div(sqrt(float(1.0).add(shear.mul(shear))))
  // Unit motion direction in (z, y): down (-Y) + backward (-shear * Z)
  const dirZ = shear.negate().mul(invLen)
  const dirY = invLen.negate()
  // Orthonormal across-lane axis
  const perpZ = invLen
  const perpY = shear.negate().mul(invLen)

  // Skylights span (z, x); side panes span (z, y). Both share longitudinal `positionLocal.z`.
  const vertCoord = isSkylight ? positionLocal.x.mul(0.85) : positionLocal.y
  const sAcross = positionLocal.z.mul(perpZ).add(vertCoord.mul(perpY))
  const sAlong = positionLocal.z.mul(dirZ).add(vertCoord.mul(dirY))

  // Higher slipstream straightens drop tracks; low speed lets rivulets meander gently
  const windStraighten = clamp(abs(shear).mul(0.65), float(0.0), float(0.75))
  const wiggleAmp = float(0.17).mul(float(1.0).sub(windStraighten))

  // Wrap time softly per layer to keep float32 phase crisp on multi-hour journeys
  const flowPhase = u.uTime.mul(u.uRainFlowSpeed)

  // --- Layer 1: Primary gliding raindrop beads & tapered rivulet tails (~3.8 cm lane spacing) ---
  const laneScaleA = float(28.0)
  const laneIdA = floor(sAcross.mul(laneScaleA))
  const hashA1 = fract(sin(laneIdA.mul(127.1).add(31.7)).mul(43758.5453))
  const hashA2 = fract(sin(laneIdA.mul(269.5).add(18.3)).mul(43758.5453))
  const wiggleA = sin(sAlong.mul(9.2).add(hashA2.mul(6.2831))).mul(wiggleAmp)
  const lxA = fract(sAcross.mul(laneScaleA)).sub(0.5).sub(wiggleA)
  const cellRateA = float(0.68).add(hashA1.mul(0.58))
  const alongA = sAlong.mul(2.45).sub(flowPhase.mul(cellRateA)).add(hashA2.mul(7.3))
  const lyA = fract(alongA)
  const laneActiveA = smoothstep(float(0.18), float(0.52), hashA1)

  // Sleek teardrop leading bead (proportional to rivulet width, no hammerhead blobs)
  const headDistA = vec2(lxA.mul(7.8), lyA.sub(0.84).mul(22.0)).length()
  const headA = float(1.0).sub(smoothstep(float(0.22), float(0.82), headDistA)).mul(laneActiveA)
  const trailTA = clamp(lyA.sub(0.10).div(0.74), float(0.0), float(1.0))
  const trailWidthA = mix(float(0.018), float(0.068), trailTA)
  const trailA = float(1.0)
    .sub(smoothstep(trailWidthA.mul(0.32), trailWidthA, abs(lxA)))
    .mul(trailTA)
    .mul(trailTA)
    .mul(float(1.0).sub(smoothstep(float(0.84), float(0.89), lyA)))
    .mul(laneActiveA)

  // --- Layer 2: Fine fast wind-swept secondary rivulets (~1.9 cm lane spacing) ---
  const laneScaleB = float(54.0)
  const laneIdB = floor(sAcross.mul(laneScaleB).add(13.4))
  const hashB1 = fract(sin(laneIdB.mul(173.3).add(54.1)).mul(43758.5453))
  const hashB2 = fract(sin(laneIdB.mul(311.7).add(9.7)).mul(43758.5453))
  const wiggleB = sin(sAlong.mul(13.5).add(hashB2.mul(6.2831))).mul(wiggleAmp.mul(0.7))
  const lxB = fract(sAcross.mul(laneScaleB).add(13.4)).sub(0.5).sub(wiggleB)
  const cellRateB = float(0.92).add(hashB1.mul(0.72))
  const alongB = sAlong.mul(3.6).sub(flowPhase.mul(cellRateB)).add(hashB2.mul(11.1))
  const lyB = fract(alongB)
  const laneActiveB = smoothstep(float(0.26), float(0.62), hashB1)

  const headDistB = vec2(lxB.mul(8.6), lyB.sub(0.86).mul(26.0)).length()
  const headB = float(1.0).sub(smoothstep(float(0.20), float(0.78), headDistB)).mul(laneActiveB)
  const trailTB = clamp(lyB.sub(0.18).div(0.68), float(0.0), float(1.0))
  const trailWidthB = mix(float(0.014), float(0.052), trailTB)
  const trailB = float(1.0)
    .sub(smoothstep(trailWidthB.mul(0.32), trailWidthB, abs(lxB)))
    .mul(trailTB)
    .mul(trailTB)
    .mul(float(1.0).sub(smoothstep(float(0.86), float(0.90), lyB)))
    .mul(laneActiveB)

  // --- Layer 3: Fine pinpoint clinging micro-droplets (~1 cm scale) catching sky & cabin glints ---
  const clingCoord = vec2(sAcross.mul(96.0).add(3.7), sAlong.mul(96.0).sub(flowPhase.mul(0.04)))
  const clingBeads = smoothstep(float(0.905), float(0.978), float(tslNoise2D(clingCoord))).mul(0.36)

  const rainGate = u.uRainGlass.mul(u.uTunnelGlassMask).clamp(0.0, 1.0)
  const streakMask = float(trailA.mul(0.76).add(trailB.mul(0.56)).clamp(0.0, 1.0).mul(rainGate))
  const beadHeadMask = float(headA.mul(0.88).add(headB.mul(0.62)).add(clingBeads).clamp(0.0, 1.0).mul(rainGate))
  const totalRainMask = float(streakMask.mul(0.66).add(beadHeadMask.mul(0.78)).clamp(0.0, 1.0))

  return { streakMask, beadHeadMask, totalRainMask }
}

/**
 * Zero-texture WebGPU/TSL subtle lower-edge window condensation fog.
 *
 * Verified on all coach GLBs (`pane_win_*` `planar_01_xy` glTF export):
 * `uv().y === 0.0` is the TOP edge and `uv().y === 1.0` is the BOTTOM sill.
 * Condensation hugs the lower sill & lower corners softly with organic bay-varied FBM
 * feathering, keeping the upper 70%+ panoramic view completely clear and evaluating
 * to exact `0` in dry weather (`uWindowCondensation === 0`) or on skylights.
 */
export function buildWindowCondensationEffect(
  uWindowCondensation: THREE.UniformNode<'float', number>,
  isSkylight: boolean
): THREE.Node<'float'> {
  if (isSkylight) return float(0.0)
  const paneUv = uv()
  const edgeX = abs(paneUv.x.sub(0.5)).mul(2.0)
  const cloudNoise = float(
    tslFbm3(vec2(paneUv.x.mul(5.2).add(positionLocal.z.mul(0.37)), paneUv.y.mul(4.4).add(2.1)))
  )

  // Lower sill fog band (`paneUv.y` near 1.0) with soft organic cloud edge
  const sillBand = smoothstep(float(0.68), float(0.985), paneUv.y.add(cloudNoise.mul(0.17).sub(0.085)))
  // Gentle wrap into the two lower corners next to the cold rubber gasket
  const lowerCorner = smoothstep(float(0.48), float(0.98), paneUv.y.add(cloudNoise.mul(0.10)))
    .mul(smoothstep(float(0.58), float(0.98), edgeX.add(cloudNoise.mul(0.10))))
    .mul(0.72)

  return float(
    sillBand
      .max(lowerCorner)
      .mul(cloudNoise.mul(0.24).add(0.82))
      .mul(uWindowCondensation.clamp(0.0, 1.0))
      .clamp(0.0, 0.82)
  )
}

/**
 * Build a zero-texture TSL cozy beverage steam material whose curling wisps respond
 * gently to live wet/warm/dusk/night cabin atmosphere (`uCozySteam`) and interactive
 * tea ritual puffs (`uSteamBoost`), keeping dry bright midday steam subtle.
 */
export function buildBeverageSteamMaterial(shared: {
  uTime: THREE.UniformNode<'float', number>
  uSteamBoost: THREE.UniformNode<'float', number>
  uCozySteam: THREE.UniformNode<'float', number>
  uDaylight: THREE.UniformNode<'float', number>
  uInteriorGlow: THREE.UniformNode<'float', number>
}): THREE.MeshBasicNodeMaterial {
  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true
  })

  const steamUv = uv()
  const cozy = shared.uCozySteam.clamp(0.0, 1.0)
  const boost = shared.uSteamBoost.clamp(0.0, 1.0)
  const riseRate = float(0.9).add(cozy.mul(0.32)).add(boost.mul(0.35))

  // Gentle horizontal plume sway that widens gracefully as wisps ascend
  const swayA = sin(steamUv.y.mul(7.5).sub(shared.uTime.mul(2.35))).mul(float(0.13).add(steamUv.y.mul(0.08)))
  const swayB = sin(steamUv.y.mul(11.5).sub(shared.uTime.mul(3.15)).add(1.8)).mul(0.09)
  const centerX = abs(steamUv.x.sub(0.5).add(swayA)).mul(2.0)
  const plumeHalfW = mix(float(0.58), float(0.94), steamUv.y)
  const fadeX = float(1.0).sub(smoothstep(float(0.0), plumeHalfW, centerX))
  const fadeY = smoothstep(float(0.0), float(0.22), steamUv.y).mul(
    float(1.0).sub(smoothstep(float(0.30), float(1.0), steamUv.y))
  )

  const wispPrimary = tslFbm3(
    vec2(steamUv.x.mul(3.2).add(swayA), steamUv.y.mul(4.8).sub(shared.uTime.mul(riseRate)))
  )
  const wispSecondary = tslFbm3(
    vec2(
      steamUv.x.mul(5.4).add(swayB).add(2.3),
      steamUv.y.mul(6.8).sub(shared.uTime.mul(riseRate.mul(1.28)))
    )
  )
  const wispBlend = mix(wispPrimary, wispSecondary, float(0.35).add(cozy.mul(0.15)))
  const loThresh = float(0.42).sub(cozy.mul(0.08))
  const hiThresh = float(0.78).sub(cozy.mul(0.06))
  const wispMask = smoothstep(loThresh, hiThresh, wispBlend)

  // Subtle warm amber lamp catchlight at dusk/night or rainy cozy cabin
  const duskWarmth = float(1.0)
    .sub(shared.uDaylight.clamp(0.0, 1.0))
    .mul(shared.uInteriorGlow.clamp(0.0, 1.0))
    .mul(0.55)
    .add(cozy.mul(0.22))
    .clamp(0.0, 0.72)
  mat.colorNode = mix(color('#f5efe6'), color('#ffe4be'), duskWarmth)

  const opacityGain = float(0.012).add(cozy.mul(0.024)).add(boost.mul(0.32))
  mat.opacityNode = fadeX.mul(fadeX).mul(fadeY).mul(wispMask).mul(opacityGain).clamp(0.0, 0.58)

  return mat
}

/**
 * Two crossed vertical steam planes merged into a single BufferGeometry (4 triangles, 1 draw call)
 * so rising tea/coffee wisps stay visible from every oblique seat and window camera angle.
 */
export function createCrossedSteamGeometry(width: number, height: number): THREE.BufferGeometry {
  const a = new THREE.PlaneGeometry(width, height)
  const b = new THREE.PlaneGeometry(width, height)
  b.rotateY(Math.PI * 0.38)
  const merged = mergeGeometries([a, b], false)
  a.dispose()
  b.dispose()
  return merged ?? new THREE.PlaneGeometry(width, height)
}
