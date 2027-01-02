import * as THREE from 'three/webgpu'
import {
  abs,
  attribute,
  cameraPosition,
  color,
  cos,
  cross,
  exp,
  float,
  Fn,
  fog,
  fract,
  mix,
  pmremTexture,
  positionGeometry,
  positionLocal,
  positionWorld,
  pow,
  select,
  sin,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3
} from 'three/tsl'
import { tslFbm3 } from '../core/tslNoise'
import type { WeatherPreset } from '../store/trainStore'
import {
  RailCSMShadowNode,
  CSM_CASCADE_MAP_SIZE,
  type CsmDiagnostics
} from './RailCSMShadowNode'
import { computeBlendedAtmosphereProfile, easeToward, type WeatherWeights } from './atmosphereOptics'
import { disposeObject3D } from '../core/disposeUtils'
import type { RenderFoundationUniforms } from '../engine/RenderFoundation'

import { computeIblBlendState, easeIbl, IBL_PRESET_IDS, type IblPresetId, type IblBlendState } from './iblBlend'
export { computeIblBlendState, IBL_PRESET_IDS } from './iblBlend'
export type { IblPresetId, IblBlendState } from './iblBlend'

interface IblBakeSpec {
  zenith: string
  horizon: string
  sunDisc: string
  ground: string
  sunDir: [number, number, number]
  sunGlowScale: number
}

const IBL_BAKE_SPECS: Record<IblPresetId, IblBakeSpec> = {
  noon: {
    zenith: '#2864b4',
    horizon: '#b2d5f0',
    sunDisc: '#fff5dc',
    ground: '#746f61',
    sunDir: [0.42, 0.72, 0.45],
    sunGlowScale: 1.15
  },
  golden: {
    zenith: '#1a3874',
    horizon: '#dea06c',
    sunDisc: '#ffad54',
    ground: '#5d4d44',
    sunDir: [0.82, 0.16, 0.46],
    sunGlowScale: 1.38
  },
  overcast: {
    zenith: '#687d8f',
    horizon: '#b5c4ce',
    sunDisc: '#cdd8df',
    ground: '#4a5659',
    sunDir: [0.22, 0.86, 0.35],
    sunGlowScale: 0.18
  },
  night: {
    zenith: '#14264a',
    horizon: '#28426c',
    sunDisc: '#92b6e6',
    ground: '#1a273c',
    sunDir: [-0.35, 0.65, -0.45],
    sunGlowScale: 0.08
  }
}

/** Matte light a far vertical band takes: a share of the sun plus the sky and ground halves of the fill. */
const HORIZON_SUN_SHARE = 0.32
const HORIZON_SKY_SHARE = 0.75
const HORIZON_GROUND_SHARE = 0.25

/** Scene fog and light inputs for far horizon bands, which draw without scene fog and haze themselves. */
export interface HorizonBandAtmosphere {
  fogColor: any
  fogFactor: any
  fogDensity: any
  mist: any
  night: any
  light: any
}

export class Atmosphere {
  public readonly group = new THREE.Group()
  public readonly sunLight: THREE.DirectionalLight
  public readonly csmShadowNode: RailCSMShadowNode
  public readonly hemiLight: THREE.HemisphereLight
  public readonly fog: THREE.FogExp2
  public readonly horizonBandNodes: HorizonBandAtmosphere

  public readonly sunDirection = new THREE.Vector3(0.5, 0.4, 0.6)
  public readonly activeLightDir = new THREE.Vector3(0.5, 0.4, 0.6)
  public readonly sunLightColor = new THREE.Color('#fff0cb')
  public readonly skyZenithColor = new THREE.Color('#1f59a4')
  public readonly skyHorizonColor = new THREE.Color('#e8b88a')
  public daylightFactor = 0.85
  public goldenFactor = 0.0
  public nightFactor = 0.0
  public wetness = 0.04
  public recommendedExposure = 1.02
  public bloomThreshold = 1.12
  public bloomStrength = 0.12
  public weatherMistFactor = 0.0
  public auroraVisibility = 0.0

  private readonly scene: THREE.Scene

  // Sky & atmosphere TSL uniforms
  public readonly uFogEye = uniform(new THREE.Vector3())
  public readonly uFogEyeBlend = uniform(0)
  private readonly uZenithColor = uniform(new THREE.Color('#1f59a4'))
  private readonly uHorizonColor = uniform(new THREE.Color('#e8b88a'))
  private readonly uGroundBounceColor = uniform(new THREE.Color('#5a676a'))
  private readonly uSunDir = uniform(new THREE.Vector3(0.5, 0.4, 0.6))
  private readonly uSunDiscColor = uniform(new THREE.Color('#ffe1a0'))
  private readonly uCloudColor = uniform(new THREE.Color('#f8efe2'))
  private readonly uCloudCoverage = uniform(0.45)
  private readonly uStarVisibility = uniform(0.0)
  private readonly uAuroraVisibility = uniform(0.0)
  private readonly uArcticTwilight = uniform(0.0)
  private readonly uTime = uniform(0.0)

  // Precipitation uniforms
  private readonly uRainOpacity = uniform(0.0)
  private readonly uSnowOpacity = uniform(0.0)
  private readonly uPrecipCenter = uniform(new THREE.Vector3())

  // Analytical Height Volumetric Fog + Rayleigh/Mie Aerial Perspective uniforms
  private readonly uFogHorizonColor = uniform(new THREE.Color('#d8cbb8'))
  private readonly uFogValleyColor = uniform(new THREE.Color('#6f96bc'))
  private readonly uFogSunColor = uniform(new THREE.Color('#ffbd80'))
  private readonly uFogDensity = uniform(0.00022)
  private readonly uHeightFogDensity = uniform(0.00095)
  private readonly uFogHeightFalloff = uniform(0.034)
  private readonly uMieG = uniform(0.62)
  private readonly uSunScatterStrength = uniform(0.42)
  private readonly uValleyCoolStrength = uniform(0.54)
  private readonly uMaxFogOpacity = uniform(0.90)
  private readonly uDaylightFactor = uniform(0.85)
  private readonly uGoldenFactor = uniform(0.0)
  private readonly uNightFactor = uniform(0.0)
  private readonly uWeatherMistFactor = uniform(0.0)
  private readonly uHorizonBandLight = uniform(new THREE.Color('#ffffff'))
  private readonly uSnowLineWeight = uniform(0.9)
  /** 1 where the far terrain ring holds measured mountains, which must not fade in front of the horizon band. */
  readonly uFarRelief = uniform(0.0)

  private skyMesh: THREE.Mesh
  private auroraRibbonMesh: THREE.Mesh
  private rainMesh: THREE.InstancedMesh
  private snowMesh: THREE.InstancedMesh

