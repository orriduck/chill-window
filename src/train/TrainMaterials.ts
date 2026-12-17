import * as THREE from 'three/webgpu'
import {
  abs,
  cameraPosition,
  color,
  cos,
  diffuseColor,
  float,
  fract,
  fwidth,
  materialColor,
  mix,
  normalWorld,
  positionLocal,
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

export interface CutawayPartUniforms {
  roof: THREE.UniformNode<'float', number>
  wallLeft: THREE.UniformNode<'float', number>
  wallRight: THREE.UniformNode<'float', number>
}

export interface TrainSharedUniforms {
  uTime: THREE.UniformNode<'float', number>
  uInteriorGlow: THREE.UniformNode<'float', number>
  uStoveGlow: THREE.UniformNode<'float', number>
  uFrostAmount: THREE.UniformNode<'float', number>
  uSnowFlecks: THREE.UniformNode<'float', number>
  uRainGlass: THREE.UniformNode<'float', number>
  uTunnelGlassMask: THREE.UniformNode<'float', number>
  uIsInteriorView: THREE.UniformNode<'float', number>
  uSunbeamStrength: THREE.UniformNode<'float', number>
  uHeadlightBeam: THREE.UniformNode<'float', number>
  uSteamBoost: THREE.UniformNode<'float', number>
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
 * - Faint warm brass-lamp internal reflection ghosting near glass edges
 * - Tiny glinting exterior snow/rain flecks drifting gently across the outer pane
 * - Warm amber interior emissive glow visible from exterior at dusk/night
 * - Smooth cutaway opacity gating
 */
/**
 * Light bounced around the carriage (window daylight by day, the cabin lamps by night), added to cabin surfaces as
 * emission scaled by their own diffuse albedo. Scene hemisphere and sky environment light ignore the roof, so without
 * this the cabin reads cold and dim; the roof also occludes half of that sky light (`aoNode`).
 */
export function applyCabinCeilingFill(mat: THREE.MeshStandardNodeMaterial, shared: TrainSharedUniforms): void {
  const facingCeiling = mix(float(0.45), float(1.0), normalWorld.y.mul(0.5).add(0.5))
  const strength = mix(shared.uInteriorGlow.mul(0.34), float(0.85), shared.uDaylight.clamp(0.0, 1.0))
  mat.emissiveNode = diffuseColor.rgb.mul(color('#fff0dc')).mul(facingCeiling).mul(strength)
  mat.aoNode = float(0.65)
}

/** Window bays repeat every 2.2 m with the window centred on z = k * 2.2 (CarriageBuilder WINDOW_BAY_CENTERS). */
const WALL_BAY_PITCH_M = 2.2
const WALL_FLOOR_Y = 1.08
const WALL_SILL_Y = 1.855

/**
 * Side-wall laminate in coach coordinates (metres; `toCoach` maps the mesh's own space): a panel joint at every pier
 * centre, a slight tone step between panels, laminate grain (fine stipple near the camera, centimetre mottling), and contact shade where the wall
 * meets the floor and under the window sill. Joints and stipple fade out once a pixel covers them, so they never shimmer.
 */
export function applyCabinWallLaminate(mat: THREE.MeshStandardNodeMaterial, shared: TrainSharedUniforms, toCoach: THREE.Matrix4): void {
  const p = uniform(toCoach.clone()).mul(vec4(positionLocal, 1.0)).xyz
  const bay = p.z.sub(WALL_BAY_PITCH_M * 0.5).div(WALL_BAY_PITCH_M)
  const seamDist = abs(fract(bay.add(0.5)).sub(0.5)).mul(WALL_BAY_PITCH_M)
  const px = fwidth(p.z).max(1e-5)
  const seamVis = float(0.004).div(px.max(0.004))
  const groove = float(1.0).sub(smoothstep(float(0.0018), px.add(0.0018), seamDist)).mul(seamVis)
  const lip = smoothstep(float(0.0018), float(0.004), seamDist).mul(float(1.0).sub(smoothstep(float(0.004), px.add(0.0055), seamDist))).mul(seamVis)
  const panelTone = fract(sin(bay.add(0.5).floor().mul(12.9898)).mul(43758.5453)).sub(0.5).mul(0.03).add(1.0)
  const stipple = tslNoise2D(vec2(p.z, p.y).mul(260.0)).sub(0.5).mul(0.05).mul(float(0.002).div(fwidth(p.y).max(0.002)))
    .add(tslNoise2D(vec2(p.z, p.y).mul(38.0).add(vec2(7.3, 1.9))).sub(0.5).mul(0.035))
  const h = p.y.sub(WALL_FLOOR_Y)
  const floorShade = mix(float(0.6), float(1.0), smoothstep(float(0.0), float(0.32), h))
  const belowSill = float(WALL_SILL_Y).sub(p.y)
  const sillShade = mix(float(0.78), float(1.0), smoothstep(float(0.0), float(0.18), belowSill)).max(step(belowSill, float(0.0)))
  const contact = floorShade.mul(sillShade)
  mat.colorNode = materialColor.mul(panelTone.add(stipple).mul(mix(float(1.0), float(0.52), groove)).add(lip.mul(0.05)).mul(contact.mul(0.5).add(0.5)))
  applyCabinCeilingFill(mat, shared)
  mat.aoNode = float(0.65).mul(contact)
}

export function createWindowGlazingMaterial(
  shared: TrainSharedUniforms,
  uPartOpacity: THREE.UniformNode<'float', number>,
  isSkylight = false
): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({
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

  // Subtle vertical animated raindrop streaks gliding down exterior glazing during rain (zero dots, zero inside tunnels!)
  const rainUvA = vec2(paneUv.x.mul(86.0), paneUv.y.mul(11.0).add(shared.uTime.mul(1.75)))
  const rainUvB = vec2(paneUv.x.mul(142.0).add(4.1), paneUv.y.mul(16.0).add(shared.uTime.mul(2.45)))
  const rainStreakA = smoothstep(float(0.88), float(0.985), tslNoise2D(rainUvA))
  const rainStreakB = smoothstep(float(0.90), float(0.99), tslNoise2D(rainUvB))
  const rainStreaks = rainStreakA
    .mul(0.55)
    .add(rainStreakB.mul(0.75))
    .mul(shared.uRainGlass)
    .mul(shared.uTunnelGlassMask)
    .clamp(0.0, 0.42)

  // Separate interior (`window`) vs exterior (`exterior` / `platform` / `cabin`) optical behavior:
  // Inside `window` view, center glass stays crystal-clear (`alpha <= 0.04`, `warmGlowStrength = 0`)
  // with only delicate corner frost & faint edge-only warm lamp reflection (`<= 0.07`)!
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

  let surfaceCol = mix(glassTint, frostTint, frostRing.mul(0.82))
  surfaceCol = mix(surfaceCol, color('#f5f9ff'), snowFlecks.mul(0.62))
  surfaceCol = mix(surfaceCol, color('#cfe0ee'), rainStreaks.mul(0.50))
  surfaceCol = mix(surfaceCol, color('#0b0c0d'), frit)
  mat.colorNode = surfaceCol
  mat.roughnessNode = mix(float(0.06), float(0.52), frostRing.max(snowFlecks.mul(0.35)).max(frit))

  // Warm inviting amber glow strictly on OUTWARD-FACING exterior panes (`isExterior`) at dusk & night!
  const duskMask = float(1.0).sub(shared.uDaylight).clamp(0.0, 1.0)
  const warmGlowStrength = shared.uInteriorGlow
    .mul(duskMask.mul(0.90).add(0.04))
    .mul(isSkylight ? 0.55 : 1.0)
    .mul(isExterior)
  const interiorEdgeCol = color('#ffca78').mul(lampGhostRaw.add(edgeWarmReflect).mul(0.65))
  const precipGlintCol = mix(color('#dcebf8'), color('#ffe4b8'), shared.uInteriorGlow.mul(0.35)).mul(
    snowFlecks.mul(0.22).add(rainStreaks.mul(0.16))
  )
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
  mat.emissiveNode = color('#ffbc68')
    .mul(warmGlowStrength.mul(fresnel.mul(0.35).add(0.42)))
    .add(interiorEdgeCol)
    .add(precipGlintCol)
    .add(cabinReflCol.mul(cabinRefl.mul(1.8)))
    .add(dayReflCol.mul(dayRefl.mul(3.0)))
    .mul(float(1.0).sub(frit))

  // Crystal-clear central window from inside (`baseAlpha = 0.015`, total center alpha <= 0.04 at midnight!)
  // while exterior panes keep rich Fresnel + warm golden cabin glow!
  const baseAlpha = mix(float(isSkylight ? 0.14 : 0.34), mix(float(isSkylight ? 0.04 : 0.014), float(isSkylight ? 0.05 : 0.035), daylight), isInterior)
  const fresnelAlpha = fresnel.mul(mix(float(0.32), float(0.022), isInterior))
  const frostAlpha = frostRing.mul(mix(float(0.52), float(0.34), isInterior))
  const paneAlpha = baseAlpha
    .add(fresnelAlpha)
    .add(frostAlpha)
    .add(snowFlecks.mul(0.14))
    .add(rainStreaks.mul(0.15))
    .add(lampGhostRaw.mul(0.85))
    .add(edgeWarmReflect.mul(0.65))
    .add(warmGlowStrength.mul(0.34))
    .add(cabinRefl.mul(fresnel.mul(0.25).add(0.13)))
    .add(dayRefl.mul(0.04))
    .clamp(0.0, 0.88)
    .max(frit.mul(0.96))
  mat.opacityNode = paneAlpha.mul(uPartOpacity)

  return mat
}

export function createLiveryLetteringMaterial(
  uOpacity?: THREE.UniformNode<'float', number>
): THREE.MeshStandardNodeMaterial | null {
  const tex = getLoadedPbrLibrary()?.liveryLettering
  if (!tex) return null
  const mat = new THREE.MeshStandardNodeMaterial({
    map: tex,
    roughness: 0.3,
    metalness: 0.0,
    alphaTest: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  })
  mat.name = 'ext_livery_lettering'
  if (uOpacity) mat.opacityNode = texture(tex).a.mul(uOpacity)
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
  public readonly windowLiner: THREE.MeshStandardNodeMaterial
  public readonly windowGasket: THREE.MeshStandardNodeMaterial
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

  constructor() {
    this.shared = {
      uTime: uniform(0.0),
      uInteriorGlow: uniform(1.0),
      uStoveGlow: uniform(1.0),
      uFrostAmount: uniform(0.45),
      uSnowFlecks: uniform(0.8),
      uRainGlass: uniform(0.0),
      uTunnelGlassMask: uniform(1.0),
      uIsInteriorView: uniform(1.0),
      uSunbeamStrength: uniform(0.65),
      uHeadlightBeam: uniform(0.0),
      uSteamBoost: uniform(0.0),
      uSkyHorizon: uniform(new THREE.Color('#d8b48e')),
      uDaylight: uniform(0.75)
    }

    const pbr = getLoadedPbrLibrary()
    const extPbr = clonePbrSetWithRepeat(pbr?.exteriorComposite, 0.55, 0.55)
    const aluPbr = clonePbrSetWithRepeat(pbr?.brushedAluminum, 1.6, 1.6)
    const mineralPbr = clonePbrSetWithRepeat(pbr?.mineralComposite, 1.0, 1.0)
    const ceilingPbr = clonePbrSetWithRepeat(pbr?.perforatedCeiling, 1.4, 1.4)
    const woolPbr = clonePbrSetWithRepeat(pbr?.kvadratWool, 3.0, 3.0)
    const sbbDotPbr = clonePbrSetWithRepeat(pbr?.sbbDottedFabric, 3.4, 3.4)
    const shadePbr = clonePbrSetWithRepeat(pbr?.kvadratWool, 2.2, 2.2)
    const privacyLinenPbr = clonePbrSetWithRepeat(pbr?.kvadratWool, 4.2, 4.2)

    // Authentic SBB Giruno Glacier-White Aluminum Composite Hull (`01-ext-giruno-rabe501.jpg`)
    this.bodySlate = new THREE.MeshStandardNodeMaterial({
      color: '#eef2f6',
      map: extPbr.albedo,
      normalMap: extPbr.normal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: extPbr.roughness,
      roughness: extPbr.roughness ? 0.92 : 0.22,
      metalness: 0.0
    })
    // Jet-Black Continuous Panoramic Window Band, Ceramic Frit & Roof Shroud
    this.bodySlateDark = new THREE.MeshStandardNodeMaterial({
      color: '#14181e',
      map: extPbr.albedo,
      normalMap: extPbr.normal,
      normalScale: new THREE.Vector2(0.38, 0.38),
      roughnessMap: extPbr.roughness,
      roughness: extPbr.roughness ? 0.7 : 0.18,
      metalness: 0.0
    })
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
    this.swissRed = new THREE.MeshStandardNodeMaterial({
      color: '#df001b',
      map: extPbr.albedo,
      normalMap: extPbr.normal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: extPbr.roughness,
      roughness: extPbr.roughness ? 0.88 : 0.22,
      metalness: 0.0
    })
    // Pure White Swiss Cross Nose Emblem & Crisp White `1` Headrest Class Numeral
    this.swissWhite = new THREE.MeshStandardNodeMaterial({
      color: '#f7f9fb',
      roughness: 0.24,
      metalness: 0.04
    })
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
    this.sillGrille = new THREE.MeshStandardNodeMaterial({
      color: '#b8bdc3',
      roughness: 0.45,
      metalness: 0.55
    })
    const slot = fract(uv().y.mul(11.0))
    const bar = smoothstep(float(0.18), float(0.3), slot).mul(float(1.0).sub(smoothstep(float(0.62), float(0.74), slot)))
    this.sillGrille.colorNode = mix(color('#121416'), color('#b8bdc3'), bar)
    this.sillGrille.metalnessNode = bar.mul(0.55)
    this.sillGrille.roughnessNode = mix(float(0.9), float(0.42), bar)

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
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: sbbDotPbr.roughness ?? woolPbr.roughness,
      roughness: sbbDotPbr.roughness ? 1.0 : 0.88,
      metalness: 0.0
    })
    this.velvetForest = new THREE.MeshStandardNodeMaterial({
      color: CANONICAL_CABIN_STYLE.upholsterySecondary,
      map: sbbDotPbr.albedo ?? woolPbr.albedo,
      normalMap: sbbDotPbr.normal ?? woolPbr.normal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: sbbDotPbr.roughness ?? woolPbr.roughness,
      roughness: sbbDotPbr.roughness ? 1.0 : 0.88,
      metalness: 0.0
    })
    this.headrestAccent = new THREE.MeshStandardNodeMaterial({
      color: '#d60b22',
      map: woolPbr.albedo,
      normalMap: woolPbr.normal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: woolPbr.roughness,
      roughness: woolPbr.roughness ? 0.94 : 0.82,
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

    // Warm frosted opal-glass table lamp shade & inner LED diffuser core
    this.lampShadeWarm = new THREE.MeshStandardNodeMaterial({
      color: '#faf4ea',
      roughness: 0.36,
      metalness: 0.0,
      side: THREE.DoubleSide
    })
    this.lampShadeWarm.emissiveNode = color('#ffca78').mul(this.shared.uInteriorGlow.mul(2.3))

    this.lampFilament = new THREE.MeshStandardNodeMaterial({
      color: '#fff6e4',
      roughness: 0.15,
      metalness: 0.0
    })
    this.lampFilament.emissiveNode = color('#ffdfa0').mul(this.shared.uInteriorGlow.mul(3.8))

    // Recessed 2700K–3000K indirect linear architectural cove LED strips (modulated by Lamps + Ambient Glow!)
    this.coveLedWarm = new THREE.MeshStandardNodeMaterial({
      color: '#fff5e4',
      roughness: 0.24,
      metalness: 0.0
    })
    const coveBoost = float(0.68).add(this.shared.uStoveGlow.mul(0.45))
    this.coveLedWarm.emissiveNode = this.uCoveGlow.mul(
      this.shared.uInteriorGlow.mul(coveBoost).mul(mix(float(2.4), float(0.95), this.shared.uDaylight))
    )

    // Subtle floor-level aisle pathway guidance LED dots
    this.floorLedDot = new THREE.MeshStandardNodeMaterial({
      color: '#fff5e4',
      roughness: 0.20,
      metalness: 0.0
    })
    this.floorLedDot.emissiveNode = this.uCoveGlow.mul(
      this.shared.uInteriorGlow.mul(coveBoost).mul(mix(float(1.9), float(0.72), this.shared.uDaylight))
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
    this.headlampLens.emissiveNode = color('#f4f7ff').mul(float(3.8))

    this.tailLampLens = new THREE.MeshStandardNodeMaterial({
      color: '#c22026',
      roughness: 0.16,
      metalness: 0.10
    })
    this.tailLampLens.emissiveNode = color('#ff3026').mul(float(3.0))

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
    this.stoveEmber.emissiveNode = color('#ff8a36').mul(emberPulse.mul(this.shared.uStoveGlow).mul(4.0))

    // Delicate rising coffee/tea steam wisps
    this.steamMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    })
    const steamUv = uv()
    const steamDrift = sin(steamUv.y.mul(8.0).sub(this.shared.uTime.mul(2.6))).mul(0.15)
    const steamCenterX = abs(steamUv.x.sub(0.5).add(steamDrift)).mul(2.0)
    const steamFadeX = float(1.0).sub(smoothstep(float(0.0), float(0.85), steamCenterX))
    const steamFadeY = smoothstep(float(0.0), float(0.25), steamUv.y).mul(
      float(1.0).sub(smoothstep(float(0.28), float(1.0), steamUv.y))
    )
    const wisp = tslFbm3(vec2(steamUv.x.mul(3.2).add(steamDrift), steamUv.y.mul(5.0).sub(this.shared.uTime.mul(0.9))))
    const wispMask = smoothstep(float(0.42), float(0.78), wisp)
    this.steamMat.colorNode = color('#f5efe6')
    this.steamMat.opacityNode = steamFadeX
      .mul(steamFadeX)
      .mul(steamFadeY)
      .mul(wispMask)
      .mul(float(0.14).add(this.shared.uSteamBoost.mul(0.3)))

    // Soft additive locomotive volumetric headlight cone + illuminated drifting snowflakes sparkling inside the beam!
    this.headlightConeMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false
    })
    const beamUv = uv()
    const lensEntry = float(1.0).sub(smoothstep(float(0.92), float(1.0), beamUv.y))
    const lengthFalloff = pow(beamUv.y.clamp(0.0, 1.0), float(2.0))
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
    const baseBeamColor = mix(color('#ffd694'), color('#fff2d2'), beamUv.y)
    this.headlightConeMat.colorNode = baseBeamColor.add(color('#fff7e2').mul(beamSnow.mul(1.35)))
    this.headlightConeMat.opacityNode = lensEntry
      .mul(lengthFalloff)
      .mul(this.shared.uHeadlightBeam.add(beamSnow.mul(this.shared.uHeadlightBeam).mul(1.45)))
      .clamp(0.0, 0.48)

    // Subtle warm golden-hour volumetric sunlight shafts slanting inside the panoramic lounge!
    this.sunbeamMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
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

    for (const mat of [
      this.walnut,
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
    const windowGlass = createWindowGlazingMaterial(this.shared, uniform(1.0), false)
    const skyGlass = createWindowGlazingMaterial(this.shared, uniform(1.0), true)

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

      if (key === 'theme_wood' || key === 'theme_wainscot') {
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
        obj.castShadow = false
      } else if (key === 'ext_swiss_red' || key === 'ext_champagne') {
        obj.material = this.swissRed
        obj.castShadow = false
      } else if (key === 'ext_swiss_white') {
        obj.material = this.swissWhite
        obj.castShadow = false
      } else if (key === 'ext_ivory' || key === 'matte_aluminum') {
        obj.material = this.bodyIvory
        obj.castShadow = false
      } else if (key === 'ext_dark_steel' || key === 'cast_iron') {
        obj.material = this.darkSteel
        obj.castShadow = false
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
        obj.castShadow = false
      } else if (key === 'book_cover') {
        obj.material = this.bookCover
        obj.castShadow = false
      } else if (key === 'glass_clear') {
        obj.material = this.clearPartitionGlass
        obj.castShadow = false
      } else {
        obj.castShadow = false
      }
    })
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
    const winMat = createWindowGlazingMaterial(this.shared, uOpacity, false)
    const skyMat = createWindowGlazingMaterial(this.shared, uOpacity, true)
    const cache = new Map<string, THREE.MeshStandardNodeMaterial>()

    if (options?.interactiveKind) {
      root.userData.interactiveKind = options.interactiveKind
    }

    const isSideWall = /^wall_(left|right)$/i.test(root.name || '')
    root.updateMatrixWorld(true)
    const rootInverse = root.matrixWorld.clone().invert()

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

      const isPrimaryCutawayHull = key === 'ext_slate'
      const wallLaminate = isSideWall && key === 'theme_wainscot'
      const existing = wallLaminate ? undefined : cache.get(key || src.uuid)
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

      // Attach shared non-wood Swiss/Nordic WebP PBR maps onto cutaway structural walls, roofs, baffles & sunshades!
      if (pbr) {
        if (key === 'ext_slate' || key === 'ext_slate_dark' || key === 'ext_swiss_red' || key === 'ext_champagne') {
          const s = clonePbrSetWithRepeat(pbr.exteriorComposite, 0.55, 0.55)
          cutMat.map = s.albedo
          cutMat.normalMap = s.normal
          cutMat.normalScale = new THREE.Vector2(0.45, 0.45)
          cutMat.roughnessMap = s.roughness
          if (s.roughness) cutMat.roughness = key === 'ext_slate_dark' ? 0.7 : key === 'ext_swiss_red' ? 0.88 : 0.92
          cutMat.metalness = 0.0
          if (key === 'ext_swiss_red' || key === 'ext_champagne') cutMat.color.set('#df001b')
          if (key === 'ext_slate') cutMat.color.set('#eef2f6')
          if (key === 'ext_slate_dark') cutMat.color.set('#14181e')
        } else if (key === 'ext_ivory' || key === 'ext_dark_steel' || key === 'theme_brass') {
          const s = clonePbrSetWithRepeat(pbr.brushedAluminum, 1.6, 1.6)
          if (key === 'ext_ivory' || key === 'theme_brass') cutMat.map = s.albedo
          cutMat.normalMap = s.normal
          cutMat.normalScale = new THREE.Vector2(0.50, 0.50)
          cutMat.roughnessMap = s.roughness
          if (s.roughness) cutMat.roughness = 1.0
          cutMat.metalness = 0.84
        } else if (key === 'theme_wainscot' || key === 'theme_wood') {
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
        } else if (key === 'theme_ceiling') {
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

      if (key === 'cove_led_warm') {
        const cutCoveBoost = float(0.68).add(this.shared.uStoveGlow.mul(0.45))
        cutMat.emissiveNode = this.uCoveGlow.mul(
          this.shared.uInteriorGlow.mul(cutCoveBoost).mul(mix(float(2.4), float(0.95), this.shared.uDaylight))
        )
      } else if (key === 'nightjet_alcove_led') {
        cutMat.emissiveNode = color('#8eb4ff').mul(
          this.shared.uInteriorGlow.mul(mix(float(2.4), float(1.15), this.shared.uDaylight))
        )
      } else if (key === 'door_ready_led') {
        cutMat.emissiveNode = color('#7cf2a8').mul(float(1.8))
      } else if (wallLaminate) {
        cutMat.color.set(CANONICAL_CABIN_STYLE.wallComposite)
        cutMat.roughness = 0.6
        applyCabinWallLaminate(cutMat, this.shared, new THREE.Matrix4().multiplyMatrices(rootInverse, obj.matrixWorld))
      } else if (key === 'theme_wainscot' || key === 'theme_wood') {
        cutMat.color.set(CANONICAL_CABIN_STYLE.wallComposite)
        applyCabinCeilingFill(cutMat, this.shared)
      } else if (key === 'theme_brass') {
        cutMat.color.set(CANONICAL_CABIN_STYLE.metalTrim)
        applyCabinCeilingFill(cutMat, this.shared)
      } else if (key === 'theme_curtain') {
        cutMat.color.set(CANONICAL_CABIN_STYLE.shade)
        applyCabinCeilingFill(cutMat, this.shared)
      } else if (key === 'theme_acoustic_panel') {
        cutMat.color.set(CANONICAL_CABIN_STYLE.acousticPanel)
        applyCabinCeilingFill(cutMat, this.shared)
      } else if (key === 'theme_ceiling') {
        cutMat.color.set(CANONICAL_CABIN_STYLE.ceilingPanel)
        applyCabinCeilingFill(cutMat, this.shared)
      }
      if (!wallLaminate) cache.set(key || src.uuid, cutMat)
      obj.material = cutMat
      obj.castShadow = isPrimaryCutawayHull
      obj.userData.baseCastShadow = isPrimaryCutawayHull
    })
  }
}
