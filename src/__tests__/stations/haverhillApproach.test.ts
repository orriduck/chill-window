import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import type { Mesh } from 'three/webgpu'
import { northLand, portlandGeometry } from '../../world/boston/portland/geometry'
import { portlandStationSites } from '../../world/boston/portland/route'
import { stationRail } from '../../world/boston/portland/StationScenes'
import { stationSteps, type RailRow, type StationPlan } from '../../world/boston/portland/stationPlan'
import { portlandCrossingsOf, registerPortlandCrossings } from '../../world/crossings'
import { CROSSINGS } from '../../world/boston/portland/towns/northCrossings'
import { stationTriangles } from '../../world/boston/portland/stationStrips'
import { legHousesVersion, setLegHouses, HouseFootprints } from '../../world/stations/houseFootprints'

const plans = new URL('../../world/boston/portland/stationPlans/', import.meta.url)

function toRail(rows: readonly RailRow[], first: number, x: number, z: number) {
  let best = Infinity
  let k = 0
  for (let i = 0; i < rows.length; i++) {
    const d = (rows[i][0] - x) ** 2 + (rows[i][1] - z) ** 2
    if (d < best) { best = d; k = i }
  }
  const r = rows[k]
  return { along: first + k, left: (x - r[0]) * r[2] + (z - r[1]) * r[3] }
}

function buildSync(
  name: string,
  plan: StationPlan,
  rows: readonly RailRow[],
  first: number,
  groundAt?: (along: number, left: number) => number,
  inUnderpass?: (along: number, left: number) => boolean,
) {
  const steps = stationSteps(name, plan, rows, first, 0, undefined, groundAt, inUnderpass)
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
  }
}

