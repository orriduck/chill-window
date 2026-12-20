import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import {
  WATER_ANCHOR_PERIOD_M,
  WATER_NOISE_SCALES,
  WATER_WAVE_BANDS,
  anchoredWaterCoords,
  computeWaterOpticsState,
  createCinematicWaterMaterial,
  evaluateWaveBandCos,
  getSharedWaterOpticsUniforms,
  syncSharedWaterOpticsUniforms
} from '../world/waterOptics'
import { WORLD_ANCHOR_PERIOD_M, setWorldAnchor, worldAnchorValue } from '../core/worldAnchor'

const readSrc = (relPath: string) => readFileSync(resolve(__dirname, '..', relPath), 'utf8')

describe('Water Optics — Floating-origin rebase & periodic wrap invariance', () => {
  it('keeps anchored water coordinates and every directional wave phase invariant across 400 m origin shifts and 7200 m wraps', () => {
    expect(WATER_ANCHOR_PERIOD_M).toBe(WORLD_ANCHOR_PERIOD_M)

    let originX = 184_220.4
    let originZ = -91_510.75
    const worldX = originX + 123.6
    const worldZ = originZ - 47.2
    const t = 42.75

    setWorldAnchor(originX, originZ)
    const refCoord = anchoredWaterCoords(worldX - originX, worldZ - originZ, originX, originZ)
    const refPhases = WATER_WAVE_BANDS.map((band) => evaluateWaveBandCos(band, refCoord.x, refCoord.z, t))

    // Simulate 30 floating-origin rebases (~12 km total, crossing multiple 7200 m wrap boundaries)
    for (let step = 0; step < 30; step++) {
      originX += 400.37
      originZ -= 271.13
      setWorldAnchor(originX, originZ)
      const localX = worldX - originX
      const localZ = worldZ - originZ
      const shifted = anchoredWaterCoords(localX, localZ, originX, originZ)

      expect(Math.abs(shifted.x - refCoord.x)).toBeLessThan(1e-6)
      expect(Math.abs(shifted.z - refCoord.z)).toBeLessThan(1e-6)
      expect(worldAnchorValue().x).toBeGreaterThanOrEqual(0)
      expect(worldAnchorValue().x).toBeLessThan(WATER_ANCHOR_PERIOD_M)

      for (let i = 0; i < WATER_WAVE_BANDS.length; i++) {
        const band = WATER_WAVE_BANDS[i]
        const shiftedVal = evaluateWaveBandCos(band, shifted.x, shifted.z, t)
        expect(Math.abs(shiftedVal - refPhases[i])).toBeLessThan(1e-7)
        // Explicit wrap boundary continuity: shifting by exactly +7200 m preserves phase
        const wrappedVal = evaluateWaveBandCos(band, shifted.x + WATER_ANCHOR_PERIOD_M, shifted.z - WATER_ANCHOR_PERIOD_M, t)
        expect(Math.abs(wrappedVal - refPhases[i])).toBeLessThan(1e-7)
      }
    }
  })

  it('uses exact wrap-invariant noise scales for SharedSeamlessTslNoiseLUT (NOISE_BASE_PERIOD = 16)', () => {
    const NOISE_BASE_PERIOD = 16
    for (const [name, scale] of Object.entries(WATER_NOISE_SCALES)) {
      const tilesPerWrap = (WATER_ANCHOR_PERIOD_M * scale) / NOISE_BASE_PERIOD
      expect(Math.abs(tilesPerWrap - Math.round(tilesPerWrap)), `${name} noise scale wraps cleanly`).toBeLessThan(1e-9)
    }
  })

  it('anchors wave and ice-floe sampling to worldXZ() in TSL rather than raw floating positionWorld.xz', () => {
    const src = readSrc('world/waterOptics.ts')
    expect(src).toMatch(/worldXZ\(\)/)
    expect(src).not.toMatch(/wPos\.xz/)
  })
})

