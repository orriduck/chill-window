import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import {
  setStationKitOverpassesFor,
  stationKitOverpassesVersion,
  underStationKitOverpass
} from '../../world/stations/stationKits'
import { buildMountainTunnelSegment, type StructureSharedMaterials } from '../../world/WorldStructures'
import type { SplineSample } from '../../world/WorldSpline'

describe('P1 banks, boulders, masts & tunnel portal guards', () => {
  it('registers, queries, versions, and clears station-kit overpass hit tests', () => {
    const key = 'test-cleveland-overpass'
    const v0 = stationKitOverpassesVersion()
    setStationKitOverpassesFor(key, (wx, wz, railY) => Math.abs(wx - 350) < 6 && Math.abs(wz) < 12 && railY >= -1 && railY <= 1)
    expect(stationKitOverpassesVersion()).toBe(v0 + 1)
    expect(underStationKitOverpass(350, 0, 0)).toBe(true)
    expect(underStationKitOverpass(350, 8, 0)).toBe(true)
    expect(underStationKitOverpass(420, 0, 0)).toBe(false)
    setStationKitOverpassesFor(key, null)
    expect(stationKitOverpassesVersion()).toBe(v0 + 2)
    expect(underStationKitOverpass(350, 0, 0)).toBe(false)
  })

  it('omits bare warm lamp sconces inside mountain tunnel portal transition rows', () => {
    const dummyMat = new THREE.MeshBasicMaterial()
    const warmLampMat = new THREE.MeshBasicMaterial()
    const mats = {
      dryConcreteMat: dummyMat,
      tunnelRockMat: dummyMat,
      stoneMat: dummyMat,
      warmLampMat
    } as unknown as StructureSharedMaterials

    const makeSample = (s: number, tunnelFactor: number): SplineSample =>
      ({
        s,
        pos: new THREE.Vector3(0, 0, s),
        worldPos: new THREE.Vector3(0, 0, s),
        tangent: new THREE.Vector3(0, 0, 1),
        flatLeft: new THREE.Vector3(1, 0, 0),
        flatRight: new THREE.Vector3(-1, 0, 0),
        tunnelFactor,
        snowCover: 0
      }) as unknown as SplineSample

    // All samples in the portal transition zone (< 0.72): zero bare warm sconces should be placed.
    const transitionSamples = [0, 3, 6, 9, 12, 15, 18, 21].map((s, i) =>
      makeSample(s, i < 2 ? 0.2 : 0.6)
    )
    const gTransition = buildMountainTunnelSegment(transitionSamples, mats, null, true, 6.8, false)
    let lampMeshes = 0
    gTransition.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material === warmLampMat) lampMeshes++
    })
    expect(lampMeshes).toBe(0)

    // Deep interior samples (tunnelFactor === 1.0): sconces ARE still placed.
    const deepSamples = [0, 3, 6, 9, 12, 15, 18, 21].map((s) => makeSample(s, 1.0))
    const gDeep = buildMountainTunnelSegment(deepSamples, mats, null, true, 6.8, false)
    let deepLampMeshes = 0
    gDeep.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material === warmLampMat) deepLampMeshes++
    })
    expect(deepLampMeshes).toBeGreaterThan(0)

    dummyMat.dispose()
    warmLampMat.dispose()
  })
})
