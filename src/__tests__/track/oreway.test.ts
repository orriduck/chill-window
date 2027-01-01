import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MEASURED_LINES } from '../../generated/lines'
import { GLOBAL_LEGS, getGlobalStationById, getStationStopS, LEG_GRID_M } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { evaluateElevation } from '../../world/WorldSpline'
import { isStationOpen } from '../../world/openStations'

const line = MEASURED_LINES.find(l => l.id === 'sept-iles-oreway')!
const leg = GLOBAL_LEGS.find(l => l.fromStationId === 'sept-iles')!

describe('Sept-Îles to the real Oreway main line', () => {
  it('hands the next survey the same mapped node and opens the stop at the end of the line', () => {
    const stop = getGlobalStationById('oreway')
    const kit = JSON.parse(readFileSync('public/stations/oreway.json', 'utf8'))
    const card = JSON.parse(readFileSync('docs/landscape/stations/osm/oreway.json', 'utf8'))
    expect([stop.latDeg, stop.lonDeg, stop.elevationM]).toEqual([52.569557, -65.8803277, 535])
    expect(card.resolved.osmId).toBe('node/1869232493')
    expect(card.frame.origin).toEqual([stop.latDeg, stop.lonDeg])
    expect(kit.travelBearingDeg).toBe(card.frame.travelBearingDeg)
    expect(card.frame.travelBearingDeg).toBe(320.6)
    expect(leg.toStationId).toBe('oreway')
    expect(isStationOpen(leg.toStationIndex)).toBe(true)
    expect(Math.abs(leg.lengthM - line.legM!)).toBeLessThan(LEG_GRID_M)
  })

  it('keeps the full climb in the ride and the north throat on the plateau', async () => {
    await loadScapes()
    const start = getStationStopS(leg.fromStationIndex + 1)
    const end = getStationStopS(leg.toStationIndex + 1)
    const platform = evaluateElevation(end)
    expect(platform - evaluateElevation(start)).toBeCloseTo(523, 0)
    expect(Math.abs(evaluateElevation(end + 10000) - platform)).toBeLessThan(180)
  })

  it('climbs the mapped canyon to the plateau and reaches the shared 535 m datum', async () => {
    const { cm, tunnels, bridges } = await line.loadProfile!()
    expect(cm[0]).toBe(0)
    expect(cm.at(-1)).toBe(52300)
    expect(Math.max(...cm) / 100 + 12).toBeGreaterThan(630)
    expect(Math.max(...cm.slice(1).map((h, i) => Math.abs(h - cm[i])))).toBeLessThanOrEqual(181)
    expect(tunnels).toHaveLength(2)
    expect(bridges).toHaveLength(10)
    for (const [a, b] of [...tunnels, ...bridges]) expect(a >= 0 && b > a && b < line.legM!).toBe(true)
  })
})
