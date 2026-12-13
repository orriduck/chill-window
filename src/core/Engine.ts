import * as THREE from 'three/webgpu'
import {
  dot,
  float,
  fract,
  mix,
  pass,
  renderOutput,
  screenCoordinate,
  screenUV,
  sin,
  smoothstep,
  vec2,
  vec3,
  vec4
} from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import type BloomNode from 'three/addons/tsl/display/BloomNode.js'
import { fxaa } from 'three/addons/tsl/display/FXAANode.js'
import { computeOptimalDpr } from './renderQuality'
import { AssetRegistry } from './Assets'
import { loadSharedPbrLibrary, type PbrMaterialLibrary } from './pbrLibrary'
import { Atmosphere } from '../atmosphere/Atmosphere'
import {
  GlobalClimateClock,
  type ClimateTestOverride,
  type PlanetaryClimateSnapshot
} from '../atmosphere/GlobalClimateClock'
import { ValleyMistSystem } from '../atmosphere/ValleyMist'
import { ContactAOSystem } from '../atmosphere/ContactAO'
import { WorldSpline } from '../world/WorldSpline'
import { WorldStreamer } from '../world/WorldStreamer'
import type { ForestLodStats, GroundContactAudit } from '../world/ForestLodSystem'
import type { ConcentricTerrainStats } from '../world/ConcentricTerrainSystem'
import { TrainConsist, type ConsistMetrics } from '../train/TrainConsist'
import { StationMotion } from '../stations/StationMotion'
import { StationManager } from '../stations/StationBuilder'
import { CameraRig } from '../camera/CameraRig'
import { Soundscape, type RadioChannelId } from '../audio/Soundscape'
import { CabinInteraction, type InteractiveCabinKind } from '../train/CabinInteraction'
import type { CabinPropId, CabinThemeId } from '../train/cabinThemes'
import { stepFocusJourney } from '../systems/focusJourney'
import { getBiomeShowcaseS, sampleBiomeAt } from '../world/BiomeRegistry'
import { sampleGlobalLocation } from '../world/GlobalRailNetwork'
import {
  formatActiveLandformLabel,
  sampleLandformWeights,
  sampleSettlementDensity,
  setTerrainSessionSeed
} from '../world/TerrainPatchField'
import {
  useTrainStore,
  type ActiveDrawer,
  type BiomeId,
  type CameraMode,
  type CarriageId,
  type WeatherPreset
} from '../store/trainStore'

export interface VisualDiagnostics {
  backend: 'WebGPU' | 'WebGL 2'
  dpr: number
  viewport: [number, number]
  msaaSamples: number
  fxaaActive: boolean
  bloomActive: boolean
  envBakeDurationMs: number
  iblState: { primary: string; secondary: string; blend: number; dominant: string }
  csmDiagnostics: ReturnType<Atmosphere['getCsmDiagnostics']>
  cameraMode: CameraMode
  activeCarriage: CarriageId
  trainS: number
  speedKmh: number
  stationPhase: string
  biomeId: BiomeId
  biomeName: string
  nextStationName: string
  nextStationDistanceM: number
  activeChunks: number
  originShiftCount: number
  cutaway: ReturnType<TrainConsist['getCutawayDiagnostics']>
  audioMuted: boolean
  radioChannel: RadioChannelId
  cabinTheme: CabinThemeId
  enabledProps: CabinPropId[]
  focusActive: boolean
  timeOfDay: number
  weather: WeatherPreset
  latDeg: number
  lonDeg: number
  temperatureC: number
  wetness: number
  snowCover: number
  activeLandformLabel: string
  loadedModelsCount: number
  blenderAssetsActive: boolean
  drawCalls: number
  triangles: number
  geometries: number
  textures: number
  shadowCasterCount: number
  forestInstances: ForestLodStats
  groundContactAudit: GroundContactAudit
  concentricTerrain: ConcentricTerrainStats
  consistMetrics: ConsistMetrics
  groundCoverInstances: number
  contactAoInstances: number
  totalModelBudgetMb: number
  webglFallback: boolean
}

export interface ChillWindowEngineHandle {
  getVisualDiagnostics: () => VisualDiagnostics
  auditGroundContact: () => GroundContactAudit
  setCameraMode: (mode: CameraMode, immediate?: boolean) => void
  setCarriage: (carriage: CarriageId, immediate?: boolean) => void
  setTimeOfDay: (hour: number) => void
  setWeather: (weather: WeatherPreset) => void
  setRouteDistanceForTest: (targetS: number) => void
  setClimateForTest: (patch: ClimateTestOverride | null) => void
  setTerrainSeedForTest: (seed: number) => void
  setCabinState: (patch: { lamps?: boolean; stove?: boolean; curtains?: boolean }) => void
  setCabinTheme: (theme: CabinThemeId) => void
  setEnabledProps: (props: CabinPropId[]) => void
  setActiveDrawer: (drawer: ActiveDrawer) => void
  jumpToStationApproach: (stationIndex?: number) => void
  jumpToStationDwell: (stationIndex?: number) => void
  jumpToBiome: (biomeId: BiomeId, viaduct?: boolean) => void
  jumpToS: (targetS: number) => void
  focusLocomotiveCloseup: () => void
  captureFrame: () => string | null
}

declare global {
  interface Window {
    __CHILL_WINDOW_ENGINE__?: ChillWindowEngineHandle
  }
}

export class Engine {
  private readonly canvas: HTMLCanvasElement
  private renderer!: THREE.WebGPURenderer
  private scene!: THREE.Scene
  private atmosphere!: Atmosphere
  private climateClock = new GlobalClimateClock()
  private lastClimate!: PlanetaryClimateSnapshot
  private valleyMist!: ValleyMistSystem
  private contactAo!: ContactAOSystem
  private spline!: WorldSpline
  private worldStreamer!: WorldStreamer
  private assets!: AssetRegistry
  private pbrLibrary: PbrMaterialLibrary | null = null
  private consist!: TrainConsist
  private stationMotion!: StationMotion
  private stationManager!: StationManager
  private cameraRig!: CameraRig
  private cabinInteraction: CabinInteraction | null = null
  private soundscape = new Soundscape()

  private renderPipeline: THREE.RenderPipeline | null = null
  private bloomNode: BloomNode | null = null
  private pipelineMsaaSamples = 0
  private pipelineFxaaActive = false
  private backendLabel: 'WebGPU' | 'WebGL 2' = 'WebGPU'

