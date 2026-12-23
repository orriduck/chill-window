import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three/webgpu'
import { afterAll, describe, expect, it } from 'vitest'
import { computeStationYardLayout, clipPlatformSpan, ZURICH_SURVEYED_TRACKS } from '../stations/StationYardArchitect'
import { buildYardTrackGeometry, rigidYardLine, yardTrackGraphFor } from '../stations/yardTrackGeometry'
import {
  KIT_TURNOUT_MIN_SPACING_M,
  MAX_KIT_TURNOUT_SITES,
  THROAT_PRIORITY_RADIUS_M,
  TURNOUT_GAUGE_M,
  TURNOUT_TRIS_PER_SITE,
  detectKitTurnoutSites,
  detectYardTurnoutSites,
  emitTurnoutHardware,
  type TurnoutGeometrySink,
  type TurnoutPartKind,
  type TurnoutSite
} from '../stations/turnoutHardware'
import { getStationIndexById, getStationPlatformSide, getStationStopS } from '../world/GlobalRailNetwork'
import { createAuditRig, settleAuditRig } from '../world/regions/RegionWorldAudit'
import { buildRails, newAcc, type KitRailStats } from '../world/stations/StationKitGeometry'
import { makePlacer, stationExclusion } from '../world/stations/StationSurroundings'
import { RAIL_STACK_M, buildKitTrackGraph, gameTracksAt, type KitTrackGraph } from '../world/stations/kitTrackGraph'
import { terminusFoldForStop } from '../world/terminus'

function drain(gen: Generator<void, void, void>): void {
  while (!gen.next().done) {
    // run to completion
  }
}

