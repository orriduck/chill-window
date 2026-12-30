import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three/webgpu'
import { loadScapes } from '../../world/legScape'
import { WorldSpline, evaluateTrack2LateralOffset } from '../../world/WorldSpline'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { PortlandRoute } from '../../world/boston/portland/route'
import { CHARLES_BASIN_OUTER_RING } from '../../world/boston/portland/StationScenes'
import { portlandTowns } from '../../world/boston/portland/towns'
import { SOUTH_S } from '../../world/boston/BostonService'
import { roadGround } from '../../world/stations/legRoads'
import { buildCrossing } from '../../world/stations/legCrossings'
import { HouseFootprints } from '../../world/stations/houseFootprints'
import { setLegTreeWater } from '../../world/stations/stationKits'
import { ROAD_MARK_CODE, extractKitRoadClearanceSegments, newAcc, type StationKitData } from '../../world/stations/StationKitGeometry'
import { setRoadClearance, roadBlocksGreenery, clearRoadClearancePrefix } from '../../world/roadClearance'

const NORTH_DATA_OFFSET_M = 11229.58856864531

/** Returns distance from a 2D point (px, pz) to a convex hull in the XZ plane (0 if inside). */
function distToHullXZ(px: number, pz: number, hull: readonly [number, number][]): number {
  let inside = true
  let bestSq = Infinity
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length]
    const ex = b[0] - a[0], ez = b[1] - a[1]
    const cross = ex * (pz - a[1]) - ez * (px - a[0])
    if (cross < -1e-9) inside = false
    const len2 = ex * ex + ez * ez
    const t = len2 > 1e-12 ? Math.max(0, Math.min(1, ((px - a[0]) * ex + (pz - a[1]) * ez) / len2)) : 0
    const dx = px - (a[0] + ex * t), dz = pz - (a[1] + ez * t)
    const d2 = dx * dx + dz * dz
    if (d2 < bestSq) bestSq = d2
  }
  return inside ? 0 : Math.sqrt(bestSq)
}

function convexHullXZ(pts: [number, number][]): [number, number][] {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (s.length <= 2) return s
  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lo: [number, number][] = []
  for (const p of s) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop()
    lo.push(p)
  }
  const hi: [number, number][] = []
  for (let i = s.length - 1; i >= 0; i--) {
    const p = s[i]
    while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop()
    hi.push(p)
  }
  lo.pop(); hi.pop()
  return lo.concat(hi)
}

/** Clip triangle by linear inequality f(p) <= 0 using Sutherland-Hodgman. */
interface Vtx { x: number; z: number; u: number; b: number }
function clipPoly(poly: Vtx[], val: (v: Vtx) => number): Vtx[] {
  const out: Vtx[] = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length]
    const va = val(a), vb = val(b)
    const inA = va <= 1e-9, inB = vb <= 1e-9
    if (inA && inB) out.push(b)
    else if (inA && !inB) {
      const t = va / (va - vb)
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, u: a.u + (b.u - a.u) * t, b: a.b + (b.b - a.b) * t })
    } else if (!inA && inB) {
      const t = va / (va - vb)
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, u: a.u + (b.u - a.u) * t, b: a.b + (b.b - a.b) * t })
      out.push(b)
    }
  }
  return out
}

