import { describe, expect, it } from 'vitest'
import { computeAtmosphereLightingProfile } from '../../atmosphere/atmosphereOptics'
import { computeLanternEmissiveScale } from '../../train/TrainMaterials'
import { evaluateTrainWindowSpillJS, type CoachSpillPose } from '../../world/trainWindowSpill'

describe('lighting night & cabin P1 regression guards', () => {
  it('dims tabletop lantern emissive during bright daylight and warms it at night', () => {
    const noon = computeLanternEmissiveScale(1.0)
    const dusk = computeLanternEmissiveScale(0.4)
    const night = computeLanternEmissiveScale(0.0)

    expect(noon).toBeLessThanOrEqual(0.22)
    expect(noon).toBeGreaterThan(0.05)
    expect(dusk).toBeGreaterThan(noon)
    expect(night).toBeGreaterThan(dusk)
    expect(night).toBeLessThanOrEqual(1.1)
  })

  it('keeps night directional moonlight restrained and diffuse sky ambient readable', () => {
    // Dec 30 (day 364) at Zurich HB (47.38N)
    const night = computeAtmosphereLightingProfile({
      timeOfDay: 22.5,
      weather: 'clear',
      latDeg: 47.38,
      dayOfYear: 364
    })
    expect(night.nightFactor).toBeCloseTo(1.0, 2)
    expect(night.sunIntensity).toBeLessThanOrEqual(0.30)
    expect(night.hemiIntensity).toBeGreaterThanOrEqual(0.56)
    expect(night.envIntensity).toBeGreaterThanOrEqual(0.54)
    // Diffuse ambient must dominate directional moon to prevent curved-roof hotspots and black facades
    expect(night.hemiIntensity / night.sunIntensity).toBeGreaterThan(2.0)
  })

  it('softens inter-window ground spill contrast and clamps to zero beyond coach ends', () => {
    const poses: CoachSpillPose[] = [{ x: 0, y: 0, z: 0, forwardX: 0, forwardZ: 1 }]
    // Sample mid-window (z = 0) vs pillar gap (z = 1.1 m) at 2.4 m laterally
    const peak = evaluateTrainWindowSpillJS(2.4, 0, 0, poses, 8.0).strength
    const gap = evaluateTrainWindowSpillJS(2.4, 0, 1.1, poses, 8.0).strength
    // Beyond coach end (z = 12 m) must be strictly zero (no orange stripe shooting down the track!)
    const beyond = evaluateTrainWindowSpillJS(2.4, 0, 12.0, poses, 8.0).strength

    expect(peak).toBeGreaterThan(0.7)
    expect(gap / peak).toBeGreaterThan(0.65)
    expect(beyond).toBe(0)
  })

  it('preserves authentic Dec 30 winter solar elevations at 47.38N (no faked golden hour at 06:30/18:00)', () => {
    const s0630 = computeAtmosphereLightingProfile({ timeOfDay: 6.5, weather: 'clear', latDeg: 47.38, dayOfYear: 364 })
    const s0800 = computeAtmosphereLightingProfile({ timeOfDay: 8.0, weather: 'clear', latDeg: 47.38, dayOfYear: 364 })
    const s1600 = computeAtmosphereLightingProfile({ timeOfDay: 16.0, weather: 'clear', latDeg: 47.38, dayOfYear: 364 })
    const s1800 = computeAtmosphereLightingProfile({ timeOfDay: 18.0, weather: 'clear', latDeg: 47.38, dayOfYear: 364 })

    expect(Math.asin(s0630.sunElev) * (180 / Math.PI)).toBeCloseTo(-12.0, 0)
    expect(Math.asin(s0800.sunElev) * (180 / Math.PI)).toBeCloseTo(1.3, 0)
    expect(Math.asin(s1600.sunElev) * (180 / Math.PI)).toBeCloseTo(1.3, 0)
    expect(Math.asin(s1800.sunElev) * (180 / Math.PI)).toBeCloseTo(-16.8, 0)
    expect(s0800.goldenFactor).toBeGreaterThan(0.8)
    expect(s1600.goldenFactor).toBeGreaterThan(0.8)
  })
})
