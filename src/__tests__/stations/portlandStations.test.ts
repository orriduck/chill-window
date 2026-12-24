import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { InstancedMesh, Mesh, Raycaster, Vector3 } from 'three/webgpu'
import { portlandGeometry } from '../../world/boston/portland/geometry'
import { PortlandRoute, portlandStationSites, type StationStrip } from '../../world/boston/portland/route'
import { measuredLegM } from '../../world/railProfile'
import { SOUTH_S } from '../../world/boston/BostonService'
import { measureStation, stationTriangles } from '../../world/boston/portland/stationStrips'
import strips from '../../world/boston/portland/strips.json'
import { stationRail } from '../../world/boston/portland/StationScenes'
import { buildStation, type StationPlan } from '../../world/boston/portland/stationPlan'
import { sample } from '../support/sample'

const plans = new URL('../../world/boston/portland/stationPlans/', import.meta.url)
/** Half width and height of the space that a train sweeps, on both tracks. */
const HALF_M = 1.66
const TOP_M = 5.4

describe('Boston–Portland stations', () => {
  const sites = portlandStationSites.filter(site => site.pack !== 'r2-worcester-union')
  const audited = new Set([...sample(sites, 5), ...sites.filter(site => site.coast)])
  it.each([...audited].map(site => [site.pack!, site] as const))('%s stays clear of the running tracks, and its ditches and fences keep off every part', (pack, site) => {
    const plan = JSON.parse(readFileSync(new URL(`${pack}.json`, plans), 'utf8')) as StationPlan
    const { rows, first } = stationRail(site)
    // Brunswick's parallel track (way 1051912444) is on the left, with
    // variable separation. Check its surveyed clearance through both points.
    const siding = new Map<number, number>()
    if (plan.singleTrack) {
      expect(pack).toBe('r2-brunswick')
      const path = plan.tracks.find(t => t[0] === -115.7 && t[2] === -69.9)!
      for (let k = 2; k < path.length; k += 2) {
        const [a, x] = toRail(rows, path[k - 2], path[k - 1], 0)
        const [b, y] = toRail(rows, path[k], path[k + 1], 0)
        for (let i = b; i <= a; i++) siding.set(i, a === b ? x : x + (y - x) * (i - a) / (b - a))
      }
      expect(siding.get(-first)).toBeGreaterThan(4)
      expect(siding.size).toBeGreaterThan(300)
    }
    const station = buildStation(pack, plan, rows, first)
    let triangles = 0
    const hits = new Set<string>()
    const meshes = station.children.filter(child => !(child instanceof InstancedMesh))
    for (const [iMesh, p] of stationTriangles(station).entries()) {
      // Include every triangle in the running-line test. A turnout rail
      // cannot be an obstruction to the siding it defines.
      const ownRail = meshes[iMesh].name.endsWith('TrackRails')
      triangles += p.count / 3
      for (let i = 0; i < p.count; i += 3) {
        const corners = [0, 1, 2].map(k => toRail(rows, p.getX(i + k), p.getZ(i + k), p.getY(i + k)))
        expect(corners.flat().every(Number.isFinite)).toBe(true)
        // Samples on the triangle find a face that crosses the track with all its corners outside.
        for (let a = 0; a <= 4; a++) for (let b = 0; a + b <= 4; b++) {
          const [along, left, y] = [0, 1, 2].map(k => (corners[0][k] * a + corners[1][k] * b + corners[2][k] * (4 - a - b)) / 4)
          if (y <= 0.05 || y >= TOP_M) continue
          const second = plan.singleTrack ? ownRail ? undefined : siding.get(Math.round(along)) : -4.2
          if (Math.abs(left) < HALF_M || (second !== undefined && Math.abs(left - second) < HALF_M)) hits.add(`${p.count / 3} triangles at ${(first + along).toFixed(0)} m, ${left.toFixed(1)} m left, ${y.toFixed(1)} m up`)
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

  it('keeps both carriageways of the Pike and Lincoln Street open beneath Everett Street', () => {
    const site = sites.find(s => s.pack === 'r2-boston-landing')!
    const plan: StationPlan = JSON.parse(readFileSync(new URL('r2-boston-landing.json', plans), 'utf8'))
    const { rows, first } = stationRail(site)
    const scene = buildStation(site.pack!, plan, rows, first)
    // OSM crossings in the station frame. Look both ways so a one-sided wall cannot pass.
    for (const [x, z] of [[-145.5, -6.5], [-150.8, 10.2], [-157.7, 31]]) {
      for (const sign of [-1, 1]) {
        const through = new Raycaster(new Vector3(x - sign * 10, 2, z - sign * 1.8), new Vector3(sign, 0, sign * .18).normalize(), 0, 20)
        expect(through.intersectObject(scene).length, `road at ${x}, ${z}`).toBe(0)
      }
      const up = new Raycaster(new Vector3(x, 0, z), new Vector3(0, 1, 0))
      expect(up.intersectObject(scene)[0]?.distance).toBeGreaterThan(5.6)
      const down = new Raycaster(new Vector3(x, 10, z), new Vector3(0, -1, 0))
      expect(down.intersectObject(scene)[0]?.distance).toBeCloseTo(3.31, 1)
    }
    for (const mesh of scene.children as Mesh[]) mesh.geometry.dispose()
  })

  it('connects the Freeport crossing to the high platform by steps and a continuous ramp', () => {
    const site = sites.find(s => s.pack === 'r2-freeport')!
    const plan = JSON.parse(readFileSync(new URL(site.pack + '.json', plans), 'utf8')) as StationPlan
    const { rows, first } = stationRail(site)
    const scene = buildStation(site.pack!, plan, rows, first)
    const down = new Raycaster(undefined, new Vector3(0, -1, 0), 0, 1.65)
    const surface = (a: number, l: number) => {
      const [x, z, lx, lz] = rows[a - first]
      down.ray.origin.set(x + l * lx, 1.3, z + l * lz)
      return down.intersectObject(scene)[0]?.point.y ?? -Infinity
    }
    const stairs = Array.from({ length: 27 }, (_, i) => surface(-13, 5 + i * .2))
    expect(stairs[0]).toBeCloseTo(.96)
    expect(stairs.at(-1)).toBeCloseTo(-.1)
    for (let i = 1; i < stairs.length; i++) expect(stairs[i - 1] - stairs[i]).toBeLessThan(.18)
    let previous = surface(-11, 6.4)
    expect(previous).toBeCloseTo(.96)
    for (let a = -10; a <= 5; a++) {
      const y = surface(a, 6.4)
      expect(Math.abs(previous - y)).toBeLessThan(.085)
      previous = y
    }
    expect(previous).toBeCloseTo(-.1, 1)
    const [x, z, lx, lz] = rows[-13 - first]
    const across = new Raycaster(new Vector3(x + 3 * lx, 1.51, z + 3 * lz), new Vector3(lx, 0, lz), 0, 6)
    expect(across.intersectObject(scene)).toHaveLength(0)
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
    const site = portlandStationSites.find(s => s.pack === 'r2-portland-transportation-center')!
    expect(portlandGeometry.site).toBeCloseTo(site.d, 2)
    expect(portlandGeometry.end - portlandGeometry.site).toBe(60)
    expect(measuredLegM('boston-south', 'portland-me')).toBe(Math.round(2 * portlandGeometry.stop - portlandGeometry.end))
  })

  it('keeps the Portland covered walk separate from the open path and clear of the platform', () => {
    const site = portlandStationSites.find(s => s.pack === 'r2-portland-transportation-center')!
    const plan = JSON.parse(readFileSync(new URL(site.pack + '.json', plans), 'utf8')) as StationPlan
    const walk = plan.paths.find(p => p.at(-2) === -36 && p.at(-1) === -21.3)!
    expect(walk.slice(-2)).toEqual(plan.platforms[0].p.slice(2, 4))
    expect(plan.paths.some(p => p.at(-2) === -32.4 && p.at(-1) === 11.8)).toBe(true)
    const bays = plan.buildings.filter(b => b.kind === 'roof' && b.p[0] < 0 && b.p[1] < 60 && b.p[1] > -10)
    const { rows } = stationRail(site)
    expect(bays.length).toBeGreaterThan(1)
    for (const [i, { p }] of bays.entries()) {
      if (i) expect(p.slice(0, 2).concat(p.slice(-2))).toEqual(bays[i - 1].p.slice(2, 6))
      for (let k = 0; k < p.length; k += 2) expect(toRail(rows, p[k], p[k + 1], 0)[1]).toBeLessThan(-12.2)
    }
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