describe('Boston R12: river, linden trees, skewed crossing white lines', () => {
  it('north crossings #4..#9: 24/24 white edge-line centers (span.x = ±(half-0.45), tint.b < 0.5) reach track panel hull within <= 0.05 m', async () => {
    await loadScapes()
    const route = new PortlandRoute()
    route.leg = 'north'
    route.distance = NORTH_DATA_OFFSET_M - 8743
    const atS = SOUTH_S - route.distance
    const line = new WorldSpline(atS)
    line.bostonDeparture = true
    line.portland = route
    line.heading = 1
    const place = portlandTowns('north')(atS)
    const baseS = atS - place.past
    await place.line.loadCrossings!()
    const crossings = place.line.registeredCrossings!()
    const surface = new UnifiedWorldSurface(line)
    surface.ensureCacheAround(atS)
    const world = (past: number, lat: number) => {
      const p = line.sampleLocal(baseS + past)
      return { x: p.worldPos.x - p.flatLeft.x * lat, z: p.worldPos.z - p.flatLeft.z * lat }
    }
    const railY = (past: number) => line.sampleLocal(baseS + past).worldPos.y
    const track2 = (past: number) => evaluateTrack2LateralOffset(baseS + past)
    const ground = roadGround(surface, 'north')
    const anchor = line.sampleLocal(atS).worldPos.clone()
    const at = {
      world,
      railY,
      track2,
      ground,
      river: undefined,
      anchor: new Vector3(anchor.x, anchor.y, anchor.z),
      dryM: -Infinity,
      steelBridges: true,
      electrified: true
    }

    const failures: string[] = []
    for (let idx = 4; idx <= 9; idx++) {
      const c = crossings[idx]
      const acc = newAcc()
      buildCrossing(acc, c, crossings, at)
      const t2 = track2(c.points[c.mid].past)
      const midPast = c.points[c.mid].past
      // Build panel hull spanning [-PANEL_SIDE_M, t2 + PANEL_SIDE_M] along the crossing's actual skew projection
      const pL = 26
      const panelPts: [number, number][] = []
      for (const dp of [-pL, pL]) {
        for (const lat of [-2.35, t2 + 2.35]) {
          const w = world(midPast + dp, lat)
          panelPts.push([w.x - anchor.x, w.z - anchor.z])
        }
      }
      const hull = convexHullXZ(panelPts)
      const best = [Infinity, Infinity, Infinity, Infinity] // [negSide+edge, negSide-edge, posSide+edge, posSide-edge]
      const vtx = (i: number): Vtx => ({
        x: acc.pos[i * 3],
        z: acc.pos[i * 3 + 2],
        u: acc.span[i * 2],
        b: acc.tint[i * 4 + 2]
      })
      for (let ti = 0; ti < acc.idx.length; ti += 3) {
        const i0 = acc.idx[ti], i1 = acc.idx[ti + 1], i2 = acc.idx[ti + 2]
        const s0 = Math.round(acc.tint[i0 * 4 + 3] * 255)
        const s1 = Math.round(acc.tint[i1 * 4 + 3] * 255)
        const s2 = Math.round(acc.tint[i2 * 4 + 3] * 255)
        if (s0 < ROAD_MARK_CODE || s1 < ROAD_MARK_CODE || s2 < ROAD_MARK_CODE) continue
        const tri = [vtx(i0), vtx(i1), vtx(i2)]
        // Clip to tint.b <= 0.5
        const painted = clipPoly(tri, (v) => v.b - 0.5)
        if (painted.length < 3) continue
        for (const sideSign of [-1, 1] as const) {
          const targetU = sideSign * (c.halfM - 0.45)
          // Intersect painted poly with u = targetU
          const hits: Vtx[] = []
          for (let j = 0; j < painted.length; j++) {
            const a = painted[j], b = painted[(j + 1) % painted.length]
            const da = a.u - targetU, db = b.u - targetU
            if (Math.abs(da) < 1e-6) hits.push(a)
            if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
              const t = da / (da - db)
              hits.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, u: targetU, b: a.b + (b.b - a.b) * t })
            }
          }
          for (const h of hits) {
            const pr = surface.projectWorldXZToSpline(h.x + anchor.x, h.z + anchor.z)
            const panelSide = pr.lateralM < t2 * 0.5 ? 0 : 1
            const slot = panelSide * 2 + (sideSign > 0 ? 0 : 1)
            const d = distToHullXZ(h.x, h.z, hull)
            if (d < best[slot]) best[slot] = d
          }
        }
      }
      for (let s = 0; s < 4; s++) {
        if (best[s] > 0.05) {
          failures.push(`#${idx} corner[${s}] dist=${best[s].toFixed(4)}m`)
        }
      }
      console.log(`crossing #${idx}:`, best.map((d) => d.toFixed(4)).join(' / '))
    }
    expect(failures, failures.join('; ')).toEqual([])
  })

  it('roadBlocksGreenery blocks trees under elevated decks up to 16 m while keeping shrub default at 2.5 m', () => {
    clearRoadClearancePrefix('r12-test:')
    setRoadClearance('r12-test:elevated', [
      { ax: 0, az: -20, bx: 0, bz: 20, yA: 18, yB: 18, halfM: 4 }
    ])
    // Ground is at y = 9.5 m -> deck is 8.5 m above ground (like #141 / #147 / #16)
    expect(roadBlocksGreenery(0, 0, 9.5)).toBe(false) // shrub default (2.5 m)
    expect(roadBlocksGreenery(0, 0, 9.5, 0.85, 16)).toBe(true) // tree deck clearance (16 m)
    expect(roadBlocksGreenery(10, 0, 9.5, 0.85, 16)).toBe(false) // healthy tree well outside deck
    clearRoadClearancePrefix('r12-test:')
  })

  it('R14: boston-south elevated kit roads block all 4 R13 street-linden trees while leaving shrubs clear', async () => {
    await loadScapes()
    const kit = JSON.parse(readFileSync(resolve('public/stations/boston-south.json'), 'utf8')) as StationKitData
    const route = new PortlandRoute()
    const sp = new WorldSpline(SOUTH_S)
    sp.bostonDeparture = true
    sp.portland = route
    const smp = sp.sampleLocal(SOUTH_S)
    const fl = Math.hypot(smp.tangent.x, smp.tangent.z) || 1
    const placer = {
      fx: smp.tangent.x / fl,
      fz: smp.tangent.z / fl,
      lx: smp.flatLeft.x,
      lz: smp.flatLeft.z,
      ground: () => ({ y: smp.worldPos.y, h: 0 }),
      railY: () => smp.worldPos.y,
    }
    const anchor = { x: smp.worldPos.x, y: smp.worldPos.y, z: smp.worldPos.z }
    clearRoadClearancePrefix('r14-linden:')
    setRoadClearance('r14-linden:bos', extractKitRoadClearanceSegments(kit, placer as never, anchor, true))
    const r13Lindens: [string, number, number][] = [
      ['19 (#141)', 179.704, -760.267],
      ['1 (#147)', 168.922, -703.679],
      ['55 (#16)', 131.116, -713.029],
      ['9 (#16)', 130.736, -704.619],
    ]
    for (const [label, wx, wz] of r13Lindens) {
      expect(roadBlocksGreenery(wx, wz, smp.worldPos.y, undefined, 16), `${label} tree blocked under elevated deck`).toBe(true)
      expect(roadBlocksGreenery(wx, wz, smp.worldPos.y, undefined, 2.5), `${label} shrub stays unblocked under high deck`).toBe(false)
    }
    clearRoadClearancePrefix('r14-linden:')
  })

  it('R14: B27 Charles River bed 17342 and Ring1 11303 are depressed below y=5.142 m water plane', async () => {
    await loadScapes()
    const outer = new HouseFootprints()
    outer.add([...CHARLES_BASIN_OUTER_RING])
    setLegTreeWater(SOUTH_S - 5454.66, outer, true)
    try {
      const route = new PortlandRoute()
      route.leg = 'west'
      route.distance = 5400
      const sp = new WorldSpline(SOUTH_S - 5400)
      sp.bostonDeparture = true
      sp.portland = route
      const surface = new UnifiedWorldSurface(sp)
      surface.ensureCacheAround(SOUTH_S - 5400)
      expect(surface.evaluateWorldSurface(4671, -1357).height).toBeLessThanOrEqual(3.642 + 1e-6)
      expect(surface.evaluateWorldSurface(4696.104, -1226.784).height).toBeLessThanOrEqual(3.642 + 1e-6)
    } finally {
      setLegTreeWater(SOUTH_S - 5454.66, outer, false)
    }
  })
})
