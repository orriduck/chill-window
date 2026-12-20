import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { createAuditRig, settleAuditRig } from '../world/regions/RegionWorldAudit'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { makePlacer, stationExclusion } from '../world/stations/StationSurroundings'
import { STATION_KIT_IDS, STATION_KIT_PREVIEW_IDS } from '../world/stations/stationKits'
import { BED_TOE_HALF_M, JOIN_TOL_M, RAIL_STACK_M, buildKitTrackGraph, type KitTrackGraph } from '../world/stations/kitTrackGraph'

/**
 * Track connection gate for every station kit (the fan-out relies on it): each drawn OSM track ends at a junction with
 * another drawn track, on a game track through a turnout, at a crossing, at the kit edge, or at a real dead end with a
 * buffer stop. No open cut, no gap or overlap at a join, no bed on the game ballast outside a turnout.
 */
const KIT_IDS = [...STATION_KIT_IDS, ...STATION_KIT_PREVIEW_IDS]
const KIT_RAIL_RADIUS_M = 2000
/** A turnout must meet its game track within this (m), in position and in rail height. */
const TURNOUT_TOL_M = 0.05

describe.each(KIT_IDS)('track connections at %s', (id) => {
  const rig = createAuditRig()
  afterAll(() => rig.dispose())
  const stop = getStationStopS(getStationIndexById(id))
  settleAuditRig(rig, stop)
  const anchor = rig.spline.sampleLocal(stop).worldPos.clone()
  const placer = makePlacer(rig.spline, rig.surface, stop, anchor)
  const ex = stationExclusion(id, stop)
  const kit = JSON.parse(readFileSync(resolve('public/stations', `${id}.json`), 'utf8'))
  const g = { runs: [], buffers: [], stats: null } as unknown as KitTrackGraph
  const job = buildKitTrackGraph(kit.rails ?? [], placer, ex, KIT_RAIL_RADIUS_M, g)
  while (!job.next().done) {
    // run to completion
  }
  const ends = g.runs.flatMap((r) => [
    { kind: r.ends[0], p: r.pts[0], run: r },
    { kind: r.ends[1], p: r.pts[r.pts.length - 1], run: r }
  ])

  it('leaves no open cut: every end is a junction, turnout, crossing, kit edge or dead end', () => {
    expect(g.runs.length).toBeGreaterThan(1) // compact rural HSR/border stations on straight main lines (edirne: 12, izmit: 9, yozgat: 2 runs)
    expect(ends.filter((e) => e.kind === 'cut').map((e) => `ga ${e.p.ga.toFixed(0)} gl ${e.p.gl.toFixed(1)}`)).toEqual([])
  })

  it('meets another drawn track at every junction, with no gap and no step', () => {
    const segs = g.runs.flatMap((r) => r.pts.slice(1).map((b, i) => ({ r, a: r.pts[i], b })))
    for (const e of ends.filter((x) => x.kind === 'junction')) {
      let best = Infinity
      let dy = Infinity
      for (const s of segs) {
        if (s.r === e.run) continue
        const ux = s.b.x - s.a.x, uz = s.b.z - s.a.z
        const t = Math.max(0, Math.min(1, ((e.p.x - s.a.x) * ux + (e.p.z - s.a.z) * uz) / (ux * ux + uz * uz || 1)))
        const d = Math.hypot(e.p.x - s.a.x - ux * t, e.p.z - s.a.z - uz * t)
        if (d < best) (best = d), (dy = Math.abs(e.p.y - (s.a.y + (s.b.y - s.a.y) * t)))
      }
      expect(best, `junction gap at ga ${e.p.ga.toFixed(0)}`).toBeLessThan(JOIN_TOL_M)
      expect(dy, `junction step at ga ${e.p.ga.toFixed(0)}`).toBeLessThan(0.15)
    }
  })

  it('lands every turnout on a game track centre line at the game rail height', () => {
    for (const e of ends.filter((x) => x.kind === 'turnout')) {
      const [ga, gl] = placer.track(e.p.x, e.p.z)
      const tracks = ex.rails.filter((r) => ga >= r.along0 && ga <= r.along1).map((r) => r.left)
      const off = Math.min(...tracks.map((t) => Math.abs(gl - t)))
      expect(off, `turnout at ga ${ga.toFixed(0)} gl ${gl.toFixed(2)}`).toBeLessThan(TURNOUT_TOL_M)
      const railY = placer.railY ? placer.railY(e.p.x, e.p.z, ga)! : placer.line(ga).y!
      expect(Math.abs(e.p.y + RAIL_STACK_M - railY), `turnout rail height at ga ${ga.toFixed(0)}`).toBeLessThan(TURNOUT_TOL_M)
    }
  })

  it('puts a buffer stop on every dead end and draws no bed on the game ballast outside a turnout', () => {
    expect(g.buffers.length).toBe(ends.filter((e) => e.kind === 'dead-end').length)
    expect(g.stats.ballastOverlaps).toBe(0)
    for (const r of g.runs) {
      const len = r.pts[r.pts.length - 1].along
      expect(len, 'no drawn sliver shorter than 30 m with an open end').toBeGreaterThanOrEqual(r.ends.some((e) => e === 'turnout' || e === 'crossing') ? 30 - 1e-6 : 0)
    }
    expect(BED_TOE_HALF_M).toBeGreaterThan(2)
  })

  it('never floats a bed: its shoulders reach the lowest terrain ring', () => {
    for (const r of g.runs)
      for (const p of r.pts) {
        const low = placer.ground(p.x, p.z).low
        expect(p.y + p.toe, `bed toe above the ground at ga ${p.ga.toFixed(0)}`).toBeLessThanOrEqual(low + 1e-6)
      }
  })
})