describe('Water Optics — Weather, wind, calm-bay & overcast damping', () => {
  it('scales wind strength and crest foam upward from calm inland river to breezy coast to stormy sea', () => {
    const calmRiver = computeWaterOpticsState({
      wetness: 0.05,
      cloudCover: 0.05,
      coastWeight: 0,
      riverWeight: 0.4,
      marshWeight: 0.15,
      fjordWeight: 0,
      frozenLake: 0
    })
    const breezyCoast = computeWaterOpticsState({
      wetness: 0.12,
      cloudCover: 0.12,
      coastWeight: 1.0,
      riverWeight: 0,
      marshWeight: 0,
      fjordWeight: 0,
      frozenLake: 0
    })
    const stormyCoast = computeWaterOpticsState({
      wetness: 0.85,
      cloudCover: 0.92,
      coastWeight: 1.0,
      riverWeight: 0,
      marshWeight: 0,
      fjordWeight: 0,
      frozenLake: 0
    })

    expect(breezyCoast.windStrength).toBeGreaterThan(calmRiver.windStrength)
    expect(stormyCoast.windStrength).toBeGreaterThan(breezyCoast.windStrength)
    expect(breezyCoast.foamEnergy).toBeGreaterThan(calmRiver.foamEnergy)
    expect(stormyCoast.foamEnergy).toBeGreaterThan(breezyCoast.foamEnergy)
    expect(stormyCoast.overcast).toBeGreaterThan(0.85)
    expect(breezyCoast.overcast).toBeLessThan(0.2)
  })

  it('damps waves and suppresses whitecap foam in calm peat marshes and frozen Arctic lakes', () => {
    const calmMarsh = computeWaterOpticsState({
      wetness: 0.08,
      cloudCover: 0.1,
      coastWeight: 0,
      riverWeight: 0.1,
      marshWeight: 0.9,
      fjordWeight: 0,
      frozenLake: 0
    })
    const frozenSea = computeWaterOpticsState({
      wetness: 0.4,
      cloudCover: 0.5,
      coastWeight: 1.0,
      riverWeight: 0,
      marshWeight: 0,
      fjordWeight: 0.8,
      frozenLake: 1.0
    })

    expect(calmMarsh.calmFactor).toBeGreaterThan(0.75)
    expect(calmMarsh.foamEnergy).toBe(0)
    expect(frozenSea.foamEnergy).toBe(0)
  })

  it('attenuates sun-glint exposure cleanly under mist or heavy overcast', () => {
    const misty = computeWaterOpticsState({
      wetness: 0.1,
      cloudCover: 0.2,
      mistFactor: 0.95,
      coastWeight: 0.6,
      riverWeight: 0,
      marshWeight: 0,
      fjordWeight: 0,
      frozenLake: 0
    })
    expect(misty.overcast).toBeGreaterThan(0.75)
  })
})

describe('Water Optics — Shared uniform sync & station-kit TSL contract', () => {
  it('synchronizes shared live water uniforms in place without reallocating uniform nodes', () => {
    const before = getSharedWaterOpticsUniforms()
    const env = computeWaterOpticsState({
      wetness: 0.2,
      cloudCover: 0.25,
      coastWeight: 0.9,
      riverWeight: 0,
      marshWeight: 0,
      fjordWeight: 0,
      frozenLake: 0
    })
    syncSharedWaterOpticsUniforms({
      time: 123.4,
      sunDir: new THREE.Vector3(0.3, 0.5, -0.8).normalize(),
      skyHorizon: new THREE.Color('#d4e3f2'),
      skyZenith: new THREE.Color('#235fa8'),
      sunColor: new THREE.Color('#ffe8b5'),
      daylight: 0.91,
      env
    })
    const after = getSharedWaterOpticsUniforms()
    expect(after).toBe(before)
    expect(after.uTime.value).toBeCloseTo(123.4, 6)
    expect(after.uDaylight.value).toBeCloseTo(0.91, 6)
    expect(after.uWindStrength.value).toBeCloseTo(env.windStrength, 6)
    expect(after.uOvercast.value).toBeCloseTo(env.overcast, 6)
    expect(after.uCalm.value).toBeCloseTo(env.calmFactor, 6)
    expect(after.uFoamEnergy.value).toBeCloseTo(env.foamEnergy, 6)
  })

  it('builds a pure WebGPU/TSL water material and binds offshore optics onto StationKitMaterials isWater polygons', () => {
    const mat = createCinematicWaterMaterial({
      uTime: uniform(0),
      uSunDir: uniform(new THREE.Vector3(0.5, 0.4, 0.6).normalize()),
      uSkyHorizon: uniform(new THREE.Color('#c2dcf0')),
      uSkyZenith: uniform(new THREE.Color('#1f59a4')),
      uSunColor: uniform(new THREE.Color('#fff2cf')),
      uDaylight: uniform(0.85),
      uFrozenLake: uniform(0),
      uAuroraVisibility: uniform(0),
      uMarshWater: uniform(0)
    })
    expect(mat).toBeInstanceOf(THREE.MeshBasicNodeMaterial)
    expect(mat.fog).toBe(true)
    expect(mat.colorNode).toBeTruthy()
    mat.dispose()

    const kitMatSrc = readSrc('world/stations/StationKitMaterials.ts')
    expect(kitMatSrc).toMatch(/evaluateOffshoreWaterOptics\(/)
    expect(kitMatSrc).toMatch(/road\.emissiveNode\s*=\s*kitWaterOptics\.finalWater\.mul\(isWater\)/)
    expect(kitMatSrc).not.toMatch(/ShaderMaterial/)
  })
})
