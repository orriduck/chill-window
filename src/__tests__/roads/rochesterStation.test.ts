import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { GLOBAL_LEGS, getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { crossingsOf } from '../../world/crossings'
import { legLineAt, loadScapes } from '../../world/legScape'
import { bridgesWithoutOpening, legStructures } from '../../world/regions/LegStructures'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import { blocked, buildRingA, buildRingB, type KitPlacement, newAcc } from '../../world/stations/StationKitGeometry'
import { makePlacer, stationExclusion } from '../../world/stations/StationSurroundings'

beforeAll(async () => { await loadScapes() })

it('leaves openings for nine streets and both Genesee channels under the Rochester approaches', () => {
  for (const [from, centres] of [
    ['buffalo-depew', [96969, 97157, 97167, 97247, 97391, 97476, 97688, 97695, 97922, 97931]],
    ['rochester', [158, 293, 617, 804]]
  ] as const) {
    const leg = GLOBAL_LEGS.find(l => l.fromStationId === from)!
    const { line } = legLineAt((leg.startS + leg.endS) / 2, 0)!
    const crossings = crossingsOf(line.crossings)
    const bridges = legStructures(leg).filter(b => b.kind === 'bridge')
    for (const m of centres) {
      const crossing = crossings.find(c => Math.abs(c.points[c.mid].past - m) < 2)
      expect(crossing?.points[crossing.mid].h, from + ' clearance at ' + m).toBeLessThan(-5)
      expect(bridges.some(b => b.startM < m && b.endM > m), from + ' at ' + m).toBe(true)
    }
    expect(bridgesWithoutOpening(leg).filter(([a, b]) => from === 'rochester' ? a < 1200 : b > 96760)).toEqual([])
  }
})

it('keeps the industrial frontage east of Rochester while reserving the house and platform', () => {
  const kit = JSON.parse(readFileSync('public/stations/rochester.json', 'utf8'))
  const rig = createAuditRig()
  const s = getStationStopS(getStationIndexById('rochester'))
  settleAuditRig(rig, s)
  const placer = makePlacer(rig.spline, rig.surface, s, rig.spline.sampleLocal(s).worldPos.clone())
  const ex = stationExclusion('rochester', s)
  const out: KitPlacement[] = []
  Array.from(buildRingA(kit, placer, ex, newAcc(), out, { stationBuilding: false }))
  for (const i of [846, 849, 1201]) Array.from(buildRingB(kit, placer, ex, 200, new Map(), out, [kit.b[i]], i))
  expect(out.map(p => p.ring + p.index)).toEqual(expect.arrayContaining(['A49', 'B846', 'B849', 'B1201']))
  expect(blocked([[0, -40], [10, -38]], ex)).toBe(true)
  expect(blocked([[-140, -6], [-135, -3]], ex)).toBe(true)
})
