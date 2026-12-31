import { readFileSync } from 'node:fs'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { describe, expect, it } from 'vitest'
import { LANDMARKS as SG_LANDMARKS } from '../../generated/lines/jackman-me-saint-georges-qc/landmarks'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { legLineAt, loadScapes } from '../../world/legScape'
import { LineLayer, RAIL_FLOATS } from '../../world/lineTracks'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import { curveLandmarkAlongSpline } from '../../world/stations/LegTowns'
import { WorldSpline } from '../../world/WorldSpline'

async function loadGlb(path: string): Promise<THREE.Group> {
  const buf = readFileSync(path)
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  const gltf = await loader.parseAsync(ab, '')
  return gltf.scene
}

interface ConvexSolid {
  name: string
  minY: number
  maxY: number
  minZ: number
  maxZ: number
  planes: THREE.Plane[]
}

function extractConnectedConvexSolids(root: THREE.Group, nodeNameSubstr: string, insetM = 0.001): ConvexSolid[] {
  root.updateMatrixWorld(true)
  const tris: { node: string; face: number; vs: [THREE.Vector3, THREE.Vector3, THREE.Vector3] }[] = []
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    if (!obj.name.includes(nodeNameSubstr)) return
    const pos = obj.geometry.getAttribute('position') as THREE.BufferAttribute
    const ix = obj.geometry.index
    const count = ix ? ix.count : pos.count
    let face = 0
    for (let i = 0; i < count; i += 3) {
      const a = new THREE.Vector3().fromBufferAttribute(pos, ix ? ix.getX(i) : i).applyMatrix4(obj.matrixWorld)
      const b = new THREE.Vector3().fromBufferAttribute(pos, ix ? ix.getX(i + 1) : i + 1).applyMatrix4(obj.matrixWorld)
      const c = new THREE.Vector3().fromBufferAttribute(pos, ix ? ix.getX(i + 2) : i + 2).applyMatrix4(obj.matrixWorld)
      tris.push({ node: obj.name, face: face++, vs: [a, b, c] })
    }
  })

  const vkey = (v: THREE.Vector3) => `${Math.round(v.x * 1e4)},${Math.round(v.y * 1e4)},${Math.round(v.z * 1e4)}`
  const remaining = new Set(tris.map((_, i) => i))
  const solids: ConvexSolid[] = []
  while (remaining.size > 0) {
    const seedIdx = remaining.values().next().value!
    remaining.delete(seedIdx)
    const comp = [tris[seedIdx]]
    const known = new Set(tris[seedIdx].vs.map(vkey))
    let changed = true
    while (changed) {
      changed = false
      for (const idx of [...remaining]) {
        if (tris[idx].vs.some((v) => known.has(vkey(v)))) {
          remaining.delete(idx)
          comp.push(tris[idx])
          for (const v of tris[idx].vs) known.add(vkey(v))
          changed = true
        }
      }
    }
    const unique = [...new Map(comp.flatMap((t) => t.vs).map((v) => [vkey(v), v])).values()]
    const box = new THREE.Box3().setFromPoints(unique)
    const centre = box.getCenter(new THREE.Vector3())
    const planes: THREE.Plane[] = []
    for (const t of comp) {
      const pl = new THREE.Plane().setFromCoplanarPoints(t.vs[0], t.vs[1], t.vs[2])
      if (!Number.isFinite(pl.constant) || pl.normal.lengthSq() < 0.5) continue
      if (pl.distanceToPoint(centre) > 0) pl.negate()
      if (!planes.some((p) => p.normal.distanceTo(pl.normal) < 1e-4 && Math.abs(p.constant - pl.constant) < 1e-3)) {
        planes.push(pl)
      }
    }
    const isConvex = unique.every((v) => planes.every((p) => p.distanceToPoint(v) < 1e-2))
    if (!isConvex) continue
    for (const p of planes) p.constant += insetM
    solids.push({
      name: comp[0].node,
      minY: box.min.y,
      maxY: box.max.y,
      minZ: box.min.z,
      maxZ: box.max.z,
      planes
    })
  }
  return solids
}

function clipPoly(vs: THREE.Vector3[], planes: THREE.Plane[]): THREE.Vector3[] {
  let poly = vs.map((v) => v.clone())
  for (const p of planes) {
    const next: THREE.Vector3[] = []
    for (let j = 0; j < poly.length; j++) {
      const a = poly[j]
      const b = poly[(j + 1) % poly.length]
      const da = p.distanceToPoint(a)
      const db = p.distanceToPoint(b)
      if (da <= 0) next.push(a)
      if ((da <= 0) !== (db <= 0)) next.push(a.clone().lerp(b, da / (da - db)))
    }
    poly = next
    if (!poly.length) break
  }
  return poly
}

function polyArea(ps: THREE.Vector3[]): number {
  let a = 0
  for (let i = 1; i + 1 < ps.length; i++) {
    a += ps[i].clone().sub(ps[0]).cross(ps[i + 1].clone().sub(ps[0])).length() * 0.5
  }
  return a
}

function finish<T>(gen: Generator<void, T, void>): T {
  let r = gen.next()
  while (!r.done) r = gen.next()
  return r.value
}

