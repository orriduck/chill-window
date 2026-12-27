import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { isCityCover, onChicagoSouthApproach, onPennEastApproach, onPennWestApproach } from '../../world/WorldSpline'

function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180
  const p1 = lat1 * rad
  const p2 = lat2 * rad
  const dl = (lon2 - lon1) * rad
  const y = Math.sin(dl) * Math.cos(p2)
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)
  return (((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360
}

function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371008.8
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

function angDiffDeg(a: number, b: number): number {
  return Math.abs((((a - b + 540) % 360) - 180))
}

const US_KIT_STATIONS = [
  'denver-union',
  'fort-morgan',
  'mccook',
  'hastings-ne',
  'lincoln-ne',
  'omaha',
  'osceola',
  'galesburg',
  'chicago-union',
  'south-bend',
  'toledo',
  'cleveland',
  'erie',
  'buffalo-depew',
  'rochester',
  'syracuse',
  'albany-rensselaer',
  'poughkeepsie',
  'new-york-penn',
  'new-haven-union',
  'providence',
  'boston-south',
  'waterville-me',
  'jackman-me'
] as const

const US_RIDEWAY_LEGS: readonly (readonly [string, string, string])[] = [
  ['denver-union', 'fort-morgan', 'denver-union-fort-morgan'],
  ['fort-morgan', 'mccook', 'fort-morgan-mccook'],
  ['mccook', 'hastings-ne', 'mccook-hastings-ne'],
  ['hastings-ne', 'lincoln-ne', 'hastings-ne-lincoln-ne'],
  ['lincoln-ne', 'omaha', 'lincoln-ne-omaha'],
  ['omaha', 'osceola', 'omaha-osceola'],
  ['osceola', 'galesburg', 'osceola-galesburg'],
  ['chicago-union', 'south-bend', 'chicago-south-bend'],
  ['south-bend', 'toledo', 'south-bend-toledo'],
  ['toledo', 'cleveland', 'toledo-cleveland'],
  ['cleveland', 'erie', 'cleveland-erie'],
  ['erie', 'buffalo-depew', 'erie-buffalo'],
  ['buffalo-depew', 'rochester', 'buffalo-rochester'],
  ['rochester', 'syracuse', 'rochester-syracuse'],
  ['syracuse', 'albany-rensselaer', 'syracuse-albany'],
  ['albany-rensselaer', 'poughkeepsie', 'albany-poughkeepsie'],
  ['poughkeepsie', 'new-york-penn', 'poughkeepsie-penn'],
  ['new-york-penn', 'new-haven-union', 'penn-new-haven'],
  ['waterville-me', 'jackman-me', 'waterville-me-jackman-me']
]

describe('US open station 2-minute approach & bearing audit guards', () => {
  it('keeps every US station kit travelBearingDeg aligned (< 45 deg) with traced departure and arrival rails', () => {
    const rideWays = JSON.parse(readFileSync('tools/station-refs/rideWays.json', 'utf8')) as Record<string, [number, number][]>

    for (const [from, to, line] of US_RIDEWAY_LEGS) {
      const pts = rideWays[line]
      expect(pts?.length ?? 0, `rideWays missing ${line}`).toBeGreaterThanOrEqual(2)

      let i = 1
      while (i < pts.length - 1 && haversineM(pts[0][0], pts[0][1], pts[i][0], pts[i][1]) < 200) i++
      const depB = bearingDeg(pts[0][0], pts[0][1], pts[i][0], pts[i][1])

      let j = pts.length - 2
      while (j > 0 && haversineM(pts[pts.length - 1][0], pts[pts.length - 1][1], pts[j][0], pts[j][1]) < 200) j--
      const arrB = bearingDeg(pts[j][0], pts[j][1], pts[pts.length - 1][0], pts[pts.length - 1][1])

      const fromKit = JSON.parse(readFileSync(`public/stations/${from}.json`, 'utf8'))
      const toKit = JSON.parse(readFileSync(`public/stations/${to}.json`, 'utf8'))

      expect(
        angDiffDeg(fromKit.travelBearingDeg, depB),
        `${from} kit bearing ${fromKit.travelBearingDeg}° diverges from ${line} departure ${depB.toFixed(1)}°`
      ).toBeLessThan(45)
      expect(
        angDiffDeg(toKit.travelBearingDeg, arrB),
        `${to} kit bearing ${toKit.travelBearingDeg}° diverges from ${line} arrival ${arrB.toFixed(1)}°`
      ).toBeLessThan(45)
    }
  })

  it('keeps kit, OSM, and arch travelBearingDeg and platformSideInGame consistent across US stations', () => {
    for (const id of US_KIT_STATIONS) {
      const kit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
      const osm = JSON.parse(readFileSync(`docs/landscape/stations/osm/${id}.json`, 'utf8'))
      expect(
        angDiffDeg(kit.travelBearingDeg, osm.frame.travelBearingDeg),
        `${id}: kit vs osm travelBearingDeg mismatch`
      ).toBeLessThanOrEqual(5)

      const archPath = `docs/landscape/stations/arch/${id}.arch.json`
      if (existsSync(archPath)) {
        const arch = JSON.parse(readFileSync(archPath, 'utf8'))
        expect(
          angDiffDeg(kit.travelBearingDeg, arch.travelBearingDeg),
          `${id}: kit vs arch travelBearingDeg mismatch`
        ).toBeLessThanOrEqual(5)
        const expectedSide = kit.platformSideInGame === 'left' ? 1 : -1
        expect(arch.platformSideInGame, `${id}: kit vs arch platformSideInGame mismatch`).toBe(expectedSide)
      }
    }
  })

  it('classifies Chicago South Approach and both sides of New York Penn as urban city covers (zero mountain rock bores)', () => {
    const chiStop = getStationStopS(getStationIndexById('chicago-union'))
    expect(onChicagoSouthApproach(chiStop + 250)).toBe(true)
    expect(onChicagoSouthApproach(chiStop + 440)).toBe(true)
    expect(isCityCover(chiStop + 350)).toBe(true)
    expect(onChicagoSouthApproach(chiStop + 1_500)).toBe(false)

    const pennStop = getStationStopS(getStationIndexById('new-york-penn'))
    expect(onPennWestApproach(pennStop - 1_500)).toBe(true)
    expect(onPennEastApproach(pennStop + 500)).toBe(true)
    expect(onPennEastApproach(pennStop + 3_500)).toBe(true)
    expect(isCityCover(pennStop + 500)).toBe(true)
    expect(isCityCover(pennStop + 3_500)).toBe(true)
    expect(onPennEastApproach(pennStop + 5_000)).toBe(false)
  })
})
