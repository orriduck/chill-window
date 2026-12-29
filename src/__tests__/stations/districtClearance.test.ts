import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'
import { Mesh, Ray, Vector3, type Object3D } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { SOUTH_S } from '../../world/boston/BostonService'
import { PortlandRoute } from '../../world/boston/portland/route'
import { southOrigin } from '../../world/boston/ProvidenceApproach'
import { loadScapes } from '../../world/legScape'
import { WorldSpline } from '../../world/WorldSpline'
import { secondTrackAt } from '../../world/secondTrack'
// @ts-expect-error Offline ESM bake check
import { clearanceStretches, clearanceSweep } from '../../../tools/station-packs/clearance.mjs'

const CELL_M = 6
let scene: Object3D
/** Triangles of the roads and the ground, by map cell: a ray through the whole city is slow. */
let cells: Map<string, number[][]>
beforeAll(async () => {
  await loadScapes()
  const bytes = Uint8Array.from(readFileSync('src/world/boston/boston-district.glb'))
  scene = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer, '')).scene as unknown as Object3D
  scene.updateMatrixWorld(true)
  cells = new Map()
  scene.traverse(node => {
    if (!(node instanceof Mesh) || !node.name.includes('_roads')) return
    const { index, attributes: { position } } = node.geometry, v = new Vector3()
    for (let i = 0; i < index!.count; i += 3) {
      const t = [0, 1, 2].flatMap(k => v.fromBufferAttribute(position, index!.getX(i + k)).applyMatrix4(node.matrixWorld).toArray())
      const [x0, x1, z0, z1] = [Math.min(t[0], t[3], t[6]), Math.max(t[0], t[3], t[6]), Math.min(t[2], t[5], t[8]), Math.max(t[2], t[5], t[8])].map(m => Math.floor(m / CELL_M))
      if ((x1 - x0) * (z1 - z0) > 10_000) continue
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const key = `${x},${z}`
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key)!.push(t)
      }
    }
  })
})

/** Heights of the road and ground surfaces on a vertical line, from the top, in the frame of the station. */
const heights = (along: number, left: number) => {
  const found: number[] = []
  for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of cells.get(`${Math.floor(left / CELL_M)},${Math.floor(along / CELL_M)}`) ?? []) {
    const area = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
    if (Math.abs(area) < 1e-6) continue
    const u = ((bz - cz) * (left - cx) + (cx - bx) * (along - cz)) / area, v = ((cz - az) * (left - cx) + (ax - cx) * (along - cz)) / area
    if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) found.push(u * ay + v * by + (1 - u - v) * cy)
  }
  return found.sort((p, q) => q - p)
}

it('keeps the ground, the roads and the city of Boston South out of the train on every line of the station', () => {
  const arriving = new WorldSpline(SOUTH_S), stop = arriving.sampleLocal(SOUTH_S), at = southOrigin(stop.worldPos, stop.flatLeft)
  const leaving = new WorldSpline(SOUTH_S)
  leaving.bostonDeparture = true
  leaving.portland = new PortlandRoute()
  const datum = leaving.sampleLocal(SOUTH_S).worldPos.y
  const line = (point: (d: number) => { x: number; y: number; z: number }) =>
    Array.from({ length: 2400 }, (_, i) => ({ ...point(-100 - i * 2), d: -100 - i * 2 }))
  const sweep = clearanceSweep({
    providence: line(d => {
      const p = arriving.sampleLocal(SOUTH_S + d).worldPos.clone().sub(at)
      return { x: p.dot(stop.flatLeft), y: p.y, z: p.dot(stop.tangent) }
    }),
    portland: line(d => {
      const p = leaving.sampleLocal(SOUTH_S + d).worldPos
      return { x: p.x, y: p.y - datum, z: p.z }
    })
  })
  const inside: string[] = []
  scene.traverse(node => {
    if (!(node instanceof Mesh) || 'isInstancedMesh' in node) return
    const position = node.geometry.getAttribute('position'), v = new Vector3()
    const pos = Array.from({ length: position.count }, (_, i) => v.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld).toArray()).flat()
    for (const h of clearanceStretches(sweep({ pos, idx: [...node.geometry.index!.array] }))) {
      inside.push(`${node.name}: ${h.track} ${-h.to} to ${-h.from} m, ${h.y0.toFixed(1)} to ${h.y1.toFixed(1)} m over the rail`)
    }
  })
  expect(inside).toEqual([])
})

