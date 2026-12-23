import * as THREE from 'three/webgpu'
import {
  abs,
  color,
  cos,
  float,
  fract,
  mix,
  normalLocal,
  normalView,
  positionLocal,
  positionViewDirection,
  pow,
  sin,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vertexColor
} from 'three/tsl'
import { tslFbm3 } from '../core/tslNoise'
import { trainWindowSpillNode } from '../world/trainWindowSpill'
import type { StationPhase } from '../store/trainStore'
import type { AssetRegistry, ModelKey } from '../core/Assets'
import { createSleeperMaterial, createTrackBedMaterial } from '../world/trackBedPattern'
import { beginStaticMerge, consolidateUntexturedStaticMeshes, mergeStaticMeshesByMaterial, stepStaticMerge, type StaticMergeJob } from '../core/Assets'
import { disposeObject3D } from '../core/disposeUtils'
import { getProceduralTextureLibrary } from '../core/proceduralPbr'
import { clonePbrSetWithRepeat, getLoadedPbrLibrary } from '../core/pbrLibrary'
import {
  getStationDescriptor,
  type StationDescriptor
} from '../world/BiomeRegistry'
import { terminusFoldForStop } from '../world/terminus'
import { GLOBAL_STATIONS, getNearestStationAtDistance, getStationIndexById } from '../world/GlobalRailNetwork'
import { hasHeroStation, hasStationKit, usesStreetStation } from '../world/stations/stationKits'
import { WorldSpline, evaluateTrack2LateralOffset, sampleCorridorTerrainHeight } from '../world/WorldSpline'
import {
  buildBergenGraniteTerminal,
  buildExtraPlatforms,
  buildGrandTrainShed,
  buildStationYardTracksAndGantries,
  computeStationYardLayout,
  createSapporoDepartureBoardTexture,
  ZURICH_SURVEYED_TRACKS,
  type StationYardLayout,
  type YardArchitectMaterials,
  clipPlatformSpan
} from './StationYardArchitect'
import {
  CANOPY_POOL_LIGHT_CONFIG,
  buildHangingPlatformPidBoard,
  computePlatformPidPlacement,
  createCanopyPoolEmissiveNode,
  createPlatformPuddleNodes,
  stationWindowGlow,
  type BuiltPlatformPid,
  type PidAvoidSocket
} from './StationDwellCraft'
import { metricLocal, metricWallUv } from './metricUv'
import { buildParkedCars, buildParkedNeighborTrain, disposeParkedCars } from './ParkedTrainBuilder'
import type { YardTrainCar } from '../world/stations/yardTrains'
import {
  PASSING_SHAPE_MODELS,
  TRAIN_MODEL_REGISTRY,
  resolveRegionalParkedTrainSpec,
  resolveYardTrainModel,
  type ParkedTrainModelSpec
} from '../rolling-stock/TrainModelRegistry'
import type { TrainModelId, TrainModelSpec } from '../rolling-stock/TrainModelSpec'
import {
  createParkedLiveryMaterials,
  disposePassingLiveryMaterials,
  type PassingLiveryMaterials
} from '../train-exterior/PassingTrainLivery'
import type { TrainMaterialPalette } from '../train/TrainMaterials'

export const PLATFORM_INNER_EDGE_X = -1.68 // Legacy -X edge reference (0.16m clear of 1.52m carriage half-width)
export const PLATFORM_INNER_EDGE_ABS_X = 1.68
export const PLATFORM_WIDTH_M = 5.4
export const PLATFORM_LENGTH_M = 310.0 // Full 16-car (~301m) platform span: z in [-277m .. +33m]
export const PLATFORM_CENTER_Z = -122.0
export const PLATFORM_TOP_Y = 0.96

export interface StationRigidZone {
  minX?: number
  maxX?: number
  minY?: number
  maxY?: number
  minZ?: number
  maxZ?: number
  /** Smooth feather width (m) along X transitioning from bendWeight=1 outside to 0 inside. */
  featherX?: number
  /** Smooth feather width (m) along Z transitioning from bendWeight=1 outside to 0 inside. */
  featherZ?: number
}

export interface CurvedPlatformStationConfig {
  /** Maximum Z span (m) of any triangle inside curved zones before Z-plane subdivision. */
  maxSegmentZ: number
  /** Sub-mesh name pattern that remains 100% rigid (never subdivided or bent). */
  rigidMeshNameRe: RegExp
  /** Station-local spatial zones that stay 100% rigid (headhouses, domes, concourse decks). */
  rigidZones: readonly StationRigidZone[]
}

/**
 * Opt-in curved-platform configuration for stations with curved real-track throats.
 * Straight stations (e.g. `zurich-hb`) are intentionally absent and remain bit-identical.
 */
export const CURVED_PLATFORM_STATION_CONFIGS: Readonly<Record<string, CurvedPlatformStationConfig>> = {
  'basel-sbb': {
    maxSegmentZ: 6.0,
    rigidMeshNameRe: /headhouse_curtain_windows/i,
    // Keep 1907 Neo-Baroque sandstone headhouse, twin domes & Centralbahnplatz forecourt (x >= 16.5 m) 100% rigid;
    // feather across the glazed concourse bridge [10.4 .. 16.5 m] so all 4 platforms & Perronhalle bend cleanly at weight 1.0.
    rigidZones: [{ minX: 16.5, featherX: 6.1 }]
  },
  york: {
    maxSegmentZ: 6.0,
    rigidMeshNameRe: /headhouse_curtain_windows/i,
    // Keep 1877 Victorian yellow-brick headhouse & Station Road porte-cochère (x >= 40.0 m) 100% rigid;
    // feather across [36.0 .. 40.0 m] so the East Grand Vault eave meets the rigid masonry wall cleanly.
    rigidZones: [{ minX: 40.0, featherX: 4.0 }]
  },
  'belgrade-centar': {
    maxSegmentZ: 6.0,
    rigidMeshNameRe: /headhouse_curtain_windows/i,
    // Keep Prokop elevated concrete deck slab, 2023 upper terminal hall & flank abutments 100% rigid
    // while east/west platforms, canopies, signage, luminaires & furniture follow WorldSpline curvature.
    rigidZones: [
      { minZ: -44.5, maxZ: 44.5, minY: 6.8, featherZ: 2.0 },
      { minZ: -44.5, maxZ: 44.5, minX: 14.0, featherX: 2.0 },
      { minZ: -44.5, maxZ: 44.5, maxX: -35.5, featherX: 2.0 }
    ]
  }
}

export interface StationCurveSample {
  /** Track 1 centerline lateral offset in stop-anchor local X (+flatLeft, meters). */
  dx: number
  /** Track 1 centerline vertical offset relative to stop anchor Y (meters). */
  dy: number
  /** Track 1 centerline forward displacement in stop-anchor local Z (+fwdFlat, meters). */
  z: number
  /** Local tangent yaw relative to stop-anchor forward axis (radians, +yaw bends toward +X / flatLeft). */
  yaw: number
  cosYaw: number
  sinYaw: number
}

export interface StationCurveProfile {
  stopS: number
  zMin: number
  zMax: number
  stepM: number
  /** True iff spline deviates laterally by > 5 mm or yaws by > 0.0005 rad within [zMin, zMax]. */
  isCurved: boolean
  maxAbsDxM: number
  maxAbsYawRad: number
  sample(z: number, out?: StationCurveSample): StationCurveSample
  /** Bend a straight station-local point (x, y, z) onto the curved spline frame with weight in [0, 1]. */
  bendPoint(x: number, y: number, z: number, weight?: number, out?: THREE.Vector3): THREE.Vector3
  /** Rotate a straight station-local normal (nx, ny, nz) by yaw(z) * weight around +Y. */
  bendNormal(nx: number, ny: number, nz: number, z: number, weight?: number, out?: THREE.Vector3): THREE.Vector3
}

export interface HeroCurveBendResult {
  applied: boolean
  profile: StationCurveProfile | null
  bentMeshCount: number
  rigidMeshCount: number
  addedTriangles: number
}

const CURVE_SMOOTHSTEP = (t: number): number => {
  if (t <= 0) return 0
  if (t >= 1) return 1
  return t * t * (3 - 2 * t)
}

/**
 * Evaluate bend weight in [0, 1] for a straight station-local vertex (x, y, z):
 * returns 0 inside rigid headhouse zones and 1 across bendable platforms, canopies, and sheds.
 */
export function evaluateStationBendWeight(
  x: number,
  y: number,
  z: number,
  rigidZones: readonly StationRigidZone[]
): number {
  let maxRigid = 0
  for (let i = 0; i < rigidZones.length; i++) {
    const rz = rigidZones[i]
    let fx = 1
    if (rz.minX !== undefined) {
      fx *= rz.featherX && rz.featherX > 0
        ? CURVE_SMOOTHSTEP((x - (rz.minX - rz.featherX)) / rz.featherX)
        : x >= rz.minX ? 1 : 0
    }
    if (rz.maxX !== undefined && fx > 0) {
      fx *= rz.featherX && rz.featherX > 0
        ? CURVE_SMOOTHSTEP(((rz.maxX + rz.featherX) - x) / rz.featherX)
        : x <= rz.maxX ? 1 : 0
    }
    if (fx <= 0) continue

    let fy = 1
    if (rz.minY !== undefined) fy *= y >= rz.minY ? 1 : 0
    if (rz.maxY !== undefined) fy *= y <= rz.maxY ? 1 : 0
    if (fy <= 0) continue

    let fz = 1
    if (rz.minZ !== undefined) {
      fz *= rz.featherZ && rz.featherZ > 0
        ? CURVE_SMOOTHSTEP((z - (rz.minZ - rz.featherZ)) / rz.featherZ)
        : z >= rz.minZ ? 1 : 0
    }
    if (rz.maxZ !== undefined && fz > 0) {
      fz *= rz.featherZ && rz.featherZ > 0
        ? CURVE_SMOOTHSTEP(((rz.maxZ + rz.featherZ) - z) / rz.featherZ)
        : z <= rz.maxZ ? 1 : 0
    }
    const rigid = fx * fy * fz
    if (rigid > maxRigid) {
      maxRigid = rigid
      if (maxRigid >= 1) return 0
    }
  }
  return 1 - maxRigid
}

/**
 * Sample a fast C1-interpolated stop-local curvature profile `(dx(z), dy(z), z_act(z), yaw(z))`
 * directly from `WorldSpline` around `stopS`.
 */
export function buildStationCurveProfile(
  spline: WorldSpline,
  stopS: number,
  zMin: number,
  zMax: number,
  stepM = 2.0,
  stationIndex1Based?: number
): StationCurveProfile {
  const s0 = spline.sampleLocal(stopS)
  const fl0 = Math.hypot(s0.tangent.x, s0.tangent.z) || 1
  const fx0 = s0.tangent.x / fl0
  const fz0 = s0.tangent.z / fl0
  const lx0 = s0.flatLeft.x
  const lz0 = s0.flatLeft.z

  const fold = stationIndex1Based ? terminusFoldForStop(stationIndex1Based, stopS) : null
  const foldLimitZ = fold ? fold.foldS - stopS - 0.5 : Infinity
  const preFold = Number.isFinite(foldLimitZ) ? spline.sampleLocal(stopS + foldLimitZ) : null

  const zStart = Math.floor((zMin - stepM) / stepM) * stepM
  const zEnd = Math.ceil((zMax + stepM) / stepM) * stepM
  const count = Math.max(2, Math.round((zEnd - zStart) / stepM) + 1)

  const dxArr = new Float64Array(count)
  const dyArr = new Float64Array(count)
  const czArr = new Float64Array(count)
  const yawArr = new Float64Array(count)

  let maxAbsDxM = 0
  let maxAbsYawRad = 0

  for (let i = 0; i < count; i++) {
    const z = zStart + i * stepM
    let wx: number
    let wy: number
    let wz: number
    let tfx: number
    let tfz: number
    if (preFold && z > foldLimitZ) {
      const dz = z - foldLimitZ
      const pFl = Math.hypot(preFold.tangent.x, preFold.tangent.z) || 1
      tfx = preFold.tangent.x / pFl
      tfz = preFold.tangent.z / pFl
      wx = preFold.worldPos.x + tfx * dz - s0.worldPos.x
      wy = preFold.worldPos.y - s0.worldPos.y
      wz = preFold.worldPos.z + tfz * dz - s0.worldPos.z
    } else {
      const p = spline.sampleLocal(stopS + z)
      const pFl = Math.hypot(p.tangent.x, p.tangent.z) || 1
      tfx = p.tangent.x / pFl
      tfz = p.tangent.z / pFl
      wx = p.worldPos.x - s0.worldPos.x
      wy = p.worldPos.y - s0.worldPos.y
      wz = p.worldPos.z - s0.worldPos.z
    }
    const dx = wx * lx0 + wz * lz0
    const cz = wx * fx0 + wz * fz0
    const sinY = tfx * lx0 + tfz * lz0
    const cosY = tfx * fx0 + tfz * fz0
    const yaw = Math.atan2(sinY, cosY)

    dxArr[i] = dx
    dyArr[i] = wy
    czArr[i] = cz
    yawArr[i] = yaw

    if (z >= zMin && z <= zMax) {
      const adx = Math.abs(dx)
      const ayaw = Math.abs(yaw)
      if (adx > maxAbsDxM) maxAbsDxM = adx
      if (ayaw > maxAbsYawRad) maxAbsYawRad = ayaw
    }
  }

  const isCurved = maxAbsDxM > 0.005 || maxAbsYawRad > 0.0005
  const tmpSample: StationCurveSample = { dx: 0, dy: 0, z: 0, yaw: 0, cosYaw: 1, sinYaw: 0 }

  const sample = (z: number, out: StationCurveSample = { dx: 0, dy: 0, z: 0, yaw: 0, cosYaw: 1, sinYaw: 0 }): StationCurveSample => {
    if (!isCurved) {
      out.dx = 0
      out.dy = 0
      out.z = z
      out.yaw = 0
      out.cosYaw = 1
      out.sinYaw = 0
      return out
    }
    const u = (z - zStart) / stepM
    if (u <= 0) {
      const extra = z - zStart
      const yaw = yawArr[0]
      const cosYaw = Math.cos(yaw)
      const sinYaw = Math.sin(yaw)
      out.dx = dxArr[0] + extra * sinYaw
      out.dy = dyArr[0]
      out.z = czArr[0] + extra * cosYaw
      out.yaw = yaw
      out.cosYaw = cosYaw
      out.sinYaw = sinYaw
      return out
    }
    if (u >= count - 1) {
      const last = count - 1
      const extra = z - (zStart + last * stepM)
      const yaw = yawArr[last]
      const cosYaw = Math.cos(yaw)
      const sinYaw = Math.sin(yaw)
      out.dx = dxArr[last] + extra * sinYaw
      out.dy = dyArr[last]
      out.z = czArr[last] + extra * cosYaw
      out.yaw = yaw
      out.cosYaw = cosYaw
      out.sinYaw = sinYaw
      return out
    }
    const i = Math.floor(u)
    const t = u - i
    const dx = dxArr[i] + (dxArr[i + 1] - dxArr[i]) * t
    const dy = dyArr[i] + (dyArr[i + 1] - dyArr[i]) * t
    const cz = czArr[i] + (czArr[i + 1] - czArr[i]) * t
    const yaw = yawArr[i] + (yawArr[i + 1] - yawArr[i]) * t
    out.dx = dx
    out.dy = dy
    out.z = cz
    out.yaw = yaw
    out.cosYaw = Math.cos(yaw)
    out.sinYaw = Math.sin(yaw)
    return out
  }

  const bendPoint = (x: number, y: number, z: number, weight = 1, out = new THREE.Vector3()): THREE.Vector3 => {
    if (!isCurved || weight <= 1e-6) {
      return out.set(x, y, z)
    }
    const s = sample(z, tmpSample)
    const bx = s.dx + x * s.cosYaw
    const by = y + s.dy
    const bz = s.z - x * s.sinYaw
    if (weight >= 1 - 1e-6) {
      return out.set(bx, by, bz)
    }
    return out.set(x + (bx - x) * weight, y + (by - y) * weight, z + (bz - z) * weight)
  }

  const bendNormal = (nx: number, ny: number, nz: number, z: number, weight = 1, out = new THREE.Vector3()): THREE.Vector3 => {
    if (!isCurved || weight <= 1e-6) {
      return out.set(nx, ny, nz)
    }
    const s = sample(z, tmpSample)
    const yaw = weight >= 1 - 1e-6 ? s.yaw : s.yaw * weight
    const cy = Math.cos(yaw)
    const sy = Math.sin(yaw)
    return out.set(nx * cy + nz * sy, ny, -nx * sy + nz * cy).normalize()
  }

  return {
    stopS,
    zMin,
    zMax,
    stepM,
    isCurved,
    maxAbsDxM,
    maxAbsYawRad,
    sample,
    bendPoint,
    bendNormal
  }
}

interface SplitVertex {
  x: number
  y: number
  z: number
  nx: number
  ny: number
  nz: number
  u: number
  v: number
  r: number
  g: number
  b: number
  a: number
}

function lerpSplitVertex(a: SplitVertex, b: SplitVertex, t: number): SplitVertex {
  const s = 1 - t
  return {
    x: a.x * s + b.x * t,
    y: a.y * s + b.y * t,
    z: a.z * s + b.z * t,
    nx: a.nx * s + b.nx * t,
    ny: a.ny * s + b.ny * t,
    nz: a.nz * s + b.nz * t,
    u: a.u * s + b.u * t,
    v: a.v * s + b.v * t,
    r: a.r * s + b.r * t,
    g: a.g * s + b.g * t,
    b: a.b * s + b.b * t,
    a: a.a * s + b.a * t
  }
}

/**
 * Split a convex polygon (in counter-clockwise winding) by the plane `z = zCut` into
 * `below` (`z <= zCut`) and `above` (`z >= zCut`) convex polygons in O(V) time, preventing
 * exponential triangle blowup when a single long platform/roof triangle crosses many Z planes.
 */
function clipConvexPolyByZPlane(
  poly: SplitVertex[],
  zCut: number
): { below: SplitVertex[]; above: SplitVertex[] } {
  const below: SplitVertex[] = []
  const above: SplitVertex[] = []
  const n = poly.length
  const eps = 1e-5
  for (let i = 0; i < n; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % n]
    const da = a.z - zCut
    const db = b.z - zCut
    const aBelow = da <= eps
    const aAbove = da >= -eps

    if (aBelow) below.push(a)
    if (aAbove) above.push(a)

    // Strictly crossing the plane (neither endpoint lies on zCut)
    if ((da < -eps && db > eps) || (da > eps && db < -eps)) {
      const t = (zCut - a.z) / (b.z - a.z)
      const mid = lerpSplitVertex(a, b, t)
      mid.z = zCut
      below.push(mid)
      above.push(mid)
    }
  }
  return { below, above }
}

function fanTriangulatePoly(
  poly: SplitVertex[],
  out: [SplitVertex, SplitVertex, SplitVertex][]
): void {
  if (poly.length < 3) return
  const v0 = poly[0]
  for (let i = 1; i + 1 < poly.length; i++) {
    out.push([v0, poly[i], poly[i + 1]])
  }
}

function sliceTriByZPlanes(
  tri: [SplitVertex, SplitVertex, SplitVertex],
  cutPlanes: readonly number[],
  firstCut: number,
  lastCut: number,
  out: [SplitVertex, SplitVertex, SplitVertex][]
): void {
  let rem: SplitVertex[] = [tri[0], tri[1], tri[2]]
  for (let c = firstCut; c <= lastCut; c++) {
    if (rem.length < 3) break
    const { below, above } = clipConvexPolyByZPlane(rem, cutPlanes[c])
    if (below.length >= 3) fanTriangulatePoly(below, out)
    rem = above
  }
  if (rem.length >= 3) fanTriangulatePoly(rem, out)
}

/**
 * Subdivide long-Z triangles crossing curved zones and bend vertices/normals cleanly along `profile`.
 * Handles quantized/interleaved `GLTFLoader` geometries and preserves UVs, vertex colors, winding order,
 * and rigid headhouse zones with zero extra draw calls.
 */
