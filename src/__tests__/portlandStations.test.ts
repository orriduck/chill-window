import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { Mesh } from 'three/webgpu'
import { portlandGeometry } from '../world/boston/portland/geometry'
import { portlandStationSites } from '../world/boston/portland/route'
import { stationRail } from '../world/boston/portland/StationScenes'
import { PLATFORM_HIGH_M, PLATFORM_LOW_M, buildStation, type StationPlan } from '../world/boston/portland/stationPlan'

const plans = new URL('../world/boston/portland/stationPlans/', import.meta.url)
/** Half width and height of the space that a train sweeps, on both tracks. */
const HALF_M = 1.66
const TOP_M = 5.4
const TRACKS = [0, -4.2]

describe('Boston–Portland stations', () => {
  const sites = portlandStationSites.filter(site => site.pack !== 'r2-worcester-union')
  it.each(sites.map(site => [site.pack!, site] as const))('%s stays clear of both tracks', (pack, site) => {
    const plan = JSON.parse(readFileSync(new URL(`${pack}.json`, plans), 'utf8')) as StationPlan
    const { rows, first } = stationRail(site)
    const station = buildStation(pack, plan, rows, first)
    let triangles = 0
    const hits = new Set<string>()
    for (const mesh of station.children as Mesh[]) {
      const p = mesh.geometry.getAttribute('position')
      triangles += p.count / 3
      for (let i = 0; i < p.count; i += 3) {
        const corners = [0, 1, 2].map(k => toRail(rows, p.getX(i + k), p.getZ(i + k), p.getY(i + k)))
        expect(corners.flat().every(Number.isFinite)).toBe(true)
        // Samples on the triangle find a face that crosses the track with all its corners outside.
        for (let a = 0; a <= 4; a++) for (let b = 0; a + b <= 4; b++) {
          const [along, left, y] = [0, 1, 2].map(k => (corners[0][k] * a + corners[1][k] * b + corners[2][k] * (4 - a - b)) / 4)
          if (y > 0.05 && y < TOP_M && TRACKS.some(track => Math.abs(left - track) < HALF_M)) hits.add(`${mesh.name} at ${(first + along).toFixed(0)} m, ${left.toFixed(1)} m left, ${y.toFixed(1)} m up`)
        }
      }
    }
    if (process.env.STATION_STATS) console.log(`${pack} draws ${station.children.length} triangles ${triangles} hits ${hits.size} ${[...hits].filter((_, i) => i % Math.ceil(hits.size / 4) === 0).join(' | ')}`)
    expect([...hits].slice(0, 5)).toEqual([])
    expect(station.children.length).toBeLessThanOrEqual(12)
    expect(triangles).toBeLessThan(90_000)
  })

  it('ships a layout for each station and a model for Worcester only', () => {
    expect(readdirSync(plans).sort()).toEqual(sites.map(({ pack }) => `${pack}.json`).sort())
    expect(readdirSync(new URL('../stationModels/', plans))).toEqual(['r2-worcester-union.hero.glb'])
  })

  it('marks the two stations without a photo and keeps both platform heights below the car floor', () => {
    const estimated = sites.filter(site => (JSON.parse(readFileSync(new URL(`${site.pack}.json`, plans), 'utf8')) as StationPlan).estimated)
    expect(estimated.map(site => site.pack)).toEqual(['r2-bradford', 'r2-haverhill'])
    expect(PLATFORM_LOW_M).toBeLessThan(PLATFORM_HIGH_M)
    expect(PLATFORM_HIGH_M).toBeLessThan(1.2)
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
