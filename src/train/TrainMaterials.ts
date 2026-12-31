import { cabinLayout, DEFAULT_PLAYER_TRAIN_ID } from '../rolling-stock/playerFleet'
import type { FleetModelId, InteriorPaletteSpec } from '../rolling-stock/TrainModelSpec'
import { getTrainModelSpec } from '../rolling-stock/TrainModelRegistry'
import * as THREE from 'three/webgpu'
import {
  abs,
  cameraPosition,
  color,
  cos,
  diffuseColor,
  float,
  Fn,
  fract,
  mix,
  modelWorldMatrixInverse,
  normalView,
  normalWorld,
  positionLocal,
  positionViewDirection,
  positionWorld,
  pow,
  reflect,
  sin,
  smoothstep,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor
} from 'three/tsl'
import { tslFbm3, tslNoise2D } from '../core/tslNoise'
import { clonePbrSetWithRepeat, getLoadedPbrLibrary } from '../core/pbrLibrary'

import { CANONICAL_CABIN_STYLE } from './cabinThemes'
import { applyPaintFinish, createSkyReflectionUniforms, type SkyReflectionUniforms } from './paintFinish'
import {
  buildBeverageSteamMaterial,
  buildWetWindowRainEffect,
  buildWindowCondensationEffect
} from './windowWeatherFx'

export const HEADLIGHT_BEAM_LENGTH_M = 30.0

const LACQUERED = /^(ext_(slate|slate_dark|swiss_red|swiss_white|champagne)|liv_(?!collector).*)$/
const CAB_GLASS = /^(driver_glass|cab_night_glass)$/

/**
 * Opaque exterior shell/body/underframe/gangway material keys that must cast shadows onto the
 * ballast, track bed, and ground in both WINDOW and EXTERIOR views so the train never casts a
 * hollow roof-only shadow with sunlit gaps underneath.
 */
export function isExteriorShadowHullKey(key: string): boolean {
  return (
    LACQUERED.test(key) ||
    key === 'ext_ivory' ||
    key === 'matte_aluminum' ||
    key === 'ext_dark_steel' ||
    key === 'cast_iron' ||
    key === 'ext_rubber'
  )
}

export interface CutawayPartUniforms {
  roof: THREE.UniformNode<'float', number>
  wallLeft: THREE.UniformNode<'float', number>
  wallRight: THREE.UniformNode<'float', number>
}

export interface TrainSharedUniforms extends SkyReflectionUniforms {
  uTime: THREE.UniformNode<'float', number>
  uInteriorGlow: THREE.UniformNode<'float', number>
  uStoveGlow: THREE.UniformNode<'float', number>
  uFrostAmount: THREE.UniformNode<'float', number>
  uSnowFlecks: THREE.UniformNode<'float', number>
  uRainGlass: THREE.UniformNode<'float', number>
  uRainSlipstream: THREE.UniformNode<'float', number>
  uRainFlowSpeed: THREE.UniformNode<'float', number>
  uWindowCondensation: THREE.UniformNode<'float', number>
  uTunnelGlassMask: THREE.UniformNode<'float', number>
  uIsInteriorView: THREE.UniformNode<'float', number>
  uSunbeamStrength: THREE.UniformNode<'float', number>
  uHeadlightBeam: THREE.UniformNode<'float', number>
  uConsistReversed: THREE.UniformNode<'float', number>
  uSteamBoost: THREE.UniformNode<'float', number>
  uCozySteam: THREE.UniformNode<'float', number>
  uSkyHorizon: THREE.UniformNode<'color', THREE.Color>
  uDaylight: THREE.UniformNode<'float', number>
}

/**
 * Enforce Overland's strict opaque-when-closed cutaway contract:
 * - `opacity >= 0.99` => `transparent = false, depthWrite = true` (zero water/fog depth fighting)
 * - `opacity < 0.99` => `transparent = true, depthWrite = false` (matches boot cutaway-mid pipeline warmup!)
 * - `opacity <= 0.03` => `node.visible = false`
 */
export function applyCutawayOpacityState(
  node: THREE.Object3D | null,
  uOpacity: THREE.UniformNode<'float', number>,
  targetOpacity: number,
  dt = 1 / 60
): number {
  const clampedTarget = Number.isFinite(targetOpacity)
    ? THREE.MathUtils.clamp(targetOpacity, 0, 1)
    : 1.0
  const alpha = dt > 0 ? 1 - Math.exp(-10.5 * Math.min(dt, 0.1)) : 1.0
  const next =
    Math.abs(clampedTarget - uOpacity.value) < 0.004
      ? clampedTarget
      : THREE.MathUtils.lerp(uOpacity.value, clampedTarget, alpha)

  uOpacity.value = next
  if (!node) return next

  const wantVisible = next > 0.03
  const wantTransparent = next < 0.99
  node.visible = wantVisible

  node.traverse((c) => {
    if (c instanceof THREE.Mesh && c.material) {
      const m = c.material as THREE.MeshStandardNodeMaterial
      if (m.userData?.alwaysTransparent) {
        m.transparent = true
        m.depthWrite = false
        return
      }
      if (m.transparent !== wantTransparent) {
        // Three.js WebGPU keys render pipelines on `transparent` directly;
        // do NOT set `m.needsUpdate = true` or WebGPU will discard & recompile WGSL every switch!
        m.transparent = wantTransparent
      }
      m.depthWrite = !wantTransparent
      c.castShadow = next > 0.55 && c.userData.baseCastShadow !== false
    }
  })
  return next
}

/**
 * Pure TSL tactile cabin window glazing shader:
 * - Physical Fresnel reflection of sky horizon
 * - Delicate crystalline frost tucked strictly into window corners & tight perimeter (central 82% crystal clear!)
 * - View-dependent cabin seat/pillar ghosts and faint warm lamp reflection near glass edges
 * - Tiny glinting exterior snow/rain flecks drifting gently across the outer pane
 * - Warm amber interior emissive glow visible from exterior at dusk/night
 * - Smooth cutaway opacity gating
 */
/**
 * Daylight-aware emissive scale for tabletop lantern glass / filament so it reads sculpted & warm
 * at bright noon without clipping peach-white, and cozy glowing amber at dusk/night.
 */
export function computeLanternEmissiveScale(daylightFactor: number): number {
  const d = Math.max(0, Math.min(1, daylightFactor))
  return 0.92 + (0.18 - 0.92) * d
}

/**
 * Light bounced around the carriage (window daylight by day, the cabin lamps by night), added to cabin surfaces as
 * emission scaled by their own diffuse albedo. Scene hemisphere and sky environment light ignore the roof, so without
 * this the cabin reads cold and dim; the roof also occludes half of that sky light (`aoNode`).
 */
export function applyCabinCeilingFill(mat: THREE.MeshStandardNodeMaterial, shared: TrainSharedUniforms): void {
  const day = shared.uDaylight.clamp(0.0, 1.0)
  const facingCeiling = mix(float(0.45), float(1.0), normalWorld.y.mul(0.5).add(0.5))
  const bounceTint = mix(color('#ffcf96'), color('#fff0dc'), day)
  const strength = mix(shared.uInteriorGlow.mul(0.14), float(0.85), day)
  mat.emissiveNode = diffuseColor.rgb.mul(bounceTint).mul(facingCeiling).mul(strength)
  mat.aoNode = float(0.65)
}

function cabinWindowGhost(shared: TrainSharedUniforms, palette: InteriorPaletteSpec) {
  const centre = new THREE.Vector3()
  const paneCentre = uniform(centre).onObjectUpdate(({ object }) => {
    const geometry = (object as THREE.Mesh).geometry
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    return geometry.boundingBox?.getCenter(centre) ?? centre.set(0, 0, 0)
  })
  return Fn(() => {
    const view = cameraPosition.sub(positionWorld).normalize().toVar()
    const facing = abs(normalWorld.dot(view)).clamp(0, 1).toVar()
    // Assets.dequantizeLoadedScene bakes the leaf transform: glazing vertices are carriage-local metres.
    const ray = reflect(view.negate(), normalWorld).transformDirection(modelWorldMatrixInverse).toVar()
    // Keep Z in the carriage frame: re-centring every pane slides the reflected furniture
    // to a new origin at each opening. Only Y follows the row's floor/window height.
    const pane = vec2(positionLocal.y.sub(paneCentre.y), positionLocal.z).toVar()
    const across = ray.x.negate().max(0.08).toVar()
    // A single cabin plane keeps seat crowns, bolsters and wall piers at one coherent depth.
    // Its mirrored image has positive virtual depth behind the glass, never a surface UV offset.
    const cabin = pane.add(ray.yz.mul(float(0.85).div(across))).toVar()
    const bay = abs(fract(cabin.y.div(2.2).add(0.5)).sub(0.5)).mul(2.2).toVar()
    const seatEdge = abs(bay.sub(0.78)).toVar()
    const crown = smoothstep(-1.04, -0.94, cabin.x)
      .mul(float(1).sub(smoothstep(-0.14, -0.04, cabin.x))).toVar()
    const seatWidth = float(1).sub(smoothstep(0.30, 0.36, seatEdge)).toVar()
    const seat = crown.mul(seatWidth).toVar()
    const headrest = smoothstep(-0.43, -0.34, cabin.x).toVar()
    const bolster = smoothstep(0.12, 0.23, seatEdge).toVar()
    const pillar = smoothstep(0.76, 0.82, bay)
      .mul(smoothstep(-1.2, -1.08, cabin.x))
      .mul(float(1).sub(smoothstep(0.55, 0.67, cabin.x))).toVar()
    const radiance = mix(color(palette.upholsteryHex), color(palette.headrestAccentHex), headrest.max(bolster))
      .mul(seat.mul(1.15))
      .add(color(palette.wallHex).mul(pillar.mul(0.32))).toVar()
    // Two glass-air faces (n ~= 1.5): Schlick Fresnel with internal bounces, capped to preserve the view.
    const interfaceReflectance = pow(float(1).sub(facing), 5).mul(0.96).add(0.04).toVar()
    const reflectance = interfaceReflectance.mul(2).div(interfaceReflectance.add(1)).min(0.18)
      .mul(shared.uDaylight.mul(0.75).add(shared.uInteriorGlow.mul(0.35)).clamp(0, 1))
      .mul(shared.uIsInteriorView).toVar()
    return vec4(radiance.mul(reflectance), seat.max(pillar).mul(reflectance))
  })()
}

