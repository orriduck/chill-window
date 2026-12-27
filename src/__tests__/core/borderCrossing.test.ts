import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { isTreeClearOfCorridor } from '../../world/ForestFraming'
import { BorderCrossingStructures } from '../../world/trackside/BorderCrossingStructures'
import type { SplineSample } from '../../world/WorldSpline'
import {
  GLOBAL_LEGS,
  GLOBAL_LOOP_LENGTH_M,
  GLOBAL_STATIONS,
  countryAtS as networkCountryAtS,
  sampleGlobalLocation
} from '../../world/GlobalRailNetwork'
import {
  DEFAULT_BORDER_APPROACH_LEAD_M,
  DEFAULT_BORDER_NEUTRAL_HALF_SPAN_M,
  DEFAULT_BORDER_TARGET_KMH,
  MAX_BORDER_TARGET_KMH,
  MIN_BORDER_TARGET_KMH,
  borderCrossingsInRange,
  countryAtS,
  createBorderCrossingSample,
  getBorderCrossingById,
  getBorderCrossings,
  isInsideBorderSlash,
  sampleBorderCrossingAtS
} from '../../world/borderCrossing'
import { MIN_CRUISE_KMH, StationMotion } from '../../stations/StationMotion'
import { advanceMotionInBackground } from '../../core/backgroundAdvance'

