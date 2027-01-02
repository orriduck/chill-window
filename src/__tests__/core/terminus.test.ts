import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { TrainConsist, CAR_COUNT } from '../../train/TrainConsist'
import { CARRIAGE_PITCH_M } from '../../train/CarriageBuilder'
import { StationMotion } from '../../stations/StationMotion'
import { WorldSpline, computeTunnelFactor, computeViaductFactor, isCityCover, getSegmentLevelCrossingS } from '../../world/WorldSpline'
import { isStationOpen } from '../../world/openStations'
import { GLOBAL_LOOP_LENGTH_M, GLOBAL_STATIONS, GLOBAL_STATION_COUNT, getGlobalStationById, getStationStopS } from '../../world/GlobalRailNetwork'
import {
  TERMINUS_CAR_PITCH_M,
  TERMINUS_CROSSOVER_START_M,
  TERMINUS_STUB_M,
  TERMINUS_TRACK_SPACING_M,
  canonicalCorridorS,
  isConsistReversedAtS,
  setStationReversalOverrideForTest,
  terminusDepartureS,
  terminusFoldForStop
} from '../../world/terminus'

const zurich = getGlobalStationById('zurich-hb')
const sargans = getGlobalStationById('sargans')
const budapest = getGlobalStationById('budapest-keleti')
const szeged = getGlobalStationById('szeged')
const baku = getGlobalStationById('baku-central')
const beyneu = getGlobalStationById('beyneu')
const innsbruck = getGlobalStationById('innsbruck-hbf')
const synthThrough = getGlobalStationById('sens')
const zurichIdx = zurich.index + 1
const sargansIdx = sargans.index + 1
const budapestIdx = budapest.index + 1
const szegedIdx = szeged.index + 1
const bakuIdx = baku.index + 1
const beyneuIdx = beyneu.index + 1
const innsbruckIdx = innsbruck.index + 1
const synthThroughIdx = synthThrough.index + 1

afterEach(() => {
  setStationReversalOverrideForTest()
})