describe('procedural throat turnout hardware', () => {
  it('emits complete low-poly turnout hardware (blades, rods, V-frog, wings, check rails, point machine) with exact triangle budget and upward/vertical winding', () => {
    const site: TurnoutSite = {
      kind: 'yard',
      toeX: 0,
      toeY: 0,
      toeZ: 0,
      bedY: -0.17,
      fx: 0,
      fz: 1,
      lx: 1,
      lz: 0,
      branchSign: 1,
      frogDistM: 18,
      bladeLenM: 6.5,
      distFromStopM: 60,
      offsetAt: (s) => (s / 18) * TURNOUT_GAUGE_M
    }

    const parts = new Set<TurnoutPartKind>()
    let minBoxY = Infinity
    let maxBoxY = -Infinity
    let maxCheckY = -Infinity
    let minCheckS = Infinity
    let maxCheckS = -Infinity
    let downwardHorizTris = 0

    const sink: TurnoutGeometrySink = {
      quad(a, b, c, d, n, part) {
        parts.add(part)
        const verts = [a, b, c, d]
        if (part === 'box' || part === 'box-lid') {
          for (const v of verts) {
            minBoxY = Math.min(minBoxY, v[1])
            maxBoxY = Math.max(maxBoxY, v[1])
          }
        }
        if (part === 'check') {
          for (const v of verts) {
            maxCheckY = Math.max(maxCheckY, v[1])
            minCheckS = Math.min(minCheckS, v[2])
            maxCheckS = Math.max(maxCheckS, v[2])
          }
        }
        if (n[1] > 0.5) {
          for (const [u, v, w] of [
            [a, b, c],
            [a, c, d]
          ]) {
            const ax = v[0] - u[0], az = v[2] - u[2]
            const bx = w[0] - u[0], bz = w[2] - u[2]
            if (Math.abs(az * bx - ax * bz) < 1e-8) downwardHorizTris++
          }
        } else {
          // Every side wall must be strictly vertical (normal.y === 0)
          expect(Math.abs(n[1])).toBeLessThan(1e-6)
        }
      }
    }

    const tris = emitTurnoutHardware(site, sink)
    expect(tris).toBe(TURNOUT_TRIS_PER_SITE)
    expect(parts).toEqual(new Set<TurnoutPartKind>(['blade', 'rod', 'frog', 'wing', 'check', 'box', 'box-lid']))
    expect(downwardHorizTris).toBe(0)
    // Point-machine box must be grounded into ballast (below bedY) and low-profile (below car skirt)
    expect(minBoxY).toBeLessThan(site.bedY - 0.04)
    expect(maxBoxY).toBeLessThan(site.toeY + 0.12)
    // Check rails sit opposite the V-frog and stand proud of rail top
    expect(maxCheckY).toBeGreaterThan(site.toeY + 0.02)
    expect(minCheckS).toBeLessThan(site.frogDistM - 1.5)
    expect(maxCheckS).toBeGreaterThan(site.frogDistM + 1.5)
  })

  it('keeps the surveyed Zürich HB tracks clear of the platforms they serve', () => {
    const [track11, track12] = ZURICH_SURVEYED_TRACKS.sidings
    const halfCar = 1.45
    expect(track11.x - halfCar).toBeGreaterThan(5.95)
    expect(track12.x + halfCar).toBeLessThan(13.8)
    expect(track12.x - track11.x).toBeGreaterThan(3.5)
  })

  it('merges yard turnout hardware directly into YardTrackRails with 0 extra draw calls and platform clearance', () => {
    const mat = new THREE.MeshBasicMaterial()
    const mats = {
      yardBallastMat: mat,
      yardTrackBedMat: mat,
      brushedSteelMat: mat,
      yardSleeperMat: mat
    }

    // Through hub (8 turnouts)
    const hub = computeStationYardLayout('hub', 1)
    const hubGraph = yardTrackGraphFor(hub)
    const hubLine = rigidYardLine(hub)
    const hubRoot = new THREE.Group()
    buildYardTrackGeometry(hubRoot, hubGraph, hubLine, mats)

    // Exact 4 meshes: YardTrackShoulders, YardTrackBeds, YardTrackRails, YardSleepers -> 0 extra draw calls
    expect(hubRoot.children.map((c) => c.name)).toEqual([
      'YardTrackShoulders',
      'YardTrackBeds',
      'YardTrackRails',
      'YardSleepers'
    ])
    const yardSites = detectYardTurnoutSites(hubGraph, hubLine, -0.17)
    expect(yardSites).toHaveLength(8)
    expect(yardSites.length * TURNOUT_TRIS_PER_SITE).toBe(1264)

    // Verify every yard turnout toe & point-machine box clears every extra platform
    for (const site of yardSites) {
      const boxX = site.toeX + site.lx * site.branchSign * (TURNOUT_GAUGE_M * 0.5 + 1.15)
      const boxZ = site.toeZ + site.fz * 0.7
      for (const p of hub.extraPlatforms) {
        const x0 = p.centerX - p.width * 0.5, x1 = p.centerX + p.width * 0.5
        const z0 = p.centerZ - p.length * 0.5, z1 = p.centerZ + p.length * 0.5
        const clips = boxZ > z0 && boxZ < z1 && boxX + 0.25 > x0 && boxX - 0.25 < x1
        expect(clips, `point machine at (${boxX.toFixed(1)}, ${boxZ.toFixed(1)}) clips platform`).toBe(false)
      }
    }

    // Terminus hub (4 turnouts)
    const term = computeStationYardLayout('hub', 1)
    const zIdx = getStationIndexById('zurich-hb')
    const zStop = getStationStopS(zIdx)
    const fold = terminusFoldForStop(zIdx, zStop)!
    term.terminusEndZ = fold.foldS - zStop - 1.5
    term.extraPlatforms = term.extraPlatforms.map((p) => ({
      ...p,
      ...clipPlatformSpan(p.centerZ, p.length, term.terminusEndZ)
    }))
    const termGraph = yardTrackGraphFor(term)
    const termRoot = new THREE.Group()
    buildYardTrackGeometry(termRoot, termGraph, rigidYardLine(term), mats)
    expect(termRoot.children).toHaveLength(4)
    expect(detectYardTurnoutSites(termGraph, rigidYardLine(term), -0.17)).toHaveLength(4)

    mat.dispose()
  })

  it('ignores collinear OSM way splits and deduplicates close kit junctions', () => {
    const straightRunA = {
      way: 0,
      pts: [
        { x: 0, z: 0, y: 0, toe: -0.1, along: 0, ga: 0, gl: 0 },
        { x: 0, z: 40, y: 0, toe: -0.1, along: 40, ga: 40, gl: 0 }
      ],
      ends: ['dead-end', 'junction'] as ['dead-end', 'junction']
    }
    const straightRunB = {
      way: 0,
      pts: [
        { x: 0, z: 40, y: 0, toe: -0.1, along: 0, ga: 40, gl: 0 },
        { x: 0, z: 80, y: 0, toe: -0.1, along: 40, ga: 80, gl: 0 }
      ],
      ends: ['junction', 'dead-end'] as ['junction', 'dead-end']
    }
    const divergingBranch = {
      way: 0,
      pts: [
        { x: 0, z: 20, y: 0, toe: -0.1, along: 0, ga: 20, gl: 0 },
        { x: 3.5, z: 40, y: 0, toe: -0.1, along: 20.3, ga: 40, gl: 3.5 },
        { x: 7.0, z: 60, y: 0, toe: -0.1, along: 40.6, ga: 60, gl: 7.0 }
      ],
      ends: ['junction', 'dead-end'] as ['junction', 'dead-end']
    }
    const graph: KitTrackGraph = {
      runs: [straightRunA, straightRunB, divergingBranch],
      buffers: [],
      stats: {
        ways: 3,
        runs: 3,
        snapped: 0,
        droppedSlivers: 0, blockedBuffers: 0,
        ends: { junction: 3, turnout: 0, crossing: 0, 'kit-edge': 0, 'dead-end': 3, cut: 0 },
        maxTurnoutErrM: 0,
        ballastOverlaps: 0
      }
    }
    const placer = { line: (along: number) => ({ x: 0, z: along, lx: 1, lz: 0, y: 0.62 }) }
    const sites = detectKitTurnoutSites(graph, placer, (p) => ({ bedY: p.y + 0.46, railTopY: p.y + 0.63 }))
    expect(sites).toHaveLength(1)
    expect(sites[0].kind).toBe('kit-junction')
    expect(sites[0].toeZ).toBeCloseTo(20, 3)
    expect(sites[0].distFromStopM).toBeLessThanOrEqual(THROAT_PRIORITY_RADIUS_M)
  })
})