it('stacks the roads of the South Bay interchange below, at and above the ground', () => {
  let low = 0, high = 0, stacked = 0
  for (let along = -760; along <= -420; along += 10) for (let left = 0; left <= 300; left += 10) {
    const all = heights(along, left)
    if (all.at(-1)! < -4) low++
    if (all[0] > 6) high++
    if (all[0] > 6 && all.at(-1)! < -4) stacked++
  }
  // Tenths of a hectare.
  expect(low).toBeGreaterThan(40)
  expect(high).toBeGreaterThan(100)
  expect(stacked).toBeGreaterThan(10)
})

it.each([
  ['Harrison Avenue', [-541, 419], [-603, 414]],
  ['Washington Street', [-551, 536], [-610, 527]],
  ['Shawmut Avenue', [-556, 652], [-622, 638]],
  ['Tremont Street', [-589, 849], [-634, 869]],
  ['Arlington Street', [-609, 933], [-639, 894]],
  ['Columbus Avenue', [-703, 1196], [-756, 1217]],
  ['Cahners Place', [-711.6, 1209.9], [-709.3, 1214.6]]
])('joins the bridge of %s to the street at both ends', (_, from, to) => {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]), steps: string[] = []
  let last: number | undefined
  for (let d = -9.7; d < length + 10; d += 0.5) {
    const y = heights(from[0] + (to[0] - from[0]) * d / length, from[1] + (to[1] - from[1]) * d / length)[0]
    if (last !== undefined && Math.abs(y - last) > 0.2) steps.push(`${d} m: ${(y - last).toFixed(2)} m`)
    last = y
  }
  expect(steps).toEqual([])
})

it('paints the lanes along the whole length of a road, also far from the station', () => {
  let long = 0
  scene.traverse(node => {
    if (!(node instanceof Mesh) || !node.name.includes('_roads_')) return
    const { index, attributes } = node.geometry, scale = node.userData.spanScale as number
    const tint = attributes._tint, span = attributes._span, from = new Vector3(), to = new Vector3()
    for (let i = 0; i < index!.count; i++) {
      const a = index!.getX(i), b = index!.getX(i % 3 === 2 ? i - 2 : i + 1), code = Math.round(tint.getW(a) * 255)
      if (code < 16 || code > 20 || tint.getZ(a) > 0.5 || span.getX(a) !== span.getX(b)) continue
      const length = from.fromBufferAttribute(attributes.position, a).applyMatrix4(node.matrixWorld)
        .distanceTo(to.fromBufferAttribute(attributes.position, b).applyMatrix4(node.matrixWorld))
      if (length < 20) continue
      long++
      expect(Math.abs(span.getY(a) - span.getY(b)) * scale / length).toBeGreaterThan(0.7)
    }
  })
  expect(long).toBeGreaterThan(100)
})

