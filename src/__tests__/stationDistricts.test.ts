import { readFileSync } from 'node:fs'
import { afterAll, describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { createAuditRig } from '../world/regions/RegionWorldAudit'
import { decodeLandCover, hasStationKit, insideStationKitCity, kitDrawsStationHouse, LAND_COVER_TREE_KEEP, STATION_DISTRICT_IDS, stationKitsInRange, usesStreetStation } from '../world/stations/stationKits'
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
      const suzhou = id === 'suzhou-north'
      // Shanghai's landing abuts the back edge of platform 1. Only its
      // paving may enter the previous roadside house reserve.
      if (shanghai && Math.min(...left) >= 7.08 && Math.max(...left) <= 17.35 && Math.max(...y) <= .96) continue
      const min = penn ? -38 : shanghai ? -33 : suzhou ? -24.04 : -30
      const max = penn ? 7.8 : shanghai ? 15 : suzhou ? 10 : 30
      if (Math.min(...left) >= max || Math.max(...left) <= min) continue
      if ((!penn && !shanghai && !suzhou) || Math.min(...y) < (penn ? 8 : suzhou ? 8.9 : 11.5)) {
        throw new Error(`${id} centre crossing in triangle ${i / 3}`)
      }
      if (acc.nrm[3 * acc.idx[i] + 1] < -0.9) soffits++
    }
    if (['new-york-penn', 'shanghai-hongqiao', 'suzhou-north'].includes(id)) expect(soffits).toBeGreaterThan(0)
    const height = Math.max(...acc.pos.filter((_, i) => i % 3 === 1))
    if (id === 'paris-gare-de-lyon') expect(height).toBe(67)
    if (id === 'new-york-penn') {
      expect(height).toBe(316) // One Manhattan West, 303 m above the 13 m plaza.
      expect(acc.pos.some((v, i) => i % 3 === 1 && v === 128)).toBe(true) // New Yorker crown
    }
    if (id === 'boston-south') expect(height).toBe(180)
    if (kit.districtHall) expect(acc.nrm.some((n, i) => i % 3 === 1 && n < -0.9)).toBe(true)
  })

  it.each(STATION_DISTRICT_IDS)('streams %s without a duplicate station house or an obstructed approach', async id => {
    const stop = getStationStopS(getStationIndexById(id))
    expect(hasStationKit(id)).toBe(true)
    expect(kitDrawsStationHouse(id)).toBe(false)
    expect(stationKitsInRange(stop, 1).map(k => k.id)).toEqual([id])
    const kit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
    expect(kit.station).toBeNull()
    expect(usesStreetStation(id)).toBe(!['shanghai-hongqiao', 'suzhou-north', 'new-york-penn', 'boston-south'].includes(id))
    if (id === 'shanghai-hongqiao') {
      const card = JSON.parse(readFileSync(`docs/landscape/stations/osm/${id}.json`, 'utf8'))
      const ways = card.rails.map((r: { local: number[][] }) => r.local.flat().map(x => Math.round(10 * x)))
      expect(kit.rails).toHaveLength(21)
      for (const rail of kit.rails) expect(ways).toContainEqual(rail)
      expect(kit.districtDeparture).toHaveLength(8)
      expect(kit.districtDeparture.slice(3, 5)).toEqual([[-112.7, 144.4], [-111.1, -178.1]])
      expect(kit.roads.some((r: number[]) => r[3] === -1127 && r[4] === 1444)).toBe(false)
    } else if (id === 'suzhou-north') {
      const card = JSON.parse(readFileSync('docs/landscape/stations/osm/suzhou-north.json', 'utf8'))
      const origin = () => ({ x: 0, y: 0, z: 0 })
      expect(insideStationKitCity(stop, 720, 0, origin)).toBe(true)
      expect(insideStationKitCity(stop - 1770, -1770, 95, origin, 0.99)).toBe(false)
      const { codes, cellM, n } = decodeLandCover(kit.lc)
      const keep = (a: number, l: number) => LAND_COVER_TREE_KEEP[codes[Math.floor(a / cellM + n / 2) * n + Math.floor(l / cellM + n / 2)]]
      expect(keep(-1770, 95)).toBe(1) // regional approach
      expect(keep(-1118.1, 420.4)).toBe(0) // road
      expect(keep(185.9, 1834.1)).toBe(0) // water
      expect(kit.suzhouOutline.hall).toEqual(card.station.building.local[0])
      expect(kit.suzhouOutline.island).toEqual(card.station.platforms.find((p: { id: string }) => p.id === 'way/476958170').local[0])
      expect(kit.rails).toEqual(['way/387798331', 'way/508376810'].map(way =>
        card.rails.find((r: { id: string }) => r.id === way).local.flat().map((x: number) => Math.round(10 * x))
      ))
    } else if (id === 'boston-south') expect(kit.rails).toHaveLength(15)
    else expect(kit.rails).toEqual([])
    expect(kit.a.every((r: number[]) => r.every(Number.isFinite) && r[0] > 0)).toBe(true)
    expect(await kitPathHits(rig, id, stop)).toEqual([])
  }, 120_000)
})
