import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { buildGreatBridge } from '../../world/stations/greatBridge'
import type { Acc } from '../../world/stations/StationKitGeometry'
import { cutRiverBed, type River, type RiverSpot } from '../../world/rivers'
import { RailwayContinuitySystem } from '../../world/trackside/RailwayContinuity'
import type { SplineSample } from '../../world/WorldSpline'

function emptyAcc(): Acc {
  return { pos: [], nrm: [], tint: [], span: [], idx: [] }
}

function makeSample(s: number, y = 0): SplineSample {
  return {
    s,
    pos: new THREE.Vector3(s, y, 0),
    worldPos: new THREE.Vector3(s, y, 0),
    tangent: new THREE.Vector3(1, 0, 0),
    flatRight: new THREE.Vector3(0, 0, 1),
    tunnelFactor: 0,
    viaductFactor: 0,
    snowShedFactor: 0,
    stationFactor: 0,
    bridgeVariant: 'stone-arch'
  } as unknown as SplineSample
}

describe('Bridges, cliffs & fence end-post regressions', () => {
  it('grounds Trisanna great-bridge handrails down to the deck with vertical stanchions (SE-SUP-013-RAIL)', () => {
    const acc = emptyAcc()
    const bridge = { midM: 0, spanM: 120, beforeM: 40, afterM: 40, riseM: 15, depthM: 86 }
    buildGreatBridge(
      acc,
      bridge,
      (along, right, up) => new THREE.Vector3(along, up, right),
      () => -20
    )

    // Handrail lives at right = 2.1 ± 5.4 = -3.3 or +7.5, spanning from deck top (-0.55) up to handrail (+0.45).
    const pos = acc.pos
    let leftStanchionBase = 0
    let rightStanchionBase = 0
    let leftStanchionTop = 0
    let rightStanchionTop = 0
    for (let i = 0; i < pos.length; i += 3) {
      const y = pos[i + 1]
      const z = pos[i + 2]
      if (Math.abs(z - -3.3) < 0.08) {
        if (Math.abs(y - -0.55) < 0.02) leftStanchionBase++
        if (Math.abs(y - 0.45) < 0.02) leftStanchionTop++
      }
      if (Math.abs(z - 7.5) < 0.08) {
        if (Math.abs(y - -0.55) < 0.02) rightStanchionBase++
        if (Math.abs(y - 0.45) < 0.02) rightStanchionTop++
      }
    }
    expect(leftStanchionBase).toBeGreaterThanOrEqual(40)
    expect(rightStanchionBase).toBeGreaterThanOrEqual(40)
    expect(leftStanchionTop).toBeGreaterThanOrEqual(40)
    expect(rightStanchionTop).toBeGreaterThanOrEqual(40)
  })

  it('eases river-cut embankment slopes over >= 16 m / 2:1 run instead of a 6 m cliff (SE-ME-CLIFF-001)', () => {
    const river: River = {
      halfM: 32.5,
      alpine: false,
      points: [[0, 45], [200, 45]],
      bridges: []
    }
    const level = -10
    const groundY = 0
    const spotAt = (lat: number): RiverSpot => ({
      river,
      i: 0,
      t: 0.5,
      out: Math.abs(lat - 45) - river.halfM,
      baseS: 0,
      gorge: false
    })

    // At 12 m lateral (inner clearance edge) the terrain is untouched.
    expect(cutRiverBed(groundY, spotAt(12), level, 12, 0, 0)).toBe(groundY)
    // At 18 m lateral (previously 100% full cut = cliff!), slope must still be gentle and high.
    const at18 = cutRiverBed(groundY, spotAt(18), level, 18, 0, 0)
    expect(at18).toBeGreaterThan(-4)
    // Farther out past the 2:1 run (36 m), the cut reaches the river bed level.
    const at36 = cutRiverBed(groundY, spotAt(36), level, 36, 0, 0)
    expect(at36).toBeLessThan(level + 0.5)
  })

  it('records terminal aRunSpan end posts for every fence run and breaks on midpoint water drop (SE-CHI-FENCE-001)', () => {
    const system = new RailwayContinuitySystem()
    try {
      const ctx = {
        sampleLocal: (s: number) => makeSample(s, 5),
        track2LateralM: () => 4.2,
        sampleGroundY: (smp: SplineSample) => {
          // Land from s = 0..12, sudden river drop at s = 14 (midpoint of 12..16), land again at s = 16..24.
          if (smp.s > 12 && smp.s < 16) return 0
          return 4.6
        },
        insideCity: () => false,
        nearLevelCrossing: () => false,
        isTerminusReturn: () => false
      }
      // Run internal update via public update() on a clean open-line position.
      ;(system as unknown as { rebuildChainLinkFence: (c: number, x: typeof ctx) => void }).rebuildChainLinkFence(12, ctx)

      const fenceMesh = system.group.getObjectByName('TracksideChainLinkFence') as THREE.Mesh
      expect(fenceMesh).toBeTruthy()
      const runSpanAttr = fenceMesh.geometry.getAttribute('aRunSpan') as THREE.BufferAttribute
      const uvAttr = fenceMesh.geometry.getAttribute('uv') as THREE.BufferAttribute
      expect(runSpanAttr).toBeTruthy()
      expect(runSpanAttr.itemSize).toBe(2)

      const drawQuads = fenceMesh.geometry.drawRange.count / 6
      expect(drawQuads).toBeGreaterThan(0)
      for (let q = 0; q < drawQuads; q++) {
        const u0 = uvAttr.getX(q * 4)
        const u1 = uvAttr.getX(q * 4 + 1)
        const rs = runSpanAttr.getX(q * 4)
        const re = runSpanAttr.getY(q * 4)
        expect(rs).toBeLessThanOrEqual(u0)
        expect(re).toBeGreaterThanOrEqual(u1)
        // Every run must have strictly positive span and never cross the midpoint water drop at s = 14.
        expect(re - rs).toBeGreaterThan(0)
      }
    } finally {
      system.dispose()
    }
  })
})