  // Pre-baked 4-preset PMREM IBL
  private envScene: THREE.Scene
  private envMesh: THREE.Mesh
  private readonly uEnvSunGlowScale = uniform(1.0)
  private readonly uEnvBlend = uniform(0.0)
  private envRTs: Record<IblPresetId, THREE.RenderTarget | null> = {
    noon: null,
    golden: null,
    overcast: null,
    night: null
  }
  private envPmremA: ReturnType<typeof pmremTexture> | null = null
  private envPmremB: ReturnType<typeof pmremTexture> | null = null
  /** three redraws an unmoved object with new environment maps only when `scene.environment` changes; `environmentNode` alone is not watched. */
  private readonly envChangeSignal = new THREE.Texture()
  public envBakeDurationMs = 0
  public activeIblState: IblBlendState = {
    primary: 'noon',
    secondary: 'golden',
    blend: 0,
    dominant: 'noon'
  }
  private hasWarmedPrecip = false
  private disposed = false
  private readonly easedMix: WeatherWeights = { clear: 1, mist: 0, rain: 0, snow: 0 }
  private easedMarsh = 0
  /** The share of the daylight that the weather lets through. */
  public weatherLight = 1

  // Reusable scratch colors
  private readonly cDayZenith = new THREE.Color('#1353b0')
  private readonly cGoldenZenith = new THREE.Color('#193672')
  private readonly cNightZenith = new THREE.Color('#09142c')
  private readonly cDayHorizon = new THREE.Color('#a4d0f2')
  private readonly cGoldenHorizon = new THREE.Color('#d8a67c')
  private readonly cNightHorizon = new THREE.Color('#1b2f52')
  private readonly cValleyDay = new THREE.Color('#4f88c4')
  private readonly cValleyGolden = new THREE.Color('#3d629a')
  private readonly cValleyNight = new THREE.Color('#132340')
  private readonly cCloudDay = new THREE.Color('#fdfbf7')
  private readonly cCloudGolden = new THREE.Color('#ffd4a8')
  private readonly cCloudNight = new THREE.Color('#253858')
  private readonly cSunDay = new THREE.Color('#fff5d8')
  private readonly cSunGolden = new THREE.Color('#ffa04a')
  private readonly cMoonTint = new THREE.Color('#8fb2e2')
  private readonly cTmpZenith = new THREE.Color()
  private readonly cTmpHorizon = new THREE.Color()
  private readonly cTmpValley = new THREE.Color()
  private readonly cTmpWeather = new THREE.Color()
  private readonly cTmpCloud = new THREE.Color()
  private readonly cTmpDisc = new THREE.Color()
  private readonly cTmpHemiSky = new THREE.Color()
  private readonly cTmpHemiGround = new THREE.Color()
  private readonly vMoonDir = new THREE.Vector3(-0.35, 0.65, -0.45).normalize()

