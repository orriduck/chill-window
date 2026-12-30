import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ROADS as northRoadData } from '../../world/boston/portland/towns/northRoads'
import { CROSSINGS as northCrossingData } from '../../world/boston/portland/towns/northCrossings'
import { ROADS as westRoadData } from '../../world/boston/portland/towns/westRoads'
import { decodeCrossings } from '../../world/crossings'
import { compatibleRoadClass, decodeRoads, giveWayToCrossings, pruneOrphanBridgeStubs } from '../../world/stations/legRoads'

describe('Boston South P0 Round 1 regression guards', () => {
  it('allows compatible cross-class bridge/crossing transitions and rejects incompatible ones', () => {
    expect(compatibleRoadClass(2, 3)).toBe(true)
    expect(compatibleRoadClass(5, 0)).toBe(true)
    expect(compatibleRoadClass(3, 4)).toBe(true)
    expect(compatibleRoadClass(6, 2)).toBe(true)
    expect(compatibleRoadClass(6, 3)).toBe(true)
    expect(compatibleRoadClass(5, 2)).toBe(true)
    expect(compatibleRoadClass(0, 7)).toBe(false)
    expect(compatibleRoadClass(0, 9)).toBe(false)
  })

  it('deduplicates collinear overlapping bridge:true roads against north over crossings without dropping parallel ramps', () => {
    const northRoads = decodeRoads(northRoadData, (m) => m)
    const northCrossings = decodeCrossings(northCrossingData, (m) => m)
    const after = giveWayToCrossings(northRoads, northCrossings)

    const countTightOverlaps = (roads: typeof after.roads) => {
      let dup = 0
      for (const c of northCrossings.filter((x) => x.kind === 'over')) {
        const bridges = roads.filter((r) => r.bridge && r.from < c.to + 4 && r.to > c.from - 4)
        for (const r of bridges) {
          let hit = false
          for (let i = 1; i < r.points.length && !hit; i++) {
            const a = r.points[i - 1], b = r.points[i]
            const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy)
            if (len < 0.01) continue
            const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2
            const ux = dx / len, uy = dy / len
            for (let j = 1; j < c.points.length; j++) {
              const p = c.points[j - 1], q = c.points[j]
              const cdx = q.past - p.past, cdy = q.lat - p.lat, cl = Math.hypot(cdx, cdy)
              if (cl < 0.01) continue
              const dot = Math.abs(cdx * ux + cdy * uy) / cl
              const t = ((mx - p.past) * cdx + (my - p.lat) * cdy) / (cl * cl)
              if (t < -0.05 || t > 1.05) continue
              const lat = Math.abs((mx - p.past) * cdy - (my - p.lat) * cdx) / cl
              if (dot > 0.9 && lat < 2.0) {
                hit = true
                break
              }
            }
          }
          if (hit) dup++
        }
      }
      return dup
    }

    expect(countTightOverlaps(northRoads.roads)).toBeGreaterThan(0)
    expect(countTightOverlaps(after.roads)).toBe(0)
  })

  it('prunes degenerate isolated bridge stub m=-5193.5 on westRoads while preserving connected bridges', () => {
    const westRoads = decodeRoads(westRoadData, (m) => m)
    const pruned = pruneOrphanBridgeStubs(westRoads.roads, [])
    expect(westRoads.roads.some((r) => r.bridge && r.from <= -5191 && r.to >= -5196)).toBe(true)
    expect(pruned.some((r) => r.bridge && r.from <= -5191 && r.to >= -5196)).toBe(false)
    expect(pruned.filter((r) => r.bridge).length).toBe(westRoads.roads.filter((r) => r.bridge).length - 1)
  })

  it('keeps boston-south.terrain.json free of zero-fill perimeter mask cliffs', () => {
    const t = JSON.parse(readFileSync(resolve('public/stations/boston-south.terrain.json'), 'utf8'))
    const n: number = t.n
    const cellM: number = t.cellM
    const buf = Buffer.from(t.h, 'base64')
    const cx = (n - 1) / 2
    const cy = (n - 1) / 2
    const maskR = cx * cellM
    let zeroFillCliffs = 0
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const v = buf.readInt16LE((r * n + c) * 2) / 10
        const d = Math.hypot((c - cx) * cellM, (r - cy) * cellM)
        for (const [dr, dc] of [[1, 0], [0, 1]]) {
          const nr = r + dr, nc = c + dc
          if (nr >= n || nc >= n) continue
          const nv = buf.readInt16LE((nr * n + nc) * 2) / 10
          const nd = Math.hypot((nc - cx) * cellM, (nr - cy) * cellM)
          const slope = Math.abs(nv - v) / cellM
          if (slope > 0.5 && (d > maskR || nd > maskR) && (v === 0 || nv === 0)) {
            zeroFillCliffs++
          }
        }
      }
    }
    expect(zeroFillCliffs).toBe(0)
  })

  it('keeps coastal Boston/Portland alpineFactor strictly 0 in HorizonBandSystem while keeping alpine peaks sharp', () => {
    const src = readFileSync(resolve('src/world/regions/horizons/HorizonBandSystem.ts'), 'utf8')
    expect(src).toContain('const alpineFactor = smoothstep(float(180), float(340), this.uRelief)')
    const smoothstep = (e0: number, e1: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
      return t * t * (3 - 2 * t)
    }
    const alpineFactorAt = (reliefM: number) => smoothstep(180, 340, reliefM)
    expect(alpineFactorAt(134.4)).toBe(0) // boston-south / providence / new-haven-union
    expect(alpineFactorAt(153.6)).toBe(0) // portland-me
    expect(alpineFactorAt(243.2)).toBeGreaterThan(0.3) // sargans / chur / zurich-hb
    expect(alpineFactorAt(340)).toBe(1)
  })
})
