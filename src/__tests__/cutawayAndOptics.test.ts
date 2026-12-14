import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { uniform } from 'three/tsl'
import {
  TrainMaterialPalette,
  applyCutawayOpacityState,
  createCutawayStandardMaterial
} from '../train/TrainMaterials'
import { TrainConsist } from '../train/TrainConsist'
import { computeIblBlendState } from '../atmosphere/Atmosphere'
import { computeAtmosphereLightingProfile } from '../atmosphere/atmosphereOptics'
import { evaluateCsmBlendWeights } from '../atmosphere/RailCSMShadowNode'

describe('Cutaway opaque-when-closed contract, light clearance & atmosphere optics', () => {
  it('enforces transparent=false and depthWrite=true whenever cutaway opacity >= 0.99', () => {
    const uOp = uniform(0.0)
    const mat = createCutawayStandardMaterial({ color: '#2b3a47', roughness: 0.4, metalness: 0.4 }, uOp)
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat)

    // Cutaway open (opacity = 0)
    applyCutawayOpacityState(mesh, uOp, 0.0, 0)
    expect(mesh.visible).toBe(false)
    expect(mat.transparent).toBe(true)
    expect(mat.depthWrite).toBe(false)

    // Half-faded transition (opacity = 0.5)
    applyCutawayOpacityState(mesh, uOp, 0.5, 0)
    expect(mesh.visible).toBe(true)
    expect(mat.transparent).toBe(true)

    // Closed solid exterior (opacity = 1.0) -> strictly opaque + depthWrite true!
    applyCutawayOpacityState(mesh, uOp, 1.0, 0)
    expect(mesh.visible).toBe(true)
    expect(mat.transparent).toBe(false)
    expect(mat.depthWrite).toBe(true)
  })

  it('mounts all carriage interior PointLights strictly above rail floor (zero under-train light leak)', () => {
    const consist = new TrainConsist()
    const diag = consist.getCutawayDiagnostics('lounge')
    expect(diag.interiorLightCount).toBeGreaterThanOrEqual(6)
    expect(diag.minLightFloorClearanceM).toBeGreaterThan(0)
    expect(diag.allExteriorOpaque).toBe(true)
    consist.dispose()
  })

  it('blends 4 pre-baked IBL presets & exposure curves cleanly across moods and CSM cascades', () => {
    const noon = computeAtmosphereLightingProfile({ timeOfDay: 12.4, weather: 'clear' })
    const golden = computeAtmosphereLightingProfile({ timeOfDay: 16.67, weather: 'snow' })
    const night = computeAtmosphereLightingProfile({ timeOfDay: 22.5, weather: 'snow' })

    expect(noon.daylightFactor).toBeGreaterThan(0.9)
    expect(golden.goldenFactor).toBeGreaterThan(0.35)
    expect(night.nightFactor).toBeGreaterThan(0.9)
    expect(night.bloomThreshold).toBeLessThan(noon.bloomThreshold)

    const iblNoon = computeIblBlendState({
      daylightFactor: noon.daylightFactor,
      goldenFactor: noon.goldenFactor,
      nightFactor: noon.nightFactor,
      weather: 'clear'
    })
    expect(iblNoon.dominant).toBe('noon')

    const iblNight = computeIblBlendState({
      daylightFactor: night.daylightFactor,
      goldenFactor: night.goldenFactor,
      nightFactor: night.nightFactor,
      weather: 'snow'
    })
    expect(iblNight.dominant).toBe('night')

    // CSM 3-cascade smooth blend weights sum cleanly to 1.0 inside active shadow range
    const [w0, w1, w2] = evaluateCsmBlendWeights(35)
    expect(w0 + w1 + w2).toBeCloseTo(1.0, 4)
    expect(w0).toBeCloseTo(0.5, 2)
    expect(w1).toBeCloseTo(0.5, 2)

    const palette = new TrainMaterialPalette()
    expect(palette.shared.uInteriorGlow.value).toBe(1.0)
    expect(palette.shared.uIsInteriorView.value).toBe(1.0)
    expect(palette.shared.uRainGlass.value).toBe(0.0)
    expect(palette.shared.uTunnelGlassMask.value).toBe(1.0)
  })
})
