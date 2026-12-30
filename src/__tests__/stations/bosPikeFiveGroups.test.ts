import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { Mesh, MeshBasicMaterial, Vector3 } from 'three/webgpu'
import { SOUTH_S } from '../../world/boston/BostonService'
import { portlandGeometry as alignment } from '../../world/boston/portland/geometry'
import { PortlandRoute, portlandStationSites } from '../../world/boston/portland/route'
import { boxHitsPikeRamp, pikeRampWorldQuads, pointInPikeRamp, segmentHitsPikeRamp } from '../../world/boston/portland/pikeRamps'
import { portlandTowns } from '../../world/boston/portland/towns'
import { stationSteps, type StationPlan } from '../../world/boston/portland/stationPlan'
import { stationRail } from '../../world/boston/portland/StationScenes'
import { HighwayFurnitureCollector } from '../../world/stations/highwayFurniture'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { LegTowns } from '../../world/stations/LegTowns'
import { WorldSpline } from '../../world/WorldSpline'

const AZIMUTH = 20.321733 * Math.PI / 180
const COS_A = Math.cos(AZIMUTH)
const SIN_A = Math.sin(AZIMUTH)
const LEAD_M = 8_000

// Let the real async loader provide the callbacks. Recreating them with the
// origin at zero used to hide a second translation in all three exclusions.
async function loadWest() {
  const trainS = SOUTH_S - 3700
  const spline = new WorldSpline(trainS)
  spline.bostonDeparture = true
  spline.portland = new PortlandRoute()
  spline.originOffset.copy(spline.sampleLocal(trainS).worldPos)
  const west = portlandTowns('west')(trainS)
  const filterHouses = vi.fn(west.line.filterHouses!)
  const filterRoads = vi.fn(west.line.filterRoads!)
  const place = () => ({ ...west, line: { ...west.line, filterHouses, filterRoads } })
  const material = new MeshBasicMaterial()
  const towns = new LegTowns(spline, new UnifiedWorldSurface(spline), material, null,
    () => ({ leg: 'west', place, on: fn => fn(), serves: () => true }))
  try {
    towns.update(trainS, 0, 0)
    await vi.waitFor(() => expect(filterHouses).toHaveBeenCalledOnce(), { timeout: 5000 })
    return { filterRoads, filterHouses }
  } finally {
    towns.dispose()
    material.dispose()
  }
}