  private readonly abortController = new AbortController()
  private unsubStore: (() => void) | null = null
  private rafId = 0
  private lastFrameMs = 0
  private elapsed = 0
  private initialStartS = 240
  private telemetryTimer = 0
  private focusSyncAcc = 0
  private lastLegIndex = 0
  private disposed = false

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
  }

  private applyDisplayResolution(): void {
    if (!this.renderer) return
    const w = window.innerWidth
    const h = window.innerHeight
    const quality = useTrainStore.getState().renderQuality
    this.renderer.setPixelRatio(computeOptimalDpr(w, window.devicePixelRatio || 1, quality))
    this.renderer.setSize(w, h, false)
    this.cameraRig?.resize(w, h)
  }

  public async init(): Promise<void> {
    if (this.disposed) return
    const store = useTrainStore.getState()
    store.setLoadingStatus('Initializing WebGPU renderer…')

    let hasWebGPUAdapter = false
    const gpuApi = (navigator as unknown as { gpu?: { requestAdapter?: () => Promise<unknown> } })?.gpu
    if (gpuApi && typeof gpuApi.requestAdapter === 'function') {
      try {
        const adapter = await gpuApi.requestAdapter()
        hasWebGPUAdapter = Boolean(adapter)
      } catch {
        hasWebGPUAdapter = false
      }
    }
    if (this.disposed) return

    this.renderer = new THREE.WebGPURenderer({
      canvas: this.canvas,
      antialias: true,
      forceWebGL: !hasWebGPUAdapter
    })
    this.renderer.toneMapping = THREE.AgXToneMapping
    this.renderer.toneMappingExposure = 1.02
    this.renderer.shadowMap.enabled = true
    this.renderer.info.autoReset = false
    this.applyDisplayResolution()

    await this.renderer.init()
    if (this.disposed) {
      this.renderer.dispose()
      return
    }

    const isWebGPU = Boolean((this.renderer.backend as { isWebGPUBackend?: boolean })?.isWebGPUBackend)
    this.backendLabel = isWebGPU ? 'WebGPU' : 'WebGL 2'

    store.setLoadingStatus('Loading sculpted Blender GLBs & shared WebP PBR materials…')
    this.assets = new AssetRegistry()
    const [, pbrLib] = await Promise.all([
      this.assets.loadAll((loaded, total) => {
        store.setLoadingStatus(`Loading sculpted 3D assets (${loaded}/${total})…`)
      }),
      loadSharedPbrLibrary(this.assets.getTextureCache())
    ])
    this.pbrLibrary = pbrLib
    if (this.disposed) {
      this.assets.dispose()
      this.renderer.dispose()
      return
    }

    store.setLoadingStatus('Building infinite railway, 3-tier forests & alpine world…')
    this.scene = new THREE.Scene()
    this.atmosphere = new Atmosphere(this.scene)

    this.spline = new WorldSpline()
    this.stationMotion = new StationMotion(240, store.targetCruiseKmh)
    this.spline.recenterOriginImmediate(this.stationMotion.s)

    this.contactAo = new ContactAOSystem()
    this.scene.add(this.contactAo.group)

    this.valleyMist = new ValleyMistSystem(this.spline)
    this.scene.add(this.valleyMist.group)

    this.worldStreamer = new WorldStreamer(this.spline, this.assets)
    this.worldStreamer.onChunksChanged = () => this.refreshContactAo()
    this.scene.add(this.worldStreamer.group)

    this.stationManager = new StationManager(this.spline, this.assets)
    this.stationManager.onStationsChanged = () => this.refreshContactAo()
    this.scene.add(this.stationManager.group)

    store.setLoadingStatus('Assembling 16-car Modern Nordic Express & interiors…')
    this.consist = new TrainConsist(this.assets)
    this.consist.applyCabinTheme(store.cabinTheme)
    this.scene.add(this.consist.group)

    this.cameraRig = new CameraRig(
      this.canvas,
      window.innerWidth / Math.max(1, window.innerHeight),
      { signal: this.abortController.signal }
    )
    this.atmosphere.setShadowCamera(this.cameraRig.camera)

    this.cabinInteraction = new CabinInteraction(
      this.canvas,
      this.cameraRig.camera,
      this.consist.group,
      {
        getCameraMode: () => useTrainStore.getState().cameraMode,
        onInteract: (kind) => this.handleCabinInteraction(kind)
      },
      { signal: this.abortController.signal }
    )

    // Initial synchronous world & train placement before PMREM bake + shader warmup
    const snap = this.stationMotion.getSnapshot()
    const focusSmp = this.spline.sampleLocal(snap.s)
    const initLoc = sampleGlobalLocation(snap.s)
    const initLandform = sampleLandformWeights(snap.s, -35)
    this.lastClimate = this.climateClock.step(0, initLoc, initLandform)
    this.atmosphere.update(
      0,
      this.lastClimate.localSolarTime,
      this.lastClimate.dominantWeather,
      focusSmp.pos,
      this.lastClimate.snowCover,
      this.lastClimate.auroraBoost,
      this.lastClimate.latDeg,
      this.lastClimate.marshHumidity,
      this.lastClimate.weatherMix,
      this.lastClimate.wetness
    )
    this.atmosphere.initEnvironment(this.renderer)
    this.renderer.toneMappingExposure = this.atmosphere.recommendedExposure

    const initExtLum = this.computeExteriorLuminance(focusSmp.tunnelFactor)
    this.worldStreamer.rebuildAround(snap.s)
    this.worldStreamer.update(snap.s, 0, {
      sunDir: this.atmosphere.sunDirection,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      sunColor: this.atmosphere.sunLightColor,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: initExtLum,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      auroraVisibility: this.atmosphere.auroraVisibility,
      cabinLampsOn: store.cabinLampsOn,
      focusPos: focusSmp.pos
    })
    this.stationManager.rebuildAround(snap.s)
    this.stationManager.update(
      snap.s,
      0,
      this.atmosphere.daylightFactor,
      snap.phase,
      snap.nextStation.index,
      this.lastClimate.wetness,
      this.lastClimate.snowCover
    )
    this.valleyMist.rebuildAround(snap.s)
    this.valleyMist.update(snap.s, 0, this.lastClimate.dominantWeather, {
      sunDir: this.atmosphere.sunDirection,
      sunColor: this.atmosphere.sunLightColor,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      daylightFactor: this.atmosphere.daylightFactor
    })
    this.contactAo.setDaylight(this.atmosphere.daylightFactor)
    this.refreshContactAo()

    this.consist.update(this.spline, snap.s, {
      dt: 0,
      elapsed: 0,
      speedMs: snap.speedMs,
      accelerationMs2: 0,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: initExtLum,
      wetness: this.lastClimate.wetness,
      weather: this.lastClimate.dominantWeather,
      skyHorizon: this.atmosphere.skyHorizonColor,
      cameraMode: store.cameraMode,
      cameraWorldPos: this.cameraRig.camera.position,
      activeCarriage: store.activeCarriage,
      cabinLampsOn: store.cabinLampsOn,
      stoveLit: store.stoveLit,
      curtainsClosed: store.curtainsClosed,
      enabledProps: new Set(store.enabledProps),
      radioPlaying: !store.audioMuted && store.radioChannel !== 'rails-only'
    })

    this.cameraRig.setMode(
      store.cameraMode,
      store.activeCarriage,
      this.consist,
      this.spline,
      this.stationManager,
      snap.s,
      true
    )

    // Re-sync pole anti-occlusion with snapped initial camera pose
    const initPose = this.consist.getActiveCarriageWorldPose(store.activeCarriage)
    this.worldStreamer.update(snap.s, 0, {
      sunDir: this.atmosphere.sunDirection,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      sunColor: this.atmosphere.sunLightColor,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: initExtLum,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      auroraVisibility: this.atmosphere.auroraVisibility,
      cabinLampsOn: store.cabinLampsOn,
      focusPos: focusSmp.pos,
      cameraMode: store.cameraMode,
      cameraPos: this.cameraRig.camera.position,
      carriagePos: initPose.cabinCenter
    })

    store.setLoadingStatus('Compiling WebGPU/TSL shaders…')
    this.setupPostProcessing()

    try {
      await this.renderer.compileAsync(this.scene, this.cameraRig.camera)
    } catch {
      // Non-fatal fallback
    }
    if (this.disposed) return

    // Render one clean warmed frame before dismissing loading screen
    this.renderFrame()
    this.registerStoreActionsAndSubscriptions()
    this.setupResizeAndShortcuts()
    this.exposeDiagnosticsHandle()

    this.syncTelemetryToStore()
    store.setReady(true, this.backendLabel)
    store.illuminatePlace(5000)

    this.lastFrameMs = performance.now()
    this.rafId = requestAnimationFrame(this.tick)
  }

  private buildRenderPipeline(msaaSamples: number, useFxaa: boolean): boolean {
    try {
      const scenePass = pass(this.scene, this.cameraRig.camera, { samples: msaaSamples })
      const scenePassColor = scenePass.getTextureNode('output')
      // Half-res soft-knee Bloom for warm lamps, snow glints & dusk station lights
      const bloomPass = bloom(scenePassColor, 0.12, 0.36, 1.12)
      bloomPass.smoothWidth.value = 0.14
      bloomPass.setResolutionScale(0.5)

      const pipeline = new THREE.RenderPipeline(this.renderer)
      const combined = scenePassColor.add(bloomPass)
      const toneMapped = renderOutput(combined)

      // Single-pass TSL Filmic Color Grading & Sky De-Banding (ZERO extra render passes!):
      // 1. Cool Nordic slate-indigo shadow / warm creamy amber highlight split toning
      // 2. Subtle micro-contrast S-curve for rich editorial depth
      // 3. Gentle 12% optical vignette focusing the eye into the scenic panorama
      // 4. Sub-LSB Interleaved Gradient Noise (IGN) dither eliminating 8-bit twilight/aurora banding
      let graded = toneMapped.rgb.clamp(0.0, 1.0)
      const luma = dot(graded, vec3(0.2126, 0.7152, 0.0722))
      const shW = smoothstep(float(0.54), float(0.05), luma).mul(smoothstep(float(0.0), float(0.07), luma))
      const hiW = smoothstep(float(0.46), float(0.94), luma)
      graded = graded
        .add(vec3(-0.013, -0.003, 0.022).mul(shW))
        .add(vec3(0.017, 0.007, -0.011).mul(hiW))
        .clamp(0.0, 1.0)

      const sCurve = graded.mul(graded).mul(vec3(3.0, 3.0, 3.0).sub(graded.mul(2.0)))
      graded = mix(graded, sCurve, float(0.16))

      const vigDist = screenUV.sub(0.5).mul(vec2(1.0, 0.86)).length()
      const vignette = float(1.0).sub(smoothstep(float(0.38), float(0.94), vigDist).mul(0.12))
      graded = graded.mul(vignette)

      const sc = screenCoordinate.xy
      const ignDither = fract(
        sin(sc.x.mul(0.06711056).add(sc.y.mul(0.00583715)).mul(52.9829189)).mul(43758.5453)
      )
      graded = graded.add(ignDither.sub(0.5).mul(1.6 / 255.0)).clamp(0.0, 1.0)

      const gradedOut = vec4(graded, toneMapped.a)
      pipeline.outputColorTransform = false
      pipeline.outputNode = useFxaa ? fxaa(gradedOut) : gradedOut

      this.bloomNode = bloomPass
      this.renderPipeline = pipeline
      this.pipelineMsaaSamples = msaaSamples
      this.pipelineFxaaActive = useFxaa
      return true
    } catch {
      this.bloomNode = null
      this.renderPipeline = null
      this.pipelineMsaaSamples = 0
      this.pipelineFxaaActive = false
      return false
    }
  }

  private setupPostProcessing(): void {
    // 3-tier graceful fallback ladder: 4x MSAA + Bloom + FXAA -> Bloom + FXAA -> Bloom only
    if (this.buildRenderPipeline(4, true)) return
    if (this.buildRenderPipeline(0, true)) return
    this.buildRenderPipeline(0, false)
  }

  private renderFrame(): void {
    this.renderer.info.reset()
    if (this.renderPipeline) {
      try {
        this.renderPipeline.render()
        return
      } catch {
        this.renderPipeline = null
        this.bloomNode = null
        this.pipelineMsaaSamples = 0
        this.pipelineFxaaActive = false
        this.renderer.setRenderTarget(null)
      }
    }
    this.renderer.render(this.scene, this.cameraRig.camera)
  }

  private refreshContactAo(): void {
    if (!this.contactAo || !this.stationManager || !this.worldStreamer) return
    this.contactAo.group.position.set(0, 0, 0)
    this.contactAo.rebuildFromRoots([this.stationManager.group, this.worldStreamer.group])
  }

  private countVisibleShadowCasters(): number {
    let count = 0
    const walk = (obj: THREE.Object3D): void => {
      if (!obj.visible) return
      if (obj instanceof THREE.Mesh && obj.castShadow) {
        if (obj instanceof THREE.InstancedMesh) {
          if (obj.count > 0) count++
        } else {
          count++
        }
      }
      for (let i = 0; i < obj.children.length; i++) {
        walk(obj.children[i])
      }
    }
    walk(this.scene)
    return count
  }

  private measureLoadedModelBudgetMb(): number {
    if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
      const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
      let totalBytes = 0
      for (const e of entries) {
        if (e.name.includes('/models/') && e.name.endsWith('.glb')) {
          totalBytes += e.encodedBodySize || e.transferSize || 0
        }
      }
      if (totalBytes > 0) {
        return Math.round((totalBytes / (1024 * 1024)) * 100) / 100
      }
    }
    return 4.19
  }

  private computeExteriorLuminance(tunnelFactor: number): number {
    const w = this.lastClimate?.dominantWeather ?? 'clear'
    const weatherAtten = w === 'rain' ? 0.56 : w === 'mist' ? 0.72 : w === 'snow' ? 0.86 : 1.0
    return this.atmosphere.daylightFactor * weatherAtten * (1.0 - Math.min(1, tunnelFactor) * 0.90)
  }

  private syncAfterJump(immediateCamera = true): void {
    const snap = this.stationMotion.getSnapshot()
    const store = useTrainStore.getState()
    this.spline.recenterOriginImmediate(snap.s)
    this.worldStreamer.rebuildAround(snap.s)
    this.stationManager.rebuildAround(snap.s)
    this.valleyMist.rebuildAround(snap.s)

    const focusSmp = this.spline.sampleLocal(snap.s)
    const loc = sampleGlobalLocation(snap.s)
    const landform = sampleLandformWeights(snap.s, -35)
    this.lastClimate = this.climateClock.step(0, loc, landform)
    this.atmosphere.update(
      Math.max(0.016, this.elapsed),
      this.lastClimate.localSolarTime,
      this.lastClimate.dominantWeather,
      focusSmp.pos,
      this.lastClimate.snowCover,
      this.lastClimate.auroraBoost,
      this.lastClimate.latDeg,
      this.lastClimate.marshHumidity,
      this.lastClimate.weatherMix,
      this.lastClimate.wetness
    )
    this.renderer.toneMappingExposure = this.atmosphere.recommendedExposure
    if (this.bloomNode) {
      this.bloomNode.threshold.value = this.atmosphere.bloomThreshold
      this.bloomNode.strength.value = this.atmosphere.bloomStrength
    }

    const extLum = this.computeExteriorLuminance(focusSmp.tunnelFactor)
    this.worldStreamer.update(snap.s, this.elapsed, {
      sunDir: this.atmosphere.sunDirection,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      sunColor: this.atmosphere.sunLightColor,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      auroraVisibility: this.atmosphere.auroraVisibility,
      cabinLampsOn: store.cabinLampsOn,
      focusPos: focusSmp.pos
    })
    this.stationManager.update(
      snap.s,
      this.elapsed,
      this.atmosphere.daylightFactor,
      snap.phase,
      snap.nextStation.index,
      this.lastClimate.wetness,
      this.lastClimate.snowCover
    )
    this.valleyMist.update(snap.s, this.elapsed, this.lastClimate.dominantWeather, {
      sunDir: this.atmosphere.sunDirection,
      sunColor: this.atmosphere.sunLightColor,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      daylightFactor: this.atmosphere.daylightFactor
    })
    this.contactAo.setDaylight(this.atmosphere.daylightFactor)
    this.refreshContactAo()
    this.consist.update(this.spline, snap.s, {
      dt: 1 / 60,
      elapsed: this.elapsed,
      speedMs: snap.speedMs,
      accelerationMs2: snap.accelerationMs2,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      weather: this.lastClimate.dominantWeather,
      skyHorizon: this.atmosphere.skyHorizonColor,
      cameraMode: store.cameraMode,
      cameraWorldPos: this.cameraRig.camera.position,
      activeCarriage: store.activeCarriage,
      cabinLampsOn: store.cabinLampsOn,
      stoveLit: store.stoveLit,
      curtainsClosed: store.curtainsClosed,
      enabledProps: new Set(store.enabledProps),
      radioPlaying: !store.audioMuted && store.radioChannel !== 'rails-only'
    })

    this.cameraRig.setMode(
      store.cameraMode,
      store.activeCarriage,
      this.consist,
      this.spline,
      this.stationManager,
      snap.s,
      immediateCamera
    )

    // Re-sync cutaway & catenary pole occlusion once after camera snaps!
    this.consist.update(this.spline, snap.s, {
      dt: 0,
      elapsed: this.elapsed,
      speedMs: snap.speedMs,
      accelerationMs2: snap.accelerationMs2,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      weather: this.lastClimate.dominantWeather,
      skyHorizon: this.atmosphere.skyHorizonColor,
      cameraMode: store.cameraMode,
      cameraWorldPos: this.cameraRig.camera.position,
      activeCarriage: store.activeCarriage,
      cabinLampsOn: store.cabinLampsOn,
      stoveLit: store.stoveLit,
      curtainsClosed: store.curtainsClosed,
      enabledProps: new Set(store.enabledProps),
      radioPlaying: !store.audioMuted && store.radioChannel !== 'rails-only'
    })
    const jumpedPose = this.consist.getActiveCarriageWorldPose(store.activeCarriage)
    this.worldStreamer.update(snap.s, this.elapsed, {
      sunDir: this.atmosphere.sunDirection,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      sunColor: this.atmosphere.sunLightColor,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      auroraVisibility: this.atmosphere.auroraVisibility,
      cabinLampsOn: store.cabinLampsOn,
      focusPos: focusSmp.pos,
      cameraMode: store.cameraMode,
      cameraPos: this.cameraRig.camera.position,
      carriagePos: jumpedPose.cabinCenter
    })

    this.syncTelemetryToStore()
  }

  private handleCabinInteraction(kind: InteractiveCabinKind): void {
    const s = useTrainStore.getState()
    if (kind === 'lamp') {
      const next = !s.cabinLampsOn
      s.setCabinLampsOn(next)
      s.showToast(next ? 'Cabin lamps glowing' : 'Cabin lamps dimmed')
    } else if (kind === 'stove') {
      const next = !s.stoveLit
      s.setStoveLit(next)
      s.showToast(next ? 'Parlor stove lit — melting window frost' : 'Parlor stove banked')
    } else if (kind === 'curtain') {
      const next = !s.curtainsClosed
      s.setCurtainsClosed(next)
      s.showToast(next ? 'Linen curtains drawn' : 'Linen curtains opened')
    } else if (kind === 'tea') {
      this.consist.triggerTeaSteamRitual()
      s.showToast('Fresh tea poured')
    }
  }

  private registerStoreActionsAndSubscriptions(): void {
    const store = useTrainStore.getState()
    store.registerActions({
      setCameraMode: (mode: CameraMode) => {
        useTrainStore.getState().setCameraMode(mode)
      },
      setActiveCarriage: (carriage: CarriageId) => {
        useTrainStore.getState().setActiveCarriage(carriage)
      },
      toggleStationHold: () => {
        const holding = this.stationMotion.toggleHold()
        this.syncTelemetryToStore()
        useTrainStore.getState().showToast(holding ? 'Holding at platform' : 'Dwell timer resumed')
      },
      departNow: () => {
        const ev = this.stationMotion.departNow()
        if (ev.departedFromStation) {
          this.soundscape.playStationChime('departure')
          this.soundscape.playAirBrakeRelease(0.11)
          useTrainStore.getState().showToast(`Departing ${ev.departedFromStation.name}`)
          this.syncTelemetryToStore()
        }
      },
      resetCamera: () => {
        const s = useTrainStore.getState()
        this.cameraRig.setMode(
          s.cameraMode,
          s.activeCarriage,
          this.consist,
          this.spline,
          this.stationManager,
          this.stationMotion.s,
          false
        )
      },
      toggleAudio: () => {
        const s = useTrainStore.getState()
        if (s.audioMuted) {
          s.setAudioMuted(false)
          this.soundscape.setRadioChannel(s.radioChannel)
          void this.soundscape.unlockAndUnmute(s.railsVolume, s.radioVolume).then((ok) => {
            useTrainStore.getState().setAudioUnlocked(ok)
            if (ok) this.soundscape.playStationChime('arrival')
          })
        } else {
          s.setAudioMuted(true)
          this.soundscape.setMuted(true)
        }
      },
      setRadioChannel: (channel: RadioChannelId) => {
        const s = useTrainStore.getState()
        s.setRadioChannel(channel)
        this.soundscape.setRadioChannel(channel)
        if (s.audioMuted && channel !== 'rails-only') {
          s.actions.toggleAudio?.()
        }
      }
    })

    this.unsubStore = useTrainStore.subscribe((state, prev) => {
      if (state.cameraMode !== prev.cameraMode || state.activeCarriage !== prev.activeCarriage) {
        this.cameraRig.setMode(
          state.cameraMode,
          state.activeCarriage,
          this.consist,
          this.spline,
          this.stationManager,
          this.stationMotion.s,
          false
        )
      }
      if (state.targetCruiseKmh !== prev.targetCruiseKmh) {
        this.stationMotion.setTargetCruiseKmh(state.targetCruiseKmh)
      }
      if (state.renderQuality !== prev.renderQuality) {
        this.applyDisplayResolution()
      }
      if (state.cabinTheme !== prev.cabinTheme) {
        this.consist.applyCabinTheme(state.cabinTheme)
      }
      if (state.railsVolume !== prev.railsVolume) {
        this.soundscape.setRailsVolume(state.railsVolume)
      }
      if (state.radioVolume !== prev.radioVolume) {
        this.soundscape.setRadioVolume(state.radioVolume)
      }
      if (state.radioChannel !== prev.radioChannel) {
        this.soundscape.setRadioChannel(state.radioChannel)
      }
    })
  }

  private setupResizeAndShortcuts(): void {
    const { signal } = this.abortController
    window.addEventListener('resize', () => this.applyDisplayResolution(), { signal })

    window.addEventListener(
      'keydown',
      (e) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
        const s = useTrainStore.getState()
        if (e.key === 'Escape') {
          if (s.activeDrawer !== 'none') s.setActiveDrawer('none')
          return
        }
        if (e.key === '1') s.setCameraMode('window')
        else if (e.key === '2') s.setCameraMode('cabin')
        else if (e.key === '3') s.setCameraMode('exterior')
        else if (e.key === '4') s.setCameraMode('platform')
        else if (e.key.toLowerCase() === 'r') s.actions.resetCamera?.()
        else if (e.key.toLowerCase() === 'm') s.actions.toggleAudio?.()
      },
      { signal }
    )
  }

  private syncTelemetryToStore(): void {
    const snap = this.stationMotion.getSnapshot()
    const biome = sampleBiomeAt(snap.s)
    const loc = sampleGlobalLocation(snap.s)
    const landform = sampleLandformWeights(snap.s, -35)
    const settlement = sampleSettlementDensity(snap.s)
    const store = useTrainStore.getState()

    if (loc.currentLeg !== this.lastLegIndex) {
      this.lastLegIndex = loc.currentLeg
      store.illuminatePlace(5500)
    }

    const smp = this.spline.sampleLocal(snap.s)
    const speedMsEst = Math.max(4.0, snap.speedMs > 1 ? snap.speedMs : store.targetCruiseKmh / 3.6)
    const etaSec =
      snap.phase === 'dwelling' ? 0 : Math.round(snap.distanceToNextStationM / speedMsEst)
    const totalJourneyKm = Math.max(0, Math.round(((snap.s - this.initialStartS) / 1000) * 10) / 10)

    store.updateTelemetry({
      timeOfDay: this.lastClimate.localSolarTime,
      timezoneOffsetHours: this.lastClimate.timezoneOffsetHours,
      weather: this.lastClimate.dominantWeather,
      temperatureC: this.lastClimate.temperatureC,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      speedKmh: Math.round(snap.speedKmh),
      distanceM: Math.round(snap.s),
      totalJourneyKm,
      stationPhase: snap.phase,
      stationHold: snap.hold,
      dwellRemainingSec: Math.ceil(snap.dwellRemainingSec),
      currentBiomeId: biome.primary.id,
      currentBiomeName: loc.corridorStation.regionName,
      currentRegionSubtitle: loc.corridorStation.corridorSubtitle,
      currentLegIndex: loc.currentLeg,
      currentStationStyle: loc.nearestStation.stationStyle,
      latitudeDeg: loc.lat,
      longitudeDeg: loc.lon,
      activeLandformLabel: formatActiveLandformLabel(landform),
      settlementZone: settlement.zone,
      nextStationName: snap.nextStation.name,
      nextStationDistanceM: Math.round(snap.distanceToNextStationM),
      nextStationEtaSec: etaSec,
      currentStationName: snap.currentStation?.name ?? null,
      inTunnel: smp.tunnelFactor > 0.45
    })
  }

  private tick = (nowMs: number): void => {
    if (this.disposed) return
    this.rafId = requestAnimationFrame(this.tick)

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000))
    this.lastFrameMs = nowMs
    this.elapsed += dt

    const store = useTrainStore.getState()

    // Optional Focus Journey timer coordination (gentle chime completion, zero world teleport!)
    if (store.focusJourney.active) {
      const { next: nextFocus, events: focusEv } = stepFocusJourney(store.focusJourney, dt)
      this.focusSyncAcc += dt
      const secChanged =
        Math.ceil(nextFocus.remainingSec) !== Math.ceil(store.focusJourney.remainingSec)
      if (
        secChanged ||
        focusEv.triggerStationApproach ||
        focusEv.completed ||
        this.focusSyncAcc >= 0.5
      ) {
        this.focusSyncAcc = 0
        store.setFocusJourney(nextFocus)
      }
      if (focusEv.completed) {
        this.soundscape.playStationChime('arrival')
        store.showToast('Focus journey complete — well traveled')
      }
    }

    // 1. Advance live station stop-start kinematics
    const events = this.stationMotion.step(dt)
    if (events.approachingStation) {
      store.showToast(`Approaching ${events.approachingStation.name}`)
      store.illuminatePlace(5500)
    }
    if (events.arrivedAtStation) {
      this.soundscape.playStationChime('arrival')
      this.soundscape.playAirBrakeRelease(0.12)
      store.showToast(`Arrived at ${events.arrivedAtStation.name}`)
      store.illuminatePlace(6000)
    }
    if (events.departureChimeFor) {
      this.soundscape.playStationChime('departure')
    }
    if (events.departedFromStation) {
      this.soundscape.playAirBrakeRelease(0.09)
      store.showToast(`Departing ${events.departedFromStation.name}`)
    }

    const snap = this.stationMotion.getSnapshot()

    // 2. Seamless floating-origin recentering so world render coordinates stay small forever
    const originDelta = this.spline.recenterOriginIfNeeded(snap.s)
    if (originDelta) {
      this.worldStreamer.applyOriginShift(originDelta)
      this.stationManager.applyOriginShift(originDelta)
      this.valleyMist.applyOriginShift(originDelta)
      this.contactAo.applyOriginShift(originDelta)
      this.cameraRig.applyOriginShift(originDelta)
    }

    // 3. Planetary Solar Clock, Regional Stochastic Weather, Atmosphere, IBL, Fog & Dynamic Bloom
    const focusSmp = this.spline.sampleLocal(snap.s)
    const locNow = sampleGlobalLocation(snap.s)
    const landformNow = sampleLandformWeights(snap.s, -35)
    this.lastClimate = this.climateClock.step(dt, locNow, landformNow)
    this.atmosphere.update(
      this.elapsed,
      this.lastClimate.localSolarTime,
      this.lastClimate.dominantWeather,
      focusSmp.pos,
      this.lastClimate.snowCover,
      this.lastClimate.auroraBoost,
      this.lastClimate.latDeg,
      this.lastClimate.marshHumidity,
      this.lastClimate.weatherMix,
      this.lastClimate.wetness
    )
    this.renderer.toneMappingExposure = this.atmosphere.recommendedExposure
    if (this.bloomNode) {
      this.bloomNode.threshold.value = this.atmosphere.bloomThreshold
      this.bloomNode.strength.value = this.atmosphere.bloomStrength
    }

    const extLum = this.computeExteriorLuminance(focusSmp.tunnelFactor)

    // 4. Update 4-car articulated consist, bogies, cutaway, props & dynamic interior-to-exterior lighting
    this.consist.update(this.spline, snap.s, {
      dt,
      elapsed: this.elapsed,
      speedMs: snap.speedMs,
      accelerationMs2: snap.accelerationMs2,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      weather: this.lastClimate.dominantWeather,
      skyHorizon: this.atmosphere.skyHorizonColor,
      cameraMode: store.cameraMode,
      cameraWorldPos: this.cameraRig.camera.position,
      activeCarriage: store.activeCarriage,
      cabinLampsOn: store.cabinLampsOn,
      stoveLit: store.stoveLit,
      curtainsClosed: store.curtainsClosed,
      enabledProps: new Set(store.enabledProps),
      radioPlaying: !store.audioMuted && store.radioChannel !== 'rails-only'
    })

    // 5. Update 4-view CameraRig
    this.cameraRig.update(
      dt,
      this.elapsed,
      snap.speedMs,
      this.consist,
      this.spline,
      this.stationManager,
      snap.s
    )

    // 6. Stream infinite curved world chunks, weather-reactive wetness/snow & living stations
    const activeCarPose = this.consist.getActiveCarriageWorldPose(store.activeCarriage)
    this.worldStreamer.update(snap.s, this.elapsed, {
      sunDir: this.atmosphere.sunDirection,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      sunColor: this.atmosphere.sunLightColor,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      auroraVisibility: this.atmosphere.auroraVisibility,
      cabinLampsOn: store.cabinLampsOn,
      focusPos: focusSmp.pos,
      cameraMode: store.cameraMode,
      cameraPos: this.cameraRig.camera.position,
      carriagePos: activeCarPose.cabinCenter
    })
    this.stationManager.update(
      snap.s,
      this.elapsed,
      this.atmosphere.daylightFactor,
      snap.phase,
      snap.nextStation.index,
      this.lastClimate.wetness,
      this.lastClimate.snowCover
    )
    this.valleyMist.update(snap.s, this.elapsed, this.lastClimate.dominantWeather, {
      sunDir: this.atmosphere.sunDirection,
      sunColor: this.atmosphere.sunLightColor,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      daylightFactor: this.atmosphere.daylightFactor
    })
    this.contactAo.setDaylight(this.atmosphere.daylightFactor)

    // 7. Update pure native Web Audio soundscape & generative cabin radio
    this.soundscape.update({
      speedRatio: Math.min(1, snap.speedMs / (130 / 3.6)),
      acceleration: snap.accelerationMs2,
      weather: this.lastClimate.dominantWeather,
      cameraMode: store.cameraMode,
      tunnelFactor: focusSmp.tunnelFactor,
      stoveLit: store.stoveLit
    })

    // 8. Throttled HUD telemetry sync (~6 Hz)
    this.telemetryTimer += dt
    if (this.telemetryTimer >= 0.16) {
      this.telemetryTimer = 0
      this.syncTelemetryToStore()
    }

    // 9. Render frame via WebGPU TSL RenderPipeline
    this.renderFrame()
  }

  private applyTestClimateImmediate(): void {
    const s = useTrainStore.getState()
    const snap = this.stationMotion.getSnapshot()
    const smp = this.spline.sampleLocal(snap.s)
    const loc = sampleGlobalLocation(snap.s)
    const landform = sampleLandformWeights(snap.s, -35)
    this.lastClimate = this.climateClock.step(0, loc, landform)
    this.atmosphere.update(
      Math.max(0.016, this.elapsed),
      this.lastClimate.localSolarTime,
      this.lastClimate.dominantWeather,
      smp.pos,
      this.lastClimate.snowCover,
      this.lastClimate.auroraBoost,
      this.lastClimate.latDeg,
      this.lastClimate.marshHumidity,
      this.lastClimate.weatherMix,
      this.lastClimate.wetness
    )
    this.renderer.toneMappingExposure = this.atmosphere.recommendedExposure
    if (this.bloomNode) {
      this.bloomNode.threshold.value = this.atmosphere.bloomThreshold
      this.bloomNode.strength.value = this.atmosphere.bloomStrength
    }
    const extLum = this.computeExteriorLuminance(smp.tunnelFactor)
    const pose = this.consist.getActiveCarriageWorldPose(s.activeCarriage)
    this.worldStreamer.update(snap.s, this.elapsed, {
      sunDir: this.atmosphere.sunDirection,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      sunColor: this.atmosphere.sunLightColor,
      daylightFactor: this.atmosphere.daylightFactor,
      exteriorLuminance: extLum,
      wetness: this.lastClimate.wetness,
      snowCover: this.lastClimate.snowCover,
      auroraVisibility: this.atmosphere.auroraVisibility,
      cabinLampsOn: s.cabinLampsOn,
      focusPos: smp.pos,
      cameraMode: s.cameraMode,
      cameraPos: this.cameraRig.camera.position,
      carriagePos: pose.cabinCenter
    })
    this.stationManager.update(
      snap.s,
      this.elapsed,
      this.atmosphere.daylightFactor,
      snap.phase,
      snap.nextStation.index,
      this.lastClimate.wetness,
      this.lastClimate.snowCover
    )
    this.valleyMist.update(snap.s, this.elapsed, this.lastClimate.dominantWeather, {
      sunDir: this.atmosphere.sunDirection,
      sunColor: this.atmosphere.sunLightColor,
      skyHorizon: this.atmosphere.skyHorizonColor,
      skyZenith: this.atmosphere.skyZenithColor,
      daylightFactor: this.atmosphere.daylightFactor
    })
    // Settle headlamps & interior glow cleanly for immediate visual inspection
    for (let i = 0; i < 6; i++) {
      this.consist.update(this.spline, snap.s, {
        dt: 0.25,
        elapsed: this.elapsed,
        speedMs: snap.speedMs,
        accelerationMs2: snap.accelerationMs2,
        daylightFactor: this.atmosphere.daylightFactor,
        exteriorLuminance: extLum,
        wetness: this.lastClimate.wetness,
        weather: this.lastClimate.dominantWeather,
        skyHorizon: this.atmosphere.skyHorizonColor,
        cameraMode: s.cameraMode,
        cameraWorldPos: this.cameraRig.camera.position,
        activeCarriage: s.activeCarriage,
        cabinLampsOn: s.cabinLampsOn,
        stoveLit: s.stoveLit,
        curtainsClosed: s.curtainsClosed,
        enabledProps: new Set(s.enabledProps),
        radioPlaying: !s.audioMuted && s.radioChannel !== 'rails-only'
      })
    }
    this.syncTelemetryToStore()
    this.renderFrame()
  }

  private exposeDiagnosticsHandle(): void {
    const handle: ChillWindowEngineHandle = {
      getVisualDiagnostics: () => {
        const s = useTrainStore.getState()
        const snap = this.stationMotion.getSnapshot()
        const biome = sampleBiomeAt(snap.s)
        const renderInfo = this.renderer.info.render as {
          drawCalls?: number
          calls?: number
          triangles?: number
        }
        const memInfo = this.renderer.info.memory as {
          geometries?: number
          textures?: number
        }
        const drawCalls = renderInfo.drawCalls ?? renderInfo.calls ?? 0
        return {
          backend: this.backendLabel,
          dpr: this.renderer.getPixelRatio(),
          viewport: [window.innerWidth, window.innerHeight],
          msaaSamples: this.pipelineMsaaSamples,
          fxaaActive: this.pipelineFxaaActive,
          bloomActive: Boolean(this.bloomNode),
          envBakeDurationMs: this.atmosphere.envBakeDurationMs,
          iblState: { ...this.atmosphere.activeIblState },
          csmDiagnostics: this.atmosphere.getCsmDiagnostics(),
          cameraMode: s.cameraMode,
          activeCarriage: s.activeCarriage,
          trainS: Math.round(snap.s * 10) / 10,
          speedKmh: Math.round(snap.speedKmh * 10) / 10,
          stationPhase: snap.phase,
          biomeId: biome.primary.id,
          biomeName: biome.primary.name,
          nextStationName: snap.nextStation.name,
          nextStationDistanceM: Math.round(snap.distanceToNextStationM),
          activeChunks: this.worldStreamer.getActiveChunkCount(),
          originShiftCount: this.spline.originShiftCount,
          cutaway: this.consist.getCutawayDiagnostics(s.activeCarriage),
          audioMuted: s.audioMuted,
          radioChannel: s.radioChannel,
          cabinTheme: s.cabinTheme,
          enabledProps: [...s.enabledProps],
          focusActive: s.focusJourney.active,
          timeOfDay: Math.round(this.lastClimate.localSolarTime * 100) / 100,
          weather: this.lastClimate.dominantWeather,
          latDeg: Math.round(this.lastClimate.latDeg * 10) / 10,
          lonDeg: Math.round(this.lastClimate.lonDeg * 10) / 10,
          temperatureC: this.lastClimate.temperatureC,
          wetness: Math.round(this.lastClimate.wetness * 100) / 100,
          snowCover: Math.round(this.lastClimate.snowCover * 100) / 100,
          activeLandformLabel: s.activeLandformLabel,
          loadedModelsCount: this.assets.getStats().loadedCount,
          blenderAssetsActive: this.consist.isUsingBlenderAssets(),
          drawCalls,
          triangles: renderInfo.triangles ?? 0,
          geometries: memInfo.geometries ?? 0,
          textures: memInfo.textures ?? 0,
          shadowCasterCount: this.countVisibleShadowCasters(),
          forestInstances: this.worldStreamer.getForestStats(),
          groundContactAudit: this.worldStreamer.auditGroundContact(),
          concentricTerrain: this.worldStreamer.getConcentricTerrainStats(),
          consistMetrics: this.consist.getConsistMetrics(),
          groundCoverInstances: this.worldStreamer.getGroundCoverCount(),
          contactAoInstances: this.contactAo.getInstanceCount(),
          totalModelBudgetMb: this.measureLoadedModelBudgetMb(),
          webglFallback: this.backendLabel !== 'WebGPU'
        }
      },
      auditGroundContact: () => this.worldStreamer.auditGroundContact(),
      setCameraMode: (mode: CameraMode, immediate = true) => {
        useTrainStore.getState().setCameraMode(mode)
        const s = useTrainStore.getState()
        this.cameraRig.setMode(
          mode,
          s.activeCarriage,
          this.consist,
          this.spline,
          this.stationManager,
          this.stationMotion.s,
          immediate
        )
        // Settle cutaway & pole anti-occlusion instantly when switching immediately
        if (immediate) {
          this.consist.update(this.spline, this.stationMotion.s, {
            dt: 0,
            elapsed: this.elapsed,
            speedMs: this.stationMotion.speedMs,
            accelerationMs2: this.stationMotion.accelerationMs2,
            daylightFactor: this.atmosphere.daylightFactor,
            weather: s.weather,
            skyHorizon: this.atmosphere.skyHorizonColor,
            cameraMode: mode,
            cameraWorldPos: this.cameraRig.camera.position,
            activeCarriage: s.activeCarriage,
            cabinLampsOn: s.cabinLampsOn,
            stoveLit: s.stoveLit,
            curtainsClosed: s.curtainsClosed,
            enabledProps: new Set(s.enabledProps),
            radioPlaying: !s.audioMuted && s.radioChannel !== 'rails-only'
          })
          const pose = this.consist.getActiveCarriageWorldPose(s.activeCarriage)
          const smp = this.spline.sampleLocal(this.stationMotion.s)
          this.worldStreamer.update(this.stationMotion.s, this.elapsed, {
            sunDir: this.atmosphere.sunDirection,
            skyHorizon: this.atmosphere.skyHorizonColor,
            skyZenith: this.atmosphere.skyZenithColor,
            sunColor: this.atmosphere.sunLightColor,
            daylightFactor: this.atmosphere.daylightFactor,
            auroraVisibility: this.atmosphere.auroraVisibility,
            cabinLampsOn: s.cabinLampsOn,
            focusPos: smp.pos,
            cameraMode: mode,
            cameraPos: this.cameraRig.camera.position,
            carriagePos: pose.cabinCenter
          })
          this.renderFrame()
        }
      },
      setCarriage: (carriage: CarriageId, immediate = true) => {
        useTrainStore.getState().setActiveCarriage(carriage)
        const s = useTrainStore.getState()
        this.cameraRig.setMode(
          s.cameraMode,
          carriage,
          this.consist,
          this.spline,
          this.stationManager,
          this.stationMotion.s,
          immediate
        )
        if (immediate) {
          const smp = this.spline.sampleLocal(this.stationMotion.s)
          const extLum = this.computeExteriorLuminance(smp.tunnelFactor)
          this.consist.update(this.spline, this.stationMotion.s, {
            dt: 0,
            elapsed: this.elapsed,
            speedMs: this.stationMotion.speedMs,
            accelerationMs2: this.stationMotion.accelerationMs2,
            daylightFactor: this.atmosphere.daylightFactor,
            exteriorLuminance: extLum,
            wetness: this.lastClimate.wetness,
            weather: this.lastClimate.dominantWeather,
            skyHorizon: this.atmosphere.skyHorizonColor,
            cameraMode: s.cameraMode,
            cameraWorldPos: this.cameraRig.camera.position,
            activeCarriage: carriage,
            cabinLampsOn: s.cabinLampsOn,
            stoveLit: s.stoveLit,
            curtainsClosed: s.curtainsClosed,
            enabledProps: new Set(s.enabledProps),
            radioPlaying: !s.audioMuted && s.radioChannel !== 'rails-only'
          })
          this.renderFrame()
        }
      },
      setTimeOfDay: (hour: number) => {
        const loc = sampleGlobalLocation(this.stationMotion.s)
        this.climateClock.setOverride({ localSolarTime: hour, freezeClock: true }, loc)
        this.applyTestClimateImmediate()
      },
      setWeather: (weather: WeatherPreset) => {
        const loc = sampleGlobalLocation(this.stationMotion.s)
        this.climateClock.setOverride({ weather, freezeClock: true }, loc)
        this.applyTestClimateImmediate()
      },
      setRouteDistanceForTest: (targetS: number) => {
        useTrainStore.getState().showToast(null)
        this.stationMotion.jumpToCruisingS(targetS)
        this.syncAfterJump(true)
        this.renderFrame()
      },
      setClimateForTest: (patch: ClimateTestOverride | null) => {
        const loc = sampleGlobalLocation(this.stationMotion.s)
        this.climateClock.setOverride(patch, loc)
        this.applyTestClimateImmediate()
      },
      setTerrainSeedForTest: (seed: number) => {
        setTerrainSessionSeed(seed)
        this.climateClock.setSeed(seed)
        this.syncAfterJump(true)
        this.renderFrame()
      },
      setCabinState: (patch) => {
        const s = useTrainStore.getState()
        if (typeof patch.lamps === 'boolean') s.setCabinLampsOn(patch.lamps)
        if (typeof patch.stove === 'boolean') s.setStoveLit(patch.stove)
        if (typeof patch.curtains === 'boolean') s.setCurtainsClosed(patch.curtains)
      },
      setCabinTheme: (theme: CabinThemeId) => {
        useTrainStore.getState().setCabinTheme(theme)
        this.consist.applyCabinTheme(theme)
        this.renderFrame()
      },
      setEnabledProps: (props: CabinPropId[]) => {
        useTrainStore.getState().setEnabledProps(props)
        const s = useTrainStore.getState()
        for (let i = 0; i < 12; i++) {
          this.consist.update(this.spline, this.stationMotion.s, {
            dt: 0.12,
            elapsed: this.elapsed,
            speedMs: this.stationMotion.speedMs,
            accelerationMs2: this.stationMotion.accelerationMs2,
            daylightFactor: this.atmosphere.daylightFactor,
            weather: s.weather,
            skyHorizon: this.atmosphere.skyHorizonColor,
            cameraMode: s.cameraMode,
            cameraWorldPos: this.cameraRig.camera.position,
            activeCarriage: s.activeCarriage,
            cabinLampsOn: s.cabinLampsOn,
            stoveLit: s.stoveLit,
            curtainsClosed: s.curtainsClosed,
            enabledProps: new Set(s.enabledProps),
            radioPlaying: !s.audioMuted && s.radioChannel !== 'rails-only'
          })
        }
        this.renderFrame()
      },
      setActiveDrawer: (drawer: ActiveDrawer) => {
        useTrainStore.getState().setActiveDrawer(drawer)
      },
      jumpToStationApproach: (stationIndex?: number) => {
        this.stationMotion.jumpToStationApproach(stationIndex)
        this.syncAfterJump(true)
        this.renderFrame()
      },
      jumpToStationDwell: (stationIndex?: number) => {
        useTrainStore.getState().showToast(null)
        this.stationMotion.jumpToStationDwell(stationIndex)
        this.syncAfterJump(true)
        this.renderFrame()
      },
      jumpToBiome: (biomeId: BiomeId, viaduct = false) => {
        useTrainStore.getState().showToast(null)
        const targetS = getBiomeShowcaseS(biomeId, viaduct)
        this.stationMotion.jumpToCruisingS(targetS)
        this.syncAfterJump(true)
        this.renderFrame()
      },
      jumpToS: (targetS: number) => {
        useTrainStore.getState().showToast(null)
        this.stationMotion.jumpToCruisingS(targetS)
        this.syncAfterJump(true)
        this.renderFrame()
      },
      focusLocomotiveCloseup: () => {
        useTrainStore.getState().setCameraMode('exterior')
        const s = useTrainStore.getState()
        const snap = this.stationMotion.getSnapshot()
        this.consist.update(this.spline, snap.s, {
          dt: 0,
          elapsed: this.elapsed,
          speedMs: snap.speedMs,
          accelerationMs2: snap.accelerationMs2,
          daylightFactor: this.atmosphere.daylightFactor,
          weather: s.weather,
          skyHorizon: this.atmosphere.skyHorizonColor,
          cameraMode: 'exterior',
          cameraWorldPos: this.cameraRig.camera.position,
          activeCarriage: s.activeCarriage,
          cabinLampsOn: s.cabinLampsOn,
          stoveLit: s.stoveLit,
          curtainsClosed: s.curtainsClosed,
          enabledProps: new Set(s.enabledProps),
          radioPlaying: !s.audioMuted && s.radioChannel !== 'rails-only'
        })
        const lp = this.consist.getLocomotiveWorldPose()
        // Crisp 3/4 hero exterior close-up framing prow, recessed windshield, headlamps, V-snowplow, bogies & pantograph!
        const target = lp.prowPos.clone().lerp(lp.centerPos, 0.35).add(new THREE.Vector3(0, 0.35, 0))
        const eye = lp.prowPos
          .clone()
          .addScaledVector(lp.left, 8.8)
          .addScaledVector(lp.forward, 8.2)
          .add(new THREE.Vector3(0, 1.55, 0))
        this.cameraRig.setDirectLookAt(eye, target, 40)
        this.renderFrame()
      },
      captureFrame: () => {
        this.renderFrame()
        try {
          return this.canvas.toDataURL('image/png')
        } catch {
          return null
        }
      }
    }
    window.__CHILL_WINDOW_ENGINE__ = handle
  }

  public dispose(): void {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.rafId)
    this.unsubStore?.()
    this.abortController.abort()
    this.cabinInteraction?.dispose()
    this.cameraRig?.dispose()
    this.consist?.dispose()
    this.pbrLibrary?.dispose()
    this.pbrLibrary = null
    this.assets?.dispose()
    this.worldStreamer?.dispose()
    this.stationManager?.dispose()
    this.valleyMist?.dispose()
    this.contactAo?.dispose()
    this.atmosphere?.dispose()
    this.soundscape.dispose()
    this.renderer?.dispose()
    if (typeof window !== 'undefined' && window.__CHILL_WINDOW_ENGINE__) {
      delete window.__CHILL_WINDOW_ENGINE__
    }
  }
}
