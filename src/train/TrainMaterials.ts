import * as THREE from 'three/webgpu'
import {
  abs,
  cameraPosition,
  color,
  float,
  mix,
  normalWorld,
  positionLocal,
  positionWorld,
  pow,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2
} from 'three/tsl'
import { tslFbm3 } from '../core/tslNoise'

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
        m.transparent = wantTransparent
        m.needsUpdate = true
      }
      m.depthWrite = next >= 0.94
      c.castShadow = next > 0.55 && c.userData.baseCastShadow !== false
    }
  })
  return next
}

/**
 * Pure TSL window glazing shader with:
 * - Physical Fresnel reflection of sky horizon
 * - Frost / condensation rim along pane perimeter controlled by weather & stove warmth
 * - Warm amber interior emissive glow visible from exterior at dusk/night
 * - Smooth cutaway opacity gating
 */
export function createWindowGlazingMaterial(
  shared: TrainSharedUniforms,
  uPartOpacity: THREE.UniformNode<'float', number>,
  isSkylight = false
): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({
    color: '#20303d',
    roughness: 0.10,
    metalness: 0.15,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  mat.userData.alwaysTransparent = true

  const viewDir = cameraPosition.sub(positionWorld).normalize()
  const ndotv = abs(normalWorld.dot(viewDir)).clamp(0.0, 1.0)
  const fresnel = pow(float(1.0).sub(ndotv), float(3.2)).clamp(0.0, 1.0)

  // Perimeter frost / condensation ring modulated by fBM crystals
  const paneUv = uv()
  const edgeX = abs(paneUv.x.sub(0.5)).mul(2.0)
  const edgeY = abs(paneUv.y.sub(0.5)).mul(2.0)
  const edgeDist = edgeX.max(edgeY)
  const frostNoise = tslFbm3(paneUv.mul(14.0).add(vec2(1.7, 3.3)))
  const frostRing = smoothstep(float(0.62), float(0.98), edgeDist.add(frostNoise.mul(0.24).sub(0.08)))
    .mul(shared.uFrostAmount)
    .clamp(0.0, 0.85)

  const glassTint = mix(color('#1d2c38'), shared.uSkyHorizon, fresnel.mul(0.68).add(0.12))
  const frostTint = color('#d9e7f3')
  mat.colorNode = mix(glassTint, frostTint, frostRing.mul(0.75))
  mat.roughnessNode = mix(float(0.08), float(0.62), frostRing)

  // Warm inviting amber glow visible across panes at dusk & night (never washes out daytime view!)
  const duskMask = float(1.0).sub(shared.uDaylight).clamp(0.0, 1.0)
  const warmGlowStrength = shared.uInteriorGlow
    .mul(duskMask.mul(0.88).add(0.06))
    .mul(isSkylight ? 0.55 : 1.0)
  mat.emissiveNode = color('#ffbc68').mul(warmGlowStrength.mul(fresnel.mul(0.35).add(0.42)))

  const baseAlpha = isSkylight ? float(0.18) : float(0.22)
  const paneAlpha = baseAlpha
    .add(fresnel.mul(0.34))
    .add(frostRing.mul(0.38))
    .add(warmGlowStrength.mul(0.28))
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
  public readonly castIron: THREE.MeshStandardNodeMaterial
  public readonly ceramicCream: THREE.MeshStandardNodeMaterial
  public readonly bookCover: THREE.MeshStandardNodeMaterial
  public readonly espressoChrome: THREE.MeshStandardNodeMaterial

  // Emissive & TSL animated materials
  public readonly lampShadeWarm: THREE.MeshStandardNodeMaterial
  public readonly lampFilament: THREE.MeshStandardNodeMaterial
  public readonly headlampLens: THREE.MeshStandardNodeMaterial
  public readonly tailLampLens: THREE.MeshStandardNodeMaterial
  public readonly stoveEmber: THREE.MeshStandardNodeMaterial
  public readonly steamMat: THREE.MeshBasicNodeMaterial
  public readonly headlightConeMat: THREE.MeshBasicNodeMaterial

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
      uHeadlightBeam: uniform(0.0),
      uSteamBoost: uniform(0.0),
      uSkyHorizon: uniform(new THREE.Color('#d8b48e')),
      uDaylight: uniform(0.75)
    }

    // Nordic Slate-Blue livery with subtle brushed metallic clearcoat sheen
    this.bodySlate = new THREE.MeshStandardNodeMaterial({
      color: '#253543',
      roughness: 0.28,
      metalness: 0.52
    })
    this.bodyIvory = new THREE.MeshStandardNodeMaterial({
      color: '#f0e8da',
      roughness: 0.36,
      metalness: 0.16
    })
    this.brass = new THREE.MeshStandardNodeMaterial({
      color: '#d1a65e',
      roughness: 0.24,
      metalness: 0.88
    })
    this.darkSteel = new THREE.MeshStandardNodeMaterial({
      color: '#22272d',
      roughness: 0.62,
      metalness: 0.68
    })
    this.wheelSteel = new THREE.MeshStandardNodeMaterial({
      color: '#4c545e',
      roughness: 0.34,
      metalness: 0.86
    })
    this.rubberGangway = new THREE.MeshStandardNodeMaterial({
      color: '#1b1f24',
      roughness: 0.92,
      metalness: 0.04
    })

    // Warm Walnut wainscoting with live themeable procedural wood grain
    this.walnut = new THREE.MeshStandardNodeMaterial({
      color: '#5a3822',
      roughness: 0.56,
      metalness: 0.06
    })
    const walnutGrain = tslFbm3(vec2(positionLocal.z.mul(4.5), positionLocal.y.mul(18.0)))
    this.walnut.colorNode = mix(this.uWoodDark, this.uWoodLight, walnutGrain)

    // Warm Oak floor planks with live themeable plank grain
    this.oakFloor = new THREE.MeshStandardNodeMaterial({
      color: '#7c5636',
      roughness: 0.62,
      metalness: 0.04
    })
    const plankGrain = tslFbm3(vec2(positionLocal.x.mul(14.0), positionLocal.z.mul(1.8)))
    this.oakFloor.colorNode = mix(this.uFloorDark, this.uFloorLight, plankGrain)

    this.creamCeiling = new THREE.MeshStandardNodeMaterial({
      color: '#ece2d0',
      roughness: 0.78,
      metalness: 0.02
    })

    // Woven Nordic runner rug with live themeable weave
    this.rugNordic = new THREE.MeshStandardNodeMaterial({
      color: '#8f3f32',
      roughness: 0.92,
      metalness: 0.0
    })
    const rugWeave = sin(positionLocal.z.mul(16.0)).mul(0.5).add(0.5)
    this.rugNordic.colorNode = mix(this.uRugDark, this.uRugLight, rugWeave.mul(0.38))

    this.velvetTerracotta = new THREE.MeshStandardNodeMaterial({
      color: '#9c4c38',
      roughness: 0.86,
      metalness: 0.02
    })
    this.velvetForest = new THREE.MeshStandardNodeMaterial({
      color: '#2c4f44',
      roughness: 0.86,
      metalness: 0.02
    })
    this.linenCream = new THREE.MeshStandardNodeMaterial({
      color: '#eae0ce',
      roughness: 0.90,
      metalness: 0.0
    })
    this.castIron = new THREE.MeshStandardNodeMaterial({
      color: '#23262b',
      roughness: 0.74,
      metalness: 0.52
    })
    this.ceramicCream = new THREE.MeshStandardNodeMaterial({
      color: '#f2ece1',
      roughness: 0.22,
      metalness: 0.04
    })
    this.bookCover = new THREE.MeshStandardNodeMaterial({
      color: '#344c63',
      roughness: 0.72,
      metalness: 0.05
    })
    this.espressoChrome = new THREE.MeshStandardNodeMaterial({
      color: '#ced6de',
      roughness: 0.16,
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
    this.lampFilament.emissiveNode = color('#ffd990').mul(this.shared.uInteriorGlow.mul(4.2))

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

    // Soft additive locomotive volumetric headlight cone
    this.headlightConeMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false
    })
    const beamUv = uv()
    const lensEntry = float(1.0).sub(smoothstep(float(0.92), float(1.0), beamUv.y))
    const lengthFalloff = pow(beamUv.y.clamp(0.0, 1.0), float(2.2))
    this.headlightConeMat.colorNode = mix(color('#ffd694'), color('#fff2d2'), beamUv.y)
    this.headlightConeMat.opacityNode = lensEntry
      .mul(lengthFalloff)
      .mul(this.shared.uHeadlightBeam)
      .clamp(0.0, 0.34)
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
    const spec = CABIN_THEMES[themeId] ?? CABIN_THEMES['orient-walnut']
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
      } else if (key === 'glass_clear') {
        const gm = src as THREE.MeshStandardNodeMaterial
        gm.transparent = true
        gm.depthWrite = false
        gm.opacity = 0.24
        gm.userData.alwaysTransparent = true
        obj.castShadow = false
      } else {
        const isPrimaryHull = key === 'ext_slate' || key === 'ext_slate_dark'
        obj.castShadow = isPrimaryHull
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

      const isPrimaryCutawayHull = key === 'ext_slate' || key === 'ext_slate_dark'
      const existing = cache.get(key || src.uuid)
      if (existing) {
        obj.material = existing
        obj.castShadow = isPrimaryCutawayHull
        obj.userData.baseCastShadow = isPrimaryCutawayHull
        return
      }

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
      if (key === 'theme_wainscot' || key === 'theme_wood') {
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
