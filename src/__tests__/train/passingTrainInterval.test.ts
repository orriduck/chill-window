import { describe, expect, it, vi } from 'vitest'
import { BoxGeometry, MeshBasicMaterial, Vector3 } from 'three/webgpu'
import { PassingTrainSystem } from '../../train/PassingTrainSystem'
import { TrainExteriors } from '../../train/TrainExteriors'
import type { WorldSpline } from '../../world/WorldSpline'
import { TRAIN_MODEL_LIST } from '../../rolling-stock/TrainModelRegistry'
import { BOOT_MODEL_KEYS, type AssetRegistry } from '../../core/Assets'

// A clear, straight stretch of open mainline with ready exterior parts.
vi.mock('../../world/WorldSpline', () => ({
  distanceToNearestStation: () => 2000,
  evaluateTrack2LateralOffset: () => 4.2
}))
vi.mock('../../world/terminus', () => ({ terminusFoldNear: () => null }))

describe('oncoming train frequency', () => {
  it('waits 28–32 cruise minutes at startup, after resets and between encounters, averaging about 30', () => {
    const geometry = new BoxGeometry(1, 1, 1)
    const material = new MeshBasicMaterial()
    const parts = [{ geometry, material, receiveShadow: false }]
    const exterior = { lead: parts, coach: parts, rear: parts, collectors: [] }
    let exteriorReady = true
    const system = new PassingTrainSystem({
      get: () => exterior,
      prepare: () => exteriorReady ? exterior : null
    } as unknown as TrainExteriors)
    const spline = {
      heading: 1,
      bostonDeparture: false,
      sampleLocal: (s: number) => ({
        pos: new Vector3(0, 0, s),
        flatRight: new Vector3(1, 0, 0),
        up: new Vector3(0, 1, 0)
      })
    } as unknown as WorldSpline
    const update = (seconds: number) => system.update(spline, 0, seconds, 40, 'cruising')
    const intervals: number[] = []
    const models = new Set<string>()
    try {
      for (let encounter = 0; encounter < 20; encounter++) {
        // Exercise the ordinary reset used after warmup and on route changes as well as respawns.
        if (encounter === 1) {
          exteriorReady = false
          update(3600)
          expect(system.getSnapshot().active).toBe(false)
          exteriorReady = true
          system.reset()
        }
        let seconds = 0
        while (!system.getSnapshot().active && seconds <= 1920) {
          update(1)
          seconds++
        }
        expect(seconds).toBeGreaterThanOrEqual(1680)
        expect(seconds).toBeLessThanOrEqual(1920)
        expect(system.getSnapshot().active).toBe(true)
        expect(system.encounterFor(0, 0).active).toBe(true)
        models.add(system.getSnapshot().modelId)
        intervals.push(seconds)
        update(60) // Let the actual train clear; the next cooldown starts on despawn.
        expect(system.getSnapshot().active).toBe(false)
        expect(system.encounterFor(0, 0).active).toBe(false)
      }
      const mean = intervals.reduce((sum, seconds) => sum + seconds, 0) / intervals.length
      expect(Math.abs(mean - 1800)).toBeLessThan(60)
      expect(new Set(intervals).size).toBeGreaterThan(10)
      // Staying on the same stretch still meets every model, including foreign fleets.
      expect(models).toEqual(new Set(TRAIN_MODEL_LIST.map(spec => spec.id)))

      system.reset(Infinity) // The existing debug disable still suppresses automatic encounters.
      update(3600)
      expect(system.getSnapshot().active).toBe(false)
    } finally {
      system.dispose()
      geometry.dispose()
      material.dispose()
    }
  })

  it('requests only the selected foreign exterior on demand, keeping its GLBs out of shared boot', async () => {
    const loadModels = vi.fn(async () => false)
    const exteriors = new TrainExteriors({} as ConstructorParameters<typeof TrainExteriors>[0], {
      hasModels: () => false,
      loadModels
    } as unknown as AssetRegistry)
    const foreign = TRAIN_MODEL_LIST.find(spec => spec.country === 'China')!
    try {
      expect(loadModels).not.toHaveBeenCalled()
      expect(BOOT_MODEL_KEYS).not.toContain(foreign.assetPack.locomotiveModel)
      expect(BOOT_MODEL_KEYS).not.toContain(foreign.assetPack.saloonModel)
      expect(exteriors.prepare(foreign)).toBeNull()
      expect(exteriors.prepare(foreign)).toBeNull()
      expect(loadModels).toHaveBeenCalledExactlyOnceWith([
        foreign.assetPack.locomotiveModel, foreign.assetPack.saloonModel, 'coach-lounge'
      ])
      await Promise.resolve()
    } finally {
      exteriors.dispose()
    }
  })
})