export function createWindowGlazingMaterial(
  shared: TrainSharedUniforms,
  uPartOpacity: THREE.UniformNode<'float', number>,
  isSkylight = false,
  palette = getTrainModelSpec(DEFAULT_PLAYER_TRAIN_ID).interiorPalette
): THREE.MeshPhysicalNodeMaterial {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    color: '#1e2e3b',
    roughness: 0.08,
    metalness: 0.16,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  mat.userData.alwaysTransparent = true

  const viewDir = cameraPosition.sub(positionWorld).normalize()
  const ndotv = abs(normalWorld.dot(viewDir)).clamp(0.0, 1.0)
  const fresnel = pow(float(1.0).sub(ndotv), float(3.4)).clamp(0.0, 1.0)

  // Delicate crystalline frost tucked strictly into corners & tight window seal perimeter!
  const paneUv = uv()
  const edgeX = abs(paneUv.x.sub(0.5)).mul(2.0)
  const edgeY = abs(paneUv.y.sub(0.5)).mul(2.0)
  const edgeDist = edgeX.max(edgeY)
  const cornerProd = edgeX.mul(edgeY)
  const frostMacro = tslFbm3(paneUv.mul(11.0).add(vec2(1.7, 3.3)))
  const frostCrystal = tslFbm3(paneUv.mul(36.0).add(vec2(5.1, -2.4)))
  const cornerFrost = smoothstep(
    float(0.56),
    float(0.96),
    cornerProd.mul(1.08).add(frostMacro.mul(0.28).sub(0.06))
  )
  const sealFrost = smoothstep(
    float(0.84),
    float(1.0),
    edgeDist.add(frostMacro.mul(0.14).sub(0.05))
  )
  const frostRing = cornerFrost
    .max(sealFrost.mul(0.85))
    .mul(frostCrystal.mul(0.45).add(0.65))
    .mul(shared.uFrostAmount)
    .clamp(0.0, 0.88)

  // Tiny crisp glinting exterior snow flecks (strictly during snowfall & outside tunnels)
  const fleckUv = vec2(paneUv.x.mul(135.0), paneUv.y.mul(72.0).add(shared.uTime.mul(0.18)))
  const fleckA = smoothstep(float(0.925), float(0.988), tslNoise2D(fleckUv))
  const fleckB = smoothstep(
    float(0.935),
    float(0.992),
    tslNoise2D(vec2(paneUv.x.mul(220.0).add(7.3), paneUv.y.mul(115.0).add(shared.uTime.mul(0.32))))
  )
  const snowFlecks = fleckA
    .mul(0.55)
    .add(fleckB.mul(0.85))
    .mul(shared.uSnowFlecks)
    .mul(shared.uTunnelGlassMask)
    .clamp(0.0, 0.45)

  // Slipstream-angled procedural raindrop beads & rivulet streaks (gravity + train-speed airflow; 0 in dry weather & tunnels)
  const rainFx = buildWetWindowRainEffect(shared, isSkylight)
  const rainStreaks = rainFx.totalRainMask
  const rainBeads = rainFx.beadHeadMask

  // Subtle lower-sill interior condensation fog (0 in dry clear weather & skylights; central 70%+ stays clear)
  const condensation = buildWindowCondensationEffect(shared.uWindowCondensation, isSkylight)

  // Separate interior (`window`) vs exterior (`exterior` / `platform` / `cabin`) optical behavior:
  // Inside `window` view, keep the centre clear; reflected cabin silhouettes add local attenuation below.
  // Warm lamp reflection remains faint and restricted to the edges.
  const isInterior = shared.uIsInteriorView.clamp(0.0, 1.0)
  const isExterior = float(1.0).sub(isInterior)

  const edgeOnlyMask = smoothstep(float(0.68), float(0.98), edgeDist)
  const lampGhostDist = paneUv.sub(vec2(0.84, 0.24)).mul(vec2(1.4, 1.6)).length()
  const lampGhostRaw = float(1.0)
    .sub(smoothstep(float(0.04), float(0.28), lampGhostDist))
    .mul(edgeOnlyMask)
    .mul(shared.uInteriorGlow)
    .mul(isSkylight ? 0.0 : 0.065)
  const edgeWarmReflect = smoothstep(float(0.76), float(1.0), edgeDist)
    .mul(fresnel.mul(0.45).add(0.25))
    .mul(shared.uInteriorGlow)
    .mul(isSkylight ? 0.02 : 0.065)

  const glassBody = mix(color('#070b10'), color('#1f2a27'), isInterior)
  const glassTint = mix(glassBody, shared.uSkyHorizon, fresnel.mul(0.55).add(0.08))
  const frostTint = mix(color('#d2e4f4'), color('#eef6fc'), frostCrystal)

  const fritZone = smoothstep(float(0.88), float(0.985), edgeDist)
  const fritCell = fract(paneUv.mul(vec2(168.0, 84.0))).sub(0.5).length()
  const fritRadius = fritZone.mul(0.8)
  const frit = float(1.0).sub(smoothstep(fritRadius.sub(0.05), fritRadius.add(0.05), fritCell)).mul(step(float(0.02), fritZone))

  const duskMask = float(1.0).sub(shared.uDaylight).clamp(0.0, 1.0)
  const condTint = mix(
    mix(color('#c6d6e2'), shared.uSkyHorizon, float(0.42)),
    color('#eadbc8'),
    duskMask.mul(shared.uInteriorGlow.clamp(0.0, 1.0)).mul(0.45)
  )
  const rainCol = mix(color('#9eb4c6'), color('#ddeaf5'), rainBeads.mul(0.55))

  let surfaceCol = mix(glassTint, frostTint, frostRing.mul(0.82))
  surfaceCol = mix(surfaceCol, condTint, condensation.mul(0.68))
  surfaceCol = mix(surfaceCol, color('#f5f9ff'), snowFlecks.mul(0.62))
  surfaceCol = mix(surfaceCol, rainCol, rainStreaks.mul(0.44))
  surfaceCol = mix(surfaceCol, color('#0b0c0d'), frit)
  mat.colorNode = surfaceCol
  mat.roughnessNode = mix(
    float(0.06),
    float(0.54),
    frostRing.max(condensation.mul(0.88)).max(snowFlecks.mul(0.35)).max(frit)
  )
  // Suppress direct & IBL GGX pinpoint specular in interior (`window`) view so cabin PointLights
  // (`rigLampA/B`) never burn a phantom glowing orb onto the outside scenery; artistic Fresnel
  // and cabin reflections are synthesized in `emissiveNode`. Exterior views keep full PBR glint.
  mat.specularIntensityNode = isExterior
  mat.metalnessNode = isExterior.mul(0.16)

  // Physically grounded exterior coach window optics:
  // - Vertical cabin depth profile (bright overhead ceiling lighting strip near top, darker seat-back silhouettes below)
  // - Proper Fresnel transmission attenuation (grazing angles reflect the sky cleanly instead of glowing like flat mustard stickers!)
  const extInteriorGrad = smoothstep(float(0.08), float(0.82), paneUv.y).mul(0.55).add(0.45)
  const extSeatBand = mix(float(0.56), float(1.0), smoothstep(float(0.28), float(0.56), paneUv.y))
  const extBayVar = sin(positionLocal.z.mul(1.15)).mul(0.14).add(0.86)
  const extTransmit = float(1.0).sub(fresnel.mul(0.72)).clamp(0.18, 1.0)
  const warmGlowStrength = shared.uInteriorGlow
    .mul(duskMask.mul(0.86).add(0.02))
    .mul(isSkylight ? 0.50 : 1.0)
    .mul(isExterior)
    .mul(extInteriorGrad)
    .mul(extSeatBand)
    .mul(extBayVar)
    .mul(extTransmit)
  const extSkyRefl = mix(color('#2d435a'), shared.uSkyHorizon.mul(1.15), fresnel.mul(0.75).add(0.15))
    .mul(fresnel.mul(0.42).mul(shared.uDaylight.mul(0.75).add(0.20)).mul(isExterior))
  const interiorEdgeCol = color('#ffca78').mul(lampGhostRaw.add(edgeWarmReflect).mul(0.65))
  const rainGlintTint = mix(
    shared.uSkyHorizon.mul(0.85).add(color('#dcebf8').mul(0.45)),
    color('#ffe4b8'),
    duskMask.mul(shared.uInteriorGlow.clamp(0.0, 1.0)).mul(0.45)
  )
  const precipGlintCol = mix(color('#dcebf8'), color('#ffe4b8'), shared.uInteriorGlow.mul(0.35))
    .mul(snowFlecks.mul(0.22))
    .add(rainGlintTint.mul(rainStreaks.mul(0.08).add(rainBeads.mul(0.17))))
    .add(condTint.mul(condensation.mul(mix(float(0.07), float(0.14), isInterior)).mul(shared.uDaylight.mul(0.55).add(shared.uInteriorGlow.clamp(0.0, 1.0).mul(0.45)))))
  const cabinReflDir = reflect(viewDir.negate(), normalWorld)
  const ceilingStrip = smoothstep(float(0.4), float(0.47), cabinReflDir.y).mul(
    float(1.0).sub(smoothstep(float(0.53), float(0.6), cabinReflDir.y))
  )
  const cabinReflCol = mix(color('#2b2622'), color('#bfae98'), smoothstep(float(-0.15), float(0.35), cabinReflDir.y))
    .add(color('#fff1d8').mul(ceilingStrip.mul(1.4)))
    .mul(mix(float(0.55), float(1.0), smoothstep(float(0.2), float(0.45), abs(fract(cabinReflDir.z.mul(1.6).add(0.3)).sub(0.5)))))
  const cabinRefl = duskMask
    .mul(isInterior)
    .mul(shared.uInteriorGlow.clamp(0.0, 1.2))
    .mul(isSkylight ? 0.4 : 1.0)
  const daylight = shared.uDaylight.clamp(0.0, 1.0)
  const wallBands = mix(float(0.6), float(1.0), smoothstep(float(0.2), float(0.45), abs(fract(cabinReflDir.z.mul(1.6).add(0.3)).sub(0.5))))
  const dayReflCol = mix(color('#0c0d0e'), color('#d4d8da'), smoothstep(float(-0.05), float(0.3), cabinReflDir.y))
    .add(color('#ffffff').mul(ceilingStrip.mul(1.2)))
    .mul(wallBands)
  const dayRefl = daylight.mul(isInterior).mul(fresnel.mul(0.9).add(0.15)).mul(isSkylight ? 0.3 : 1.0).mul(float(1.0).sub(frit))
  const glazingEmission = color('#ffc476')
    .mul(warmGlowStrength.mul(0.74))
    .add(extSkyRefl)
    .add(interiorEdgeCol)
    .add(precipGlintCol)
    .add(cabinReflCol.mul(cabinRefl.mul(1.8)))
    .add(dayReflCol.mul(dayRefl.mul(3.0)))
    .mul(float(1.0).sub(frit))

  // Cabin ghosts replace a little transmission, as dielectric glass does, without a render pass.
  const ghost = isSkylight ? vec4(0) : cabinWindowGhost(shared, palette)
  const clearGlass = float(1).sub(frit)
  const fritRim = frit.mul(clearGlass).mul(4)
  const fritSheen = color(palette.wallHex).mul(fritRim.mul(fresnel.mul(0.025).add(0.012)))
    .mul(shared.uDaylight.add(shared.uInteriorGlow).clamp(0, 1)).mul(isInterior)
  // Clear central glazing; only the reflected silhouettes attenuate the exterior a little more.
  const baseAlpha = mix(float(isSkylight ? 0.14 : 0.34), mix(float(isSkylight ? 0.04 : 0.014), float(isSkylight ? 0.05 : 0.035), daylight), isInterior)
  const fresnelAlpha = fresnel.mul(mix(float(0.32), float(0.022), isInterior))
  const frostAlpha = frostRing.mul(mix(float(0.52), float(0.34), isInterior))
  const paneAlpha = baseAlpha
    .add(fresnelAlpha)
    .add(frostAlpha)
    .add(condensation.mul(mix(float(0.20), float(0.25), isInterior)))
    .add(snowFlecks.mul(0.14))
    .add(rainStreaks.mul(mix(float(0.14), float(0.10), isInterior)))
    .add(rainBeads.mul(mix(float(0.12), float(0.15), isInterior)))
    .add(lampGhostRaw.mul(0.85))
    .add(edgeWarmReflect.mul(0.65))
    .add(warmGlowStrength.mul(0.34))
    .add(cabinRefl.mul(fresnel.mul(0.25).add(0.13)))
    .add(dayRefl.mul(0.04))
    .add(ghost.a.mul(clearGlass))
    .clamp(0.0, 0.88)
    .max(frit.mul(0.96))
  mat.opacityNode = paneAlpha.mul(uPartOpacity)
  // Normal alpha blending already multiplies emission by paneAlpha. Divide out that factor
  // so a 4% Fresnel reflection is not accidentally reduced to 4% of 4% again.
  mat.emissiveNode = glazingEmission
    .add(ghost.rgb.mul(mix(float(0.08), float(1), clearGlass)).div(paneAlpha.max(0.02)))
    .add(fritSheen)

  return mat
}

