import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { TrainConsist, CAR_COUNT } from '../train/TrainConsist'
import { CARRIAGE_PITCH_M } from '../train/CarriageBuilder'
import { StationMotion } from '../stations/StationMotion'
import { WorldSpline, computeTunnelFactor, computeViaductFactor, getSegmentLevelCrossingS } from '../world/WorldSpline'
import { GLOBAL_LOOP_LENGTH_M, getGlobalStationById, getStationStopS } from '../world/GlobalRailNetwork'
import {
  TERMINUS_CAR_PITCH_M,
  TERMINUS_CROSSOVER_START_M,
  TERMINUS_STUB_M,
  TERMINUS_TRACK_SPACING_M,
  canonicalCorridorS,
  isConsistReversedAtS,
  setConsistForwardForTest,
  terminusDepartureS,
  terminusFoldForStop
} from '../world/terminus'

const zurichIdx = getGlobalStationById('zurich-hb').index + 1

describe('terminus fold', () => {
  for (const lap of [0, 1]) {
    it(`retraces the platform track past the buffers and crosses to the other track (lap ${lap})`, () => {
      const stopS = lap * GLOBAL_LOOP_LENGTH_M + getStationStopS(zurichIdx)
      const f = terminusFoldForStop(zurichIdx, stopS)!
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

  it('maps the return range onto the inbound corridor and flips the consist once per stop', () => {
    const stopS = GLOBAL_LOOP_LENGTH_M + getStationStopS(zurichIdx)
    const f = terminusFoldForStop(zurichIdx, stopS)!
    expect(canonicalCorridorS(f.foldS + 100)).toBeCloseTo(f.foldS - 100, 6)
    expect(canonicalCorridorS(f.throatS + 10)).toBe(f.throatS + 10)
    expect(isConsistReversedAtS(stopS)).not.toBe(isConsistReversedAtS(terminusDepartureS(f)))
    expect(terminusDepartureS(f)).toBeLessThan(f.foldS + TERMINUS_CROSSOVER_START_M - 7)
  })

  it('bends the outbound line away from the inbound line beyond the junction', () => {
    const stopS = GLOBAL_LOOP_LENGTH_M + getStationStopS(zurichIdx)
    const f = terminusFoldForStop(zurichIdx, stopS)!
    const spline = new WorldSpline(f.foldS)
    let minSep = Infinity
    for (let d = 2000; d <= 12000; d += 100) {
      const p = spline.sampleWorldPosition(f.throatS + d)
      for (let e = 0; e <= 14000; e += 50) minSep = Math.min(minSep, p.distanceTo(spline.sampleWorldPosition(f.foldS - TERMINUS_STUB_M - e)))
    }
    expect(minSep).toBeGreaterThan(450)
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

  it('reverses at the buffers with every car and the passenger seat in place (under 1 cm)', () => {
    expect(TERMINUS_CAR_PITCH_M).toBe(CARRIAGE_PITCH_M)
    for (const lap of [0, 1]) {
      const motion = new StationMotion(0)
      motion.startAtStationDwell(lap * 190 + zurichIdx, 1)
      const stopS = motion.s
      const spline = new WorldSpline(stopS - 400)
      const consist = new TrainConsist(null)
      consist.update(spline, motion.s, opts(0))
      const reversedBefore = consist.reversed
      expect(reversedBefore).toBe(lap === 1)
      const before = Array.from({ length: CAR_COUNT }, (_, i) => consist.getCarWorldPose(i))
      const seatBefore = consist.getActiveCarriageWorldPose('lounge', 0)
      motion.departNow()
      expect(motion.phase).toBe('departing')
      const sAtReverse = terminusDepartureS(terminusFoldForStop(zurichIdx, stopS)!)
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
  })

  it('boards at Zürich HB and the next stations from the atlas and the entry screen, including right at the buffers', () => {
    const zurich = getGlobalStationById('zurich-hb')
    for (const lap of [0, 1]) {
      const stopS = lap * GLOBAL_LOOP_LENGTH_M + getStationStopS(zurichIdx)
      const fold = terminusFoldForStop(zurichIdx, stopS)!
      const dep = terminusDepartureS(fold)
      for (const saved of [stopS, stopS + 10, dep, dep + 20]) {
        const motion = new StationMotion(0)
        motion.resumeAtDistance(saved, 1)
        expect(motion.phase).toBe('dwelling')
        expect(motion.s).toBe(stopS)
        expect(motion.getCurrentStation()!.stationId).toBe('zurich-hb')
        motion.departNow()
        expect(motion.s).toBe(dep)
        for (let i = 0; i < 450; i++) motion.step(1 / 45)
        expect(motion.s).toBeGreaterThan(dep)
        expect(motion.getNextStation().stopS).toBe(stopS + getStationStopS(zurichIdx + 1) - getStationStopS(zurichIdx))
      }
      const cruising = new StationMotion(0)
      cruising.resumeAtDistance(dep + 200, 1)
      expect(cruising.phase).toBe('cruising')
      expect(cruising.getNextStation().stopS).toBe(stopS + getStationStopS(zurichIdx + 1) - getStationStopS(zurichIdx))
    }
    const atlas = new StationMotion(0)
    atlas.startFromStation(zurich.index)
    expect(atlas.s).toBe(getStationStopS(zurichIdx))
    expect(isConsistReversedAtS(atlas.s)).toBe(false)
    atlas.departNow()
    expect(isConsistReversedAtS(atlas.s)).toBe(true)
    for (const next of [zurich.index + 1, zurich.index + 2, zurich.index - 1]) {
      const m = new StationMotion(0)
      m.startFromStation(next)
      expect(m.phase).toBe('dwelling')
      expect(m.s).toBe(getStationStopS(next + 1))
      expect(isConsistReversedAtS(m.s)).toBe(next > zurich.index)
      m.departNow()
      for (let i = 0; i < 450; i++) m.step(1 / 45)
      expect(m.s).toBeGreaterThan(getStationStopS(next + 1))
    }
  })

  it('keeps viaducts, tunnels and level crossings out of the fold zone', () => {
    const stopS = getStationStopS(zurichIdx)
    const fold = terminusFoldForStop(zurichIdx, stopS)!
    const lo = stopS - 3000, hi = fold.junctionEndS
    for (let s = lo; s <= hi; s += 4) {
      expect(computeViaductFactor(s)).toBe(0)
      expect(computeTunnelFactor(s)).toBe(0)
    }
    for (const seg of [zurichIdx - 2, zurichIdx - 1]) {
      const cr = getSegmentLevelCrossingS(seg)
      if (cr !== null) expect(cr < lo || cr > hi).toBe(true)
    }
  })

  it('lets verification captures keep car 1 leading, so region baselines compare places', () => {
    const lap1Stop = GLOBAL_LOOP_LENGTH_M + getStationStopS(zurichIdx)
    expect(isConsistReversedAtS(lap1Stop)).toBe(true)
    setConsistForwardForTest(true)
    try {
      expect(isConsistReversedAtS(lap1Stop)).toBe(false)
      expect(isConsistReversedAtS(lap1Stop + 2000)).toBe(false)
    } finally {
      setConsistForwardForTest(false)
    }
  })

  it('stops the lead car nose short of the buffers, with the reversed tail short of the crossover', () => {
    for (const lap of [0, 1]) {
      const stopS = lap * GLOBAL_LOOP_LENGTH_M + getStationStopS(zurichIdx)
      const fold = terminusFoldForStop(zurichIdx, stopS)!
      expect(stopS + TERMINUS_CAR_PITCH_M + CARRIAGE_PITCH_M / 2 + 1).toBeLessThan(fold.foldS - 1.5)
      expect(fold.foldS - stopS + 16 * TERMINUS_CAR_PITCH_M + CARRIAGE_PITCH_M / 2).toBeLessThan(TERMINUS_CROSSOVER_START_M)
    }
  })
})

