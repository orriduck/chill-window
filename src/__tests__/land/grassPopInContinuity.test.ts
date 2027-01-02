import * as THREE from 'three/webgpu'
import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { WorldSpline } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { GroundCoverRing } from '../../world/GroundCoverRing'
import { setStationKitBuiltUpFor } from '../../world/stations/stationKits'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'

const DUMMY_BUILT_UP = {
  originX: 0,
  originZ: 0,
  fx: 0,
  fz: 1,
  lx: 1,
  lz: 0,
  tileM: 100,
  cover: new Map<number, number>(),
  green: [],
  houses: { near: () => false } as never,
  yardAt: () => false
}

afterEach(() => {
  setStationKitBuiltUpFor('far-away@500000', null)
})

describe('continuous grass pop-in prevention', () => {
  it('keeps GroundCoverRing visible and avoids rebuilds on distant station kit loads', () => {
    const startS = getStationStopS(getStationIndexById('sargans')) + 5_000
    const spline = new WorldSpline(startS)
    const surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(startS)
    const focus = spline.sampleLocal(startS).pos
    const gc = new GroundCoverRing(spline, null, surface)

    gc.rebuildAround(startS, focus)
    const baseline = gc.getInstanceCount()
    expect(baseline).toBeGreaterThan(0)
    expect(gc.pending).toBe(false)

    // Distant station kit (>400 km away): must not wipe or re-queue any steps
    setStationKitBuiltUpFor('far-away@500000', DUMMY_BUILT_UP)
    gc.update(startS, 1, 0, focus)
    expect(gc.pending).toBe(false)
    expect(gc.getInstanceCount()).toBe(baseline)

    gc.dispose()
  })

  it('replaces nearby invalidated GroundCoverRing steps in-place without dropping to zero', () => {
    const startS = getStationStopS(getStationIndexById('sargans')) + 5_000
    const spline = new WorldSpline(startS)
    const surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(startS)
    const focus = spline.sampleLocal(startS).pos
    const gc = new GroundCoverRing(spline, null, surface)

    gc.rebuildAround(startS, focus)
    const baseline = gc.getInstanceCount()
    expect(baseline).toBeGreaterThan(0)

    // Simulate a nearby built-up update at startS + 100 m
    setStationKitBuiltUpFor(`sargans-near@${Math.round(startS + 100)}`, DUMMY_BUILT_UP)
    gc.update(startS, 1, 0, focus)

    // Must NOT wipe visible steps to 0 while rebuilding within the frame budget
    expect(gc.getInstanceCount()).toBeGreaterThan(0)
    expect(gc.pending).toBe(true)

    // Each frame builds for 3 ms at most. Ten seconds of frames finish the work on a slow machine too.
    let guard = 0
    while (gc.pending && guard < 600) {
      gc.update(startS, 1 + guard * 0.02, 0, focus)
      expect(gc.getInstanceCount()).toBeGreaterThan(0)
      guard++
    }
    expect(gc.pending).toBe(false)

    gc.dispose()
    setStationKitBuiltUpFor(`sargans-near@${Math.round(startS + 100)}`, null)
  })

  it('arms smooth admission fade-in on ordinary BladeGrassField buffer swaps', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/world/BladeGrassField.ts'), 'utf8')
    // Must refresh lastView immediately before swapTo on normal recenters
    expect(src).toMatch(/this\.lastView\.multiplyMatrices\(this\.ctx\.camera\.projectionMatrix,\s*this\.ctx\.camera\.matrixWorldInverse\)\s*this\.swapTo\(this\.job\)/)
    // Ordinary recenter swap must not require pendingAdmission to trigger admission fade
    const swapIdx = src.indexOf('private swapTo(job: FieldJob)')
    expect(swapIdx).toBeGreaterThan(-1)
    const swapBody = src.slice(swapIdx, swapIdx + 1400)
    expect(swapBody).not.toContain('if (this.pendingAdmission && a &&')
    expect(swapBody).toContain('if (a && td?.heightTexture && prior?.heightTexture &&')
    // Must keep THREE import used and valid
    expect(new THREE.Vector3().length()).toBe(0)
  })
})
