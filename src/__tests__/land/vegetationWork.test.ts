import * as THREE from 'three/webgpu'
import { expect, it, vi } from 'vitest'
import { ForestLodSystem } from '../../world/ForestLodSystem'
import { GroundCoverRing } from '../../world/GroundCoverRing'
import { WorldSpline } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { finishSteps } from '../../core/slicedWork'
import { setStationKitBuiltUpFor } from '../../world/stations/stationKits'

it('keeps route-scoped forest work resumable and restores the active route between slices', () => {
  let leg = 'west'
  const route = { leg, nearFork: () => false, onLeg: (target: string, run: () => unknown) => {
    const prior = leg; leg = target
    try { return run() } finally { leg = prior }
  } }
  const forest = Object.create(ForestLodSystem.prototype)
  forest.spline = { portland: route }
  const observed: string[] = []
  forest.plantSlice = function* () { observed.push(leg); yield; observed.push(leg); yield; return ['tree-output'] }
  const work = forest.buildSlice(1e7 + 1)
  expect(work.next().done).toBe(false)
  expect(observed).toEqual(['north'])
  expect(leg).toBe('west')
  expect(finishSteps(work)).toEqual(['tree-output'])
  expect(observed).toEqual(['north', 'north'])
  expect(leg).toBe('west')
})

it('keeps mounted cover while budgeted replacements converge to the exact synchronous instance matrices', () => {
  const s = getStationStopS(getStationIndexById('sargans')) + 5000
  const spline = new WorldSpline(s), surface = new UnifiedWorldSurface(spline)
  surface.ensureCacheAround(s)
  const focus = spline.sampleLocal(s).pos
  const cover = new GroundCoverRing(spline, null, surface)
  const snapshot = () => { const out: number[][] = []; cover.group.traverse(o => {
    if (o instanceof THREE.InstancedMesh) out.push([o.count, ...o.instanceMatrix.array.slice(0, o.count * 16)])
  }); return out }
  const key = `sargans-budget@${Math.round(s)}`
  try {
    cover.rebuildAround(s, focus)
    const expected = snapshot()
    setStationKitBuiltUpFor(key, { originX: 0, originZ: 0, fx: 0, fz: 1, lx: 1, lz: 0,
      tileM: 100, cover: new Map(), green: [], houses: { near: () => false }, yardAt: () => false } as never)
    let now = 0
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now += .25)
    cover.update(s, 1, 0, focus)
    expect(cover.pending).toBe(true)
    expect(cover.getInstanceCount()).toBeGreaterThan(0)
    for (let i = 0; i < 1000 && cover.pending; i++) cover.update(s, 1, 0, focus)
    clock.mockRestore()
    expect(cover.pending).toBe(false)
    expect(snapshot()).toEqual(expected)
  } finally { vi.restoreAllMocks(); setStationKitBuiltUpFor(key, null); cover.dispose() }
}, 30000)