describe('kit throat turnouts and beyneu SE wye regression', () => {
  const rig = createAuditRig()
  afterAll(() => rig.dispose())

  it.each(['zurich-hb', 'wien-hbf'])('merges bounded kit throat turnout hardware at %s with 0 downward faces', (id) => {
    const idx = getStationIndexById(id)
    const stop = getStationStopS(idx)
    settleAuditRig(rig, stop)
    const anchor = rig.spline.sampleLocal(stop).worldPos.clone()
    const placer = makePlacer(rig.spline, rig.surface, stop, anchor)
    const ex = stationExclusion(id, stop)
    const kit = JSON.parse(readFileSync(resolve('public/stations', `${id}.json`), 'utf8'))

    const acc = newAcc()
    const stats: KitRailStats = { bedM: 0, rail3dM: 0, sleepers3d: 0 }
    drain(buildRails(kit, placer, ex, acc, 2000, stats))

    expect(stats.turnoutSites).toBeGreaterThan(0)
    expect(stats.turnoutSites!).toBeLessThanOrEqual(MAX_KIT_TURNOUT_SITES)
    expect(stats.turnoutTris).toBe(stats.turnoutSites! * TURNOUT_TRIS_PER_SITE)

    // Combined yard + kit turnout hardware stays within the 6,000-tri per-station budget
    const layout = computeStationYardLayout('hub', getStationPlatformSide(idx) as 1 | -1)
    const fold = terminusFoldForStop(idx, stop)
    if (fold?.mode === 'terminus') layout.terminusEndZ = fold.foldS - stop - 1.5
    const yardTris = yardTrackGraphFor(layout).turnouts.length * TURNOUT_TRIS_PER_SITE
    expect(yardTris + stats.turnoutTris!).toBeLessThanOrEqual(6000)

    // Zero downward-facing triangles in the merged paved/rail accumulator
    let down = 0
    for (let t = 0; t < acc.idx.length; t += 3) {
      const [i0, i1, i2] = [acc.idx[t] * 3, acc.idx[t + 1] * 3, acc.idx[t + 2] * 3]
      const ax = acc.pos[i1] - acc.pos[i0], az = acc.pos[i1 + 2] - acc.pos[i0 + 2]
      const bx = acc.pos[i2] - acc.pos[i0], bz = acc.pos[i2 + 2] - acc.pos[i0 + 2]
      if (az * bx - ax * bz < -1e-6) down++
    }
    expect(down).toBe(0)
  })

  it('closes the beyneu SE wye switch gap cleanly and lands outbound turnouts at true outbound rail height', () => {
    const id = 'beyneu'
    const idx = getStationIndexById(id)
    const stop = getStationStopS(idx)
    settleAuditRig(rig, stop)
    const anchor = rig.spline.sampleLocal(stop).worldPos.clone()
    const placer = makePlacer(rig.spline, rig.surface, stop, anchor)
    const ex = stationExclusion(id, stop)
    const kit = JSON.parse(readFileSync(resolve('public/stations', `${id}.json`), 'utf8'))

    const g = { runs: [], buffers: [], stats: null } as unknown as KitTrackGraph
    drain(buildKitTrackGraph(kit.rails ?? [], placer, ex, 2000, g))

    // The SE wye curved track (way/921551057, a ~ -1383..-1250) must now join the game line as a smooth turnout
    // instead of stopping 12.6 m short with a buffer stop.
    const wyeRun = g.runs.find((r) =>
      r.pts.some((p) => {
        const a = p.x * placer.fx + p.z * placer.fz
        const l = p.x * placer.lx + p.z * placer.lz
        return a < -1230 && a > -1420 && l < -50
      })
    )
    expect(wyeRun, 'beyneu SE wye curved track run present').toBeDefined()
    expect(wyeRun!.ends.includes('turnout'), 'SE wye mouth promoted from dead-end to turnout').toBe(true)

    // No bogus buffer stop left at the SE wye switch mouth (~a=-1383, l=-18)
    const mouthBuffer = g.buffers.find((b) => {
      const a = b.x * placer.fx + b.z * placer.fz
      const l = b.x * placer.lx + b.z * placer.lz
      return a < -1340 && a > -1430 && Math.abs(l) < 35
    })
    expect(mouthBuffer).toBeUndefined()

    // Every beyneu turnout (including outbound SE wye & -1013/-1023 turnouts) lands on game centerline & true railY
    for (const r of g.runs) {
      for (const side of [0, 1] as const) {
        if (r.ends[side] !== 'turnout') continue
        const p = side === 0 ? r.pts[0] : r.pts[r.pts.length - 1]
        const [ga, gl] = placer.track(p.x, p.z)
        const tracks = gameTracksAt(ex, ga)
        expect(Math.min(...tracks.map((t) => Math.abs(gl - t)))).toBeLessThan(0.05)
        const trueRailY = placer.railY!(p.x, p.z, ga)!
        expect(Math.abs(p.y + RAIL_STACK_M - trueRailY)).toBeLessThan(0.05)
      }
    }
    expect(g.stats.ballastOverlaps).toBe(0)
  })

  it('enforces minimum spacing between emitted kit turnout sites', () => {
    const idx = getStationIndexById('wien-hbf')
    const stop = getStationStopS(idx)
    settleAuditRig(rig, stop)
    const anchor = rig.spline.sampleLocal(stop).worldPos.clone()
    const placer = makePlacer(rig.spline, rig.surface, stop, anchor)
    const ex = stationExclusion('wien-hbf', stop)
    const kit = JSON.parse(readFileSync(resolve('public/stations', 'wien-hbf.json'), 'utf8'))

    const g = { runs: [], buffers: [], stats: null } as unknown as KitTrackGraph
    drain(buildKitTrackGraph(kit.rails ?? [], placer, ex, 2000, g))
    const sites = detectKitTurnoutSites(g, placer, (p) => ({ bedY: p.y + 0.46, railTopY: p.y + 0.63 }))

    for (let i = 0; i < sites.length; i++) {
      for (let j = i + 1; j < sites.length; j++) {
        expect(Math.hypot(sites[i].toeX - sites[j].toeX, sites[i].toeZ - sites[j].toeZ)).toBeGreaterThanOrEqual(
          KIT_TURNOUT_MIN_SPACING_M - 1e-6
        )
      }
    }
  })
})
