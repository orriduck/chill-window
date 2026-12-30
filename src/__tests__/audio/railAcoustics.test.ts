import { describe, expect, it } from 'vitest'
import { computeTrainSoundMixInto, createEmptyMix, type TrainAudioMotion } from '../../audio/Soundscape'
import { DRIVES, trackBed } from '../../audio/railAcoustics'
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
      const sweeps = PLAYER_TRAINS.map(({ id: train }) =>
        [10, 20, 30, 40, 50, 60, 70, 80].map(speedKmh => {
          const sound = mix({ train, speedKmh, tractionEffort })
          expect(sound.tractionGain + sound.brakeInverterGain).toBeGreaterThan(0)
          expect(sound.tractionMotorHz).toBeGreaterThanOrEqual(52)
          expect(sound.brakeMotorHz).toBeGreaterThanOrEqual(52)
          return tractionEffort > 0 ? sound.tractionHz : sound.brakeHz
        }))
      sweeps.forEach((a, i) => {
        for (const b of sweeps.slice(i + 1)) {
          expect(Math.max(...a.map((hz, j) => 12 * Math.abs(Math.log2(hz / b[j]))))).toBeGreaterThan(3)
        }
      })
    }
  })

  it('distinguishes distributed underfloor EMUs from power-concentrated trainsets inside and outside', () => {
    const distributed = PLAYER_TRAINS.map(t => t.id).filter(id => DRIVES[id].distributed)
    const concentrated = PLAYER_TRAINS.map(t => t.id).filter(id => !DRIVES[id].distributed)
    expect(distributed.sort()).toEqual(['crh2e-longitudinal', 'jr285-sunrise', 'sbb-giruno-rabe501'])
    expect(concentrated).toHaveLength(5)

    for (const d of distributed) {
      const dIn = mix({ train: d, cameraMode: 'window' })
      for (const c of concentrated) {
        const cIn = mix({ train: c, cameraMode: 'window' })
        const cOut = mix({ train: c, cameraMode: 'exterior' })
        expect(dIn.tractionGain).toBeGreaterThan(cIn.tractionGain)
        expect(dIn.gearShare).toBeGreaterThan(cIn.gearShare * 3)
        expect(dIn.tractionFilterHz).toBeGreaterThan(cIn.tractionFilterHz)
        expect(cOut.coolingBlowerGain).toBeGreaterThan(mix({ train: d, cameraMode: 'exterior' }).coolingBlowerGain * 2)
      }
    }
  })

  it('steps down the Acela inverter while its gear keeps rising, with a later change on the return sweep', () => {
    const at = (speedKmh: number) => mix({ train: 'amtrak-acela', speedKmh })
    expect(at(53).tractionHz).toBeLessThan(at(52).tractionHz * 0.75)
    expect(at(53).gearHz / at(52).gearHz).toBeCloseTo(53 / 52)
    expect(at(46).brakeHz).toBeGreaterThan(at(47).brakeHz * 1.3)
  })

  it('honours effort over net acceleration and fades regen at rest', () => {
    const coast = mix({ isCoasting: true, acceleration: -0.4 })
    expect(coast.tractionGain + coast.brakeInverterGain).toBe(0)
    expect(mix({ stationPhase: 'braking', tractionEffort: 0.1, acceleration: -0.2 }).brakeInverterGain).toBe(0)
    expect(mix({ stationPhase: 'braking', tractionEffort: 0, acceleration: -0.5 }).brakeInverterGain).toBeGreaterThan(0)
    expect(mix({ speedKmh: 0, tractionEffort: -1 }).brakeInverterGain).toBe(0)
  })

  it('tunes HVAC, auxiliary frequencies and tunnel bore resonance per train and cuts power in neutral sections', () => {
    const stopped = { stationPhase: 'dwelling', speedKmh: 0 } as const
    expect(mix(stopped).hvacGain).toBeLessThan(mix({ speedKmh: 0 }).hvacGain)
    expect(mix({ ...stopped, doorOpenProgress: 1 }).hvacGain).toBeLessThan(mix(stopped).hvacGain)
    expect(mix({ ...stopped, cameraMode: 'exterior' }).hvacGain).toBeLessThan(mix(stopped).hvacGain)

    // Night sleepers run quieter cabin diffusers than older power-car express stock
    expect(mix({ train: 'jr285-sunrise' }).hvacGain).toBeLessThan(mix({ train: 'amtrak-acela' }).hvacGain)
    expect(mix({ train: 'crh2e-longitudinal' }).hvacGain).toBeLessThan(mix({ train: 'cr220j-fuxing' }).hvacGain)
    expect(mix({ train: 'sbb-giruno-rabe501' }).auxFundamentalHz).toBeCloseTo(66.8)
    expect(mix({ train: 'amtrak-acela' }).auxFundamentalHz).toBe(60)
    expect(mix({ train: 'sncf-tgv-m' }).auxFundamentalHz).toBe(50)

    // Neutral section cuts all powered traction, HVAC, auxiliary hum and cooling blowers
    const neutral = mix({ train: 'amtrak-acela', neutralSection: true })
    expect(neutral.tractionGain + neutral.brakeInverterGain + neutral.hvacGain + neutral.compressorHumGain + neutral.coolingBlowerGain).toBe(0)

    // Subsea bore attenuates external wind further than a mountain tunnel (echo comes from AcousticSpaces IR)
    const mountain = mix({ tunnelFactor: 1, tunnelStyle: 'mountain' })
    const subsea = mix({ tunnelFactor: 1, tunnelStyle: 'subsea' })
    expect(subsea.windGain).toBeLessThan(mountain.windGain)
  })
})
