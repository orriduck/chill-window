import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  QAQORTOQ_ACCESS_ROAD,
  QAQORTOQ_CLEARANCES_M,
  QAQORTOQ_LOCKED_ANCHOR,
  QAQORTOQ_STATION_KIT
} from '../../world/greenland/qaqortoqPrinsChristianSund'

const osm = JSON.parse(readFileSync('docs/landscape/stations/osm/qaqortoq.json', 'utf8'))
const streets = JSON.parse(readFileSync('docs/landscape/stations/streets/qaqortoq.json', 'utf8'))
const kit = JSON.parse(readFileSync('docs/landscape/stations/provisional/qaqortoq.json', 'utf8'))

describe('Qaqortoq station access road and dry-land clearances', () => {
  it('connects the right-side forecourt exit into Qaqortoq main town streets (no isolated parking island)', () => {
    const start = QAQORTOQ_ACCESS_ROAD.coordinatesLatLon[0]
    const end = QAQORTOQ_ACCESS_ROAD.coordinatesLatLon.at(-1)!
    expect(QAQORTOQ_STATION_KIT.forecourtSide).toBe('right')
    expect(QAQORTOQ_ACCESS_ROAD.targetOsmWay).toBe('way/1203464259')
    expect(QAQORTOQ_ACCESS_ROAD.gradePct).toBeLessThan(2.0)
    expect(QAQORTOQ_ACCESS_ROAD.lengthM).toBeLessThan(60)
    expect(start).not.toEqual(end)

    const streetAccess = streets.ways.find((w: { id: string }) => w.id === 'virtual/qaqortoq-station-access')
    expect(streetAccess).toBeDefined()
    expect(streets.joins[0]).toMatchObject({
      way: 'virtual/qaqortoq-station-access',
      targetWay: 'way/1203464259',
      targetLatLon: end
    })

    // Confirm BFS reachability from way/1203464259 -> Poul Ibsensvej (way/299738388) -> Torvevej (way/510809304)
    const adj = new Map<string, Set<string>>()
    const nodeToWays = new Map<string, string[]>()
    for (const w of streets.ways as { id: string; pts: [number, number][] }[]) {
      adj.set(w.id, new Set())
      for (const [x, y] of w.pts) {
        const key = `${Math.round(x)},${Math.round(y)}`
        const list = nodeToWays.get(key) ?? []
        list.push(w.id)
        nodeToWays.set(key, list)
      }
    }
    for (const ids of nodeToWays.values()) {
      for (const a of ids) {
        for (const b of ids) {
          if (a !== b) adj.get(a)!.add(b)
        }
      }
    }
    const seen = new Set<string>(['virtual/qaqortoq-station-access'])
    const queue = ['virtual/qaqortoq-station-access']
    while (queue.length) {
      const u = queue.shift()!
      for (const v of adj.get(u) ?? []) {
        if (!seen.has(v)) {
          seen.add(v)
          queue.push(v)
        }
      }
    }
    expect(seen.has('way/1203464259')).toBe(true)
    expect(seen.has('way/299738388')).toBe(true)
    expect(seen.has('way/510809304')).toBe(true)
  })

  it('keeps the dry-land footprint clear of sea water, lakes, buildings, heliports and harbor lights', () => {
    expect(QAQORTOQ_CLEARANCES_M.coastlineMinSetback).toBeGreaterThanOrEqual(500)
    expect(QAQORTOQ_CLEARANCES_M.nearestLake).toBeGreaterThanOrEqual(50)
    expect(QAQORTOQ_CLEARANCES_M.nearestBuilding).toBeGreaterThanOrEqual(40)
    expect(QAQORTOQ_CLEARANCES_M.accessRoadMinBuilding).toBeGreaterThanOrEqual(20)
    expect(QAQORTOQ_CLEARANCES_M.qaqortoqHeliportBGJH).toBeGreaterThanOrEqual(1000)
    expect(QAQORTOQ_CLEARANCES_M.mittarfikQaqortoqBGQO).toBeGreaterThanOrEqual(4000)
    expect(QAQORTOQ_CLEARANCES_M.kongeBroFerryTerminal).toBeGreaterThanOrEqual(800)

    expect(osm.frame.origin).toEqual([QAQORTOQ_LOCKED_ANCHOR.lat, QAQORTOQ_LOCKED_ANCHOR.lon])
    expect(osm.frame.travelBearingDeg).toBe(QAQORTOQ_LOCKED_ANCHOR.travelBearingDeg)
    expect(kit.roads.length).toBeGreaterThanOrEqual(150)
    for (const row of kit.roads) {
      expect(row.length).toBeGreaterThanOrEqual(7)
      expect((row.length - 3) % 2).toBe(0)
      expect(row[2]).toBeGreaterThan(0)
    }
  })
})