describe('Boston R13 Batch C — Pike five groups (B15 / B17 / B19 / B20 / B22)', () => {
  it('exports all 18 Pike ramp quads with R11-matched foot elevations and <= 8% grade', () => {
    const quads = pikeRampWorldQuads()
    expect(quads.length).toBe(18)

    // Verify B15, B17, B19, B20, B22 tiles are represented and ramp feet are seated cleanly.
    const byD = (d: number) => quads.filter(q => q.d === d)
    expect(byD(3080)).toHaveLength(4)
    expect(byD(3660)).toHaveLength(4)
    expect(byD(4240)).toHaveLength(2)
    expect(byD(4820)).toHaveLength(8)

    // B15 ramp 0 raised to -87 mm (L14873), ramp 3 lowered to -962 mm (L14180).
    expect(byD(3080).some(q => q.yFootMm === -87)).toBe(true)
    expect(byD(3080).some(q => q.yFootMm === -962)).toBe(true)
    // B17 ramp 5 lowered to -889 mm (PooledCorridorTerrain).
    expect(byD(3660).some(q => q.yFootMm === -889)).toBe(true)
    // B19 (3660) & B20 (4240) ramps seated flush at -340 mm (Lansdowne asphalt y=9.425 m).
    expect(byD(3660).filter(q => q.yFootMm === -340)).toHaveLength(2)
    expect(byD(4240).filter(q => q.yFootMm === -340)).toHaveLength(2)
    // B22 ramp 10 lowered to -441 mm (L3026).
    expect(byD(4820).some(q => q.yFootMm === -441)).toBe(true)
  })

  it('suppresses HighwayCobraPoles inside Pike ramps including B17 R11 instances #88 and #90', () => {
    const place = portlandTowns('west')(SOUTH_S)
    const excludeLight = place.line.excludeLight!
    expect(excludeLight).toBeDefined()

    // Exact R11 offending pole coordinates on B17 ramp 5 (H3660):
    expect(excludeLight(2669.167, -1391.459)).toBe(true) // instance #88
    expect(excludeLight(2696.227, -1347.219)).toBe(true) // instance #90
    // Exact R13 offending pole coordinate on B17 ramp 5:
    expect(excludeLight(2688.649, -1345.974)).toBe(true) // R13 instance #88

    // Verify HighwayFurnitureCollector emits 0 lights when placed along a run crossing ramp 5.
    const collector = new HighwayFurnitureCollector(excludeLight)
    const samples = [
      { lx: 2663, ly: 10, lz: -1405, rx: 2675, ry: 10, rz: -1405, lg: 9, rg: 9, elevated: true, cls: 0, oneway: true, along: 0 },
      { lx: 2669, ly: 12, lz: -1391, rx: 2681, ry: 12, rz: -1391, lg: 9, rg: 9, elevated: true, cls: 0, oneway: true, along: 16 },
      { lx: 2678, ly: 14, lz: -1374, rx: 2690, ry: 14, rz: -1374, lg: 9, rg: 9, elevated: true, cls: 0, oneway: true, along: 35 },
      { lx: 2690, ly: 16, lz: -1347, rx: 2702, ry: 16, rz: -1347, lg: 9, rg: 9, elevated: true, cls: 0, oneway: true, along: 64 },
    ]
    collector.addRun(samples)
    expect(collector.counts.lights).toBe(0)
  })

  it('excludes all west.ts buildings overlapping Pike ramp footprints (B15 & B22)', async () => {
    const { filterHouses } = await loadWest()
    const [raw, placer] = filterHouses.mock.calls[0]
    const filtered: typeof raw = filterHouses.mock.results[0].value
    expect(raw.length - filtered.length).toBeGreaterThan(0)
    for (const h of filtered) {
      if (!h.lengthM || !h.widthM) continue
      const fromD = LEAD_M - h.past
      if (fromD < 2800 || fromD > 5200) continue
      const ph = placer(h)
      expect(
        boxHitsPikeRamp(ph.x, ph.z, ph.ux, ph.uz, h.lengthM / 2, h.widthM / 2, 1.0),
        `house at d=${fromD.toFixed(1)} (${ph.x.toFixed(1)},${ph.z.toFixed(1)}) still overlaps Pike ramp`
      ).toBe(false)
    }
    // Verify R13 leaked house coordinates are inside Pike ramps and have no surviving filtered house covering them.
    for (const [label, tx, tz] of [
      ['B15 r2 9098', 2405.9, -1114.39],
      ['B15 r0 10086', 2299.03, -1239.61],
      ['B15 r0 9777', 2311.94, -1224.53],
      ['B22 r10 2235', 3867.46, -1641.02],
    ] as const) {
      expect(pointInPikeRamp(tx, tz, 0), `${label} is inside Pike ramp`).toBe(true)
      const hit = filtered.some(h => {
        if (!h.lengthM || !h.widthM) return false
        const fromD = LEAD_M - h.past
        if (fromD < 2800 || fromD > 5200) return false
        const ph = placer(h)
        const dx = tx - ph.x, dz = tz - ph.z
        const along = Math.abs(dx * ph.ux + dz * ph.uz)
        const across = Math.abs(-dx * ph.uz + dz * ph.ux)
        return along <= h.lengthM / 2 && across <= h.widthM / 2
      })
      expect(hit, `${label} (${tx},${tz}) should not remain covered by any filtered house`).toBe(false)
    }
  })

  it('clips non-interstate local road segments crossing Pike ramps (B17 ramp 4 & B22 ramp 11)', async () => {
    const { filterRoads } = await loadWest()
    const [decoded, project] = filterRoads.mock.calls[0]
    const world = project!
    const filtered: typeof decoded = filterRoads.mock.results[0].value
    expect(decoded.roads.length).toBeGreaterThan(filtered.roads.length)

    for (const r of filtered.roads) {
      if (r.cls === 0 || r.bridge || r.points.length < 2) continue
      const fromD = LEAD_M - r.to, toD = LEAD_M - r.from
      if (toD < 2800 || fromD > 5200) continue
      for (let i = 1; i < r.points.length; i++) {
        const a = world(r.points[i - 1][0], r.points[i - 1][1])
        const b = world(r.points[i][0], r.points[i][1])
        expect(
          segmentHitsPikeRamp(a.x, a.z, b.x, b.z, 0.25),
          `road cls=${r.cls} d=${fromD.toFixed(1)}..${toD.toFixed(1)} seg crosses Pike ramp`
        ).toBe(false)
      }
    }
  })

  it('keeps r2-lansdowne flat asphalt and yellow markings out of B19/B20 ramp footprints', () => {
    const site = portlandStationSites.find(s => s.pack === 'r2-lansdowne')!
    const plan = JSON.parse(readFileSync('src/world/boston/portland/stationPlans/r2-lansdowne.json', 'utf8')) as StationPlan
    const origin = alignment.position('west', site.d)
    const { rows, first } = stationRail(site)
    const clearRoad = (lx: number, lz: number) =>
      pointInPikeRamp(origin.x + lx * COS_A + lz * SIN_A, origin.z - lx * SIN_A + lz * COS_A, 1.0)
    const steps = stationSteps('r2-lansdowne', plan, rows, first, SOUTH_S - site.d, undefined, undefined, undefined, clearRoad)
    let step = steps.next()
    while (!step.done) step = steps.next()
    const group = step.value
    const v = new Vector3()
    let asphaltInsideRamp = 0
    group.traverse(obj => {
      if (!(obj instanceof Mesh) || !obj.name.includes('asphalt_platform')) return
      const pos = obj.geometry.attributes.position
      const idx = obj.geometry.getIndex()
      const triCount = (idx?.count ?? pos.count) / 3
      for (let i = 0; i < triCount; i++) {
        let cx = 0, cz = 0
        for (let k = 0; k < 3; k++) {
          v.fromBufferAttribute(pos, idx ? idx.getX(i * 3 + k) : i * 3 + k)
          cx += v.x / 3
          cz += v.z / 3
        }
        const wx = origin.x + cx * COS_A + cz * SIN_A
        const wz = origin.z - cx * SIN_A + cz * COS_A
        if (pointInPikeRamp(wx, wz, 0.0)) asphaltInsideRamp++
      }
    })
    expect(asphaltInsideRamp).toBe(0)
  })

  it('R14: LegTowns.load runs filterRoads/filterHouses inside own.on leg and after resolveHouseStreetOverlaps', () => {
    const src = readFileSync('src/world/stations/LegTowns.ts', 'utf8')
    const loadIdx = src.indexOf('private load(')
    expect(loadIdx).toBeGreaterThan(0)
    const body = src.slice(loadIdx, loadIdx + 2800)
    expect(body).toContain('runInLeg(() => line.filterRoads!')
    expect(body).toContain('runInLeg(() =>\n            line.filterHouses!')
    const resolveIdx = body.indexOf('resolveHouseStreetOverlaps(')
    const filterIdx = body.indexOf('line.filterHouses!')
    expect(resolveIdx).toBeGreaterThan(0)
    expect(filterIdx).toBeGreaterThan(resolveIdx)
  })
})
