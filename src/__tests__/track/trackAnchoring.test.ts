import { describe, expect, it } from 'vitest'
import { portlandGeometry } from '../../world/boston/portland/geometry'
import { PortlandRoute } from '../../world/boston/portland/route'
import { getStationStopS, GLOBAL_STATIONS } from '../../world/GlobalRailNetwork'
import { LineLayer } from '../../world/lineTracks'
import { besideBranch, secondTrackAt, sharedWay } from '../../world/secondTrack'
import { terminusFoldForStop } from '../../world/terminus'
import { auditTrackNetwork } from '../../world/trackAudit'
import { WorldSpline } from '../../world/WorldSpline'
import { sample } from '../support/sample'

const source = (spline: WorldSpline) => ({ spline, outside: () => false, secondElsewhere: () => false })

describe('the running lines', () => {
  it('cover the whole line, once each, around every reversal', () => {
    for (const st of GLOBAL_STATIONS.filter((x) => x.reversal)) {
      const f = terminusFoldForStop(st.stationNumber, getStationStopS(st.stationNumber))!, layer = new LineLayer(source(new WorldSpline(f.foldS)))
      for (let s = f.foldS - 3_000; s < f.throatS + 3_000; s += 470) {
        const strands = layer.tiles(s - 960, s + 2_460, s, false).flatMap((t) => t.strands)
        for (let m = s - 950; m < s + 2_450; m += 7) {
          if (m > f.foldS - 1 && m < f.throatS) continue
          expect(strands.filter((k) => m >= k.from && m < k.to).length, `${st.id} ${m - f.foldS}`).toBe(1)
        }
      }
    }
  }, 60_000)

  it('keep a track on the right all the way where the branches part', () => {
    for (const st of GLOBAL_STATIONS.filter((x) => x.reversal)) {
      const f = terminusFoldForStop(st.stationNumber, getStationStopS(st.stationNumber))!, spline = new WorldSpline(f.foldS), way = sharedWay(spline, f)
      if (!way) continue
      for (const dir of [1, -1]) for (let d = way.from - 60, last = NaN, up = NaN; d < way.from + 280; d += 5) {
        const s = f.foldS + dir * d, p = spline.sampleLocal(s), b = besideBranch(spline, f, s, p.worldPos.x, p.worldPos.z), t = d < way.from ? { m: -b.left, up: way.level ? 0 : b.y - p.worldPos.y } : secondTrackAt(spline, s)!
        expect(t, `${st.id} ${dir * d}`).not.toBeNull()
        if (last === last) expect(Math.abs(t.m - last), `${st.id} ${dir * d}`).toBeLessThan(0.45)
        if (up === up) expect(Math.abs(t.up - up), `${st.id} ${dir * d}`).toBeLessThan(0.06)
        last = t.m
        up = t.up
      }
    }
  })

  it('draw both tracks of the branch that the train uses, without a gap', () => {
    const gaps: string[] = []
    for (const st of GLOBAL_STATIONS.filter((x) => x.reversal)) {
      const f = terminusFoldForStop(st.stationNumber, getStationStopS(st.stationNumber))!, spline = new WorldSpline(f.foldS), layer = new LineLayer(source(spline)), way = sharedWay(spline, f)
      if (!way) continue
      for (const dir of [1, -1]) {
        const at = f.foldS + dir * way.from
        const drawn = layer.tiles(f.foldS - way.from - 400, f.foldS + way.from + 400, at, false).filter((t) => t.strands.some((k) => [k.from, k.to].some((s) => Math.abs(Math.abs(s - f.foldS) - way.from) < 500) || t.fold)).flatMap((t) => {
          const { net, origin, own } = layer.network(t)
          return net.tracks.flatMap((k, i) => k.nodes.slice(1).flatMap((q, j) => (own(i, (q.along + k.nodes[j].along) / 2) ? [[k.nodes[j].x + origin[0], k.nodes[j].z + origin[2], q.x + origin[0], q.z + origin[2]]] : [])))
        })
        for (let d = way.from - 300; d < way.from + 280; d += 1.7) {
          const s = f.foldS + dir * d, p = spline.sampleLocal(s), b = besideBranch(spline, f, s, p.worldPos.x, p.worldPos.z)
          for (const m of [0, d < way.from ? -b.left : secondTrackAt(spline, s)!.m]) {
            const x = p.worldPos.x - p.flatLeft.x * m, z = p.worldPos.z - p.flatLeft.z * m
            const near = drawn.reduce((least, [x0, z0, x1, z1]) => {
              const dx = x1 - x0, dz = z1 - z0, t = Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)))
              return Math.min(least, Math.hypot(x - x0 - dx * t, z - z0 - dz * t))
            }, Infinity)
            if (near > 0.15) gaps.push(`${st.id} ${(dir * d).toFixed(0)} ${m.toFixed(1)} ${near.toFixed(2)}`)
          }
        }
      }
    }
    expect(gaps).toEqual([])
  }, 60_000)

  it('have no crossed sleepers, steps or beds over a rail in the whole game', () => {
    const faults: string[] = []
    let holes = 0
    for (const st of sample(GLOBAL_STATIONS, 10)) {
      const stop = getStationStopS(st.stationNumber), spline = new WorldSpline(stop), layer = new LineLayer(source(spline)), f = terminusFoldForStop(st.stationNumber, stop)
      const tiles = f ? layer.tiles(stop - 900, stop + 2_400, stop, false) : [-520, -300, 60, 220, 20_000].flatMap((d) => layer.tiles(stop + d, stop + d + 1, stop, false))
      for (const tile of tiles) {
        const r = auditTrackNetwork(layer.network(tile).net)
        holes += r.holes.length
        if (r.crossedSleepers.length || r.bedOverRail.length || r.steps.some(([, , h]) => h > 0.12)) faults.push(`${st.id} ${tile.key}`)
      }
    }
    expect(faults).toEqual([])
    expect(holes).toBeLessThan(40)
  }, 120_000)

  it.each([
    ['Allston', portlandGeometry.toe],
    ['Mountain Junction', portlandGeometry.junction]
  ])('closes rail and ballast seams exactly at the %s fork boundary with no overlap', (_, dist) => {
    const route = new PortlandRoute()
    route.leg = 'north'
    route.distance = dist
    const spline = new WorldSpline(route.forkS)
    spline.portland = route
    const layer = new LineLayer(source(spline))
    const forkS = route.forkS
    const tiles = layer.tiles(forkS - 300, forkS + 600, forkS, true)
    const forkTile = tiles.find((t) => t.key === 'fork')!
    expect(forkTile).toBeDefined()
    const northStrand = forkTile.strands.find((s) => s.leg === 'north')!
    const seamS = northStrand.to
    const nextTile = tiles.find((t) => t.key === `north${seamS}`)!
    expect(nextTile).toBeDefined()

    const spanBounds = (tile: typeof forkTile, trackPredicate: (second: boolean, rank: number) => boolean) => {
      const { net, own, sAt, second } = layer.network(tile)
      const byTrack = new Map<string, { min: number; max: number; spans: [number, number][] }>()
      for (const _ of net.lay({
        sink: (span) => {
          const mid = (span.p.along + span.q.along) / 2
          if (!own(span.track, mid) || !trackPredicate(second(span.track), span.track)) return null
          const key = second(span.track) ? 'second' : 'main'
          const s0 = sAt(span.track, span.p.along), s1 = sAt(span.track, span.q.along)
          const lo = Math.min(s0, s1), hi = Math.max(s0, s1)
          const cur = byTrack.get(key) ?? { min: Infinity, max: -Infinity, spans: [] }
          cur.min = Math.min(cur.min, lo)
          cur.max = Math.max(cur.max, hi)
          cur.spans.push([lo, hi])
          byTrack.set(key, cur)
          return null
        }
      })) void _
      return byTrack
    }

    // In fork tile, north tracks follow the west tracks (rank >= 2).
    const forkBounds = spanBounds(forkTile, (_second, rank) => rank >= 2)
    // In normal north tile, tracks are main (0) and second (1).
    const nextBounds = spanBounds(nextTile, () => true)

    for (const key of ['main', 'second']) {
      const a = forkBounds.get(key)!
      const b = nextBounds.get(key)!
      expect(a, `${key} fork bounds`).toBeDefined()
      expect(b, `${key} next bounds`).toBeDefined()
      expect(Math.abs(a.max - seamS), `${key} fork end gap`).toBeLessThan(1e-5)
      expect(Math.abs(b.min - seamS), `${key} next start gap`).toBeLessThan(1e-5)
      // No overlapping spans between fork and next tile across seamS.
      expect(a.max, `${key} overlap`).toBeLessThanOrEqual(b.min + 1e-6)
      // No internal duplicate/overlapping spans within each tile.
      for (const list of [a.spans, b.spans]) {
        const sorted = [...list].sort((x, y) => x[0] - y[0])
        for (let i = 1; i < sorted.length; i++) {
          expect(sorted[i][0], `${key} internal overlap`).toBeGreaterThanOrEqual(sorted[i - 1][1] - 1e-6)
        }
      }
    }
  })
})
