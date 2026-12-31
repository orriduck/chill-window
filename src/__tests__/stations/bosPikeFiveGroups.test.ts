import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { Mesh, MeshBasicMaterial, Vector3 } from 'three/webgpu'
import { SOUTH_S } from '../../world/boston/BostonService'
import { portlandGeometry as alignment } from '../../world/boston/portland/geometry'
import { PortlandRoute, portlandStationSites } from '../../world/boston/portland/route'
import { boxHitsPikeRamp, pikeRampWorldQuads, pointInPikeRamp, segmentHitsPikeRamp } from '../../world/boston/portland/pikeRamps'
import { westLand } from '../../world/boston/portland/westLand'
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
  it('brings every bridge ramp down to the real street beside the cut', () => {
    const line = Array.from({ length: 2600 }, (_, i) => ({ d: 2800 + i, ...alignment.position('west', 2800 + i) }))
    const quads = pikeRampWorldQuads().filter(q => !q.deck)
    expect(quads.length).toBe(18)
    for (const { d, yFootMm, poly } of quads) {
      if (yFootMm > 6900) continue
      const x = (poly[4] + poly[6]) / 2, z = (poly[5] + poly[7]) / 2
      const near = line.reduce((best, p) => Math.hypot(p.x - x, p.z - z) < Math.hypot(best.x - x, best.z - z) ? p : best)
      const next = alignment.position('west', near.d + 1)
      const lateral = (x - near.x) * (next.z - near.z) - (z - near.z) * (next.x - near.x)
      const land = Math.max(...[-6, 0, 6].map(off => westLand(near.d + off, lateral))), low = Math.min(...[-6, 0, 6].map(off => westLand(near.d + off, lateral)))
      expect(yFootMm / 1000, `ramp foot at ${near.d}, ${lateral.toFixed(0)} m beside the line (tile ${d})`).toBeGreaterThan(low - .3)
      expect(yFootMm / 1000, `ramp foot at ${near.d}, ${lateral.toFixed(0)} m beside the line (tile ${d})`).toBeLessThan(land + .3)
    }
  })

  it('keeps light poles off the ramps', () => {
    const excludeLight = portlandTowns('west')(SOUTH_S).line.excludeLight!
    for (const { poly } of pikeRampWorldQuads()) {
      const at = (u: number) => [0, 1].map(k => (poly[k] + poly[k + 2]) / 2 * (1 - u) + (poly[k + 4] + poly[k + 6]) / 2 * u)
      const collector = new HighwayFurnitureCollector(excludeLight)
      collector.addRun([.2, .4, .6, .8].map((u, i) => {
        const [x, z] = at(u)
        expect(excludeLight(x, z)).toBe(true)
        return { lx: x - 4, ly: 12, lz: z, rx: x + 4, ry: 12, rz: z, lg: 9, rg: 9, elevated: true, cls: 0, oneway: true, along: i * 20 }
      }))
      expect(collector.counts.lights).toBe(0)
    }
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
