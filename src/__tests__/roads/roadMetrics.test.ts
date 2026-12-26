import { existsSync, readFileSync } from 'node:fs'
import { Quaternion, Vector3 } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { MAJOR, expectedWidthM, kitJunctions, matchPoints, measureTile, readWay, sampleWays, wayGaps } from '../../../scripts/lib/roadMetrics.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { deriveStreets } from '../../../tools/station-refs/lib/streets.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { KIT_ROAD_FLAG_BRIDGE, KIT_ROAD_FLAG_ONEWAY, buildKit, encodeRoadFlags, isSubsurfaceRoad, roadHalfWidthDm } from '../../../tools/station-refs/lib/kit.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { makeFrame } from '../../../tools/station-refs/lib/geo.mjs'
// @ts-expect-error -- ESM Node script without TypeScript declaration file
import { compileRoadGraph, serializeRoadGraph } from '../../../tools/station-refs/lib/roadGraph.mjs'
import {
  ROAD_LIFT_M,
  SURF_PLAIN,
  buildRoads,
  buildStreetProps,
  crossingPaths,
  decodeKitRoad,
  groundClasses,
  newAcc,
  roadGraphCrossingPaths,
  roadJunctions,
  type KitExclusion,
  type KitPlacer,
  type SerializedRoadGraph,
  type StationKitData,
  type StreetProps
} from '../../world/stations/StationKitGeometry'
import { createStreetPropGeometries } from '../../world/stations/streetPropGeometry'

