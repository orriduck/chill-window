import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { uniform } from 'three/tsl'
import { afterAll, describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import {
  type KitExclusion,
  type KitPlacement,
  type KitPlacer,
  type StationKitData,
  buildRingB,
  buildRingBFar,
  newAcc
} from '../../world/stations/StationKitGeometry'
import { StationSurroundingsSystem, makePlacer } from '../../world/stations/StationSurroundings'
import {
  STATION_KIT_GROUND_BELOW_RAIL_M,
  STATION_KIT_IDS,
  stationKitTrees
} from '../../world/stations/stationKits'
import { terminusEndAlong } from '../../world/terminus'

/** docs/landscape/stations/VERIFY.md: P4 default caps and V5 (no pop or swap) for kit stations. */

/** Placer samples allowed between two yields of the kit build job (Zürich worst step: about 5,000). */
const STATION_KIT_STEP_SAMPLE_BUDGET = 8_000

function drain(g: Generator<void, void, void>): void {
  while (!g.next().done) {
    // run to completion
  }
}

describe('station surroundings system', () => {
  const rig = createAuditRig()
  afterAll(() => rig.dispose())
  const id = STATION_KIT_IDS[0]
  const stop = getStationStopS(getStationIndexById(id))

  it('levels the land of the kit city to the local track height, right up to the rail bed', () => {
    settleAuditRig(rig, stop)
    const p = rig.spline.sampleLocal(stop).worldPos
    const smp = rig.spline.sampleLocal(stop)
    for (const [d, angle] of [[600, 1.2], [1200, -1.4], [1800, 2.6]] as const) {
      const wx = p.x + Math.cos(angle) * d * smp.flatLeft.x - Math.sin(angle) * d * smp.tangent.x
      const wz = p.z + Math.cos(angle) * d * smp.flatLeft.z - Math.sin(angle) * d * smp.tangent.z
      const s = rig.surface.evaluateWorldSurface(wx, wz)
      expect(Math.abs(s.height - (s.trackElev - STATION_KIT_GROUND_BELOW_RAIL_M))).toBeLessThan(0.05)
      expect(Math.abs(rig.surface.sampleTerrainHeight(wx, wz) - s.height)).toBeLessThan(0.05)
    }
    for (const along of [-1500, -600, 900, 1700]) {
      const at = rig.spline.sampleLocal(stop + along)
      for (const lat of [-60, -20, 30, 120]) {
        const w = rig.surface.evaluateCorridorPoint(at, lat)
        expect(Math.abs(w.height - (at.worldPos.y - STATION_KIT_GROUND_BELOW_RAIL_M))).toBeLessThan(0.3)
      }
    }
  })

  it('loads near the stop, builds within the frame budget, reveals, and frees far away', async () => {
    settleAuditRig(rig, stop - 1500)
    const urls: string[] = []
    const sys = new StationSurroundingsSystem(rig.spline, rig.surface, { uDaylight: uniform(1), uWetness: uniform(0), uSnowCover: uniform(0) }, null, async (kitId) => {
      urls.push(kitId)
      return readFileSync(resolve('public/stations', `${kitId}.json`), 'utf8')
    })
    sys.update(stop - 40_000, 0.02)
    expect(urls).toHaveLength(0)
    sys.update(stop - 1500, 0.02)
    expect(urls).toHaveLength(1)
    await Promise.resolve()
    await new Promise((r) => setTimeout(r, 0))
    expect(sys.bootState(stop - 1500)).toEqual({ pending: true, progress: 0 })
    let frames = 0
    while (sys.getDiagnostics().stations[0]?.state !== 'ready' && frames < 5000) {
      sys.update(stop - 1500, 1 / 45)
      frames++
    }
    const d = sys.getDiagnostics().stations[0]
    expect(d.state).toBe('ready')
    expect(sys.bootState(stop - 1500)).toEqual({ pending: false, progress: 1 })
    expect(sys.bootState(stop + 60_000).pending).toBe(false)
    expect(d.worstStepSamples).toBeGreaterThan(0)
    expect(d.worstStepSamples).toBeLessThan(STATION_KIT_STEP_SAMPLE_BUDGET)
    for (let i = 0; i < 200; i++) sys.update(stop - 1500, 1 / 45)
    expect(sys.getDiagnostics().stations[0].reveal).toBe(1)
    const layout = sys.getLayout(id)!
    expect(layout.placements.length).toBeGreaterThan(10_000)
    expect(d.rings.A.triangles + d.rings.B.triangles + d.rings.C.triangles + d.rings.D.triangles).toBeLessThan(450_000)
    const trees = stationKitTrees()!
    expect(trees.length / 4).toBeGreaterThan(1_000)
    const anchor = rig.spline.sampleLocal(stop).worldPos.clone()
    const placer = makePlacer(rig.spline, rig.surface, stop, anchor)
    for (let i = 0; i < trees.length; i += 4) {
      expect(Math.abs(trees[i + 2] - stop)).toBeLessThan(3_000)
      const [ta, tl] = placer.track(trees[i] - anchor.x, trees[i + 1] - anchor.z)
      if (ta < terminusEndAlong(stop)) expect(Math.abs(tl)).toBeGreaterThan(4.4)
    }
    sys.update(stop + 40_000, 1 / 45)
    for (let i = 0; i < 200; i++) sys.update(stop + 40_000, 1 / 45)
    expect(sys.getDiagnostics().stations).toHaveLength(0)
    expect(stationKitTrees()).toBeNull()
    sys.dispose()
  }, { timeout: 120_000 })

  it('drops the kit at once on a jump away from it or when the spline frame moves, instead of fading it out', () => {
    settleAuditRig(rig, stop - 1500)
    const urls: string[] = []
    const sys = new StationSurroundingsSystem(rig.spline, rig.surface, { uDaylight: uniform(1), uWetness: uniform(0), uSnowCover: uniform(0) }, null, async (kitId) => {
      urls.push(kitId)
      return new Promise<string>(() => {})
    })
    sys.update(stop - 1500, 1 / 45)
    sys.dropUnlessNear(stop + 1500)
    expect(sys.getDiagnostics().stations).toHaveLength(1)
    sys.dropUnlessNear(stop + 5_000_000)
    expect(sys.getDiagnostics().stations).toHaveLength(0)
    expect(sys.group.children).toHaveLength(0)
    sys.update(stop - 1500, 1 / 45)
    expect(urls).toHaveLength(2)
    rig.spline.rebaseToS(stop + 20_000)
    sys.update(stop - 1500, 1 / 45)
    expect(urls).toHaveLength(3)
    expect(sys.getDiagnostics().stations).toHaveLength(1)
    // Rebasing at the exact same anchorS (e.g. when streamed track.bin arrives after a jump) must still rebuild the kit.
    const sameAnchor = rig.spline.getAnchorS()
    rig.spline.rebaseToS(sameAnchor)
    expect(rig.spline.getAnchorS()).toBe(sameAnchor)
    sys.update(stop - 1500, 1 / 45)
    expect(urls).toHaveLength(4)
    expect(sys.getDiagnostics().stations).toHaveLength(1)
    sys.dispose()
  })
})

describe('steep-hillside Ring B grounding and diagonal reserve-box clipping', () => {
  it('grounds every Ring B and Ring B Far building corner on steep hillsides with 0 floating > 0.5 m', () => {
    // Steep hillside + sharp cut-slope (60..240 m lateral rising from 0 m to 75 m, mimicking Üsküdar tunnel cut)
    const steepPlacer: KitPlacer = {
      fx: 0,
      fz: 1,
      lx: 1,
      lz: 0,
      track: (x, z) => [z, x],
      ground: (x) => {
        const absX = Math.abs(x)
        const h = absX <= 60 ? 0 : absX >= 240 ? 75 : ((absX - 60) / 180) * 75
        // Add a local 8 m cliff step at x = 120 to stress-test multi-corner drop across a single footprint
        const step = absX > 120 ? 8 : 0
        const y = h + step
        return { low: y, mid: y, high: y }
      },
      line: (along) => ({ x: 0, z: along, lx: 1, lz: 0 })
    }
    const ex: KitExclusion = { trackMinLeft: -12, trackMaxLeft: 8, trackEndAlong: Infinity, boxes: [], rails: [], ballast: [] }
    const bRows: number[][] = [
      // Straddles the steep 60..240 m slope and the x=120 cliff step at various angles/sizes
      [120, 100, 95, 130, 95, 130, 135, 100, 135],
      [90, 200, 62, 224, 70, 214, 118, 190, 110],
      [150, 300, 115, 340, 125, 330, 175, 290, 165],
      [80, 400, -145, 425, -135, 420, -90, 395, -100]
    ]
    const synthKit: StationKitData = {
      v: 1,
      id: 'synth-steep',
      name: 'Synth Steep',
      attribution: 'test',
      license: 'ODbL',
      travelBearingDeg: 0,
      platformSideInGame: 'right',
      tileM: 250,
      station: null,
      canopies: [],
      a: [],
      b: bRows,
      bf: bRows,
      c: [],
      d: [],
      roads: [],
      skyline: { far: [], outer: [], terrain: [] }
    }

    const bChunks = new Map<string, ReturnType<typeof newAcc>>()
    const out: KitPlacement[] = []
    drain(buildRingB(synthKit, steepPlacer, ex, 1000, bChunks, out))
    expect(out).toHaveLength(bRows.length)

    const farChunks = new Map<string, ReturnType<typeof newAcc>>()
    drain(buildRingBFar(synthKit, steepPlacer, ex, 1000, farChunks))

    const countFloating = (chunks: Map<string, ReturnType<typeof newAcc>>) => {
      let floating = 0
      let maxGap = -Infinity
      for (const acc of chunks.values()) {
        for (let i = 0; i < acc.pos.length / 3; i++) {
          if (acc.nrm[i * 3 + 1] !== 0) continue
          const y = acc.pos[i * 3 + 1]
          const top = acc.span[i * 2 + 1]
          if (y >= top - 0.1) continue
          const g = steepPlacer.ground(acc.pos[i * 3], acc.pos[i * 3 + 2])
          const gap = y - g.low
          if (gap > maxGap) maxGap = gap
          if (gap > 0.5) floating++
        }
      }
      return { floating, maxGap }
    }

    const nearRes = countFloating(bChunks)
    const farRes = countFloating(farChunks)
    expect(nearRes.floating).toBe(0)
    expect(nearRes.maxGap).toBeLessThan(0)
    expect(farRes.floating).toBe(0)
    expect(farRes.maxGap).toBeLessThan(0)
  })

  it('grounds reversing-terminus buildings on the lower branch when inbound and outbound tracks overlap (SE-QC-SKY-001)', async () => {
    const { readFileSync } = await import('node:fs')
    const { loadScapes } = await import('../../world/legScape')
    const { setStationKitTerrain } = await import('../../world/stations/stationKits')
    const { makePlacer } = await import('../../world/stations/StationSurroundings')
    const { WorldSpline } = await import('../../world/WorldSpline')
    const { UnifiedWorldSurface } = await import('../../world/UnifiedWorldSurface')
    await loadScapes()
    const raw = readFileSync('public/packs/stations/quebec-city/44c1335f63a0/terrain.bin')
    const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
    setStationKitTerrain('quebec-city', { cellM: 150, n: 121, h: new Int16Array(ab) })
    try {
      const stopS = 36355434
      // 110 km inbound: localXZ=[1729, -3406.7] previously snapped to outbound (+6182) at 28.08 m instead of inbound (~17.99 m).
      const spline = new WorldSpline(36344284)
      const surface = new UnifiedWorldSurface(spline)
      surface.ensureCacheAround(36344284)
      const anchor = spline.sampleLocal(stopS).worldPos.clone()
      const placer = makePlacer(spline, surface, stopS, anchor)

      const g110 = placer.ground(1729.0, -3406.7)
      expect(g110.low + anchor.y).toBeLessThan(20.0)
      expect(g110.mid + anchor.y).toBeLessThan(20.0)

      // 105 km inbound: localXZ=[102.3, -8013.3] previously snapped to outbound (+10868) at 67.35 m instead of inbound (~52.87 m).
      const g105 = placer.ground(102.3, -8013.3)
      expect(g105.low + anchor.y).toBeLessThan(56.0)
      expect(g105.mid + anchor.y).toBeLessThan(56.0)
    } finally {
      setStationKitTerrain('quebec-city', null)
    }
  })
})
