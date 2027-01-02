import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
// @ts-expect-error JS bake helper module without declaration file
import { selectDeckRoads } from '../../../tools/station-packs/bakeGlb.mjs'
import { decodeKitRoad, extractKitRoadClearanceSegments, type KitPlacer, type StationKitData } from '../../world/stations/StationKitGeometry'
import { STATION_KIT_IDS } from '../../world/stations/stationKits'

const STATIONS_DIR = join(process.cwd(), 'public/stations')

const IDENTITY_PLACER = {
  fx: 1,
  fz: 0,
  lx: 0,
  lz: 1
} as unknown as KitPlacer

const REPRESENTATIVE_STATIONS = [
  'zurich-hb',
  'chicago-union',
  'beijing-south',
  'new-york-penn',
  'paris-gare-de-lyon'
] as const

const DETAILED_STATIONS = ['boston-south', 'quebec-city', 'saint-georges-qc', 'jackman-me'] as const

function loadKit(id: string): StationKitData {
  return JSON.parse(readFileSync(join(STATIONS_DIR, `${id}.json`), 'utf8')) as StationKitData
}

describe('selectDeckRoads global station retention', () => {
  it('retains compact clearance rows and emits non-empty segments for non-Boston/non-Quebec stations', () => {
    for (const id of REPRESENTATIVE_STATIONS) {
      const kit = loadKit(id)
      const deckRoads = selectDeckRoads(id, kit.roads, decodeKitRoad) as number[][]
      expect(deckRoads.length, `${id} deckRoads`).toBeGreaterThan(0)
      expect(deckRoads.length, `${id} stays compact`).toBeLessThan(kit.roads.length)

      for (const row of deckRoads) {
        const dec = decodeKitRoad(row)
        const kept = dec.layer > 0 || (dec.layer === 0 && (dec.bridge || dec.cls <= 1))
        expect(kept, `${id} unexpected row cls=${dec.cls} bridge=${dec.bridge} layer=${dec.layer}`).toBe(true)
      }

      const trimmedKit = { roads: [], deckRoads }
      const segs = extractKitRoadClearanceSegments(trimmedKit, IDENTITY_PLACER, { x: 0, y: 12, z: 0 }, true)
      expect(segs.length, `${id} clearance segments`).toBeGreaterThan(0)
      const hasElevated = segs.some((s) => Number.isFinite(s.yA) && Number.isFinite(s.yB) && s.yA > 12)
      expect(hasElevated, `${id} emits elevated deck clearance segments`).toBe(true)
    }
  })

  it('preserves cls <= 4 arterial retention for Boston, Quebec, and Jackman', () => {
    for (const id of DETAILED_STATIONS) {
      const kit = loadKit(id)
      const deckRoads = selectDeckRoads(id, kit.roads, decodeKitRoad) as number[][]
      const hasSurfaceArterial = deckRoads.some((row) => {
        const dec = decodeKitRoad(row)
        return dec.layer === 0 && !dec.bridge && dec.cls >= 2 && dec.cls <= 4
      })
      expect(hasSurfaceArterial, `${id} retains cls 2..4 surface arterials`).toBe(true)
    }
  })

  it('covers all built station kits with lean total gzip size', () => {
    const ids = readdirSync(STATIONS_DIR)
      .filter((f) => f.endsWith('.json') && !f.endsWith('.terrain.json'))
      .map((f) => f.slice(0, -5))
      .sort()
    expect(ids).toEqual(expect.arrayContaining([...STATION_KIT_IDS]))

    let totalRows = 0
    let totalGzBytes = 0
    const emptyIds: string[] = []
    for (const id of ids) {
      const kit = loadKit(id)
      const deckRoads = selectDeckRoads(id, kit.roads, decodeKitRoad) as number[][]
      if (deckRoads.length === 0) emptyIds.push(id)
      totalRows += deckRoads.length
      if (deckRoads.length > 0) {
        totalGzBytes += gzipSync(Buffer.from(JSON.stringify({ deckRoads })), { level: 9 }).length
      }
    }

    // aktau-port has only cls >= 2 at-grade roads (zero bridges, layers > 0, or cls <= 1 highways). No road reaches the other two.
    expect(emptyIds).toEqual(['aktau-port', 'menihek', 'oreway'])
    expect(totalRows).toBeGreaterThan(10_000)
    expect(totalGzBytes).toBeLessThan(250 * 1024)
  })
})
