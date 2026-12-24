import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { birch, elm, maple } from '@casmo/tree.js/species'
import { seasonAt } from '../../atmosphere/season'
import { portlandGeometry } from '../../world/boston/portland/geometry'
import { PortlandRoute } from '../../world/boston/portland/route'
import { TREE_TIMING_SPREAD } from '../../world/treejs/TreeJsForestLayer'
import { GLOBAL_STATIONS, getGlobalStationById, sampleGlobalLocation } from '../../world/GlobalRailNetwork'
// @ts-expect-error plain .mjs module without types
import { writePacks } from '../../../tools/station-packs/bake.mjs'

const JUL_1 = 182, AUG_15 = 227, OCT_15 = 288, OCT_30 = 303, DEC_23 = 357

/** The season at a real place of the Portland line. */
function placeAt(leg: 'worcester' | 'north', journey: number) {
  const route = new PortlandRoute()
  route.leg = leg
  route.distance = leg === 'north' ? 2 * portlandGeometry.stop - journey : journey
  const { lat, elevationM, normals } = route.place({ x: 0, z: 0 })
  return { latDeg: lat, elevationM, normals }
}
const natick = placeAt('worcester', 32_095), worcester = placeAt('worcester', 71_200), wells = placeAt('north', 258_700)
const world = (s: number) => {
  const loc = sampleGlobalLocation(s)
  return { latDeg: loc.lat, elevationM: loc.elevationM, normals: loc.corridorClimate }
}

describe('one season from date, latitude and height', () => {
  it('takes the fields through ripe grain, stubble, ploughed earth and winter grain', () => {
    const crops = (day: number) => seasonAt(world(getGlobalStationById('innsbruck-hbf').stationDistanceM), day).crops
    expect(crops(JUL_1).grainRipe).toBeGreaterThan(0.5)
    expect(crops(AUG_15)).toMatchObject({ stubble: 1, grainRipe: 0, rootLeaf: 1 })
    const ploughed = crops(OCT_15 + 2)
    expect(Math.max(...Object.values(ploughed))).toBeLessThan(0.2)
    expect(crops(DEC_23).grainGreen).toBeGreaterThan(0.3)
  })

  it('follows the NOAA normals at the real places of the Portland line', () => {
    expect(worcester.elevationM).toBeGreaterThan(130)
    expect(wells.elevationM).toBeLessThan(70)
    const [n, w] = [natick, wells].map(place => seasonAt(place, 16).meanTempC)
    expect(n).toBeGreaterThan(-2.5)
    expect(n).toBeLessThan(-1.2)
    expect(w).toBeGreaterThan(-5)
    expect(w).toBeLessThan(-3.5)
  })

  it('has green grass in early summer, dry grass in August and brown grass from late October in Massachusetts and Maine', () => {
    for (const place of [natick, worcester, wells]) {
      expect(seasonAt(place, JUL_1)).toMatchObject({ grassDry: 0, grassDormant: 0, colour: 0, litter: 0, lyingSnow: 0 })
      expect(seasonAt(place, AUG_15).grassDry).toBeGreaterThan(0.7)
      expect(seasonAt(place, AUG_15).grassDormant).toBe(0)
      expect(seasonAt(place, OCT_30).grassDormant).toBeGreaterThan(0.85)
    }
    for (const id of ['zurich-hb', 'istanbul-marmaray']) expect(seasonAt(world(getGlobalStationById(id).stationDistanceM), DEC_23).grassDormant).toBeLessThan(0.15)
  })

  it('leaves no coloured leaf on any tree in winter, whatever its own timing', () => {
    for (const place of [natick, wells, world(0)]) {
      for (const day of [345, DEC_23, 15, 60]) {
        const { leaves } = seasonAt(place, day)
        for (const tree of [maple, birch, elm]) {
          const spread = 2 * TREE_TIMING_SPREAD, cover = tree.season!.leafCoverage!
          for (const s of [leaves - spread, leaves, leaves + spread]) {
            const k = cover.findIndex(({ t }) => t > s), a = cover[k - 1], b = cover[k]
            expect(a.value + ((b.value - a.value) * (s - a.t)) / (b.t - a.t)).toBeLessThan(1e-6)
          }
        }
      }
    }
  })

  it('keeps leaves green in July, colours them in October, and turns the year south of the equator', () => {
    for (const place of [natick, wells, world(0)]) {
      expect(seasonAt(place, JUL_1).leaves).toBeGreaterThan(0.1)
      expect(seasonAt(place, JUL_1).leaves).toBeLessThan(0.52)
      expect(seasonAt(place, OCT_15).leaves).toBeGreaterThan(0.55)
      expect(seasonAt(place, OCT_15).leaves).toBeLessThan(0.75)
    }
    const south = seasonAt({ latDeg: -34, elevationM: 20, normals: { janMeanC: 23, julMeanC: 8, normalsElevM: 20 } }, DEC_23)
    expect(south.leaves).toBeLessThan(0.52)
    expect(south.leaves).toBeGreaterThan(0.1)
    for (let day = 0; day < 366; day++) for (const place of [natick, wells]) {
      const { leaves } = seasonAt(place, day)
      expect(leaves).toBeGreaterThanOrEqual(0)
      expect(leaves).toBeLessThan(1)
    }
  })

  it('never brings snow within 4 km, on this line or on the world loop', () => {
    const line = [...Array(70)].map((_, i) => placeAt('worcester', 1_500 + i * 1000))
      .concat([...Array(237)].map((_, i) => placeAt('north', 73_000 + i * 1000)))
    for (const day of [335, DEC_23, 16, 60]) {
      const snow = line.map(place => seasonAt(place, day).lyingSnow)
      for (let i = 4; i < snow.length; i++) expect(Math.abs(snow[i] - snow[i - 4])).toBeLessThan(0.2)
      let last: number | null = null
      for (let s = 0; s < GLOBAL_STATIONS.at(-1)!.stationDistanceM; s += 4000) {
        const now = seasonAt(world(s), day).lyingSnow
        if (last !== null) expect(Math.abs(now - last), `${s}`).toBeLessThan(0.3)
        last = now
      }
    }
    expect(seasonAt(line[0], DEC_23).lyingSnow).toBeLessThan(0.05)
    expect(seasonAt(wells, DEC_23).lyingSnow).toBeGreaterThan(0.9)
    expect(seasonAt(world(getGlobalStationById('innsbruck-hbf').stationDistanceM), DEC_23).lyingSnow).toBe(0)
  })
})

describe('station packs on disk', () => {
  it('stay complete for a reader while a build writes them again', () => {
    const dir = mkdtempSync(join(tmpdir(), 'packs-'))
    try {
      const files = new Map([['index.json', Buffer.from('1')], ['stations/a/1/track.bin', Buffer.from('a')]])
      writePacks(dir, files)
      const before = statSync(join(dir, 'stations/a/1/track.bin')).ino
      writePacks(dir, files)
      expect(statSync(join(dir, 'stations/a/1/track.bin')).ino).toBe(before)
      writeFileSync(join(dir, 'stale'), '')
      writePacks(dir, new Map([['index.json', Buffer.from('2')], ['stations/a/2/track.bin', Buffer.from('b')]]))
      expect(readdirSync(dir).sort()).toEqual(['index.json', 'stations'])
      expect(readdirSync(join(dir, 'stations/a'))).toEqual(['2'])
      expect(readFileSync(join(dir, 'index.json'), 'utf8')).toBe('2')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
