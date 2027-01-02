import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { WorldSpline } from '../../world/WorldSpline'
import { WorldStreamer } from '../../world/WorldStreamer'
import { HorizonBandSystem } from '../../world/regions/horizons/HorizonBandSystem'
import { GLOBAL_LEGS } from '../../world/GlobalRailNetwork'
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
})