describe('reversal modes (terminus & through-reverse)', () => {
  for (const [label, idx, synthetic] of [
    ['zurich-hb (terminus)', zurichIdx, false],
    ['synthetic through-reverse', synthThroughIdx, true],
    ['budapest-keleti (west-end terminus)', budapestIdx, false]
  ] as const) {
    for (const lap of [0, 1]) {
      it(`${label}: retraces the platform track past the fold and crosses to the other track (lap ${lap})`, () => {
        if (synthetic) setStationReversalOverrideForTest(idx, 'through-reverse')
        const stopS = lap * GLOBAL_LOOP_LENGTH_M + getStationStopS(idx)
        const f = terminusFoldForStop(idx, stopS)!
        for (const anchor of [stopS - 3000, f.foldS + 200, f.throatS + 2500]) {
          const spline = new WorldSpline(anchor)
          for (let d = 2; d < TERMINUS_CROSSOVER_START_M; d += 7) {
            const a = spline.sampleWorldPosition(f.foldS - d)
            const b = spline.sampleWorldPosition(f.foldS + d)
            expect(a.distanceTo(b)).toBeLessThan(0.01)
          }
          const inThroat = spline.sampleLocal(f.foldS - TERMINUS_STUB_M)
          const outThroat = spline.sampleWorldPosition(f.throatS)
          const lateral = outThroat.clone().sub(inThroat.worldPos).dot(inThroat.flatRight)
          expect(Math.abs(lateral - TERMINUS_TRACK_SPACING_M)).toBeLessThan(0.15)
          const t1 = spline.sampleLocal(f.foldS - 50).tangent
          const t2 = spline.sampleLocal(f.foldS + 50).tangent
          expect(t1.dot(t2)).toBeLessThan(-0.999)
        }
      })
    }
  }

  it('maps the return range onto the inbound corridor and flips the consist once per reversal stop', () => {
    setStationReversalOverrideForTest(synthThroughIdx, 'through-reverse')
    for (const idx of [zurichIdx, budapestIdx, synthThroughIdx]) {
      const stopS = GLOBAL_LOOP_LENGTH_M + getStationStopS(idx)
      const f = terminusFoldForStop(idx, stopS)!
      expect(canonicalCorridorS(f.foldS + 100)).toBeCloseTo(f.foldS - 100, 6)
      expect(canonicalCorridorS(f.throatS + 10)).toBe(f.throatS + 10)
      expect(isConsistReversedAtS(stopS)).not.toBe(isConsistReversedAtS(terminusDepartureS(f)))
      expect(terminusDepartureS(f)).toBeLessThan(f.foldS + TERMINUS_CROSSOVER_START_M - 7)
    }
  })

  const opts = (dt: number) => ({
    dt,
    elapsed: 2,
    speedMs: 0,
    accelerationMs2: 0,
    daylightFactor: 0.85,
    weather: 'clear' as const,
    skyHorizon: new THREE.Color('#c2dcf0'),
    cameraMode: 'window' as const,
    cameraWorldPos: new THREE.Vector3(),
    activeCarriage: 'lounge' as const,
    cabinLampsOn: true,
    stoveLit: true,
    curtainsClosed: false
  })

  it('reverses at zurich-hb, budapest-keleti, szeged, baku-central, and beyneu with every car and the passenger seat in place (under 1 cm)', () => {
    expect(TERMINUS_CAR_PITCH_M).toBe(CARRIAGE_PITCH_M)
    // Lap 0: Zürich #1 (F->T), Budapest-Keleti #8 (T->F), Szeged #9 (F->T), Baku Central #28 (T->F), Beyneu #30 (F->T).
    // Schefferville is the seventh reversal. A full lap flips the leading end
    // on the global route, while the Zürich shuttle starts afresh each lap.
    const flipsPerLap = GLOBAL_STATIONS.filter(st => st.reversal).length % 2
    for (const lap of [0, 1]) {
      for (const [idx, expectedBefore] of [
        [zurichIdx, false],
        [budapestIdx, true],
        [szegedIdx, false],
        [bakuIdx, true],
        [beyneuIdx, false]
      ] as const) {
        const motion = new StationMotion(0)
        motion.startAtStationDwell(lap * GLOBAL_STATION_COUNT + idx, 1)
        const stopS = motion.s
        const spline = new WorldSpline(stopS - 400)
        const consist = new TrainConsist(null)
        consist.update(spline, motion.s, opts(0))
        const reversedBefore = consist.reversed
        const priorLapFlip = !isStationOpen(idx - 1) && lap * flipsPerLap === 1
        expect(reversedBefore).toBe(expectedBefore !== priorLapFlip)
        const before = Array.from({ length: CAR_COUNT }, (_, i) => consist.getCarWorldPose(i))
        const seatBefore = consist.getActiveCarriageWorldPose('lounge', 0)
        motion.departNow()
        expect(motion.phase).toBe('departing')
        const sAtReverse = terminusDepartureS(terminusFoldForStop(idx, stopS)!)
        expect(motion.s).toBe(sAtReverse)
        consist.update(spline, sAtReverse, opts(0))
        expect(consist.reversed).toBe(!reversedBefore)
        for (let i = 0; i < CAR_COUNT; i++) {
          const after = consist.getCarWorldPose(i)
          expect(after.position.distanceTo(before[i].position)).toBeLessThan(0.01)
          expect(Math.abs(after.quaternion.angleTo(before[i].quaternion))).toBeLessThan(1e-3)
        }
        const seatAfter = consist.getActiveCarriageWorldPose('lounge', 0)
        expect(seatAfter.eye.distanceTo(seatBefore.eye)).toBeLessThan(0.01)
        expect(seatAfter.look.distanceTo(seatBefore.look)).toBeLessThan(0.01)
      }
    }
  })

  it('boards at Zürich HB, Sargans (forward through), and nearby termini from the atlas and entry screen', () => {
    for (const st of [zurich, budapest, szeged, baku]) {
      const idx = st.index + 1
      for (const lap of [0, 1]) {
        const stopS = lap * GLOBAL_LOOP_LENGTH_M + getStationStopS(idx)
        const fold = terminusFoldForStop(idx, stopS)!
        const dep = terminusDepartureS(fold)
        for (const saved of [stopS, stopS + 10, dep, dep + 20]) {
          const motion = new StationMotion(0)
          motion.resumeAtDistance(saved, 1)
          expect(motion.phase).toBe('dwelling')
          expect(motion.s).toBe(stopS)
          expect(motion.getCurrentStation()!.stationId).toBe(st.id)
          motion.departNow()
          expect(motion.s).toBe(dep)
          for (let i = 0; i < 450; i++) motion.step(1 / 45)
          expect(motion.s).toBeGreaterThan(dep)
          expect(motion.getNextStation().stopS).toBe(stopS + getStationStopS(idx + 1) - getStationStopS(idx))
        }
        const cruising = new StationMotion(0)
        cruising.resumeAtDistance(dep + 200, 1)
        expect(cruising.phase).toBe('cruising')
        expect(cruising.getNextStation().stopS).toBe(stopS + getStationStopS(idx + 1) - getStationStopS(idx))
      }
    }
    const atlasZ = new StationMotion(0)
    atlasZ.startFromStation(zurich.index)
    expect(atlasZ.s).toBe(getStationStopS(zurichIdx))
    expect(isConsistReversedAtS(atlasZ.s)).toBe(false)
    atlasZ.departNow()
    expect(isConsistReversedAtS(atlasZ.s)).toBe(true)

    // Sargans is a forward through-run (no reversal): consist stays reversed from Zürich HB through Innsbruck Hbf
    const atlasS = new StationMotion(0)
    atlasS.startFromStation(sargans.index)
    expect(atlasS.s).toBe(getStationStopS(sargansIdx))
    expect(isConsistReversedAtS(atlasS.s)).toBe(true)
    atlasS.departNow()
    expect(isConsistReversedAtS(atlasS.s)).toBe(true)

    const atlasB = new StationMotion(0)
    atlasB.startFromStation(budapest.index)
    expect(atlasB.s).toBe(getStationStopS(budapestIdx))
    expect(isConsistReversedAtS(atlasB.s)).toBe(true)
    atlasB.departNow()
    expect(isConsistReversedAtS(atlasB.s)).toBe(false)

    const atlasI = new StationMotion(0)
    atlasI.startFromStation(innsbruck.index)
    expect(atlasI.s).toBe(getStationStopS(innsbruckIdx))
    expect(isConsistReversedAtS(atlasI.s)).toBe(true)
    atlasI.departNow()
    for (let i = 0; i < 450; i++) atlasI.step(1 / 45)
    expect(atlasI.s).toBeGreaterThan(getStationStopS(innsbruckIdx))
  })

  it('keeps viaducts, tunnels and level crossings out of all fold zones', () => {
    for (const idx of [zurichIdx, budapestIdx, szegedIdx, bakuIdx, beyneuIdx]) {
      const stopS = getStationStopS(idx)
      const fold = terminusFoldForStop(idx, stopS)!
      const lo = stopS - 3000, hi = fold.junctionEndS
      for (let s = lo; s <= hi; s += 4) {
        expect(computeViaductFactor(s)).toBe(0)
        if (!isCityCover(s)) expect(computeTunnelFactor(s)).toBe(0)
      }
      for (const seg of [idx - 2, idx - 1]) {
        const cr = getSegmentLevelCrossingS(seg)
        if (cr !== null) expect(cr < lo || cr > hi).toBe(true)
      }
    }
    setStationReversalOverrideForTest(synthThroughIdx, 'through-reverse')
    const tStop = getStationStopS(synthThroughIdx)
    const tFold = terminusFoldForStop(synthThroughIdx, tStop)!
    for (let s = tStop - 3000; s <= tFold.junctionEndS; s += 4) {
      expect(computeViaductFactor(s)).toBe(0)
      expect(computeTunnelFactor(s)).toBe(0)
    }
  })

  it('stops the lead car nose short of the fold, with the reversed tail short of the crossover', () => {
    setStationReversalOverrideForTest(synthThroughIdx, 'through-reverse')
    for (const idx of [zurichIdx, budapestIdx, synthThroughIdx]) {
      for (const lap of [0, 1]) {
        const stopS = lap * GLOBAL_LOOP_LENGTH_M + getStationStopS(idx)
        const fold = terminusFoldForStop(idx, stopS)!
        expect(stopS + TERMINUS_CAR_PITCH_M + CARRIAGE_PITCH_M / 2 + 1).toBeLessThan(fold.foldS - 1.5)
        expect(fold.foldS - stopS + 16 * TERMINUS_CAR_PITCH_M + CARRIAGE_PITCH_M / 2).toBeLessThan(TERMINUS_CROSSOVER_START_M)
      }
    }
  })
})

