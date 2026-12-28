import { describe, expect, it } from 'vitest'
import { computeTrainSoundMixInto, createEmptyMix, type TrainAudioMotion } from '../../audio/Soundscape'
import { trackBed } from '../../audio/railAcoustics'
import { audioTrainId } from '../../rolling-stock/TrainModelSpec'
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

  it('keeps every pair of trains audibly separated during both launch and braking', () => {
    // Allow pitch drops as the pulse count falls. Require at least three
    // semitones of separation somewhere in the first 80 km/h for each pair.
    for (const tractionEffort of [0.7, -0.5]) {
      const sweeps = PLAYER_TRAINS.map(({ id }) =>
        [10, 20, 30, 40, 50, 60, 70, 80].map(speedKmh => {
          const sound = mix({ train: audioTrainId(id), speedKmh, tractionEffort })
          expect(sound.tractionGain + sound.brakeInverterGain).toBeGreaterThan(0)
          return tractionEffort > 0 ? sound.tractionHz : sound.brakeHz
        }))
      sweeps.forEach((a, i) => {
        for (const b of sweeps.slice(i + 1)) {
          expect(Math.max(...a.map((hz, j) => 12 * Math.abs(Math.log2(hz / b[j]))))).toBeGreaterThan(3)
        }
      })
    }
  })

  it('steps down the Acela inverter while its gear keeps rising, with a later change on the return sweep', () => {
    const at = (speedKmh: number) => mix({ train: 'amtrak-acela', speedKmh })
    expect(at(43).tractionHz).toBeLessThan(at(42).tractionHz * 0.75)
    expect(at(43).gearHz / at(42).gearHz).toBeCloseTo(43 / 42)
    expect(at(37).brakeHz).toBeGreaterThan(at(38).brakeHz * 1.3)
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