describe('Border Crossing Registry & Country Physics', () => {
  it('auto-derives every cross-country leg from GLOBAL_LEGS with valid styles, bounds, and per-pair overrides', () => {
    const expectedLegs = GLOBAL_LEGS.filter(
      (leg) => GLOBAL_STATIONS[leg.fromStationIndex].country !== GLOBAL_STATIONS[leg.toStationIndex].country
    )
    const crossings = getBorderCrossings()

    expect(new Set(crossings.map((c) => c.legIndex))).toEqual(new Set(expectedLegs.map((l) => l.index)))
    expect(crossings.length).toBeGreaterThanOrEqual(20)

    const ids = new Set<string>()
    for (const spec of crossings) {
      expect(ids.has(spec.id)).toBe(false)
      ids.add(spec.id)
      const leg = GLOBAL_LEGS[spec.legIndex]
      expect(leg).toBeDefined()
      expect(spec.fromStationId).toBe(leg.fromStationId)
      expect(spec.toStationId).toBe(leg.toStationId)
      expect(spec.fromCountry).not.toBe(spec.toCountry)
      expect(spec.borderLocalS).toBeGreaterThan(0)
      expect(spec.borderLocalS).toBeLessThan(leg.lengthM)
      expect(spec.borderS).toBeCloseTo(leg.startS + spec.borderLocalS, 6)
      expect(spec.targetSpeedKmh).toBeGreaterThanOrEqual(MIN_BORDER_TARGET_KMH)
      expect(spec.targetSpeedKmh).toBeLessThanOrEqual(MAX_BORDER_TARGET_KMH)
      expect(spec.approachLeadM).toBe(DEFAULT_BORDER_APPROACH_LEAD_M)
      expect(spec.neutralHalfSpanM).toBe(DEFAULT_BORDER_NEUTRAL_HALF_SPAN_M)
    }

    // Key per-pair overrides: Maine-Quebec forest slash, Amur river bridge, Channel subsea tunnel, Scotland-England no neutral
    const maineQc = getBorderCrossingById('us-ca-maine-quebec')
    expect(maineQc).toBeDefined()
    expect(maineQc).toBe(getBorderCrossingById('jackman-me->saint-georges-qc'))
    expect(maineQc!.style).toBe('forest-slash')
    expect(maineQc!.fromCountry).toBe('USA')
    expect(maineQc!.toCountry).toBe('Canada')
    expect(maineQc!.targetSpeedKmh).toBe(DEFAULT_BORDER_TARGET_KMH)
    expect(maineQc!.neutralSection).toBe(true)
    expect(maineQc!.slashHalfWidthM).toBe(11)
    expect(maineQc!.slashReachM).toBe(320)
    // Placed cleanly in open forest rail past the Boundary Mountains tunnel portal (17,345 m)
    const maineLeg = GLOBAL_LEGS[maineQc!.legIndex]
    expect(maineQc!.borderLocalS).toBeGreaterThan(17_345 + 3_000)
    expect(maineQc!.borderLocalS).toBeLessThan(maineLeg.lengthM - 5_000)

    const amur = getBorderCrossingById('fuyuan->khabarovsk-1')
    expect(amur).toBeDefined()
    expect(amur!.style).toBe('river-bridge')

    const chunnel = getBorderCrossingById('london-st-pancras->calais-frethun')
    expect(chunnel).toBeDefined()
    expect(chunnel!.style).toBe('subsea-tunnel')

    const scotlandEngland = getBorderCrossingById('edinburgh-waverley->newcastle')
    expect(scotlandEngland).toBeDefined()
    expect(scotlandEngland!.style).toBe('open-rail')
    expect(scotlandEngland!.neutralSection).toBe(false)

    // Ensure all 4 styles are represented across the network
    const styles = new Set(crossings.map((c) => c.style))
    expect(styles).toEqual(new Set(['forest-slash', 'open-rail', 'river-bridge', 'subsea-tunnel']))
  })

  it('snaps countryAtS and sampleGlobalLocation.activeCountry strictly to borderS on every crossing (never flipping prematurely)', () => {
    for (const spec of getBorderCrossings()) {
      const leg = GLOBAL_LEGS[spec.legIndex]
      const earlyInLegS = Math.max(leg.startS, spec.borderS - 3_000)
      const beforeS = spec.borderS - 1
      const atS = spec.borderS
      const afterS = spec.borderS + 1

      // The approach must still be in fromCountry, including on a transit leg.
      expect(countryAtS(earlyInLegS)).toBe(spec.fromCountry)
      expect(sampleGlobalLocation(earlyInLegS).activeCountry).toBe(spec.fromCountry)

      // Strict 1-metre boundary flip at borderS
      expect(countryAtS(beforeS)).toBe(spec.fromCountry)
      expect(countryAtS(afterS)).toBe(spec.toCountry)
      expect(countryAtS(beforeS)).not.toBe(countryAtS(afterS))
      expect(countryAtS(atS)).toBe(spec.toCountry)

      // Exact parity between GlobalRailNetwork.countryAtS, borderCrossing.countryAtS, and sampleGlobalLocation.activeCountry
      expect(networkCountryAtS(beforeS)).toBe(spec.fromCountry)
      expect(networkCountryAtS(afterS)).toBe(spec.toCountry)
      expect(sampleGlobalLocation(beforeS).activeCountry).toBe(spec.fromCountry)
      expect(sampleGlobalLocation(afterS).activeCountry).toBe(spec.toCountry)

      // Multi-lap wraparound parity
      expect(countryAtS(GLOBAL_LOOP_LENGTH_M + beforeS)).toBe(spec.fromCountry)
      expect(countryAtS(GLOBAL_LOOP_LENGTH_M + afterS)).toBe(spec.toCountry)
    }
  })

  it('crosses Liechtenstein between the Rhine and Schaanwald without a second power cut or a mid-Alps border', () => {
    const leg = GLOBAL_LEGS.find((l) => l.fromStationId === 'sargans')!
    const [rhine, schaanwald] = borderCrossingsInRange(leg.startS, leg.endS)
    expect(rhine).toMatchObject({ borderLocalS: 16_562, style: 'river-bridge', neutralSection: true })
    expect(schaanwald).toMatchObject({ borderLocalS: 25_525, style: 'open-rail', neutralSection: false })
    for (const [metres, country, zone] of [
      [16_561, 'Switzerland', 'Europe/Zurich'],
      [16_562, 'Liechtenstein', 'Europe/Vaduz'],
      [25_524, 'Liechtenstein', 'Europe/Vaduz'],
      [25_525, 'Austria', 'Europe/Vienna'],
      [95_057, 'Austria', 'Europe/Vienna']
    ] as const) {
      const s = leg.startS + metres
      expect(sampleGlobalLocation(s)).toMatchObject({ activeCountry: country, ianaTimeZone: zone })
      for (const heading of [1, -1] as const) {
        const sample = sampleBorderCrossingAtS(s, heading)
        expect(sample.activeCountry).toBe(country)
        expect(sample.inNeutralSection).toBe(metres < 17_000)
      }
    }
  })

  it('populates sampleBorderCrossingAtS with zero-GC out-param reuse across approach, neutral, and recover phases in both headings', () => {
    const maineQc = getBorderCrossingById('us-ca-maine-quebec')!
    const out = createBorderCrossingSample()

    // Far before approach
    const far = sampleBorderCrossingAtS(maineQc.borderS - 3_000, 1, out)
    expect(far).toBe(out)
    expect(far.phase).toBe('none')
    expect(far.inNeutralSection).toBe(false)
    expect(far.powerFactor).toBe(1)
    expect(far.speedCapKmh).toBe(Infinity)
    expect(far.activeCountry).toBe('USA')

    // Mid approach (-600 m ahead of border)
    const app = sampleBorderCrossingAtS(maineQc.borderS - 600, 1, out)
    expect(app).toBe(out)
    expect(app.phase).toBe('approach')
    expect(app.inNeutralSection).toBe(false)
    expect(app.powerFactor).toBe(1)
    expect(app.speedCapKmh).toBeGreaterThan(maineQc.targetSpeedKmh)
    expect(app.speedCapKmh).toBeLessThan(150)

    // Neutral entry (-120 m) and border center (0 m)
    const neut = sampleBorderCrossingAtS(maineQc.borderS, 1, out)
    expect(neut.phase).toBe('neutral')
    expect(neut.inNeutralSection).toBe(true)
    expect(neut.powerFactor).toBe(0)
    expect(neut.speedCapKmh).toBe(maineQc.targetSpeedKmh)
    expect(neut.activeCountry).toBe('Canada')

    // Immediately past neutral exit (+121 m)
    const rec = sampleBorderCrossingAtS(maineQc.borderS + 121, 1, out)
    expect(rec.phase).toBe('recover')
    expect(rec.inNeutralSection).toBe(false)
    expect(rec.powerFactor).toBe(1)
    expect(rec.speedCapKmh).toBe(Infinity)
    expect(rec.activeCountry).toBe('Canada')

    // Reverse heading (-1): approaching from the Canada side (+600 m)
    const revApp = sampleBorderCrossingAtS(maineQc.borderS + 600, -1, out)
    expect(revApp.phase).toBe('approach')
    expect(revApp.distanceToBorderM).toBeCloseTo(600, 3)
    expect(revApp.activeCountry).toBe('Canada')
    expect(revApp.speedCapKmh).toBeCloseTo(app.speedCapKmh, 5)
  })

  it('carves The Slash accurately across |lat| <= 320 m only on forest-slash crossings and finds crossings in range', () => {
    const maineQc = getBorderCrossingById('us-ca-maine-quebec')!
    const amur = getBorderCrossingById('cn-ru-amur-bridge')!
    const tanA = Math.tan(maineQc.slashAngleRad)

    // Centerline & oblique ridge samples inside reach
    expect(isInsideBorderSlash(maineQc.borderS, 0)).toBe(true)
    expect(isInsideBorderSlash(maineQc.borderS + 10.5, 0)).toBe(true)
    expect(isInsideBorderSlash(maineQc.borderS + 12.0, 0)).toBe(false)
    expect(isInsideBorderSlash(maineQc.borderS + 200 * tanA, 200)).toBe(true)
    expect(isInsideBorderSlash(maineQc.borderS - 315 * tanA, -315)).toBe(true)
    expect(isInsideBorderSlash(maineQc.borderS + 325 * tanA, 325)).toBe(false)

    // Lap-wrapped slash check
    expect(isInsideBorderSlash(GLOBAL_LOOP_LENGTH_M + maineQc.borderS, 0)).toBe(true)

    // Non-forest-slash crossing never carves a tree slash
    expect(isInsideBorderSlash(amur.borderS, 0)).toBe(false)

    // borderCrossingsInRange finds crossings on lap 0 and lap 1
    const found = borderCrossingsInRange(maineQc.borderS - 500, maineQc.borderS + 500)
    expect(found.map((c) => c.id)).toEqual(['us-ca-maine-quebec'])
    const foundLap1 = borderCrossingsInRange(
      GLOBAL_LOOP_LENGTH_M + maineQc.borderS - 500,
      GLOBAL_LOOP_LENGTH_M + maineQc.borderS + 500
    )
    expect(foundLap1.map((c) => c.id)).toEqual(['us-ca-maine-quebec'])
  })
})

