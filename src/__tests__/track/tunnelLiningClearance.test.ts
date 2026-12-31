import * as THREE from 'three/webgpu'
import { beforeAll, describe, expect, it } from 'vitest'
import { REAL_TRACK_LINE_DELTAS } from '../../generated/realTrackLines'
import { DOUBLE_TRACK_CENTER_LAT_M, getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { isEarthCover, isFreeCover, loadScapes } from '../../world/legScape'
import { LineLayer, RAIL_FLOATS } from '../../world/lineTracks'
import { setRealTrackLine } from '../../world/realTrack'
import { COVER_CEILING_M } from '../../world/stations/trackside'
import { surveyedSecondTrackDrop } from '../../world/surveyedRail'
import { evaluateTrack2LateralOffset, isCityCover, WorldSpline } from '../../world/WorldSpline'
import { buildMountainTunnelSegment, type StructureSharedMaterials } from '../../world/WorldStructures'

const CHUNK_LEN_M = 60
const SAMPLE_STEP_M = 3
const SAMPLE_COUNT = CHUNK_LEN_M / SAMPLE_STEP_M + 1

function makeDummyMats(): StructureSharedMaterials {
  return new Proxy({} as StructureSharedMaterials, {
    get(target, key) {
      if (!(key in target)) {
        (target as unknown as Record<string | symbol, THREE.Material>)[key] = new THREE.MeshBasicMaterial()
      }
      return (target as unknown as Record<string | symbol, THREE.Material>)[key]
    },
  })
}

function drain<T>(gen: Generator<void, T, void>): T {
  let step: IteratorResult<void, T>
  do step = gen.next()
  while (!step.done)
  return step.value
}

function collectTriangles(root: THREE.Object3D): THREE.Triangle[] {
  root.updateMatrixWorld(true)
  const tris: THREE.Triangle[] = []
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh || !mesh.geometry) return
    const pos = mesh.geometry.getAttribute('position')
    if (!pos) return
    const idx = mesh.geometry.getIndex()
    const count = idx ? idx.count : pos.count
    for (let i = 0; i < count; i += 3) {
      const i0 = idx ? idx.getX(i) : i
      const i1 = idx ? idx.getX(i + 1) : i + 1
      const i2 = idx ? idx.getX(i + 2) : i + 2
      tris.push(
        new THREE.Triangle(
          new THREE.Vector3().fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld),
          new THREE.Vector3().fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld),
          new THREE.Vector3().fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld)
        )
      )
    }
  })
  return tris
}

function segTriHit(a: THREE.Vector3, b: THREE.Vector3, tri: THREE.Triangle): boolean {
  const dir = new THREE.Vector3().subVectors(b, a)
  const len = dir.length()
  if (len < 1e-6) return false
  dir.divideScalar(len)
  const ray = new THREE.Ray(a, dir)
  const hit = new THREE.Vector3()
  if (!ray.intersectTriangle(tri.a, tri.b, tri.c, false, hit)) return false
  const t = hit.sub(a).dot(dir)
  return t >= 1e-4 && t <= len - 1e-4
}

function trianglesIntersect(t1: THREE.Triangle, t2: THREE.Triangle): boolean {
  const box1 = new THREE.Box3().setFromPoints([t1.a, t1.b, t1.c])
  const box2 = new THREE.Box3().setFromPoints([t2.a, t2.b, t2.c])
  if (!box1.intersectsBox(box2)) return false
  const e1: [THREE.Vector3, THREE.Vector3][] = [[t1.a, t1.b], [t1.b, t1.c], [t1.c, t1.a]]
  const e2: [THREE.Vector3, THREE.Vector3][] = [[t2.a, t2.b], [t2.b, t2.c], [t2.c, t2.a]]
  for (const [a, b] of e1) if (segTriHit(a, b, t2)) return true
  for (const [a, b] of e2) if (segTriHit(a, b, t1)) return true
  return false
}

