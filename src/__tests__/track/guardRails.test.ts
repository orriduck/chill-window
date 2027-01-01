import { beforeAll, describe, expect, it } from 'vitest'
import { guardOffset, guardShapeAt, judgeBridges } from '../../world/guardRails'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { LineLayer, RAIL_FLOATS } from '../../world/lineTracks'
import { surveyedLines } from '../../world/surveyedRail'
import { GAUGE_HALF_M, RAIL_FOOT_HALF_M, STEEL_GUARD } from '../../world/trackSection'
import { WorldSpline } from '../../world/WorldSpline'

const stop = (id: string) => getStationStopS(getStationIndexById(id))

/** Guard rails of the line from `from` to `to`: distance along, metres from the nearest track centre, height over the rail top. */
async function guards(from: number, to: number) {
  const spline = new WorldSpline(from), layer = new LineLayer({ spline, outside: () => false, secondElsewhere: () => false })
  const lay = () => layer.tiles(from, to, from, false).flatMap((tile) => {
    const steps = layer.lay(tile), { nodes } = { nodes: layer.network(tile).net.tracks.map((t) => t.nodes) }
    for (;;) {
      const { done, value } = steps.next()
      if (!done) continue
      const { rail, origin } = value!, out: { track: number; x: number; z: number; off: number; y: number }[] = []
      for (let o = 0; o < rail.length; o += RAIL_FLOATS) {
        if (rail[o + 6] !== STEEL_GUARD) continue
        let best = { track: 0, off: Infinity, y: 0 }
        nodes.forEach((list, track) => {
          for (let i = 1; i < list.length; i++) {
            const p = list[i - 1], q = list[i], dx = q.x - p.x, dz = q.z - p.z, t = ((rail[o] - p.x) * dx + (rail[o + 2] - p.z) * dz) / (dx * dx + dz * dz)
            if (t < -0.02 || t > 1.02) continue
            const lat = (rail[o] - p.x - dx * t) * p.px + (rail[o + 2] - p.z - dz * t) * p.pz
            if (Math.abs(lat) < Math.abs(best.off)) best = { track, off: lat, y: rail[o + 1] - (p.y + (q.y - p.y) * t + lat * (p.cant ?? 0)) }
          }
        })
        out.push({ ...best, x: rail[o] + origin[0], z: rail[o + 2] + origin[2] })
      }
      return out
    }
  })
  lay()
  // The list of bridge models arrives on its own.
  await new Promise((done) => setTimeout(done, 50))
  layer.forgetGuardRails()
  return lay()
}

describe('guard rails on bridges', () => {
  beforeAll(loadScapes)

  it.each([['the Fox River truss at Aurora', stop('galesburg') + 199_780, 220], ['the Rhine truss at Buchs', stop('sargans') + 16_340, 380]])('stand on both tracks of %s, clear of the running rails and never above them', async (_, from, length) => {
    const all = await guards(from, from + length)
    for (const track of [0, 1]) expect(all.filter((v) => v.track === track).length).toBeGreaterThan(200)
    for (const v of all) {
      expect(Math.abs(v.off) + RAIL_FOOT_HALF_M).toBeLessThan(GAUGE_HALF_M)
      expect(v.y).toBeLessThan(0)
      expect(v.y).toBeGreaterThan(-0.186)
    }
  })

  it('close to a point at both ends, wider apart in North America', () => {
    for (const [id, gap] of [['omaha', 0.305], ['sargans', 0.18]] as const) {
      const shape = guardShapeAt(stop(id) + 20_000)
      expect(guardOffset(shape, 0)).toBeLessThan(0.04)
      expect(GAUGE_HALF_M - 0.072 - guardOffset(shape, 40)).toBeCloseTo(gap, 2)
    }
  })

  it('leave out the bridges that photos show without them', async () => {
    const at = async (id: string, metre: number) => { const l = surveyedLines().find((x) => x.line.id === id)!; return judgeBridges(l, (await l.line.landmarks?.()) ?? []).find((b) => b.from < metre && b.to > metre)?.picked }
    expect(await at('providence-boston', 45_347)).toBe(false)
    expect(await at('sargans-innsbruck', 110_330)).toBe(false)
  })
})
