import * as THREE from 'three/webgpu'
import { DOUBLE_TRACK_SPACING_M } from '../world/GlobalRailNetwork'
import { SLEEPER_PITCH_M, sharedSleeperGeometry, sleeperAlongM } from '../world/trackBedPattern'
import { solveYardTrackGraph, yardTrackPaths, type YardTrackGraph } from './yardTrackGraph'
import { detectYardTurnoutSites, emitTurnoutHardware, type TurnoutGeometrySink } from './turnoutHardware'

/** Where yard line coordinates (z along the line from the stop, x left of Track 1) land in the station group. */
export interface YardLineMap {
  /** Track 2 centre line, metres left of Track 1, at z. */
  track2X(z: number): number
  /** Station-local point of line coordinates (z, x); y is the rail top. */
  toLocal(z: number, x: number, out: THREE.Vector3): THREE.Vector3
}

interface YardLayoutLike {
  tier: string
  trackLocalXs: number[]
  extraTrackLocalXs: number[]
  extraPlatforms: { centerX: number; width: number; centerZ: number; length: number }[]
  terminusEndZ?: number
}

/** A straight, level line: the station group frame itself. */
export function rigidYardLine(layout: YardLayoutLike): YardLineMap {
  const t2 = layout.trackLocalXs[1] ?? -DOUBLE_TRACK_SPACING_M
  return { track2X: () => t2, toLocal: (z, x, out) => out.set(x, 0, z) }
}

/** End of the straight main-track continuation past a `'through-reverse'` fold: past the yard pad and every `+z` turnout landing. */
export function throughContinuationEndZ(layout: YardLayoutLike, graph?: YardTrackGraph): number {
  const g = graph ?? yardTrackGraphFor(layout)
  let maxZ = layout.tier === 'hub' ? 175 : 95
  for (const s of g.sidings) if (s.z1 > maxZ) maxZ = s.z1
  for (const t of g.turnouts) {
    if (t.zParent > maxZ) maxZ = t.zParent
    if (t.zChild > maxZ) maxZ = t.zChild
  }
  return maxZ + 8
}

/** Sidings and turnout ladders of a station yard (line coordinates). */
export function yardTrackGraphFor(layout: YardLayoutLike): YardTrackGraph {
  const hub = layout.tier === 'hub'
  return solveYardTrackGraph({
    sidingXs: layout.extraTrackLocalXs,
    platforms: layout.extraPlatforms.map((p) => ({ x0: p.centerX - p.width / 2, x1: p.centerX + p.width / 2, z0: p.centerZ - p.length / 2, z1: p.centerZ + p.length / 2 })),
    defaultSpan: hub ? [-341, 161] : [-261, 81],
    terminusEndZ: layout.terminusEndZ
  })
}

const YARD_RAIL_HALF_GAUGE = 1.435 * 0.5
const YARD_BED_HALF_M = 1.45
const YARD_BED_Y = -0.17
const YARD_SHOULDER_HALF_M = 2.5
const YARD_SHOULDER_Y = -0.55
const YARD_RAIL_W = 0.09
const YARD_RAIL_H = 0.16
const YARD_PATH_STEP_M = 2
/** Camera distance (m) beyond which 3D yard concrete sleepers defer to `YardTrackBeds`'s procedural sleeper shader. */
export const YARD_SLEEPER_CULL_DIST_M = 150.0
const YARD_SLEEPER_REPACK_STEP_M = 4.0
const YARD_SLEEPER_FRUSTUM_RADIUS_M = 2.0

export interface YardTrackMaterials {
  yardBallastMat: THREE.Material
  yardTrackBedMat: THREE.Material
  brushedSteelMat: THREE.Material
  yardSleeperMat: THREE.Material
}

interface Buf {
  pos: number[]
  uv: number[]
  idx: number[]
}

/** Quads between two rows of points, front face up (row `a` on the right of row `b` when looking along the rows). */
function strip(g: Buf, a: number[][], b: number[][], uvA: number[][], uvB: number[][]): void {
  for (let i = 0; i + 1 < a.length; i++) {
    const base = g.pos.length / 3
    for (const [p, t] of [[a[i], uvA[i]], [b[i], uvB[i]], [a[i + 1], uvA[i + 1]], [b[i + 1], uvB[i + 1]]] as const) {
      g.pos.push(p[0], p[1], p[2])
      g.uv.push(t[0], t[1])
    }
    g.idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3)
  }
}

