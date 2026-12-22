import { readFileSync } from 'node:fs'
import { afterAll, describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { createAuditRig } from '../world/regions/RegionWorldAudit'
import { hasStationKit, kitDrawsStationHouse, STATION_DISTRICT_IDS, stationKitsInRange } from '../world/stations/stationKits'
import * as geometry from '../world/stations/StationKitGeometry'
// @ts-expect-error -- offline ESM pack builder has no TypeScript declaration
import { addDistrictDetails } from '../../tools/station-packs/districtDetails.mjs'
import { kitPathHits } from './support/stationRingsPath'

describe('mapped districts on the existing station route', () => {
  const rig = createAuditRig()
  afterAll(() => rig.dispose())

  it.each(['zurich-hb', ...STATION_DISTRICT_IDS])('bakes %s relief at the mapped footprints outside the running line', id => {
    const kit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
    const placed = kit.a.map((row: number[], index: number) => {
      const local = []
      for (let i = 5; i < row.length; i += 2) local.push([row[i] / 10, row[i + 1] / 10])
      return { ring: 'A', index, local }
    })
    const acc = geometry.newAcc()
    addDistrictDetails(kit, placed, { fx: 1, fz: 0, lx: 0, lz: 1, ground: () => ({ mid: 0 }) }, geometry, acc)
    expect(acc.idx.length).toBeGreaterThan(0)
    expect(acc.pos.every(Number.isFinite)).toBe(true)
    expect(acc.nrm.every(Number.isFinite)).toBe(true)
    // Decks may bridge the running line. Check the entire triangle, including
    // the undersides above the gantries and the full six-track Penn yard.
    let soffits = 0
    for (let i = 0; i < acc.idx.length; i += 3) {
      const left = acc.idx.slice(i, i + 3).map(v => acc.pos[3 * v + 2])
      const y = acc.idx.slice(i, i + 3).map(v => acc.pos[3 * v + 1])
      const penn = id === 'new-york-penn'
      const shanghai = id === 'shanghai-hongqiao'
      const min = penn ? -38 : shanghai ? -33 : -30
      const max = penn ? 7.8 : shanghai ? 15 : 30
      if (Math.min(...left) >= max || Math.max(...left) <= min) continue
      if ((!penn && !shanghai) || Math.min(...y) < (penn ? 8 : 11.5)) {
        throw new Error(`${id} centre crossing in triangle ${i / 3}`)
      }
      if (acc.nrm[3 * acc.idx[i] + 1] < -0.9) soffits++
    }
    if (id === 'new-york-penn' || id === 'shanghai-hongqiao') expect(soffits).toBeGreaterThan(0)
    const height = Math.max(...acc.pos.filter((_, i) => i % 3 === 1))
    if (id === 'paris-gare-de-lyon') expect(height).toBe(67)
    if (id === 'new-york-penn') {
      expect(height).toBe(316) // One Manhattan West, 303 m above the 13 m plaza.
      expect(acc.pos.some((v, i) => i % 3 === 1 && v === 128)).toBe(true) // New Yorker crown
    }
    if (id === 'boston-south') expect(height).toBe(180)
    if (kit.districtHall) expect(acc.nrm.some((n, i) => i % 3 === 1 && n < -0.9)).toBe(true)
  })

  it.each(STATION_DISTRICT_IDS)('streams %s without replacing its station or obstructing either approach', async id => {
    const stop = getStationStopS(getStationIndexById(id))
    expect(hasStationKit(id)).toBe(true)
    expect(kitDrawsStationHouse(id)).toBe(false)
    expect(stationKitsInRange(stop, 1).map(k => k.id)).toEqual([id])
    const kit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
    expect(kit.station).toBeNull()
    if (id === 'shanghai-hongqiao') {
      const card = JSON.parse(readFileSync(`docs/landscape/stations/osm/${id}.json`, 'utf8'))
      const ways = card.rails.map((r: { local: number[][] }) => r.local.flat().map(x => Math.round(10 * x)))
      expect(kit.rails).toHaveLength(21)
      for (const rail of kit.rails) expect(ways).toContainEqual(rail)
      expect(kit.districtDeparture).toHaveLength(8)
      expect(kit.districtDeparture.slice(3, 5)).toEqual([[-112.7, 144.4], [-111.1, -178.1]])
      expect(kit.roads.some((r: number[]) => r[3] === -1127 && r[4] === 1444)).toBe(false)
    } else expect(kit.rails).toEqual([])
    expect(kit.a.every((r: number[]) => r.every(Number.isFinite) && r[0] > 0)).toBe(true)
    expect(await kitPathHits(rig, id, stop)).toEqual([])
  }, 120_000)
})
