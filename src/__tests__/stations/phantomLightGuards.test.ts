import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import { describe, expect, it } from 'vitest'
import {
  CANOPY_POOL_LIGHT_CONFIG,
  DWELL_PLATFORM_TOP_Y,
  clampCanopyLightUnderSoffit,
  createCanopyPoolEmissiveNode,
  stationCanopyDuskStrength,
  stationLampGlow
} from '../../stations/StationDwellCraft'
import { createSkyReflectionUniforms } from '../../train/paintFinish'
import { createWindowGlazingMaterial, type TrainSharedUniforms } from '../../train/TrainMaterials'

function makeTestSharedUniforms(): TrainSharedUniforms {
  return {
    ...createSkyReflectionUniforms(),
    uTime: uniform(0),
    uInteriorGlow: uniform(0.86),
    uStoveGlow: uniform(0),
    uFrostAmount: uniform(0.14),
    uSnowFlecks: uniform(0),
    uRainGlass: uniform(0),
    uRainSlipstream: uniform(0),
    uRainFlowSpeed: uniform(0),
    uWindowCondensation: uniform(0),
    uTunnelGlassMask: uniform(1.0),
    uIsInteriorView: uniform(1.0),
    uSunbeamStrength: uniform(0.8),
    uHeadlightBeam: uniform(0),
    uConsistReversed: uniform(0),
    uSteamBoost: uniform(0),
    uCozySteam: uniform(0),
    uSkyHorizon: uniform(new THREE.Color('#c8d8e8')),
    uDaylight: uniform(1.0)
  }
}

describe('phantom light spot regression guards (1A glazing + 1B canopy pools)', () => {
  it('keeps canopy PointLights and uLampGlow strictly OFF in full daylight and warmly lit at dusk/night', () => {
    expect(CANOPY_POOL_LIGHT_CONFIG.dayIntensity).toBe(0)
    expect(CANOPY_POOL_LIGHT_CONFIG.nightIntensity).toBeGreaterThan(5)

    // Full daylight: zero dusk strength and zero lamp glow
    for (const day of [1.0, 0.95, 0.88]) {
      expect(stationCanopyDuskStrength(day)).toBe(0)
      expect(stationLampGlow(day)).toBe(0)
    }

    // Dusk transition: strictly monotonic warm ramp
    const lateAfternoon = stationLampGlow(0.70)
    const sunset = stationLampGlow(0.45)
    const dusk = stationLampGlow(0.25)
    expect(lateAfternoon).toBeGreaterThan(0)
    expect(sunset).toBeGreaterThan(lateAfternoon)
    expect(dusk).toBeGreaterThan(sunset)

    // Twilight / night: full warm peak
    for (const night of [0.16, 0.08, 0.0]) {
      expect(stationCanopyDuskStrength(night)).toBe(1)
      expect(stationLampGlow(night)).toBeCloseTo(1.48, 5)
    }
  })

  it('clamps floating canopy light sockets strictly below low gabled canopy roofs while leaving high canopies intact', () => {
    // Low gabled canopy roof (modeled on Hastings, NE: roof at y = 4.28 m at x = 3.69 m)
    const lowRoof = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.15, 52),
      new THREE.MeshBasicMaterial()
    )
    lowRoof.position.set(4.55, 4.28, -2)
    lowRoof.updateMatrixWorld(true)

    const hastingsSocket = new THREE.Vector3(3.69, 4.65, -17)
    clampCanopyLightUnderSoffit(hastingsSocket, [lowRoof], DWELL_PLATFORM_TOP_Y)
    expect(hastingsSocket.y).toBeLessThanOrEqual(DWELL_PLATFORM_TOP_Y + 2.45 + 1e-6)
    expect(hastingsSocket.y).toBeLessThan(4.20)
    expect(hastingsSocket.y).toBeGreaterThanOrEqual(DWELL_PLATFORM_TOP_Y + 2.0)

    // High European canopy roof (soffit at y = 5.5 m, socket already cleanly below at y = 4.65 m)
    const highRoof = new THREE.Mesh(
      new THREE.BoxGeometry(6.0, 0.15, 60),
      new THREE.MeshBasicMaterial()
    )
    highRoof.position.set(4.55, 5.5, 0)
    highRoof.updateMatrixWorld(true)

    const highSocket = new THREE.Vector3(3.85, 4.65, -17)
    clampCanopyLightUnderSoffit(highSocket, [highRoof], DWELL_PLATFORM_TOP_Y)
    expect(highSocket.y).toBeCloseTo(4.65, 5)
  })

  it('builds canopy pool emissive node without error when Y-height band guard is active', () => {
    const uPoolA = uniform(new THREE.Vector3(3.69, 3.41, -17))
    const uPoolB = uniform(new THREE.Vector3(3.69, 3.41, 10))
    const uWeight = uniform(1.0)
    const uLampGlow = uniform(1.48)
    const puddleMask = uniform(0.0)
    const node = createCanopyPoolEmissiveNode(uPoolA, uPoolB, uWeight, uLampGlow, puddleMask)
    expect(node).toBeTruthy()
  })

  it('gates direct GGX specular and metalness off in window view on createWindowGlazingMaterial', () => {
    const shared = makeTestSharedUniforms()
    const uOpacity = uniform(1.0)
    const winMat = createWindowGlazingMaterial(shared, uOpacity, false)
    const skyMat = createWindowGlazingMaterial(shared, uOpacity, true)

    for (const mat of [winMat, skyMat]) {
      expect(mat).toBeInstanceOf(THREE.MeshPhysicalNodeMaterial)
      expect(mat.specularIntensityNode).toBeTruthy()
      expect(mat.metalnessNode).toBeTruthy()
      expect(mat.emissiveNode).toBeTruthy()
      expect(mat.opacityNode).toBeTruthy()
      expect(mat.userData.alwaysTransparent).toBe(true)
    }
  })
})