it('lets riders see through the Pike barrier beside the Back Bay approach', () => {
  const spline = new WorldSpline(SOUTH_S)
  spline.bostonDeparture = true
  spline.portland = new PortlandRoute()
  const datum = spline.sampleLocal(SOUTH_S).worldPos.y
  const hit = new Vector3()
  let blocked = 0
  // At seated eye height, look across the shoulder to the first lane.
  // The guard beam and its posts can obscure part of the approach.
  for (let d = 1600; d <= 1780; d += 5) {
    const { worldPos, flatLeft } = spline.sampleLocal(SOUTH_S - d)
    const eye = worldPos.clone()
    eye.y += 2.4 - datum
    const ray = new Ray(eye, flatLeft.clone())
    for (let step = 0; step <= 10; step++) {
      const p = ray.at(step, hit)
      const triangles = cells.get(`${Math.floor(p.x / CELL_M)},${Math.floor(p.z / CELL_M)}`) ?? []
      if (!triangles.some(t => ray.intersectTriangle(new Vector3().fromArray(t), new Vector3().fromArray(t, 3),
        new Vector3().fromArray(t, 6), false, hit) && hit.distanceTo(eye) < 10)) continue
      blocked++
      break
    }
  }
  expect(blocked).toBeLessThan(20)
})

it('keeps baked roadLevels ground out of the NEC_Cover inner walls along the Back Bay cut (SE-BOS-001)', () => {
  const spline = new WorldSpline(SOUTH_S)
  const stop = spline.sampleLocal(SOUTH_S)
  const at = southOrigin(stop.worldPos, stop.flatLeft)
  const segs: { x: number; z: number; y: number; lx: number; lz: number }[] = []
  for (let d = -1820; d <= -1630; d += 1) {
    const smp = spline.sampleLocal(SOUTH_S + d)
    if (smp.tunnelFactor < 0.45) continue
    const p = smp.worldPos.clone().sub(at)
    segs.push({
      x: p.dot(stop.flatLeft),
      z: p.dot(stop.tangent),
      y: p.y,
      lx: smp.flatLeft.dot(stop.flatLeft),
      lz: smp.flatLeft.dot(stop.tangent)
    })
  }
  const cell = 10
  const grid = new Map<string, typeof segs>()
  for (const s of segs) {
    const key = `${Math.floor(s.x / cell)},${Math.floor(s.z / cell)}`
    let bucket = grid.get(key)
    if (!bucket) grid.set(key, (bucket = []))
    bucket.push(s)
  }
  // Double-track NEC_Cover bore walls relative to Track 1 center: -2.10 ± 5.35 m => left +3.25 m, right -7.45 m.
  const walls = [3.25, -7.45]
  let piercing = 0
  scene.traverse(node => {
    if (!(node instanceof Mesh) || !node.name.includes('roads_outer')) return
    const pos = node.geometry.getAttribute('position')
    const idx = node.geometry.index!
    const v = new Vector3()
    for (let i = 0; i < idx.count; i += 3) {
      const tri = [0, 1, 2].map(k => {
        v.fromBufferAttribute(pos, idx.getX(i + k)).applyMatrix4(node.matrixWorld)
        return [v.x, v.y, v.z] as const
      })
      const mx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3
      const mz = (tri[0][2] + tri[1][2] + tri[2][2]) / 3
      const near = grid.get(`${Math.floor(mx / cell)},${Math.floor(mz / cell)}`)
      if (!near) continue
      let best = near[0]
      let bestDistSq = Infinity
      for (const s of near) {
        const d2 = (s.x - mx) ** 2 + (s.z - mz) ** 2
        if (d2 < bestDistSq) {
          bestDistSq = d2
          best = s
        }
      }
      if (bestDistSq > 100) continue
      const fls = tri.map(p => (p[0] - best.x) * best.lx + (p[2] - best.z) * best.lz)
      for (const wall of walls) {
        if (!(Math.min(...fls) < wall && Math.max(...fls) > wall)) continue
        let maxY = -Infinity
        for (const [e0, e1] of [[0, 1], [1, 2], [2, 0]] as const) {
          if ((fls[e0] - wall) * (fls[e1] - wall) <= 0 && fls[e0] !== fls[e1]) {
            const u = (wall - fls[e0]) / (fls[e1] - fls[e0])
            maxY = Math.max(maxY, tri[e0][1] + u * (tri[e1][1] - tri[e0][1]))
          }
        }
        // Check below the overpass/cover roof soffit (~6.0 m above rail) so street decks on top of the bore are excluded.
        if (maxY > best.y - 0.1 && maxY < best.y + 5.8) piercing++
      }
    }
  })
  expect(piercing).toBe(0)
})