export function bendMeshGeometryAlongCurve(
  mesh: THREE.Mesh,
  localToHero: THREE.Matrix4,
  profile: StationCurveProfile,
  config: CurvedPlatformStationConfig,
  heroRootMatrixWorld?: THREE.Matrix4
): { bent: boolean; addedTriangles: number } {
  const geom = mesh.geometry
  if (!geom || !profile.isCurved) return { bent: false, addedTriangles: 0 }
  const posAttr = geom.getAttribute('position')
  if (!posAttr || posAttr.count === 0) return { bent: false, addedTriangles: 0 }

  const normAttr = geom.getAttribute('normal') ?? null
  const uvAttr = geom.getAttribute('uv') ?? null
  const colorAttr = geom.getAttribute('color') ?? null
  const colorSize = colorAttr ? colorAttr.itemSize : 0
  const vertCount = posAttr.count

  const normalMat = new THREE.Matrix3().getNormalMatrix(localToHero)
  const tmpV = new THREE.Vector3()
  const tmpN = new THREE.Vector3()

  // Decode & transform all source vertices into station-local Float32 coordinates
  const srcX = new Float32Array(vertCount)
  const srcY = new Float32Array(vertCount)
  const srcZ = new Float32Array(vertCount)
  const srcW = new Float32Array(vertCount)
  const srcNx = normAttr ? new Float32Array(vertCount) : null
  const srcNy = normAttr ? new Float32Array(vertCount) : null
  const srcNz = normAttr ? new Float32Array(vertCount) : null
  const srcU = uvAttr ? new Float32Array(vertCount) : null
  const srcV = uvAttr ? new Float32Array(vertCount) : null
  const srcCol = colorAttr ? new Float32Array(vertCount * colorSize) : null

  let minZ = Infinity
  let maxZ = -Infinity
  let anyActiveVertex = false
  const smp: StationCurveSample = { dx: 0, dy: 0, z: 0, yaw: 0, cosYaw: 1, sinYaw: 0 }

  for (let i = 0; i < vertCount; i++) {
    tmpV.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyMatrix4(localToHero)
    srcX[i] = tmpV.x
    srcY[i] = tmpV.y
    srcZ[i] = tmpV.z
    if (tmpV.z < minZ) minZ = tmpV.z
    if (tmpV.z > maxZ) maxZ = tmpV.z

    const w = evaluateStationBendWeight(tmpV.x, tmpV.y, tmpV.z, config.rigidZones)
    srcW[i] = w
    if (w > 1e-6) {
      profile.sample(tmpV.z, smp)
      if (Math.abs(smp.dx) > 1e-4 || Math.abs(smp.yaw) > 1e-5) anyActiveVertex = true
    }

    if (normAttr && srcNx && srcNy && srcNz) {
      tmpN.set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i)).applyMatrix3(normalMat).normalize()
      srcNx[i] = tmpN.x
      srcNy[i] = tmpN.y
      srcNz[i] = tmpN.z
    }
    if (uvAttr && srcU && srcV) {
      srcU[i] = uvAttr.getX(i)
      srcV[i] = uvAttr.getY(i)
    }
    if (colorAttr && srcCol) {
      const base = i * colorSize
      srcCol[base] = colorAttr.getX(i)
      srcCol[base + 1] = colorAttr.getY(i)
      srcCol[base + 2] = colorAttr.getZ(i)
      if (colorSize >= 4) srcCol[base + 3] = colorAttr.getW(i)
    }
  }

  if (!anyActiveVertex) return { bent: false, addedTriangles: 0 }

  // Build global curved-zone Z cut planes so adjacent quads split identically (zero T-junctions!)
  const step = Math.max(2.0, config.maxSegmentZ)
  const cutPlanes: number[] = []
  const firstPlane = Math.ceil((minZ + 0.05) / step) * step
  for (let zCut = firstPlane; zCut <= maxZ - 0.05; zCut += step) {
    const sMid = profile.sample(zCut, smp)
    const curvedMid = Math.abs(sMid.dx) > 1e-4 || Math.abs(sMid.yaw) > 1e-5
    if (curvedMid) {
      cutPlanes.push(zCut)
    } else {
      const sPrev = profile.sample(zCut - step, smp)
      const cPrev = Math.abs(sPrev.dx) > 1e-4 || Math.abs(sPrev.yaw) > 1e-5
      const sNext = profile.sample(zCut + step, smp)
      const cNext = Math.abs(sNext.dx) > 1e-4 || Math.abs(sNext.yaw) > 1e-5
      if (cPrev || cNext) cutPlanes.push(zCut)
    }
  }

  const outPos: number[] = []
  const outNorm: number[] = []
  const outUv: number[] = []
  const outCol: number[] = []
  const outIdx: number[] = []

  // Push bent base vertices (indices 0 .. vertCount-1) so unsplit triangles reuse them with zero duplication
  const bentV = new THREE.Vector3()
  const bentN = new THREE.Vector3()
  for (let i = 0; i < vertCount; i++) {
    const w = srcW[i]
    profile.bendPoint(srcX[i], srcY[i], srcZ[i], w, bentV)
    outPos.push(bentV.x, bentV.y, bentV.z)
    if (srcNx && srcNy && srcNz) {
      profile.bendNormal(srcNx[i], srcNy[i], srcNz[i], srcZ[i], w, bentN)
      outNorm.push(bentN.x, bentN.y, bentN.z)
    }
    if (srcU && srcV) {
      outUv.push(srcU[i], srcV[i])
    }
    if (srcCol) {
      const base = i * colorSize
      for (let c = 0; c < colorSize; c++) outCol.push(srcCol[base + c])
    }
  }

  const makeSplitV = (i: number): SplitVertex => ({
    x: srcX[i],
    y: srcY[i],
    z: srcZ[i],
    nx: srcNx ? srcNx[i] : 0,
    ny: srcNy ? srcNy[i] : 1,
    nz: srcNz ? srcNz[i] : 0,
    u: srcU ? srcU[i] : 0,
    v: srcV ? srcV[i] : 0,
    r: srcCol ? srcCol[i * colorSize] : 1,
    g: srcCol ? srcCol[i * colorSize + 1] : 1,
    b: srcCol ? srcCol[i * colorSize + 2] : 1,
    a: srcCol && colorSize >= 4 ? srcCol[i * colorSize + 3] : 1
  })

  const pushSplitVertex = (sv: SplitVertex): number => {
    const idx = outPos.length / 3
    const w = evaluateStationBendWeight(sv.x, sv.y, sv.z, config.rigidZones)
    profile.bendPoint(sv.x, sv.y, sv.z, w, bentV)
    outPos.push(bentV.x, bentV.y, bentV.z)
    if (srcNx && srcNy && srcNz) {
      profile.bendNormal(sv.nx, sv.ny, sv.nz, sv.z, w, bentN)
      outNorm.push(bentN.x, bentN.y, bentN.z)
    }
    if (srcU && srcV) {
      outUv.push(sv.u, sv.v)
    }
    if (srcCol) {
      outCol.push(sv.r, sv.g, sv.b)
      if (colorSize >= 4) outCol.push(sv.a)
    }
    return idx
  }

  const indexArr = geom.index ? geom.index.array : null
  const triCount = Math.floor((indexArr ? indexArr.length : vertCount) / 3)
  let addedTriangles = 0

  for (let t = 0; t < triCount; t++) {
    const i0 = indexArr ? indexArr[t * 3] : t * 3
    const i1 = indexArr ? indexArr[t * 3 + 1] : t * 3 + 1
    const i2 = indexArr ? indexArr[t * 3 + 2] : t * 3 + 2

    const z0 = srcZ[i0]
    const z1 = srcZ[i1]
    const z2 = srcZ[i2]
    const tMinZ = Math.min(z0, z1, z2)
    const tMaxZ = Math.max(z0, z1, z2)
    const maxW = Math.max(srcW[i0], srcW[i1], srcW[i2])

    if (maxW <= 1e-6 || tMaxZ - tMinZ <= step * 1.05 || cutPlanes.length === 0) {
      outIdx.push(i0, i1, i2)
      continue
    }

    let firstCut = -1
    let lastCut = -1
    for (let c = 0; c < cutPlanes.length; c++) {
      const zc = cutPlanes[c]
      if (zc > tMinZ + 0.05 && zc < tMaxZ - 0.05) {
        if (firstCut === -1) firstCut = c
        lastCut = c
      }
    }
    if (firstCut === -1) {
      outIdx.push(i0, i1, i2)
      continue
    }

    const pieces: [SplitVertex, SplitVertex, SplitVertex][] = []
    sliceTriByZPlanes([makeSplitV(i0), makeSplitV(i1), makeSplitV(i2)], cutPlanes, firstCut, lastCut, pieces)
    addedTriangles += Math.max(0, pieces.length - 1)
    for (let p = 0; p < pieces.length; p++) {
      const [va, vb, vc] = pieces[p]
      outIdx.push(pushSplitVertex(va), pushSplitVertex(vb), pushSplitVertex(vc))
    }
  }

  const nextGeom = new THREE.BufferGeometry()
  nextGeom.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3))
  if (srcNx) nextGeom.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3))
  if (srcU) nextGeom.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2))
  if (srcCol) nextGeom.setAttribute('color', new THREE.Float32BufferAttribute(outCol, colorSize))
  const finalVertCount = outPos.length / 3
  nextGeom.setIndex(finalVertCount > 65535 ? new THREE.Uint32BufferAttribute(outIdx, 1) : new THREE.Uint16BufferAttribute(outIdx, 1))
  nextGeom.computeBoundingBox()
  nextGeom.computeBoundingSphere()

  const prevGeom = mesh.geometry
  mesh.geometry = nextGeom
  if (!mesh.userData?.sharedAssetGeom) prevGeom.dispose()
  mesh.userData.sharedAssetGeom = false

  // Align mesh local transform with heroRoot so baked station-local coordinates sit directly in heroRoot space
  if (mesh.parent && heroRootMatrixWorld) {
    const heroToParent = mesh.parent.matrixWorld.clone().invert().multiply(heroRootMatrixWorld)
    heroToParent.decompose(mesh.position, mesh.quaternion, mesh.scale)
  } else {
    mesh.position.set(0, 0, 0)
    mesh.quaternion.identity()
    mesh.scale.set(1, 1, 1)
  }
  mesh.updateMatrix()

  return { bent: true, addedTriangles }
}

/**
 * Apply the opt-in curved-platform spline-bend vertex pass to a sculpted hero station GLB root
 * (`platforms_*`, `shed_*`, `canopies_*`, `furniture_*`, signage, clocks, luminaires & sockets)
 * while keeping rigid headhouses unbent and straight stations bit-identical.
 */
export function bendHeroStationAlongSpline(
  stationId: string,
  heroRoot: THREE.Object3D,
  spline: WorldSpline,
  stopS: number,
  stationIndex1Based?: number
): HeroCurveBendResult {
  const config = CURVED_PLATFORM_STATION_CONFIGS[stationId]
  if (!config) {
    return { applied: false, profile: null, bentMeshCount: 0, rigidMeshCount: 0, addedTriangles: 0 }
  }

  heroRoot.updateMatrixWorld(true)
  const invHeroRoot = heroRoot.matrixWorld.clone().invert()
  const tmpBox = new THREE.Box3()
  const tmpMat = new THREE.Matrix4()
  const meshes: { mesh: THREE.Mesh; localToHero: THREE.Matrix4 }[] = []
  let zMin = -300
  let zMax = 180

  heroRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return
    const localToHero = tmpMat.copy(invHeroRoot).multiply(obj.matrixWorld).clone()
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox()
    if (obj.geometry.boundingBox) {
      tmpBox.copy(obj.geometry.boundingBox).applyMatrix4(localToHero)
      if (Number.isFinite(tmpBox.min.z) && tmpBox.min.z < zMin) zMin = tmpBox.min.z
      if (Number.isFinite(tmpBox.max.z) && tmpBox.max.z > zMax) zMax = tmpBox.max.z
    }
    meshes.push({ mesh: obj, localToHero })
  })

  const profile = buildStationCurveProfile(spline, stopS, zMin, zMax, 2.0, stationIndex1Based)
  if (!profile.isCurved) {
    return { applied: false, profile, bentMeshCount: 0, rigidMeshCount: meshes.length, addedTriangles: 0 }
  }

  let bentMeshCount = 0
  let rigidMeshCount = 0
  let addedTriangles = 0

  for (let i = 0; i < meshes.length; i++) {
    const { mesh, localToHero } = meshes[i]
    if (config.rigidMeshNameRe.test(mesh.name || '')) {
      rigidMeshCount++
      continue
    }
    const res = bendMeshGeometryAlongCurve(mesh, localToHero, profile, config, heroRoot.matrixWorld)
    if (res.bent) {
      bentMeshCount++
      addedTriangles += res.addedTriangles
    } else {
      rigidMeshCount++
    }
  }

  // Bend platform-attached socket Empties (canopy lights, travelers, signs, clocks) so pooled lights/travelers follow the curve!
  const bentSocketPos = new THREE.Vector3()
  const socketYawQuat = new THREE.Quaternion()
  const yUp = new THREE.Vector3(0, 1, 0)
  const smp: StationCurveSample = { dx: 0, dy: 0, z: 0, yaw: 0, cosYaw: 1, sinYaw: 0 }
  heroRoot.traverse((obj) => {
    const name = obj.name || ''
    if (!/^socket_(canopy_light|traveler|sign|clock|departure_board)_/i.test(name)) return
    const p = obj.position
    const w = evaluateStationBendWeight(p.x, p.y, p.z, config.rigidZones)
    if (w <= 1e-6) return
    const origZ = p.z
    profile.bendPoint(p.x, p.y, p.z, w, bentSocketPos)
    obj.position.copy(bentSocketPos)
    const yaw = profile.sample(origZ, smp).yaw * w
    if (Math.abs(yaw) > 1e-6) {
      socketYawQuat.setFromAxisAngle(yUp, yaw)
      obj.quaternion.premultiply(socketYawQuat)
    }
    obj.updateMatrix()
  })

  heroRoot.updateMatrixWorld(true)
  return {
    applied: bentMeshCount > 0,
    profile,
    bentMeshCount,
    rigidMeshCount,
    addedTriangles
  }
}

interface BuiltStation {
  descriptor: StationDescriptor
  group: THREE.Group
  signalGreen: THREE.MeshStandardNodeMaterial
  signalAmber: THREE.MeshStandardNodeMaterial
  signalRed: THREE.MeshStandardNodeMaterial
  signMat: THREE.MeshStandardNodeMaterial | null
  signTexture: THREE.CanvasTexture | null
  pidBoard: BuiltPlatformPid | null
  canopyLightLocalPositions: THREE.Vector3[]
  shadowCasters: THREE.Mesh[]
  worldAnchor: THREE.Vector3
  basisQuat: THREE.Quaternion
}

const STATIC_MERGE_BUDGET_MS = 3

interface PendingStationBuild {
  index: number
  stage: number
  staticMerge: StaticMergeJob | null
  desc: StationDescriptor
  smpElevation: number
  isSnowy: boolean
  sideSign: 1 | -1
  flipYaw: number
  innerEdgeX: number
  canopyColX: number
  houseKey: ModelKey
  canopyKey: ModelKey
  stationHousePalette: THREE.MeshStandardNodeMaterial
  group: THREE.Group
  staticRoot: THREE.Group
  smokeGroup: THREE.Group
  signalGreen: THREE.MeshStandardNodeMaterial
  signalAmber: THREE.MeshStandardNodeMaterial
  signalRed: THREE.MeshStandardNodeMaterial
  signMat: THREE.MeshStandardNodeMaterial | null
  signTexture: THREE.CanvasTexture | null
  pidBoard: BuiltPlatformPid | null
  canopyLightLocalPositions: THREE.Vector3[]
  worldAnchor: THREE.Vector3
  basisQuat: THREE.Quaternion
  yardLayout: StationYardLayout
  /** Signed localX, localZ, scaleXZ, paletteIdx, yawOff, hasSmoke, scaleY */
  villageSpecs: [number, number, number, number, number, boolean, number][]
  isCityStation: boolean
  chaletSmokeGeom: THREE.PlaneGeometry
}

/** Name board (upper half) over two rows of eight square platform signs, as laid out by `zurich_hb.py`. */
function createZurichSignAtlas(desc: StationDescriptor): THREE.CanvasTexture | null {
  const board = createStationSignTexture(desc)
  if (!board) return null
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return board
  ctx.drawImage(board.image as HTMLCanvasElement, 0, 0)
  ctx.fillStyle = '#193670'
  ctx.fillRect(0, 256, 1024, 256)
  ctx.fillStyle = '#f5f7fa'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const cells = ['9', '8', '10', '11', '12', '13', '14', '15', 'A', 'B', 'C', 'D']
  cells.forEach((label, i) => {
    ctx.font = `700 ${i < 8 ? 84 : 72}px "Helvetica Neue", Helvetica, Arial, sans-serif`
    ctx.fillText(label, (i % 8) * 128 + 64, 256 + Math.floor(i / 8) * 128 + 68)
  })
  ctx.font = '700 40px "Helvetica Neue", Helvetica, Arial, sans-serif'
  ctx.fillText('↓ ShopVille', 896, 450)
  ctx.fillStyle = '#6f675b'
  ctx.fillRect(512, 384, 256, 128)
  ctx.fillStyle = '#d8232a'
  ctx.fillRect(520, 420, 70, 56)
  ctx.fillStyle = '#ffffff'
  ctx.font = '700 34px "Helvetica Neue", Helvetica, Arial, sans-serif'
  ctx.fillText('⇄', 555, 449)
  ctx.font = '700 25px "Helvetica Neue", Helvetica, Arial, sans-serif'
  ctx.fillText('SBB CFF FFS', 681, 450)
  board.image = canvas
  board.needsUpdate = true
  return board
}

