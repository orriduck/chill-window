import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import {
  COZY_STEAM_WETNESS_THRESHOLD,
  DRY_WETNESS_CUTOFF,
  MAX_SLIPSTREAM_SHEAR,
  buildBeverageSteamMaterial,
  buildWetWindowRainEffect,
  buildWindowCondensationEffect,
  computeWindowWeatherState,
  createCrossedSteamGeometry
} from '../train/windowWeatherFx'
import { TrainMaterialPalette, createWindowGlazingMaterial } from '../train/TrainMaterials'
import { TrainConsist } from '../train/TrainConsist'
import { WorldSpline } from '../world/WorldSpline'

describe('Window weather atmosphere (TSL wet-window rain streaks, condensation & cozy steam)', () => {
  it('stays strictly zero in dry clear weather so dry baseline views remain untouched', () => {
    for (const wetness of [0, 0.04, 0.16, DRY_WETNESS_CUTOFF]) {
      const dryDay = computeWindowWeatherState({
        weather: 'clear',
        wetness,
        speedMs: 28,
        reversed: false,
        daylightFactor: 0.95,
        cabinLampsOn: true,
        stoveLit: false
      })
      expect(dryDay.rainGlass).toBe(0)
      expect(dryDay.condensation).toBe(0)
      expect(dryDay.cozySteam).toBe(0)
    }

    const palette = new TrainMaterialPalette()
    expect(palette.shared.uRainGlass.value).toBe(0)
    expect(palette.shared.uWindowCondensation.value).toBe(0)
    expect(palette.shared.uRainSlipstream.value).toBe(0)
    expect(palette.shared.uCozySteam.value).toBe(0)
  })

  it('ramps rain streaks and lower-edge condensation smoothly with wetness and weather', () => {
    const samples = [0.1, 0.35, 0.6, 0.92].map((wetness) =>
      computeWindowWeatherState({
        weather: 'rain',
        wetness,
        speedMs: 24,
        reversed: false,
        daylightFactor: 0.45,
        cabinLampsOn: true,
        stoveLit: false
      })
    )

    expect(samples[0].rainGlass).toBe(0)
    expect(samples[0].condensation).toBe(0)
    expect(samples[1].rainGlass).toBeGreaterThan(0)
    expect(samples[2].rainGlass).toBeGreaterThan(samples[1].rainGlass)
    expect(samples[3].rainGlass).toBeCloseTo(1.0, 3)

    expect(samples[1].condensation).toBeGreaterThan(0)
    expect(samples[2].condensation).toBeGreaterThan(samples[1].condensation)
    expect(samples[3].condensation).toBeGreaterThan(samples[2].condensation)
    expect(samples[3].condensation).toBeLessThanOrEqual(1.0)

    const mist = computeWindowWeatherState({
      weather: 'mist',
      wetness: 0.44,
      speedMs: 20,
      reversed: false,
      daylightFactor: 0.55,
      cabinLampsOn: true,
      stoveLit: false
    })
    expect(mist.rainGlass).toBeGreaterThan(0)
    expect(mist.rainGlass).toBeLessThan(0.25)
    expect(mist.condensation).toBeGreaterThan(0.1)

    // Omitting wetness falls back cleanly to climate weather defaults
    const inferredRain = computeWindowWeatherState({
      weather: 'rain',
      speedMs: 20,
      reversed: false,
      daylightFactor: 0.5,
      cabinLampsOn: true,
      stoveLit: false
    })
    expect(inferredRain.rainGlass).toBeGreaterThan(0.95)
    expect(inferredRain.condensation).toBeGreaterThan(0.5)
  })

  it('tilts raindrop slipstream angle with train speed and flips sign on terminus reversal', () => {
    const base = {
      weather: 'rain' as const,
      wetness: 0.92,
      daylightFactor: 0.5,
      cabinLampsOn: true,
      stoveLit: false
    }
    const stopped = computeWindowWeatherState({ ...base, speedMs: 0, reversed: false })
    const slow = computeWindowWeatherState({ ...base, speedMs: 12, reversed: false })
    const cruise = computeWindowWeatherState({ ...base, speedMs: 32, reversed: false })
    const fast = computeWindowWeatherState({ ...base, speedMs: 80, reversed: false })
    const reversedCruise = computeWindowWeatherState({ ...base, speedMs: 32, reversed: true })

    expect(stopped.slipstreamShear).toBe(0)
    expect(slow.slipstreamShear).toBeGreaterThan(0)
    expect(cruise.slipstreamShear).toBeGreaterThan(slow.slipstreamShear)
    expect(fast.slipstreamShear).toBe(MAX_SLIPSTREAM_SHEAR)
    expect(reversedCruise.slipstreamShear).toBeCloseTo(-cruise.slipstreamShear, 6)

    expect(cruise.rainFlowSpeed).toBeGreaterThan(stopped.rainFlowSpeed)
    expect(stopped.rainFlowSpeed).toBeGreaterThan(0.4)
  })

  it('gently enhances cozy beverage steam when wetness > 0.25 or cabin is warm/dusk/night', () => {
    const dryMidday = computeWindowWeatherState({
      weather: 'clear',
      wetness: COZY_STEAM_WETNESS_THRESHOLD,
      speedMs: 25,
      reversed: false,
      daylightFactor: 0.95,
      cabinLampsOn: true,
      stoveLit: false
    })
    expect(dryMidday.cozySteam).toBe(0)

    const wetDay = computeWindowWeatherState({
      weather: 'rain',
      wetness: 0.85,
      speedMs: 25,
      reversed: false,
      daylightFactor: 0.8,
      cabinLampsOn: false,
      stoveLit: false
    })
    expect(wetDay.cozySteam).toBeGreaterThan(0.6)

    const dryNightWarm = computeWindowWeatherState({
      weather: 'clear',
      wetness: 0.04,
      speedMs: 25,
      reversed: false,
      daylightFactor: 0.05,
      cabinLampsOn: true,
      stoveLit: true
    })
    expect(dryNightWarm.cozySteam).toBeGreaterThan(0.7)
    expect(dryNightWarm.rainGlass).toBe(0)
    expect(dryNightWarm.condensation).toBe(0)

    // Guard against non-finite inputs
    const sanitized = computeWindowWeatherState({
      weather: 'clear',
      wetness: Number.NaN,
      speedMs: Number.NaN,
      reversed: false,
      daylightFactor: Number.NaN,
      cabinLampsOn: false,
      stoveLit: false
    })
    expect(Number.isFinite(sanitized.rainGlass)).toBe(true)
    expect(Number.isFinite(sanitized.condensation)).toBe(true)
    expect(Number.isFinite(sanitized.slipstreamShear)).toBe(true)
    expect(Number.isFinite(sanitized.cozySteam)).toBe(true)
  })

  it('constructs zero-texture TSL window glazing, steam material, and single-draw crossed steam mesh', () => {
    const palette = new TrainMaterialPalette()
    const uOp = uniform(1.0)
    const sideGlass = createWindowGlazingMaterial(palette.shared, uOp, false)
    const skylight = createWindowGlazingMaterial(palette.shared, uOp, true)

    expect(sideGlass.map).toBeNull()
    expect(skylight.map).toBeNull()
    expect(sideGlass.colorNode).toBeTruthy()
    expect(sideGlass.opacityNode).toBeTruthy()
    expect(sideGlass.emissiveNode).toBeTruthy()
    expect(sideGlass.roughnessNode).toBeTruthy()

    const rainNodes = buildWetWindowRainEffect(palette.shared, false)
    expect(rainNodes.streakMask).toBeTruthy()
    expect(rainNodes.beadHeadMask).toBeTruthy()
    expect(rainNodes.totalRainMask).toBeTruthy()

    expect(buildWindowCondensationEffect(palette.shared.uWindowCondensation, false)).toBeTruthy()
    expect(buildWindowCondensationEffect(palette.shared.uWindowCondensation, true)).toBeTruthy()

    const steamMat = buildBeverageSteamMaterial(palette.shared)
    expect(steamMat.map).toBeNull()
    expect(steamMat.transparent).toBe(true)
    expect(steamMat.depthWrite).toBe(false)
    expect(steamMat.colorNode).toBeTruthy()
    expect(steamMat.opacityNode).toBeTruthy()

    const geom = createCrossedSteamGeometry(0.18, 0.34)
    const triCount = geom.index ? geom.index.count / 3 : geom.getAttribute('position').count / 3
    expect(triCount).toBe(4) // 2 crossed quads in 1 single draw call
    geom.dispose()
  })

  it('wires wet-window and cozy-steam uniforms through TrainConsist.update() with tunnel masking', () => {
    const consist = new TrainConsist()
    const spline = new WorldSpline()
    const camPos = new THREE.Vector3(0, 2.4, 0)
    const sky = new THREE.Color('#8ea5bc')

    // 1. Dry clear midday -> zero rain, zero condensation, zero cozy steam boost
    consist.update(spline, 1500, {
      dt: 0,
      elapsed: 12,
      speedMs: 28,
      accelerationMs2: 0,
      daylightFactor: 0.95,
      wetness: 0.04,
      tunnelFactor: 0,
      weather: 'clear',
      skyHorizon: sky,
      cameraMode: 'window',
      cameraWorldPos: camPos,
      activeCarriage: 'lounge',
      cabinLampsOn: true,
      stoveLit: false,
      curtainsClosed: false
    })
    expect(consist.palette.shared.uRainGlass.value).toBe(0)
    expect(consist.palette.shared.uWindowCondensation.value).toBe(0)
    expect(consist.palette.shared.uCozySteam.value).toBe(0)
    expect(consist.palette.shared.uTunnelGlassMask.value).toBe(1)

    // 2. Rainy dusk cruise -> active rain streaks, slipstream shear, lower condensation, cozy steam
    consist.update(spline, 1500, {
      dt: 0,
      elapsed: 18,
      speedMs: 32,
      accelerationMs2: 0,
      daylightFactor: 0.28,
      wetness: 0.92,
      tunnelFactor: 0,
      weather: 'rain',
      skyHorizon: sky,
      cameraMode: 'window',
      cameraWorldPos: camPos,
      activeCarriage: 'lounge',
      cabinLampsOn: true,
      stoveLit: true,
      curtainsClosed: false
    })
    expect(consist.palette.shared.uRainGlass.value).toBeGreaterThan(0.95)
    expect(consist.palette.shared.uWindowCondensation.value).toBeGreaterThan(0.8)
    expect(Math.abs(consist.palette.shared.uRainSlipstream.value)).toBeGreaterThan(0.9)
    expect(consist.palette.shared.uCozySteam.value).toBeGreaterThan(0.85)
    expect(consist.palette.shared.uTunnelGlassMask.value).toBe(1)

    // 3. Entering a tunnel masks exterior rain streaks (`uTunnelGlassMask = 0`) cleanly
    consist.update(spline, 1500, {
      dt: 0,
      elapsed: 20,
      speedMs: 32,
      accelerationMs2: 0,
      daylightFactor: 0.28,
      wetness: 0.92,
      tunnelFactor: 0.85,
      weather: 'rain',
      skyHorizon: sky,
      cameraMode: 'window',
      cameraWorldPos: camPos,
      activeCarriage: 'lounge',
      cabinLampsOn: true,
      stoveLit: true,
      curtainsClosed: false
    })
    expect(consist.palette.shared.uTunnelGlassMask.value).toBe(0)

    // 4. Every selectable carriage mounts a single-draw-call steam mesh on InteractiveTeaService
    for (const id of ['lounge', 'sleeper', 'deluxe', 'bistro'] as const) {
      const car = consist.getCarriageById(id)
      let steamMeshes = 0
      car.root.traverse((o) => {
        if (o instanceof THREE.Mesh && o.material === consist.palette.steamMat) steamMeshes++
      })
      expect(steamMeshes).toBe(1)
    }

    consist.dispose()
  })
})