it('keeps baked road surfaces off the Portland departure Track 1 and Track 2 ballast (incl. Back Bay 2.300 km)', () => {
  const leaving = new WorldSpline(SOUTH_S)
  leaving.bostonDeparture = true
  leaving.portland = new PortlandRoute()
  const datum = leaving.sampleLocal(SOUTH_S).worldPos.y
  const pts: { d: number; x: number; y: number; z: number; lx: number; lz: number; t2m: number }[] = []
  for (let d = -2600; d <= -100; d += 2) {
    const s = SOUTH_S + d
    const smp = leaving.sampleLocal(s)
    const t2 = secondTrackAt(leaving, s)
    pts.push({ d, x: smp.worldPos.x, y: smp.worldPos.y - datum, z: smp.worldPos.z, lx: smp.flatLeft.x, lz: smp.flatLeft.z, t2m: t2?.m ?? 0 })
  }
  const cell = 12
  const grid = new Map<string, typeof pts>()
  for (const p of pts) {
    const k = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`
    let bucket = grid.get(k)
    if (!bucket) grid.set(k, (bucket = []))
    bucket.push(p)
  }
  const overlaps: string[] = []
  scene.traverse(node => {
    if (!(node instanceof Mesh) || !node.name.includes('_roads_')) return
    const { index, attributes: { position, _tint: tint } } = node.geometry
    const v = new Vector3()
    for (let i = 0; i < index!.count; i += 3) {
      const code = Math.round(tint.getW(index!.getX(i)) * 255)
      if (code < 16 || code > 28) continue
      const tri = [0, 1, 2].map(k => v.fromBufferAttribute(position, index!.getX(i + k)).applyMatrix4(node.matrixWorld).toArray())
      const minY = Math.min(tri[0][1], tri[1][1], tri[2][1]), maxY = Math.max(tri[0][1], tri[1][1], tri[2][1])
      if (maxY - minY > 0.3) continue
      const cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3
      const minX = Math.min(tri[0][0], tri[1][0], tri[2][0]), maxX = Math.max(tri[0][0], tri[1][0], tri[2][0])
      const minZ = Math.min(tri[0][2], tri[1][2], tri[2][2]), maxZ = Math.max(tri[0][2], tri[1][2], tri[2][2])
      const [ax, az, bx, bz, dx, dz] = [tri[0][0], tri[0][2], tri[1][0], tri[1][2], tri[2][0], tri[2][2]]
      const area = (bz - dz) * (ax - dx) + (dx - bx) * (az - dz)
      if (Math.abs(area) < 1e-6) continue
      for (let gx = Math.floor((minX - 6) / cell); gx <= Math.floor((maxX + 6) / cell); gx++) {
        for (let gz = Math.floor((minZ - 6) / cell); gz <= Math.floor((maxZ + 6) / cell); gz++) {
          for (const p of grid.get(`${gx},${gz}`) ?? []) {
            const tracks = p.t2m ? [[p.x, p.z], [p.x - p.lx * p.t2m, p.z - p.lz * p.t2m]] : [[p.x, p.z]]
            for (const [tx, tz] of tracks) {
              const u = ((bz - dz) * (tx - dx) + (dx - bx) * (tz - dz)) / area
              const w = ((dz - az) * (tx - dx) + (ax - dx) * (tz - dz)) / area
              if (u >= 0 && w >= 0 && u + w <= 1 && cy > p.y - 0.3 && cy < p.y + 0.5) {
                overlaps.push(`${node.name}#${i / 3} d=${p.d} roadY=${cy.toFixed(4)} railY=${p.y.toFixed(4)} code=${code}`)
              }
            }
          }
        }
      }
    }
  })
  expect(overlaps).toEqual([])
})