describe('OWN-HAV-001 Haverhill approach & shared stationPlan/grass guards', () => {
  const havSite = portlandStationSites.find(s => s.pack === 'r2-haverhill')!
  const havPlan = JSON.parse(readFileSync(new URL('r2-haverhill.json', plans), 'utf8')) as StationPlan
  const { rows, first } = stationRail(havSite)

  it('grounds parking[1] with a stone retaining wall extending below the Merrimack riverbank', () => {
    const start = portlandGeometry.toe
    const groundAt = (along: number, left: number) => {
      const from = start - havSite.d + along
      return northLand.ground(from, left) - northLand.altitude(from)
    }
    const station = buildSync('r2-haverhill', havPlan, rows, first, groundAt)
    // Check stone mesh vertices in the parking[1] zone (along [-175, -100], left [-100, -18])
    let minWallY = Infinity
    let wallVertsBelowPad = 0
    for (const child of station.children) {
      const mesh = child as Mesh
      if (!mesh.name.includes('stone')) continue
      const pos = mesh.geometry.getAttribute('position')
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
        const { along, left } = toRail(rows, first, x, z)
        if (along >= -175 && along <= -100 && left <= -18 && left >= -100 && y < -1.5) {
          wallVertsBelowPad++
          minWallY = Math.min(minWallY, y)
        }
      }
    }
    expect(wallVertsBelowPad).toBeGreaterThan(0)
    expect(minWallY).toBeLessThan(-10)
    for (const child of station.children as Mesh[]) child.geometry.dispose()
  })

  it('keeps non-raised road asphalt and yellow centerlines outside the 2.7 m bridge guardrail projection', () => {
    const station = buildSync('r2-haverhill', havPlan, rows, first)
    const violations: string[] = []
    for (const child of station.children) {
      const mesh = child as Mesh
      // Asphalt road surfaces and painted yellow centerlines
      if (!mesh.name.includes('asphalt_platform') && !mesh.name.includes('paint')) continue
      const pos = mesh.geometry.getAttribute('position')
      for (let i = 0; i < pos.count; i += 3) {
        const y0 = pos.getY(i), y1 = pos.getY(i + 1), y2 = pos.getY(i + 2)
        // Non-raised roads lie at GROUND + 0.09 = -0.11, centerlines at -0.09
        const isRoadOrStripe = Math.abs(y0 + 0.11) < 0.03 && Math.abs(y1 + 0.11) < 0.03 && Math.abs(y2 + 0.11) < 0.03
        if (!isRoadOrStripe) continue
        // Focus on the Haverhill bridge approach zone where road[95] meets north-124 (along [-130, -86])
        for (let k = 0; k < 3; k++) {
          const { along, left } = toRail(rows, first, pos.getX(i + k), pos.getZ(i + k))
          if (along < -130 || along > -86) continue
          const gap = Math.min(Math.abs(left), Math.abs(left + 4.2))
          if (gap < 2.7 || (left < 0 && left > -4.2)) {
            violations.push(`${mesh.name} y=${y0.toFixed(2)} along=${along} left=${left.toFixed(2)}`)
          }
        }
      }
    }
    expect(violations.slice(0, 5)).toEqual([])
    for (const child of station.children as Mesh[]) child.geometry.dispose()
  })

  it('keeps ribbon() corners and centerline flush and clear on a synthetic angled road crossing', () => {
    const straightRail: RailRow[] = Array.from({ length: 121 }, (_, i) => [0, i - 60, 1, 0])
    const synthetic: StationPlan = {
      source: 'test',
      high: false,
      buildings: [],
      parts: [],
      paths: [],
      parking: [],
      water: [],
      tracks: [],
      fences: [],
      platforms: [],
      roads: [{ p: [18, -8, -14, 8], w: 8.5, main: true }],
    }
    const station = buildSync('test-angled-road', synthetic, straightRail, -60)
    const tris = stationTriangles(station)
    expect(tris.length).toBeGreaterThan(0)
    for (const pos of tris) {
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
        if (Math.abs(y + 0.11) > 0.03) continue
        const gap = Math.min(Math.abs(x), Math.abs(x + 4.2))
        expect(gap, `vertex (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) intrudes guardrail zone`).toBeGreaterThanOrEqual(2.74)
      }
    }
    for (const child of station.children as Mesh[]) child.geometry.dispose()
  })

  it('bumps legHousesVersion when stop ground footprints are registered so grass caches invalidate', () => {
    const before = legHousesVersion()
    const fp = new HouseFootprints(1)
    fp.add([0, 0, 10, 0, 10, 10, 0, 10])
    setLegHouses(null, () => fp, 'stops')
    expect(legHousesVersion()).toBeGreaterThan(before)
    setLegHouses(null, null, 'stops')
  })

  it('keeps curved Haverhill platform footprint aligned with the actual platform mesh so grass cannot poke through', () => {
    const station = buildSync('r2-haverhill', havPlan, rows, first)
    const decks = station.userData.decks as number[][]
    expect(decks.length).toBeGreaterThanOrEqual(2)
    const fp = new HouseFootprints(1)
    for (const d of decks) fp.add(d)
    for (let a = -60; a <= -20; a += 5) {
      const r = rows[a - first]
      for (const l of [-6.0, -7.0, -8.0, -9.0, -10.0, -10.8]) {
        const x = r[0] + r[2] * l
        const z = r[1] + r[3] * l
        expect(fp.near(x, z, 0.35), `platform point along=${a} left=${l} missed by deck footprint`).toBe(true)
      }
    }
    for (const child of station.children as Mesh[]) child.geometry.dispose()
  })

  it('adds stone retaining-wall skirts to elevated stub roads[39] and paths[11]/[13]', () => {
    const start = portlandGeometry.toe
    const groundAt = (along: number, left: number) => {
      const from = start - havSite.d + along
      return northLand.ground(from, left) - northLand.altitude(from)
    }
    const stubPlan: StationPlan = {
      ...havPlan,
      parking: [],
      buildings: [],
      parts: [],
      fences: [],
      platforms: [],
      decks: [],
      roads: [havPlan.roads[39]],
      paths: [havPlan.paths[11], havPlan.paths[13]],
    }
    const station = buildSync('r2-haverhill-stubs', stubPlan, rows, first, groundAt)
    const countStoneBelow = (px: number, pz: number, radiusM: number, maxY: number) => {
      let n = 0
      let minY = Infinity
      for (const child of station.children) {
        const mesh = child as Mesh
        if (!mesh.name.includes('stone')) continue
        const pos = mesh.geometry.getAttribute('position')
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
          if (Math.hypot(x - px, z - pz) <= radiusM && y < maxY) {
            n++
            minY = Math.min(minY, y)
          }
        }
      }
      return { n, minY }
    }
    // roads[39] midpoint around (-25.6, -103.5)
    const road39 = countStoneBelow(-25.6, -103.5, 10, -4)
    expect(road39.n).toBeGreaterThan(0)
    expect(road39.minY).toBeLessThan(-6)
    // paths[11] near (-26.4, -99.4)
    const path11 = countStoneBelow(-26.4, -99.4, 8, -4)
    expect(path11.n).toBeGreaterThan(0)
    expect(path11.minY).toBeLessThan(-5)
    // paths[13] near (-23.8, -98.1)
    const path13 = countStoneBelow(-23.8, -98.1, 8, -4)
    expect(path13.n).toBeGreaterThan(0)
    expect(path13.minY).toBeLessThan(-5)
    for (const child of station.children as Mesh[]) child.geometry.dispose()
  })

  it('clips non-raised roads[94] and roads[30] out of northCrossings past=58516 underpass', () => {
    const start = portlandGeometry.toe
    const sitePast = 8_000 - havSite.d
    const existing = portlandCrossingsOf('north')
    const decoded = existing.length ? existing : registerPortlandCrossings('north', CROSSINGS, m => m + 8_000)
    const under58516 = decoded.find(c => c.kind === 'under' && c.points.some(p => Math.abs(p.past - 58516) < 2))!
    expect(under58516).toBeTruthy()
    const inUnderpass = (along: number, left: number) => {
      const past = sitePast + along
      const reach = under58516.halfM + 1.0
      for (let i = 1; i < under58516.points.length; i++) {
        const a = under58516.points[i - 1], b = under58516.points[i]
        const dx = b.past - a.past, dz = b.lat - a.lat
        const len2 = dx * dx + dz * dz || 1
        const t = Math.max(0, Math.min(1, ((past - a.past) * dx + (left - a.lat) * dz) / len2))
        if (Math.hypot(past - (a.past + dx * t), left - (a.lat + dz * t)) <= reach) return true
      }
      return false
    }
    const groundAt = (along: number, left: number) => {
      const from = start - havSite.d + along
      return northLand.ground(from, left) - northLand.altitude(from)
    }
    const testPlan: StationPlan = {
      ...havPlan,
      parking: [],
      buildings: [],
      parts: [],
      fences: [],
      platforms: [],
      decks: [],
      paths: [],
      roads: [havPlan.roads[30], havPlan.roads[94]],
    }
    const without = buildSync('hav-no-clip', testPlan, rows, first, groundAt)
    const withClip = buildSync('hav-clipped', testPlan, rows, first, groundAt, inUnderpass)
    const countOverUnderpass = (group: typeof without) => {
      let n = 0
      for (const child of group.children) {
        const mesh = child as Mesh
        if (!mesh.name.includes('asphalt_platform') && !mesh.name.includes('paint')) continue
        const pos = mesh.geometry.getAttribute('position')
        for (let i = 0; i < pos.count; i += 3) {
          const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3
          const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3
          const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3
          if (Math.abs(cy + 0.11) > 0.05) continue
          const { along, left } = toRail(rows, first, cx, cz)
          if (inUnderpass(along, left)) n++
        }
      }
      return n
    }
    expect(countOverUnderpass(without)).toBeGreaterThan(0)
    expect(countOverUnderpass(withClip)).toBe(0)
    for (const child of without.children as Mesh[]) child.geometry.dispose()
    for (const child of withClip.children as Mesh[]) child.geometry.dispose()
  })
})