describe('StationMotion Border Decel, Neutral Coast & Re-Acceleration', () => {
  it('smoothly decelerates from full cruise into 40–50 km/h (below MIN_CRUISE_KMH=60), coasts at tractionEffort===0 in ±120 m neutral zone without stopping, and cleanly re-accelerates after +120 m', () => {
    const maineQc = getBorderCrossingById('us-ca-maine-quebec')!
    const motion = new StationMotion(maineQc.borderS - 2_600, 192)
    motion.jumpToCruisingS(maineQc.borderS - 2_600)

    expect(motion.speedMs * 3.6).toBeGreaterThan(150)
    expect(motion.inNeutralSection).toBe(false)

    let enteredApproach = false
    let enteredNeutral = false
    let exitedNeutral = false
    let neutralTicks = 0
    let minNeutralKmh = Infinity
    let maxNeutralKmh = 0
    let speedAtBorderKmh = -1
    let maxNeutralEffortAbs = 0
    let neutralAllCoasting = true
    let neutralAllPowerZero = true
    let recoveredSpeedKmh = 0
    let maxPostNeutralEffort = 0

    const dt = 0.05
    for (let step = 0; step < 6_000; step++) {
      motion.step(dt)
      const snap = motion.getSnapshot()
      const relM = snap.s - maineQc.borderS

      if (relM >= -1920 && relM < -120) {
        enteredApproach = true
        expect(snap.inNeutralSection).toBe(false)
      }

      if (snap.inNeutralSection) {
        enteredNeutral = true
        neutralTicks++
        minNeutralKmh = Math.min(minNeutralKmh, snap.speedKmh)
        maxNeutralKmh = Math.max(maxNeutralKmh, snap.speedKmh)
        maxNeutralEffortAbs = Math.max(maxNeutralEffortAbs, Math.abs(snap.tractionEffort))
        if (!snap.isCoasting) neutralAllCoasting = false
        if (snap.borderPowerFactor !== 0) neutralAllPowerZero = false
      } else if (enteredNeutral) {
        exitedNeutral = true
        maxPostNeutralEffort = Math.max(maxPostNeutralEffort, snap.tractionEffort)
      }

      if (speedAtBorderKmh < 0 && relM >= 0) {
        speedAtBorderKmh = snap.speedKmh
      }

      if (relM >= 1_800) {
        recoveredSpeedKmh = snap.speedKmh
        break
      }
    }

    expect(enteredApproach).toBe(true)
    expect(enteredNeutral).toBe(true)
    expect(exitedNeutral).toBe(true)
    expect(neutralTicks).toBeGreaterThan(250) // ~19 s at 0.05 s = ~380 ticks

    // Border cap applied strictly below MIN_CRUISE_KMH (60) and within [40, 50] km/h; never stops
    expect(speedAtBorderKmh).toBeLessThan(MIN_CRUISE_KMH)
    expect(speedAtBorderKmh).toBeGreaterThanOrEqual(40)
    expect(speedAtBorderKmh).toBeLessThanOrEqual(50)
    expect(minNeutralKmh).toBeGreaterThanOrEqual(40)
    expect(maxNeutralKmh).toBeLessThanOrEqual(50)

    // Strict VCB-open neutral coast physics
    expect(maxNeutralEffortAbs).toBe(0)
    expect(neutralAllCoasting).toBe(true)
    expect(neutralAllPowerZero).toBe(true)

    // Clean re-acceleration past +120 m back toward line speed
    expect(maxPostNeutralEffort).toBeGreaterThan(0.5)
    expect(recoveredSpeedKmh).toBeGreaterThan(120)
  })

  it('holds the Rhine speed limit from the first step across the neutral boundary in either direction', () => {
    const rhine = getBorderCrossingById('sargans--innsbruck-hbf')!
    for (const heading of [1, -1] as const) {
      const motion = new StationMotion()
      motion.jumpToCruisingS(rhine.borderS - heading * 265, heading)
      let peak = 0
      for (let i = 0; i < 2000; i++) {
        motion.step(1 / 45)
        const past = heading * (motion.s - rhine.borderS)
        if (past > rhine.neutralHalfSpanM) break
        if (past >= -rhine.neutralHalfSpanM) peak = Math.max(peak, motion.speedMs * 3.6)
      }
      expect(peak).toBeGreaterThan(40)
      expect(peak).toBeLessThanOrEqual(45)
    }
  })

  it('never gets stuck in neutral section after a background fast-forward skip', () => {
    const maineQc = getBorderCrossingById('us-ca-maine-quebec')!
    const motion = new StationMotion(maineQc.borderS, 192)
    motion.jumpToCruisingS(maineQc.borderS)

    expect(motion.inNeutralSection).toBe(true)
    expect(motion.borderPowerFactor).toBe(0)
    expect(motion.tractionEffort).toBe(0)

    // Simulate 3 minutes tabbed away -> fast-forwards ~9.6 km past the border
    const res = advanceMotionInBackground(motion, 180)
    expect(res.movedM).toBeGreaterThan(4_000)
    expect(motion.s).toBeGreaterThan(maineQc.borderS + 1_000)
    expect(motion.inNeutralSection).toBe(false)
    expect(motion.borderPowerFactor).toBe(1)
    expect(motion.effectiveTargetKmh).toBeGreaterThan(100)
  })

  it('clears The Slash across all forest tiers inside isTreeClearOfCorridor', () => {
    const maineQc = getBorderCrossingById('us-ca-maine-quebec')!
    const base = {
      platLatM: 120,
      isTallFraming: false,
      viaductFactor: 0,
      tunnelFactor: 0,
      snowShedFactor: 0,
      stationFactor: 0,
      levelCrossingS: null,
      signalSites: [] as const
    }

    for (const lat of [-280, -140, -30, 30, 140, 280]) {
      const slashS = maineQc.borderS + lat * Math.tan(maineQc.slashAngleRad)
      expect(isTreeClearOfCorridor({ ...base, s: slashS, lateralM: lat, isFarFill: Math.abs(lat) >= 120 })).toBe(false)
      expect(isTreeClearOfCorridor({ ...base, s: slashS + 30, lateralM: lat, isFarFill: Math.abs(lat) >= 120 })).toBe(true)
    }
  })

  it('uses 0 draw calls off-border and spawns IBC obelisk, repeaters & insulators on Maine-Quebec border', () => {
    const maineQc = getBorderCrossingById('us-ca-maine-quebec')!
    const structures = new BorderCrossingStructures()
    const makeSample = (s: number): SplineSample => ({
      s,
      pos: new THREE.Vector3(0, 0, s - maineQc.borderS),
      worldPos: new THREE.Vector3(0, 0, s),
      tangent: new THREE.Vector3(0, 0, 1),
      flatRight: new THREE.Vector3(1, 0, 0),
      flatLeft: new THREE.Vector3(-1, 0, 0),
      up: new THREE.Vector3(0, 1, 0),
      curvature: 0,
      grade: 0,
      viaductFactor: 0,
      tunnelFactor: 0,
      snowShedFactor: 0,
      stationFactor: 0,
      bridgeVariant: 'concrete-arch'
    } as unknown as SplineSample)
    const ctx = {
      sampleLocal: makeSample,
      track2LateralM: () => 4.2,
      sampleGroundY: () => 0,
      hasOverhead: () => true
    }

    // Domestic segment far from any border crossing -> strictly 0 draw calls
    structures.rebuild(500, 1500, ctx)
    expect(structures.getStats().drawCalls).toBe(0)
    expect(structures.getStats().boxes).toBe(0)
    expect(structures.getStats().tapers).toBe(0)
    expect(structures.getStats().discs).toBe(0)

    // Maine-Quebec border chunk -> IBC obelisks + 10 ridge repeaters + 3x2 insulator assemblies
    structures.rebuild(maineQc.borderS - 500, maineQc.borderS + 500, ctx)
    const stats = structures.getStats()
    expect(stats.drawCalls).toBe(3)
    expect(stats.boxes).toBeGreaterThanOrEqual(30)
    expect(stats.tapers).toBeGreaterThanOrEqual(20)
    expect(stats.discs).toBeGreaterThanOrEqual(50)

    // Moving back off-border cleanly resets all meshes to 0 draw calls
    structures.rebuild(500, 1500, ctx)
    expect(structures.getStats().drawCalls).toBe(0)

    structures.dispose()
  })
})
