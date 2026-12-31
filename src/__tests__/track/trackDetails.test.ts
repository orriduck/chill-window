import { describe, expect, it } from 'vitest'
import { switchGear } from '../../stations/turnoutHardware'
import { GLOBAL_STATIONS, getStationStopS } from '../../world/GlobalRailNetwork'
import { LineLayer } from '../../world/lineTracks'
import { SLEEPER_POSE } from '../../world/trackSection'
import { beamStyleAt } from '../../world/trackside/catenaryBeamSites'
import { hasPoleLine } from '../../world/trackside/UtilityPoles'
import { WorldSpline } from '../../world/WorldSpline'

const stop = (id: string) => getStationStopS(GLOBAL_STATIONS.findIndex((st) => st.id === id) + 1)

function pitches(at: number): number[] {
  const layer = new LineLayer({ spline: new WorldSpline(at), outside: () => false, secondElsewhere: () => false }), ties: [number, number][] = []
  const tiles = layer.tiles(at, at + 180, at, false).sort((a, b) => a.strands[0].from - b.strands[0].from)
  for (const tile of tiles) for (const steps = layer.lay(tile);;) {
    const { done, value } = steps.next()
    if (!done) continue
    for (const list of [value!.timber, value!.concrete]) for (let o = 0; o < list.length; o += SLEEPER_POSE) ties.push([list[o] + value!.origin[0], list[o + 2] + value!.origin[2]])
    break
  }
  return ties.map(([x, z], i) => Math.min(...ties.flatMap(([a, b], j) => (i === j ? [] : [Math.hypot(a - x, b - z)]))))
}

describe('what stands on which line', () => {
  it('ties lie 19.5 in apart in North America and 0.6 m elsewhere, also from one piece of line to the next', () => {
    for (const [s, m] of [[32_591_550, 0.496], [22_470, 0.6], [stop('new-haven-union') + 40_000, 0.6]]) for (const gap of pitches(s)) expect(Math.abs(gap - m)).toBeLessThan(0.02)
  })

  it('old beams stand west of New Haven, portals in the mapped places east of it, and none in other countries', () => {
    expect(beamStyleAt(stop('new-haven-union') - 40_000)).toBe('lattice')
    expect(beamStyleAt(stop('new-haven-union') + 40_000)).toBeNull()
    expect(beamStyleAt(stop('new-haven-union') + 86_000)).toBe('portal')
    for (const s of [22_470, 371_970, 32_591_550, stop('boston-south') + 5_000]) expect(beamStyleAt(s)).toBeNull()
  })

  it('Boston to Portland has poles only where the map shows wires', () => {
    const from = stop('boston-south'), to = stop('portland-me')
    let m = 0
    for (let s = from; s < to; s += 20) if (hasPoleLine(s)) m += 20
    expect(m).toBeGreaterThan(2_800)
    expect(m).toBeLessThan(3_800)
  })

  it('side tracks in North America are worked by hand, and Alpine switches are heated', () => {
    expect(switchGear('USA', false, false).drive).toBe('stand')
    expect(switchGear('USA', false, true)).toEqual({ drive: 'machine', heat: 'gas' })
    expect(switchGear('Austria', true, false)).toEqual({ drive: 'machine', heat: 'electric' })
    expect(switchGear('Kazakhstan', true, true).heat).toBeUndefined()
  })
})
