import { afterEach, describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { TrainConsist, CAR_COUNT } from '../train/TrainConsist'
import { CARRIAGE_PITCH_M } from '../train/CarriageBuilder'
import { StationManager } from '../stations/StationBuilder'
import { StationMotion } from '../stations/StationMotion'
import { WorldSpline, computeTunnelFactor, computeViaductFactor, isCityCover, getSegmentLevelCrossingS } from '../world/WorldSpline'
import { GLOBAL_LOOP_LENGTH_M, getGlobalStationById, getStationStopS } from '../world/GlobalRailNetwork'
import { stationExclusion } from '../world/stations/StationSurroundings'
import {
  TERMINUS_BUFFER_AHEAD_M,
  TERMINUS_CAR_PITCH_M,
  TERMINUS_CROSSOVER_START_M,
  TERMINUS_STUB_M,
  TERMINUS_TRACK_SPACING_M,
  canonicalCorridorS,
  isConsistReversedAtS,
  isReversalStationIndex,
  isTerminusStationIndex,
  reversalFoldAlong,
  setConsistForwardForTest,
  setStationReversalOverrideForTest,
  stationReversalMode,
  terminusDepartureS,
  terminusEndAlong,
  terminusFoldForStop,
  terminusHasBuffers
} from '../world/terminus'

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
  it('classifies zurich-hb, budapest-keleti, and szeged as dead-end termini, sargans as forward through-run, and supports synthetic through-reverse', () => {
    expect(zurich.reversal).toBe('terminus')
    expect(zurich.isTerminus).toBe(true)
    expect(stationReversalMode(zurichIdx)).toBe('terminus')
    expect(isTerminusStationIndex(zurichIdx)).toBe(true)
    expect(isReversalStationIndex(zurichIdx)).toBe(true)

    expect(budapest.reversal).toBe('terminus')
    expect(budapest.isTerminus).toBe(true)
    expect(stationReversalMode(budapestIdx)).toBe('terminus')
    expect(isTerminusStationIndex(budapestIdx)).toBe(true)
    expect(isReversalStationIndex(budapestIdx)).toBe(true)

    expect(sargans.reversal).toBeNull()
    expect(sargans.isTerminus).toBe(false)
    expect(stationReversalMode(sargansIdx)).toBeNull()
    expect(isTerminusStationIndex(sargansIdx)).toBe(false)
    expect(isReversalStationIndex(sargansIdx)).toBe(false)

    expect(innsbruck.reversal).toBeNull()
    expect(innsbruck.isTerminus).toBe(false)
    expect(stationReversalMode(innsbruckIdx)).toBeNull()
    expect(isTerminusStationIndex(innsbruckIdx)).toBe(false)
    expect(isReversalStationIndex(innsbruckIdx)).toBe(false)

    const zStop = getStationStopS(zurichIdx)
    const sStop = getStationStopS(sargansIdx)
    const bStop = getStationStopS(budapestIdx)
    const zFold = terminusFoldForStop(zurichIdx, zStop)!
    const bFold = terminusFoldForStop(budapestIdx, bStop)!
    expect(zFold.mode).toBe('terminus')
    expect(bFold.mode).toBe('terminus')
    expect(terminusFoldForStop(sargansIdx, sStop)).toBeNull()
    expect(terminusHasBuffers(zFold)).toBe(true)
    expect(terminusHasBuffers(bFold)).toBe(true)
    expect(terminusEndAlong(sStop)).toBe(Infinity)
    expect(reversalFoldAlong(sStop)).toBe(Infinity)

    // Dead-end termini truncate corridor at buffers
    expect(terminusEndAlong(zStop)).toBeGreaterThanOrEqual(TERMINUS_BUFFER_AHEAD_M)
    expect(terminusEndAlong(zStop)).toBeLessThan(TERMINUS_BUFFER_AHEAD_M + 4)
    expect(reversalFoldAlong(zStop)).toBe(terminusEndAlong(zStop))

    expect(terminusEndAlong(bStop)).toBeGreaterThanOrEqual(TERMINUS_BUFFER_AHEAD_M)
    expect(terminusEndAlong(bStop)).toBeLessThan(TERMINUS_BUFFER_AHEAD_M + 4)
    expect(reversalFoldAlong(bStop)).toBe(terminusEndAlong(bStop))

    const zEx = stationExclusion('zurich-hb', zStop)
    expect(Number.isFinite(zEx.trackEndAlong)).toBe(true)
    expect(zEx.boxes[0].along1).toBeLessThan(40)

    const bEx = stationExclusion('budapest-keleti', bStop)
    expect(Number.isFinite(bEx.trackEndAlong)).toBe(true)
    expect(bEx.boxes[0].along1).toBeLessThan(40)

    const sEx = stationExclusion('sargans', sStop)
    expect(sEx.trackEndAlong).toBe(Infinity)
    expect(sEx.boxes[0].along1).toBe(320)

    // Synthetic through-reverse preserves the generalized PR #357 engine contract:
    // spline fold + consist reversal with NO buffer wall and untruncated corridor.
    setStationReversalOverrideForTest(synthThroughIdx, 'through-reverse')
    const tStop = getStationStopS(synthThroughIdx)
    const tFold = terminusFoldForStop(synthThroughIdx, tStop)!
    expect(stationReversalMode(synthThroughIdx)).toBe('through-reverse')
    expect(isTerminusStationIndex(synthThroughIdx)).toBe(false)
    expect(isReversalStationIndex(synthThroughIdx)).toBe(true)
    expect(tFold.mode).toBe('through-reverse')
    expect(terminusHasBuffers(tFold)).toBe(false)
    expect(terminusEndAlong(tStop)).toBe(Infinity)
    expect(reversalFoldAlong(tStop)).toBeGreaterThanOrEqual(TERMINUS_BUFFER_AHEAD_M)
    expect(reversalFoldAlong(tStop)).toBeLessThan(TERMINUS_BUFFER_AHEAD_M + 4)
    const tEx = stationExclusion(synthThrough.id, tStop)
    expect(tEx.trackEndAlong).toBe(Infinity)
    expect(tEx.boxes[0].along1).toBe(320)
  })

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

  it('bends the outbound line away from the inbound line beyond the junction', () => {
    // Real-track termini can share a throat corridor before their junction
    // (Budapest-Keleti -> Kőbánya felső splits at ~3 km; Szeged-Rendező splits MÁV 140/136 at ~3.7 km;
    //  Baku Central -> Keşlə splits Biləcəri inbound / Abşeron outbound at ~3.5 km).
    setStationReversalOverrideForTest(synthThroughIdx, 'through-reverse')
    for (const [idx, sepStartM] of [
      [zurichIdx, 2000],
      [budapestIdx, 4000],
      [szegedIdx, 4500],
      [bakuIdx, 4500],
      [beyneuIdx, 2500],
      [synthThroughIdx, 2500]
    ] as const) {
      const stopS = GLOBAL_LOOP_LENGTH_M + getStationStopS(idx)
      const f = terminusFoldForStop(idx, stopS)!
      const spline = new WorldSpline(f.foldS)
      let minSep = Infinity
      for (let d = sepStartM; d <= 12000; d += 100) {
        const p = spline.sampleWorldPosition(f.throatS + d)
        for (let e = 0; e <= 14000; e += 50) minSep = Math.min(minSep, p.distanceTo(spline.sampleWorldPosition(f.foldS - TERMINUS_STUB_M - e)))
      }
      expect(minSep).toBeGreaterThan(450)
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
    // With 5 reversals per lap (odd), lap 1 flips parity relative to lap 0.
    for (const lap of [0, 1]) {
      const flip = lap % 2 === 1
      for (const [idx, baseBefore] of [
        [zurichIdx, false],
        [budapestIdx, true],
        [szegedIdx, false],
        [bakuIdx, true],
        [beyneuIdx, false]
      ] as const) {
        const expectedBefore = flip ? !baseBefore : baseBefore
        const motion = new StationMotion(0)
        motion.startAtStationDwell(lap * 190 + idx, 1)
        const stopS = motion.s
        const spline = new WorldSpline(stopS - 400)
        const consist = new TrainConsist(null)
        consist.update(spline, motion.s, opts(0))
        const reversedBefore = consist.reversed
        expect(reversedBefore).toBe(expectedBefore)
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

  it.each([
    ['sargans (forward through)', sargansIdx, false],
    ['beyneu (through-reverse)', beyneuIdx, false],
    ['synthetic through-reverse', synthThroughIdx, true]
  ] as const)('builds %s with NO buffer wall, untruncated platforms, signal gantry, and through rails past +32 m', (_label, idx, synthetic) => {
    if (synthetic) setStationReversalOverrideForTest(idx, 'through-reverse')
    const sStop = getStationStopS(idx)
    const spline = new WorldSpline(sStop)
    const sm = new StationManager(spline, null)
    sm.rebuildAround(sStop)
    sm.update(sStop, 2.0, 0.85, 'dwelling', idx, 0.1, 0.4, 10.5)
    // Finish incremental build stages
    for (let i = 0; i < 20; i++) sm.update(sStop, 2.0 + i * 0.05, 0.85, 'dwelling', idx, 0.1, 0.4, 10.5)
    sm.group.updateMatrixWorld(true)

    const stationGroup = sm.group.children.find((c) => c.name.startsWith(`Station_${idx}_`))
    expect(stationGroup).toBeDefined()
    const invStation = stationGroup!.matrixWorld.clone().invert()

    // SignalGantry at +44 m is present (skipped only on dead-end termini)
    let hasSignalGantry = false
    let maxStaticZ = -Infinity
    let bufferObstructionCount = 0
    const v = new THREE.Vector3()
    const toLocal = new THREE.Matrix4()

    stationGroup!.traverse((obj) => {
      if (obj.name === 'SignalGantry') hasSignalGantry = true
      if (!(obj instanceof THREE.Mesh) || !obj.geometry?.attributes?.position) return
      toLocal.multiplyMatrices(invStation, obj.matrixWorld)
      const pos = obj.geometry.attributes.position
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(toLocal)
        if (v.z > maxStaticZ) maxStaticZ = v.z
        // Track 1 buffer-stop volume (z in [28, 36], y in [0.15, 2.4], |x| < 1.35) must be 100% clear!
        if (v.z >= 28 && v.z <= 36 && v.y >= 0.15 && v.y <= 2.4 && Math.abs(v.x) < 1.35) {
          bufferObstructionCount++
        }
      }
    })

    expect(hasSignalGantry).toBe(true)
    expect(bufferObstructionCount).toBe(0)
    // Through-track continuation extends well past the +32 m fold and +95 m yard pad without folding back
    expect(maxStaticZ).toBeGreaterThan(130)
    sm.dispose()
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

  it('lets verification captures keep car 1 leading, so region baselines compare places', () => {
    const reversedS = getStationStopS(zurichIdx) + 2000 // between Zürich HB (reversal #1) and Budapest-Keleti (reversal #2)
    expect(isConsistReversedAtS(reversedS)).toBe(true)
    setConsistForwardForTest(true)
    try {
      expect(isConsistReversedAtS(reversedS)).toBe(false)
      expect(isConsistReversedAtS(getStationStopS(sargansIdx))).toBe(false)
    } finally {
      setConsistForwardForTest(false)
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

