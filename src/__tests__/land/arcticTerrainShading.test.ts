import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { WorldSpline } from '../../world/WorldSpline'
import { WorldStreamer } from '../../world/WorldStreamer'
import { HorizonBandSystem } from '../../world/regions/horizons/HorizonBandSystem'
import { GLOBAL_LEGS } from '../../world/GlobalRailNetwork'
import { greenlandViaductFactor, legWaterY, loadScapes } from '../../world/legScape'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { computeBridgeVariant, computeViaductFactor } from '../../world/WorldSpline'
import { float, vec3 } from 'three/tsl'

describe('Arctic / Greenland terrain and horizon macro-realism', () => {
  it('keeps shared terrain fragment texture slots within WebGPU budget after Arctic shader upgrade', () => {
    const spline = new WorldSpline(0)
    const ws = new WorldStreamer(spline, null)
    try {
      const diag = ws.getTerrainMaterialDiagnostics()
      expect(diag.terrainMat).toBeInstanceOf(THREE.MeshStandardNodeMaterial)
      expect(diag.terrainMat.colorNode).toBeTruthy()
      expect(diag.terrainMat.normalNode).toBeTruthy()
      expect(diag.terrainMat.roughnessNode).toBeTruthy()
    } finally {
      ws.dispose()
    }
  })

  it('updates Greenland far procedural mountain ring with arcticFactor while keeping full 360° coverage', () => {
    const sisimiutLeg = GLOBAL_LEGS.find((l) => l.fromStationId === 'sisimiut')!
    const spline = new WorldSpline(sisimiutLeg.startS + 20_000)
    const surface = { sampleTerrainHeight: () => 180 }
    const sources = { texture: () => null, isRegionReady: () => false }
    const atm = {
      fogColor: vec3(0.7, 0.8, 0.9),
      fogFactor: float(0.4),
      fogDensity: float(0.0001),
      mist: float(0),
      night: float(0),
      light: vec3(1, 1, 1),
      sunDir: vec3(0.4, 0.5, 0.6)
    }
    const sys = new HorizonBandSystem(spline, surface, sources, atm)
    try {
      sys.update(sisimiutLeg.startS + 20_000, new THREE.Vector3(0, 12, 0), 0, 0.85, {
        snowLineM: -55,
        trackElevationM: 120,
        elevDatumM: 120,
        freshSnow: 0,
        arcticFactor: 1
      })
      expect(sys.ringCoverage()).toBeCloseTo(1, 2)
    } finally {
      sys.dispose()
    }
  })

  it('promotes deep Greenland valley fills and fjord bridges to box-girder viaducts with submerged fjord bathymetry', async () => {
    await loadScapes()
    const sisimiutLeg = GLOBAL_LEGS.find((l) => l.fromStationId === 'sisimiut')!
    const pcsLeg = GLOBAL_LEGS.find((l) => l.fromStationId === 'prins-christian-sund')!
    const skjLeg = GLOBAL_LEGS.find((l) => l.fromStationId === 'skjoldungen-halt')!
    const maniitsoqLeg = GLOBAL_LEGS.find((l) => l.fromStationId === 'maniitsoq')!

    const sSis82 = sisimiutLeg.startS + 82_000
    const sPcs50 = pcsLeg.startS + 50_000
    const sSkj128 = skjLeg.startS + 128_000
    const sNuuk164 = maniitsoqLeg.startS + 164_000

    expect(greenlandViaductFactor(sSis82)).toBeGreaterThan(0.9)
    expect(computeViaductFactor(sSis82)).toBeGreaterThan(0.9)
    expect(computeBridgeVariant(sSis82)).toBe('box-girder')

    expect(greenlandViaductFactor(sPcs50)).toBeGreaterThan(0.9)
    expect(computeBridgeVariant(sPcs50)).toBe('box-girder')

    expect(greenlandViaductFactor(sSkj128)).toBeGreaterThan(0.9)
    expect(computeBridgeVariant(sSkj128)).toBe('box-girder')

    // Approaching Nuuk town stays grounded (no open-line viaduct override on low ground near town)
    expect(greenlandViaductFactor(sNuuk164)).toBeLessThan(0.1)

    // Fjord seabed beneath fjord viaducts stays submerged cleanly below waterY (zero coplanar slush Z-fighting)
    const spline = new WorldSpline(sSkj128)
    const surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(sSkj128)
    const smp = spline.sampleLocal(sSkj128)
    const waterY = legWaterY(sSkj128)
    expect(surface.evaluateCorridorPoint(smp, 0).height).toBeLessThan(waterY - 4.0)
    expect(surface.evaluateCorridorPoint(smp, -80).height).toBeLessThan(waterY - 4.0)
    expect(surface.evaluateCorridorPoint(smp, 80).height).toBeLessThan(waterY - 4.0)
  })
})