function countIntersections(
  solids: ConvexSolid[],
  spline: WorldSpline,
  sFrom: number,
  sTo: number,
  anchor: THREE.Vector3
): { railHits: number; sleeperHits: number } {
  const layer = new LineLayer({ spline, outside: () => false, secondElsewhere: () => false })
  const tiles = layer.tiles(sFrom, sTo, (sFrom + sTo) * 0.5, false)
  const pieces = tiles.map((t) => finish(layer.lay(t)))
  const boxGeo = new THREE.BoxGeometry(2.6, 0.12, 0.26)
  const boxPos = boxGeo.getAttribute('position') as THREE.BufferAttribute
  const boxIx = boxGeo.index!
  let railHits = 0
  const sleeperSet = new Set<string>()

  for (const [ip, p] of pieces.entries()) {
    const origin = new THREE.Vector3(p.origin[0] - anchor.x, p.origin[1] - anchor.y, p.origin[2] - anchor.z)
    for (let q = 0; q < p.rail.length; q += 4 * RAIL_FLOATS) {
      const vs = [0, 1, 2, 3].map((j) =>
        new THREE.Vector3(p.rail[q + j * RAIL_FLOATS], p.rail[q + j * RAIL_FLOATS + 1], p.rail[q + j * RAIL_FLOATS + 2]).add(origin)
      )
      for (const ids of [[0, 1, 2], [0, 2, 3]] as const) {
        const tri = ids.map((i) => vs[i])
        for (const s of solids) {
          const poly = clipPoly(tri, s.planes)
          if (poly.length >= 3 && polyArea(poly) > 1e-8) {
            railHits++
            break
          }
        }
      }
    }
    for (const kind of ['timber', 'concrete'] as const) {
      const ss = p[kind]
      for (let o = 0; o < ss.length; o += 8) {
        const [sn, cs, len, h] = [ss[o + 3], ss[o + 4], ss[o + 5], ss[o + 6]]
        const m = new THREE.Matrix4().fromArray([
          cs * len, ss[o + 7] * len, -sn * len, 0,
          0, h, 0, 0,
          sn, 0, cs, 0,
          ss[o] + origin.x, ss[o + 1] - h * 0.12 * 0.5 + origin.y, ss[o + 2] + origin.z, 1
        ])
        let hit = false
        for (let j = 0; j < boxIx.count && !hit; j += 3) {
          const tri = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(boxPos, boxIx.getX(j + k)).applyMatrix4(m))
          for (const s of solids) {
            const poly = clipPoly(tri, s.planes)
            if (poly.length >= 3 && polyArea(poly) > 1e-8) {
              hit = true
              break
            }
          }
        }
        if (hit) sleeperSet.add(`${ip}:${kind}:${o / 8}`)
      }
    }
  }
  return { railHits, sleeperHits: sleeperSet.size }
}

describe('Jackman -> Saint-Georges bridge clearance', () => {
  it('keeps all three bridges aligned with curved/sloped track and free of rail/sleeper-vs-stone intersections', async () => {
    await loadScapes()
    const rig = createAuditRig()
    const stop = getStationStopS(getStationIndexById('jackman-me'))
    const bridges = SG_LANDMARKS.filter((l) => l.id.includes('bridge'))
    expect(bridges.map((b) => b.id)).toEqual([
      'jackman-moose-river-bridge',
      'riviere-du-loup-liniere-bridge',
      'saint-georges-chaudiere-bridge'
    ])

    for (const lm of bridges) {
      expect(lm.followTrack, `${lm.id} should enable followTrack`).toBe(true)
      const line = legLineAt(stop + lm.pastM, 0)
      const gamePast = line ? line.toGame(lm.pastM) : lm.pastM
      const centerS = stop + gamePast
      settleAuditRig(rig, centerS)
      const mid = rig.spline.sampleLocal(centerS)
      const anchor = mid.worldPos.clone()
      const glb = await loadGlb(`src/generated/lines/jackman-me-saint-georges-qc/landmarks/${lm.id}.glb`)
      if (lm.followTrack) {
        curveLandmarkAlongSpline(glb, rig.spline, centerS, anchor)
      } else {
        glb.position.set(0, 0, 0)
        glb.rotation.set(0, Math.atan2(mid.tangent.x, mid.tangent.z) + THREE.MathUtils.degToRad(lm.yawDeg), 0)
      }
      glb.updateMatrixWorld(true)

      const solids = extractConnectedConvexSolids(glb, 'stone', 0.001)
      const half = lm.excludeAlongHalfM + 10
      const pStart = rig.spline.sampleLocal(centerS - half)
      const pEnd = rig.spline.sampleLocal(centerS + half)
      const hits = countIntersections(solids, rig.spline, centerS - half, centerS + half, anchor)
      const endGroundA = rig.surface.evaluateWorldSurface(pStart.worldPos.x, pStart.worldPos.z).height ?? pStart.worldPos.y
      const endGroundB = rig.surface.evaluateWorldSurface(pEnd.worldPos.x, pEnd.worldPos.z).height ?? pEnd.worldPos.y
      const stoneBox = new THREE.Box3()
      glb.traverse((o) => {
        if (o instanceof THREE.Mesh && o.name.includes('stone')) stoneBox.expandByObject(o)
      })
      const stoneMinY = stoneBox.min.y + anchor.y
      expect(hits.railHits, `${lm.id} rail hits`).toBe(0)
      expect(hits.sleeperHits, `${lm.id} sleeper hits`).toBe(0)
      expect(stoneMinY, `${lm.id} grounded at start`).toBeLessThan(endGroundA)
      expect(stoneMinY, `${lm.id} grounded at end`).toBeLessThan(endGroundB)
    }
  }, 30_000)
})