/** Rails, ballast bed with sloped shoulders and sleepers along every siding and turnout (plus optional through-reverse main-track continuations): three meshes and one instanced mesh. */
export function buildYardTrackGeometry(
  staticRoot: THREE.Group,
  graph: YardTrackGraph,
  map: YardLineMap,
  mats: YardTrackMaterials,
  throughContinuation?: { z0: number; z1: number }
): void {
  const paths = yardTrackPaths(graph, (z) => map.track2X(z), YARD_PATH_STEP_M)
  if (throughContinuation && throughContinuation.z1 > throughContinuation.z0) {
    const { z0, z1 } = throughContinuation
    const n = Math.max(1, Math.ceil((z1 - z0) / YARD_PATH_STEP_M))
    const track1Pts: [number, number][] = []
    const track2Pts: [number, number][] = []
    for (let i = 0; i <= n; i++) {
      const z = z0 + ((z1 - z0) * i) / n
      track1Pts.push([z, 0])
      track2Pts.push([z, map.track2X(z)])
    }
    paths.push({ kind: 'siding', pts: track1Pts }, { kind: 'siding', pts: track2Pts })
  }
  if (!paths.length) return
  const bed: Buf = { pos: [], uv: [], idx: [] }
  const shoulder: Buf = { pos: [], uv: [], idx: [] }
  const rail: Buf = { pos: [], uv: [], idx: [] }
  const sleepers: THREE.Matrix4[] = []
  const v = new THREE.Vector3()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const one = new THREE.Vector3(1, 1, 1)
  for (const path of paths) {
    const P = path.pts.map(([z, x]) => map.toLocal(z, x, v).toArray())
    const n = P.length
    const left: number[][] = []
    const along: number[] = [0]
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]
      const tx = b[0] - a[0], tz = b[2] - a[2]
      const l = Math.hypot(tx, tz) || 1
      left.push([tz / l, -tx / l])
      if (i > 0) along.push(along[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]))
    }
    const col = (across: number, dy: number) => P.map((p, i) => [p[0] + left[i][0] * across, p[1] + dy, p[2] + left[i][1] * across])
    const uvs = (across: number) => along.map((s) => [across, s])
    strip(bed, col(-YARD_BED_HALF_M, YARD_BED_Y), col(YARD_BED_HALF_M, YARD_BED_Y), uvs(-YARD_BED_HALF_M), uvs(YARD_BED_HALF_M))
    strip(shoulder, col(-YARD_SHOULDER_HALF_M, YARD_SHOULDER_Y), col(-YARD_BED_HALF_M, YARD_BED_Y - 0.01), uvs(-YARD_SHOULDER_HALF_M), uvs(-YARD_BED_HALF_M))
    strip(shoulder, col(YARD_BED_HALF_M, YARD_BED_Y - 0.01), col(YARD_SHOULDER_HALF_M, YARD_SHOULDER_Y), uvs(YARD_BED_HALF_M), uvs(YARD_SHOULDER_HALF_M))
    for (const side of [-1, 1]) {
      const c = side * YARD_RAIL_HALF_GAUGE
      const w = YARD_RAIL_W / 2
      strip(rail, col(c - w, 0), col(c + w, 0), uvs(0), uvs(0))
      strip(rail, col(c - w, -YARD_RAIL_H), col(c - w, 0), uvs(0), uvs(0))
      strip(rail, col(c + w, 0), col(c + w, -YARD_RAIL_H), uvs(0), uvs(0))
    }
    const total = along[n - 1]
    let i = 0
    for (let k = Math.ceil(2 / SLEEPER_PITCH_M); sleeperAlongM(k) <= total - 2; k++) {
      const s = sleeperAlongM(k)
      while (i < n - 2 && along[i + 1] < s) i++
      const t = (s - along[i]) / Math.max(1e-6, along[i + 1] - along[i])
      v.set(P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t + YARD_BED_Y, P[i][2] + (P[i + 1][2] - P[i][2]) * t)
      q.setFromAxisAngle(up, Math.atan2(P[i + 1][0] - P[i][0], P[i + 1][2] - P[i][2]))
      sleepers.push(new THREE.Matrix4().compose(v, q, one))
    }
  }
  // Merge throat turnout hardware (switch blades, stretcher/drive rods, V-frogs, wing rails, check rails, and
  // trackside point-machine boxes) directly into the yard rail steel buffer (0 extra draw calls).
  const turnoutSink: TurnoutGeometrySink = {
    quad(a, b, c, d, n) {
      const base = rail.pos.length / 3
      for (const p of [a, b, c, d]) {
        rail.pos.push(p[0], p[1], p[2])
        rail.uv.push(0, 0)
      }
      const pushOriented = (u: [number, number, number], vv: [number, number, number], w: [number, number, number], iu: number, iv: number, iw: number) => {
        const e1x = vv[0] - u[0], e1y = vv[1] - u[1], e1z = vv[2] - u[2]
        const e2x = w[0] - u[0], e2y = w[1] - u[1], e2z = w[2] - u[2]
        const cx = e1y * e2z - e1z * e2y, cy = e1z * e2x - e1x * e2z, cz = e1x * e2y - e1y * e2x
        if (cx * n[0] + cy * n[1] + cz * n[2] >= 0) rail.idx.push(iu, iv, iw)
        else rail.idx.push(iu, iw, iv)
      }
      pushOriented(a, b, c, base, base + 1, base + 2)
      pushOriented(a, c, d, base, base + 2, base + 3)
    }
  }
  for (const site of detectYardTurnoutSites(graph, map, YARD_BED_Y)) {
    emitTurnoutHardware(site, turnoutSink)
  }
  const mesh = (g: Buf, mat: THREE.Material, name: string): THREE.Mesh => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2))
    geo.setIndex(g.idx)
    geo.computeVertexNormals()
    const me = new THREE.Mesh(geo, mat)
    me.name = name
    me.receiveShadow = true
    staticRoot.add(me)
    return me
  }
  mesh(shoulder, mats.yardBallastMat, 'YardTrackShoulders')
  mesh(bed, mats.yardTrackBedMat, 'YardTrackBeds')
  mesh(rail, mats.brushedSteelMat, 'YardTrackRails')
  if (sleepers.length) {
    const inst = new THREE.InstancedMesh(sharedSleeperGeometry(), mats.yardSleeperMat, sleepers.length)
    inst.name = 'YardSleepers'
    inst.receiveShadow = true
    const totalSleepers = sleepers.length
    const canonicalMatrices = new Float32Array(totalSleepers * 16)
    const localPositions = new Float32Array(totalSleepers * 3)
    const sleeperBounds = new THREE.Box3()
    const tmpPos = new THREE.Vector3()
    sleepers.forEach((mx, k) => {
      inst.setMatrixAt(k, mx)
      canonicalMatrices.set(mx.elements, k * 16)
      tmpPos.setFromMatrixPosition(mx)
      localPositions[k * 3] = tmpPos.x
      localPositions[k * 3 + 1] = tmpPos.y
      localPositions[k * 3 + 2] = tmpPos.z
      sleeperBounds.expandByPoint(tmpPos)
    })
    sleeperBounds.expandByScalar(YARD_SLEEPER_FRUSTUM_RADIUS_M)
    inst.userData.totalSleepers = totalSleepers
    inst.computeBoundingSphere()

    // Attach a zero-draw-call `THREE.LOD` controller directly under `YardSleepers` (survives
    // `mergeStaticMeshesByMaterial(staticRoot)`, which only merges non-instanced meshes, and keeps
    // `staticRoot.children` strictly the 4 canonical meshes). Compacts only sleepers within
    // `YARD_SLEEPER_CULL_DIST_M` and inside the camera frustum; distant/aerial sleepers defer to
    // `YardTrackBeds`'s procedural sleeper shader (`inst.count = 0`, never setting `inst.visible = false`
    // so `sleeperLod` continues receiving `update(camera)` when the camera approaches back into range!).
    const tmpInv = new THREE.Matrix4()
    const tmpLocalCam = new THREE.Vector3()
    const tmpLocalDir = new THREE.Vector3()
    const tmpWorldDir = new THREE.Vector3()
    const tmpProjModel = new THREE.Matrix4()
    const localFrustum = new THREE.Frustum()
    const tmpSphere = new THREE.Sphere(new THREE.Vector3(), YARD_SLEEPER_FRUSTUM_RADIUS_M)
    const cullSq = YARD_SLEEPER_CULL_DIST_M * YARD_SLEEPER_CULL_DIST_M
    const repackStepSq = YARD_SLEEPER_REPACK_STEP_M * YARD_SLEEPER_REPACK_STEP_M
    let lastCamX = Number.POSITIVE_INFINITY
    let lastCamY = Number.POSITIVE_INFINITY
    let lastCamZ = Number.POSITIVE_INFINITY
    let lastDirX = 0
    let lastDirY = 0
    let lastDirZ = 0

    const sleeperLod = new THREE.LOD()
    sleeperLod.name = 'YardSleepersLodController'
    sleeperLod.autoUpdate = true
    sleeperLod.update = (camera: THREE.Camera) => {
      if ((camera as THREE.OrthographicCamera).isOrthographicCamera) return
      tmpInv.copy(inst.matrixWorld).invert()
      tmpLocalCam.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(tmpInv)
      camera.getWorldDirection(tmpWorldDir)
      tmpLocalDir.copy(tmpWorldDir).transformDirection(tmpInv)

      const dxCam = tmpLocalCam.x - lastCamX
      const dyCam = tmpLocalCam.y - lastCamY
      const dzCam = tmpLocalCam.z - lastCamZ
      const dirDot = tmpLocalDir.x * lastDirX + tmpLocalDir.y * lastDirY + tmpLocalDir.z * lastDirZ
      if (dxCam * dxCam + dyCam * dyCam + dzCam * dzCam < repackStepSq && dirDot > 0.996) {
        return
      }
      lastCamX = tmpLocalCam.x
      lastCamY = tmpLocalCam.y
      lastCamZ = tmpLocalCam.z
      lastDirX = tmpLocalDir.x
      lastDirY = tmpLocalDir.y
      lastDirZ = tmpLocalDir.z

      // O(1) far/aerial reject (e.g. 400 m aerial exterior view -> 0 sleeper triangles; keep inst.visible = true
      // so WebGPURenderer keeps visiting child `sleeperLod` when camera zooms back in!)
      const bx = tmpLocalCam.x < sleeperBounds.min.x ? sleeperBounds.min.x - tmpLocalCam.x : tmpLocalCam.x > sleeperBounds.max.x ? tmpLocalCam.x - sleeperBounds.max.x : 0
      const by = tmpLocalCam.y < sleeperBounds.min.y ? sleeperBounds.min.y - tmpLocalCam.y : tmpLocalCam.y > sleeperBounds.max.y ? tmpLocalCam.y - sleeperBounds.max.y : 0
      const bz = tmpLocalCam.z < sleeperBounds.min.z ? sleeperBounds.min.z - tmpLocalCam.z : tmpLocalCam.z > sleeperBounds.max.z ? tmpLocalCam.z - sleeperBounds.max.z : 0
      if (bx * bx + by * by + bz * bz > cullSq) {
        inst.count = 0
        return
      }

      // Build camera frustum in `inst` local space once, then test each sleeper within distance cap
      tmpProjModel.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(inst.matrixWorld)
      localFrustum.setFromProjectionMatrix(tmpProjModel)
      const dst = inst.instanceMatrix.array as Float32Array
      let written = 0
      for (let k = 0; k < totalSleepers; k++) {
        const px = localPositions[k * 3]
        const py = localPositions[k * 3 + 1]
        const pz = localPositions[k * 3 + 2]
        const dx = px - tmpLocalCam.x
        const dy = py - tmpLocalCam.y
        const dz = pz - tmpLocalCam.z
        if (dx * dx + dy * dy + dz * dz > cullSq) continue
        tmpSphere.center.set(px, py, pz)
        if (!localFrustum.intersectsSphere(tmpSphere)) continue
        const sOff = k * 16
        const dOff = written * 16
        for (let e = 0; e < 16; e++) dst[dOff + e] = canonicalMatrices[sOff + e]
        written++
      }
      inst.count = written
      if (written > 0) inst.instanceMatrix.needsUpdate = true
    }
    inst.add(sleeperLod)
    staticRoot.add(inst)
  }
}