describe('road metrics', () => {
  it('encodes and decodes v2 kit roads (flags + halfWidthDm) and keeps legacy v1 backward compatibility', () => {
    const flags = encodeRoadFlags({ bridge: true, oneway: true, layer: 2 })
    expect(flags & KIT_ROAD_FLAG_BRIDGE).toBe(KIT_ROAD_FLAG_BRIDGE)
    expect(flags & KIT_ROAD_FLAG_ONEWAY).toBe(KIT_ROAD_FLAG_ONEWAY)
    const v2 = decodeKitRoad([2, flags, roadHalfWidthDm('primary', { lanes: 2, oneway: 1 }), 0, 0, 100, 0])
    expect(v2).toMatchObject({ cls: 2, bridge: true, oneway: true, layer: 2, halfWidthM: 3.3, coordOffset: 3 })

    const negFlags = encodeRoadFlags({ layer: -1 })
    expect(decodeKitRoad([4, negFlags, 40, 0, 0, 50, 0]).layer).toBe(-1)

    const v1 = decodeKitRoad([2, 1, 0, 0, 100, 0])
    expect(v1).toMatchObject({ cls: 2, bridge: true, oneway: false, layer: 0, halfWidthM: 5.5, coordOffset: 2 })

    const over = [4, encodeRoadFlags({ bridge: true, layer: 1 }), 33, -1000, 0, 1000, 0]
    const under = [6, encodeRoadFlags({ layer: 0 }), 30, 0, 0, 0, 800]
    expect(kitJunctions([over, under], 500)).toHaveLength(0)
  })

  it('deduplicates opposite-facing overlapping crosswalks on short connector stubs and prefers OSM-tagged crossings', () => {
    const crossings = roadGraphCrossingPaths({
      v: 1,
      edges: [],
      junctions: [],
      bridges: [],
      portals: [],
      duals: [],
      crossings: [
        [-1232, -2539, 71, 50, 4],
        [-1231, -2533, -109, 50, 1],
        [-1192, -2420, 71, 65, 4]
      ]
    }, 600)
    expect(crossings).toHaveLength(2)
    // Kept the OSM-tagged crossing (-109 deg) over the synthetic setback (71 deg) on the overlapping stub.
    expect(crossings[0].pts[1][1]).toBeLessThan(crossings[0].pts[0][1])
  })

  it('extends wide-arterial signal mast arms over the roadway while facing oncoming traffic', () => {
    const geos = createStreetPropGeometries()
    geos.signalMast.computeBoundingBox()
    const armTipLocal = new Vector3(geos.signalMast.boundingBox!.min.x, 0, 0)
    expect(armTipLocal.x).toBeLessThan(-4)

    for (const [fx, fz] of [
      [0, 1],
      [1, 0],
      [Math.SQRT1_2, Math.SQRT1_2]
    ] as const) {
      const lx = fz, lz = -fx
      const placer: KitPlacer = {
        fx,
        fz,
        lx,
        lz,
        track: (x, z) => [fx * x + fz * z, lx * x + lz * z],
        ground: () => ({ low: 0, mid: 0, high: 0 }),
        line: (a) => ({ x: fx * a, z: fz * a, lx, lz, y: 0 })
      }
      const ex: KitExclusion = { trackMinLeft: -8, trackMaxLeft: 8, trackEndAlong: 1000, boxes: [], rails: [], ballast: [] }
      // Wide arterial (halfWidth = 6 m) offset at left = 80 m, running along +along from 0 to 100 m
      const kit = {
        roads: [[2, 0, 60, 0, 800, 1000, 800]],
        signals: [500, 800]
      } as unknown as StationKitData
      const props: StreetProps = { lamps: [], cars: [], bollards: [], signals: [], signalMasts: [] }
      for (const _ of buildStreetProps(kit, placer, ex, props)) { /* drain */ }
      expect(props.signalMasts!.length).toBe(4)

      const [px, , pz, yaw] = props.signalMasts!
      const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw)
      const armWorld = armTipLocal.clone().applyQuaternion(q)
      const tipX = px + armWorld.x, tipZ = pz + armWorld.z
      const roadCenterLeft = 80
      const poleDist = Math.abs(lx * px + lz * pz - roadCenterLeft)
      const tipDist = Math.abs(lx * tipX + lz * tipZ - roadCenterLeft)
      expect(tipDist).toBeLessThan(poleDist - 3.5)

      const lensDir = new Vector3(0, 0, 1).applyQuaternion(q)
      const roadDirDot = lensDir.x * fx + lensDir.z * fz
      expect(roadDirDot).toBeLessThan(-0.99)
    }
  })

  it('adds Ring A industrial lot ground and concrete curb/turnaround aprons for stubbed cls:9 service roads', () => {
    const kit = {
      a: [[120, 0, -1, 0, 0, 3000, 3000, 3100, 3000, 3100, 3100, 3000, 3100]],
      green: [],
      water: [],
      rails: [],
      roads: [[9, 0, 20, 400, -1000, 1200, -1000]]
    } as unknown as StationKitData
    const classOf = groundClasses(kit)
    // Cell around the Ring A cls:9 service drive (a=80m, l=-100m) gets asphalt lot ground instead of bare terrain.
    expect(classOf(80, -100, Math.floor(80 / 40), Math.floor(-100 / 40))).not.toBeNull()

    const placer: KitPlacer = {
      fx: 0,
      fz: 1,
      lx: 1,
      lz: 0,
      track: (x, z) => [z, x],
      ground: () => ({ low: 0, mid: 0, high: 0 }),
      line: (a) => ({ x: 0, z: a, lx: 1, lz: 0, y: 0 })
    }
    const ex: KitExclusion = { trackMinLeft: -8, trackMaxLeft: 8, trackEndAlong: 1000, boxes: [], rails: [], ballast: [] }
    const acc = newAcc()
    for (const _ of buildRoads(kit, placer, ex, acc, 1000)) { /* drain */ }

    let curbTopVerts = 0
    let maxCurbY = -Infinity
    let minRoadY = Infinity
    for (let i = 0; i < acc.pos.length / 3; i++) {
      const code = Math.round(acc.tint[i * 4 + 3] * 255)
      const y = acc.pos[i * 3 + 1]
      const ny = acc.nrm[i * 3 + 1]
      if (code === SURF_PLAIN && ny > 0.9) {
        curbTopVerts++
        if (y > maxCurbY) maxCurbY = y
      } else if (code >= 16 && ny > 0.9) {
        if (y < minRoadY) minRoadY = y
      }
    }
    expect(curbTopVerts).toBeGreaterThan(20)
    expect(maxCurbY).toBeLessThan(ROAD_LIFT_M)
    expect(maxCurbY).toBeLessThan(minRoadY)
  })

  it('keeps signal poles outside every road footprint, junction fill and crosswalk with >= 4.5 m spacing across NEC stations', () => {
    const ptInRing = (px: number, py: number, ring: [number, number][]) => {
      let inside = false
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j]
        if (((yi > py) !== (yj > py)) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside
      }
      return inside
    }
    const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
      const ux = bx - ax, uy = by - ay, l2 = ux * ux + uy * uy
      const t = l2 > 1e-9 ? Math.max(0, Math.min(1, ((px - ax) * ux + (py - ay) * uy) / l2)) : 0
      return Math.hypot(px - ax - ux * t, py - ay - uy * t)
    }
    // Identity placer: kit-local (a, l) maps directly to world (z = a, x = l)
    const placer: KitPlacer = {
      fx: 0,
      fz: 1,
      lx: 1,
      lz: 0,
      track: (x, z) => [z, x],
      ground: () => ({ low: 0, mid: 0, high: 0 }),
      line: (a) => ({ x: 0, z: a, lx: 1, lz: 0, y: 0 })
    }
    const ex: KitExclusion = { trackMinLeft: -8, trackMaxLeft: 8, trackEndAlong: 1000, boxes: [], rails: [], ballast: [] }

    for (const id of ['toledo', 'cleveland', 'erie', 'buffalo-depew', 'rochester', 'syracuse', 'albany-rensselaer', 'poughkeepsie', 'providence', 'new-haven-union', 'boston-south', 'new-york-penn'] as const) {
      const rawKit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8')) as StationKitData
      const sp = `docs/landscape/stations/streets/${id}.json`
      const op = `docs/landscape/stations/osm/${id}.json`
      const rg: SerializedRoadGraph | null = existsSync(sp)
        ? serializeRoadGraph(compileRoadGraph({
            streets: JSON.parse(readFileSync(sp, 'utf8')),
            osm: existsSync(op) ? JSON.parse(readFileSync(op, 'utf8')) : null
          }))
        : null

      // Boston South & NY Penn have no OSM traffic_signals nodes in their kits; seed signals at real major junctions too
      // so legacy non-roadGraph signal placement is verified on real intersection geometry rather than vacuously on 0 nodes.
      let kit = rawKit
      if (!rawKit.signals?.length) {
        const seeded: number[] = []
        const jMap = roadJunctions(rawKit)
        for (const [k, rows] of jMap) {
          const [aDm, lDm] = k.split(',').map(Number)
          if (Math.hypot(aDm / 10, lDm / 10) > 600) continue
          if (rows.some((r) => decodeKitRoad(rawKit.roads[r]).cls <= 4)) seeded.push(aDm, lDm)
        }
        kit = { ...rawKit, signals: seeded }
      }

      const props: StreetProps = { lamps: [], cars: [], bollards: [], signals: [], signalMasts: [] }
      for (const _ of buildStreetProps(kit, placer, ex, props, rg ? { roadGraph: rg } : undefined)) { /* drain */ }

      const poles: [number, number][] = []
      for (const list of [props.signals, props.signalMasts ?? []]) {
        for (let i = 0; i + 3 < list.length; i += 4) poles.push([list[i + 2], list[i]]) // (a = z, l = x)
      }
      expect(poles.length, `${id} should place signal poles`).toBeGreaterThan(20)

      // Build surface road segments & junction polygons for strict geometric verification.
      const roadRows = rg ? rg.edges : kit.roads
      const surfaceSegs: [number, number, number, number, number][] = []
      for (const row of roadRows) {
        const dec = decodeKitRoad(row)
        if (dec.bridge || dec.layer !== 0) continue
        for (let i = dec.coordOffset; i + 3 < row.length; i += 2) {
          surfaceSegs.push([row[i] / 10, row[i + 1] / 10, row[i + 2] / 10, row[i + 3] / 10, dec.halfWidthM])
        }
      }
      const jPolys: [number, number][][] = []
      if (rg) {
        for (const jRow of rg.junctions) {
          const flags = jRow[1]
          const layer = ((flags >> 2) & 0xf) - 4
          if ((flags & KIT_ROAD_FLAG_BRIDGE) !== 0 || layer !== 0) continue
          const poly: [number, number][] = []
          for (let i = 2; i + 1 < jRow.length; i += 2) poly.push([jRow[i] / 10, jRow[i + 1] / 10])
          if (poly.length >= 3) jPolys.push(poly)
        }
      }
      const crossings = rg ? roadGraphCrossingPaths(rg, 2000) : crossingPaths(kit, roadJunctions(kit))
      const crossBoxes = crossings
        .filter((c) => c.pts.length >= 2 && c.bands.length > 0)
        .map((c) => {
          const [x0, y0] = c.pts[0], [x1, y1] = c.pts[c.pts.length - 1]
          const len = Math.hypot(x1 - x0, y1 - y0)
          return { x0, y0, ux: (x1 - x0) / len, uy: (y1 - y0) / len, len, half: c.bands[0].half }
        })

      let inRoad = 0
      let inJunc = 0
      let inCrosswalk = 0
      let minSpacing = Infinity
      for (let i = 0; i < poles.length; i++) {
        const [pa, pl] = poles[i]
        for (let j = i + 1; j < poles.length; j++) {
          const d = Math.hypot(pa - poles[j][0], pl - poles[j][1])
          if (d < minSpacing) minSpacing = d
        }
        if (surfaceSegs.some(([a0, l0, a1, l1, h]) => segDist(pa, pl, a0, l0, a1, l1) < h)) inRoad++
        if (jPolys.some((poly) => ptInRing(pa, pl, poly))) inJunc++
        if (
          crossBoxes.some((cb) => {
            const dx = pa - cb.x0, dy = pl - cb.y0
            const along = dx * cb.ux + dy * cb.uy
            const across = Math.abs(-dx * cb.uy + dy * cb.ux)
            return along >= 0 && along <= cb.len && across <= cb.half
          })
        ) {
          inCrosswalk++
        }
      }
      expect(inRoad, `${id}: zero poles inside any road edge asphalt`).toBe(0)
      expect(inJunc, `${id}: zero poles inside any junction polygon`).toBe(0)
      expect(inCrosswalk, `${id}: zero poles inside any crosswalk/stop-line box`).toBe(0)
      expect(minSpacing, `${id}: minimum pole-to-pole spacing >= 4.5 m`).toBeGreaterThanOrEqual(4.5)

      if (rg) {
        expect(crossings.some((c) => c.bands[0]?.stopBar !== undefined), `${id}: approaching crosswalks include stop bars`).toBe(true)
      }
    }
  })
})
