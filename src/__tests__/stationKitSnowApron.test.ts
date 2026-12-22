import { uniform } from 'three/tsl'
import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { seasonalSnowLineM } from '../atmosphere/seasonalSnow'
import { getGlobalStationById } from '../world/GlobalRailNetwork'
import { createStationKitMaterials, evaluateKitSnowMask } from '../world/stations/StationKitMaterials'

describe('StationKitMaterials — live seasonal snow & zero-texture apron cohesion', () => {
  it('blends high-elevation winter stations cleanly to snow while keeping warm/summer stations snow-free', () => {
    // Dec 20 (day 354) vs Jun 21 (day 172)
    const decDay = 354
    const junDay = 172

    // High-elevation Anatolian/Caucasus winter stations: Erzurum (1,859 m) & Akhalkalaki (1,705 m)
    const erzurum = getGlobalStationById('erzurum')
    const akhalkalaki = getGlobalStationById('akhalkalaki')
    expect(erzurum.elevationM).toBeGreaterThan(1700)
    expect(akhalkalaki.elevationM).toBeGreaterThan(1600)

    // Typical December highland snowLineM (~700–1,050 m) yields full snow cover across all macroNoise variations.
    for (const macro of [0.1, 0.5, 0.9]) {
      expect(evaluateKitSnowMask(erzurum.elevationM, 950, 0, macro, 0.5)).toBe(1)
      expect(evaluateKitSnowMask(akhalkalaki.elevationM, 950, 0, macro, 0.5)).toBe(1)
    }

    // Innsbruck Hbf valley floor (582 m) stays bare below snowLineM=1008 m with light freshSnow=0.1,
    // while hillside kit pads above snowLineM transition smoothly into snow.
    const innsbruck = getGlobalStationById('innsbruck-hbf')
    expect(evaluateKitSnowMask(innsbruck.elevationM, 1008, 0.1, 0.5, 0.5)).toBe(0)
    expect(evaluateKitSnowMask(1080, 1008, 0.1, 0.5, 0.5)).toBeGreaterThan(0.5)
    expect(evaluateKitSnowMask(1320, 1008, 0.1, 0.5, 0.5)).toBe(1)

    // Warm/summer European stations (Zurich HB, Plovdiv) have zero snow across the entire noise range.
    const zurich = getGlobalStationById('zurich-hb')
    const plovdiv = getGlobalStationById('plovdiv')
    const summerSnowLine = seasonalSnowLineM({ janMeanC: 0.5, julMeanC: 20.0, normalsElevM: 400 }, junDay)
    const winterAlpineSnowLine = seasonalSnowLineM({ janMeanC: -1.5, julMeanC: 18.5, normalsElevM: 580 }, decDay)
    expect(summerSnowLine).toBeGreaterThan(3000)
    expect(winterAlpineSnowLine).toBeLessThan(1200)
    for (const macro of [0.0, 0.5, 1.0]) {
      expect(evaluateKitSnowMask(zurich.elevationM, summerSnowLine, 0, macro, 0.5)).toBe(0)
      expect(evaluateKitSnowMask(plovdiv.elevationM, summerSnowLine, 0, macro, 0.5)).toBe(0)
    }

    // Active snowfall (freshSnow) overrides warm/low elevation monotonically.
    expect(evaluateKitSnowMask(zurich.elevationM, summerSnowLine, 0.85, 0.5, 0.5)).toBe(1)
    expect(evaluateKitSnowMask(zurich.elevationM, summerSnowLine, 0.5, 0.8, 0.5)).toBeGreaterThan(
      evaluateKitSnowMask(zurich.elevationM, summerSnowLine, 0.5, 0.2, 0.5)
    )
  })

  it('supports both legacy 3-uniform and live snowLineM/elevDatumM/freshSnow signatures with clean disposal', () => {
    const legacy = createStationKitMaterials(uniform(1), uniform(0), uniform(0))
    expect(legacy.road.colorNode).toBeTruthy()
    expect(legacy.road.roughnessNode).toBeTruthy()
    expect(legacy.road.normalNode).toBeTruthy()
    expect(legacy.facade.colorNode).toBeTruthy()
    legacy.dispose()

    const live = createStationKitMaterials(uniform(1), uniform(0.1), uniform(0.8), {
      uSnowLineM: uniform(950),
      uElevDatumM: uniform(1859),
      uFreshSnow: uniform(0.15)
    })
    const fakeTex = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat)
    live.setRoadSplat({
      id: 'zurich-hb',
      texture: fakeTex,
      meta: { w: 1, h: 1, minA: -100, maxA: 100, minL: -100, maxL: 100 },
      reveal: 1,
      originX: 0,
      originZ: 0,
      axisUx: 1,
      axisUz: 0,
      axisVx: 0,
      axisVz: 1,
      biasU: 0.5,
      biasV: 0.5
    })
    live.setRoadSplat(null)
    live.dispose()
    fakeTex.dispose()
  })
})
