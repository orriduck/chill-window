import { describe, expect, it } from 'vitest'
import { computeTrainSoundMixInto, createEmptyMix, type TrainAudioMotion } from '../../audio/Soundscape'
import { trackBed } from '../../audio/railAcoustics'
import { PLAYER_TRAINS } from '../../rolling-stock/playerFleet'
import { GLOBAL_STATIONS } from '../../world/GlobalRailNetwork'

const mix = (params: Partial<TrainAudioMotion>) => computeTrainSoundMixInto({
  speedRatio: 0.36, speedKmh: 72, acceleration: 0.4, tractionEffort: 0.7, weather: 'clear', cameraMode: 'window', ...params
}, createEmptyMix())

describe('the train and the line', () => {
  it('changes bed at the Arlberg portals and on Jinghu, independently of speed or train', () => {
    const trunk = (id: string) => GLOBAL_STATIONS.find(s => s.id === id)!.trunkName
    expect([80347, 80348, 90995, 90996].map(m => trackBed('Austria', trunk('innsbruck-hbf'), m)))
      .toEqual(['ballasted', 'slab', 'slab', 'ballasted'])
    expect(trackBed('China', trunk('suzhou-north'))).toBe('slab')
    expect(trackBed('USA', trunk('boston-south'))).toBe('ballasted')
    expect(trackBed('Canada', trunk('quebec-city'))).toBe('ballasted')
  })

  it('removes periodic impacts and shifts energy up on slab, with closer impacts on the branch', () => {
    const ballast = mix({ trackBed: 'ballasted', country: 'USA' })
    const slab = mix({ trackBed: 'slab', neutralSection: true })
    expect(slab.railGain).toBe(0)
    expect(slab.railSingFreqHz).toBeGreaterThan(ballast.railSingFreqHz)
    expect(slab.railBodyGain).toBeLessThan(ballast.railBodyGain)
    expect(ballast.railGain).toBeGreaterThan(0)
    expect(mix({ branch: true }).railInterval).toBeLessThan(ballast.railInterval)
    expect(mix({ country: 'USA', speedKmh: 144 }).railInterval).toBeCloseTo(ballast.railInterval / 2)
  })

  it('gives each selectable drive a different sweep in both directions', () => {
    const pulls = new Set<number>(), brakes = new Set<number>()
    for (const { id: train } of PLAYER_TRAINS) {
      const pull = mix({ train }), brake = mix({ train, tractionEffort: -0.5, acceleration: -0.5 })
      expect(pull.tractionHz).toBeGreaterThan(mix({ train, speedKmh: 24 }).tractionHz)
      expect(brake.brakeHz).toBeGreaterThan(mix({ train, speedKmh: 24, tractionEffort: -0.5 }).brakeHz)
      expect(pull.tractionGain).toBeGreaterThan(0)
      expect(brake.brakeInverterGain).toBeGreaterThan(0)
      pulls.add(pull.tractionHz)
      brakes.add(brake.brakeHz)
    }
    expect(pulls.size).toBe(PLAYER_TRAINS.length)
    expect(brakes.size).toBe(PLAYER_TRAINS.length)
  })

  it('honours effort over net acceleration and fades regen at rest', () => {
    const coast = mix({ isCoasting: true, acceleration: -0.4 })
    expect(coast.tractionGain + coast.brakeInverterGain).toBe(0)
    expect(mix({ stationPhase: 'braking', tractionEffort: 0.1, acceleration: -0.2 }).brakeInverterGain).toBe(0)
    expect(mix({ stationPhase: 'braking', tractionEffort: 0, acceleration: -0.5 }).brakeInverterGain).toBeGreaterThan(0)
    expect(mix({ speedKmh: 0, tractionEffort: -1 }).brakeInverterGain).toBe(0)
  })

  it('softens airflow during dwell, with the doors open and outside', () => {
    const stopped = { stationPhase: 'dwelling', speedKmh: 0 } as const
    expect(mix(stopped).hvacGain).toBeLessThan(mix({ speedKmh: 0 }).hvacGain)
    expect(mix({ ...stopped, doorOpenProgress: 1 }).hvacGain).toBeLessThan(mix(stopped).hvacGain)
    expect(mix({ ...stopped, cameraMode: 'exterior' }).hvacGain).toBeLessThan(mix(stopped).hvacGain)
  })
})