/**
 * Create a cutaway-capable PBR material bound to a specific structural opacity uniform.
 * Starts strictly opaque (`transparent: false, depthWrite: true`).
 */
export function createCutawayStandardMaterial(
  params: {
    color: string
    roughness: number
    metalness: number
    side?: THREE.Side
  },
  uOpacity: THREE.UniformNode<'float', number>
): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({
    color: params.color,
    roughness: params.roughness,
    metalness: params.metalness,
    side: params.side ?? THREE.FrontSide,
    transparent: false,
    depthWrite: true
  })
  mat.opacityNode = uOpacity
  return mat
}

/**
 * Shared Contemporary Swiss / Nordic Non-Wood PBR palette & TSL materials for the 16-car express.
 */
export class TrainMaterialPalette {
  public readonly shared: TrainSharedUniforms
  private readonly lacquers = new Map<string, THREE.MeshStandardNodeMaterial>()

  // Exterior & mechanical materials (non-cutaway structural parts)
  public readonly bodySlate: THREE.MeshStandardNodeMaterial
  public readonly bodySlateDark: THREE.MeshStandardNodeMaterial
  public readonly bodyIvory: THREE.MeshStandardNodeMaterial
  public readonly swissRed: THREE.MeshStandardNodeMaterial
  public readonly swissWhite: THREE.MeshStandardNodeMaterial
  public readonly brass: THREE.MeshStandardNodeMaterial
  public readonly darkSteel: THREE.MeshStandardNodeMaterial
  public readonly wheelSteel: THREE.MeshStandardNodeMaterial
  public readonly rubberGangway: THREE.MeshStandardNodeMaterial

  // 100% Non-Wood Authentic SBB Giruno & Speisewagen interior materials
  public readonly walnut: THREE.MeshStandardNodeMaterial
  public readonly seatVeneer: THREE.MeshStandardNodeMaterial
  public readonly windowLiner: THREE.MeshStandardNodeMaterial
  public readonly windowGasket: THREE.MeshStandardNodeMaterial
  public readonly sillPlenum: THREE.MeshStandardNodeMaterial
  public readonly sillGrille: THREE.MeshStandardNodeMaterial
  public readonly oakFloor: THREE.MeshStandardNodeMaterial
  public readonly creamCeiling: THREE.MeshStandardNodeMaterial
  public readonly acousticPanel: THREE.MeshStandardNodeMaterial
  public readonly rugNordic: THREE.MeshStandardNodeMaterial
  public readonly velvetTerracotta: THREE.MeshStandardNodeMaterial
  public readonly velvetForest: THREE.MeshStandardNodeMaterial
  public readonly headrestAccent: THREE.MeshStandardNodeMaterial
  public readonly linenCream: THREE.MeshStandardNodeMaterial
  public readonly sleeperPrivacyLinen: THREE.MeshStandardNodeMaterial
  public readonly nordicDuvet: THREE.MeshStandardNodeMaterial
  public readonly charcoalWool: THREE.MeshStandardNodeMaterial
  public readonly castIron: THREE.MeshStandardNodeMaterial
  public readonly ceramicCream: THREE.MeshStandardNodeMaterial
  public readonly bookCover: THREE.MeshStandardNodeMaterial
  public readonly espressoChrome: THREE.MeshStandardNodeMaterial
  public readonly bistroAubergine: THREE.MeshStandardNodeMaterial
  public readonly bistroGranite: THREE.MeshStandardNodeMaterial
  public readonly bistroTableWhite: THREE.MeshStandardNodeMaterial
  public readonly bistroTableGrey: THREE.MeshStandardNodeMaterial
  public readonly girunoTableGrey: THREE.MeshStandardNodeMaterial
  public readonly bistroBenchAnthracite: THREE.MeshStandardNodeMaterial
  public readonly bistroChairCognac: THREE.MeshStandardNodeMaterial
  public readonly amberWindowLamp: THREE.MeshStandardNodeMaterial
  public readonly frostedGlass: THREE.MeshStandardNodeMaterial
  public readonly clearPartitionGlass: THREE.MeshStandardNodeMaterial
  public readonly nightjetCollarGrey: THREE.MeshStandardNodeMaterial
  public readonly nightjetWaterBlue: THREE.MeshStandardNodeMaterial
  public readonly nightjetAlcoveLed: THREE.MeshStandardNodeMaterial
  public readonly cabConsoleGlow: THREE.MeshStandardNodeMaterial
  public readonly matteSlate: THREE.MeshStandardNodeMaterial
  public readonly pastryGolden: THREE.MeshStandardNodeMaterial

  // Emissive & TSL animated materials
  public readonly lampShadeWarm: THREE.MeshStandardNodeMaterial
  public readonly lampFilament: THREE.MeshStandardNodeMaterial
  public readonly coveLedWarm: THREE.MeshStandardNodeMaterial
  public readonly floorLedDot: THREE.MeshStandardNodeMaterial
  public readonly doorReadyLed: THREE.MeshStandardNodeMaterial
  public readonly headlampLens: THREE.MeshStandardNodeMaterial
  public readonly tailLampLens: THREE.MeshStandardNodeMaterial
  public readonly headlampTopBar: THREE.MeshStandardNodeMaterial
  /** Red lamps that are dark at the front of the train */
  public readonly tailOnlyLead: THREE.MeshStandardNodeMaterial
  public readonly tailOnlyRear: THREE.MeshStandardNodeMaterial
  public readonly rearTopBar: THREE.MeshStandardNodeMaterial
  public readonly stoveEmber: THREE.MeshStandardNodeMaterial
  public readonly steamMat: THREE.MeshBasicNodeMaterial
  public readonly headlightConeMat: THREE.MeshBasicNodeMaterial
  public readonly sunbeamMat: THREE.MeshBasicNodeMaterial
  public readonly dustMoteMat: THREE.MeshBasicNodeMaterial

  // Canonical SBB Giruno non-wood mineral/terrazzo/rug/cove colors
  private readonly uMineralDark = uniform(new THREE.Color(CANONICAL_CABIN_STYLE.mineralDark))
  private readonly uMineralLight = uniform(new THREE.Color(CANONICAL_CABIN_STYLE.mineralLight))
  private readonly uFloorDark = uniform(new THREE.Color(CANONICAL_CABIN_STYLE.floorDark))
  private readonly uFloorLight = uniform(new THREE.Color(CANONICAL_CABIN_STYLE.floorLight))
  private readonly uRugDark = uniform(new THREE.Color(CANONICAL_CABIN_STYLE.rugDark))
  private readonly uRugLight = uniform(new THREE.Color(CANONICAL_CABIN_STYLE.rugLight))
  private readonly uCoveGlow = uniform(new THREE.Color(CANONICAL_CABIN_STYLE.coveGlow))

