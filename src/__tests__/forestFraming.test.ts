import { describe, expect, it } from 'vitest'
import {
  REGION_FOREST_FRAMING,
  SPECIES_DIMENSIONS_M,
  TRACK_CLEAR_M,
  alongTrackClearingWave,
  computeBridgeApproachFactor,
  computeTreeScale,
  evaluateScenicClearing,
  isTreeClearOfCorridor,
  pickFramingSpecies,
  sampleRegionFraming,
  signalClearanceSitesInRange
} from '../world/ForestFraming'
import { ForestLodSystem } from '../world/ForestLodSystem'
import { GLOBAL_LEGS, GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { REGION_IDS } from '../world/regions/RegionSpec'
import { setTerrainSessionSeed } from '../world/TerrainPatchField'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { WorldSpline } from '../world/WorldSpline'
import { signalSitesInRange } from '../world/trackside/TracksideSignals'

const BASE_LANDFORM = {
  woodland: 0.55,
  mountain: 0.35,
  marsh: 0.0,
  riverForest: 0.1,
  steppe: 0.0,
  coast: 0.0
}

describe('ForestFraming: clearance envelopes', () => {
  it('enforces asymmetric Track 1, Track 2, signal, bridge, tunnel, snow-shed, and station clearances', () => {
    const signals = [{ s: 1530, track: 1 as const }, { s: 1650, track: 2 as const }]

    // Standard left & right minimums
    expect(
      isTreeClearOfCorridor({
        s: 2000,
        lateralM: -12.0,
        platLatM: -12.0,
        isTallFraming: false,
        isFarFill: false,
        viaductFactor: 0,
        tunnelFactor: 0,
        snowShedFactor: 0,
        stationFactor: 0,
        levelCrossingS: null,
        signalSites: signals
      })
    ).toBe(false)
    expect(
      isTreeClearOfCorridor({
        s: 2000,
        lateralM: 15.5,
        platLatM: 15.5,
        isTallFraming: false,
        isFarFill: false,
        viaductFactor: 0,
        tunnelFactor: 0,
        snowShedFactor: 0,
        stationFactor: 0,
        levelCrossingS: null,
        signalSites: signals
      })
    ).toBe(false)
    expect(
      isTreeClearOfCorridor({
        s: 2000,
        lateralM: -13.0,
        platLatM: -13.0,
        isTallFraming: false,
        isFarFill: false,
        viaductFactor: 0,
        tunnelFactor: 0,
        snowShedFactor: 0,
        stationFactor: 0,
        levelCrossingS: null,
        signalSites: signals
      })
    ).toBe(true)

    // Tall foreground conifers require extra trunk setback
    expect(
      isTreeClearOfCorridor({
        s: 2000,
        lateralM: -15.5,
        platLatM: -15.5,
        isTallFraming: true,
        isFarFill: false,
        viaductFactor: 0,
        tunnelFactor: 0,
        snowShedFactor: 0,
        stationFactor: 0,
        levelCrossingS: null,
        signalSites: signals
      })
    ).toBe(false)
    expect(
      isTreeClearOfCorridor({
        s: 2000,
        lateralM: 19.5,
        platLatM: 19.5,
        isTallFraming: true,
        isFarFill: false,
        viaductFactor: 0,
        tunnelFactor: 0,
        snowShedFactor: 0,
        stationFactor: 0,
        levelCrossingS: null,
        signalSites: signals
      })
    ).toBe(false)

    // Signal sightline protection on both Track 1 (left) and Track 2 (right)
    expect(
      isTreeClearOfCorridor({
        s: 1540,
        lateralM: -14.5,
        platLatM: -14.5,
        isTallFraming: false,
        isFarFill: false,
        viaductFactor: 0,
        tunnelFactor: 0,
        snowShedFactor: 0,
        stationFactor: 0,
        levelCrossingS: null,
        signalSites: signals
      })
    ).toBe(false)
    expect(
      isTreeClearOfCorridor({
        s: 1645,
        lateralM: 18.0,
        platLatM: 18.0,
        isTallFraming: false,
        isFarFill: false,
        viaductFactor: 0,
        tunnelFactor: 0,
        snowShedFactor: 0,
        stationFactor: 0,
        levelCrossingS: null,
        signalSites: signals
      })
    ).toBe(false)

    // Viaduct / bridge & station clearances
    expect(
      isTreeClearOfCorridor({
        s: 2000,
        lateralM: -38,
        platLatM: -38,
        isTallFraming: true,
        isFarFill: false,
        viaductFactor: 0.5,
        tunnelFactor: 0,
        snowShedFactor: 0,
        stationFactor: 0,
        levelCrossingS: null,
        signalSites: signals
      })
    ).toBe(false)
    expect(
      isTreeClearOfCorridor({
        s: 2000,
        lateralM: -44,
        platLatM: -44,
        isTallFraming: true,
        isFarFill: false,
        viaductFactor: 0,
        tunnelFactor: 0,
        snowShedFactor: 0,
        stationFactor: 0.4,
        levelCrossingS: null,
        signalSites: signals
      })
    ).toBe(false)
  })

  it('covers every TracksideSignals site with signalClearanceSitesInRange', () => {
    for (const [minS, maxS] of [
      [0, 12000],
      [90000, 105000],
      [630000, 645000]
    ]) {
      const actual = signalSitesInRange(minS, maxS)
      const clear = signalClearanceSitesInRange(minS, maxS)
      for (const a of actual) {
        expect(clear.some((c) => c.s === a.s && c.track === a.track), `missing signal ${a.track}@${a.s}`).toBe(true)
      }
    }
  })

  it('kinematically caps crown scale so zero branches encroach on Track 1, Track 2, catenary, or signals', () => {
    const alps = REGION_FOREST_FRAMING.alps
    for (const speciesId of Object.keys(SPECIES_DIMENSIONS_M) as (keyof typeof SPECIES_DIMENSIONS_M)[]) {
      const dims = SPECIES_DIMENSIONS_M[speciesId]
      const isConifer = speciesId === 'nordic-spruce' || speciesId === 'scots-pine' || speciesId === 'tundra-pine'
      for (const side of [-1, 1] as const) {
        const minLat = side < 0 ? TRACK_CLEAR_M.tallLeftMinM : TRACK_CLEAR_M.tallRightMinM
        const envEdge = side < 0 ? TRACK_CLEAR_M.leftEnvelopeM : TRACK_CLEAR_M.rightEnvelopeM
        for (const offset of [0, 2, 5, 12, 24]) {
          for (const nearSignal of [false, true]) {
            const lat = side * (minLat + offset + (nearSignal ? 2.5 : 0))
            const { sy } = computeTreeScale({
              speciesId,
              isConifer,
              lateralM: lat,
              isForegroundPass: true,
              isFarFill: false,
              nearSignal,
              framing: alps,
              forestLandformWeight: 1,
              clearingOpenness: 0,
              r1: 0.98,
              r3: 0.98,
              r4: 0.98
            })
            const branchEdgeM = Math.abs(lat) - dims.crownRadiusM * sy
            const expectedMinEdge = envEdge + (nearSignal ? TRACK_CLEAR_M.signalEnvelopeExtraM : 0) - 0.05
            expect(branchEdgeM, `${speciesId} lat=${lat} sig=${nearSignal}`).toBeGreaterThanOrEqual(expectedMinEdge)
          }
        }
      }
    }
  })
})

describe('ForestFraming: deterministic scenic view clearings (呼吸口)', () => {
  it('maintains a natural semi-veiled, semi-open along-track rhythm with asymmetric flanks', () => {
    let openLeft = 0
    let openRight = 0
    let diffCount = 0
    const samples = 800
    for (let i = 0; i < samples; i++) {
      const s = 15000 + i * 35
      const l = alongTrackClearingWave(s, -1, 0)
      const r = alongTrackClearingWave(s, 1, 0)
      expect(l).toBeGreaterThanOrEqual(0)
      expect(l).toBeLessThanOrEqual(1)
      if (l >= 0.45) openLeft++
      if (r >= 0.45) openRight++
      if (Math.abs(l - r) > 0.2) diffCount++
    }
    expect(openLeft / samples).toBeGreaterThan(0.22)
    expect(openLeft / samples).toBeLessThan(0.48)
    expect(openRight / samples).toBeGreaterThan(0.22)
    expect(openRight / samples).toBeLessThan(0.48)
    expect(diffCount / samples).toBeGreaterThan(0.35)
  })

  it('opens clearings at bridges, stations, waterfronts, tight curves, and valley drop-offs while preserving far canopy', () => {
    const base = {
      s: 44603133,
      lateralM: -24,
      curvature: 0,
      viaductFactor: 0,
      bridgeApproachFactor: 0,
      stationFactor: 0,
      settlementZone: 'wilderness' as const,
      landform: BASE_LANDFORM,
      relElevM: 1.0,
      aboveWaterM: 22.0,
      clearingBias: 0
    }

    // Closed veiled corridor baseline
    expect(evaluateScenicClearing(base).openness).toBeLessThan(0.1)

    // Bridge & approach clearing
    const bridge = evaluateScenicClearing({
      ...base,
      viaductFactor: 0.6,
      bridgeApproachFactor: computeBridgeApproachFactor(1000, [950, 1200])
    })
    expect(bridge.openness).toBeGreaterThan(0.85)
    expect(bridge.reason).toBe('bridge')

    // Station approach clearing
    const station = evaluateScenicClearing({ ...base, stationFactor: 0.4, settlementZone: 'approach' })
    expect(station.openness).toBeGreaterThan(0.85)
    expect(station.reason).toBe('station')

    // Waterfront / lakefront clearing
    const waterfront = evaluateScenicClearing({
      ...base,
      lateralM: -24,
      landform: { ...BASE_LANDFORM, coast: 0.35 },
      aboveWaterM: 2.0
    })
    expect(waterfront.openness).toBeGreaterThan(0.8)
    expect(waterfront.reason).toBe('waterfront')

    // Tight curve outer flank overlook (curvature < 0 -> outer flank is -lateral)
    const curveOuter = evaluateScenicClearing({ ...base, curvature: -0.0014, lateralM: -24 })
    expect(curveOuter.openness).toBeGreaterThan(0.75)
    expect(curveOuter.reason).toBe('curve-overlook')

    // Downhill valley shelf overlook
    const valleyDrop = evaluateScenicClearing({ ...base, relElevM: -9.5 })
    expect(valleyDrop.openness).toBeGreaterThan(0.65)
    expect(valleyDrop.reason).toBe('valley-overlook')

    // Distant hillside (> 135 m) stays completely un-cleared so far impostor canopy stays lush
    const farSlope = evaluateScenicClearing({ ...base, lateralM: 165, viaductFactor: 0.8, curvature: 0.0018 })
    expect(farSlope.openness).toBe(0)
  })
})

describe('ForestFraming: regional profiles & live ForestLodSystem integration', () => {
  it('defines profiles for all 25 regions, smoothly blends borders, and keeps native biome species only', () => {
    for (const id of REGION_IDS) {
      const p = REGION_FOREST_FRAMING[id]
      expect(p, id).toBeDefined()
      expect(p.framingStrength).toBeGreaterThanOrEqual(0)
      expect(p.framingStrength).toBeLessThanOrEqual(1)
    }
    expect(REGION_FOREST_FRAMING.alps.tallHeightMinM).toBeGreaterThanOrEqual(18)
    expect(REGION_FOREST_FRAMING.alps.tallHeightMaxM).toBeLessThanOrEqual(28)
    expect(REGION_FOREST_FRAMING.danube.framingStrength).toBeGreaterThan(0.6)
    expect(REGION_FOREST_FRAMING.jiangnan.framingStrength).toBe(0)
    expect(REGION_FOREST_FRAMING['kazakh-steppe'].framingStrength).toBe(0)
    expect(REGION_FOREST_FRAMING['north-china-plain'].framingStrength).toBe(0)

    const blend = sampleRegionFraming({ a: 'alps', b: 'kazakh-steppe', weightB: 0.5, hard: false })
    expect(blend.framingStrength).toBeCloseTo(0.5, 4)

    // Never activates scots-pine in Alps (keeps shadow casters flat at 23!)
    const alpsSpecies = [
      ['nordic-spruce', 0.74],
      ['tundra-pine', 0.14],
      ['silver-birch', 0.12]
    ] as const
    for (const r of [0.05, 0.25, 0.55, 0.75, 0.95]) {
      const picked = pickFramingSpecies('silver-birch', alpsSpecies, REGION_FOREST_FRAMING.alps, true, r)
      expect(['nordic-spruce', 'tundra-pine', 'silver-birch']).toContain(picked)
    }
  })

  it('produces tall 18–28 m Alps framing, denser far canopy, zero clipping, and deterministic origin-shift rebuilds', () => {
    setTerrainSessionSeed(20261213)
    const spline = new WorldSpline()
    const surface = new UnifiedWorldSurface(spline)
    const forest = new ForestLodSystem(spline, null, surface)

    const alpsS = 44603133
    spline.rebaseToS(alpsS)
    spline.recenterOriginImmediate(alpsS)
    const focus = spline.sampleLocal(alpsS).pos
    forest.rebuildAround(alpsS, focus)

    const audit = forest.auditGroundContact()
    expect(audit.floatingTreeCount).toBe(0)
    expect(audit.outOfTerrainBoundsTrees).toBe(0)
    expect(audit.checkedTrees).toBeGreaterThan(12000)

    // Inspect cached slice near alpsS for tall foreground framing & zero clearance violations
    const slices = (forest as unknown as { sliceCache: Map<number, { buckets: { count: number; speciesIdx: Uint8Array; worldXYZ: Float64Array; basis9: Float32Array }[] }> }).sliceCache
    const centerSl = Math.floor(alpsS / 60)
    let tallForegroundCount = 0
    let maxHeightM = 0
    let farCountAlps = 0
    const collectKeys = () => {
      const keys: string[] = []
      const sl = slices.get(centerSl)
      if (!sl) return keys
      for (const b of sl.buckets) {
        for (let i = 0; i < b.count; i++) {
          const wx = b.worldXYZ[i * 3]
          const wy = b.worldXYZ[i * 3 + 1]
          const wz = b.worldXYZ[i * 3 + 2]
          const sy = b.basis9[i * 9 + 4]
          keys.push(`${Math.round(wx * 10)},${Math.round(wy * 10)},${Math.round(wz * 10)},${Math.round(sy * 100)}`)
        }
      }
      return keys.sort()
    }

    for (let slIdx = centerSl - 3; slIdx <= centerSl + 3; slIdx++) {
      const sl = slices.get(slIdx)
      if (!sl) continue
      for (const b of sl.buckets) {
        for (let i = 0; i < b.count; i++) {
          const wx = b.worldXYZ[i * 3]
          const wz = b.worldXYZ[i * 3 + 2]
          const sy = b.basis9[i * 9 + 4]
          const surf = surface.evaluateWorldSurface(wx, wz)
          const absLat = Math.abs(surf.lateralM)
          // Verify corridor clearance on every placed tree
          if (surf.lateralM < 0) expect(absLat).toBeGreaterThanOrEqual(TRACK_CLEAR_M.leftMinM - 0.1)
          else expect(absLat).toBeGreaterThanOrEqual(TRACK_CLEAR_M.rightMinM - 0.1)
          if (absLat < 68 && sy * 14.95 >= 18) tallForegroundCount++
          if (absLat < 68 && sy * 14.95 > maxHeightM) maxHeightM = sy * 14.95
          if (absLat >= 135) farCountAlps++
        }
      }
    }
    expect(tallForegroundCount).toBeGreaterThan(25)
    expect(maxHeightM).toBeGreaterThanOrEqual(19.5)
    expect(maxHeightM).toBeLessThanOrEqual(29.0)
    expect(farCountAlps).toBeGreaterThan(350)

    const beforeShiftKeys = collectKeys()

    // Shift floating origin by 600 m and rebuild around alpsS: every tree & clearing must be identical!
    const delta = spline.recenterOriginImmediate(alpsS + 600)
    forest.applyOriginShift(delta)
    forest.rebuildAround(alpsS, spline.sampleLocal(alpsS).pos)
    expect(collectKeys()).toEqual(beforeShiftKeys)

    // Compare against an open plain / steppe transect (kazakh-steppe): much fewer far trees & no tall wall
    const steppeLeg = GLOBAL_LEGS.find((l) => GLOBAL_STATIONS[l.fromStationIndex].region === 'kazakh-steppe')!
    const steppeS = steppeLeg.startS + steppeLeg.lengthM * 0.5
    spline.rebaseToS(steppeS)
    spline.recenterOriginImmediate(steppeS)
    forest.rebuildAround(steppeS, spline.sampleLocal(steppeS).pos)
    const steppeAudit = forest.auditGroundContact()
    expect(steppeAudit.floatingTreeCount).toBe(0)
    expect(steppeAudit.checkedTrees).toBeLessThan(audit.checkedTrees * 0.5)

    forest.dispose()
  }, 30_000)
})