  constructor(scene: THREE.Scene, _renderUniforms?: RenderFoundationUniforms) {
    this.scene = scene
    this.group.name = 'Atmosphere'

    // 1. TSL SkyDome: Zenith/Horizon gradient + Mie sun + Cumulus clouds + Stars + Nordic Aurora (7,400m radius for 5.2km Ring 2!)
    const skyGeom = new THREE.SphereGeometry(7400, 36, 22)
    const skyMat = new THREE.MeshBasicNodeMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    })

    const dir = positionLocal.normalize()
    const upT = smoothstep(float(-0.04), float(0.62), dir.y)
    const baseGradCol = mix(this.uHorizonColor, this.uZenithColor, pow(upT, float(0.58)))
    // Deep Arctic twilight indigo-navy zenith gradient (strictly scoped to high-latitude aurora twilight >= 58°N)
    const arcticSkyGrad = mix(
      mix(color('#152642'), color('#07122b'), smoothstep(float(0.01), float(0.22), dir.y)),
      color('#030816'),
      smoothstep(float(0.18), float(0.58), dir.y)
    )
    const gradCol = mix(baseGradCol, arcticSkyGrad, this.uArcticTwilight.mul(0.94))

    const sunCos = dir.dot(this.uSunDir).clamp(0.0, 1.0)
    const horizonGlow = float(1.0)
      .sub(smoothstep(float(-0.02), float(0.34), dir.y))
      .mul(pow(sunCos, float(2.6)))
      .mul(mix(float(0.32), float(0.62), this.uGoldenFactor))
    const halo = pow(sunCos, float(12.0)).mul(0.36)
    const disc = smoothstep(float(0.9974), float(0.9993), sunCos).mul(1.35)

    // Drifting sculpted cumulus clouds with sunlit warm tops and crisp sky-blue shaded undersides
    const cloudDomeY = dir.y.max(float(0.1))
    const cloudXZ = dir.xz.div(cloudDomeY).mul(1.12)
    const driftT = this.uTime.mul(0.014)
    const cloudBase = tslFbm3(cloudXZ.add(vec2(driftT, driftT.mul(-0.35))))
    const cloudDetail = tslFbm3(cloudXZ.mul(2.25).add(vec2(driftT.mul(1.4), driftT.mul(0.55))))
    const cloudField = cloudBase.mul(0.70).add(cloudDetail.mul(0.30))
    const cloudMask = smoothstep(float(0.47), float(0.75), cloudField)
      .mul(smoothstep(float(0.05), float(0.24), dir.y))
      .mul(this.uCloudCoverage)
    const cloudLit = smoothstep(float(0.42), float(0.76), cloudDetail)
      .mul(0.42)
      .add(pow(sunCos, float(3.5)).mul(0.40))
    const shadedCloud = mix(
      mix(this.uCloudColor.mul(0.68), this.uZenithColor, float(0.26)),
      mix(this.uCloudColor, this.uSunDiscColor, float(0.24)),
      cloudLit.clamp(0.0, 1.0)
    )

    // Crisp two-tier procedural starfield over dark night & Arctic indigo twilight skies
    const starSeed = sin(
      dir.x.mul(311.7).add(dir.y.mul(523.1)).add(dir.z.mul(419.3))
    ).mul(43758.5453)
    const starVal = fract(starSeed)
    const starSeedB = sin(
      dir.x.mul(617.3).sub(dir.y.mul(431.9)).add(dir.z.mul(719.1))
    ).mul(29183.731)
    const starValB = fract(starSeedB)
    const starTwinkle = sin(this.uTime.mul(2.1).add(dir.x.mul(60.0)))
      .mul(0.24)
      .add(0.76)
    const starGate = this.uStarVisibility.max(this.uArcticTwilight.mul(0.92))
    const brightStars = smoothstep(float(0.9962), float(0.9996), starVal)
    const faintStars = smoothstep(float(0.9925), float(0.9995), starValB).mul(0.52)
    const starMask = brightStars.add(faintStars)
      .mul(smoothstep(float(0.06), float(0.32), dir.y))
      .mul(starGate)
      .mul(starTwinkle)
      .mul(float(1.0).sub(cloudMask.mul(0.85)))
    const starColor = mix(color('#c6deff'), color('#fff0d8'), fract(starSeed.mul(13.7))).mul(starMask.mul(1.15))

    // Faint diffuse upper-airglow scatter in the sky dome (main structured curtains render on dedicated 3D vertical ribbons!)
    const tAur = this.uTime.mul(0.18)
    const waveA = sin(dir.x.mul(3.1).add(dir.z.mul(2.3)).add(tAur)).mul(0.055)
    const dyA = dir.y.sub(float(0.24).add(waveA))
    const airglowBand = smoothstep(float(-0.04), float(0.06), dyA).mul(exp(dyA.max(float(0.0)).mul(-6.5)))
    const auroraCol = mix(color('#1fc898'), color('#5b46c4'), smoothstep(float(0.0), float(0.22), dyA)).mul(airglowBand.mul(0.14))
    const auroraGate = this.uAuroraVisibility.mul(float(1.0).sub(cloudMask.mul(0.35)))

    const skyWithSun = gradCol.add(this.uSunDiscColor.mul(halo.add(disc).add(horizonGlow)))
    const skyWithClouds = mix(skyWithSun, shadedCloud, cloudMask.mul(mix(float(1.0), float(0.32), this.uNightFactor.max(this.uArcticTwilight.mul(0.75)))))
    skyMat.colorNode = skyWithClouds
      .add(auroraCol.mul(auroraGate))
      .add(starColor)

    this.skyMesh = new THREE.Mesh(skyGeom, skyMat)
    this.skyMesh.frustumCulled = false
    this.skyMesh.renderOrder = -100
    this.group.add(this.skyMesh)

    // 1a. 3 Layered 3D Vertical-Curtain Aurora Borealis Ribbons (1 draw call, 0 textures, pure-ALU additive shader!)
    // Sharp bright cyan-green lower rim, striated vertical magnetic rays, and smooth violet fade aloft.
    this.auroraRibbonMesh = this.createAuroraRibbons()
    this.group.add(this.auroraRibbonMesh)

    // 1b. Lightweight PMREM IBL Baking Scene
    this.envScene = new THREE.Scene()
    const envGeom = new THREE.SphereGeometry(24, 24, 14)
    const envMat = new THREE.MeshBasicNodeMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    })
    const envDir = positionLocal.normalize()
    const envUpT = smoothstep(float(-0.04), float(0.65), envDir.y)
    const envSkyCol = mix(this.uHorizonColor, this.uZenithColor, pow(envUpT, float(0.72)))
    const envSunCos = envDir.dot(this.uSunDir).clamp(0.0, 1.0)
    const envSunGlow = pow(envSunCos, float(8.0))
      .mul(0.45)
      .add(pow(envSunCos, float(48.0)).mul(0.85))
    const envHorizonWarm = float(1.0)
      .sub(smoothstep(float(-0.02), float(0.36), envDir.y))
      .mul(pow(envSunCos, float(2.5)))
      .mul(0.3)
    const envUpper = envSkyCol.add(
      this.uSunDiscColor.mul(envSunGlow.add(envHorizonWarm)).mul(this.uEnvSunGlowScale)
    )
    const groundT = float(1.0).sub(smoothstep(float(-0.38), float(0.04), envDir.y))
    envMat.colorNode = mix(envUpper, this.uGroundBounceColor, groundT)
    this.envMesh = new THREE.Mesh(envGeom, envMat)
    this.envScene.add(this.envMesh)

    // 2. Directional Sun / Moon Light with 3-Level WebGPU CSM
    this.sunLight = new THREE.DirectionalLight(0xffe6bf, 2.5)
    this.sunLight.castShadow = true
    this.sunLight.shadow.mapSize.set(CSM_CASCADE_MAP_SIZE, CSM_CASCADE_MAP_SIZE)
    this.sunLight.shadow.camera.near = 1
    this.sunLight.shadow.camera.far = 700
    const d = 56
    this.sunLight.shadow.camera.left = -d
    this.sunLight.shadow.camera.right = d
    this.sunLight.shadow.camera.top = d
    this.sunLight.shadow.camera.bottom = -d
    this.sunLight.shadow.bias = -0.00024
    this.sunLight.shadow.normalBias = 0.022
    this.csmShadowNode = new RailCSMShadowNode(this.sunLight)
    ;(this.sunLight.shadow as unknown as { shadowNode: RailCSMShadowNode }).shadowNode =
      this.csmShadowNode
    this.group.add(this.sunLight)
    this.group.add(this.sunLight.target)

    // 3. Soft Hemisphere Fill Light
    this.hemiLight = new THREE.HemisphereLight(0xa4c8ea, 0x5c646d, 0.85)
    this.group.add(this.hemiLight)

    // 4. Analytical Height Fog + Rayleigh/Mie Aerial Perspective (pure TSL scene.fogNode)
    this.fog = new THREE.FogExp2(0xd8cbb8, 0.00042)
    scene.fog = this.fog

    const fogEye = mix(cameraPosition, this.uFogEye, this.uFogEyeBlend)
    const viewVec = positionWorld.sub(fogEye)
    const viewDist = viewVec.length()
    const viewDir = viewVec.div(viewDist.max(float(0.001)))
    const nearDist = viewDist.sub(float(36.0)).max(float(0.0))

    const camY = fogEye.y.max(float(-2.0))
    const targetY = positionWorld.y.max(float(-2.0))
    const distanceOpticalDepth = nearDist.mul(this.uFogDensity)

    // Integrate exp(-height * falloff) along the actual ray. Starting from its lower
    // endpoint keeps both upward and downward aerial rays stable across many
    // scale heights, without clipping or overflowing signed-height exponentials.
    const heightPathIntegral = Fn(() => {
      const lowerY = camY.min(targetY).max(0).toVar()
      const delta = abs(targetY.sub(camY)).mul(this.uFogHeightFalloff).toVar()
      const lowerDensity = exp(lowerY.mul(this.uFogHeightFalloff).negate()).toVar()
      const exact = float(1).sub(exp(delta.negate())).div(delta.max(0.001))
      const nearLevel = float(1).sub(delta.mul(0.5)).add(delta.mul(delta).div(6))
      return lowerDensity.mul(select(delta.lessThan(0.01), nearLevel, exact))
    })()
    const heightOpticalDepth = nearDist.mul(this.uHeightFogDensity).mul(heightPathIntegral)

    const expVolumetricFog = float(1.0).sub(
      exp(distanceOpticalDepth.add(heightOpticalDepth).negate())
    )
    const lowTargetWeight = exp(
      targetY.max(float(0.0)).mul(this.uFogHeightFalloff).clamp(0.0, 10.0).negate()
    )
    // Beer-Lambert extinction already supplies aerial perspective. A second
    // zoom-dependent veil washed out nearby roofs and shadows when orbiting.
    // Smoothly dissolve Ring 2's outer mountain horizon (3,200–5,050m) into atmospheric sky perspective
    const horizonMerge = smoothstep(float(2600.0), float(5050.0), viewDist).mul(0.95)
      .mul(float(1.0).sub(smoothstep(float(60.0), float(300.0), targetY.sub(camY)).mul(this.uFarRelief).mul(0.8)))
    const farFogCeiling = mix(
      this.uMaxFogOpacity,
      float(0.995),
      smoothstep(float(4150.0), float(5150.0), viewDist)
    )
    const fogFactor = expVolumetricFog
      .max(horizonMerge)
      .clamp(0.0, 1.0)
      .min(farFogCeiling)

    const cosTheta = viewDir.dot(this.uSunDir).clamp(-1.0, 1.0)
    const g = this.uMieG
    const g2 = g.mul(g)
    const oneMinusG2 = float(1.0).sub(g2)
    const hgDenom = pow(
      float(1.0).add(g2).sub(g.mul(2.0).mul(cosTheta)).max(float(0.02)),
      float(1.5)
    )
    const hgRaw = oneMinusG2.div(hgDenom)
    const hgPeak = oneMinusG2.div(pow(float(1.0).sub(g).max(float(0.02)), float(3.0)))
    const hgFloor = oneMinusG2.div(pow(float(1.0).add(g), float(3.0)))
    const miePhase = hgRaw.sub(hgFloor).div(hgPeak.sub(hgFloor).max(float(0.001))).clamp(0.0, 1.0)

    const sunScatter = miePhase.mul(this.uSunScatterStrength).mul(1.08).clamp(0.0, 0.78)
    const aerialCoolWeight = lowTargetWeight
      .mul(this.uValleyCoolStrength)
      .add(smoothstep(float(220.0), float(1500.0), viewDist).mul(0.45))
      .clamp(0.0, 0.90)
    const valleyBaseColor = mix(this.uFogHorizonColor, this.uFogValleyColor, aerialCoolWeight)
    const horizonBlended = mix(valleyBaseColor, this.uFogHorizonColor, horizonMerge.mul(0.84))
    const scatteredFogColor = mix(horizonBlended, this.uFogSunColor, sunScatter)
    ;(scene as any).fogNode = fog(scatteredFogColor, fogFactor)
    this.horizonBandNodes = {
      fogColor: scatteredFogColor,
      fogFactor,
      fogDensity: this.uFogDensity,
      mist: this.uWeatherMistFactor,
      night: this.uNightFactor,
      light: this.uHorizonBandLight
    }

    // 5. Camera-Relative Wrapped Instanced Snowfall & Rain Streaks
    this.rainMesh = this.buildRainSystem()
    this.snowMesh = this.buildSnowSystem()
    this.group.add(this.rainMesh)
    this.group.add(this.snowMesh)

    scene.add(this.group)
  }

  private buildRainSystem(): THREE.InstancedMesh {
    const rainCount = 1100
    const streakGeom = new THREE.PlaneGeometry(1, 1)
    const rainDataArray = new Float32Array(rainCount * 4)
    const volXZ = 46.0
    const volH = 24.0
    let rSeed = 918273
    const nextRand = () => {
      rSeed = (rSeed * 1664525 + 1013904223) >>> 0
      return rSeed / 4294967296
    }
    for (let i = 0; i < rainCount; i++) {
      rainDataArray[i * 4 + 0] = nextRand() * volXZ
      rainDataArray[i * 4 + 1] = nextRand() * volH
      rainDataArray[i * 4 + 2] = nextRand() * volXZ
      rainDataArray[i * 4 + 3] = nextRand()
    }
    streakGeom.setAttribute('aRainData', new THREE.InstancedBufferAttribute(rainDataArray, 4))

    const rainMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false
    })

    const rainData = attribute('aRainData', 'vec4')
    const dropSeed = rainData.w
    const volXZF = float(volXZ)
    const volHF = float(volH)
    const halfVolXZ = float(volXZ * 0.5)
    const halfVolH = float(volH * 0.5)

    const fallSpeed = mix(float(16.0), float(22.0), dropSeed)
    const rawCenterX = rainData.x.add(this.uTime.mul(1.8))
    const rawCenterY = rainData.y.sub(this.uTime.mul(fallSpeed))
    const rawCenterZ = rainData.z.add(this.uTime.mul(0.8))

    // Wrap drop center BEFORE quad expansion (eliminates stretched wrap triangles!)
    const relX = fract(rawCenterX.sub(this.uPrecipCenter.x).div(volXZF)).mul(volXZF).sub(halfVolXZ)
    const wrappedFracY = fract(rawCenterY.sub(this.uPrecipCenter.y).div(volHF))
    const relY = wrappedFracY.mul(volHF).sub(halfVolH).add(float(4.5))
    const relZ = fract(rawCenterZ.sub(this.uPrecipCenter.z).div(volXZF)).mul(volXZF).sub(halfVolXZ)

    const dropCenter = vec3(
      this.uPrecipCenter.x.add(relX),
      this.uPrecipCenter.y.add(relY),
      this.uPrecipCenter.z.add(relZ)
    )

    const tiltX = mix(float(0.08), float(0.13), dropSeed)
    const tiltZ = mix(float(0.02), float(0.05), fract(dropSeed.mul(7.13)))
    const streakAxis = vec3(tiltX.negate(), float(1.0), tiltZ.negate()).normalize()
    const toCamVec = cameraPosition.sub(dropCenter)
    const distToCam = toCamVec.length().max(float(0.001))
    const toCamDir = toCamVec.div(distToCam)
    const rawRight = cross(toCamDir, streakAxis)
    const rightDir = rawRight.div(rawRight.length().max(float(0.001)))

    const activeScale = smoothstep(float(0.0), float(0.005), this.uRainOpacity)
    const streakWidth = mix(float(0.009), float(0.015), dropSeed).mul(activeScale)
    const streakLength = mix(float(0.75), float(1.18), fract(dropSeed.mul(3.71))).mul(activeScale)

    rainMat.positionNode = dropCenter
      .add(rightDir.mul(positionGeometry.x.mul(streakWidth)))
      .add(streakAxis.mul(positionGeometry.y.mul(streakLength)))

    const rainUv = uv()
    const longFade = smoothstep(float(0.0), float(0.22), rainUv.y).mul(
      float(1.0).sub(smoothstep(float(0.18), float(1.0), rainUv.y))
    )
    const crossDist = abs(rainUv.x.sub(0.5)).mul(2.0)
    const crossSoft = float(1.0).sub(smoothstep(float(0.0), float(1.0), crossDist))
    const nearFade = smoothstep(float(3.2), float(6.5), distToCam)
    const farFade = float(1.0).sub(smoothstep(float(18.0), float(26.0), distToCam))
    const boxFade = smoothstep(float(0.0), float(0.14), wrappedFracY).mul(
      float(1.0).sub(smoothstep(float(0.86), float(1.0), wrappedFracY))
    )

    const rainTint = mix(color('#8fa7bc'), this.uHorizonColor, float(0.45)).mul(
      mix(float(0.48), float(0.92), this.uDaylightFactor)
    )
    rainMat.colorNode = rainTint
    rainMat.opacityNode = this.uRainOpacity
      .mul(longFade)
      .mul(crossSoft.mul(crossSoft))
      .mul(nearFade)
      .mul(farFade)
      .mul(boxFade)
      .clamp(0.0, 0.28)

    const mesh = new THREE.InstancedMesh(streakGeom, rainMat, rainCount)
    mesh.name = 'RainStreaks'
    mesh.frustumCulled = false
    mesh.visible = false
    mesh.renderOrder = 6
    const id = new THREE.Matrix4()
    for (let i = 0; i < rainCount; i++) mesh.setMatrixAt(i, id)
    mesh.instanceMatrix.needsUpdate = true
    return mesh
  }

  private buildSnowSystem(): THREE.InstancedMesh {
    const snowCount = 1500
    const flakeGeom = new THREE.PlaneGeometry(1, 1)
    const snowDataArray = new Float32Array(snowCount * 4)
    const volXZ = 54.0
    const volH = 26.0
    let sSeed = 445197
    const nextRand = () => {
      sSeed = (sSeed * 1664525 + 1013904223) >>> 0
      return sSeed / 4294967296
    }
    for (let i = 0; i < snowCount; i++) {
      snowDataArray[i * 4 + 0] = nextRand() * volXZ
      snowDataArray[i * 4 + 1] = nextRand() * volH
      snowDataArray[i * 4 + 2] = nextRand() * volXZ
      snowDataArray[i * 4 + 3] = nextRand()
    }
    flakeGeom.setAttribute('aSnowData', new THREE.InstancedBufferAttribute(snowDataArray, 4))

    const snowMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false
    })

    const snowData = attribute('aSnowData', 'vec4')
    const flakeSeed = snowData.w
    const volXZF = float(volXZ)
    const volHF = float(volH)
    const halfVolXZ = float(volXZ * 0.5)
    const halfVolH = float(volH * 0.5)

    // Gentle fluttering snowfall
    const fallSpeed = mix(float(1.65), float(3.25), flakeSeed)
    const flutterPhase = this.uTime.mul(mix(float(1.1), float(2.2), flakeSeed)).add(flakeSeed.mul(31.4))
    const rawCenterX = snowData.x.add(sin(flutterPhase).mul(1.1)).add(this.uTime.mul(0.85))
    const rawCenterY = snowData.y.sub(this.uTime.mul(fallSpeed))
    const rawCenterZ = snowData.z.add(cos(flutterPhase.mul(0.85)).mul(1.1)).add(this.uTime.mul(0.35))

    // Wrap strictly on per-instance center BEFORE quad expansion
    const relX = fract(rawCenterX.sub(this.uPrecipCenter.x).div(volXZF)).mul(volXZF).sub(halfVolXZ)
    const wrappedFracY = fract(rawCenterY.sub(this.uPrecipCenter.y).div(volHF))
    const relY = wrappedFracY.mul(volHF).sub(halfVolH).add(float(3.8))
    const relZ = fract(rawCenterZ.sub(this.uPrecipCenter.z).div(volXZF)).mul(volXZF).sub(halfVolXZ)

    const flakeCenter = vec3(
      this.uPrecipCenter.x.add(relX),
      this.uPrecipCenter.y.add(relY),
      this.uPrecipCenter.z.add(relZ)
    )

    const toCamVec = cameraPosition.sub(flakeCenter)
    const distToCam = toCamVec.length().max(float(0.001))
    const toCamDir = toCamVec.div(distToCam)
    const worldUp = vec3(0.0, 1.0, 0.0)
    const rawRight = cross(worldUp, toCamDir)
    const rightDir = rawRight.div(rawRight.length().max(float(0.001)))
    const upDir = cross(toCamDir, rightDir).normalize()

    const activeScale = smoothstep(float(0.0), float(0.005), this.uSnowOpacity)
    const flakeSize = mix(float(0.045), float(0.11), flakeSeed).mul(activeScale)

    snowMat.positionNode = flakeCenter
      .add(rightDir.mul(positionGeometry.x.mul(flakeSize)))
      .add(upDir.mul(positionGeometry.y.mul(flakeSize)))

    const flakeUv = uv().sub(0.5).mul(2.0)
    const radial = flakeUv.length()
    const flakeCircle = float(1.0).sub(smoothstep(float(0.25), float(1.0), radial))
    const nearFade = smoothstep(float(3.4), float(7.0), distToCam)
    const farFade = float(1.0).sub(smoothstep(float(20.0), float(30.0), distToCam))
    const boxFade = smoothstep(float(0.0), float(0.12), wrappedFracY).mul(
      float(1.0).sub(smoothstep(float(0.88), float(1.0), wrappedFracY))
    )

    const snowColor = mix(
      mix(color('#b7cbe0'), color('#eef4fa'), this.uDaylightFactor),
      color('#ffd9b0'),
      this.uGoldenFactor.mul(0.35)
    )
    snowMat.colorNode = snowColor
    snowMat.opacityNode = this.uSnowOpacity
      .mul(flakeCircle.mul(flakeCircle))
      .mul(nearFade)
      .mul(farFade)
      .mul(boxFade)
      .clamp(0.0, 0.72)

    const mesh = new THREE.InstancedMesh(flakeGeom, snowMat, snowCount)
    mesh.name = 'Snowflakes'
    mesh.frustumCulled = false
    mesh.visible = false
    mesh.renderOrder = 6
    const id = new THREE.Matrix4()
    for (let i = 0; i < snowCount; i++) mesh.setMatrixAt(i, id)
    mesh.instanceMatrix.needsUpdate = true
    return mesh
  }

  public initEnvironment(renderer: THREE.WebGPURenderer): void {
    let pmrem: THREE.PMREMGenerator | null = null
    const prevZenith = this.uZenithColor.value.clone()
    const prevHorizon = this.uHorizonColor.value.clone()
    const prevSunDisc = this.uSunDiscColor.value.clone()
    const prevGround = this.uGroundBounceColor.value.clone()
    const prevSunDir = this.uSunDir.value.clone()
    const prevGlowScale = this.uEnvSunGlowScale.value

    const t0 = typeof performance !== 'undefined' ? performance.now() : 0
    try {
      pmrem = new THREE.PMREMGenerator(renderer)
      for (const presetId of IBL_PRESET_IDS) {
        const spec = IBL_BAKE_SPECS[presetId]
        this.uZenithColor.value.set(spec.zenith)
        this.uHorizonColor.value.set(spec.horizon)
        this.uSunDiscColor.value.set(spec.sunDisc)
        this.uGroundBounceColor.value.set(spec.ground)
        this.uSunDir.value.set(spec.sunDir[0], spec.sunDir[1], spec.sunDir[2]).normalize()
        this.uEnvSunGlowScale.value = spec.sunGlowScale

        const prevRT = this.envRTs[presetId]
        const nextRT = pmrem.fromScene(this.envScene, 0.04, 0.1, 100, { size: 64 })
        this.envRTs[presetId] = nextRT
        if (prevRT && prevRT !== nextRT) {
          prevRT.dispose()
        }
      }

      const initialA = this.envRTs[this.activeIblState.primary] ?? this.envRTs.noon
      const initialB = this.envRTs[this.activeIblState.secondary] ?? initialA
      if (initialA && initialB) {
        this.envPmremA = pmremTexture(initialA.texture)
        this.envPmremB = pmremTexture(initialB.texture)
        this.uEnvBlend.value = this.activeIblState.blend
        ;(this.scene as any).environmentNode = mix(
          this.envPmremA,
          this.envPmremB,
          this.uEnvBlend
        )
        this.scene.environment = this.envChangeSignal
      }
      this.envBakeDurationMs =
        typeof performance !== 'undefined' ? Math.round((performance.now() - t0) * 100) / 100 : 0
    } catch {
      // Fall back cleanly to HemisphereLight + DirectionalLight
    } finally {
      this.uZenithColor.value.copy(prevZenith)
      this.uHorizonColor.value.copy(prevHorizon)
      this.uSunDiscColor.value.copy(prevSunDisc)
      this.uGroundBounceColor.value.copy(prevGround)
      this.uSunDir.value.copy(prevSunDir)
      this.uEnvSunGlowScale.value = prevGlowScale
      pmrem?.dispose()
    }
  }

  public setShadowCamera(camera: THREE.PerspectiveCamera): void {
    this.csmShadowNode.setMainCamera(camera)
  }

  public getCsmDiagnostics(): CsmDiagnostics {
    return this.csmShadowNode.getDiagnostics()
  }

  public setPrecipWarmupVisible(visible: boolean): void {
    this.rainMesh.visible = visible
    this.snowMesh.visible = visible
  }

  public update(
    elapsed: number,
    timeOfDay: number,
    weather: WeatherPreset,
    focusPos: THREE.Vector3,
    snowLineWeight = 0.85,
    auroraBoost = 0.45,
    latDeg = 46.8,
    marshHumidity = 0.0,
    weatherMix?: { clear: number; mist: number; rain: number; snow: number },
    wetnessOverride?: number,
    dayOfYear?: number,
    easeDt?: number
  ): void {
    this.uTime.value = elapsed
    this.uSnowLineWeight.value = snowLineWeight
    this.skyMesh.position.copy(focusPos)
    this.auroraRibbonMesh.position.copy(focusPos)

    const snap = easeDt === undefined
    const mix = this.easedMix
    for (const k of ['clear', 'mist', 'rain', 'snow'] as const) {
      const target = weatherMix ? weatherMix[k] : weather === k ? 1 : 0
      mix[k] = snap ? target : easeToward(mix[k], target, easeDt)
    }
    this.weatherLight = mix.clear + 0.86 * mix.snow + 0.72 * mix.mist + 0.56 * mix.rain
    this.easedMarsh = snap ? marshHumidity : easeToward(this.easedMarsh, marshHumidity, easeDt)

    const profile = computeBlendedAtmosphereProfile({ timeOfDay, mix, latDeg, marshHumidity: this.easedMarsh, dayOfYear })
    const { sunElev, sunAzimuth, daylightFactor, goldenFactor, nightFactor } = profile

    this.sunDirection.set(sunAzimuth * 0.85, Math.max(-0.45, sunElev), 0.48).normalize()
    this.uSunDir.value.copy(this.sunDirection)

    this.daylightFactor = daylightFactor
    this.goldenFactor = goldenFactor
    this.nightFactor = nightFactor
    this.recommendedExposure = profile.recommendedExposure
    this.bloomThreshold = profile.bloomThreshold
    this.bloomStrength = profile.bloomStrength
    this.weatherMistFactor = profile.weatherMistFactor

    const zenith = this.cTmpZenith
      .copy(this.cDayZenith)
      .lerp(this.cGoldenZenith, goldenFactor * 0.78)
      .lerp(this.cNightZenith, nightFactor)
    const horizon = this.cTmpHorizon
      .copy(this.cDayHorizon)
      .lerp(this.cGoldenHorizon, goldenFactor * 0.76)
      .lerp(this.cNightHorizon, nightFactor)
    const valleyTint = this.cTmpValley
      .copy(this.cValleyDay)
      .lerp(this.cValleyGolden, goldenFactor * 0.78)
      .lerp(this.cValleyNight, nightFactor)

    const warmingUp = !this.hasWarmedPrecip && elapsed === 0
    if (elapsed > 0) this.hasWarmedPrecip = true

    const snowMixW = mix.snow
    const rainMixW = mix.rain
    const mistMixW = mix.mist

    if (snowMixW > 0.01) {
      const snowZenith = this.cTmpWeather
        .set('#839cb4')
        .multiplyScalar(THREE.MathUtils.lerp(0.24, 0.92, daylightFactor))
      zenith.lerp(snowZenith, 0.34 * snowMixW)
      const snowHorizon = this.cTmpWeather
        .set('#c8d8e6')
        .multiplyScalar(THREE.MathUtils.lerp(0.24, 0.95, daylightFactor))
      horizon.lerp(snowHorizon, 0.36 * snowMixW)
    }
    if (mistMixW > 0.01) {
      const mistZenith = this.cTmpWeather
        .set('#8ca2b2')
        .multiplyScalar(THREE.MathUtils.lerp(0.26, 0.92, daylightFactor))
      zenith.lerp(mistZenith, 0.70 * mistMixW)
      const mistHorizon = this.cTmpWeather
        .set('#bccad4')
        .multiplyScalar(THREE.MathUtils.lerp(0.24, 0.90, daylightFactor))
      horizon.lerp(mistHorizon, 0.74 * mistMixW)
      const mistValley = this.cTmpWeather
        .set('#93a9b8')
        .multiplyScalar(THREE.MathUtils.lerp(0.22, 0.88, daylightFactor))
      valleyTint.lerp(mistValley, 0.72 * mistMixW)
    }
    if (rainMixW > 0.01) {
      const stormCol = this.cTmpWeather
        .set('#637587')
        .multiplyScalar(THREE.MathUtils.lerp(0.22, 0.82, daylightFactor))
      zenith.lerp(stormCol, 0.80 * rainMixW)
      horizon.lerp(stormCol, 0.80 * rainMixW)
      valleyTint.lerp(stormCol, 0.76 * rainMixW)
    }

    if (typeof wetnessOverride === 'number') {
      this.wetness = wetnessOverride
    } else {
      const targetWet =
        rainMixW * 0.88 + mistMixW * 0.38 + snowMixW * 0.18 + (1 - Math.min(1, rainMixW + mistMixW + snowMixW)) * 0.05
      this.wetness = THREE.MathUtils.lerp(this.wetness, targetWet, 0.06)
    }

    this.snowMesh.visible = snowMixW > 0.02 || warmingUp
    this.rainMesh.visible = rainMixW > 0.02 || warmingUp
    this.uSnowOpacity.value = 0.64 * snowMixW
    this.uRainOpacity.value = 0.26 * rainMixW
    if (snowMixW > 0.02 || rainMixW > 0.02) {
      this.uPrecipCenter.value.copy(focusPos)
    }

    this.uZenithColor.value.copy(zenith)
    this.uHorizonColor.value.copy(horizon)
    this.skyZenithColor.copy(zenith)
    this.skyHorizonColor.copy(horizon)

    const clearNightBoost = 1.0 - 0.76 * Math.min(1, rainMixW + mistMixW)
    this.uStarVisibility.value = nightFactor * clearNightBoost
    const auroraBase = Math.max(0, (nightFactor - 0.30) / 0.70)
    // Strict Arctic Aurora latitude & sky clarity gate:
    // Strictly ZERO below 58.0°N/S (no green aurora over 46.8°N Zurich or 55.9°N Edinburgh!)
    // and strictly ZERO in overcast rain or dense mist — making Bergen (60.4°N), Bering (65.7°N) & Kamchatka genuinely special!
    const absLat = Math.abs(latDeg)
    const latGate =
      absLat < 58.0 ? 0.0 : THREE.MathUtils.smoothstep(absLat, 58.0, 61.5)
    const skyClearForAurora = THREE.MathUtils.clamp(1.0 - rainMixW * 2.5 - mistMixW * 1.4, 0, 1)
    const arcticBrilliance = 1.0 + Math.min(0.65, Math.max(0, absLat - 58.0) * 0.085)
    this.auroraVisibility =
      auroraBase * latGate * skyClearForAurora * (0.55 + auroraBoost * 1.25) * arcticBrilliance
    this.uAuroraVisibility.value = this.auroraVisibility
    const arcticTwilightGate = latGate * THREE.MathUtils.smoothstep(nightFactor, 0.22, 0.62) * skyClearForAurora
    this.uArcticTwilight.value = arcticTwilightGate
    this.auroraRibbonMesh.visible = this.auroraVisibility > 0.015
    if (arcticTwilightGate > 0.01) {
      // Deepen sky, horizon fog, valley mist & IBL together for coherent dark indigo-navy Arctic twilight!
      zenith.lerp(this.cTmpWeather.set('#050d22'), arcticTwilightGate * 0.90)
      horizon.lerp(this.cTmpWeather.set('#142542'), arcticTwilightGate * 0.84)
      valleyTint.lerp(this.cTmpWeather.set('#0d1c36'), arcticTwilightGate * 0.84)
      this.skyZenithColor.copy(zenith)
      this.skyHorizonColor.copy(horizon)
      this.uZenithColor.value.copy(zenith)
      this.uHorizonColor.value.copy(horizon)
    }

    // Cloud tint & coverage
    const cloudCol = this.cTmpCloud
      .copy(this.cCloudDay)
      .lerp(this.cCloudGolden, goldenFactor * 0.82)
      .lerp(this.cCloudNight, Math.max(nightFactor, arcticTwilightGate * 0.92))
    this.uCloudColor.value.copy(cloudCol)
    this.uCloudCoverage.value =
      0.30 * mix.clear +
      0.58 * snowMixW +
      0.76 * mistMixW +
      0.84 * rainMixW

    // Sun/Moon directional light
    const isNightLight = nightFactor > 0.65
    const activeDir = isNightLight ? this.vMoonDir : this.sunDirection
    this.activeLightDir.copy(activeDir)
    this.csmShadowNode.setSunDirection(this.activeLightDir)
    const lightDist = 220
    this.sunLight.position.set(
      focusPos.x + activeDir.x * lightDist,
      focusPos.y + Math.max(25, activeDir.y * lightDist),
      focusPos.z + activeDir.z * lightDist
    )
    this.sunLight.target.position.copy(focusPos)
    this.sunLight.target.updateMatrixWorld()

    const sunDisc = this.cTmpDisc
      .copy(this.cSunDay)
      .lerp(this.cSunGolden, goldenFactor * 0.88)
      .lerp(this.cMoonTint, nightFactor)
    this.uSunDiscColor.value.copy(sunDisc)
    this.sunLightColor.copy(sunDisc)
    this.sunLight.color.copy(sunDisc)
    this.sunLight.intensity = profile.sunIntensity

    // Natural outdoor sky-dome hemisphere bounce: crisp sky-blue shadow fill by day, cool cobalt at golden hour, deep indigo at night
    const coolShadowSky = this.cTmpHemiSky
      .set('#386299')
      .lerp(zenith, 0.42)
      .lerp(this.cTmpWeather.set('#628ec0'), daylightFactor * (1 - goldenFactor * 0.65) * 0.55)
      .lerp(this.cTmpWeather.set('#294575'), goldenFactor * 0.48 + nightFactor * 0.72)
    this.cTmpHemiGround.set('#2c3640').lerp(this.cTmpWeather.set('#544c40'), daylightFactor * 0.82).lerp(coolShadowSky, 0.20)
    this.hemiLight.color.copy(coolShadowSky)
    this.hemiLight.groundColor.copy(this.cTmpHemiGround)
    this.hemiLight.intensity = profile.hemiIntensity
    this.uHorizonBandLight.value
      .copy(sunDisc)
      .multiplyScalar(profile.sunIntensity * HORIZON_SUN_SHARE * Math.max(0, Math.min(1, this.activeLightDir.y * 4)))
      .add(this.cTmpWeather.copy(coolShadowSky).multiplyScalar(profile.hemiIntensity * HORIZON_SKY_SHARE))
      .add(this.cTmpWeather.copy(this.cTmpHemiGround).multiplyScalar(profile.hemiIntensity * HORIZON_GROUND_SHARE))
      .multiplyScalar(1 / Math.PI)

    // Fog uniforms
    this.uFogHorizonColor.value.copy(horizon)
    this.uFogValleyColor.value.copy(valleyTint)
    this.uFogSunColor.value.copy(sunDisc)
    this.uFogDensity.value = profile.fogDensity
    this.uHeightFogDensity.value = profile.heightFogDensity
    this.uFogHeightFalloff.value = profile.fogHeightFalloff
    this.uMieG.value = profile.mieG
    this.uSunScatterStrength.value = profile.mieScatterStrength
    this.uValleyCoolStrength.value = profile.rayleighCoolStrength
    this.uMaxFogOpacity.value = profile.maxFogOpacity
    this.uDaylightFactor.value = daylightFactor
    this.uGoldenFactor.value = goldenFactor
    this.uNightFactor.value = nightFactor
    this.uWeatherMistFactor.value = profile.weatherMistFactor
    this.fog.color.copy(horizon)
    this.fog.density = profile.fogDensity

    // Blend pre-baked PMREM IBL
    const wantedIbl = computeIblBlendState({ daylightFactor, goldenFactor, nightFactor, weather })
    const nextIbl = snap ? wantedIbl : easeIbl(this.activeIblState, wantedIbl, easeDt)
    this.activeIblState = nextIbl
    this.uEnvBlend.value = nextIbl.blend
    if (this.envPmremA && this.envPmremB) {
      const rtA = this.envRTs[nextIbl.primary]
      const rtB = this.envRTs[nextIbl.secondary]
      if (rtA && rtB && (this.envPmremA.value !== rtA.texture || this.envPmremB.value !== rtB.texture)) {
        this.envPmremA.value = rtA.texture
        this.envPmremB.value = rtB.texture
        this.envChangeSignal.dispose()
      }
    }
    this.scene.environmentIntensity = profile.envIntensity
  }

  /**
   * Builds 3 layered undulating 3D vertical-curtain Aurora Borealis ribbons merged into 1 draw call.
   * Cheap pure-ALU additive TSL shader: sharp bright cyan-green lower rim, striated vertical rays,
   * and smooth fade to faint green/violet aloft. Only visible when `auroraVisibility > 0.015` (>= 58°N).
   */
  private createAuroraRibbons(): THREE.Mesh {
    const ribbons = [
      { radius: 5050, baseY: 640, height: 1550, startDeg: -140, spanDeg: 260, ampR: 480, freqR: 2.8, phase: 0.4, strength: 1.0 },
      { radius: 5750, baseY: 820, height: 1750, startDeg: -20, spanDeg: 255, ampR: 540, freqR: 3.3, phase: 2.1, strength: 0.85 },
      { radius: 6450, baseY: 980, height: 1900, startDeg: 115, spanDeg: 250, ampR: 510, freqR: 2.5, phase: 4.3, strength: 0.72 }
    ]
    const segsU = 96
    const segsV = 6
    const pos: number[] = []
    const uvs: number[] = []
    const ribbonMeta: number[] = []
    const indices: number[] = []
    let baseVertex = 0

    for (const r of ribbons) {
      const startRad = (r.startDeg * Math.PI) / 180
      const spanRad = (r.spanDeg * Math.PI) / 180
      for (let iv = 0; iv <= segsV; iv++) {
        const v = iv / segsV
        // Slight outward geomagnetic lean aloft so curtains flare naturally like real field-aligned rays
        const leanR = v * 220
        for (let iu = 0; iu <= segsU; iu++) {
          const u = iu / segsU
          const ang = startRad + u * spanRad
          const fold =
            Math.sin(ang * r.freqR + r.phase) * r.ampR +
            Math.cos(ang * (r.freqR * 2.1) - r.phase * 1.4) * (r.ampR * 0.34)
          const rad = r.radius + fold + leanR
          const baseWave = Math.sin(ang * 3.0 + r.phase) * 95 + Math.cos(ang * 5.2 - r.phase) * 42
          const x = Math.cos(ang) * rad
          const z = Math.sin(ang) * rad
          const y = r.baseY + baseWave + v * r.height
          pos.push(x, y, z)
          uvs.push(u, v)
          ribbonMeta.push(r.phase, r.strength)
        }
      }
      const stride = segsU + 1
      for (let iv = 0; iv < segsV; iv++) {
        for (let iu = 0; iu < segsU; iu++) {
          const i0 = baseVertex + iv * stride + iu
          const i1 = i0 + 1
          const i2 = i0 + stride
          const i3 = i2 + 1
          indices.push(i0, i2, i1, i1, i2, i3)
        }
      }
      baseVertex += (segsU + 1) * (segsV + 1)
    }

    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geom.setAttribute('aRibbon', new THREE.Float32BufferAttribute(ribbonMeta, 2))
    geom.setIndex(indices)

    const mat = new THREE.MeshBasicNodeMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending
    })
    mat.name = 'ArcticAuroraRibbons'

    const ribbonUv = uv()
    const meta = attribute('aRibbon', 'vec2')
    const auroraShade = Fn(() => {
      const u = ribbonUv.x.toVar()
      const v = ribbonUv.y.toVar()
      const phase = meta.x.toVar()
      const strength = meta.y.toVar()
      const t = this.uTime.mul(0.22).toVar()

      // Smooth end taper so ribbon arcs never end abruptly
      const endFade = smoothstep(float(0.0), float(0.14), u).mul(smoothstep(float(1.0), float(0.86), u)).toVar()

      // Razor-bright thin cyan-green lower ionization rim + delicate vertical ray tail fading to faint violet aloft
      const lowerEdge = smoothstep(float(0.0), float(0.048), v).toVar()
      const lowerCore = smoothstep(float(0.0), float(0.036), v).mul(exp(v.mul(-13.5))).toVar()
      const upperFade = exp(v.mul(-2.85)).mul(float(1.0).sub(smoothstep(float(0.70), float(1.0), v))).toVar()

      // High-contrast striated vertical magnetic-field rays drifting organically along each curtain
      const sway = sin(u.mul(18.0).add(phase).add(t.mul(0.55))).mul(0.32).toVar()
      const rayA = sin(u.mul(128.0).add(sway.mul(7.0)).add(phase.mul(2.3)).add(t.mul(1.05))).mul(0.5).add(0.5).toVar()
      const rayB = sin(u.mul(236.0).sub(sway.mul(11.0)).add(phase.mul(4.1)).sub(t.mul(0.8))).mul(0.5).add(0.5).toVar()
      const rayBroad = sin(u.mul(36.0).add(phase.mul(1.7)).add(t.mul(0.38))).mul(0.5).add(0.5).toVar()
      const rays = pow(rayA, float(2.5)).mul(0.62).add(pow(rayB, float(3.2)).mul(0.32)).add(pow(rayBroad, float(1.5)).mul(0.18)).toVar()
      const curtainBreak = smoothstep(float(0.18), float(0.80), sin(u.mul(13.0).add(phase.mul(2.0)).add(t.mul(0.2))).mul(0.5).add(0.5)).toVar()

      // Vertical spectral profile: luminous cyan-green lower rim -> crisp emerald mid -> delicate violet aloft
      const lowerCol = mix(color('#52ffd4'), color('#1ee29e'), smoothstep(float(0.03), float(0.18), v)).toVar()
      const upperCol = mix(lowerCol, color('#844eff'), smoothstep(float(0.18), float(0.66), v)).toVar()
      const rimBoost = color('#78ffe2').mul(lowerCore.mul(1.15)).toVar()

      const intensity = lowerEdge.mul(upperFade).mul(rays.mul(0.90).add(0.10)).mul(curtainBreak.mul(0.82).add(0.18)).mul(endFade).mul(strength).toVar()
      const gate = this.uAuroraVisibility.mul(float(1.0).sub(this.uCloudCoverage.mul(0.32))).clamp(0.0, 1.5).toVar()
      return upperCol.mul(intensity.mul(1.05)).add(rimBoost.mul(endFade).mul(curtainBreak).mul(rays.mul(0.75).add(0.25)).mul(strength)).mul(gate)
    })

    mat.colorNode = auroraShade()
    mat.opacityNode = float(1.0)
    const mesh = new THREE.Mesh(geom, mat)
    mesh.name = 'ArcticAuroraRibbons'
    mesh.frustumCulled = false
    mesh.renderOrder = -95
    mesh.visible = false
    return mesh
  }

  public dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const id of IBL_PRESET_IDS) {
      this.envRTs[id]?.dispose()
      this.envRTs[id] = null
    }
    disposeObject3D(this.envScene)
    disposeObject3D(this.group)
  }
}
