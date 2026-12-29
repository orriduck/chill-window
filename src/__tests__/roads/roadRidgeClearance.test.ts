import { describe, expect, it } from 'vitest'
import { loadScapes, legLineAt } from '../../world/legScape'
import { WorldSpline, evaluateTrack2LateralOffset } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { crossingsOf, decodeCrossings } from '../../world/crossings'
import { buildTownRoad, decodeRoads, roadGround, roadsBetween, type TownRoad } from '../../world/stations/legRoads'
import { crossingHeights } from '../../world/stations/legCrossings'
import { newAcc, roadLiftM } from '../../world/stations/StationKitGeometry'
import { ROADS as CLE_R } from '../../generated/lines/cleveland-erie/roads'

function maxRoadPenetration(
  acc: ReturnType<typeof newAcc>,
  ground: (x: number, z: number) => number,
  filter?: (x: number, z: number) => boolean
): number {
  let maxPen = -Infinity
  const weights = [
    [0.33, 0.33, 0.34],
    [0.5, 0.5, 0],
    [0.5, 0, 0.5],
    [0, 0.5, 0.5],
    [0.75, 0.25, 0],
    [0.25, 0.75, 0],
    [0, 0.75, 0.25],
    [0, 0.25, 0.75],
  ] as const
  for (let i = 0; i < acc.idx.length; i += 3) {
    const i0 = acc.idx[i], i1 = acc.idx[i + 1], i2 = acc.idx[i + 2]
    if (acc.nrm[i0 * 3 + 1] < 0.9 || acc.nrm[i1 * 3 + 1] < 0.9 || acc.nrm[i2 * 3 + 1] < 0.9) continue
    const ax = acc.pos[i0 * 3], ay = acc.pos[i0 * 3 + 1], az = acc.pos[i0 * 3 + 2]
    const bx = acc.pos[i1 * 3], by = acc.pos[i1 * 3 + 1], bz = acc.pos[i1 * 3 + 2]
    const cx = acc.pos[i2 * 3], cy = acc.pos[i2 * 3 + 1], cz = acc.pos[i2 * 3 + 2]
    for (const [wa, wb, wc] of weights) {
      const px = ax * wa + bx * wb + cx * wc
      const py = ay * wa + by * wb + cy * wc
      const pz = az * wa + bz * wb + cz * wc
      if (filter && !filter(px, pz)) continue
      const g = ground(px, pz)
      if (Number.isFinite(g)) maxPen = Math.max(maxPen, g - py)
    }
  }
  return maxPen
}