  get spec() { return getTrainModelSpec(this.modelId) }
  get cabin() { return cabinLayout(this.modelId) }
  get swiss() { return this.modelId === DEFAULT_PLAYER_TRAIN_ID }

  constructor(public readonly modelId: FleetModelId = DEFAULT_PLAYER_TRAIN_ID, shared?: TrainSharedUniforms) {
    this.shared = shared ?? {
      uTime: uniform(0.0),
      uInteriorGlow: uniform(1.0),
      uStoveGlow: uniform(1.0),
      uFrostAmount: uniform(0.45),
      uSnowFlecks: uniform(0.8),
      uRainGlass: uniform(0.0),
      uRainSlipstream: uniform(0.0),
      uRainFlowSpeed: uniform(0.48),
      uWindowCondensation: uniform(0.0),
      uTunnelGlassMask: uniform(1.0),
      uIsInteriorView: uniform(1.0),
      uSunbeamStrength: uniform(0.65),
      uHeadlightBeam: uniform(0.0),
      uConsistReversed: uniform(0.0),
      uSteamBoost: uniform(0.0),
      uCozySteam: uniform(0.0),
      ...createSkyReflectionUniforms(),
      uSkyHorizon: uniform(new THREE.Color('#d8b48e')),
      uDaylight: uniform(0.75)
    }

    const pbr = getLoadedPbrLibrary()
    const aluPbr = clonePbrSetWithRepeat(pbr?.brushedAluminum, 1.6, 1.6)
    const mineralPbr = clonePbrSetWithRepeat(pbr?.mineralComposite, 1.0, 1.0)
    const ceilingPbr = clonePbrSetWithRepeat(pbr?.perforatedCeiling, 1.4, 1.4)
    const woolPbr = clonePbrSetWithRepeat(pbr?.kvadratWool, 3.0, 3.0)
    // Metre UVs: 96 yarns × 6 repeats = 1.7 mm yarn pitch.
    const sbbDotPbr = clonePbrSetWithRepeat(pbr?.sbbDottedFabric, 6.0, 6.0)
    const moquettePbr = clonePbrSetWithRepeat(pbr?.kvadratWool, 12.0, 12.0)
    const shadePbr = clonePbrSetWithRepeat(pbr?.kvadratWool, 2.2, 2.2)
    const privacyLinenPbr = clonePbrSetWithRepeat(pbr?.kvadratWool, 4.2, 4.2)

    // Authentic SBB Giruno Glacier-White Aluminum Composite Hull (`01-ext-giruno-rabe501.jpg`)
    this.bodySlate = this.lacquer('#eef2f6', this.spec.exteriorLivery.bodyMetalness)
    // Jet-Black Continuous Panoramic Window Band, Ceramic Frit & Roof Shroud
    this.bodySlateDark = this.lacquer('#14181e')
    // Brushed Satin Anodized Aluminum Exterior Trim
    this.bodyIvory = new THREE.MeshStandardNodeMaterial({
      color: '#cfd7df',
      map: aluPbr.albedo,
      normalMap: aluPbr.normal,
      normalScale: new THREE.Vector2(0.52, 0.52),
      roughnessMap: aluPbr.roughness,
      roughness: aluPbr.roughness ? 1.0 : 0.28,
      metalness: 0.82
    })
    // Iconic SBB Signal Red (#DF001B) Roof-to-Nose Smile & Full-Height Plug Doors!
    this.swissRed = this.lacquer('#df001b')
    // Pure White Swiss Cross Nose Emblem & Crisp White `1` Headrest Class Numeral
    this.swissWhite = this.lacquer('#f7f9fb')
    // Interior Brushed Satin Anodized Aluminum Trim (canonical SBB Giruno palette)
    this.brass = new THREE.MeshStandardNodeMaterial({
      color: CANONICAL_CABIN_STYLE.metalTrim,
      map: aluPbr.albedo,
      normalMap: aluPbr.normal,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughnessMap: aluPbr.roughness,
      roughness: aluPbr.roughness ? 1.0 : 0.28,
      metalness: 0.84
    })
    this.darkSteel = new THREE.MeshStandardNodeMaterial({
      color: '#232931',
      normalMap: aluPbr.normal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: aluPbr.roughness,
      roughness: aluPbr.roughness ? 1.3 : 0.48,
      metalness: 0.78
    })
    this.wheelSteel = new THREE.MeshStandardNodeMaterial({
      color: '#58626e',
      normalMap: aluPbr.normal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: aluPbr.roughness,
      roughness: aluPbr.roughness ? 0.96 : 0.30,
      metalness: 0.90
    })
    this.rubberGangway = new THREE.MeshStandardNodeMaterial({
      color: '#171b20',
      roughness: 0.90,
      metalness: 0.04
    })

    // Matte Architectural Mineral-Composite Cladding, Tables, Shells & Sleeping Pods (100% NON-WOOD!)
    this.walnut = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      normalMap: mineralPbr.normal,
      normalScale: new THREE.Vector2(0.62, 0.62),
      roughnessMap: mineralPbr.roughness,
      roughness: mineralPbr.roughness ? 1.0 : 0.56,
      metalness: 0.02
    })
    const mineralCloud = tslFbm3(vec2(positionLocal.z.mul(1.8), positionLocal.y.mul(2.4)))
    const themedMineral = mix(this.uMineralDark, this.uMineralLight, mineralCloud.mul(0.65).add(0.2))
    if (pbr?.mineralComposite.albedo) {
      const mineralSample = texture(pbr.mineralComposite.albedo, uv().mul(vec2(1.0, 1.0))).rgb
      this.walnut.colorNode = themedMineral.mul(mineralSample.mul(1.08))
    } else {
      this.walnut.colorNode = themedMineral
    }

    this.seatVeneer = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      normalMap: mineralPbr.normal,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.44,
      metalness: 0.0
    })
    this.seatVeneer.name = 'SeatShellVeneer'
    const veneerAcross = positionLocal.x.add(positionLocal.z)
    const veneerWarp = tslFbm3(vec2(positionLocal.y.mul(1.4), veneerAcross.mul(2.6)))
    const veneerRing = fract(
      veneerAcross.mul(34.0).add(veneerWarp.mul(5.5)).add(sin(positionLocal.y.mul(2.1).add(veneerAcross.mul(3.0))).mul(0.5))
    )
    const veneerLine = smoothstep(float(0.0), float(0.18), veneerRing).mul(
      float(1.0).sub(smoothstep(float(0.5), float(1.0), veneerRing))
    )
    const veneerFigure = tslFbm3(vec2(veneerAcross.mul(7.0), positionLocal.y.mul(0.8)))
    const veneerPores = tslNoise2D(vec2(veneerAcross.mul(96.0), positionLocal.y.mul(14.0)))
    this.seatVeneer.colorNode = mix(
      color('#a8977f'),
      color('#d9ccb6'),
      veneerLine.mul(0.35).add(veneerFigure.mul(0.3)).add(0.35).clamp(0.0, 1.0)
    ).mul(veneerPores.mul(0.06).add(0.97))
    this.seatVeneer.roughnessNode = mix(float(0.36), float(0.52), float(1.0).sub(veneerLine).mul(0.7).add(veneerPores.mul(0.3)))

    this.windowLiner = new THREE.MeshStandardNodeMaterial({
      color: CANONICAL_CABIN_STYLE.wallComposite,
      normalMap: mineralPbr.normal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: mineralPbr.roughness,
      roughness: mineralPbr.roughness ? 0.82 : 0.6,
      metalness: 0.0,
      side: THREE.DoubleSide
    })
    this.windowLiner.colorNode = color(CANONICAL_CABIN_STYLE.wallComposite).mul(vertexColor().x)
    this.windowGasket = new THREE.MeshStandardNodeMaterial({
      color: '#16181b',
      roughness: 0.62,
      metalness: 0.0,
      side: THREE.DoubleSide
    })
    this.sillPlenum = new THREE.MeshStandardNodeMaterial({ color: '#040507', roughness: 1.0, metalness: 0.0 })
    this.sillGrille = new THREE.MeshStandardNodeMaterial({
      color: '#9ca8b0',
      roughness: 0.30,
      metalness: 0.72
    })


    this.sillGrille.colorNode = color('#9ca8b0').mul(vertexColor().r)

    // Dark Speckled Acoustic Quartz-Terrazzo Composite Train Flooring (100% NON-WOOD!)
    const carpetPbr = clonePbrSetWithRepeat(pbr?.kvadratWool, 6.0, 6.0)
    this.oakFloor = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      normalMap: carpetPbr.normal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: carpetPbr.roughness,
      roughness: carpetPbr.roughness ? 1.0 : 0.95,
      metalness: 0.0
    })
    const carpetWear = tslFbm3(vec2(positionLocal.x.mul(0.6), positionLocal.z.mul(0.35)))
    const carpetBase = mix(this.uFloorDark, this.uFloorLight, carpetWear.mul(0.25).add(0.2))
    if (pbr?.kvadratWool.albedo) {
      const pile = texture(pbr.kvadratWool.albedo, uv().mul(vec2(6.0, 6.0))).rgb
      this.oakFloor.colorNode = carpetBase.mul(pile.mul(1.2))
    } else {
      this.oakFloor.colorNode = carpetBase
    }

    // Micro-Perforated Acoustic Aluminum Ceiling Panels (canonical SBB Giruno palette)
    this.creamCeiling = new THREE.MeshStandardNodeMaterial({
      color: CANONICAL_CABIN_STYLE.ceilingPanel,
      map: ceilingPbr.albedo,
      normalMap: ceilingPbr.normal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: ceilingPbr.roughness,
      roughness: ceilingPbr.roughness ? 1.0 : 0.42,
      metalness: 0.45
    })

    // Micro-Ribbed Kvadrat Wool-Felt Acoustic Wall Baffles (canonical SBB Giruno palette)
    this.acousticPanel = new THREE.MeshStandardNodeMaterial({
      color: CANONICAL_CABIN_STYLE.acousticPanel,
      map: woolPbr.albedo,
      normalMap: woolPbr.normal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: woolPbr.roughness,
      roughness: woolPbr.roughness ? 1.0 : 0.90,
      metalness: 0.0
    })

    // Technical Woven Acoustic Aisle Runner Rug (live themeable Kvadrat wool weave)
    this.rugNordic = new THREE.MeshStandardNodeMaterial({
      color: '#3f4854',
      normalMap: woolPbr.normal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: woolPbr.roughness,
      roughness: woolPbr.roughness ? 1.0 : 0.90,
      metalness: 0.0
    })
    const rugWeave = sin(positionLocal.z.mul(18.0)).mul(0.5).add(0.5)
    if (pbr?.kvadratWool.albedo) {
      const rugTex = texture(pbr.kvadratWool.albedo, uv().mul(vec2(3.0, 3.0))).rgb
      this.rugNordic.colorNode = mix(this.uRugDark, this.uRugLight, rugWeave.mul(0.32)).mul(rugTex.mul(1.16))
    } else {
      this.rugNordic.colorNode = mix(this.uRugDark, this.uRugLight, rugWeave.mul(0.32))
    }

    // Authentic SBB Giruno Dotted Technical Rail Wool Upholstery & Signature SBB Red Headrest Antimacassar!
    this.velvetTerracotta = new THREE.MeshStandardNodeMaterial({
      color: CANONICAL_CABIN_STYLE.upholsteryPrimary,
      map: sbbDotPbr.albedo ?? woolPbr.albedo,
      normalMap: sbbDotPbr.normal ?? woolPbr.normal,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: sbbDotPbr.roughness ?? woolPbr.roughness,
      roughness: sbbDotPbr.roughness ? 1.0 : 0.88,
      metalness: 0.0
    })
    this.velvetForest = new THREE.MeshStandardNodeMaterial({
      color: CANONICAL_CABIN_STYLE.upholsterySecondary,
      map: sbbDotPbr.albedo ?? woolPbr.albedo,
      normalMap: sbbDotPbr.normal ?? woolPbr.normal,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughnessMap: sbbDotPbr.roughness ?? woolPbr.roughness,
      roughness: sbbDotPbr.roughness ? 1.0 : 0.88,
      metalness: 0.0
    })
    this.headrestAccent = new THREE.MeshStandardNodeMaterial({
      color: '#d60b22',
      map: moquettePbr.albedo,
      normalMap: moquettePbr.normal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: moquettePbr.roughness,
      roughness: moquettePbr.roughness ? 1.0 : 0.90,
      metalness: 0.0
    })
    this.linenCream = new THREE.MeshStandardNodeMaterial({
      color: CANONICAL_CABIN_STYLE.shade,
      map: shadePbr.albedo,
      normalMap: shadePbr.normal,
      normalScale: new THREE.Vector2(0.70, 0.70),
      roughnessMap: shadePbr.roughness,
      roughness: shadePbr.roughness ? 0.96 : 0.84,
      metalness: 0.0,
      side: THREE.DoubleSide
    })
    // Refined fine-scale matte acoustic linen for Car 04 & Car 05 corridor-side privacy curtains
    this.sleeperPrivacyLinen = new THREE.MeshStandardNodeMaterial({
      color: CANONICAL_CABIN_STYLE.privacyLinen,
      map: privacyLinenPbr.albedo,
      normalMap: privacyLinenPbr.normal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: privacyLinenPbr.roughness,
      roughness: privacyLinenPbr.roughness ? 0.96 : 0.90,
      metalness: 0.0,
      side: THREE.DoubleSide
    })
    this.nordicDuvet = new THREE.MeshStandardNodeMaterial({
      color: '#f5f6f8',
      map: shadePbr.albedo,
      normalMap: shadePbr.normal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: shadePbr.roughness,
      roughness: shadePbr.roughness ? 0.96 : 0.88,
      metalness: 0.0
    })
    this.charcoalWool = new THREE.MeshStandardNodeMaterial({
      color: '#39424b',
      map: woolPbr.albedo,
      normalMap: woolPbr.normal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: woolPbr.roughness,
      roughness: woolPbr.roughness ? 1.0 : 0.90,
      metalness: 0.0
    })
    this.castIron = new THREE.MeshStandardNodeMaterial({
      color: '#22272f',
      normalMap: aluPbr.normal,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughnessMap: aluPbr.roughness,
      roughness: aluPbr.roughness ? 1.3 : 0.46,
      metalness: 0.72
    })
    this.ceramicCream = new THREE.MeshStandardNodeMaterial({
      color: '#eff1f4',
      roughness: 0.30,
      metalness: 0.02
    })
    this.bookCover = new THREE.MeshStandardNodeMaterial({
      color: '#2e3c48',
      map: shadePbr.albedo,
      normalMap: shadePbr.normal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.78,
      metalness: 0.02
    })
    this.espressoChrome = new THREE.MeshStandardNodeMaterial({
      color: '#d4dce4',
      map: aluPbr.albedo,
      normalMap: aluPbr.normal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: aluPbr.roughness,
      roughness: aluPbr.roughness ? 0.72 : 0.18,
      metalness: 0.94
    })
    // Authentic SBB Giruno Bistro & IC2000 Speisewagen Materials (`05` & `06`)
    this.bistroAubergine = new THREE.MeshStandardNodeMaterial({
      color: '#4f2f42',
      map: mineralPbr.albedo,
      normalMap: mineralPbr.normal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: mineralPbr.roughness,
      roughness: mineralPbr.roughness ? 0.95 : 0.54,
      metalness: 0.04
    })
    this.bistroGranite = new THREE.MeshStandardNodeMaterial({
      color: '#171b20',
      normalMap: mineralPbr.normal,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.14,
      metalness: 0.08
    })
    this.bistroTableWhite = new THREE.MeshStandardNodeMaterial({
      color: '#f2f4f7',
      map: mineralPbr.albedo,
      normalMap: mineralPbr.normal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: mineralPbr.roughness,
      roughness: mineralPbr.roughness ? 0.76 : 0.36,
      metalness: 0.02
    })
    this.bistroTableGrey = new THREE.MeshStandardNodeMaterial({
      color: '#cfd4da',
      map: mineralPbr.albedo,
      normalMap: mineralPbr.normal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: mineralPbr.roughness,
      roughness: mineralPbr.roughness ? 0.74 : 0.36,
      metalness: 0.02
    })
    this.girunoTableGrey = new THREE.MeshStandardNodeMaterial({
      color: '#9197a0',
      map: mineralPbr.albedo,
      normalMap: mineralPbr.normal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: mineralPbr.roughness,
      roughness: mineralPbr.roughness ? 0.74 : 0.36,
      metalness: 0.04
    })
    this.bistroBenchAnthracite = new THREE.MeshStandardNodeMaterial({
      color: '#2b3038',
      normalMap: woolPbr.normal,
      normalScale: new THREE.Vector2(0.36, 0.36),
      roughness: 0.54,
      metalness: 0.02
    })
    this.bistroChairCognac = new THREE.MeshStandardNodeMaterial({
      color: '#934c2e',
      map: woolPbr.albedo,
      normalMap: woolPbr.normal,
      normalScale: new THREE.Vector2(0.60, 0.60),
      roughness: 0.56,
      metalness: 0.02
    })
    this.amberWindowLamp = new THREE.MeshStandardNodeMaterial({
      color: '#ffb948',
      roughness: 0.24,
      metalness: 0.0,
      side: THREE.DoubleSide
    })
    this.amberWindowLamp.emissiveNode = color('#ff9820').mul(this.shared.uInteriorGlow.mul(2.8))
    this.frostedGlass = new THREE.MeshStandardNodeMaterial({
      color: '#dce6ee',
      roughness: 0.34,
      metalness: 0.06,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      side: THREE.DoubleSide
    })
    this.frostedGlass.name = 'frosted_glass'
    this.frostedGlass.userData.alwaysTransparent = true

    this.clearPartitionGlass = new THREE.MeshStandardNodeMaterial({
      color: '#dcebf5',
      roughness: 0.08,
      metalness: 0.14,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide
    })
    this.clearPartitionGlass.name = 'glass_clear'
    this.clearPartitionGlass.userData.alwaysTransparent = true

    // Authentic Nightjet New Generation Sleeper & Mini Cabin materials (`07`–`10`)
    this.nightjetCollarGrey = new THREE.MeshStandardNodeMaterial({
      color: '#7c848d',
      map: mineralPbr.albedo,
      normalMap: mineralPbr.normal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: mineralPbr.roughness,
      roughness: mineralPbr.roughness ? 0.88 : 0.46,
      metalness: 0.06
    })
    this.nightjetWaterBlue = new THREE.MeshStandardNodeMaterial({
      color: '#52aedc',
      roughness: 0.14,
      metalness: 0.02,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    })
    this.nightjetWaterBlue.userData.alwaysTransparent = true
    this.nightjetAlcoveLed = new THREE.MeshStandardNodeMaterial({
      color: '#dce8ff',
      roughness: 0.20,
      metalness: 0.0
    })
    this.nightjetAlcoveLed.emissiveNode = color('#8eb4ff').mul(
      this.shared.uInteriorGlow
        .mul(float(0.28).add(this.shared.uStoveGlow.mul(0.84)))
        .mul(mix(float(2.4), float(1.15), this.shared.uDaylight))
    )
    this.cabConsoleGlow = new THREE.MeshStandardNodeMaterial({
      color: '#88d2f4',
      roughness: 0.18,
      metalness: 0.0
    })
    this.cabConsoleGlow.emissiveNode = color('#74d4ff').mul(float(2.4))
    this.matteSlate = new THREE.MeshStandardNodeMaterial({
      color: '#2a2e33',
      normalMap: woolPbr.normal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: woolPbr.roughness,
      roughness: woolPbr.roughness ? 0.72 : 0.62,
      metalness: 0.0
    })
    this.pastryGolden = new THREE.MeshStandardNodeMaterial({
      color: '#c48646',
      roughness: 0.66,
      metalness: 0.0
    })

    // Warm frosted opal-glass table lamp shade & inner LED diffuser core (dimmed by day to prevent peach-white clipping!)
    const lampDayDim = mix(float(0.92), float(0.18), this.shared.uDaylight.clamp(0.0, 1.0))
    this.lampShadeWarm = new THREE.MeshStandardNodeMaterial({
      color: '#f2e4cc',
      roughness: 0.36,
      metalness: 0.0,
      side: THREE.DoubleSide
    })
    this.lampShadeWarm.emissiveNode = color('#ffb85c').mul(this.shared.uInteriorGlow.mul(lampDayDim))

    this.lampFilament = new THREE.MeshStandardNodeMaterial({
      color: '#ffe8c2',
      roughness: 0.15,
      metalness: 0.0
    })
    this.lampFilament.emissiveNode = color('#ffd288').mul(
      this.shared.uInteriorGlow.mul(mix(float(1.40), float(0.28), this.shared.uDaylight.clamp(0.0, 1.0)))
    )

    // Recessed 2700K–3000K indirect linear architectural cove LED strips (modulated by Lamps + Ambient Glow!)
    this.coveLedWarm = new THREE.MeshStandardNodeMaterial({
      color: '#fff5e4',
      roughness: 0.24,
      metalness: 0.0
    })
    const coveBoost = float(0.62).add(this.shared.uStoveGlow.mul(0.32))
    this.coveLedWarm.emissiveNode = this.uCoveGlow.mul(
      this.shared.uInteriorGlow.mul(coveBoost).mul(mix(float(1.12), float(0.42), this.shared.uDaylight))
    )

    // Subtle floor-level aisle pathway guidance LED dots
    this.floorLedDot = new THREE.MeshStandardNodeMaterial({
      color: '#fff5e4',
      roughness: 0.20,
      metalness: 0.0
    })
    this.floorLedDot.emissiveNode = this.uCoveGlow.mul(
      this.shared.uInteriorGlow.mul(coveBoost).mul(mix(float(0.85), float(0.32), this.shared.uDaylight))
    )

    // Subtle Swiss illuminated door-ready status strip
    this.doorReadyLed = new THREE.MeshStandardNodeMaterial({
      color: '#dcf8e4',
      roughness: 0.20,
      metalness: 0.0
    })
    this.doorReadyLed.emissiveNode = color('#7cf2a8').mul(float(1.8))

    // Crisp contemporary Swiss LED DRL / headlamps & crimson horizontal tail lightbar
    this.headlampLens = new THREE.MeshStandardNodeMaterial({
      color: '#f6f9ff',
      roughness: 0.10,
      metalness: 0.10
    })
    const rev = this.shared.uConsistReversed
    const whiteLamp = color('#f4f7ff').mul(float(3.8))
    const redLamp = color('#ff3026').mul(float(3.0))
    this.headlampLens.colorNode = mix(color('#f6f9ff'), color('#c22026'), rev)
    this.headlampLens.emissiveNode = mix(whiteLamp, redLamp, rev)

    this.tailLampLens = new THREE.MeshStandardNodeMaterial({
      color: '#c22026',
      roughness: 0.16,
      metalness: 0.10
    })
    this.tailLampLens.colorNode = mix(color('#c22026'), color('#f6f9ff'), rev)
    this.tailLampLens.emissiveNode = mix(redLamp, whiteLamp, rev)

    this.headlampTopBar = new THREE.MeshStandardNodeMaterial({ color: '#f6f9ff', roughness: 0.10, metalness: 0.10 })
    this.headlampTopBar.colorNode = mix(color('#f6f9ff'), color('#2a2f36'), rev)
    this.headlampTopBar.emissiveNode = whiteLamp.mul(float(1.0).sub(rev))
    this.rearTopBar = new THREE.MeshStandardNodeMaterial({ color: '#2a2f36', roughness: 0.10, metalness: 0.10 })
    this.rearTopBar.colorNode = mix(color('#2a2f36'), color('#f6f9ff'), rev)
    this.rearTopBar.emissiveNode = whiteLamp.mul(rev)
    const tailOnly = (lit: THREE.Node<'float'>) => {
      const lens = new THREE.MeshStandardNodeMaterial({ color: '#5c1518', roughness: 0.14, metalness: 0.10 })
      lens.colorNode = mix(color('#5c1518'), color('#c22026'), lit)
      lens.emissiveNode = redLamp.mul(lit)
      return lens
    }
    this.tailOnlyLead = tailOnly(rev)
    this.tailOnlyRear = tailOnly(float(1.0).sub(rev))

    // Warm pulsing architectural vapor/linear ambient light console glow
    this.stoveEmber = new THREE.MeshStandardNodeMaterial({
      color: '#2e221b',
      roughness: 0.45,
      metalness: 0.0
    })
    const emberPulse = sin(this.shared.uTime.mul(3.4))
      .mul(0.14)
      .add(sin(this.shared.uTime.mul(7.2).add(positionLocal.z.mul(10.0))).mul(0.08))
      .add(0.90)
    this.stoveEmber.emissiveNode = color('#ff8a36').mul(
      emberPulse
        .mul(this.shared.uStoveGlow)
        .mul(mix(float(0.92), float(0.18), this.shared.uDaylight.clamp(0.0, 1.0)))
    )

    // Delicate rising coffee/tea steam wisps (weather + cabin warmth responsive, zero textures)
    this.steamMat = buildBeverageSteamMaterial(this.shared)

    // Soft additive locomotive volumetric headlight cone + illuminated drifting snowflakes sparkling inside the beam!
    this.headlightConeMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false
    })
    const beamUv = uv()
    const beamAlong = positionLocal.z.div(HEADLIGHT_BEAM_LENGTH_M).clamp(0.0, 1.0)
    const lensEntry = smoothstep(float(0.0), float(0.05), beamAlong)
    const lengthFalloff = pow(float(1.0).sub(beamAlong), float(2.4))
    const beamSparkleA = smoothstep(
      float(0.84),
      float(0.96),
      tslNoise2D(vec2(beamUv.x.mul(24.0).add(this.shared.uTime.mul(0.45)), beamUv.y.mul(16.0).sub(this.shared.uTime.mul(3.2))))
    )
    const beamSparkleB = smoothstep(
      float(0.86),
      float(0.97),
      tslNoise2D(vec2(beamUv.x.mul(44.0).sub(this.shared.uTime.mul(0.6)), beamUv.y.mul(28.0).sub(this.shared.uTime.mul(4.6))))
    )
    const beamSnow = beamSparkleA.mul(0.75).add(beamSparkleB.mul(0.95)).mul(this.shared.uSnowFlecks)
    const baseBeamColor = mix(color('#fff2d2'), color('#ffd694'), beamAlong)
    this.headlightConeMat.colorNode = baseBeamColor.add(color('#fff7e2').mul(beamSnow.mul(1.35)))
    const beamFacing = abs(normalView.dot(positionViewDirection)).clamp(0.0, 1.0)
    this.headlightConeMat.opacityNode = lensEntry
      .mul(lengthFalloff)
      .mul(pow(beamFacing, float(1.6)))
      .mul(this.shared.uHeadlightBeam.add(beamSnow.mul(this.shared.uHeadlightBeam).mul(1.45)))
      .clamp(0.0, 0.48)

    // Subtle warm golden-hour volumetric sunlight shafts slanting inside the panoramic lounge!
    this.sunbeamMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      forceSinglePass: true,
      side: THREE.DoubleSide,
      fog: false
    })
    const sbUv = uv()
    const sbEdgeX = float(1.0).sub(smoothstep(float(0.08), float(0.5), abs(sbUv.x.sub(0.5))))
    const sbEdgeY = smoothstep(float(0.0), float(0.28), sbUv.y).mul(
      float(1.0).sub(smoothstep(float(0.32), float(1.0), sbUv.y))
    )
    const sbShimmer = sin(sbUv.x.mul(12.0).add(this.shared.uTime.mul(0.35))).mul(0.14).add(0.86)
    const sbToCamera = cameraPosition.sub(positionWorld)
    const sbNearFade = smoothstep(float(1.2), float(3.4), sbToCamera.length())
    const sbFaceOn = abs(normalWorld.dot(sbToCamera.normalize())).clamp(0.0, 1.0)
    const sbEdgeOnFade = smoothstep(float(0.15), float(0.55), sbFaceOn)
    this.sunbeamMat.colorNode = color('#fff3e2')
    this.sunbeamMat.opacityNode = sbEdgeX
      .mul(sbEdgeY)
      .mul(sbShimmer)
      .mul(sbNearFade)
      .mul(sbEdgeOnFade)
      .mul(this.shared.uSunbeamStrength)
      .mul(0.11)
      .clamp(0.0, 0.14)

    // Delicate floating warm golden dust motes drifting slowly through the cabin sunlight shafts!
    this.dustMoteMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      forceSinglePass: true,
      side: THREE.DoubleSide,
      fog: false
    })
    const dmUv = uv().sub(0.5).mul(2.0)
    const dmR = dmUv.length()
    const dmGlow = float(1.0).sub(smoothstep(float(0.05), float(1.0), dmR))
    const dmDriftX = sin(this.shared.uTime.mul(0.55).add(positionLocal.z.mul(2.4))).mul(0.06)
    const dmDriftY = cos(this.shared.uTime.mul(0.42).add(positionLocal.x.mul(3.1))).mul(0.05)
    const dmDriftZ = sin(this.shared.uTime.mul(0.38).add(positionLocal.y.mul(2.7))).mul(0.06)
    this.dustMoteMat.positionNode = positionLocal.add(vec3(dmDriftX, dmDriftY, dmDriftZ))
    const dmTwinkle = sin(this.shared.uTime.mul(1.6).add(positionLocal.z.mul(5.3))).mul(0.35).add(0.65)
    this.dustMoteMat.colorNode = color('#ffe3a8')
    this.dustMoteMat.opacityNode = dmGlow
      .mul(dmGlow)
      .mul(dmTwinkle)
      .mul(this.shared.uSunbeamStrength.mul(0.65).add(this.shared.uInteriorGlow.mul(0.28)))
      .mul(0.42)
      .clamp(0.0, 0.55)

    if (!this.swiss) {
      const { exteriorLivery: paint, interiorPalette: cabin } = this.spec
      this.bodySlate.color.set(paint.bodyHex)
      this.bodySlateDark.color.set(paint.windowBandHex)
      this.swissRed.color.set(paint.accentStripeHex)
      this.headrestAccent.color.set(cabin.headrestAccentHex)
      this.brass.color.set(cabin.trimMetalHex)
      // The perforated ceiling belongs to the Giruno. The other saloons have smooth panels.
      this.creamCeiling.color.set(cabin.wallHex)
      this.creamCeiling.map = this.creamCeiling.normalMap = this.creamCeiling.roughnessMap = null
      this.creamCeiling.roughness = 0.5
      this.creamCeiling.metalness = 0
      this.velvetTerracotta.color.set(cabin.upholsteryHex)
      this.velvetForest.color.set(cabin.secondUpholsteryHex ?? cabin.upholsteryHex).multiplyScalar(.84)
      this.bistroBenchAnthracite.color.set(cabin.upholsteryHex)
      this.bistroAubergine.color.set(paint.accentStripeHex)
      this.uMineralLight.value.set(cabin.wallHex)
      this.uMineralDark.value.set(cabin.wallHex).multiplyScalar(.8)
      this.uFloorDark.value.set(cabin.floorHex)
      this.uFloorLight.value.set(cabin.floorHex).multiplyScalar(1.5)
      this.uRugDark.value.set(cabin.rugHex ?? cabin.floorHex)
      this.uRugLight.value.copy(this.uRugDark.value).multiplyScalar(1.6)
    }

    for (const mat of [
      this.walnut,
      this.seatVeneer,
      this.oakFloor,
      this.rugNordic,
      this.velvetTerracotta,
      this.velvetForest,
      this.headrestAccent,
      this.girunoTableGrey,
      this.acousticPanel,
      this.brass,
      this.linenCream,
      this.creamCeiling,
      this.matteSlate,
      this.windowLiner,
      this.windowGasket,
      this.sillGrille
    ]) {
      applyCabinCeilingFill(mat, this.shared)
    }
  }

  /**
   * Bind semantic material slots on a cloned Blender GLB (non-cutaway) to canonical TSL
   * palette materials while preserving custom Blender PBR roughness/metalness for bespoke props.
   */
  public bindGlbMaterials(
    root: THREE.Object3D,
    options?: {
      upholsteryVariant?: 'primary' | 'secondary'
      interactiveKind?: 'lamp' | 'stove' | 'curtain' | 'tea'
    }
  ): void {
    const windowGlass = createWindowGlazingMaterial(this.shared, uniform(1.0), false, this.spec.interiorPalette)
    const skyGlass = createWindowGlazingMaterial(this.shared, uniform(1.0), true, this.spec.interiorPalette)

    if (options?.interactiveKind) {
      root.userData.interactiveKind = options.interactiveKind
    }

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      if (options?.interactiveKind) {
        obj.userData.interactiveKind = options.interactiveKind
      }
      const src = Array.isArray(obj.material) ? obj.material[0] : obj.material
      if (!src) return
      const key = (src.name || '').toLowerCase().replace(/\.\d+$/, '')

      if (key === 'theme_wood' && this.spec.interiorPalette.woodVeneer) {
        obj.material = this.seatVeneer
        obj.castShadow = false
      } else if (key === 'theme_wood' || key === 'theme_wainscot') {
        obj.material = this.walnut
        obj.castShadow = false
      } else if (key === 'theme_floor') {
        obj.material = this.oakFloor
        obj.castShadow = false
      } else if (key === 'theme_rug') {
        obj.material = this.rugNordic
        obj.castShadow = false
      } else if (key === 'theme_upholstery_primary') {
        obj.material =
          options?.upholsteryVariant === 'secondary'
            ? this.velvetForest
            : this.velvetTerracotta
        obj.castShadow = false
      } else if (key === 'theme_upholstery_secondary') {
        obj.material = this.velvetForest
        obj.castShadow = false
      } else if (key === 'theme_headrest_accent') {
        obj.material = this.headrestAccent
        obj.castShadow = false
      } else if (key === 'bistro_aubergine') {
        obj.material = this.bistroAubergine
        obj.castShadow = false
      } else if (key === 'bistro_granite') {
        obj.material = this.bistroGranite
        obj.castShadow = false
      } else if (key === 'bistro_table_white') {
        obj.material = this.bistroTableWhite
        obj.castShadow = false
      } else if (key === 'bistro_table_grey') {
        obj.material = this.bistroTableGrey
        obj.castShadow = false
      } else if (key === 'giruno_table_grey') {
        obj.material = this.girunoTableGrey
        obj.castShadow = false
      } else if (key === 'bistro_bench_anthracite') {
        obj.material = this.bistroBenchAnthracite
        obj.castShadow = false
      } else if (key === 'bistro_chair_cognac') {
        obj.material = this.bistroChairCognac
        obj.castShadow = false
      } else if (key === 'amber_window_lamp') {
        obj.material = this.amberWindowLamp
        obj.castShadow = false
      } else if (key === 'theme_acoustic_panel') {
        obj.material = this.acousticPanel
        obj.castShadow = false
      } else if (key === 'theme_brass') {
        obj.material = this.brass
        obj.castShadow = false
      } else if (key === 'theme_curtain') {
        obj.material = this.linenCream
        obj.castShadow = false
      } else if (key === 'theme_ceiling') {
        obj.material = this.creamCeiling
        obj.castShadow = false
      } else if (key === 'frosted_glass') {
        obj.material = this.frostedGlass
        obj.castShadow = false
      } else if (key === 'lamp_shade_warm') {
        obj.material = this.lampShadeWarm
        obj.castShadow = false
      } else if (key === 'lamp_filament') {
        obj.material = this.lampFilament
        obj.castShadow = false
      } else if (key === 'cove_led_warm') {
        obj.material = this.coveLedWarm
        obj.castShadow = false
      } else if (key === 'floor_led_dot') {
        obj.material = this.floorLedDot
        obj.castShadow = false
      } else if (key === 'door_ready_led') {
        obj.material = this.doorReadyLed
        obj.castShadow = false
      } else if (key === 'stove_ember') {
        obj.material = this.stoveEmber
        obj.castShadow = false
      } else if (key === 'headlamp_lens') {
        obj.material = this.headlampLens
        obj.castShadow = false
      } else if (key === 'headlamp_white') {
        obj.material = this.headlampTopBar
        obj.castShadow = false
      } else if (key === 'taillamp_red') {
        obj.material = this.tailOnlyLead
        obj.castShadow = false
      } else if (key === 'taillamp_lens') {
        obj.material = this.tailLampLens
        obj.castShadow = false
      } else if (key === 'glass_window') {
        obj.material = windowGlass
        obj.castShadow = false
      } else if (key === 'glass_skylight') {
        obj.material = skyGlass
        obj.castShadow = false
      } else if (key === 'ext_slate') {
        obj.material = this.bodySlate
        obj.castShadow = true
      } else if (key === 'ext_slate_dark') {
        obj.material = this.bodySlateDark
        obj.castShadow = true
      } else if (key === 'ext_swiss_red' || key === 'ext_champagne') {
        obj.material = this.swissRed
        obj.castShadow = true
      } else if (key === 'ext_swiss_white') {
        obj.material = this.swissWhite
        obj.castShadow = true
      } else if (key === 'ext_ivory' || key === 'matte_aluminum') {
        obj.material = this.bodyIvory
        obj.castShadow = true
      } else if (key === 'ext_dark_steel' || key === 'cast_iron') {
        obj.material = this.darkSteel
        obj.castShadow = true
      } else if (key === 'ext_wheel_steel') {
        obj.material = this.wheelSteel
        obj.castShadow = false
      } else if (key === 'espresso_chrome') {
        obj.material = this.espressoChrome
        obj.castShadow = false
      } else if (key === 'nordic_duvet' || key === 'wool_cream') {
        obj.material = this.nordicDuvet
        obj.castShadow = false
      } else if (key === 'nordic_charcoal_wool' || key === 'wool_stripe') {
        obj.material = this.charcoalWool
        obj.castShadow = false
      } else if (key === 'nightjet_collar_grey') {
        obj.material = this.nightjetCollarGrey
        obj.castShadow = false
      } else if (key === 'nightjet_water_blue') {
        obj.material = this.nightjetWaterBlue
        obj.castShadow = false
      } else if (key === 'nightjet_alcove_led') {
        obj.material = this.nightjetAlcoveLed
        obj.castShadow = false
      } else if (key === 'cab_console_glow') {
        obj.material = this.cabConsoleGlow
        obj.castShadow = false
      } else if (key === 'matte_slate') {
        obj.material = this.matteSlate
        obj.castShadow = false
      } else if (key === 'pastry_golden') {
        obj.material = this.pastryGolden
        obj.castShadow = false
      } else if (key === 'ext_rubber') {
        obj.material = this.rubberGangway
        obj.castShadow = true
      } else if (key === 'book_cover') {
        obj.material = this.bookCover
        obj.castShadow = false
      } else if (key === 'glass_clear') {
        obj.material = this.clearPartitionGlass
        obj.castShadow = false
      } else if (key.startsWith('endwall_') || key === 'headrest_embroidery') {
        obj.material = this.trimOf(src as THREE.MeshStandardMaterial, key)
        obj.castShadow = false
      } else {
        if (LACQUERED.test(key) || CAB_GLASS.test(key)) obj.material = this.lacquerOf(src as THREE.MeshStandardMaterial, key)
        obj.castShadow = isExteriorShadowHullKey(key)
      }
    })
  }

  private lacquer(hex: string, flake = 0): THREE.MeshStandardNodeMaterial {
    const mat = new THREE.MeshStandardNodeMaterial({ color: hex })
    applyPaintFinish(mat, this.shared, { flake })
    return mat
  }

  /** Cabin trim that keeps the colour of its model file. */
  private trimOf(src: THREE.MeshStandardMaterial, key: string): THREE.MeshStandardNodeMaterial {
    let mat = this.lacquers.get(key)
    if (!mat) {
      mat = new THREE.MeshStandardNodeMaterial({ color: src.color, roughness: src.roughness })
      mat.name = src.name
      applyCabinCeilingFill(mat, this.shared)
      this.lacquers.set(key, mat)
    }
    return mat
  }

  /** The finish for a paint or a cab glass that keeps the colour of its model file. */
  private lacquerOf(src: THREE.MeshStandardMaterial, key: string): THREE.MeshStandardNodeMaterial {
    let mat = this.lacquers.get(key)
    if (!mat) {
      const glass = CAB_GLASS.test(key)
      mat = new THREE.MeshStandardNodeMaterial({ color: glass ? '#0a0e12' : src.color })
      mat.name = src.name
      applyPaintFinish(mat, this.shared, { glass })
      this.lacquers.set(key, mat)
    }
    return mat
  }

  /**
   * Bind cutaway-capable opacity uniforms & live cabin theme tracking onto a cloned coach
   * structural subtree (`roof`, `wall_left`, `wall_right`, `window_left`, `window_right`, or
   * sculpted `curtain-panel.glb`). Starts strictly opaque (`transparent=false, depthWrite=true`).
   */
  public bindCutawayGlbSubtree(
    root: THREE.Object3D,
    uOpacity: THREE.UniformNode<'float', number>,
    options?: {
      isSkylightGlass?: boolean
      interactiveKind?: 'curtain'
    }
  ): void {
    const winMat = createWindowGlazingMaterial(this.shared, uOpacity, false, this.spec.interiorPalette)
    const skyMat = createWindowGlazingMaterial(this.shared, uOpacity, true, this.spec.interiorPalette)
    const cache = new Map<string, THREE.MeshStandardNodeMaterial>()

    if (options?.interactiveKind) {
      root.userData.interactiveKind = options.interactiveKind
    }

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      if (options?.interactiveKind) {
        obj.userData.interactiveKind = options.interactiveKind
      }
      const src = (Array.isArray(obj.material) ? obj.material[0] : obj.material) as
        | THREE.MeshStandardNodeMaterial
        | undefined
      if (!src) return
      const key = (src.name || '').toLowerCase().replace(/\.\d+$/, '')

      if (key === 'glass_skylight' || (options?.isSkylightGlass && key.includes('glass') && key !== 'frosted_glass')) {
        obj.material = skyMat
        obj.castShadow = false
        obj.userData.baseCastShadow = false
        return
      }
      if (key === 'glass_window') {
        obj.material = winMat
        obj.castShadow = false
        obj.userData.baseCastShadow = false
        return
      }
      if (key === 'frosted_glass') {
        const existingFrosted = cache.get('frosted_glass')
        if (existingFrosted) {
          obj.material = existingFrosted
        } else {
          const fm = new THREE.MeshStandardNodeMaterial({
            color: '#dce6ee',
            roughness: 0.34,
            metalness: 0.06,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide
          })
          fm.name = 'frosted_glass'
          fm.userData.alwaysTransparent = true
          fm.opacityNode = float(0.36).mul(uOpacity)
          cache.set('frosted_glass', fm)
          obj.material = fm
        }
        obj.castShadow = false
        obj.userData.baseCastShadow = false
        return
      }

      const isPrimaryCutawayHull = isExteriorShadowHullKey(key)
      const existing = cache.get(key || src.uuid)
      if (existing) {
        obj.material = existing
        obj.castShadow = isPrimaryCutawayHull
        obj.userData.baseCastShadow = isPrimaryCutawayHull
        return
      }

      const pbr = getLoadedPbrLibrary()
      const cutMat = createCutawayStandardMaterial(
        {
          color: `#${(src.color ? src.color.getHexString() : 'ffffff')}`,
          roughness: src.roughness ?? 0.52,
          metalness: src.metalness ?? 0.0,
          side: key === 'theme_curtain' ? THREE.DoubleSide : src.side
        },
        uOpacity
      )
      cutMat.name = src.name

      // Attach shared non-wood Swiss/Nordic KTX2 PBR maps onto cutaway structural walls, roofs, baffles & sunshades!
      if (pbr) {
        if (key === 'ext_ivory' || key === 'ext_dark_steel' || key === 'theme_brass') {
          const s = clonePbrSetWithRepeat(pbr.brushedAluminum, 1.6, 1.6)
          if (key === 'ext_ivory' || key === 'theme_brass') cutMat.map = s.albedo
          cutMat.normalMap = s.normal
          cutMat.normalScale = new THREE.Vector2(0.50, 0.50)
          cutMat.roughnessMap = s.roughness
          if (s.roughness) cutMat.roughness = 1.0
          cutMat.metalness = 0.84
        } else if (this.swiss && (key === 'theme_wainscot' || key === 'theme_wood')) {
          const s = clonePbrSetWithRepeat(pbr.mineralComposite, 1.0, 1.0)
          cutMat.map = s.albedo
          cutMat.normalMap = s.normal
          cutMat.normalScale = new THREE.Vector2(0.62, 0.62)
          cutMat.roughnessMap = s.roughness
          if (s.roughness) cutMat.roughness = 1.0
          cutMat.metalness = 0.02
        } else if (key === 'theme_acoustic_panel') {
          const s = clonePbrSetWithRepeat(pbr.kvadratWool, 3.0, 3.0)
          cutMat.map = s.albedo
          cutMat.normalMap = s.normal
          cutMat.normalScale = new THREE.Vector2(1.0, 1.0)
          cutMat.roughnessMap = s.roughness
          if (s.roughness) cutMat.roughness = 1.0
          cutMat.metalness = 0.0
        } else if (this.swiss && key === 'theme_ceiling') {
          const s = clonePbrSetWithRepeat(pbr.perforatedCeiling, 1.4, 1.4)
          cutMat.map = s.albedo
          cutMat.normalMap = s.normal
          cutMat.normalScale = new THREE.Vector2(0.85, 0.85)
          cutMat.roughnessMap = s.roughness
          if (s.roughness) cutMat.roughness = 1.0
          cutMat.metalness = 0.45
        } else if (key === 'theme_curtain') {
          const s = clonePbrSetWithRepeat(pbr.kvadratWool, 2.2, 2.2)
          cutMat.map = s.albedo
          cutMat.normalMap = s.normal
          cutMat.normalScale = new THREE.Vector2(0.70, 0.70)
          cutMat.roughnessMap = s.roughness
          if (s.roughness) cutMat.roughness = 0.96
          cutMat.metalness = 0.0
        }
      }

      const lacquer = LACQUERED.test(key)
      if (lacquer || CAB_GLASS.test(key)) {
        if (key === 'ext_slate') cutMat.color.copy(this.bodySlate.color)
        else if (key === 'ext_slate_dark') cutMat.color.copy(this.bodySlateDark.color)
        else if (key === 'ext_swiss_red' || key === 'ext_champagne') cutMat.color.copy(this.swissRed.color)
        else if (key === 'ext_swiss_white') cutMat.color.copy(this.swissWhite.color)
        else if (!lacquer) cutMat.color.set('#0a0e12')
        applyPaintFinish(cutMat, this.shared, { glass: !lacquer, flake: key === 'ext_slate' ? this.spec.exteriorLivery.bodyMetalness : 0 })
      } else if (key === 'cove_led_warm') {
        const cutCoveBoost = float(0.62).add(this.shared.uStoveGlow.mul(0.32))
        cutMat.emissiveNode = this.uCoveGlow.mul(
          this.shared.uInteriorGlow.mul(cutCoveBoost).mul(mix(float(1.12), float(0.42), this.shared.uDaylight))
        )
      } else if (key === 'nightjet_alcove_led') {
        cutMat.emissiveNode = color('#8eb4ff').mul(
          this.shared.uInteriorGlow.mul(mix(float(1.25), float(0.55), this.shared.uDaylight))
        )
      } else if (key === 'door_ready_led') {
        cutMat.emissiveNode = color('#7cf2a8').mul(float(1.8))
      } else if (key === 'theme_wainscot' || key === 'theme_wood') {
        cutMat.color.set(this.swiss ? CANONICAL_CABIN_STYLE.wallComposite : this.spec.interiorPalette.wallHex)
        applyCabinCeilingFill(cutMat, this.shared)
      } else if (key === 'theme_brass') {
        cutMat.color.set(this.swiss ? CANONICAL_CABIN_STYLE.metalTrim : this.spec.interiorPalette.trimMetalHex)
        applyCabinCeilingFill(cutMat, this.shared)
      } else if (key === 'theme_curtain') {
        cutMat.color.set(CANONICAL_CABIN_STYLE.shade)
        applyCabinCeilingFill(cutMat, this.shared)
      } else if (key === 'theme_acoustic_panel') {
        cutMat.color.set(CANONICAL_CABIN_STYLE.acousticPanel)
        applyCabinCeilingFill(cutMat, this.shared)
      } else if (key === 'theme_ceiling') {
        cutMat.color.set(this.swiss ? CANONICAL_CABIN_STYLE.ceilingPanel : this.spec.interiorPalette.wallHex)
        applyCabinCeilingFill(cutMat, this.shared)
      }
      cache.set(key || src.uuid, cutMat)
      obj.material = cutMat
      obj.castShadow = isPrimaryCutawayHull
      obj.userData.baseCastShadow = isPrimaryCutawayHull
    })
  }
}
