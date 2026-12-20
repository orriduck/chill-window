import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { getStationStopS } from '../world/GlobalRailNetwork'
import type { SplineSample } from '../world/WorldSpline'
import {
  BLOCK_CAUTION_BEHIND_M,
  BLOCK_PROTECT_BEHIND_M,
  TracksideSignals,
  computeSignalLampLighting,
  evaluateLiveSignalAspect,
  signalSitesInRange,
  type SignalPlacementContext,
  type SignalTrainState
} from '../world/trackside/TracksideSignals'
import { TracksideSigns, microDetailSitesInRange } from '../world/trackside/TracksideSigns'
import { LAMP_COLORS, SIGNAL_FAMILIES, getSignalStyle } from '../world/trackside/signalStyles'

function makeMockSplineSample(s: number): SplineSample {
  return {
    s,
    pos: new THREE.Vector3(0, 0, s),
    tangent: new THREE.Vector3(0, 0, 1),
    flatRight: new THREE.Vector3(1, 0, 0),
    flatLeft: new THREE.Vector3(-1, 0, 0),
    up: new THREE.Vector3(0, 1, 0),
    curvature: 0,
    elevation: 0,
    tunnelFactor: 0,
    viaductFactor: 0,
    snowShedFactor: 0
  } as unknown as SplineSample
}

const mockPlacementCtx: SignalPlacementContext = {
  sampleLocal: (s) => makeMockSplineSample(s),
  track2LateralM: () => 4.2,
  skip: () => false
}