describe('road ridge & triangle-centroid terrain clearance', () => {
  it('clears a narrow terrain ridge at t = 0.25 along an 8 m town road segment', () => {
    const road: TownRoad = {
      cls: 4,
      halfM: 3.5,
      oneway: false,
      junction: false,
      wallColour: 0x808080,
      from: 0,
      to: 8,
      points: [[0, 20], [8, 20]],
    }
    const world = (past: number, lat: number) => ({ x: past, z: lat })
    // Sharp bump centred at x = 2.0 (t = 0.25 of the 8 m segment), flat at x = 0, 4, 8.
    const ground = (x: number, _z: number) => (Math.abs(x - 2.0) < 0.9 ? 1.2 : 0)
    const acc = newAcc()
    buildTownRoad(acc, road, world, ground, { x: 0, y: 0, z: 0 }, -1e9)
    expect(acc.idx.length).toBeGreaterThan(0)
    expect(maxRoadPenetration(acc, ground)).toBeLessThanOrEqual(0.005)
  })

  it('clears steep lateral terrain twist inside rendered quad triangle centroids', () => {
    const road: TownRoad = {
      cls: 2,
      halfM: 3.75,
      oneway: false,
      junction: false,
      wallColour: 0x808080,
      from: 0,
      to: 8,
      points: [[0, 20], [8, 20]],
    }
    const world = (past: number, lat: number) => ({ x: past, z: lat })
    // Steep opposing cross-slope with a convex crown near the triangle centroid (x ~ 2.67, z ~ 21.25).
    const ground = (x: number, z: number) => {
      const tx = Math.max(0, Math.min(1, x / 8))
      const base = (1 - tx) * ((z - 20) * 0.45) + tx * ((20 - z) * 0.45)
      const bump = Math.exp(-((x - 2.67) ** 2 + (z - 21.25) ** 2) / 1.5) * 0.8
      return base + bump
    }
    const acc = newAcc()
    buildTownRoad(acc, road, world, ground, { x: 0, y: 0, z: 0 }, -1e9)
    expect(acc.idx.length).toBeGreaterThan(0)
    expect(maxRoadPenetration(acc, ground)).toBeLessThanOrEqual(0.005)
  })

  it('keeps SE-CLE-ROAD-001 (cleveland-erie cls=2) cleanly above Ring0 terrain inside ±180 m', async () => {
    await loadScapes()
    const s = 34371065.3
    const spline = new WorldSpline(s)
    const surface = new UnifiedWorldSurface(spline)
    surface.ensureCacheAround(s)
    const at = legLineAt(s, 8100)!
    const baseS = s - at.past
    const world = (past: number, lat: number) => {
      const p = spline.sampleLocal(baseS + past)
      return { x: p.worldPos.x - p.flatLeft.x * lat, z: p.worldPos.z - p.flatLeft.z * lat }
    }
    const ground = roadGround(surface)
    const town = decodeRoads(CLE_R as Parameters<typeof decodeRoads>[0], at.toGame)
    const target = roadsBetween(town, 46820, 46950).find((r) => r.cls === 2 && Math.abs(r.from - 46822) < 5)
    expect(target).toBeDefined()
    const acc = newAcc()
    buildTownRoad(acc, target!, world, ground, { x: 0, y: 0, z: 0 }, -1e9)
    const pen = maxRoadPenetration(acc, ground, (px, pz) => Math.abs(surface.projectWorldXZToSpline(px, pz).lateralM) <= 180)
    expect(pen).toBeLessThanOrEqual(0.005)
  }, 60_000)

  it('keeps SE-QC-ROAD-001 and TW-ART-NA-ROAD-001 level crossings clear of Ring0 terrain (post-#765)', async () => {
    await loadScapes()
    const cases = [
      { label: 'SE-QC-ROAD-001 (saint-georges 10054m)', s: 36249338 },
      { label: 'TW-ART-NA-ROAD-001 (hastings 124717m)', s: 32851506 },
    ]
    for (const tc of cases) {
      const spline = new WorldSpline(tc.s)
      const surface = new UnifiedWorldSurface(spline)
      surface.ensureCacheAround(tc.s)
      const at = legLineAt(tc.s, 8100)!
      const baseS = tc.s - at.past
      const list = at.line.crossings
        ? crossingsOf(at.line.crossings)
        : decodeCrossings((await at.line.loadCrossings?.())!, at.toGame)
      const nearest = list
        .map((c) => ({ c, dist: Math.abs(c.points[c.mid].past - at.past) }))
        .filter((x) => x.c.kind === 'level' && x.dist < 120)
        .sort((a, b) => a.dist - b.dist)[0]
      expect(nearest, tc.label).toBeDefined()
      const builderAt = {
        world: (past: number, lat: number) => {
          const p = spline.sampleLocal(baseS + past)
          return { x: p.worldPos.x - p.flatLeft.x * lat, z: p.worldPos.z - p.flatLeft.z * lat }
        },
        railY: (past: number) => spline.sampleLocal(baseS + past).worldPos.y,
        track2: (past: number) => evaluateTrack2LateralOffset(baseS + past),
        ground: roadGround(surface),
        anchor: { x: 0, y: 0, z: 0 },
        dryM: -1e9,
        steelBridges: true,
        electrified: false,
      }
      const heights = crossingHeights(nearest.c, builderAt)
      const lift = roadLiftM(nearest.c.cls)
      for (const h of heights) {
        if (!h) continue
        const pr = surface.projectWorldXZToSpline(h.x, h.z)
        const r0 = surface.sampleRing0TriangleHeight(pr.s, pr.lateralM).y
        if (Number.isFinite(r0)) {
          expect(r0 - (h.y + lift), `${tc.label} lat=${pr.lateralM.toFixed(1)}`).toBeLessThanOrEqual(0.005)
        }
      }
    }
  }, 60_000)
})
