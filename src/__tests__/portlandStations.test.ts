import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { Mesh } from 'three/webgpu'
import { portlandGeometry } from '../world/boston/portland/geometry'
import { PortlandRoute, portlandStationSites, type StationStrip } from '../world/boston/portland/route'
import { SOUTH_S } from '../world/boston/BostonService'
import { measureStation, stationTriangles } from '../world/boston/portland/stationStrips'
import strips from '../world/boston/portland/strips.json'
import { stationRail } from '../world/boston/portland/StationScenes'
import { PLATFORM_HIGH_M, PLATFORM_LOW_M, buildStation, type StationPlan } from '../world/boston/portland/stationPlan'

const plans = new URL('../world/boston/portland/stationPlans/', import.meta.url)
/** Half width and height of the space that a train sweeps, on both tracks. */
const HALF_M = 1.66
const TOP_M = 5.4
const TRACKS = [0, -4.2]

describe('Boston–Portland stations', () => {
  const sites = portlandStationSites.filter(site => site.pack !== 'r2-worcester-union')
  it.each(sites.map(site => [site.pack!, site] as const))('%s stays clear of both tracks, and its ditches and fences keep off every part', (pack, site) => {
    const plan = JSON.parse(readFileSync(new URL(`${pack}.json`, plans), 'utf8')) as StationPlan
    const { rows, first } = stationRail(site)
    const station = buildStation(pack, plan, rows, first)
    let triangles = 0
    const hits = new Set<string>()
    for (const p of stationTriangles(station)) {
      triangles += p.count / 3
      for (let i = 0; i < p.count; i += 3) {
        const corners = [0, 1, 2].map(k => toRail(rows, p.getX(i + k), p.getZ(i + k), p.getY(i + k)))
        expect(corners.flat().every(Number.isFinite)).toBe(true)
        // Samples on the triangle find a face that crosses the track with all its corners outside.
        for (let a = 0; a <= 4; a++) for (let b = 0; a + b <= 4; b++) {
          const [along, left, y] = [0, 1, 2].map(k => (corners[0][k] * a + corners[1][k] * b + corners[2][k] * (4 - a - b)) / 4)
          if (y > 0.05 && y < TOP_M && TRACKS.some(track => Math.abs(left - track) < HALF_M)) hits.add(`${p.count / 3} triangles at ${(first + along).toFixed(0)} m, ${left.toFixed(1)} m left, ${y.toFixed(1)} m up`)
        }
      }
    }
    if (process.env.STATION_STATS) console.log(`${pack} draws ${station.children.length} triangles ${triangles} hits ${hits.size} ${[...hits].filter((_, i) => i % Math.ceil(hits.size / 4) === 0).join(' | ')}`)
    expect([...hits].slice(0, 5)).toEqual([])
    expect(station.children.length).toBeLessThanOrEqual(12)
    expect(triangles).toBeLessThan(90_000)
    const strip = (strips as unknown as Record<string, StationStrip>)[pack]
    // On a difference run: node tools/station-refs/portland/strips.mjs
    expect(measureStation(station, rows, first, Object.keys(strip.fence).map(Number))).toEqual(strip)
    for (const mesh of station.children as Mesh[]) mesh.geometry.dispose()
  })

  it('ships a layout for each station and a model for Worcester only', () => {
    expect(readdirSync(plans).sort()).toEqual(sites.map(({ pack }) => `${pack}.json`).sort())
    expect(readdirSync(new URL('../stationModels/', plans))).toEqual(['r2-worcester-union.hero.glb', 'r2-worcester-union.tracks.json'])
  })

  it('marks the two stations without a photo and keeps both platform heights below the car floor', () => {
    const estimated = sites.filter(site => (JSON.parse(readFileSync(new URL(`${site.pack}.json`, plans), 'utf8')) as StationPlan).estimated)
    expect(estimated.map(site => site.pack)).toEqual(['r2-bradford', 'r2-haverhill'])
    expect(PLATFORM_LOW_M).toBeLessThan(PLATFORM_HIGH_M)
    expect(PLATFORM_HIGH_M).toBeLessThan(1.2)
  })

  it('measures the ditch and the fence of each station', () => {
    expect(Object.keys(strips).sort()).toEqual(sites.map(site => site.pack!).sort())
  })

  it('cuts the ditch beside the track and leaves platforms, embankments and other ground level', () => {
    const route = new PortlandRoute(), wells = sites.find(site => site.pack === 'r2-wells')!, auburndale = sites.find(site => site.pack === 'r2-auburndale')!
    route.leg = 'north'
    const at = (along: number, lateral: number, ground = 9.8) => route.stationSurface(SOUTH_S - wells.d + along, lateral, 10, ground)
    expect(at(0, -7.5)).toBeCloseTo(9.78, 2)
    for (const bed of [-7.5, 11.5]) {
      expect(at(1200, bed)).toBeCloseTo(9.05, 2)
      expect(at(1200, bed, 7.5)).toBe(7.5)
    }
    for (const foot of [-4, 7.5]) expect(at(1200, foot)).toBeCloseTo(9.42, 2)
    for (const flat of [-11.5, 0, 4, 18, 40]) expect(at(1200, flat)).toBeCloseTo(9.8, 2)
    expect(route.stationFence(SOUTH_S - wells.d + 200, -1)).toBe(false)
    route.leg = 'worcester'
    expect(route.stationFence(SOUTH_S - auburndale.d + 157, 1)).toBe(true)
    expect(route.stationFence(SOUTH_S - auburndale.d, 1)).toBe(false)
  })

  it('covers the line at Back Bay as the map does, and leaves the hall to the station', () => {
    const route = new PortlandRoute(), site = sites.find(candidate => candidate.pack === 'r2-back-bay-7')!, s = SOUTH_S - site.d
    for (const along of site.hall!) expect(Math.abs((s + along) / 60 - Math.round((s + along) / 60))).toBeLessThan(1e-3)
    expect(site.hall).toEqual((JSON.parse(readFileSync(new URL('r2-back-bay-7.json', plans), 'utf8')) as StationPlan).hall)
    expect([-810, -800, 0, 170, 180].map(along => route.tunnel(s + along))).toEqual([0, 1, 1, 1, 0])
    expect([-60, 0, 125, 135].map(along => route.hall(s + along))).toEqual([false, true, true, false])
    // No hill over the cover.
    expect(route.stationSurface(s - 600, 60, 10, 38)).toBeCloseTo(9.78, 2)
    route.leg = 'north'
    expect(route.tunnel(s)).toBe(0)
  })

  it('stops at Portland with the reference coach beside the platform', () => {
    const site = portlandStationSites.at(-1)!
    expect(portlandGeometry.site).toBeCloseTo(site.d, 2)
    expect(portlandGeometry.end - portlandGeometry.site).toBe(60)
  })
})

function toRail(rows: readonly (readonly number[])[], x: number, z: number, y: number): number[] {
  let best = Infinity, k = 0
  for (let i = 0; i < rows.length; i += 12) {
    const d = (rows[i][0] - x) ** 2 + (rows[i][1] - z) ** 2
    if (d < best) { best = d; k = i }
  }
  for (let i = Math.max(0, k - 12), end = Math.min(rows.length - 1, k + 12); i <= end; i++) {
    const d = (rows[i][0] - x) ** 2 + (rows[i][1] - z) ** 2
    if (d < best) { best = d; k = i }
  }
  return [k, (x - rows[k][0]) * rows[k][2] + (z - rows[k][1]) * rows[k][3], y]
}
