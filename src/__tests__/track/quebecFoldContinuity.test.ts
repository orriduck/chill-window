import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { LineLayer } from '../../world/lineTracks'
import { setRealTrackLine } from '../../world/realTrack'
import { besideBranch } from '../../world/secondTrack'
import { WorldSpline } from '../../world/WorldSpline'

beforeAll(async () => {
  await loadScapes()
  const line = JSON.parse(readFileSync('docs/landscape/stations/osm/quebec-city.line.json', 'utf8'))
  setRealTrackLine('quebec-city', { terminus: line.terminus, inbound: line.inbound.kappa, outbound: line.outbound.kappa })
})

it('keeps the neighbouring return track at the travelled rail height through the Québec throat', () => {
  const stop = getStationStopS(getStationIndexById('quebec-city')), spline = new WorldSpline(stop)
  const layer = new LineLayer({ spline, outside: () => false, secondElsewhere: () => false })
  const tile = layer.tiles(stop - 414 - 2460, stop - 414 + 960, stop - 414, false).find((t) => t.fold)!
  const { net, origin } = layer.network(tile), fold = tile.fold!
  // The eastbound yard lead splits again after the crossover. Only one
  // continuous piece should carry the train through the throat itself.
  const through = net.tracks.filter((t) => {
    if (!('s0' in t) || !('second' in t) || t.second || Number(t.s0) <= fold.foldS) return false
    return t.nodes.some(n => Math.abs(Number(t.s0) + n.along - fold.throatS) < 1)
  })
  expect(through).toHaveLength(1)
  const track = through[0] as typeof through[number] & { s0: number }
  const throat = spline.sampleLocal(fold.throatS).worldPos
  expect(Math.abs(throat.y - besideBranch(spline, fold, fold.throatS, throat.x, throat.z).y)).toBeLessThan(0.01)
  for (const _ of net.lay({ sink: () => null })) void _
  const nodes = track.nodes.filter((n) => Math.abs(track.s0 + n.along - fold.throatS) < 40)
  expect(nodes.length).toBeGreaterThan(5)
  for (const n of nodes) {
    const s = track.s0 + n.along, p = spline.sampleLocal(s), other = besideBranch(spline, fold, s, p.worldPos.x, p.worldPos.z)
    expect(Math.abs(n.y + origin[1] - other.y)).toBeLessThan(0.01)
  }
  for (let i = 1; i < nodes.length; i++) {
    expect(Math.abs(nodes[i].y - nodes[i - 1].y) / (nodes[i].along - nodes[i - 1].along)).toBeLessThan(0.02)
  }
})
