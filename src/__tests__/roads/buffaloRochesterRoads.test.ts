import { expect, it } from 'vitest'
import { GLOBAL_LEGS, getStationStopS } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { decodeCrossings } from '../../world/crossings'
import { decodeRoads, roadGround } from '../../world/stations/legRoads'
import { ROADS } from '../../generated/lines/buffalo-rochester/roads'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { WorldSpline } from '../../world/WorldSpline'

async function loadBuffaloRochester() {
  await loadScapes()
  const leg = GLOBAL_LEGS.find((l) => l.fromStationId === 'buffalo-depew')!
  const baseS = getStationStopS(leg.fromStationIndex + 1)
  const { line } = legLineAt(baseS + 50_000, 0)!
  const crossings = decodeCrossings(line.crossings!, (m) => m)
  const roads = decodeRoads(ROADS, (m) => m).roads
  return { leg, baseS, line, crossings, roads }
}

const maxSegmentGrade = (pts: readonly { past: number; lat: number; h: number }[]) => {
  let maxG = 0
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i]
    const d = Math.hypot(b.past - a.past, b.lat - a.lat)
    if (d > 0.5) maxG = Math.max(maxG, Math.abs(b.h - a.h) / d)
  }
  return maxG
}

it('includes Alexander Road (km 44.13) under the 22 m railway bridge', async () => {
  const { crossings } = await loadBuffaloRochester()
  const alex = crossings.find((c) => c.kind === 'under' && c.cls === 2 && Math.abs(c.points[c.mid].past - 44128) < 2)
  expect(alex).toBeDefined()
  expect(alex!.halfM).toBe(3.75)
  expect(alex!.span).toEqual([-9, 13])
  expect(alex!.points[alex!.mid].h).toBeCloseTo(-5.6, 1)
  expect(maxSegmentGrade(alex!.points)).toBeLessThan(0.08)
})

it('closes the Silver Street P0 gap across Saxton Street (km 95.66)', async () => {
  const { roads } = await loadBuffaloRochester()
  const bridge = roads.find(
    (r) =>
      r.bridge &&
      r.cls === 6 &&
      r.points.some(([p, l]) => Math.abs(p - 95609.5) < 1 && Math.abs(l - 25) < 1) &&
      r.points.some(([p, l]) => Math.abs(p - 95659) < 1 && Math.abs(l - 26) < 1)
  )
  expect(bridge).toBeDefined()
})

it('moves Commerce Parkway W bridge abutment (km 4.58) out of the Central Ave trench', async () => {
  const { roads, baseS } = await loadBuffaloRochester()
  const br = roads.find(
    (r) =>
      r.bridge &&
      r.cls === 5 &&
      r.points.some(([p, l]) => Math.abs(p - 4565) < 1 && Math.abs(l - 85.5) < 1) &&
      r.points.some(([p, l]) => Math.abs(p - 4603.5) < 1 && Math.abs(l - 85) < 1)
  )
  expect(br).toBeDefined()
  const s = baseS + 4580
  const sp = new WorldSpline(s)
  sp.recenterOriginImmediate(s)
  const surf = new UnifiedWorldSurface(sp)
  surf.ensureCacheAround(s)
  const g = roadGround(surf)
  for (const [p, l] of [[4565, 85.5], [4603.5, 85]] as const) {
    const sl = sp.sampleLocal(baseS + p)
    const h = g(sl.worldPos.x - sl.flatLeft.x * l, sl.worldPos.z - sl.flatLeft.z * l) - sl.worldPos.y
    expect(h).toBeGreaterThan(-1.0)
  }
}, 30_000)

it('smooths Seven Springs Road level crossing (km 50.39) and grades Cemetery Rd / Clinton St Rd ramps', async () => {
  const { crossings, line } = await loadBuffaloRochester()
  const cx29 = crossings.find((c) => c.kind === 'level' && Math.abs(c.points[c.mid].past - 50385.5) < 2)
  expect(cx29).toBeDefined()
  expect(maxSegmentGrade(cx29!.points)).toBeLessThan(0.10)

  expect(line.crossings?.approachGrades?.some((g) => Math.abs(g[0] - 7451.5) < 1)).toBe(true)
  expect(line.crossings?.roadGrades?.some((g) => Math.abs(g[2] - 51055) < 1)).toBe(true)
  expect(line.crossings?.roadGrades?.some((g) => Math.abs(g[2] - 57985) < 1)).toBe(true)
})

it('truncates km 53.7 lakeside roads before the +48.8 m hairpin fold cliff', async () => {
  const { roads } = await loadBuffaloRochester()
  const r858 = roads.find((r) => r.cls === 6 && r.points.some(([p, l]) => Math.abs(p - 53657.5) < 1 && Math.abs(l + 33) < 1))
  expect(r858).toBeDefined()
  expect(Math.min(...r858!.points.map(([, l]) => l))).toBeGreaterThanOrEqual(-395)

  const track = roads.find((r) => r.cls === 11 && r.points.some(([p, l]) => Math.abs(p - 53769) < 1 && Math.abs(l + 353.5) < 1))
  expect(track).toBeDefined()
  expect(Math.min(...track!.points.map(([, l]) => l))).toBeGreaterThanOrEqual(-390)
})

it('loads measured curvature bends and avoids hairpin terrain seams at km 15.1-15.8, 53.9-54.1, and 66.8', async () => {
  const { baseS, line } = await loadBuffaloRochester()
  expect(line.bends).toBeDefined()
  expect(line.bends!.stepM).toBe(20)
  expect(line.bends!.values.length).toBe(4893)

  const spline = new WorldSpline(baseS + 54_000)
  const surface = new UnifiedWorldSurface(spline)
  for (const km of [15.13, 15.26, 15.64, 15.77, 53.91, 54.0, 54.06, 66.83]) {
    const s = baseS + km * 1000
    spline.recenterOriginImmediate(s)
    surface.ensureCacheAround(s)
    const p = spline.sampleLocal(s)
    for (const side of [-1, 1]) {
      let prev: ReturnType<typeof surface.evaluateWorldSurface> | null = null
      for (let lat = 120; lat <= 600; lat += 16) {
        const hit = surface.evaluateWorldSurface(
          p.worldPos.x - p.flatLeft.x * lat * side,
          p.worldPos.z - p.flatLeft.z * lat * side
        )
        // Previously nearestS jumped 4.5-6.0 km across synthetic hairpin loops, creating 11-54 m cliffs.
        expect(Math.abs(hit.nearestS - s), `km ${km} lat ${lat * side}`).toBeLessThan(1000)
        if (prev) {
          expect(Math.abs(hit.height - prev.height), `jump at km ${km} lat ${lat * side}`).toBeLessThan(6.0)
        }
        prev = hit
      }
    }
  }
}, 30_000)