describe('dynamic railway signal aspects', () => {
  it('defines realistic base chromaticities and valid multi-lamp rulebook slots for every family', () => {
    expect(LAMP_COLORS.clear.getHexString()).toBe('34d399')
    expect(LAMP_COLORS.caution.getHexString()).toBe('f59e0b')
    expect(LAMP_COLORS.stop.getHexString()).toBe('ef4444')

    for (const family of SIGNAL_FAMILIES) {
      const style = getSignalStyle(family)
      for (const lamps of Object.values(style.aspectLamps)) {
        expect(lamps.length).toBeGreaterThanOrEqual(1)
        expect(lamps.length).toBeLessThanOrEqual(2)
        for (const spec of lamps) {
          expect(style.slots[spec.slot]).toBeTruthy()
        }
      }
    }

    // Country-authentic compound approach aspects:
    // CH/DE/CN/OSJD/JP = green + amber; FR/UK = double amber; US = single searchlight amber
    expect(getSignalStyle('ch').aspectLamps.approach.map((l) => l.color)).toEqual(['clear', 'caution'])
    expect(getSignalStyle('de').aspectLamps.approach.map((l) => l.color)).toEqual(['clear', 'caution'])
    expect(getSignalStyle('uk').aspectLamps.approach.map((l) => l.color)).toEqual(['caution', 'caution'])
    expect(getSignalStyle('fr').aspectLamps.approach.map((l) => l.color)).toEqual(['caution', 'caution'])
    expect(getSignalStyle('us').aspectLamps.approach.map((l) => l.color)).toEqual(['caution'])
  })

  it('transitions open-line and station signals across cruise, approach, braking, dwell, departure, and trailing block', () => {
    const stopS = 50_000
    const blockAhead = { s: 44_030, track: 1 as const, role: 'block' as const, speedLimitKmh: 190 }
    const distant = { s: stopS - 1830, track: 1 as const, role: 'distant' as const, stopS, isTerminus: false, speedLimitKmh: 130 }
    const home = { s: stopS - 630, track: 1 as const, role: 'home' as const, stopS, isTerminus: false, speedLimitKmh: 65 }
    const starter = { s: stopS + 330, track: 1 as const, role: 'starter' as const, stopS, isTerminus: false, speedLimitKmh: 60 }

    // 1. Open-line clear cruise
    const cruise: SignalTrainState = {
      trainS: 43_000,
      speedKmh: 192,
      phase: 'cruising',
      nextStationDistanceM: 7000,
      daylightFactor: 0.95
    }
    expect(evaluateLiveSignalAspect(blockAhead, cruise)).toBe('clear')

    // 2. Approaching distant signal (1.9 km before stop -> distant shows compound approach, low-speed throat home shows caution)
    const approaching: SignalTrainState = {
      trainS: stopS - 1900,
      speedKmh: 135,
      phase: 'approaching',
      nextStationDistanceM: 1900,
      daylightFactor: 0.9
    }
    expect(evaluateLiveSignalAspect(distant, approaching)).toBe('approach')
    expect(evaluateLiveSignalAspect(home, approaching)).toBe('caution')
    expect(evaluateLiveSignalAspect({ ...home, speedLimitKmh: 110 }, approaching)).toBe('approach')

    // 3. Braking zone approaching home signal -> single amber caution, starter ahead holds red
    const braking: SignalTrainState = {
      trainS: stopS - 700,
      speedKmh: 72,
      phase: 'braking',
      nextStationDistanceM: 700,
      daylightFactor: 0.9
    }
    expect(evaluateLiveSignalAspect(home, braking)).toBe('caution')
    expect(evaluateLiveSignalAspect(starter, braking)).toBe('stop')

    // 4. Dwelling at platform -> starter holds red; departing -> starter clears green
    const dwelling: SignalTrainState = {
      trainS: stopS,
      speedKmh: 0,
      phase: 'dwelling',
      nextStationDistanceM: 0,
      daylightFactor: 0.9
    }
    expect(evaluateLiveSignalAspect(starter, dwelling)).toBe('stop')

    const departing: SignalTrainState = {
      trainS: stopS + 25,
      speedKmh: 28,
      phase: 'departing',
      nextStationDistanceM: 45_000,
      daylightFactor: 0.9
    }
    expect(evaluateLiveSignalAspect(starter, departing)).toBe('clear')

    // 5. Trailing block protection behind the locomotive (red -> caution -> clear)
    expect(evaluateLiveSignalAspect(blockAhead, { ...cruise, trainS: blockAhead.s + 120 })).toBe('stop')
    expect(evaluateLiveSignalAspect(blockAhead, { ...cruise, trainS: blockAhead.s + BLOCK_PROTECT_BEHIND_M })).toBe('stop')
    expect(evaluateLiveSignalAspect(blockAhead, { ...cruise, trainS: blockAhead.s + BLOCK_PROTECT_BEHIND_M + 200 })).toBe('caution')
    expect(evaluateLiveSignalAspect(blockAhead, { ...cruise, trainS: blockAhead.s + BLOCK_CAUTION_BEHIND_M + 200 })).toBe('clear')
  })

  it('shows red on opposing/occupied Track 2 blocks and dead-end terminus buffer signals', () => {
    const zurichStopS = getStationStopS(1) // Zürich HB is a dead-end terminus
    const sites = signalSitesInRange(zurichStopS - 2200, zurichStopS + 2200)
    const terminusStarter = sites.find((s) => s.track === 1 && s.role === 'starter')
    const terminusTrack2Home = sites.find((s) => s.track === 2 && s.role === 'home')
    expect(terminusStarter?.isTerminus).toBe(true)
    expect(terminusTrack2Home?.isTerminus).toBe(true)

    const state: SignalTrainState = {
      trainS: zurichStopS - 500,
      speedKmh: 60,
      phase: 'departing',
      nextStationDistanceM: 500,
      daylightFactor: 0.85
    }
    expect(evaluateLiveSignalAspect(terminusStarter!, state)).toBe('stop')
    expect(evaluateLiveSignalAspect(terminusTrack2Home!, state)).toBe('stop')

    // Opposing Track 2 block signal alongside/behind train holds red
    const opposingBlock = { s: 20_150, track: 2 as const, role: 'block' as const, speedLimitKmh: 180 }
    expect(evaluateLiveSignalAspect(opposingBlock, { ...state, trainS: 20_300, phase: 'cruising' })).toBe('stop')
    // Far ahead on open line, opposing Track 2 block is clear
    expect(evaluateLiveSignalAspect(opposingBlock, { ...state, trainS: 17_000, phase: 'cruising' })).toBe('clear')
  })

  it('scales lamp emissive gain and optical dusk/night core cleanly without whiteout or allocations', () => {
    const reused = { gain: 0, duskGlow: 0 }
    const dayRef = computeSignalLampLighting(1.0, reused)
    expect(dayRef).toBe(reused)
    const dayGain = dayRef.gain
    const dayGlow = dayRef.duskGlow

    const dusk = computeSignalLampLighting(0.22)
    const night = computeSignalLampLighting(0.0)

    expect(dayGain).toBeGreaterThan(1.1)
    expect(dayGain).toBeLessThan(1.5)
    expect(dusk.gain).toBeGreaterThan(dayGain)
    expect(dusk.gain).toBeLessThan(2.15)
    expect(night.gain).toBeGreaterThan(dayGain)
    expect(night.gain).toBeLessThanOrEqual(dusk.gain + 0.05) // photocell night moderation
    expect(night.duskGlow).toBeGreaterThan(dayGlow + 0.4)
  })

  it('updates live lamp instances and draw counts with zero extra draw calls across state transitions', () => {
    const stopS = getStationStopS(3) // Innsbruck Hbf (de family, through station)
    const signals = new TracksideSignals()
    try {
      // Strictly 1 body mesh per family + 1 shared lamp mesh (0 extra draw calls)
      expect(signals.group.children.length).toBe(SIGNAL_FAMILIES.length + 1)

      signals.rebuild(stopS - 2400, stopS + 1000, mockPlacementCtx)

      // Approaching distant signal -> includes 2-lamp DB compound approach (green + amber)
      signals.updateLiveState({
        trainS: stopS - 1900,
        speedKmh: 135,
        phase: 'approaching',
        nextStationDistanceM: 1900,
        daylightFactor: 0.95
      })
      const approachDiag = signals.getDiagnosticsForTest()
      expect(approachDiag.placedCount).toBeGreaterThanOrEqual(4)
      expect(approachDiag.aspects.some((a) => a.track === 1 && a.role === 'distant' && a.aspect === 'approach')).toBe(true)
      // At least one 2-lamp approach signal means lampCount > placedCount
      expect(approachDiag.lampCount).toBeGreaterThan(approachDiag.placedCount)

      // Braking & dwelling at night -> starter flips stop, dusk/night gain scales up
      signals.updateLiveState({
        trainS: stopS,
        speedKmh: 0,
        phase: 'dwelling',
        nextStationDistanceM: 0,
        daylightFactor: 0.05
      })
      const dwellNightDiag = signals.getDiagnosticsForTest()
      expect(dwellNightDiag.aspects.some((a) => a.track === 1 && a.role === 'starter' && a.aspect === 'stop')).toBe(true)
      expect(dwellNightDiag.gain).toBeGreaterThan(approachDiag.gain)
      expect(dwellNightDiag.duskGlow).toBeGreaterThan(approachDiag.duskGlow)

      // Departing -> starter flips green clear
      signals.updateLiveState({
        trainS: stopS + 20,
        speedKmh: 32,
        phase: 'departing',
        nextStationDistanceM: 50_000,
        daylightFactor: 0.05
      })
      const departDiag = signals.getDiagnosticsForTest()
      expect(departDiag.aspects.some((a) => a.track === 1 && a.role === 'starter' && a.aspect === 'clear')).toBe(true)
    } finally {
      signals.dispose()
    }
  })

  it('adds hectometre bollards, approach countdown boards, and whistle boards inside existing 3 TracksideSigns meshes', () => {
    const stopS = getStationStopS(3)
    const micro = microDetailSitesInRange(stopS - 2500, stopS + 1000)
    expect(micro.some((m) => m.kind === 'countdown' && m.value === 3)).toBe(true)
    expect(micro.some((m) => m.kind === 'countdown' && m.value === 1)).toBe(true)
    expect(micro.some((m) => m.kind === 'whistle')).toBe(true)
    expect(micro.some((m) => m.kind === 'hectometre')).toBe(true)
    for (const hm of micro.filter((m) => m.kind === 'hectometre')) {
      expect(hm.s % 1000).not.toBe(0)
    }

    const signs = new TracksideSigns()
    try {
      expect(signs.group.children.length).toBe(3) // posts, plates, segments — 0 extra draw calls
      signs.rebuild(stopS - 2500, stopS + 1000, mockPlacementCtx)
      const [posts, plates, segments] = signs.group.children as THREE.InstancedMesh[]
      expect(posts.count).toBeGreaterThan(10)
      expect(plates.count).toBeGreaterThan(posts.count)
      expect(segments.count).toBeGreaterThan(10)
    } finally {
      signs.dispose()
    }
  })
})