function createStationSignTexture(desc: StationDescriptor): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  const style = desc.stationStyle
  const titleText = desc.signTitle || desc.name.toUpperCase()
  const subText = `${desc.operator} · ${desc.country}`.toUpperCase()

  const isHungarianMav = desc.country === 'Hungary'
  const isSerbianSrbijaVoz = desc.country === 'Serbia'
  const isBulgarianBdz = desc.country === 'Bulgaria'

  if (isHungarianMav) {
    // Authentic MÁV-START Hungarian platform station board (photo ref: Commons "Budapest-Keleti Békés-Nesebar-Albena iránytábla 7. vágány 2015-07-03.JPG"):
    // MÁV Signal Blue (RAL 5005 #0a3678) with crisp white inner perimeter border, MÁV traffic-yellow (#f2c41a) lower accent stripe & bold centered white sans-serif.
    const grad = ctx.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, '#0d3f88')
    grad.addColorStop(1, '#072a60')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 1024, 256)

    ctx.fillStyle = '#f2c41a'
    ctx.fillRect(18, 214, 988, 24)
    ctx.strokeStyle = '#f5f8fc'
    ctx.lineWidth = 8
    ctx.strokeRect(18, 18, 988, 220)

    const primaryLabel = desc.name
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let titleFontPx = 104
    ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    while (titleFontPx > 48 && ctx.measureText(primaryLabel).width > 880) {
      titleFontPx -= 4
      ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    }
    ctx.fillText(primaryLabel, 512, 118)
  } else if (isSerbianSrbijaVoz) {
    // Authentic Srbija Voz / Infrastruktura železnice Srbije platform station board (photo ref: Commons "Belgrade Centre railway station (20191010 182004).jpg"):
    // deep Serbian railway blue (#0c336b -> #08234d), crisp white inset frame, sky-blue accent stripe & bilingual Cyrillic + Latin station title.
    const grad = ctx.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, '#0f3d7d')
    grad.addColorStop(1, '#08234d')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 1024, 256)

    ctx.fillStyle = '#4ea3e8'
    ctx.fillRect(18, 218, 988, 18)
    ctx.strokeStyle = '#f4f7fb'
    ctx.lineWidth = 8
    ctx.strokeRect(18, 18, 988, 220)

    const cyrillicLabel =
      desc.stationId === 'belgrade-centar'
        ? 'БЕОГРАД ЦЕНТАР'
        : desc.stationId === 'nis'
          ? 'НИШ'
          : desc.name.toUpperCase()
    const latinLabel =
      desc.stationId === 'belgrade-centar'
        ? 'BEOGRAD CENTAR · PROKOP'
        : `${desc.name.toUpperCase()} · SRBIJA VOZ`
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let titleFontPx = 82
    ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    while (titleFontPx > 44 && ctx.measureText(cyrillicLabel).width > 880) {
      titleFontPx -= 4
      ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    }
    ctx.fillText(cyrillicLabel, 512, 98)

    ctx.fillStyle = '#d8e8fa'
    ctx.font = '600 34px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
    ctx.fillText(latinLabel, 512, 174)
  } else if (isBulgarianBdz) {
    // Authentic BDŽ / NKJI Bulgarian platform station board (photo refs: Commons "Platforms of Central Railway Station Sofia 2012 PD 10.jpg" & "Plovdiv Central railway station platform side, 2007.JPG"):
    // deep railway cobalt-navy (#0c3876 -> #07234d), crisp white inset frame & centered bilingual Bulgarian Cyrillic + Latin title.
    const grad = ctx.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, '#0c3876')
    grad.addColorStop(1, '#07234d')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 1024, 256)

    ctx.strokeStyle = '#f5f8fc'
    ctx.lineWidth = 8
    ctx.strokeRect(18, 18, 988, 220)
    ctx.fillStyle = 'rgba(245, 248, 252, 0.35)'
    ctx.fillRect(96, 138, 832, 3)

    const cyrillicLabel =
      desc.stationId === 'sofia-central'
        ? 'СОФИЯ ЦЕНТРАЛНА'
        : desc.stationId === 'plovdiv'
          ? 'ПЛОВДИВ'
          : desc.name.toUpperCase()
    const latinLabel =
      desc.stationId === 'sofia-central'
        ? 'SOFIA CENTRAL · BDŽ'
        : desc.stationId === 'plovdiv'
          ? 'PLOVDIV · BDŽ'
          : `${desc.name.toUpperCase()} · BDŽ`
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let titleFontPx = 80
    ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    while (titleFontPx > 44 && ctx.measureText(cyrillicLabel).width > 880) {
      titleFontPx -= 4
      ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    }
    ctx.fillText(cyrillicLabel, 512, 88)

    ctx.fillStyle = '#dcebfb'
    ctx.font = '600 36px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
    ctx.fillText(latinLabel, 512, 182)
  } else if (style === 'cn-hsr-canopy') {
    // Authentic China Railway HSR royal-blue backlit hanging station board (`07-shanghai-hongqiao.jpg`)
    const grad = ctx.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, '#224f9c')
    grad.addColorStop(0.5, '#1b4182')
    grad.addColorStop(1, '#15346b')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 1024, 256)

    // Crisp silver aluminum edge bezel
    ctx.strokeStyle = '#d7e2f0'
    ctx.lineWidth = 6
    ctx.strokeRect(10, 10, 1004, 236)

    // Top big bold Chinese station name (`上海虹桥站` / `北京南站` / `兰州西站` / `哈尔滨西站`)
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '700 84px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, sans-serif'
    ctx.fillText(desc.localName, 512, 96)

    // Crisp bilingual English + Chinese subtitle (`SHANGHAI HONGQIAO · 上海虹桥`)
    ctx.fillStyle = '#e2eefc'
    let enFontPx = 38
    ctx.font = `600 ${enFontPx}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`
    while (enFontPx > 24 && ctx.measureText(titleText).width > 920) {
      enFontPx -= 2
      ctx.font = `600 ${enFontPx}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`
    }
    ctx.fillText(titleText, 512, 186)
  } else if (style === 'jp-concourse') {
    // Authentic JR Hokkaido bilingual concourse board (`04-sapporo-station-platforms.jpg`)
    ctx.fillStyle = '#132238'
    ctx.fillRect(0, 0, 1024, 256)
    ctx.fillStyle = '#3ba64a' // JR Hokkaido emerald accent bar
    ctx.fillRect(14, 14, 996, 18)
    ctx.strokeStyle = '#6b87ae'
    ctx.lineWidth = 4
    ctx.strokeRect(14, 14, 996, 228)

    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '700 72px "Hiragino Sans", "Yu Gothic", -apple-system, BlinkMacSystemFont, sans-serif'
    ctx.fillText(titleText, 512, 114)

    ctx.fillStyle = '#f2c938'
    ctx.font = '700 28px -apple-system, BlinkMacSystemFont, sans-serif'
    ctx.fillText('JR HOKKAIDO · PLATFORM 1 / 2 · 札幌駅', 512, 192)
  } else if (style === 'swiss-gleishalle') {
    const isSwissSbb = desc.stationId === 'zurich-hb' || desc.country === 'Switzerland'
    const isAustrianOebb = desc.country === 'Austria'
    if (isSwissSbb) {
      // Authentic SBB CFF FFS station name board (photo ref: Commons "Zürich HB, sign in 2018.jpg"):
      // pure borderless SBB cobalt blue (#193670), zero red bar, zero outline box, bold left-aligned Helvetica white.
      const grad = ctx.createLinearGradient(0, 0, 0, 256)
      grad.addColorStop(0, '#1d3d7c')
      grad.addColorStop(1, '#152f63')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, 1024, 256)

      const primaryLabel = desc.stationId === 'zurich-hb' ? 'Zürich HB' : desc.name
      ctx.fillStyle = '#f5f7fa'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      let titleFontPx = 126
      ctx.font = `700 ${titleFontPx}px "Helvetica Neue", Helvetica, -apple-system, BlinkMacSystemFont, sans-serif`
      while (titleFontPx > 56 && ctx.measureText(primaryLabel).width > 780) {
        titleFontPx -= 4
        ctx.font = `700 ${titleFontPx}px "Helvetica Neue", Helvetica, -apple-system, BlinkMacSystemFont, sans-serif`
      }
      ctx.fillText(primaryLabel, 68, 152)
    } else if (isAustrianOebb) {
      // Authentic ÖBB Austrian platform station name board (photo ref: Commons "Bahnsteig-Linz-Hbf-mit-CityShuttle.jpg"):
      // deep ultramarine ÖBB blue (#0d3b75) with crisp inset thin white perimeter frame & bold centered white sans-serif.
      const grad = ctx.createLinearGradient(0, 0, 0, 256)
      grad.addColorStop(0, '#0f4180')
      grad.addColorStop(1, '#092d5c')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, 1024, 256)

      ctx.strokeStyle = '#f4f7fb'
      ctx.lineWidth = 10
      ctx.strokeRect(20, 20, 984, 216)

      const primaryLabel = desc.name
      ctx.fillStyle = '#f7f9fc'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      let titleFontPx = 112
      ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
      while (titleFontPx > 52 && ctx.measureText(primaryLabel).width > 860) {
        titleFontPx -= 4
        ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
      }
      ctx.fillText(primaryLabel, 512, 132)
    } else {
      // Non-Swiss European stations sharing swiss-gleishalle until per-country sign refs land
      const grad = ctx.createLinearGradient(0, 0, 0, 256)
      grad.addColorStop(0, '#183b75')
      grad.addColorStop(1, '#102954')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, 1024, 256)
      ctx.strokeStyle = '#d4dfee'
      ctx.lineWidth = 5
      ctx.strokeRect(14, 14, 996, 228)

      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      let titleFontPx = 74
      ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif`
      while (titleFontPx > 36 && ctx.measureText(titleText).width > 880) {
        titleFontPx -= 4
        ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif`
      }
      ctx.fillText(titleText, 524, 106)

      ctx.fillStyle = '#c9dbf5'
      ctx.font = '600 26px -apple-system, BlinkMacSystemFont, sans-serif'
      ctx.fillText(subText, 524, 186)
    }
  } else if (style === 'paris-vault') {
    // Classic SNCF Parisian Hall 1 navy & warm amber station board (`08-paris-gare-de-lyon.jpg`)
    ctx.fillStyle = '#14233d'
    ctx.fillRect(0, 0, 1024, 256)
    ctx.fillStyle = '#eab238'
    ctx.fillRect(14, 212, 996, 30)
    ctx.strokeStyle = '#c8d4e6'
    ctx.lineWidth = 5
    ctx.strokeRect(14, 14, 996, 228)

    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let titleFontPx = 68
    ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif`
    while (titleFontPx > 36 && ctx.measureText(titleText).width > 900) {
      titleFontPx -= 4
      ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif`
    }
    ctx.fillText(titleText, 512, 96)

    ctx.fillStyle = '#d4e2f4'
    ctx.font = '600 26px -apple-system, BlinkMacSystemFont, sans-serif'
    ctx.fillText('HALL 1 · SNCF · TGV LYRIA', 512, 168)
  } else if (style === 'na-brick-hub') {
    // Classic North American Amtrak / Northeast Corridor dark charcoal station board (`09-seattle` & `10-boston`)
    const grad = ctx.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, '#202833')
    grad.addColorStop(1, '#141a22')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 1024, 256)
    ctx.fillStyle = '#1e5aa8'
    ctx.fillRect(14, 14, 996, 14)
    ctx.fillStyle = '#c76846'
    ctx.fillRect(14, 228, 996, 14)
    ctx.strokeStyle = '#b9c3ce'
    ctx.lineWidth = 4
    ctx.strokeRect(14, 14, 996, 228)

    ctx.fillStyle = '#f8f5ef'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let titleFontPx = 66
    ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif`
    while (titleFontPx > 34 && ctx.measureText(titleText).width > 910) {
      titleFontPx -= 4
      ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif`
    }
    ctx.fillText(titleText, 512, 106)

    ctx.fillStyle = '#d9b078'
    ctx.font = '600 26px -apple-system, BlinkMacSystemFont, sans-serif'
    ctx.fillText(subText, 512, 182)
  } else if (style === 'alpine-halt') {
    // Iconic Rhaetian/Bernina-Hospiz enamel dark-navy board with crisp double white frame (`06-alpine-halt-ospizio.jpg`)
    ctx.fillStyle = '#0e1b33'
    ctx.fillRect(0, 0, 1024, 256)
    ctx.strokeStyle = '#f4f7fb'
    ctx.lineWidth = 8
    ctx.strokeRect(14, 14, 996, 228)
    ctx.strokeStyle = 'rgba(244, 247, 251, 0.55)'
    ctx.lineWidth = 3
    ctx.strokeRect(28, 28, 968, 200)

    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let titleFontPx = 68
    ctx.font = `700 ${titleFontPx}px "Iowan Old Style", Georgia, serif`
    while (titleFontPx > 34 && ctx.measureText(titleText).width > 900) {
      titleFontPx -= 4
      ctx.font = `700 ${titleFontPx}px "Iowan Old Style", Georgia, serif`
    }
    ctx.fillText(titleText, 512, 108)

    ctx.fillStyle = '#c8d6eb'
    ctx.font = '600 25px -apple-system, BlinkMacSystemFont, sans-serif'
    ctx.fillText(desc.subtitle.toUpperCase(), 512, 184)
  } else if (desc.country === 'Türkiye') {
    // Authentic Turkish TCDD / Marmaray station board (photo ref: Commons "File:Sirkeci_Marmaray.jpg"):
    // crisp off-white enamel field, TCDD crimson-red top band, Marmaray Bosphorus-azure bottom band, bold dark-slate Turkish typography.
    const grad = ctx.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, '#edf1f5')
    grad.addColorStop(1, '#dce3ec')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 1024, 256)

    ctx.fillStyle = '#b91c24'
    ctx.fillRect(0, 0, 1024, 30)
    ctx.fillStyle = '#0d5c9e'
    ctx.fillRect(0, 224, 1024, 32)
    ctx.strokeStyle = '#1b2736'
    ctx.lineWidth = 6
    ctx.strokeRect(10, 10, 1004, 236)

    const trTitle = desc.stationId === 'istanbul-marmaray' ? 'İSTANBUL · SİRKECİ' : desc.name.toLocaleUpperCase('tr-TR')
    const trSub = desc.stationId === 'istanbul-marmaray' ? 'TCDD · MARMARAY' : `${desc.operator.toLocaleUpperCase('tr-TR')} · TÜRKİYE`
    ctx.fillStyle = '#141d29'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let titleFontPx = 86
    ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    while (titleFontPx > 42 && ctx.measureText(trTitle).width > 900) {
      titleFontPx -= 4
      ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    }
    ctx.fillText(trTitle, 512, 108)

    ctx.fillStyle = '#0d5c9e'
    ctx.font = '700 32px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif'
    ctx.fillText(trSub, 512, 184)
  } else if (desc.country === 'Georgia') {
    // Authentic Georgian Railway (GR / საქართველოს რკინიგზა) bilingual station platform board
    // (photo ref: Commons "Tbilisi railway station platforms.jpg"): deep Caucasus railway navy,
    // crimson Georgian Railway top accent band, crisp white inset border & Georgian + Latin typography.
    const grad = ctx.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, '#10346b')
    grad.addColorStop(1, '#081d3f')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 1024, 256)

    ctx.fillStyle = '#c41e3a'
    ctx.fillRect(14, 14, 996, 22)
    ctx.strokeStyle = '#f4f7fb'
    ctx.lineWidth = 7
    ctx.strokeRect(14, 14, 996, 228)

    const geTitle =
      desc.stationId === 'tbilisi-central'
        ? 'თბილისი ცენტრალი'
        : desc.stationId === 'akhalkalaki'
          ? 'ახალქალაქი'
          : desc.name.toUpperCase()
    const geSub =
      desc.stationId === 'tbilisi-central'
        ? 'TBILISI CENTRAL · საქართველოს რკინიგზა'
        : `${desc.name.toUpperCase()} · საქართველოს რკინიგზა`
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let titleFontPx = 74
    ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", "Noto Sans Georgian", Arial, sans-serif`
    while (titleFontPx > 38 && ctx.measureText(geTitle).width > 900) {
      titleFontPx -= 4
      ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", "Noto Sans Georgian", Arial, sans-serif`
    }
    ctx.fillText(geTitle, 512, 106)

    ctx.fillStyle = '#dcebfb'
    let subFontPx = 30
    ctx.font = `600 ${subFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", "Noto Sans Georgian", Arial, sans-serif`
    while (subFontPx > 20 && ctx.measureText(geSub).width > 920) {
      subFontPx -= 2
      ctx.font = `600 ${subFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", "Noto Sans Georgian", Arial, sans-serif`
    }
    ctx.fillText(geSub, 512, 184)
  } else if (desc.country === 'Azerbaijan') {
    // Authentic ADY (Azərbaycan Dəmir Yolları) platform station board
    // (photo ref: Commons "Ilham Aliyev attended opening of newly renovated Baku Railway Station.jpg"):
    // Caspian corporate navy-blue field, crisp ADY azure top band, white inset frame & Azerbaijani + English typography.
    const grad = ctx.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, '#0b3d7a')
    grad.addColorStop(1, '#06254d')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 1024, 256)

    ctx.fillStyle = '#0099d8'
    ctx.fillRect(14, 14, 996, 22)
    ctx.strokeStyle = '#f4f7fb'
    ctx.lineWidth = 7
    ctx.strokeRect(14, 14, 996, 228)

    const azTitle =
      desc.stationId === 'baku-central'
        ? 'BAKI DƏMİRYOL VAĞZALI'
        : desc.stationId === 'ganja'
          ? 'GƏNCƏ'
          : desc.stationId === 'kurdamir'
            ? 'KÜRDƏMİR'
            : desc.name.toUpperCase()
    const azSub =
      desc.stationId === 'baku-central'
        ? 'BAKU CENTRAL · AZƏRBAYCAN DƏMİR YOLLARI · ADY'
        : `${desc.name.toUpperCase()} · AZƏRBAYCAN DƏMİR YOLLARI · ADY`
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let titleFontPx = 68
    ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    while (titleFontPx > 36 && ctx.measureText(azTitle).width > 910) {
      titleFontPx -= 4
      ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    }
    ctx.fillText(azTitle, 512, 108)

    ctx.fillStyle = '#d4ecfa'
    let subFontPx = 28
    ctx.font = `600 ${subFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    while (subFontPx > 20 && ctx.measureText(azSub).width > 920) {
      subFontPx -= 2
      ctx.font = `600 ${subFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    }
    ctx.fillText(azSub, 512, 184)
  } else if (desc.country === 'Kazakhstan') {
    // Authentic Kazakhstan Temir Zholy (KTZ / ҚТЖ) platform station board:
    // Caspian royal navy-blue with Kazakh gold top/bottom accent bands, crisp white inset border & bilingual Kazakh Cyrillic + Latin typography.
    const grad = ctx.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, '#0a3670')
    grad.addColorStop(1, '#06244d')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 1024, 256)

    ctx.fillStyle = '#f0c030'
    ctx.fillRect(14, 14, 996, 18)
    ctx.fillRect(14, 224, 996, 18)
    ctx.strokeStyle = '#f5f8fc'
    ctx.lineWidth = 6
    ctx.strokeRect(14, 14, 996, 228)

    const kzTitle =
      desc.stationId === 'aktau-port'
        ? 'МАҢҒЫСТАУ'
        : desc.stationId === 'beyneu'
          ? 'БЕЙНЕУ'
          : desc.stationId === 'shalkar'
            ? 'ШАЛҚАР'
            : desc.name.toUpperCase()
    const kzSub =
      desc.stationId === 'aktau-port'
        ? 'MANGISTAU · AKTAU PORT · ҚТЖ / KTZ'
        : `${desc.name.toUpperCase()} · ҚТЖ / KTZ`
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let titleFontPx = 82
    ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    while (titleFontPx > 40 && ctx.measureText(kzTitle).width > 900) {
      titleFontPx -= 4
      ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    }
    ctx.fillText(kzTitle, 512, 106)

    ctx.fillStyle = '#f5dc86'
    let subFontPx = 28
    ctx.font = `600 ${subFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    while (subFontPx > 18 && ctx.measureText(kzSub).width > 920) {
      subFontPx -= 2
      ctx.font = `600 ${subFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    }
    ctx.fillText(kzSub, 512, 182)
  } else if (desc.country === 'UK') {
    // Authentic UK National Rail / LNER platform station board (photo ref: Commons "York railway station MMB 02 91128.jpg"):
    // deep LNER charcoal-slate field, heritage crimson top band, crisp off-white inset frame & bold British sans-serif.
    const grad = ctx.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, '#222830')
    grad.addColorStop(1, '#14181e')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 1024, 256)

    ctx.fillStyle = '#b5121b'
    ctx.fillRect(14, 14, 996, 24)
    ctx.strokeStyle = '#f4f2ec'
    ctx.lineWidth = 7
    ctx.strokeRect(14, 14, 996, 228)

    const ukTitle = desc.name.toUpperCase()
    const ukSub =
      desc.stationId === 'york'
        ? 'LNER · EAST COAST MAIN LINE · NATIONAL RAIL'
        : `${desc.operator.toUpperCase()} · NATIONAL RAIL`
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let titleFontPx = 92
    ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    while (titleFontPx > 44 && ctx.measureText(ukTitle).width > 900) {
      titleFontPx -= 4
      ctx.font = `700 ${titleFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    }
    ctx.fillText(ukTitle, 512, 114)

    ctx.fillStyle = '#e6e2d8'
    let subFontPx = 28
    ctx.font = `600 ${subFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    while (subFontPx > 18 && ctx.measureText(ukSub).width > 920) {
      subFontPx -= 2
      ctx.font = `600 ${subFontPx}px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif`
    }
    ctx.fillText(ukSub, 512, 188)
  } else {
    // Victorian-iron (`Edinburgh Waverley`) & Regional Granite Terminals (`İstanbul`, `Tbilisi`, `Almaty-2`, `Khabarovsk-1`, `Anchorage`)
    const isVictorian = style === 'victorian-iron'
    const grad = ctx.createLinearGradient(0, 0, 0, 256)
    grad.addColorStop(0, isVictorian ? '#192b27' : '#182a3a')
    grad.addColorStop(0.5, isVictorian ? '#13221f' : '#12202d')
    grad.addColorStop(1, isVictorian ? '#0d1917' : '#0e1924')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 1024, 256)

    ctx.strokeStyle = isVictorian ? '#e5dec9' : '#d9ae63'
    ctx.lineWidth = 7
    ctx.strokeRect(14, 14, 996, 228)
    ctx.strokeStyle = isVictorian ? 'rgba(229, 222, 201, 0.5)' : 'rgba(217, 174, 99, 0.55)'
    ctx.lineWidth = 2.5
    ctx.strokeRect(26, 26, 972, 204)

    ctx.fillStyle = '#fbf7ee'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let titleFontPx = 66
    ctx.font = `600 ${titleFontPx}px "Iowan Old Style", Georgia, "PingFang SC", sans-serif`
    while (titleFontPx > 32 && ctx.measureText(titleText).width > 910) {
      titleFontPx -= 4
      ctx.font = `600 ${titleFontPx}px "Iowan Old Style", Georgia, "PingFang SC", sans-serif`
    }
    ctx.fillText(titleText, 512, 108)

    ctx.fillStyle = isVictorian ? '#d6d0be' : '#e3b366'
    ctx.font = '600 26px -apple-system, BlinkMacSystemFont, sans-serif'
    ctx.fillText(subText, 512, 184)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.flipY = true // BoxGeometry UVs expect flipY=true so station enamel signs read right-side up!
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

function drawStationClockDial(
  ctx: CanvasRenderingContext2D,
  size: number,
  localSolarTime: number
): void {
  const half = size * 0.5
  const s = size / 512
  ctx.clearRect(0, 0, size, size)

  // Crisp Swiss / Nordic station clock dial (high-contrast cream face + jet-black markers & hands)
  ctx.fillStyle = '#f2ede1'
  ctx.beginPath()
  ctx.arc(half, half, 236 * s, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = '#181e24'
  ctx.lineWidth = 18 * s
  ctx.stroke()

  // Minute & bold hour radial ticks
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2
    const isQuarter = i % 15 === 0
    const isHour = i % 5 === 0
    const r0 = (isQuarter ? 168 : isHour ? 182 : 206) * s
    const r1 = 220 * s
    ctx.strokeStyle = '#14191f'
    ctx.lineWidth = (isQuarter ? 14 : isHour ? 9 : 3) * s
    ctx.beginPath()
    ctx.moveTo(half + Math.cos(a) * r0, half + Math.sin(a) * r0)
    ctx.lineTo(half + Math.cos(a) * r1, half + Math.sin(a) * r1)
    ctx.stroke()
  }

  const normHours = ((localSolarTime % 24) + 24) % 24
  const h12 = normHours % 12
  const mins = (normHours - Math.floor(normHours)) * 60
  const secs = (mins - Math.floor(mins)) * 60

  // With flipY = false on glTF clock_face UVs, canvas y < half is UP (12 o'clock)
  const hourAngle = (h12 / 12) * Math.PI * 2 - Math.PI * 0.5
  const minAngle = (mins / 60) * Math.PI * 2 - Math.PI * 0.5
  const secAngle = (secs / 60) * Math.PI * 2 - Math.PI * 0.5

  // Bold tapered hour hand
  ctx.strokeStyle = '#11151a'
  ctx.lineCap = 'round'
  ctx.lineWidth = 20 * s
  ctx.beginPath()
  ctx.moveTo(half - Math.cos(hourAngle) * 26 * s, half - Math.sin(hourAngle) * 26 * s)
  ctx.lineTo(half + Math.cos(hourAngle) * 124 * s, half + Math.sin(hourAngle) * 124 * s)
  ctx.stroke()

  // Bold minute hand
  ctx.lineWidth = 14 * s
  ctx.beginPath()
  ctx.moveTo(half - Math.cos(minAngle) * 32 * s, half - Math.sin(minAngle) * 32 * s)
  ctx.lineTo(half + Math.cos(minAngle) * 182 * s, half + Math.sin(minAngle) * 182 * s)
  ctx.stroke()

  // Iconic Swiss railway crimson second hand with circular lollipop tip!
  ctx.strokeStyle = '#c83424'
  ctx.lineWidth = 6 * s
  ctx.beginPath()
  ctx.moveTo(half - Math.cos(secAngle) * 34 * s, half - Math.sin(secAngle) * 34 * s)
  ctx.lineTo(half + Math.cos(secAngle) * 144 * s, half + Math.sin(secAngle) * 144 * s)
  ctx.stroke()
  ctx.fillStyle = '#c83424'
  ctx.beginPath()
  ctx.arc(half + Math.cos(secAngle) * 134 * s, half + Math.sin(secAngle) * 134 * s, 15 * s, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#14191f'
  ctx.beginPath()
  ctx.arc(half, half, 14 * s, 0, Math.PI * 2)
  ctx.fill()
}

function createStationClockTexture(initialSolarTime = 10.17): {
  tex: THREE.CanvasTexture
  ctx: CanvasRenderingContext2D
  size: number
} | null {
  if (typeof document === 'undefined') return null
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  drawStationClockDial(ctx, size, initialSolarTime)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.flipY = false // glTF clock_face UVs expect flipY=false so 12 o'clock & hands read right-side up!
  tex.anisotropy = 4
  tex.needsUpdate = true
  return { tex, ctx, size }
}

interface PooledTravelerSlot {
  group: THREE.Group
  coatMeshes: THREE.Mesh[]
  phaseOffset: number
}

function computeStationTravelerLayout(
  stationIndex: number,
  sideSign: 1 | -1
): { localX: number; localZ: number; baseYaw: number; coatPaletteIdx: number }[] {
  const innerEdgeX = sideSign * PLATFORM_INNER_EDGE_ABS_X
  const baseFacing = sideSign > 0 ? -Math.PI * 0.5 : Math.PI * 0.5
  const hash = (k: number) => {
    const v = Math.sin(stationIndex * 19.37 + k * 73.13) * 43758.5453
    return v - Math.floor(v)
  }
  const zBases = [6.4, 3.6, -5.8, -11.4]
  return zBases.map((zb, i) => {
    const rX = hash(i * 3 + 1)
    const rZ = hash(i * 3 + 2)
    const rY = hash(i * 3 + 3)
    return {
      localX: innerEdgeX + sideSign * (1.42 + rX * 1.15),
      localZ: zb + (rZ - 0.5) * 3.4,
      baseYaw: baseFacing + (rY - 0.5) * 0.52,
      coatPaletteIdx: (stationIndex + i * 2) % 6
    }
  })
}

const STATION_STYLE_MODELS: Record<
  StationDescriptor['stationStyle'],
  { house: ModelKey; canopy: ModelKey }
> = {
  'swiss-gleishalle': { house: 'station-european-stone', canopy: 'canopy-european-arch' },
  'cn-hsr-canopy': { house: 'station-eastasian-modern', canopy: 'canopy-eastasian' },
  'jp-concourse': { house: 'station-eastasian-modern', canopy: 'canopy-eastasian' },
  'na-brick-hub': { house: 'station-metro-terminal', canopy: 'canopy-metro-modern' },
  'victorian-iron': { house: 'station-european-stone', canopy: 'canopy-european-arch' },
  'paris-vault': { house: 'station-european-stone', canopy: 'canopy-european-arch' },
  'granite-terminal': { house: 'station-european-stone', canopy: 'canopy-european-arch' },
  'alpine-halt': { house: 'station-house', canopy: 'station-canopy-bay' }
}

/**
 * Postcard-grade living Nordic stations & surrounding villages powered by sculpted Blender 5.3 GLBs:
 * `station-house.glb`, `station-canopy-bay.glb`, `station-bench.glb`, `luggage-cart.glb`,
 * sculpted editorial Nordic travelers (`passenger-a/b/c.glb`), and village chalets (`chalet-a/b.glb`),
 * merged statically per material with strict distance-based shadow culling & Contact AO footprints!
 */
export class StationManager {
  public readonly group = new THREE.Group()
  private readonly spline: WorldSpline
  private readonly assets: AssetRegistry | null
  private readonly trainPalette: TrainMaterialPalette | null
  private readonly trainsInYard = new Set<string>()
  private readonly parkedLiveryMats = new Map<TrainModelId, PassingLiveryMaterials>()
  private disposed = false
  private readonly stations = new Map<number, BuiltStation>()
  private pendingBuild: PendingStationBuild | null = null
  private precompilesPending = 0
  private readonly canopyLightPool: THREE.PointLight[] = []
  private readonly travelerPool: PooledTravelerSlot[] = []
  private readonly travelerPoolGroup = new THREE.Group()
  private lastTravelerStationIdx = -1
  private lastTravelerLayout: { localX: number; localZ: number; baseYaw: number; coatPaletteIdx: number }[] = []
  private readonly heroOverrides = new Map<
    string,
    {
      canopyLights: THREE.Vector3[]
      travelers: { localX: number; localZ: number; baseYaw: number; coatPaletteIdx: number }[]
      signMat: THREE.MeshStandardNodeMaterial | null
      pidBoard: BuiltPlatformPid | null
    }
  >()
  private readonly tmpLightPos = new THREE.Vector3()
  private readonly tmpTravPos = new THREE.Vector3()
  private readonly tmpTravQuat = new THREE.Quaternion()
  private readonly tmpTravYawQuat = new THREE.Quaternion()
  private readonly yAxis = new THREE.Vector3(0, 1, 0)
  public onStationsChanged?: () => void
  private asyncCompile: ((obj: THREE.Object3D, distinct?: boolean) => Promise<void>) | null = null

  private readonly uTime = uniform(0.0)
  private readonly uDaylight = uniform(0.85)
  private readonly uLampGlow = uniform(1.0)
  private readonly uWindowGlow = uniform(1.0)
  private readonly uWetness = uniform(0.08)
  private readonly uSnowCover = uniform(0.6)
  private readonly uCanopyPoolA = uniform(new THREE.Vector3(0, 4.6, -17))
  private readonly uCanopyPoolB = uniform(new THREE.Vector3(0, 4.6, 10))
  private readonly uCanopyPoolWeight = uniform(0.0)
  private lastLocalSolarTime = 10.17

  private readonly stoneMat: THREE.MeshStandardNodeMaterial
  private readonly safetyYellowMat: THREE.MeshStandardNodeMaterial
  private readonly timberDarkMat: THREE.MeshStandardNodeMaterial
  private readonly yardSleeperMat: THREE.MeshStandardNodeMaterial
  private readonly yardTrackBedMat: THREE.MeshStandardNodeMaterial
  private readonly yardBallastMat: THREE.MeshStandardNodeMaterial
  private readonly cedarSlatMat: THREE.MeshStandardNodeMaterial
  private readonly limestoneMat: THREE.MeshStandardNodeMaterial
  private readonly concreteArchMat: THREE.MeshStandardNodeMaterial
  private readonly brushedSteelMat: THREE.MeshStandardNodeMaterial
  private readonly timberDeckMat: THREE.MeshStandardNodeMaterial
  private readonly roofSnowMat: THREE.MeshStandardNodeMaterial
  private readonly glassCanopyMat: THREE.MeshStandardNodeMaterial
  private readonly ironMat: THREE.MeshStandardNodeMaterial
  private readonly lampBulbMat: THREE.MeshStandardNodeMaterial
  private readonly lampHaloMat: THREE.MeshBasicNodeMaterial
  private readonly villageWindowMat: THREE.MeshStandardNodeMaterial
  private readonly smokeMat: THREE.MeshBasicNodeMaterial
  private readonly chaletPalettes: THREE.MeshStandardNodeMaterial[]
  private readonly urbanRegionalMats: THREE.MeshStandardNodeMaterial[]
  private readonly travelerCoatMats: THREE.MeshStandardNodeMaterial[]
  private readonly arcticPanelMat: THREE.MeshStandardNodeMaterial
  private readonly brickFacadeMat: THREE.MeshStandardNodeMaterial
  private readonly cnCanopyWhiteMat: THREE.MeshStandardNodeMaterial
  private readonly parisSteelMat: THREE.MeshStandardNodeMaterial
  private readonly heroSandstoneMat: THREE.MeshStandardNodeMaterial
  private readonly heroConcreteMat: THREE.MeshStandardNodeMaterial
  private readonly heroAsphaltMat: THREE.MeshStandardNodeMaterial
  private readonly heroSlateMat: THREE.MeshStandardNodeMaterial
  private readonly heroTactileMat: THREE.MeshStandardNodeMaterial
  private readonly heroWindowMat: THREE.MeshStandardNodeMaterial
  private readonly heroIronMat: THREE.MeshStandardNodeMaterial
  private readonly heroSteelMat: THREE.MeshStandardNodeMaterial
  private readonly heroPaintedSteelMat: THREE.MeshStandardNodeMaterial
  private readonly heroRibbedGlassMat: THREE.MeshStandardNodeMaterial
  private readonly roadMat: THREE.MeshStandardNodeMaterial
  private readonly swissRedMat: THREE.MeshStandardNodeMaterial
  private readonly sapporoBoardMat: THREE.MeshStandardNodeMaterial
  private readonly sapporoBoardTex: THREE.CanvasTexture | null
  private readonly clockMat: THREE.MeshStandardNodeMaterial
  private readonly clockTex: THREE.CanvasTexture | null
  private readonly clockCtx: CanvasRenderingContext2D | null
  private readonly clockSize: number
  private lastClockMinuteKey = -1

  constructor(spline: WorldSpline, assets?: AssetRegistry | null, trainPalette?: TrainMaterialPalette | null) {
    this.spline = spline
    this.assets = assets ?? null
    this.trainPalette = trainPalette ?? null
    this.group.name = 'StationManager'
    if (this.trainPalette) {
      for (const id of ['sncf-tgv-m', 'cr220j-fuxing', 'amtrak-avelia-liberty'] as const) {
        const spec = TRAIN_MODEL_REGISTRY[id] as ParkedTrainModelSpec
        this.parkedLiveryMats.set(spec.id, createParkedLiveryMaterials(spec, this.trainPalette))
      }
    }
    const pbr = getProceduralTextureLibrary()
    const webp = getLoadedPbrLibrary()
    const ashlarPbr = clonePbrSetWithRepeat(webp?.ashlarStone, 0.36, 0.36)
    const concretePbr = clonePbrSetWithRepeat(webp?.archConcrete, 0.34, 0.34)
    const cedarPbr = clonePbrSetWithRepeat(webp?.smokedWalnut, 0.85, 0.85)
    const oakClapPbr = clonePbrSetWithRepeat(webp?.scandiOak, 0.72, 0.72)
    const metalPbr = clonePbrSetWithRepeat(webp?.brushedMetal, 1.1, 1.1)
    const deckPbr = clonePbrSetWithRepeat(webp?.platformDeck, 1.0, 1.0)
    const snowPbr = clonePbrSetWithRepeat(webp?.snowSastrugi, 0.5, 0.5)

    // 1. Frost-Dusted 1024px Ashlar Stone Coping, Plinths & European Cut-Stone Stations
    this.stoneMat = new THREE.MeshStandardNodeMaterial({
      color: '#89919b',
      normalMap: ashlarPbr.normal ?? pbr?.ashlarStone.normal ?? null,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: ashlarPbr.roughness ?? pbr?.ashlarStone.roughness ?? null,
      roughness: 0.86,
      metalness: 0.04
    })
    const stUv = metricWallUv(0.32, 0.36)
    const stFrostNoise = tslFbm3(metricLocal.xz.mul(0.55))
    const stTopFrost = smoothstep(float(0.68), float(0.95), normalLocal.y)
      .mul(smoothstep(float(0.28), float(0.76), stFrostNoise))
    const ashlarTex = webp?.ashlarStone.albedo ?? pbr?.ashlarStone.albedo ?? null
    const stBase = ashlarTex
      ? texture(ashlarTex, stUv).rgb.mul(color('#b4bcc6'))
      : color('#7e8792')
    const stWetBase = mix(stBase, stBase.mul(0.58), this.uWetness.mul(0.75))
    const stFrostEffective = stTopFrost.mul(this.uSnowCover)
    this.stoneMat.colorNode = mix(stWetBase, color('#d9e6f3'), stFrostEffective.mul(0.62))
    const stWetRough = mix(float(0.84), float(0.18), this.uWetness.mul(0.90))
    this.stoneMat.roughnessNode = mix(stWetRough, float(0.24), stFrostEffective.mul(0.85))

    this.safetyYellowMat = new THREE.MeshStandardNodeMaterial({
      color: '#dbb052',
      roughness: 0.56,
      metalness: 0.02
    })
    this.safetyYellowMat.emissiveNode = trainWindowSpillNode(6.5, 0.4)

    this.timberDarkMat = new THREE.MeshStandardNodeMaterial({
      color: '#5a3d28',
      map: cedarPbr.albedo ?? pbr?.timberClapboard.albedo ?? null,
      normalMap: cedarPbr.normal ?? pbr?.timberClapboard.normal ?? null,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: cedarPbr.roughness ?? null,
      roughness: cedarPbr.roughness ? 1.0 : 0.78,
      metalness: 0.02
    })
    this.yardSleeperMat = createSleeperMaterial({ color: '#5a3d28', map: this.timberDarkMat.map, normalMap: this.timberDarkMat.normalMap })
    this.yardTrackBedMat = createTrackBedMaterial('#4a3a2e')
    this.yardBallastMat = createTrackBedMaterial(null)

    // Sapporo Kita-Terminal textured vertical cedar wood-slat canopy & Nordic timber fascia!
    this.cedarSlatMat = new THREE.MeshStandardNodeMaterial({
      color: '#d4a173',
      map: cedarPbr.albedo ?? pbr?.timberClapboard.albedo ?? null,
      normalMap: cedarPbr.normal ?? pbr?.timberClapboard.normal ?? null,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: cedarPbr.roughness ?? null,
      roughness: cedarPbr.roughness ? 1.0 : 0.66,
      metalness: 0.02
    })

    // European & New York Metropolitan warm cut-limestone facade (1024px board-formed / limestone PBR!)
    this.limestoneMat = new THREE.MeshStandardNodeMaterial({
      color: '#d8ceb9',
      map: concretePbr.albedo,
      normalMap: concretePbr.normal ?? ashlarPbr.normal ?? null,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: concretePbr.roughness,
      roughness: concretePbr.roughness ? 1.0 : 0.78,
      metalness: 0.03
    })
    const limeBase = concretePbr.albedo
      ? texture(webp!.archConcrete.albedo, uv().mul(0.35)).rgb.mul(color('#ded4bf'))
      : color('#cfc4b0')
    this.limestoneMat.colorNode = mix(limeBase, limeBase.mul(0.68), this.uWetness.mul(0.62))
    this.limestoneMat.roughnessNode = mix(float(0.76), float(0.24), this.uWetness.mul(0.80))

    // Contemporary Architectural Board-Formed Concrete (NYC / Arctic Terminal) + world-anchored rain puddles & canopy pools
    this.concreteArchMat = new THREE.MeshStandardNodeMaterial({
      color: '#c8c6be',
      map: concretePbr.albedo,
      normalMap: concretePbr.normal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: concretePbr.roughness,
      roughness: concretePbr.roughness ? 1.0 : 0.78,
      metalness: 0.04
    })
    const concBase = concretePbr.albedo
      ? texture(webp!.archConcrete.albedo, uv().mul(0.34)).rgb.mul(color('#cfd0ca'))
      : color('#c2c1ba')
    const concPuddles = createPlatformPuddleNodes(this.uWetness, this.uDaylight, 0.78)
    const concPool = createCanopyPoolEmissiveNode(
      this.uCanopyPoolA,
      this.uCanopyPoolB,
      this.uCanopyPoolWeight,
      this.uLampGlow,
      concPuddles.puddleMask
    )
    this.concreteArchMat.colorNode = concBase.mul(concPuddles.dampScale)
    this.concreteArchMat.roughnessNode = concPuddles.roughnessNode
    this.concreteArchMat.emissiveNode = trainWindowSpillNode(6.5, 0.44)
      .mul(this.uWetness.mul(0.5).add(0.55))
      .add(concPuddles.skyReflEmissive)
      .add(concPool)

    // Brushed Architectural Steel & Anodized Canopy Trusses
    this.brushedSteelMat = new THREE.MeshStandardNodeMaterial({
      color: '#9aa4ae',
      map: metalPbr.albedo,
      normalMap: metalPbr.normal,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughnessMap: metalPbr.roughness,
      roughness: metalPbr.roughness ? 1.0 : 0.34,
      metalness: 0.82
    })

    // 2. Detailed 1024px PBR Weathered Grooved Platform Timber Planks + Realistic Damp/Frosted Specular Reflections!
    this.timberDeckMat = new THREE.MeshStandardNodeMaterial({
      color: '#5a3c28',
      normalMap: deckPbr.normal ?? pbr?.timberDeck.normal ?? null,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: deckPbr.roughness ?? null,
      roughness: 0.62,
      metalness: 0.02,
      envMapIntensity: 0.45
    })
    const plankUv = vec2(positionLocal.x.mul(0.72), positionLocal.z.mul(0.55))
    const deckNoiseA = tslFbm3(positionLocal.xz.mul(0.38))
    const deckNoiseB = tslFbm3(positionLocal.xz.mul(1.35))
    const boardCoord = positionLocal.x.mul(5.4)
    const boardGap = smoothstep(float(0.87), float(0.985), abs(sin(boardCoord.mul(Math.PI))))
    const boardTone = sin(boardCoord.floor().mul(12.7).add(1.3)).mul(0.14).add(0.92)
    const deckTexSrc = webp?.platformDeck.albedo ?? pbr?.timberDeck.albedo ?? null
    const deckTexCol = deckTexSrc ? texture(deckTexSrc, plankUv).rgb : color('#4f3523').rgb
    const weatheredPlank = deckTexCol
      .mul(color('#6c4e38').rgb)
      .mul(boardTone)
      .mul(mix(float(1.0), float(0.28), boardGap))
      .mul(mix(float(0.78), float(1.16), deckNoiseB))

    // Localized damp melted-snow / live rain wetness sheen patches catching glowing warm reflections!
    const baseWetGlaze = smoothstep(float(0.46), float(0.78), deckNoiseA.mul(0.68).add(deckNoiseB.mul(0.32)))
    const wetGlaze = baseWetGlaze.max(this.uWetness.mul(0.92)).clamp(0.0, 1.0)
    // Crisp white frost dusting tucked strictly along the outermost exposed coping edges (side-symmetric!)
    const absLocalX = abs(positionLocal.x)
    const outerEdgeDist = abs(absLocalX.sub(PLATFORM_INNER_EDGE_ABS_X + PLATFORM_WIDTH_M * 0.5))
    const frostDust = smoothstep(float(2.08), float(2.62), outerEdgeDist.add(deckNoiseA.mul(0.42).sub(0.14)))
      .mul(0.58)
      .mul(this.uSnowCover)

    const wetDarkPlank = mix(weatheredPlank, weatheredPlank.mul(0.52), wetGlaze.mul(0.82))
    this.timberDeckMat.colorNode = mix(wetDarkPlank, color('#cfdce8'), frostDust)
    this.timberDeckMat.roughnessNode = mix(
      mix(float(0.80), float(0.16), wetGlaze),
      float(0.56),
      frostDust.max(boardGap)
    )

    // Shimmering warm golden wet-plank reflections down the full 310m illuminated platform & 16-car train!
    const lampXDist = abs(absLocalX.sub(PLATFORM_INNER_EDGE_ABS_X + 2.95 - 1.32))
    const lampZCycle = cos(positionLocal.z.sub(4.0).mul(Math.PI / 4.0)).mul(0.5).add(0.5)
    const lampSpan = smoothstep(float(-268.0), float(-252.0), positionLocal.z).mul(
      float(1.0).sub(smoothstep(float(28.0), float(38.0), positionLocal.z))
    )
    const lampReflect = float(1.0)
      .sub(smoothstep(float(0.25), float(2.55), lampXDist))
      .mul(pow(lampZCycle, float(2.1)))
      .mul(lampSpan)

    const wetReflectBoost = wetGlaze.mul(0.95).add(0.16).mul(float(1.0).sub(boardGap.mul(0.88)))
    const cabinSpill = trainWindowSpillNode(6.5, 0.62).mul(wetGlaze.mul(0.7).add(0.55)).mul(float(1.0).sub(boardGap.mul(0.6)))
    this.timberDeckMat.emissiveNode = color('#ffb24d')
      .mul(lampReflect.mul(0.36).mul(wetReflectBoost).mul(this.uLampGlow))
      .add(cabinSpill)

    this.roofSnowMat = new THREE.MeshStandardNodeMaterial({
      color: '#edf3f9',
      normalMap: snowPbr.normal ?? pbr?.snowMicro.normal ?? null,
      normalScale: new THREE.Vector2(0.82, 0.82),
      roughnessMap: snowPbr.roughness ?? pbr?.snowMicro.roughness ?? null,
      roughness: 0.74,
      metalness: 0.0
    })
    const slateBase = mix(color('#3b444e'), color('#232b34'), this.uWetness.mul(0.60))
    const snowThaw = smoothstep(float(0.20), float(0.58), this.uSnowCover)
    this.roofSnowMat.colorNode = mix(slateBase, color('#edf3f9'), snowThaw)
    this.roofSnowMat.roughnessNode = mix(mix(float(0.66), float(0.20), this.uWetness.mul(0.85)), float(0.74), snowThaw)

    this.glassCanopyMat = new THREE.MeshStandardNodeMaterial({
      color: '#a8c4da',
      roughness: 0.16,
      metalness: 0.10,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide
    })

    this.ironMat = new THREE.MeshStandardNodeMaterial({
      color: '#242a32',
      normalMap: metalPbr.normal,
      normalScale: new THREE.Vector2(0.52, 0.52),
      roughnessMap: metalPbr.roughness,
      roughness: metalPbr.roughness ? 1.18 : 0.52,
      metalness: 0.80
    })
    this.roadMat = new THREE.MeshStandardNodeMaterial({ color: '#454c54', roughness: 0.92, metalness: 0.02 })
    this.swissRedMat = new THREE.MeshStandardNodeMaterial({ color: '#c81d25', roughness: 0.36, metalness: 0.14 })
    this.sapporoBoardTex = createSapporoDepartureBoardTexture()
    this.sapporoBoardMat = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      map: this.sapporoBoardTex,
      emissive: '#ffffff',
      emissiveMap: this.sapporoBoardTex,
      emissiveIntensity: 0.85,
      roughness: 0.22,
      metalness: 0.08
    })

    this.lampBulbMat = new THREE.MeshStandardNodeMaterial({ color: '#fff3d6', roughness: 0.22, metalness: 0.02 })
    // Calibrated peak emissive avoids blowing out bloom (> 1.12 threshold) into flat white ceiling bars
    this.lampBulbMat.emissiveNode = color('#ffd08a').mul(
      this.uLampGlow
        .mul(1.22)
        .add(0.18)
        .clamp(CANOPY_POOL_LIGHT_CONFIG.lampBulbMinEmissive, CANOPY_POOL_LIGHT_CONFIG.lampBulbMaxEmissive)
    )

    this.lampHaloMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      fog: false
    })
    const haloV = float(1.0).sub(uv().y)
    const haloFalloff = smoothstep(float(0.0), float(0.24), haloV).mul(
      float(1.0).sub(smoothstep(float(0.18), float(1.0), haloV))
    )
    const haloNdotV = abs(normalView.normalize().dot(positionViewDirection.normalize())).clamp(0.0, 1.0)
    const haloEdgeSoft = pow(haloNdotV, float(2.8))
    this.lampHaloMat.colorNode = mix(color('#ffca74'), color('#fff0c8'), float(1.0).sub(haloV))
    // Delicate atmospheric lamp cones with feathered edges so stone/concrete/cedar PBR surfaces & dark pillars read crisply!
    this.lampHaloMat.opacityNode = haloFalloff
      .mul(haloEdgeSoft)
      .mul(this.uLampGlow)
      .mul(CANOPY_POOL_LIGHT_CONFIG.lampHaloOpacity)
      .clamp(0.0, 0.09)

    this.villageWindowMat = new THREE.MeshStandardNodeMaterial({
      color: '#f8dfaa',
      map: pbr?.windowMuntin ?? null,
      roughness: 0.22,
      metalness: 0.04
    })
    this.villageWindowMat.emissiveNode = color('#ffbc5e').mul(this.uWindowGlow.mul(2.4))

    const makeClapboardMat = (hex: string) =>
      new THREE.MeshStandardNodeMaterial({
        color: hex,
        map: oakClapPbr.albedo ?? pbr?.timberClapboard.albedo ?? null,
        normalMap: oakClapPbr.normal ?? pbr?.timberClapboard.normal ?? null,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: oakClapPbr.roughness ?? pbr?.timberClapboard.roughness ?? null,
        roughness: oakClapPbr.roughness ? 1.15 : 0.80,
        metalness: 0.02
      })

    this.chaletPalettes = [
      makeClapboardMat('#8c382c'), // Classic Nordic Falu red
      makeClapboardMat('#be8846'), // Warm Swedish ochre
      makeClapboardMat('#3b5163'), // Fjord slate blue
      makeClapboardMat('#dcd4c5') // Archival cream timber
    ]

    // Regional urban facade palettes (Europe / Americas / East Asia / Silk Road) & insulated Arctic transit panels
    const makeUrbanMat = (hex: string, rough = 0.84) =>
      new THREE.MeshStandardNodeMaterial({
        color: hex,
        map: concretePbr.albedo ?? null,
        normalMap: concretePbr.normal ?? null,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: concretePbr.roughness ?? null,
        roughness: rough,
        metalness: 0.04
      })
    this.urbanRegionalMats = [
      makeUrbanMat('#c9baa3', 0.85), // Europe: warm historic sandstone/limestone
      makeUrbanMat('#8b786c', 0.86), // Americas: brick-slate metropolitan brownstone
      makeUrbanMat('#cfd6dd', 0.78), // East Asia: pale architectural mineral concrete
      makeUrbanMat('#cea97c', 0.88) // Silk Road / Anatolia: sun-warmed ochre plaster
    ]
    this.arcticPanelMat = new THREE.MeshStandardNodeMaterial({
      color: '#46586a',
      map: metalPbr.albedo ?? null,
      normalMap: metalPbr.normal ?? null,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughnessMap: metalPbr.roughness ?? null,
      roughness: 0.54,
      metalness: 0.34
    })
    this.brickFacadeMat = new THREE.MeshStandardNodeMaterial({
      color: '#883e30',
      map: ashlarPbr.albedo ?? null,
      normalMap: ashlarPbr.normal ?? pbr?.ashlarStone.normal ?? null,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: ashlarPbr.roughness ?? null,
      roughness: 0.84,
      metalness: 0.04
    })
    this.cnCanopyWhiteMat = new THREE.MeshStandardNodeMaterial({
      color: '#e5ebf2',
      map: metalPbr.albedo ?? null,
      normalMap: metalPbr.normal ?? null,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: metalPbr.roughness ?? null,
      roughness: 0.42,
      metalness: 0.36
    })
    this.parisSteelMat = new THREE.MeshStandardNodeMaterial({
      color: '#6b7580',
      map: metalPbr.albedo ?? null,
      normalMap: metalPbr.normal ?? null,
      normalScale: new THREE.Vector2(0.48, 0.48),
      roughnessMap: metalPbr.roughness ?? null,
      roughness: 0.46,
      metalness: 0.66
    })

    // Shared pre-warmed PBR materials for Pack v2 sculpted Hero Stations (0 new texture files, metric UVs from metricUv.ts)
    // 1. Vertex-colored sandstone & granite masonry (warm 1871 Swiss sandstone + dressed granite plinths/coping)
    this.heroSandstoneMat = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.02
    })
    const hsUv = metricWallUv(0.24, 0.28)
    const hsTex = webp?.archConcrete.albedo ?? webp?.ashlarStone.albedo ?? null
    const hsGrain = hsTex ? mix(texture(hsTex, hsUv).rgb, color('#ffffff').rgb, float(0.32)) : color('#e8e2d6').rgb
    const hsBase = hsGrain.mul(vertexColor().rgb).mul(color('#f2e6cf').rgb)
    this.heroSandstoneMat.colorNode = mix(hsBase, hsBase.mul(0.68), this.uWetness.mul(0.55))
    this.heroSandstoneMat.roughnessNode = mix(float(0.84), float(0.32), this.uWetness.mul(0.75))

    // 1b. Neutral vertex-colored architectural concrete & pale granite (Tier 2 regional headhouses & platform coping)
    this.heroConcreteMat = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.80,
      metalness: 0.03
    })
    const hcGrain = hsTex ? mix(texture(hsTex, hsUv).rgb, color('#ffffff').rgb, float(0.42)) : color('#e6e8eb').rgb
    const hcBase = hcGrain.mul(vertexColor().rgb).mul(color('#eceff2').rgb)
    const hcPuddles = createPlatformPuddleNodes(this.uWetness, this.uDaylight, 0.80)
    const hcPool = createCanopyPoolEmissiveNode(
      this.uCanopyPoolA,
      this.uCanopyPoolB,
      this.uCanopyPoolWeight,
      this.uLampGlow,
      hcPuddles.puddleMask
    )
    this.heroConcreteMat.colorNode = hcBase.mul(hcPuddles.dampScale)
    this.heroConcreteMat.roughnessNode = hcPuddles.roughnessNode
    this.heroConcreteMat.emissiveNode = hcPuddles.skyReflEmissive.add(hcPool.mul(0.75))

    // 2. Swiss weathered grey-charcoal poured-asphalt platform wearing course with world-anchored rain puddles & canopy light pools
    this.heroAsphaltMat = new THREE.MeshStandardNodeMaterial({
      color: '#5a6068',
      roughness: 0.78,
      metalness: 0.02
    })
    const aspGrain = tslFbm3(metricLocal.xz.mul(26))
    const aspWear = tslFbm3(metricLocal.xz.mul(0.45))
    const aspStain = smoothstep(float(0.52), float(0.74), tslFbm3(metricLocal.xz.mul(0.14)))
    const aspBase = color('#424548')
      .rgb.mul(mix(float(0.72), float(1.28), aspGrain))
      .mul(mix(float(0.92), float(1.08), aspWear))
      .mul(mix(float(1), float(0.88), aspStain))
    const aspPuddles = createPlatformPuddleNodes(this.uWetness, this.uDaylight, 0.78)
    const aspPool = createCanopyPoolEmissiveNode(
      this.uCanopyPoolA,
      this.uCanopyPoolB,
      this.uCanopyPoolWeight,
      this.uLampGlow,
      aspPuddles.puddleMask
    )
    this.heroAsphaltMat.colorNode = aspBase.mul(aspPuddles.dampScale)
    this.heroAsphaltMat.roughnessNode = aspPuddles.roughnessNode
    this.heroAsphaltMat.emissiveNode = trainWindowSpillNode(7.2, 0.44)
      .mul(float(0.46).add(this.uWetness.mul(0.54)).add(aspPuddles.puddleMask.mul(0.28)))
      .add(aspPuddles.skyReflEmissive)
      .add(aspPool)

    // 3. Steep dark Swiss mansard slate & Gleishalle zinc lower haunches
    this.heroSlateMat = new THREE.MeshStandardNodeMaterial({
      color: '#3b434e',
      roughness: 0.66,
      metalness: 0.14
    })
    const hSlateNoise = tslFbm3(metricLocal.xz.mul(0.35))
    const hSlateBase = mix(color('#434d5a'), color('#28313b'), this.uWetness.mul(0.55)).mul(
      mix(float(0.88), float(1.10), hSlateNoise)
    )
    this.heroSlateMat.colorNode = mix(hSlateBase, color('#d6e1ec'), smoothstep(float(0.30), float(0.72), this.uSnowCover).mul(0.34))
    this.heroSlateMat.roughnessNode = mix(float(0.66), float(0.24), this.uWetness.mul(0.82))

    // 4. Crisp SBB white tactile safety strip & buffer beam stripes
    this.heroTactileMat = new THREE.MeshStandardNodeMaterial({
      color: '#eef0eb',
      roughness: 0.66,
      metalness: 0.0
    })
    this.heroTactileMat.emissiveNode = trainWindowSpillNode(6.5, 0.35)

    // 5. Architectural station window glazing: dark reflective glass in daylight, warm backlit amber at dusk & night!
    this.heroWindowMat = new THREE.MeshStandardNodeMaterial({
      color: '#2b3846',
      roughness: 0.16,
      metalness: 0.14
    })
    const nightWindowFactor = smoothstep(float(0.62), float(1.18), this.uWindowGlow)
    this.heroWindowMat.colorNode = mix(color('#2a3745'), color('#f5d89e'), nightWindowFactor.mul(0.85))
    this.heroWindowMat.emissiveNode = color('#ffb854').mul(nightWindowFactor.mul(2.15))

    // 6. Cast-iron Gleishalle trusses, columns, canopies & SBB benches (UV-free procedural metallic PBR)
    this.heroIronMat = new THREE.MeshStandardNodeMaterial({
      color: '#2d343d',
      roughness: 0.46,
      metalness: 0.72
    })

    // 7. Brushed silver-grey structural steel for modern Tier 2 wave-arch canopies, mullions & kiosks (UV-free PBR)
    this.heroSteelMat = new THREE.MeshStandardNodeMaterial({
      color: '#b6c0ca',
      roughness: 0.34,
      metalness: 0.62
    })

    // 8. Painted plate steel of riveted train sheds; vertex colours carry the paint
    this.heroPaintedSteelMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 })

    // 9. Milky ribbed roof glazing: daylight comes through it, glazing bars every 0.9 m
    this.heroRibbedGlassMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.42, metalness: 0.02 })
    const barPhase = abs(fract(metricLocal.z.div(0.9)).sub(0.5))
    const paneTone = mix(color('#59605f'), color('#c3cac6'), smoothstep(float(0.03), float(0.07), barPhase))
    this.heroRibbedGlassMat.colorNode = paneTone
    this.heroRibbedGlassMat.emissiveNode = paneTone.mul(this.uDaylight).mul(0.75)

    // Regional wool-coat palettes for the 4-instance animated station traveler pool (pre-warmed at boot!)
    // vertexColors: true lets coat vertices stay white (full coat color) while hat/boots/luggage bake charcoal -> 1 draw call per traveler!
    this.travelerCoatMats = [
      '#223449', // Nordic navy wool
      '#7a2f2c', // Alpine burgundy overcoat
      '#a88356', // Camel trench coat
      '#2c4a3e', // Highland pine parka
      '#464b54', // Charcoal wool pea coat
      '#8f5b3a' // Warm sienna winter coat
    ].map(
      (hex) =>
        new THREE.MeshStandardNodeMaterial({
          color: hex,
          vertexColors: true,
          roughness: 0.88,
          metalness: 0.02
        })
    )

    this.smokeMat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    })
    const smUv = uv()
    const sway = sin(smUv.y.mul(5.5).sub(this.uTime.mul(1.3))).mul(0.22).mul(smUv.y)
    const puffNoise = tslFbm3(vec2(smUv.x.mul(3.4).add(sway), smUv.y.mul(2.8).sub(this.uTime.mul(0.32))))
    const cx = smUv.x.sub(0.5).add(sway).abs().div(smUv.y.mul(0.55).add(0.45))
    const fx = float(1.0).sub(smoothstep(float(0.05), float(0.48), cx))
    const fy = smoothstep(float(0.0), float(0.16), smUv.y).mul(
      float(1.0).sub(smoothstep(float(0.22), float(1.0), smUv.y))
    )
    this.smokeMat.colorNode = mix(color('#e4eaf2'), color('#f5e8d6'), float(1.0).sub(smUv.y).mul(0.35))
    this.smokeMat.opacityNode = fx.mul(fy).mul(puffNoise.mul(0.55).add(0.45)).mul(0.42)

    const clockInit = createStationClockTexture(10.17)
    this.clockTex = clockInit?.tex ?? null
    this.clockCtx = clockInit?.ctx ?? null
    this.clockSize = clockInit?.size ?? 256
    this.clockMat = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      roughness: 0.42,
      metalness: 0.02
    })
    if (this.clockTex) {
      const cTex = texture(this.clockTex, uv())
      // Multiply backlit glow BY the dial texture so jet-black hands & ticks NEVER wash out at dusk/night!
      this.clockMat.colorNode = cTex.rgb
      this.clockMat.emissiveNode = cTex.rgb.mul(color('#fff2d6')).mul(this.uLampGlow.mul(0.48).add(0.18))
    }

    // Permanent 4-instance animated traveler pool (zero per-station geometry allocation, subtle idle breathing & head sway!)
    this.travelerPoolGroup.name = 'AnimatedTravelerPool'
    const poolKeys: ModelKey[] = ['passenger-a', 'passenger-b', 'passenger-c', 'passenger-a']
    for (let ti = 0; ti < poolKeys.length; ti++) {
      const slotGroup = new THREE.Group()
      slotGroup.name = `PooledTraveler_${ti}`
      slotGroup.visible = false
      const coatMeshes: THREE.Mesh[] = []
      const key = poolKeys[ti]
      if (this.assets && this.assets.hasModel(key)) {
        const p = this.assets.cloneModel(key, { cloneMaterials: false })
        this.bindStationGlb(p, { castShadow: false })
        const slotMat = this.travelerCoatMats[ti % this.travelerCoatMats.length]
        p.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || !obj.geometry) return
          const src = Array.isArray(obj.material) ? obj.material[0] : obj.material
          const mk = (src?.name || '').toLowerCase().replace(/\.\d+$/, '')
          const isCoat = mk.startsWith('coat_')
          const posAttr = obj.geometry.getAttribute('position')
          if (posAttr) {
            const geomCopy = obj.geometry.clone()
            const cols = new Float32Array(posAttr.count * 3)
            const r = isCoat ? 1.0 : 0.16
            const g = isCoat ? 1.0 : 0.17
            const b = isCoat ? 1.0 : 0.20
            for (let vi = 0; vi < posAttr.count; vi++) {
              cols[vi * 3] = r
              cols[vi * 3 + 1] = g
              cols[vi * 3 + 2] = b
            }
            geomCopy.setAttribute('color', new THREE.BufferAttribute(cols, 3))
            obj.geometry = geomCopy
            obj.userData.sharedAssetGeom = false
          }
          // Unify coat & detail meshes onto 1 single material so mergeStaticMeshesByMaterial collapses each traveler to 1 draw call!
          obj.material = slotMat
        })
        mergeStaticMeshesByMaterial(p)
        // Collect single merged traveler mesh reference after mergeStaticMeshesByMaterial
        coatMeshes.length = 0
        p.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = false
            obj.receiveShadow = true
            coatMeshes.push(obj)
          }
        })
        slotGroup.add(p)
      }
      this.travelerPoolGroup.add(slotGroup)
      this.travelerPool.push({
        group: slotGroup,
        coatMeshes,
        phaseOffset: ti * 1.73 + 0.4
      })
    }
    this.group.add(this.travelerPoolGroup)

    // Permanent fixed pool of 2 calibrated canopy PointLights mounted directly on `this.group` (always visible = true):
    // Prevents WebGPU LightsNode shader recompilations while keeping dusk/night platform pools focused beneath luminaires!
    for (let i = 0; i < 2; i++) {
      const pt = new THREE.PointLight(
        CANOPY_POOL_LIGHT_CONFIG.colorHex,
        0,
        CANOPY_POOL_LIGHT_CONFIG.distanceM,
        CANOPY_POOL_LIGHT_CONFIG.decay
      )
      pt.position.set(0, -100, 0)
      this.group.add(pt)
      this.canopyLightPool.push(pt)
    }
  }

  public getDeferredWarmupMaterials(): THREE.Material[] {
    return [
      this.stoneMat,
      this.safetyYellowMat,
      this.timberDarkMat,
      this.cedarSlatMat,
      this.limestoneMat,
      this.concreteArchMat,
      this.brushedSteelMat,
      this.timberDeckMat,
      this.roofSnowMat,
      this.glassCanopyMat,
      this.ironMat,
      this.roadMat,
      this.swissRedMat,
      this.sapporoBoardMat,
      this.lampBulbMat,
      this.lampHaloMat,
      this.villageWindowMat,
      this.smokeMat,
      this.clockMat,
      this.arcticPanelMat,
      this.brickFacadeMat,
      this.cnCanopyWhiteMat,
      this.parisSteelMat,
      this.heroSandstoneMat,
      this.heroConcreteMat,
      this.heroAsphaltMat,
      this.heroSlateMat,
      this.heroTactileMat,
      this.heroWindowMat,
      this.heroIronMat,
      this.heroSteelMat,
      this.heroPaintedSteelMat,
      this.heroRibbedGlassMat,
      ...this.chaletPalettes,
      ...this.urbanRegionalMats,
      ...this.travelerCoatMats,
      ...this.getAllParkedLiveryMaterials()
    ]
  }

  private getParkedLiveryMaterials(spec: TrainModelSpec): PassingLiveryMaterials {
    let mats = this.parkedLiveryMats.get(spec.id)
    if (!mats) {
      mats = createParkedLiveryMaterials(spec, this.trainPalette)
      this.parkedLiveryMats.set(spec.id, mats)
    }
    return mats
  }

  private getAllParkedLiveryMaterials(): THREE.Material[] {
    const out: THREE.Material[] = []
    for (const m of this.parkedLiveryMats.values()) {
      out.push(m.body, m.accent, m.dark, m.headlamp, m.windows)
    }
    return out
  }

  private attachParkedTrainAsync(
    stationGroup: THREE.Group,
    trackLocalX: number,
    spec: ParkedTrainModelSpec,
    liveryMats: PassingLiveryMaterials
  ): void {
    const assets = this.assets
    if (!assets) return
    const keys = PASSING_SHAPE_MODELS[spec.passingShape]
    void Promise.all([assets.loadModel(keys.loco), assets.loadModel(keys.coach)])
      .then(() => {
        if (this.disposed || stationGroup.userData.disposed) return
        const parked = buildParkedNeighborTrain(trackLocalX, spec, assets, liveryMats)
        if (!parked) return
        parked.group.visible = !this.trainsInYard.has(stationGroup.userData.stationId)
        stationGroup.add(parked.group)
        if (this.asyncCompile && !stationGroup.userData.skipPrecompile) {
          void this.asyncCompile(parked.group, true).catch(() => undefined)
        }
      })
      .catch(() => undefined)
  }

  /** A station whose mapped yard holds trains needs no generic neighbour train. */
  private syncNeighborTrain(stationId: string): void {
    for (const st of this.group.children) {
      if (st.userData.stationId !== stationId) continue
      for (const o of st.children) if (o.userData.parkedShape) o.visible = !this.trainsInYard.has(stationId)
    }
  }

  /** Standing trains on the mapped yard tracks around a kit station (yardTrains.ts). */
  public bindYardTrains(stationId: string, cars: readonly YardTrainCar[], group: THREE.Group): () => void {
    const assets = this.assets
    const st = GLOBAL_STATIONS[getStationIndexById(stationId) - 1]
    if (!assets || !st || typeof assets.loadModel !== 'function') return () => undefined
    this.trainsInYard.add(stationId)
    this.syncNeighborTrain(stationId)
    const model = resolveYardTrainModel(st.country, st.continentBand)
    let trains: THREE.Group | null = null
    let released = false
    void Promise.all([assets.loadModel(model.loco), assets.loadModel(model.coach)])
      .then(async () => {
        if (released || this.disposed) return
        const up = new THREE.Vector3(0, 1, 0)
        const built = buildParkedCars(
          cars.map((c) => ({ matrix: new THREE.Matrix4().makeRotationAxis(up, c.yaw).setPosition(c.x, c.y, c.z), power: c.power })),
          model,
          assets,
          this.getParkedLiveryMaterials(model.spec)
        )
        if (!built) return
        trains = built.group
        trains.name = `YardTrains_${stationId}`
        if (this.asyncCompile) await this.asyncCompile(trains, true).catch(() => undefined)
        if (released || this.disposed) disposeParkedCars(trains)
        else group.add(trains)
      })
      .catch(() => undefined)
    return () => {
      released = true
      this.trainsInYard.delete(stationId)
      this.syncNeighborTrain(stationId)
      if (!trains?.parent) return
      trains.removeFromParent()
      disposeParkedCars(trains)
    }
  }

  public applyOriginShift(delta: THREE.Vector3): void {
    for (const st of this.stations.values()) {
      st.group.position.sub(delta)
      st.worldAnchor.sub(delta)
    }
    if (this.pendingBuild) {
      this.pendingBuild.group.position.sub(delta)
      this.pendingBuild.worldAnchor.sub(delta)
    }
    for (let i = 0; i < this.canopyLightPool.length; i++) {
      this.canopyLightPool[i].position.sub(delta)
    }
    for (let i = 0; i < this.travelerPool.length; i++) {
      this.travelerPool[i].group.position.sub(delta)
    }
  }

  public rebuildAround(trainS: number): void {
    this.cancelPendingBuild()
    for (const st of this.stations.values()) {
      this.group.remove(st.group)
      this.disposeStation(st)
    }
    this.stations.clear()
    this.ensureStationsNear(trainS, false)
  }

  public update(
    trainS: number,
    elapsed: number,
    daylightFactor: number,
    activePhase: StationPhase,
    activeStationIndex: number,
    wetness = 0.08,
    snowCover = 0.6,
    localSolarTime = 10.17
  ): void {
    this.uTime.value = elapsed
    this.uDaylight.value = daylightFactor
    this.uWetness.value = wetness
    this.uSnowCover.value = snowCover
    this.lastLocalSolarTime = localSolarTime

    // Redraw the 256px Swiss station clock canvas at most once per in-game minute (zero per-frame upload cost!)
    if (this.clockCtx && this.clockTex) {
      const minuteKey = Math.floor((((localSolarTime % 24) + 24) % 24) * 60)
      if (minuteKey !== this.lastClockMinuteKey) {
        this.lastClockMinuteKey = minuteKey
        drawStationClockDial(this.clockCtx, this.clockSize, localSolarTime)
        this.clockTex.needsUpdate = true
      }
    }

    const duskStrength = THREE.MathUtils.clamp((0.88 - daylightFactor) / 0.72, 0.25, 1.0)
    this.uLampGlow.value = THREE.MathUtils.lerp(0.52, 1.48, duskStrength)
    this.uWindowGlow.value = stationWindowGlow(daylightFactor)

    this.ensureStationsNear(trainS, true)

    let nearestLitStation: BuiltStation | null = null
    let nearestLitDist = Number.POSITIVE_INFINITY

    for (const st of this.stations.values()) {
      const isTarget = st.descriptor.index === activeStationIndex
      const isDwelling = isTarget && activePhase === 'dwelling'
      const isApproaching = isTarget && (activePhase === 'approaching' || activePhase === 'braking')
      const isClear = !isDwelling && !isApproaching

      st.signalGreen.emissive.set(isClear ? '#2ae87c' : '#061a0e')
      st.signalGreen.emissiveIntensity = isClear ? 3.2 : 0.1
      st.signalAmber.emissive.set(isApproaching ? '#ffae2b' : '#1a1104')
      st.signalAmber.emissiveIntensity = isApproaching ? 3.4 : 0.1
      st.signalRed.emissive.set(isDwelling ? '#ff3a2d' : '#1a0605')
      st.signalRed.emissiveIntensity = isDwelling ? 3.4 : 0.1
      if (st.signMat) {
        st.signMat.emissiveIntensity = this.uLampGlow.value * 0.36
      }
      if (st.pidBoard) {
        st.pidBoard.screenMat.emissiveIntensity = Math.min(
          CANOPY_POOL_LIGHT_CONFIG.pidMaxEmissiveIntensity,
          this.uLampGlow.value * 0.42 + 0.14
        )
      }

      const distToTrain = Math.abs(st.descriptor.stopS - trainS)
      // Keep stations visible out to 2,000m (aligned with 3.1+ km full-frame railway render distance!)
      st.group.visible = distToTrain < 2000
      if (!st.group.visible) continue
      if (distToTrain < 340 && distToTrain < nearestLitDist) {
        nearestLitDist = distToTrain
        nearestLitStation = st
      }
      // Strict shadow-caster distance culling: disable distant station shadows beyond 240m!
      const allowShadows = distToTrain < 240
      for (let si = 0; si < st.shadowCasters.length; si++) {
        st.shadowCasters[si].castShadow = allowShadows
      }
    }

    // Position the permanent canopy PointLight pool & 4-instance animated traveler pool at the nearest active station!
    if (nearestLitStation) {
      const heroOv = this.heroOverrides.get(nearestLitStation.descriptor.stationId)
      if (heroOv?.signMat) {
        heroOv.signMat.emissiveIntensity = this.uLampGlow.value * 0.40
      }
      if (heroOv?.pidBoard) {
        heroOv.pidBoard.screenMat.emissiveIntensity = Math.min(
          CANOPY_POOL_LIGHT_CONFIG.pidMaxEmissiveIntensity,
          this.uLampGlow.value * 0.42 + 0.14
        )
      }
      const activeLight = THREE.MathUtils.lerp(
        CANOPY_POOL_LIGHT_CONFIG.dayIntensity,
        CANOPY_POOL_LIGHT_CONFIG.nightIntensity,
        duskStrength
      )
      const locs = heroOv && heroOv.canopyLights.length > 0 ? heroOv.canopyLights : nearestLitStation.canopyLightLocalPositions
      if (locs.length > 0) {
        this.uCanopyPoolA.value.copy(locs[0])
        this.uCanopyPoolB.value.copy(locs[1] ?? locs[0])
        this.uCanopyPoolWeight.value = 1.0
      } else {
        this.uCanopyPoolWeight.value = 0.0
      }
      for (let i = 0; i < this.canopyLightPool.length; i++) {
        const pt = this.canopyLightPool[i]
        if (i < locs.length) {
          this.tmpLightPos
            .copy(locs[i])
            .applyQuaternion(nearestLitStation.basisQuat)
            .add(nearestLitStation.worldAnchor)
          pt.position.copy(this.tmpLightPos)
          pt.intensity = activeLight
        } else {
          pt.intensity = 0
        }
      }

      const stIdx = nearestLitStation.descriptor.index
      const desiredTravelers =
        heroOv && heroOv.travelers.length > 0
          ? heroOv.travelers
          : computeStationTravelerLayout(stIdx, nearestLitStation.descriptor.platformSide)
      if (this.lastTravelerStationIdx !== stIdx || this.lastTravelerLayout !== desiredTravelers) {
        this.lastTravelerStationIdx = stIdx
        this.lastTravelerLayout = desiredTravelers
        for (let ti = 0; ti < this.travelerPool.length; ti++) {
          const slot = this.travelerPool[ti]
          const spec = this.lastTravelerLayout[ti]
          if (!spec) continue
          const coatMat = this.travelerCoatMats[spec.coatPaletteIdx % this.travelerCoatMats.length]
          for (let ci = 0; ci < slot.coatMeshes.length; ci++) {
            slot.coatMeshes[ci].material = coatMat
          }
        }
      }
      for (let ti = 0; ti < this.travelerPool.length; ti++) {
        const slot = this.travelerPool[ti]
        const spec = this.lastTravelerLayout[ti]
        if (!spec) {
          slot.group.visible = false
          continue
        }
        slot.group.visible = true
        this.tmpTravPos
          .set(spec.localX, PLATFORM_TOP_Y, spec.localZ)
          .applyQuaternion(nearestLitStation.basisQuat)
          .add(nearestLitStation.worldAnchor)
        slot.group.position.copy(this.tmpTravPos)
        // Subtle idle breathing & curious head-turn posture sway
        const breathe = 1.0 + Math.sin(elapsed * 2.1 + slot.phaseOffset) * 0.008
        const swayYaw = Math.sin(elapsed * 0.65 + slot.phaseOffset) * 0.11
        slot.group.scale.set(1.0, breathe, 1.0)
        this.tmpTravYawQuat.setFromAxisAngle(this.yAxis, spec.baseYaw + swayYaw)
        this.tmpTravQuat.copy(nearestLitStation.basisQuat).multiply(this.tmpTravYawQuat)
        slot.group.quaternion.copy(this.tmpTravQuat)
      }
    } else {
      this.uCanopyPoolWeight.value = 0.0
      for (let i = 0; i < this.canopyLightPool.length; i++) {
        this.canopyLightPool[i].intensity = 0
      }
      for (let ti = 0; ti < this.travelerPool.length; ti++) {
        this.travelerPool[ti].group.visible = false
      }
    }
  }

  /** True when no station is mid-build and every queued station precompile has finished. */
  public isSettled(): boolean {
    return this.pendingBuild === null && this.precompilesPending === 0
  }

  public setAsyncCompiler(fn: ((obj: THREE.Object3D, distinct?: boolean) => Promise<void>) | null): void {
    this.asyncCompile = fn
  }

  /** One mesh per draw kind, in one compile that yields between items (one mesh per frame queued them serially). */
  private precompileStation(st: BuiltStation): void {
    const compile = this.asyncCompile
    if (!compile) return
    this.precompilesPending++
    new Promise<void>((r) => requestAnimationFrame(() => r()))
      .then(() => (st.group.userData.skipPrecompile ? undefined : compile(st.group, true)))
      .catch(() => undefined)
      .then(() => {
        this.precompilesPending--
      })
  }

  private cancelPendingBuild(): void {
    if (!this.pendingBuild) return
    const job = this.pendingBuild
    this.pendingBuild = null
    job.chaletSmokeGeom.dispose()
    this.disposeStation({
      descriptor: job.desc,
      group: job.group,
      signalGreen: job.signalGreen,
      signalAmber: job.signalAmber,
      signalRed: job.signalRed,
      signMat: job.signMat,
      signTexture: job.signTexture,
      pidBoard: job.pidBoard,
      canopyLightLocalPositions: job.canopyLightLocalPositions,
      shadowCasters: [],
      worldAnchor: job.worldAnchor,
      basisQuat: job.basisQuat
    })
  }

  private ensureStationsNear(trainS: number, incremental: boolean): void {
    const nearestIdx = getNearestStationAtDistance(trainS).stationIndex1Based
    const keepIndices = new Set<number>()
    for (let idx = Math.max(1, nearestIdx - 1); idx <= nearestIdx + 1; idx++) {
      const desc = getStationDescriptor(idx)
      const portland = this.spline.portland
      if (portland && (portland.leg === 'north' || desc.stationId !== 'boston-south')) continue
      if (Math.abs(desc.stopS - trainS) <= 2200) {
        keepIndices.add(idx)
      }
    }

    let changed = false
    for (const [idx, st] of this.stations.entries()) {
      if (!keepIndices.has(idx)) {
        this.group.remove(st.group)
        this.disposeStation(st)
        this.stations.delete(idx)
        changed = true
      }
    }

    if (this.pendingBuild && (!keepIndices.has(this.pendingBuild.index) || this.stations.has(this.pendingBuild.index))) {
      this.cancelPendingBuild()
    }

    if (!incremental) {
      this.cancelPendingBuild()
      for (const idx of keepIndices) {
        if (!this.stations.has(idx)) {
          const built = this.buildStation(getStationDescriptor(idx))
          this.stations.set(idx, built)
          this.group.add(built.group)
          changed = true
        }
      }
    } else {
      // Time-slice station builds across 6 incremental frames (~1ms/frame) well before 2,000m visibility!
      if (!this.pendingBuild) {
        for (const idx of keepIndices) {
          if (!this.stations.has(idx)) {
            this.pendingBuild = this.beginStationBuild(getStationDescriptor(idx))
            break
          }
        }
      }
      if (this.pendingBuild) {
        const completed = this.stepStationBuild(this.pendingBuild)
        if (completed) {
          const idx = this.pendingBuild.index
          this.pendingBuild = null
          // Keep hidden until within 2000m visibility window
          completed.group.visible = Math.abs(completed.descriptor.stopS - trainS) < 2000
          this.stations.set(idx, completed)
          this.group.add(completed.group)
          this.precompileStation(completed)
          changed = true
        }
      }
    }

    if (changed) {
      this.onStationsChanged?.()
    }
  }

  /**
   * Binds a Pack v2 sculpted `hero-station.glb` onto StationManager's pre-warmed shared PBR materials,
   * live ticking clock & operator signboard CanvasTextures, and extracts `socket_canopy_light_*` and
   * `socket_traveler_*` Empties to drive the permanent 2-PointLight and 4-traveler pools.
   * Returns a cleanup callback invoked when `StationSurroundings` evicts the station pack.
   */
  public bindHeroStationGlb(stationId: string, heroRoot: THREE.Object3D): () => void {
    const idx1 = stationId.startsWith('r2-') ? -1 : getStationIndexById(stationId)
    const desc = idx1 >= 1 ? getStationDescriptor(idx1) : null
    const curveBend = desc
      ? bendHeroStationAlongSpline(stationId, heroRoot, this.spline, desc.stopS, desc.index)
      : null
    const signTex = !desc ? null : desc.stationId === 'zurich-hb' ? createZurichSignAtlas(desc) : createStationSignTexture(desc)
    if (signTex) {
      signTex.flipY = false // glTF planar UVs expect flipY=false so SBB signs read right-side up!
      signTex.needsUpdate = true
    }
    const signMat = signTex
      ? new THREE.MeshStandardNodeMaterial({
          color: '#ffffff',
          map: signTex,
          emissive: '#ffffff',
          emissiveMap: signTex,
          emissiveIntensity: this.uLampGlow.value * 0.44 + 0.16,
          roughness: 0.24,
          metalness: 0.12
        })
      : null

    const canopyLights: THREE.Vector3[] = []
    const travelers: { localX: number; localZ: number; baseYaw: number; coatPaletteIdx: number }[] = []
    const avoidSockets: PidAvoidSocket[] = []
    const overheadMeshes: THREE.Mesh[] = []
    const euler = new THREE.Euler()

    heroRoot.updateMatrixWorld(true)
    heroRoot.traverse((obj) => {
      const name = obj.name || ''
      if (/^socket_canopy_light_/i.test(name)) {
        canopyLights.push(obj.position.clone())
      } else if (/^socket_(sign|clock|departure_board)_/i.test(name)) {
        avoidSockets.push({ x: obj.position.x, y: obj.position.y, z: obj.position.z })
      } else if (/^socket_traveler_/i.test(name)) {
        euler.setFromQuaternion(obj.quaternion, 'YXZ')
        const idx = travelers.length
        travelers.push({
          localX: obj.position.x,
          localZ: obj.position.z,
          baseYaw: euler.y,
          coatPaletteIdx: ((idx1 || 1) + idx * 2) % 6
        })
      }
      if (!(obj instanceof THREE.Mesh)) return
      const origMat = obj.material
      const src = Array.isArray(origMat) ? origMat[0] : origMat
      const key = (src?.name || '').toLowerCase().replace(/\.\d+$/, '')
      let bound: THREE.Material | null = null
      if (key === 'sandstone_warm') bound = this.heroSandstoneMat
      else if (key === 'stone_ashlar' || key === 'paving_granite') bound = this.stoneMat
      else if (key === 'limestone_warm') bound = this.limestoneMat
      else if (key === 'concrete_arch') bound = this.heroConcreteMat
      else if (key === 'asphalt_platform') bound = this.heroAsphaltMat
      else if (key === 'roof_slate' || key === 'roof_zinc') bound = this.heroSlateMat
      else if (key === 'iron_dark') bound = this.heroIronMat
      else if (key === 'steel_brushed') bound = this.heroSteelMat
      else if (key === 'steel_painted') bound = this.heroPaintedSteelMat
      else if (key === 'glass_ribbed') bound = this.heroRibbedGlassMat
      else if (key === 'glass_canopy') bound = this.glassCanopyMat
      else if (key === 'window_glow') bound = this.heroWindowMat
      else if (key === 'lamp_glow') bound = this.lampBulbMat
      else if (key === 'safety_tactile') bound = this.heroTactileMat
      else if (key === 'swiss_red') bound = this.swissRedMat
      else if (key === 'clock_face') bound = this.clockMat
      else if (key === 'sign_board' || key === 'departure_board') bound = signMat ?? this.ironMat

      if (bound) {
        obj.material = bound
        if (Array.isArray(origMat)) origMat.forEach((m) => m.dispose())
        else origMat?.dispose()
      }
      obj.castShadow = false
      obj.receiveShadow =
        bound !== this.glassCanopyMat &&
        bound !== this.heroRibbedGlassMat &&
        bound !== this.villageWindowMat &&
        bound !== this.heroWindowMat &&
        bound !== this.lampBulbMat
      if (
        bound === this.heroIronMat ||
        bound === this.heroSteelMat ||
        bound === this.heroPaintedSteelMat ||
        bound === this.heroConcreteMat ||
        bound === this.heroSlateMat ||
        bound === this.heroSandstoneMat
      ) {
        overheadMeshes.push(obj)
      }
    })

    // Mount a crisp, country-authentic double-sided hanging departure PID board inside the dwell window view!
    let pidBoard: BuiltPlatformPid | null = null
    if (desc) {
      const fold = terminusFoldForStop(desc.index, desc.stopS)
      const terminusEndZ = fold?.mode === 'terminus' ? fold.foldS - desc.stopS - 1.5 : undefined
      const sideSign = desc.platformSide
      const playerLight =
        canopyLights.find((p) => Math.sign(p.x) === sideSign) ?? canopyLights[0] ?? null
      const anchorZ = playerLight && Math.abs(playerLight.z) > 120 ? playerLight.z + 10.0 : 0.0
      const pidPlacement = computePlatformPidPlacement({
        sideSign,
        canopyRefX: playerLight?.x ?? null,
        canopyRefY: playerLight?.y ?? null,
        anchorZ,
        terminusEndZ,
        avoidSockets
      })
      let pidYaw = 0
      if (curveBend?.applied && curveBend.profile) {
        const origZ = pidPlacement.z
        const bentPid = curveBend.profile.bendPoint(pidPlacement.x, pidPlacement.y, pidPlacement.z, 1.0)
        pidPlacement.x = bentPid.x
        pidPlacement.y = bentPid.y
        pidPlacement.z = bentPid.z
        pidYaw = curveBend.profile.sample(origZ).yaw
      }
      // Raycast straight up against hero canopy/shed structure so twin hanger rods terminate flush at the soffit!
      if (overheadMeshes.length > 0) {
        const rayOrigin = new THREE.Vector3(pidPlacement.x, pidPlacement.y + 0.31, pidPlacement.z)
        const rayDir = new THREE.Vector3(0, 1, 0)
        const raycaster = new THREE.Raycaster(rayOrigin, rayDir, 0.25, 6.8)
        const hits = raycaster.intersectObjects(overheadMeshes, false)
        if (hits.length > 0) {
          pidPlacement.rodTopY = Math.max(pidPlacement.y + 0.65, Math.min(9.8, hits[0].point.y + 0.04))
        }
      }
      const initEmissive = Math.min(
        CANOPY_POOL_LIGHT_CONFIG.pidMaxEmissiveIntensity,
        this.uLampGlow.value * 0.42 + 0.14
      )
      pidBoard = buildHangingPlatformPidBoard(
        desc, pidPlacement, this.heroIronMat, this.lastLocalSolarTime, initEmissive, this.spline.bostonDeparture
      )
      if (Math.abs(pidYaw) > 1e-6) {
        pidBoard.group.rotation.y = pidYaw
      }
      const pidParent = heroRoot.getObjectByName('hero_detail') ?? heroRoot
      pidParent.add(pidBoard.group)
      pidBoard.group.updateMatrix()
    }

    if (canopyLights.length > 0 || travelers.length > 0 || signMat || pidBoard) {
      this.heroOverrides.set(stationId, {
        canopyLights: canopyLights.slice(0, 2),
        travelers: travelers.slice(0, 4),
        signMat,
        pidBoard
      })
      this.lastTravelerStationIdx = -1
    }

    return () => {
      const cur = this.heroOverrides.get(stationId)
      if (cur?.signMat === signMat && cur?.pidBoard === pidBoard) {
        this.heroOverrides.delete(stationId)
        this.lastTravelerStationIdx = -1
      }
      pidBoard?.dispose()
      signMat?.dispose()
      signTex?.dispose()
    }
  }

  private bindStationGlb(
    glb: THREE.Object3D,
    options: {
      wallMat?: THREE.MeshStandardNodeMaterial
      roofMat?: THREE.MeshStandardNodeMaterial
      hideSnow?: boolean
      castShadow?: boolean
    }
  ): void {
    const cast = options.castShadow ?? true
    glb.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      obj.userData.sharedAssetGeom = true
      obj.castShadow = cast
      obj.userData.baseCastShadow = cast
      obj.receiveShadow = true
      const src = Array.isArray(obj.material) ? obj.material[0] : obj.material
      if (!src) return
      const key = (src.name || '').toLowerCase().replace(/\.\d+$/, '')

      if (key === 'wall_primary' && options.wallMat) {
        obj.material = options.wallMat
      } else if (key === 'stone_ashlar' || key === 'stone_dark') {
        obj.material = this.stoneMat
      } else if (key === 'limestone_warm' || key === 'wall_cream') {
        obj.material = this.limestoneMat
      } else if (key === 'concrete_arch') {
        obj.material = this.concreteArchMat
      } else if (key === 'cedar_warm' || key === 'timber_warm') {
        obj.material = this.cedarSlatMat
      } else if (key === 'timber_dark') {
        obj.material = this.timberDarkMat
      } else if (key === 'steel_brushed' || key === 'steel_painted') {
        obj.material = this.brushedSteelMat
        obj.castShadow = false
        obj.userData.baseCastShadow = false
      } else if (key === 'roof_steel') {
        obj.material = options.roofMat ?? this.heroSlateMat
        obj.castShadow = false
        obj.userData.baseCastShadow = false
      } else if (key === 'iron_dark') {
        obj.material = this.ironMat
        obj.castShadow = false
        obj.userData.baseCastShadow = false
      } else if (key === 'roof_snow') {
        obj.visible = !options.hideSnow
        obj.material = this.roofSnowMat
        obj.castShadow = false
        obj.userData.baseCastShadow = false
      } else if (key === 'window_glow') {
        obj.material = this.villageWindowMat
        obj.castShadow = false
        obj.userData.baseCastShadow = false
      } else if (key === 'lamp_glow') {
        obj.material = this.lampBulbMat
        obj.castShadow = false
        obj.userData.baseCastShadow = false
      } else if (key === 'clock_face') {
        obj.material = this.clockMat
        obj.castShadow = false
        obj.userData.baseCastShadow = false
      } else if (key === 'glass_canopy') {
        obj.material = this.glassCanopyMat
        obj.castShadow = false
        obj.userData.baseCastShadow = false
      } else if (
        key.includes('trim') ||
        key.includes('brass') ||
        key.includes('metal') ||
        key.includes('leather') ||
        key.includes('scarf') ||
        key.includes('hat')
      ) {
        obj.castShadow = false
        obj.userData.baseCastShadow = false
      }
    })
  }

  private buildStation(desc: StationDescriptor): BuiltStation {
    const job = this.beginStationBuild(desc)
    let result: BuiltStation | null = null
    while (!result) {
      result = this.stepStationBuild(job)
    }
    return result
  }

  private beginStationBuild(desc: StationDescriptor): PendingStationBuild {
    const smp = this.spline.sampleLocal(desc.stopS)
    const group = new THREE.Group()
    group.name = `Station_${desc.index}_${desc.name.replace(/\s+/g, '')}`
    group.userData.stationId = desc.stationId

    const up = new THREE.Vector3(0, 1, 0)
    const fwdFlat = new THREE.Vector3(smp.tangent.x, 0, smp.tangent.z).normalize()
    const leftFlat = new THREE.Vector3().crossVectors(up, fwdFlat).normalize()
    const basis = new THREE.Matrix4().makeBasis(leftFlat, up, fwdFlat)
    group.position.copy(smp.pos)
    group.quaternion.setFromRotationMatrix(basis)

    const isSnowy = desc.snowCover > 0.45
    const sideSign: 1 | -1 = desc.platformSide
    const flipYaw = sideSign > 0 ? Math.PI : 0
    const innerEdgeX = sideSign * PLATFORM_INNER_EDGE_ABS_X
    const canopyColX = innerEdgeX + sideSign * 2.95

    const staticRoot = new THREE.Group()
    staticRoot.name = 'StationStaticMerged'
    group.add(staticRoot)

    const smokeGroup = new THREE.Group()
    smokeGroup.name = 'StationChimneySmoke'
    group.add(smokeGroup)

    const styleModels =
      desc.settlementScale === 'arctic-hub'
        ? { house: 'station-arctic-modern' as ModelKey, canopy: 'canopy-arctic-modern' as ModelKey }
        : (STATION_STYLE_MODELS[desc.stationStyle] ?? STATION_STYLE_MODELS['alpine-halt'])
    const canopyKey: ModelKey =
      this.assets && this.assets.hasModel(styleModels.canopy) ? styleModels.canopy : 'station-canopy-bay'
    const houseKey: ModelKey =
      this.assets && this.assets.hasModel(styleModels.house) ? styleModels.house : 'station-house'

    const signalGreen = new THREE.MeshStandardNodeMaterial({ color: '#1b5932', emissive: '#2ae87c', emissiveIntensity: 3.0 })
    const signalAmber = new THREE.MeshStandardNodeMaterial({ color: '#593d12', emissive: '#ffae2b', emissiveIntensity: 0.1 })
    const signalRed = new THREE.MeshStandardNodeMaterial({ color: '#591614', emissive: '#ff3a2d', emissiveIntensity: 0.1 })
    signalGreen.userData.chunkOwned = true
    signalAmber.userData.chunkOwned = true
    signalRed.userData.chunkOwned = true

    const stationHousePalette =
      desc.settlementScale === 'arctic-hub'
        ? this.chaletPalettes[2]
        : desc.stationStyle === 'cn-hsr-canopy' || desc.stationStyle === 'jp-concourse' || desc.stationStyle === 'na-brick-hub'
          ? this.chaletPalettes[3]
          : desc.stationStyle === 'swiss-gleishalle' || desc.stationStyle === 'paris-vault' || desc.stationStyle === 'victorian-iron'
            ? this.chaletPalettes[1]
            : desc.biomeId === 'fjord-coast'
              ? this.chaletPalettes[2]
              : this.chaletPalettes[0]

    const yardLayout = computeStationYardLayout(desc.stationTier, sideSign)
    const terminusFold = terminusFoldForStop(desc.index, desc.stopS)
    if (terminusFold?.mode === 'terminus') {
      const endZ = terminusFold.foldS - desc.stopS - 1.5
      yardLayout.terminusEndZ = endZ
      yardLayout.extraPlatforms = yardLayout.extraPlatforms.map((p) => ({ ...p, ...clipPlatformSpan(p.centerZ, p.length, endZ) }))
    }
    const isCityStation = desc.stationTier === 'hub' || desc.settlementScale === 'city'
    // Station-scale-adaptive surrounding scenery:
    // - Tier 3 Hub: dense 12-block metropolitan city framing BOTH sides of the 6-track station yard!
    // - Tier 2 Regional: 7 clustered Nordic/regional town houses rising behind the terminal building
    // - Tier 1 Halt: strictly 2 sparse rustic cabins in open wilderness (ZERO city blocks!)
    const villageSpecs: [number, number, number, number, number, boolean, number][] = []
    if (hasStationKit(desc.stationId)) {
      // Real surroundings from the station kit (src/world/stations) replace the procedural village.
    } else if (desc.stationTier === 'hub') {
      const hSign = Math.sign(yardLayout.houseLocalX) || sideSign
      // Keep generous European station forecourt plaza between terminal building & tall city blocks
      // so Exterior camera orbits cleanly without clipping behind urban blocks!
      const nearBaseX = Math.abs(yardLayout.houseLocalX) + 23.0
      const farBaseX = nearBaseX + 17.0
      const primaryRows: [number, number, number, number, number][] = [
        [nearBaseX, -46.0, 1.02, 0, 1.18],
        [nearBaseX + 2.0, -20.0, 1.06, 1, 1.32],
        [nearBaseX, 8.0, 0.98, 2, 1.12],
        [nearBaseX + 2.5, 34.0, 1.04, 0, 1.26],
        [farBaseX, -34.0, 1.10, 1, 1.38],
        [farBaseX + 1.5, -4.0, 1.08, 2, 1.28],
        [farBaseX, 24.0, 1.04, 0, 1.20]
      ]
      for (const [ax, vz, sc, pIdx, scY] of primaryRows) {
        villageSpecs.push([hSign * ax, vz, sc, pIdx, 0.02, false, scY])
      }
      // Opposite urban skyline flank across the 6-track yard (skip pier water side on coastal hubs!)
      const oppSign = -hSign
      const oppBaseX =
        oppSign < 0
          ? Math.abs(yardLayout.yardMinX) + 12.0
          : Math.abs(yardLayout.yardMaxX) + 14.0
      if (!desc.hasPier || oppSign < 0) {
        const oppRows: [number, number, number, number, number][] = [
          [oppBaseX, -48.0, 1.00, 1, 1.24],
          [oppBaseX + 2.0, -22.0, 1.08, 0, 1.36],
          [oppBaseX, 4.0, 1.02, 2, 1.18],
          [oppBaseX + 1.5, 28.0, 0.98, 1, 1.22],
          [oppBaseX + 16.0, -12.0, 1.12, 2, 1.42]
        ]
        for (const [ax, vz, sc, pIdx, scY] of oppRows) {
          villageSpecs.push([oppSign * ax, vz, sc, pIdx, -0.02, false, scY])
        }
      }
    } else if (desc.stationTier === 'regional') {
      const hSign = Math.sign(yardLayout.houseLocalX) || sideSign
      const baseX = Math.abs(yardLayout.houseLocalX) + 14.0
      const regionalRows: [number, number, number, number, number, boolean][] = [
        [baseX, -36.0, 1.00, 1, 0.08, true],
        [baseX + 3.0, -16.0, 1.06, 2, -0.05, true],
        [baseX + 1.0, 8.0, 0.96, 3, 0.10, false],
        [baseX + 4.0, 28.0, 1.02, 0, -0.08, true],
        [baseX + 16.5, -26.0, 1.06, 0, 0.06, true],
        [baseX + 18.0, -2.0, 1.04, 1, -0.06, true],
        [baseX + 16.0, 20.0, 0.98, 2, 0.04, false]
      ]
      for (const [ax, vz, sc, pIdx, yawOff, hasSmoke] of regionalRows) {
        villageSpecs.push([hSign * ax, vz, sc, pIdx, yawOff, hasSmoke, sc])
      }
    } else if (!desc.isWildernessHalt) {
      // Tier 1 Rural Halt: only 2 sparse rustic cabins nestled in open wilderness!
      // Remote uninhabited wilderness halts (`isWildernessHalt === true`) have strictly ZERO surrounding buildings!
      const hSign = Math.sign(yardLayout.houseLocalX) || sideSign
      villageSpecs.push(
        [hSign * 26.0, -22.0, 0.92, 0, 0.14, true, 0.92],
        [hSign * 31.0, 14.0, 0.88, 1, -0.12, true, 0.88]
      )
    }

    return {
      index: desc.index,
      stage: 0,
      staticMerge: null,
      desc,
      smpElevation: smp.elevation,
      isSnowy,
      sideSign,
      flipYaw,
      innerEdgeX,
      canopyColX,
      houseKey,
      canopyKey,
      stationHousePalette,
      group,
      staticRoot,
      smokeGroup,
      signalGreen,
      signalAmber,
      signalRed,
      signMat: null,
      signTexture: null,
      pidBoard: null,
      canopyLightLocalPositions: [],
      // Track 4's stop is ~82 m along the local GLB. Its canopy and
      // traveler sockets are measured from the kit origin, not the train.
      worldAnchor: this.spline.bostonDeparture && desc.stationId === 'boston-south'
        ? new THREE.Vector3(0, smp.worldPos.y, 0).sub(this.spline.originOffset)
        : smp.pos.clone(),
      basisQuat: group.quaternion.clone(),
      yardLayout,
      villageSpecs,
      isCityStation,
      chaletSmokeGeom: new THREE.PlaneGeometry(1.5, 5.0)
    }
  }

  private sampleJobLocalGroundY(job: PendingStationBuild, localX: number, localZ: number): number {
    return (
      sampleCorridorTerrainHeight(
        job.desc.stopS + localZ,
        -localX,
        job.smpElevation,
        0,
        1,
        job.desc.hasPier ? 1 : 0
      ) - job.smpElevation
    )
  }

  /**
   * Execute ONE incremental stage (0..5) of a station build job (~0.5-1.5ms per frame).
   * Returns the completed `BuiltStation` once stage 5 finishes, or `null` while in progress.
   */
  private stepStationBuild(job: PendingStationBuild): BuiltStation | null {
    const {
      desc,
      isSnowy,
      sideSign,
      flipYaw,
      innerEdgeX,
      canopyColX,
      group,
      staticRoot,
      smokeGroup
    } = job

    if (job.stage === 0) {
      // Stage 0: Platform 1, Multi-Track Station Yard (2/4/6 tracks + 1/2/3 platforms), Grand Train Shed,
      // Parked Neighbor Trainset at Hubs, Signal Gantry & Approach Avenue!
      // When `hasHeroStation(desc.stationId)` is true, Pack v2 `hero-station.glb` owns the headhouse,
      // train shed, platforms, canopies, buffers & furniture; StationBuilder keeps only yard tracks,
      // catenary gantries, parked neighbor trainset, and the permanent light/traveler pools!
      const { yardLayout } = job
      const isHero = hasHeroStation(desc.stationId)
      const platCenterX = innerEdgeX + sideSign * (PLATFORM_WIDTH_M * 0.5)
      const isModernConcrete =
        desc.stationStyle === 'cn-hsr-canopy' ||
        desc.stationStyle === 'jp-concourse' ||
        desc.stationStyle === 'na-brick-hub'
      const isEdinburgh = desc.stationStyle === 'victorian-iron' || desc.stationId === 'edinburgh-waverley'
      const platBodyMat = isModernConcrete ? this.concreteArchMat : this.stoneMat
      const platDeckMat = isModernConcrete ? this.concreteArchMat : this.timberDeckMat
      const platEdgeMat = isEdinburgh ? this.limestoneMat : this.safetyYellowMat

      if (!isHero) {
        const platSpan = clipPlatformSpan(PLATFORM_CENTER_Z, PLATFORM_LENGTH_M, job.yardLayout.terminusEndZ)
        const platBody = new THREE.Mesh(
          new THREE.BoxGeometry(PLATFORM_WIDTH_M, PLATFORM_TOP_Y + 0.9, platSpan.length),
          platBodyMat
        )
        platBody.position.set(platCenterX, (PLATFORM_TOP_Y - 0.9) * 0.5, platSpan.centerZ)
        platBody.receiveShadow = true
        platBody.castShadow = true
        platBody.userData.baseCastShadow = true
        staticRoot.add(platBody)

        const deckPlanks = new THREE.Mesh(
          new THREE.BoxGeometry(PLATFORM_WIDTH_M - 0.72, 0.045, platSpan.length - 1.0),
          platDeckMat
        )
        deckPlanks.position.set(platCenterX + (sideSign > 0 ? 0.20 : 0), PLATFORM_TOP_Y + 0.015, platSpan.centerZ)
        deckPlanks.receiveShadow = true
        staticRoot.add(deckPlanks)

        const safetyEdge = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.035, platSpan.length - 0.6),
          platEdgeMat
        )
        safetyEdge.position.set(innerEdgeX + sideSign * 0.26, PLATFORM_TOP_Y + 0.02, platSpan.centerZ)
        staticRoot.add(safetyEdge)

        // On even stations (`sideSign === -1`), Platform 1 is a true Island Platform between Track 1 (0) & Track 2 (-8.76)!
        if (sideSign === -1) {
          const outerEdge = new THREE.Mesh(
            new THREE.BoxGeometry(0.22, 0.035, platSpan.length - 0.6),
            platEdgeMat
          )
          outerEdge.position.set(innerEdgeX + sideSign * (PLATFORM_WIDTH_M - 0.26), PLATFORM_TOP_Y + 0.02, platSpan.centerZ)
          staticRoot.add(outerEdge)
        }

        const rampGeom = new THREE.BoxGeometry(PLATFORM_WIDTH_M, 0.25, 5.4)
        for (const endSign of job.yardLayout.terminusEndZ === undefined ? [-1, 1] : [-1]) {
          const ramp = new THREE.Mesh(rampGeom, platBodyMat)
          ramp.position.set(
            platCenterX,
            PLATFORM_TOP_Y * 0.45,
            platSpan.centerZ + endSign * (platSpan.length * 0.5 + 2.4)
          )
          ramp.rotation.x = endSign * 0.20
          staticRoot.add(ramp)
        }
      }

      // Multi-Track Yard Architecture (Tracks 3..6, Platforms 2..3, Grand Train Shed, Parked SBB Trainset!)
      const regUrbanMat0 =
        desc.stationStyle === 'na-brick-hub'
          ? this.urbanRegionalMats[1]
          : desc.stationStyle === 'cn-hsr-canopy' || desc.stationStyle === 'jp-concourse'
            ? this.urbanRegionalMats[2]
            : desc.stationStyle === 'granite-terminal'
              ? this.urbanRegionalMats[3]
              : this.urbanRegionalMats[0]
      const yardMats: YardArchitectMaterials = {
        signalRedMat: this.swissRedMat,
        stoneMat: this.stoneMat,
        safetyYellowMat: this.safetyYellowMat,
        timberDarkMat: this.timberDarkMat,
        yardSleeperMat: this.yardSleeperMat,
        yardTrackBedMat: this.yardTrackBedMat,
        yardBallastMat: this.yardBallastMat,
        cedarSlatMat: this.cedarSlatMat,
        limestoneMat: this.limestoneMat,
        concreteArchMat: this.concreteArchMat,
        brushedSteelMat: this.brushedSteelMat,
        timberDeckMat: this.timberDeckMat,
        roofSnowMat: this.roofSnowMat,
        glassCanopyMat: this.glassCanopyMat,
        ironMat: this.ironMat,
        lampBulbMat: this.lampBulbMat,
        villageWindowMat: this.villageWindowMat,
        roadMat: this.roadMat,
        clockMat: this.clockMat,
        swissRedMat: this.swissRedMat,
        urbanRegionalMat: regUrbanMat0,
        brickFacadeMat: this.brickFacadeMat,
        cnCanopyWhiteMat: this.cnCanopyWhiteMat,
        parisSteelMat: this.parisSteelMat
      }

      if (!isHero) {
        buildExtraPlatforms(staticRoot, yardLayout, yardMats, desc)
      }
      const toStation = new THREE.Matrix4().compose(this.spline.sampleLocal(desc.stopS).pos, group.quaternion, new THREE.Vector3(1, 1, 1)).invert()
      const reversalFold = terminusFoldForStop(desc.index, desc.stopS)
      const isThroughReverse = reversalFold?.mode === 'through-reverse'
      const foldMaxZ = isThroughReverse ? reversalFold.foldS - desc.stopS : Infinity
      const preFoldSample = isThroughReverse ? this.spline.sampleLocal(reversalFold.foldS - 0.5) : null
      const surveyedYard = this.spline.bostonDeparture && desc.stationId === 'boston-south'
      if (!surveyedYard) buildStationYardTracksAndGantries(
        staticRoot,
        yardLayout,
        yardMats,
        {
          track2X: (z) => -evaluateTrack2LateralOffset(desc.stopS + z),
          toLocal: (z, x, out) => {
            if (preFoldSample && z > foldMaxZ - 0.5) {
              const dz = z - (foldMaxZ - 0.5)
              return out
                .copy(preFoldSample.pos)
                .addScaledVector(preFoldSample.tangent, dz)
                .addScaledVector(preFoldSample.flatLeft, x)
                .applyMatrix4(toStation)
            }
            const at = this.spline.sampleLocal(desc.stopS + z)
            return out.copy(at.pos).addScaledVector(at.flatLeft, x).applyMatrix4(toStation)
          }
        },
        {
          skipBufferStops: isHero || isThroughReverse,
          extraTracks: desc.stationId === 'zurich-hb' ? ZURICH_SURVEYED_TRACKS : undefined,
          throughContinuationStartZ: isThroughReverse ? foldMaxZ : undefined
        }
      )
      if (!isHero) {
        buildGrandTrainShed(staticRoot, desc, yardLayout, yardMats)
      }
      if (!surveyedYard && yardLayout.parkedTrainTrackLocalX !== null && this.assets) {
        const parkedSpec = resolveRegionalParkedTrainSpec(desc.country, desc.continentBand)
        const liveryMats = this.getParkedLiveryMaterials(parkedSpec)
        const parked = buildParkedNeighborTrain(
          yardLayout.parkedTrainTrackLocalX,
          parkedSpec,
          this.assets,
          liveryMats
        )
        if (parked) {
          parked.group.visible = !this.trainsInYard.has(desc.stationId)
          group.add(parked.group)
        } else if (typeof this.assets.loadModel === 'function') {
          this.attachParkedTrainAsync(group, yardLayout.parkedTrainTrackLocalX, parkedSpec, liveryMats)
        }
      }

      // Backlit Japanese bilingual departure boards (`1 | 2` + yellow wayfinding + central clock) at Sapporo JR Hokkaido hub!
      if (desc.stationStyle === 'jp-concourse' && yardLayout.hasGrandTrainShed) {
        for (const bz of [-14.0, -44.0]) {
          const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.28, 0.18), this.sapporoBoardMat)
          boardMesh.position.set(platCenterX, PLATFORM_TOP_Y + 3.88, bz)
          staticRoot.add(boardMesh)
          for (const rx of [-1.25, 1.25]) {
            const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.35, 6), this.ironMat)
            hanger.position.set(platCenterX + rx, PLATFORM_TOP_Y + 5.15, bz)
            staticRoot.add(hanger)
          }
        }
      }

      // 3-Aspect Trackside Signal Gantry (+44.0m ahead of platform); a dead-end station has buffers there instead
      if (job.yardLayout.terminusEndZ === undefined) {
        const sigX = sideSign * 2.55
        const sigGroup = new THREE.Group()
        sigGroup.name = 'SignalGantry'
        sigGroup.position.set(sigX, 0, 44.0)
        const sigMast = new THREE.Mesh(new THREE.BoxGeometry(0.22, 6.2, 0.22), this.ironMat)
        sigMast.position.set(sigX, 3.1, 44.0)
        const sigBox = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.45, 0.38), this.ironMat)
        sigBox.position.set(sigX - sideSign * 0.18, 5.15, 44.0)
        staticRoot.add(sigMast, sigBox)
        const lensGeom = new THREE.SphereGeometry(0.13, 10, 8)
        const lRed = new THREE.Mesh(lensGeom, job.signalRed)
        lRed.position.set(-sideSign * 0.18, 5.55, -0.18)
        const lAmber = new THREE.Mesh(lensGeom, job.signalAmber)
        lAmber.position.set(-sideSign * 0.18, 5.15, -0.18)
        const lGreen = new THREE.Mesh(lensGeom, job.signalGreen)
        lGreen.position.set(-sideSign * 0.18, 4.75, -0.18)
        sigGroup.add(lRed, lAmber, lGreen)
        group.add(sigGroup)
      }

      if (usesStreetStation(desc.stationId)) {
        // Station Approach Avenue + Streetlamps cleanly behind the Hero Station House (never crossing tracks!)
        const hSign = Math.sign(yardLayout.houseLocalX) || sideSign
        const roadX = yardLayout.houseLocalX + hSign * 8.2
        const roadLen = desc.stationTier === 'hub' ? 210 : desc.stationTier === 'regional' ? 160 : 90
        const road = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, roadLen), this.roadMat)
        road.position.set(roadX, -0.08, -16.0)
        road.receiveShadow = true
        staticRoot.add(road)
        const lampRange = desc.stationTier === 'halt' ? 24 : 64
        for (let lz = -lampRange; lz <= Math.min(44, lampRange); lz += 16) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.10, 4.7, 8), this.ironMat)
          pole.position.set(roadX - hSign * 3.4, 2.25, lz)
          const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), this.lampBulbMat)
          head.position.set(roadX - hSign * 3.4, 4.65, lz)
          staticRoot.add(pole, head)
        }
      }

      job.stage = 1
      return null
    }

    if (job.stage === 1) {
      // Stage 1: GPU-Instanced Tier-Adaptive Canopy Bays (across Platforms 1/2/3 in ONE InstancedMesh!) + Lamp Halos + Enamel Signboard
      const { yardLayout } = job
      if (hasHeroStation(desc.stationId)) {
        job.canopyLightLocalPositions.push(
          new THREE.Vector3(canopyColX - sideSign * 0.4, PLATFORM_TOP_Y + 3.6, -18),
          new THREE.Vector3(canopyColX - sideSign * 0.4, PLATFORM_TOP_Y + 3.6, 14)
        )
        job.stage = 2
        return null
      }
      // Suzhou's single arched roof replaces both rows of timber shelters.
      const suzhouHall = desc.stationId === 'suzhou-north'
      const baySlots = suzhouHall ? [] : yardLayout.canopyBaySlots

      if (this.assets && this.assets.hasModel(job.canopyKey) && baySlots.length > 0) {
        const bayTpl = this.assets.cloneModel(job.canopyKey, { cloneMaterials: false })
        this.bindStationGlb(bayTpl, { hideSnow: !isSnowy, castShadow: true })

        const clockNode = bayTpl.getObjectByName('clock_node')
        if (clockNode) {
          clockNode.parent?.remove(clockNode)
          // Japanese concourse (Sapporo/Wakkanai/Asahikawa) & China HSR stations have large overhead bilingual boards;
          // omit the Swiss hanging clock so bilingual boards stay 100% unobstructed!
          if (desc.stationStyle !== 'jp-concourse' && desc.stationStyle !== 'cn-hsr-canopy') {
            const clockHolder = new THREE.Group()
            // Account for clockNode's internal z=+4.0m offset under flipYaw=Math.PI so ALL 12 stations hang the clock
            // cleanly at z≈+7.6m slightly offset horizontally from the signboard (100% unobstructed sign & dial!)
            clockHolder.position.set(canopyColX + sideSign * 0.42, PLATFORM_TOP_Y + 0.16, sideSign > 0 ? 11.6 : 3.6)
            clockHolder.rotation.y = flipYaw
            clockHolder.add(clockNode)
            staticRoot.add(clockHolder)
          }
        }

        consolidateUntexturedStaticMeshes(bayTpl)
        mergeStaticMeshesByMaterial(bayTpl)
        bayTpl.updateMatrixWorld(true)

        const bayMat4 = new THREE.Matrix4()
        const bayRotY = new THREE.Matrix4()
        const tempGeomsToDispose = new Set<THREE.BufferGeometry>()
        bayTpl.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || !obj.geometry || !obj.visible) return
          const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material
          if (!mat) return
          const instGeom = obj.geometry.clone()
          instGeom.applyMatrix4(obj.matrixWorld)
          const instMesh = new THREE.InstancedMesh(instGeom, mat, baySlots.length)
          instMesh.name = `InstancedCanopyBay_${obj.name || 'part'}`
          instMesh.userData.sharedAssetGeom = false // Station-owned cloned geometry -> MUST dispose on station evict!
          instMesh.frustumCulled = false
          const allowShadow = mat === this.timberDarkMat
          instMesh.castShadow = allowShadow
          instMesh.userData.baseCastShadow = allowShadow
          instMesh.receiveShadow = true
          for (let bi = 0; bi < baySlots.length; bi++) {
            const slot = baySlots[bi]
            bayRotY.makeRotationY(slot.yaw)
            bayMat4.copy(bayRotY).setPosition(slot.colX, PLATFORM_TOP_Y, slot.z)
            instMesh.setMatrixAt(bi, bayMat4)
          }
          instMesh.instanceMatrix.needsUpdate = true
          group.add(instMesh)
          if (!obj.userData?.sharedAssetGeom) {
            tempGeomsToDispose.add(obj.geometry)
          }
        })
        for (const g of tempGeomsToDispose) g.dispose()
      }

      const haloZs: number[] = []
      const haloStart = desc.stationTier === 'halt' ? -28 : -252
      const haloStep = desc.stationTier === 'halt' ? 8 : 12
      for (let cz = haloStart; cz <= 28; cz += haloStep) {
        haloZs.push(cz)
      }
      const haloConeGeom = new THREE.CylinderGeometry(0.16, 2.25, 3.25, 16, 1, true)
      haloConeGeom.translate(0, -1.62, 0)
      const haloInst = new THREE.InstancedMesh(haloConeGeom, this.lampHaloMat, haloZs.length)
      haloInst.name = 'StationInstancedLampHalos'
      haloInst.userData.sharedAssetGeom = false
      haloInst.frustumCulled = false
      haloInst.castShadow = false
      haloInst.receiveShadow = false
      const haloMat4 = new THREE.Matrix4()
      for (let bi = 0; bi < haloZs.length; bi++) {
        const cz = haloZs[bi]
        haloMat4.makeTranslation(canopyColX - sideSign * 1.32, PLATFORM_TOP_Y + 2.94, cz)
        haloInst.setMatrixAt(bi, haloMat4)
      }
      job.canopyLightLocalPositions.push(
        new THREE.Vector3(canopyColX - sideSign * 1.32, PLATFORM_TOP_Y + 2.75, -20),
        new THREE.Vector3(canopyColX - sideSign * 1.32, PLATFORM_TOP_Y + 2.75, 12)
      )
      haloInst.instanceMatrix.needsUpdate = true
      group.add(haloInst)

      const signTex = createStationSignTexture(desc)
      job.signTexture = signTex
      // Use standard map + emissiveMap (ZERO per-station custom TSL node graph!) so ALL 23 stations
      // hit the exact same WebGPU shader pipeline compiled at boot -> ZERO 300ms mid-cruise stalls!
      const signMat = new THREE.MeshStandardNodeMaterial({
        color: '#ffffff',
        map: signTex,
        emissive: '#ffffff',
        emissiveMap: signTex,
        emissiveIntensity: desc.stationStyle === 'cn-hsr-canopy' ? 0.58 : this.uLampGlow.value * 0.36,
        roughness: 0.24,
        metalness: 0.14
      })
      signMat.userData.chunkOwned = true
      job.signMat = signMat
      const isLargeBoard = desc.stationStyle === 'cn-hsr-canopy' || desc.stationStyle === 'jp-concourse'
      const signW = isLargeBoard ? 2.86 : 2.18
      const signH = isLargeBoard ? 0.72 : 0.54
      const signX = isLargeBoard ? innerEdgeX + sideSign * 2.15 : canopyColX - sideSign * 1.84
      const signY = PLATFORM_TOP_Y + (isLargeBoard ? 3.12 : 2.84)
      const signZ = 0.6
      const signBoard = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, 0.08), signMat)
      signBoard.position.set(signX, signY, signZ)
      group.add(signBoard)

      const signFrameTop = new THREE.Mesh(new THREE.BoxGeometry(signW + 0.10, 0.055, 0.11), this.ironMat)
      signFrameTop.position.set(signX, signY + signH * 0.5 + 0.015, signZ)
      const signFrameBot = new THREE.Mesh(new THREE.BoxGeometry(signW + 0.10, 0.055, 0.11), this.ironMat)
      signFrameBot.position.set(signX, signY - signH * 0.5 - 0.015, signZ)
      staticRoot.add(signFrameTop, signFrameBot)
      const rodH = suzhouHall ? 9.75 - signY - signH * 0.5 : isLargeBoard ? 3.1 : 0.86
      for (const rx of [-signW * 0.38, signW * 0.38]) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, rodH, 6), this.ironMat)
        rod.position.set(signX + rx, signY + signH * 0.5 + rodH * 0.5, signZ)
        staticRoot.add(rod)
      }

      if (desc.stationStyle !== 'jp-concourse') {
        const clockZ = sideSign > 0 ? 11.6 : 3.6
        const pidPlacement = computePlatformPidPlacement({
          sideSign,
          canopyRefX: canopyColX - sideSign * 0.9,
          canopyRefY: suzhouHall ? 9.75 : PLATFORM_TOP_Y + 3.65,
          anchorZ: 0,
          terminusEndZ: job.yardLayout.terminusEndZ,
          avoidSockets: [
            { x: signX, y: signY, z: signZ },
            { x: canopyColX + sideSign * 0.42, y: PLATFORM_TOP_Y + 3.4, z: clockZ }
          ]
        })
        const initEmissive = Math.min(
          CANOPY_POOL_LIGHT_CONFIG.pidMaxEmissiveIntensity,
          this.uLampGlow.value * 0.42 + 0.14
        )
        const pidBoard = buildHangingPlatformPidBoard(
          desc,
          pidPlacement,
          this.ironMat,
          this.lastLocalSolarTime,
          initEmissive
        )
        group.add(pidBoard.group)
        job.pidBoard = pidBoard
      }

      job.stage = 2
      return null
    }

    if (job.stage === 2) {
      // Stage 2: Sculpted Benches, Luggage Trolley, 4 Editorial Travelers & Hero Station House (incl. Bergen Granite Terminal!)
      const { yardLayout } = job
      if (hasHeroStation(desc.stationId)) {
        job.stage = 3
        return null
      }
      const benchZs =
        desc.stationTier === 'halt'
          ? [-12, 8]
          : [-230, -172, -118, -68, -14, -4, 12]
      for (const bz of benchZs) {
        const benchAnchor = new THREE.Group()
        benchAnchor.position.set(canopyColX + sideSign * 0.55, PLATFORM_TOP_Y, bz)
        benchAnchor.userData.contactAoFootprint = { width: 1.15, depth: 2.65, yOffset: 0.03 }
        group.add(benchAnchor)
        if (this.assets && this.assets.hasModel('station-bench')) {
          const b = this.assets.cloneModel('station-bench', { cloneMaterials: false })
          this.bindStationGlb(b, { castShadow: false })
          b.position.copy(benchAnchor.position)
          b.rotation.y = flipYaw
          staticRoot.add(b)
        }
      }

      if (desc.stationTier !== 'halt') {
        const cartAnchor = new THREE.Group()
        cartAnchor.position.set(canopyColX + sideSign * 0.35, PLATFORM_TOP_Y, 1.8)
        cartAnchor.userData.contactAoFootprint = { width: 1.35, depth: 2.0, yOffset: 0.03 }
        group.add(cartAnchor)
        if (this.assets && this.assets.hasModel('luggage-cart')) {
          const c = this.assets.cloneModel('luggage-cart', { cloneMaterials: false })
          this.bindStationGlb(c, { castShadow: false })
          c.position.copy(cartAnchor.position)
          c.rotation.y = flipYaw
          staticRoot.add(c)
        }
      }

      // Seeded Contact AO footprints matching the permanent 4-instance animated traveler pool!
      const travelerLayout = computeStationTravelerLayout(desc.index, sideSign)
      for (const spec of travelerLayout) {
        const holder = new THREE.Group()
        holder.position.set(spec.localX, PLATFORM_TOP_Y, spec.localZ)
        holder.rotation.y = spec.baseYaw
        holder.userData.contactAoFootprint = { width: 0.95, depth: 0.95, yOffset: 0.03 }
        group.add(holder)
      }

      if (usesStreetStation(desc.stationId)) {
        const houseX = yardLayout.houseLocalX
        const houseGroundY = this.sampleJobLocalGroundY(job, houseX, -3.5)
        const houseAnchor = new THREE.Group()
        houseAnchor.name = 'HeroStationHouse'
        houseAnchor.position.set(houseX, houseGroundY, -3.5)
        houseAnchor.userData.contactAoFootprint = { width: 10.6, depth: 20.2, yOffset: 0.08 }

        if (desc.stationStyle === 'granite-terminal' && desc.stationTier === 'regional' && desc.settlementScale !== 'arctic-hub') {
          // Real-photo Granite Stone Regional Terminal (`03-bergen-stasjon.jpg`) with semicircular arched clock gable!
          buildBergenGraniteTerminal(staticRoot, houseX, houseGroundY, {
            stoneMat: this.stoneMat,
            safetyYellowMat: this.safetyYellowMat,
            timberDarkMat: this.timberDarkMat,
            yardSleeperMat: this.yardSleeperMat,
            yardTrackBedMat: this.yardTrackBedMat,
            yardBallastMat: this.yardBallastMat,
            cedarSlatMat: this.cedarSlatMat,
            limestoneMat: this.limestoneMat,
            concreteArchMat: this.concreteArchMat,
            brushedSteelMat: this.brushedSteelMat,
            timberDeckMat: this.timberDeckMat,
            roofSnowMat: this.roofSnowMat,
            glassCanopyMat: this.glassCanopyMat,
            ironMat: this.ironMat,
            lampBulbMat: this.lampBulbMat,
            villageWindowMat: this.villageWindowMat,
            roadMat: this.roadMat,
            clockMat: this.clockMat,
            swissRedMat: this.swissRedMat,
            urbanRegionalMat: this.urbanRegionalMats[0],
            brickFacadeMat: this.brickFacadeMat,
            cnCanopyWhiteMat: this.cnCanopyWhiteMat,
            parisSteelMat: this.parisSteelMat
          })
        } else if (this.assets && this.assets.hasModel(job.houseKey)) {
          const sh = this.assets.cloneModel(job.houseKey, { cloneMaterials: false })
          this.bindStationGlb(sh, {
            wallMat: desc.stationStyle === 'alpine-halt' ? job.stationHousePalette : undefined,
            hideSnow: !isSnowy,
            castShadow: true
          })
          sh.position.copy(houseAnchor.position)
          sh.rotation.y = flipYaw
          if (desc.stationTier === 'halt') {
            sh.scale.setScalar(0.76)
          }
          staticRoot.add(sh)
        }
        if (desc.stationStyle === 'alpine-halt') {
          const smokeGeom = new THREE.PlaneGeometry(2.2, 6.8)
          for (const rotY of [Math.PI * 0.2, Math.PI * 0.7]) {
            const smoke = new THREE.Mesh(smokeGeom, this.smokeMat)
            smoke.name = 'ChimneySmoke'
            smoke.position.set(houseX - sideSign * 1.35, houseGroundY + (desc.stationTier === 'halt' ? 9.8 : 12.6), -3.5 + (sideSign > 0 ? -3.8 : 3.8))
            smoke.rotation.y = rotY
            smokeGroup.add(smoke)
          }
        }
        group.add(houseAnchor)
      }

      job.stage = 3
      return null
    }

    if (job.stage === 3 || job.stage === 4) {
      // Stage 3 & 4: Split station-tier-adaptive city blocks / regional houses / halt cabins + waterfront pier across 2 frames!
      const isArcticHub = desc.settlementScale === 'arctic-hub'
      const cityBlockKeys: ModelKey[] = ['city-block-a', 'city-block-b', 'city-block-c']
      // Distinct urban architectural palette per regional style (Europe / Americas / East Asia / Eurasia)
      const regionalUrbanMat =
        desc.stationStyle === 'na-brick-hub'
          ? this.urbanRegionalMats[1] // North America: brick-slate metropolitan brownstone
          : desc.stationStyle === 'cn-hsr-canopy' || desc.stationStyle === 'jp-concourse'
            ? this.urbanRegionalMats[2] // East Asia: pale architectural mineral concrete
            : desc.stationStyle === 'granite-terminal'
              ? this.urbanRegionalMats[3] // Anatolia / Silk Road / Eurasia: warm mineral plaster
              : this.urbanRegionalMats[0] // Europe: historic sandstone/limestone

      const mid = Math.ceil(job.villageSpecs.length / 2)
      const startI = job.stage === 3 ? 0 : mid
      const endI = job.stage === 3 ? mid : job.villageSpecs.length

      for (let i = startI; i < endI; i++) {
        const [vx, vz, sc, pIdx, yawOff, hasSmoke, scY] = job.villageSpecs[i]
        const blockSideSign = Math.sign(vx) || sideSign
        const yaw = (blockSideSign > 0 ? Math.PI : 0) + yawOff
        const vy = this.sampleJobLocalGroundY(job, vx, vz)
        const cAnchor = new THREE.Group()
        cAnchor.position.set(vx, vy, vz)
        cAnchor.rotation.y = yaw
        cAnchor.scale.set(sc, scY, sc)
        cAnchor.userData.contactAoFootprint = {
          width: (job.isCityStation || isArcticHub ? 12.8 : 9.2) * sc,
          depth: (job.isCityStation || isArcticHub ? 14.4 : 12.2) * sc,
          yOffset: 0.08
        }

        if (isArcticHub) {
          // Insulated Arctic steel-timber-glass transit modules instead of Swiss Alpine timber chalets!
          const mod = new THREE.Group()
          mod.position.set(vx, vy, vz)
          mod.rotation.y = yaw
          mod.scale.setScalar(sc)
          const mw = 11.4
          const mh = 5.8
          const md = 14.2
          const plinth = new THREE.Mesh(new THREE.BoxGeometry(mw + 0.7, 3.2, md + 0.7), this.concreteArchMat)
          plinth.position.set(0, -0.9, 0)
          const hall = new THREE.Mesh(new THREE.BoxGeometry(mw, mh, md), this.arcticPanelMat)
          hall.position.set(0, mh * 0.5 + 0.6, 0)
          hall.receiveShadow = true
          const cedarBand = new THREE.Mesh(new THREE.BoxGeometry(mw + 0.14, 1.9, md - 1.4), this.cedarSlatMat)
          cedarBand.position.set(0, 1.95, 0)
          const winBand = new THREE.Mesh(new THREE.BoxGeometry(mw + 0.16, 1.35, md - 2.2), this.villageWindowMat)
          winBand.position.set(0, 4.35, 0)
          const roofCap = new THREE.Mesh(new THREE.BoxGeometry(mw + 1.0, 0.65, md + 0.9), this.roofSnowMat)
          roofCap.position.set(0, mh + 0.92, 0)
          roofCap.rotation.z = 0.07 * blockSideSign
          mod.add(plinth, hall, cedarBand, winBand, roofCap)
          staticRoot.add(mod)
        } else {
          const isHokkaido = !job.isCityStation && desc.stationStyle === 'jp-concourse'
          const key: ModelKey = job.isCityStation
            ? cityBlockKeys[(desc.index + i) % cityBlockKeys.length]
            : isHokkaido
              ? i % 2 === 0
                ? 'hokkaido-house-flat'
                : 'hokkaido-house-gable'
              : i % 2 === 0
                ? 'chalet-a'
                : 'chalet-b'
          if (this.assets && this.assets.hasModel(key)) {
            const ch = this.assets.cloneModel(key, { cloneMaterials: false })
            const chaletMat = job.isCityStation
              ? regionalUrbanMat
              : isHokkaido
                ? i % 3 === 2
                  ? this.chaletPalettes[2]
                  : this.chaletPalettes[3]
                : pIdx % 2 === 0
                  ? job.stationHousePalette
                  : this.chaletPalettes[1]
            this.bindStationGlb(ch, {
              wallMat: chaletMat,
              roofMat: isHokkaido ? this.heroSlateMat : undefined,
              hideSnow: !isSnowy,
              castShadow: false
            })
            if (job.isCityStation) {
              ch.traverse((obj) => {
                if (obj instanceof THREE.Mesh && obj.material === this.limestoneMat) {
                  obj.material = regionalUrbanMat
                }
              })
            }
            staticRoot.add(ch)
            ch.position.set(vx, vy, vz)
            ch.rotation.y = yaw
            ch.scale.set(sc, scY, sc)
          }
          if (hasSmoke && !job.isCityStation && !isHokkaido) {
            const sm = new THREE.Mesh(job.chaletSmokeGeom, this.smokeMat)
            sm.position.set(vx + blockSideSign * 1.4 * sc, vy + 10.6 * sc, vz - 1.7 * sc)
            sm.rotation.y = Math.PI * 0.25
            smokeGroup.add(sm)
          }
        }
        group.add(cAnchor)
      }

      if (job.stage === 3 && desc.hasPier) {
        const pierSide = -sideSign
        const pierY = -job.smpElevation + 1.85
        const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(28.0, 0.26, 5.4), this.timberDeckMat)
        pierDeck.position.set(pierSide * 22.0, pierY, -6.0)
        pierDeck.receiveShadow = true
        staticRoot.add(pierDeck)

        for (let pxAbs = 11; pxAbs <= 34; pxAbs += 4.6) {
          for (const pz of [-8.2, -3.8]) {
            const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 6.5, 8), this.timberDarkMat)
            piling.position.set(pierSide * pxAbs, pierY - 2.9, pz)
            staticRoot.add(piling)
          }
        }
        if (this.assets && this.assets.hasModel('boathouse')) {
          const bh = this.assets.cloneModel('boathouse', { cloneMaterials: false })
          this.bindStationGlb(bh, { wallMat: this.chaletPalettes[0], hideSnow: true, castShadow: false })
          bh.position.set(pierSide * 30.0, -job.smpElevation + 0.05, 2.2)
          bh.rotation.y = pierSide > 0 ? -Math.PI * 0.5 : Math.PI * 0.5
          staticRoot.add(bh)
        }
      }

      job.stage = job.stage === 3 ? 4 : 5
      return null
    }

    if (job.stage === 5) {
      // Stage 5: Consolidate untextured trim into shared PBR trim materials
      consolidateUntexturedStaticMeshes(staticRoot)
      job.stage = 6
      return null
    }

    // Stage 6: Merge static geometry by material over several frames, then collect shadow casters & finalize
    if (job.stage === 6) {
      job.staticMerge ??= beginStaticMerge(staticRoot)
      if (!stepStaticMerge(job.staticMerge, STATIC_MERGE_BUDGET_MS)) return null
      job.staticMerge = null
      job.stage = 7
      return null
    }
    mergeStaticMeshesByMaterial(smokeGroup)
    job.chaletSmokeGeom.dispose()

    const shadowAllowedMats = new Set<THREE.Material>([this.timberDarkMat])
    staticRoot.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const m = Array.isArray(obj.material) ? obj.material[0] : obj.material
        const allow = Boolean(m && shadowAllowedMats.has(m))
        obj.castShadow = allow
        obj.userData.baseCastShadow = allow
      }
    })
    const shadowCasters: THREE.Mesh[] = []
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.userData.baseCastShadow) {
        shadowCasters.push(obj)
      }
    })

    return {
      descriptor: desc,
      group,
      signalGreen: job.signalGreen,
      signalAmber: job.signalAmber,
      signalRed: job.signalRed,
      signMat: job.signMat,
      signTexture: job.signTexture,
      pidBoard: job.pidBoard,
      canopyLightLocalPositions: job.canopyLightLocalPositions,
      shadowCasters,
      worldAnchor: job.worldAnchor,
      basisQuat: job.basisQuat
    }
  }

  public forceAllVisibleForWarmup(): void {
    for (const st of this.stations.values()) {
      st.group.visible = true
    }
  }

  private disposeStation(st: BuiltStation): void {
    st.group.userData.disposed = true
    st.group.userData.skipPrecompile = true
    st.signTexture?.dispose()
    st.pidBoard?.dispose()
    const sharedMats = new Set<THREE.Material>([
      this.stoneMat,
      this.safetyYellowMat,
      this.timberDarkMat,
      this.cedarSlatMat,
      this.limestoneMat,
      this.concreteArchMat,
      this.brushedSteelMat,
      this.timberDeckMat,
      this.roofSnowMat,
      this.glassCanopyMat,
      this.ironMat,
      this.lampBulbMat,
      this.lampHaloMat,
      this.villageWindowMat,
      this.smokeMat,
      this.roadMat,
      this.swissRedMat,
      this.sapporoBoardMat,
      this.clockMat,
      this.arcticPanelMat,
      this.brickFacadeMat,
      this.cnCanopyWhiteMat,
      this.parisSteelMat,
      this.heroSandstoneMat,
      this.heroConcreteMat,
      this.heroAsphaltMat,
      this.heroSlateMat,
      this.heroTactileMat,
      this.heroWindowMat,
      this.heroIronMat,
      this.heroSteelMat,
      this.heroPaintedSteelMat,
      this.heroRibbedGlassMat,
      ...this.chaletPalettes,
      ...this.urbanRegionalMats,
      ...this.travelerCoatMats,
      ...this.getAllParkedLiveryMaterials()
    ])
    const disposedGeoms = new Set<THREE.BufferGeometry>()
    const disposedMats = new Set<THREE.Material>()
    st.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !obj.userData?.sharedAssetGeom && !disposedGeoms.has(obj.geometry)) {
          disposedGeoms.add(obj.geometry)
          obj.geometry.dispose()
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
        for (const m of mats) {
          if (!m || sharedMats.has(m) || disposedMats.has(m)) continue
          if (m.userData?.chunkOwned === true) {
            disposedMats.add(m)
            m.dispose()
          }
        }
      }
    })
    for (const sigMat of [st.signalGreen, st.signalAmber, st.signalRed]) {
      if (!disposedMats.has(sigMat)) {
        disposedMats.add(sigMat)
        sigMat.dispose()
      }
    }
  }

  public dispose(): void {
    this.disposed = true
    this.cancelPendingBuild()
    for (const st of this.stations.values()) {
      this.disposeStation(st)
    }
    this.stations.clear()
    for (const mats of this.parkedLiveryMats.values()) {
      disposePassingLiveryMaterials(mats)
    }
    this.parkedLiveryMats.clear()
    this.clockTex?.dispose()
    this.sapporoBoardTex?.dispose()
    disposeObject3D(this.group)
  }
}