describe('tunnel lining clearance', () => {
  beforeAll(async () => {
    await loadScapes()
    for (const [id, l] of Object.entries(REAL_TRACK_LINE_DELTAS)) {
      const un = (s: string) => { let v = 0; return s.split(',').map((d) => (v += Number(d))) }
      setRealTrackLine(id, { terminus: l.terminus, inbound: un(l.inbound), outbound: un(l.outbound) })
    }
  })

  it('has zero rail-vs-lining intersections on the New Haven -> Providence approach (OWN-PRO-001)', () => {
    const stopS = getStationStopS(getStationIndexById('providence'))
    const spline = new WorldSpline(stopS)
    const anchor = spline.sampleLocal(stopS).worldPos.clone()
    const mats = makeDummyMats()

    const liningTris: { chunk: number; tri: THREE.Triangle }[] = []
    const chunkStart = Math.floor((stopS - 550) / CHUNK_LEN_M)
    const chunkEnd = Math.ceil((stopS - 180) / CHUNK_LEN_M)
    let sawProvidenceCover = false

    for (let ci = chunkStart; ci <= chunkEnd; ci++) {
      const samples = Array.from({ length: SAMPLE_COUNT }, (_, i) => {
        const smp = spline.sampleLocal(ci * CHUNK_LEN_M + i * SAMPLE_STEP_M)
        smp.pos = smp.worldPos.clone().sub(anchor)
        return smp
      })
      if (!samples.some((s) => s.tunnelFactor > 0.32)) continue
      sawProvidenceCover = true
      const mid = samples[Math.floor(SAMPLE_COUNT / 2)]
      const free = samples.some((s) => isFreeCover(s.s))
      const earth = free && samples.some((s) => isEarthCover(s.s))
      const group = buildMountainTunnelSegment(
        samples,
        mats,
        null,
        isCityCover(mid.s) || free,
        free || isCityCover(mid.s) ? COVER_CEILING_M : 0,
        free && !earth
      )
      for (const tri of collectTriangles(group)) {
        liningTris.push({ chunk: ci, tri })
      }
    }

    expect(sawProvidenceCover).toBe(true)

    const layer = new LineLayer({ spline, outside: () => false, secondElsewhere: () => false })
    const railTris: { tileKey: string; tri: THREE.Triangle }[] = []
    for (const tile of layer.tiles(stopS - 600, stopS - 200, stopS - 350, false)) {
      const piece = drain(layer.lay(tile))
      const ox = piece.origin[0] - anchor.x
      const oy = piece.origin[1] - anchor.y
      const oz = piece.origin[2] - anchor.z
      const vs: THREE.Vector3[] = []
      for (let i = 0; i < piece.rail.length; i += RAIL_FLOATS) {
        vs.push(new THREE.Vector3(piece.rail[i] + ox, piece.rail[i + 1] + oy, piece.rail[i + 2] + oz))
      }
      for (let i = 0; i < vs.length; i += 4) {
        railTris.push({ tileKey: tile.key, tri: new THREE.Triangle(vs[i], vs[i + 1], vs[i + 2]) })
        railTris.push({ tileKey: tile.key, tri: new THREE.Triangle(vs[i], vs[i + 2], vs[i + 3]) })
      }
    }

    expect(railTris.length).toBeGreaterThan(0)

    const hits: string[] = []
    for (const r of railTris) {
      for (const l of liningTris) {
        if (trianglesIntersect(r.tri, l.tri)) {
          hits.push(`${r.tileKey} vs lining-${l.chunk}`)
        }
      }
    }
    expect(hits).toEqual([])
  })

  it('keeps inner wall vertices clear of Track 2 across the widened Providence throat', () => {
    const stopS = getStationStopS(getStationIndexById('providence'))
    const spline = new WorldSpline(stopS)
    const mats = makeDummyMats()
    const chunkIdx = Math.floor((stopS - 360) / CHUNK_LEN_M)
    const samples = Array.from({ length: SAMPLE_COUNT }, (_, i) => spline.sampleLocal(chunkIdx * CHUNK_LEN_M + i * SAMPLE_STEP_M))
    const free = samples.some((s) => isFreeCover(s.s))
    const earth = free && samples.some((s) => isEarthCover(s.s))
    const group = buildMountainTunnelSegment(samples, mats, null, true, COVER_CEILING_M, free && !earth)
    const wallClearance = 5.35 - DOUBLE_TRACK_CENTER_LAT_M

    // Verify every interior sample with tunnelFactor >= 0.45 has Track 2 strictly inside the widened vault box
    let maxT2 = 0
    for (const smp of samples) {
      if (smp.tunnelFactor < 0.45 || surveyedSecondTrackDrop(smp.s) > 0) continue
      const t2 = evaluateTrack2LateralOffset(smp.s)
      maxT2 = Math.max(maxT2, t2)
    }
    expect(maxT2).toBeGreaterThan(8.0)

    let maxRightExtent = 0
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return
      const pos = mesh.geometry.getAttribute('position')
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i)
        const vz = pos.getZ(i)
        // Project vertex offset onto nearest sample's flatRight
        const smp = samples.reduce((best, s) =>
          Math.hypot(vx - s.pos.x, vz - s.pos.z) < Math.hypot(vx - best.pos.x, vz - best.pos.z) ? s : best
        )
        const rightLat = (vx - smp.pos.x) * smp.flatRight.x + (vz - smp.pos.z) * smp.flatRight.z
        maxRightExtent = Math.max(maxRightExtent, rightLat)
      }
    })
    expect(maxRightExtent).toBeGreaterThanOrEqual(maxT2 + wallClearance - 0.05)
  })
})
