import * as THREE from 'three/webgpu'
import {
  abs,
  cameraPosition,
  color,
  cos,
  float,
  mix,
  normalWorld,
  positionLocal,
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
import { tslFbm3, tslNoise2D } from '../core/tslNoise'
import { clonePbrSetWithRepeat, getLoadedPbrLibrary } from '../core/pbrLibrary'

import { CABIN_THEMES, type CabinThemeId } from './cabinThemes'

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
 * - `opacity < 0.99` => `transparent = true`, `depthWrite = opacity >= 0.94`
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
      m.depthWrite = next >= 0.94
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

  const glassTint = mix(color('#1c2b38'), shared.uSkyHorizon, fresnel.mul(0.55).add(0.08))
  const frostTint = mix(color('#d2e4f4'), color('#eef6fc'), frostCrystal)
  let surfaceCol = mix(glassTint, frostTint, frostRing.mul(0.82))
  surfaceCol = mix(surfaceCol, color('#f5f9ff'), snowFlecks.mul(0.62))
  surfaceCol = mix(surfaceCol, color('#cfe0ee'), rainStreaks.mul(0.50))
  mat.colorNode = surfaceCol
  mat.roughnessNode = mix(float(0.06), float(0.52), frostRing.max(snowFlecks.mul(0.35)))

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
  mat.emissiveNode = color('#ffbc68')
    .mul(warmGlowStrength.mul(fresnel.mul(0.35).add(0.42)))
    .add(interiorEdgeCol)
    .add(precipGlintCol)

  // Crystal-clear central window from inside (`baseAlpha = 0.015`, total center alpha <= 0.04 at midnight!)
  // while exterior panes keep rich Fresnel + warm golden cabin glow!
  const baseAlpha = mix(float(isSkylight ? 0.14 : 0.10), float(isSkylight ? 0.04 : 0.014), isInterior)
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
    .clamp(0.0, 0.88)
  mat.opacityNode = paneAlpha.mul(uPartOpacity)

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
 * Shared warm Nordic palette & procedural TSL wood/fabric/ember materials for the 4-car express.
 */
export class TrainMaterialPalette {
  public readonly shared: TrainSharedUniforms

  // Exterior & mechanical materials (non-cutaway structural parts)
  public readonly bodySlate: THREE.MeshStandardNodeMaterial
  public readonly bodySlateDark: THREE.MeshStandardNodeMaterial
  public readonly bodyIvory: THREE.MeshStandardNodeMaterial
  public readonly brass: THREE.MeshStandardNodeMaterial
  public readonly darkSteel: THREE.MeshStandardNodeMaterial
  public readonly wheelSteel: THREE.MeshStandardNodeMaterial
  public readonly rubberGangway: THREE.MeshStandardNodeMaterial

  // Warm living interior materials
  public readonly walnut: THREE.MeshStandardNodeMaterial
  public readonly oakFloor: THREE.MeshStandardNodeMaterial
  public readonly creamCeiling: THREE.MeshStandardNodeMaterial
  public readonly rugNordic: THREE.MeshStandardNodeMaterial
  public readonly velvetTerracotta: THREE.MeshStandardNodeMaterial
  public readonly velvetForest: THREE.MeshStandardNodeMaterial
  public readonly linenCream: THREE.MeshStandardNodeMaterial
  public readonly nordicDuvet: THREE.MeshStandardNodeMaterial
  public readonly charcoalWool: THREE.MeshStandardNodeMaterial
  public readonly castIron: THREE.MeshStandardNodeMaterial
  public readonly ceramicCream: THREE.MeshStandardNodeMaterial
  public readonly bookCover: THREE.MeshStandardNodeMaterial
  public readonly espressoChrome: THREE.MeshStandardNodeMaterial

  // Emissive & TSL animated materials
  public readonly lampShadeWarm: THREE.MeshStandardNodeMaterial
  public readonly lampFilament: THREE.MeshStandardNodeMaterial
  public readonly coveLedWarm: THREE.MeshStandardNodeMaterial
  public readonly headlampLens: THREE.MeshStandardNodeMaterial
  public readonly tailLampLens: THREE.MeshStandardNodeMaterial
  public readonly stoveEmber: THREE.MeshStandardNodeMaterial
  public readonly steamMat: THREE.MeshBasicNodeMaterial
  public readonly headlightConeMat: THREE.MeshBasicNodeMaterial
  public readonly sunbeamMat: THREE.MeshBasicNodeMaterial
  public readonly dustMoteMat: THREE.MeshBasicNodeMaterial

  // Live themeable TSL wood/floor/rug gradient uniforms + cutaway interior material registry
  private readonly uWoodDark = uniform(new THREE.Color('#472a18'))
  private readonly uWoodLight = uniform(new THREE.Color('#6e462c'))
  private readonly uFloorDark = uniform(new THREE.Color('#6b472b'))
  private readonly uFloorLight = uniform(new THREE.Color('#8d6542'))
  private readonly uRugDark = uniform(new THREE.Color('#7b3429'))
  private readonly uRugLight = uniform(new THREE.Color('#b56c4c'))
  private readonly themeWainscotMats: THREE.MeshStandardNodeMaterial[] = []
  private readonly themeMetalMats: THREE.MeshStandardNodeMaterial[] = []
  private readonly themeCurtainMats: THREE.MeshStandardNodeMaterial[] = []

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
    const trainPaintPbr = clonePbrSetWithRepeat(pbr?.satinTrainPaint, 0.42, 0.42)
    const metalPbr = clonePbrSetWithRepeat(pbr?.brushedMetal, 1.4, 1.4)
    const oakPbr = clonePbrSetWithRepeat(pbr?.scandiOak, 1.15, 1.15)
    const woolPbr = clonePbrSetWithRepeat(pbr?.woolFelt, 3.0, 3.0)
    const linenPbr = clonePbrSetWithRepeat(pbr?.woolFelt, 2.4, 2.4)

    // Modern Nordic Slate-Blue livery with architectural satin train paint PBR (panel seams + micro-coat relief)
    this.bodySlate = new THREE.MeshStandardNodeMaterial({
      color: '#253543',
      map: trainPaintPbr.albedo,
      normalMap: trainPaintPbr.normal,
      normalScale: new THREE.Vector2(0.52, 0.52),
      roughnessMap: trainPaintPbr.roughness,
      roughness: trainPaintPbr.roughness ? 1.0 : 0.30,
      metalness: 0.24
    })
    this.bodySlateDark = new THREE.MeshStandardNodeMaterial({
      color: '#19212a',
      map: trainPaintPbr.albedo,
      normalMap: trainPaintPbr.normal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: trainPaintPbr.roughness,
      roughness: trainPaintPbr.roughness ? 1.0 : 0.34,
      metalness: 0.22
    })
    // Brushed anodized titanium livery band & window mullions
    this.bodyIvory = new THREE.MeshStandardNodeMaterial({
      color: '#d6dde3',
      map: metalPbr.albedo,
      normalMap: metalPbr.normal,
      normalScale: new THREE.Vector2(0.44, 0.44),
      roughnessMap: metalPbr.roughness,
      roughness: metalPbr.roughness ? 1.0 : 0.30,
      metalness: 0.72
    })
    this.brass = new THREE.MeshStandardNodeMaterial({
      color: '#d6ac62',
      normalMap: metalPbr.normal,
      normalScale: new THREE.Vector2(0.36, 0.36),
      roughnessMap: metalPbr.roughness,
      roughness: metalPbr.roughness ? 0.92 : 0.24,
      metalness: 0.88
    })
    this.darkSteel = new THREE.MeshStandardNodeMaterial({
      color: '#252b32',
      normalMap: metalPbr.normal,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughnessMap: metalPbr.roughness,
      roughness: metalPbr.roughness ? 1.2 : 0.56,
      metalness: 0.72
    })
    this.wheelSteel = new THREE.MeshStandardNodeMaterial({
      color: '#525b66',
      normalMap: metalPbr.normal,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: metalPbr.roughness,
      roughness: metalPbr.roughness ? 0.96 : 0.32,
      metalness: 0.88
    })
    this.rubberGangway = new THREE.MeshStandardNodeMaterial({
      color: '#1b1f24',
      roughness: 0.92,
      metalness: 0.04
    })

    // Quarter-Sawn Scandinavian Oak / Smoked Walnut cabinetry & tables with real WebP wood PBR + live theme tinting!
    this.walnut = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      normalMap: oakPbr.normal,
      normalScale: new THREE.Vector2(0.92, 0.92),
      roughnessMap: oakPbr.roughness,
      roughness: oakPbr.roughness ? 1.0 : 0.46,
      metalness: 0.02
    })
    const walnutGrain = tslFbm3(vec2(positionLocal.z.mul(3.6), positionLocal.y.mul(14.0)))
    const fineGrain = tslFbm3(vec2(positionLocal.x.mul(12.0), positionLocal.z.mul(10.0)))
    const woodTone = walnutGrain.mul(0.68).add(fineGrain.mul(0.32))
    const themedWoodTint = mix(this.uWoodDark, this.uWoodLight, woodTone)
    if (pbr?.scandiOak.albedo) {
      const oakSample = texture(pbr.scandiOak.albedo, uv().mul(vec2(1.15, 1.15))).rgb
      this.walnut.colorNode = themedWoodTint.mul(oakSample.mul(1.16))
    } else {
      this.walnut.colorNode = themedWoodTint
      this.walnut.roughnessNode = mix(float(0.38), float(0.58), woodTone)
    }

    // Warm Satin-Oiled Oak floor planks + real WebP grain normal + animated hearth firelight glow!
    this.oakFloor = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      normalMap: oakPbr.normal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: oakPbr.roughness,
      roughness: oakPbr.roughness ? 1.05 : 0.50,
      metalness: 0.02
    })
    const plankGrain = tslFbm3(vec2(positionLocal.x.mul(12.0), positionLocal.z.mul(1.6)))
    const plankSeam = smoothstep(float(0.86), float(0.98), sin(positionLocal.x.mul(26.0)).mul(0.5).add(0.5))
    const themedFloorBase = mix(this.uFloorDark, this.uFloorLight, plankGrain).mul(
      mix(float(1.0), float(0.80), plankSeam)
    )
    if (pbr?.scandiOak.albedo) {
      const floorSample = texture(pbr.scandiOak.albedo, uv().mul(vec2(1.25, 1.25))).rgb
      this.oakFloor.colorNode = themedFloorBase.mul(floorSample.mul(1.14))
    } else {
      this.oakFloor.colorNode = themedFloorBase
      this.oakFloor.roughnessNode = mix(float(0.40), float(0.62), plankGrain.max(plankSeam))
    }
    // Animated warm hearth glow pool cast across floorboards surrounding the parlor stove (-0.82, 0.0)
    const stoveRelX = positionLocal.x.add(0.78)
    const stoveRelZ = positionLocal.z
    const stoveDist = stoveRelX.mul(stoveRelX).add(stoveRelZ.mul(stoveRelZ)).sqrt()
    const hearthPool = float(1.0).sub(smoothstep(float(0.22), float(2.55), stoveDist))
    const hearthFlicker = sin(this.shared.uTime.mul(5.4))
      .mul(0.14)
      .add(sin(this.shared.uTime.mul(11.2).add(positionLocal.z.mul(3.5))).mul(0.08))
      .add(0.92)
    this.oakFloor.emissiveNode = color('#ff7e2c').mul(
      hearthPool.mul(hearthPool).mul(hearthFlicker).mul(this.shared.uStoveGlow).mul(0.68)
    )

    this.creamCeiling = new THREE.MeshStandardNodeMaterial({
      color: '#ece2d0',
      normalMap: linenPbr.normal,
      normalScale: new THREE.Vector2(0.22, 0.22),
      roughness: 0.80,
      metalness: 0.0
    })

    // Woven Nordic runner rug with real woven wool normal & live themeable weave
    this.rugNordic = new THREE.MeshStandardNodeMaterial({
      color: '#8f3f32',
      normalMap: woolPbr.normal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: woolPbr.roughness,
      roughness: woolPbr.roughness ? 1.0 : 0.92,
      metalness: 0.0
    })
    const rugWeave = sin(positionLocal.z.mul(16.0)).mul(0.5).add(0.5)
    if (pbr?.woolFelt.albedo) {
      const rugTex = texture(pbr.woolFelt.albedo, uv().mul(vec2(3.0, 3.0))).rgb
      this.rugNordic.colorNode = mix(this.uRugDark, this.uRugLight, rugWeave.mul(0.38)).mul(rugTex.mul(1.14))
    } else {
      this.rugNordic.colorNode = mix(this.uRugDark, this.uRugLight, rugWeave.mul(0.38))
    }

    // Tactile Woven Nordic Wool Upholstery, Linen Curtains & Sleeper Bedding (ZERO plastic CG look!)
    this.velvetTerracotta = new THREE.MeshStandardNodeMaterial({
      color: '#9c4c38',
      map: woolPbr.albedo,
      normalMap: woolPbr.normal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: woolPbr.roughness,
      roughness: woolPbr.roughness ? 1.0 : 0.88,
      metalness: 0.0
    })
    this.velvetForest = new THREE.MeshStandardNodeMaterial({
      color: '#2c4f44',
      map: woolPbr.albedo,
      normalMap: woolPbr.normal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: woolPbr.roughness,
      roughness: woolPbr.roughness ? 1.0 : 0.88,
      metalness: 0.0
    })
    this.linenCream = new THREE.MeshStandardNodeMaterial({
      color: '#eae0ce',
      map: linenPbr.albedo,
      normalMap: linenPbr.normal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: linenPbr.roughness,
      roughness: linenPbr.roughness ? 1.0 : 0.90,
      metalness: 0.0,
      side: THREE.DoubleSide
    })
    this.nordicDuvet = new THREE.MeshStandardNodeMaterial({
      color: '#f2efe8',
      map: linenPbr.albedo,
      normalMap: linenPbr.normal,
      normalScale: new THREE.Vector2(0.82, 0.82),
      roughnessMap: linenPbr.roughness,
      roughness: linenPbr.roughness ? 1.0 : 0.90,
      metalness: 0.0
    })
    this.charcoalWool = new THREE.MeshStandardNodeMaterial({
      color: '#3b434b',
      map: woolPbr.albedo,
      normalMap: woolPbr.normal,
      normalScale: new THREE.Vector2(0.92, 0.92),
      roughnessMap: woolPbr.roughness,
      roughness: woolPbr.roughness ? 1.0 : 0.92,
      metalness: 0.0
    })
    this.castIron = new THREE.MeshStandardNodeMaterial({
      color: '#23262b',
      normalMap: metalPbr.normal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.68,
      metalness: 0.62
    })
    this.ceramicCream = new THREE.MeshStandardNodeMaterial({
      color: '#f2ece1',
      roughness: 0.26,
      metalness: 0.02
    })
    this.bookCover = new THREE.MeshStandardNodeMaterial({
      color: '#344c63',
      map: linenPbr.albedo,
      normalMap: linenPbr.normal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.78,
      metalness: 0.02
    })
    this.espressoChrome = new THREE.MeshStandardNodeMaterial({
      color: '#ced6de',
      normalMap: metalPbr.normal,
      normalScale: new THREE.Vector2(0.25, 0.25),
      roughnessMap: metalPbr.roughness,
      roughness: metalPbr.roughness ? 0.68 : 0.18,
      metalness: 0.92
    })

    // Warm brass table / pendant lamp pleated fabric shade & inner filament bulb
    this.lampShadeWarm = new THREE.MeshStandardNodeMaterial({
      color: '#f7e5c2',
      roughness: 0.48,
      metalness: 0.0,
      side: THREE.DoubleSide
    })
    this.lampShadeWarm.emissiveNode = color('#ffbe64').mul(this.shared.uInteriorGlow.mul(2.4))

    this.lampFilament = new THREE.MeshStandardNodeMaterial({
      color: '#fff5dc',
      roughness: 0.15,
      metalness: 0.0
    })
    this.lampFilament.emissiveNode = color('#ffd990').mul(this.shared.uInteriorGlow.mul(4.0))

    // Recessed 2700K Nordic indirect linear cove LED strips (airy in daylight, cozy amber at dusk/rain/night!)
    this.coveLedWarm = new THREE.MeshStandardNodeMaterial({
      color: '#fff3dd',
      roughness: 0.28,
      metalness: 0.0
    })
    this.coveLedWarm.emissiveNode = color('#ffc978').mul(
      this.shared.uInteriorGlow.mul(mix(float(2.4), float(0.75), this.shared.uDaylight))
    )

    // Locomotive warm headlamps & Rear crimson tail lanterns
    this.headlampLens = new THREE.MeshStandardNodeMaterial({
      color: '#fff6de',
      roughness: 0.15,
      metalness: 0.1
    })
    this.headlampLens.emissiveNode = color('#ffe3a6').mul(float(3.4))

    this.tailLampLens = new THREE.MeshStandardNodeMaterial({
      color: '#b82525',
      roughness: 0.2,
      metalness: 0.1
    })
    this.tailLampLens.emissiveNode = color('#ff3828').mul(float(2.8))

    // Animated pulsing cast-iron parlor stove embers
    this.stoveEmber = new THREE.MeshStandardNodeMaterial({
      color: '#2a160c',
      roughness: 0.8,
      metalness: 0.0
    })
    const emberPulse = sin(this.shared.uTime.mul(4.6))
      .mul(0.18)
      .add(sin(this.shared.uTime.mul(9.2).add(positionLocal.x.mul(18.0))).mul(0.12))
      .add(0.85)
    this.stoveEmber.emissiveNode = color('#ff6e1e').mul(emberPulse.mul(this.shared.uStoveGlow).mul(4.5))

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
    this.steamMat.colorNode = color('#f5efe6')
    this.steamMat.opacityNode = steamFadeX
      .mul(steamFadeY)
      .mul(float(0.24).add(this.shared.uSteamBoost.mul(0.42)))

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
    this.sunbeamMat.colorNode = color('#ffda96')
    this.sunbeamMat.opacityNode = sbEdgeX
      .mul(sbEdgeY)
      .mul(sbShimmer)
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
  }

  public registerThemeCutawayMaterials(mats: {
    wainscot?: THREE.MeshStandardNodeMaterial
    metal?: THREE.MeshStandardNodeMaterial
    curtain?: THREE.MeshStandardNodeMaterial
  }): void {
    if (mats.wainscot) this.themeWainscotMats.push(mats.wainscot)
    if (mats.metal) this.themeMetalMats.push(mats.metal)
    if (mats.curtain) this.themeCurtainMats.push(mats.curtain)
  }

  /**
   * Instantly update all interior wood, upholstery, metal trim, curtain & rug materials
   * across every passenger carriage with zero mesh rebuilds or WebGPU pipeline stalls.
   */
  public applyCabinTheme(themeId: CabinThemeId): void {
    const spec = CABIN_THEMES[themeId] ?? CABIN_THEMES['nordic-birch']
    this.uWoodDark.value.set(spec.woodDark)
    this.uWoodLight.value.set(spec.woodLight)
    this.uFloorDark.value.set(spec.floorDark)
    this.uFloorLight.value.set(spec.floorLight)
    this.uRugDark.value.set(spec.rugDark)
    this.uRugLight.value.set(spec.rugLight)

    this.velvetTerracotta.color.set(spec.upholsteryPrimary)
    this.velvetForest.color.set(spec.upholsterySecondary)
    this.brass.color.set(spec.metalTrim)
    this.linenCream.color.set(spec.curtain)

    for (const m of this.themeWainscotMats) m.color.set(spec.wainscot)
    for (const m of this.themeMetalMats) m.color.set(spec.metalTrim)
    for (const m of this.themeCurtainMats) m.color.set(spec.curtain)
  }

  /**
   * Bind semantic material slots on a cloned Blender GLB (non-cutaway) to live TSL & themeable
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
      } else if (key === 'theme_brass') {
        obj.material = this.brass
        obj.castShadow = false
      } else if (key === 'theme_curtain') {
        obj.material = this.linenCream
        obj.castShadow = false
      } else if (key === 'theme_ceiling') {
        obj.material = this.creamCeiling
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
      } else if (key === 'book_cover') {
        obj.material = this.bookCover
        obj.castShadow = false
      } else if (key === 'glass_clear') {
        const gm = src as THREE.MeshStandardNodeMaterial
        gm.transparent = true
        gm.depthWrite = false
        gm.opacity = 0.24
        gm.userData.alwaysTransparent = true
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

      if (key === 'glass_skylight' || (options?.isSkylightGlass && key.includes('glass'))) {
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

      const isPrimaryCutawayHull = key === 'ext_slate'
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
          roughness: src.roughness ?? 0.55,
          metalness: src.metalness ?? 0.0,
          side: key === 'theme_curtain' ? THREE.DoubleSide : src.side
        },
        uOpacity
      )
      cutMat.name = src.name

      // Attach shared WebP PBR normal/roughness/albedo maps onto cutaway structural walls, roofs & curtains!
      if (pbr) {
        if (key === 'ext_slate' || key === 'ext_slate_dark') {
          const s = clonePbrSetWithRepeat(pbr.satinTrainPaint, 0.42, 0.42)
          cutMat.map = s.albedo
          cutMat.normalMap = s.normal
          cutMat.normalScale = new THREE.Vector2(0.52, 0.52)
          cutMat.roughnessMap = s.roughness
          if (s.roughness) cutMat.roughness = 1.0
        } else if (key === 'ext_ivory' || key === 'ext_dark_steel' || key === 'theme_brass') {
          const s = clonePbrSetWithRepeat(pbr.brushedMetal, 1.4, 1.4)
          if (key === 'ext_ivory') cutMat.map = s.albedo
          cutMat.normalMap = s.normal
          cutMat.normalScale = new THREE.Vector2(0.42, 0.42)
          cutMat.roughnessMap = s.roughness
          if (s.roughness) cutMat.roughness = 1.0
        } else if (key === 'theme_wainscot' || key === 'theme_wood') {
          const s = clonePbrSetWithRepeat(pbr.scandiOak, 1.15, 1.15)
          cutMat.map = s.albedo
          cutMat.normalMap = s.normal
          cutMat.normalScale = new THREE.Vector2(0.90, 0.90)
          cutMat.roughnessMap = s.roughness
          if (s.roughness) cutMat.roughness = 1.0
        } else if (key === 'theme_curtain') {
          const s = clonePbrSetWithRepeat(pbr.woolFelt, 2.4, 2.4)
          cutMat.map = s.albedo
          cutMat.normalMap = s.normal
          cutMat.normalScale = new THREE.Vector2(0.75, 0.75)
          cutMat.roughnessMap = s.roughness
          if (s.roughness) cutMat.roughness = 1.0
        }
      }

      if (key === 'cove_led_warm') {
        cutMat.emissiveNode = color('#ffc978').mul(
          this.shared.uInteriorGlow.mul(mix(float(2.4), float(0.75), this.shared.uDaylight))
        )
      } else if (key === 'theme_wainscot' || key === 'theme_wood') {
        this.registerThemeCutawayMaterials({ wainscot: cutMat })
      } else if (key === 'theme_brass') {
        this.registerThemeCutawayMaterials({ metal: cutMat })
      } else if (key === 'theme_curtain') {
        this.registerThemeCutawayMaterials({ curtain: cutMat })
      }
      cache.set(key || src.uuid, cutMat)
      obj.material = cutMat
      obj.castShadow = isPrimaryCutawayHull
      obj.userData.baseCastShadow = isPrimaryCutawayHull
    })
  }
}
