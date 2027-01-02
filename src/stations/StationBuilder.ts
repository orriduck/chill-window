import { bindNortheastPlatform, heroSites, northeast } from '../world/stations/northeastKit'
import { southOrigin } from '../world/boston/ProvidenceApproach'
import { BRANCH_HANDOFF_KEEP_M, branchHandoffForStation } from '../world/boston/portland/StationScenes'
import * as THREE from 'three/webgpu'
import {
  abs,
  color,
  cos,
  float,
  floor,
  Fn,
  fract,
  fwidth,
  mix,
  normalLocal,
  normalView,
  positionLocal,
  positionViewDirection,
  positionWorld,
  pow,
  sin,
  smoothstep,
  step,
  texture,
  transformNormalToView,
  uniform,
  uv,
  vec2,
  vec3,
  vertexColor
} from 'three/tsl'
import { tslFbm3 } from '../core/tslNoise'
import { trainWindowSpillNode } from '../world/trainWindowSpill'
import { applyWallGroundAndEaveAo, applyWeatherWetnessAlbedo, applyWeatherWetnessRoughness } from '../world/surfaceShading'
import type { StationPhase } from '../store/trainStore'
import type { AssetRegistry, ModelKey } from '../core/Assets'
import { trackMaterials } from '../world/trackGeometry'
import { hasOverheadLine } from '../world/electrification'
import { sleeperKindAtS } from '../world/trackside/sleepers'
import { beginStaticMerge, consolidateUntexturedStaticMeshes, mergeStaticMeshesByMaterial, stepStaticMerge, type StaticMergeJob } from '../core/staticMerge'
import { liveMs } from '../core/slicedWork'
import { disposeObject3D } from '../core/disposeUtils'
import { getProceduralTextureLibrary } from '../core/proceduralPbr'
import { clonePbrSetWithRepeat, getLoadedPbrLibrary } from '../core/pbrLibrary'
import {
  getStationDescriptor,
  type StationDescriptor
} from '../world/BiomeRegistry'
import { terminusFoldForStop } from '../world/terminus'
import { GLOBAL_STATIONS, getNearestStationAtDistance, getStationIndexById } from '../world/GlobalRailNetwork'
import { hasHeroStation, hasStationKit, POLAR_NUNAVIK_STATIONS, usesStreetStation, stationPacksIfReady } from '../world/stations/stationKits'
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
  clampCanopyLightUnderSoffit,
  computePlatformPidPlacement,
  createCanopyPoolEmissiveNode,
  createPlatformPuddleNodes,
  stationCanopyDuskStrength,
  stationLampGlow,
  stationWindowGlow,
  type BuiltPlatformPid,
  type PidAvoidSocket
} from './StationDwellCraft'
import { metricLocal, metricWallUv } from './metricUv'
import { buildParkedCars, buildParkedNeighborTrain, disposeParkedCars } from './ParkedTrainBuilder'
import type { YardTrainCar } from '../world/stations/yardTrains'
import { resolveRegionalParkedTrainSpec, resolveYardTrainSpec } from '../rolling-stock/TrainModelRegistry'
import type { TrainModelSpec } from '../rolling-stock/TrainModelSpec'
import type { TrainExterior, TrainExteriors } from '../train/TrainExteriors'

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

type StationSignageModule = typeof import('./stationSignage')
let stationSignageMod: StationSignageModule | null = null
let stationSignagePromise: Promise<StationSignageModule> | null = null

/** Preload the lazy photo-backed station signage chunk without blocking boot or inflating Initial JS. */
function preloadStationSignage(): Promise<StationSignageModule> {
  if (stationSignageMod) return Promise.resolve(stationSignageMod)
  stationSignagePromise ??= import('./stationSignage').then((mod) => {
    stationSignageMod = mod
    return mod
  })
  return stationSignagePromise
}

/**
 * Synchronously allocates a WebGPU-safe CanvasTexture at its final dimensions (`1024×512` for
 * Zürich HB's multi-cell atlas, `1024×256` for 4:1 nameplates) and paints it from the lazy
 * photo-backed signage module immediately if cached, or as soon as the lazy chunk arrives.
 */
function createStationSignTexture(
  stationId: string,
  desc: StationDescriptor | null,
  flipY: boolean
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = stationId === 'zurich-hb' ? 512 : 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  // Clean neutral-navy base while the tiny lazy chunk resolves (typically < 2 ms, already cached after boot)
  ctx.fillStyle = '#132a4f'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.flipY = flipY
  tex.anisotropy = 8
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = true

  let disposed = false
  const origDispose = tex.dispose.bind(tex)
  tex.dispose = () => {
    disposed = true
    origDispose()
  }

  const paint = (mod: StationSignageModule) => {
    if (disposed) return
    if (mod.renderStationSignToCanvas(canvas, stationId, desc)) {
      tex.needsUpdate = true
    }
  }

  if (stationSignageMod) {
    paint(stationSignageMod)
  } else {
    tex.needsUpdate = true
    void preloadStationSignage().then(paint).catch(() => undefined)
  }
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

export interface ExternalHeroPoolRegistration {
  readonly stationId: string
  readonly stationIndex: number
  readonly stopS: number
  readonly worldAnchor: THREE.Vector3
  readonly basisQuat: THREE.Quaternion
  readonly canopyLights: readonly THREE.Vector3[]
  readonly travelers: readonly { localX: number; localZ: number; baseYaw: number; coatPaletteIdx: number }[]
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
  private readonly trainExteriors: TrainExteriors | null
  private readonly trainsInYard = new Set<string>()
  private disposed = false
  private readonly stations = new Map<number, BuiltStation>()
  private pendingBuild: PendingStationBuild | null = null
  private precompilesPending = 0
  private readonly canopyLightPool: THREE.PointLight[] = []
  private readonly travelerPool: PooledTravelerSlot[] = []
  private readonly travelerPoolGroup = new THREE.Group()
  private lastTravelerStationIdx = -1
  private lastTravelerLayout: readonly { localX: number; localZ: number; baseYaw: number; coatPaletteIdx: number }[] = []
  private readonly heroOverrides = new Map<
    string,
    {
      canopyLights: THREE.Vector3[]
      travelers: { localX: number; localZ: number; baseYaw: number; coatPaletteIdx: number }[]
      signMat: THREE.MeshStandardNodeMaterial | null
      pidBoard: BuiltPlatformPid | null
    }
  >()
  private readonly externalHeroPools = new Map<string, ExternalHeroPoolRegistration>()
  private readonly corridorSignMats = new Set<THREE.MeshStandardNodeMaterial>()
  private readonly tmpLightPos = new THREE.Vector3()
  private readonly tmpTravPos = new THREE.Vector3()
  private readonly tmpTravQuat = new THREE.Quaternion()
  private readonly tmpTravYawQuat = new THREE.Quaternion()
  private readonly yAxis = new THREE.Vector3(0, 1, 0)
  public onStationsChanged?: () => void
  private asyncCompile: ((obj: THREE.Object3D, distinct?: boolean) => Promise<void>) | null = null

  private readonly uTime = uniform(0.0)
  private readonly uDaylight = uniform(0.85)
  private readonly uLampGlow = uniform(0.0)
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
  private readonly heroBrickMat: THREE.MeshStandardNodeMaterial
  private readonly heroLimestoneMat: THREE.MeshStandardNodeMaterial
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
  private readonly amtrakBlueMat: THREE.MeshStandardNodeMaterial
  private readonly sapporoBoardMat: THREE.MeshStandardNodeMaterial
  private readonly sapporoBoardTex: THREE.CanvasTexture | null
  private readonly clockMat: THREE.MeshStandardNodeMaterial
  private readonly clockTex: THREE.CanvasTexture | null
  private readonly clockCtx: CanvasRenderingContext2D | null
  private readonly clockSize: number
  private lastClockMinuteKey = -1
  private isBranchStationReady: ((packId: string) => boolean) | null = null

  constructor(spline: WorldSpline, assets?: AssetRegistry | null, trainExteriors?: TrainExteriors | null) {
    this.spline = spline
    this.assets = assets ?? null
    this.trainExteriors = trainExteriors ?? null
    this.group.name = 'StationManager'
    if (typeof document !== 'undefined') void preloadStationSignage().catch(() => undefined)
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
    const stFrostEffective = stTopFrost.mul(this.uSnowCover)
    const stGrounded = applyWallGroundAndEaveAo(stBase, {
      heightAboveBase: metricLocal.y.max(float(0.0)),
      normalY: normalLocal.y,
      uWetness: this.uWetness,
      tilePitchM: 12.0,
      baseDarken: 0.26,
      baseDesat: 0.24,
      overhangDarken: 0.28,
      tonalAmp: 0.11
    })
    const stWetBase = applyWeatherWetnessAlbedo(stGrounded, {
      uWetness: this.uWetness,
      snowMask: stFrostEffective,
      sheenNoise: stFrostNoise,
      darkenStrength: 0.30
    })
    this.stoneMat.colorNode = mix(stWetBase, color('#d9e6f3'), stFrostEffective.mul(0.62))
    const stWetRough = applyWeatherWetnessRoughness(float(0.86), {
      uWetness: this.uWetness,
      snowMask: stFrostEffective,
      sheenNoise: stFrostNoise,
      wetRoughMin: 0.14,
      wetRoughMax: 0.26
    })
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
    const limeAo = applyWallGroundAndEaveAo(limeBase, {
      heightAboveBase: metricLocal.y.max(float(0.0)),
      normalY: normalLocal.y,
      uWetness: this.uWetness,
      tilePitchM: 14.0,
      baseDarken: 0.26,
      baseDesat: 0.24,
      overhangDarken: 0.28,
      tonalAmp: 0.11
    })
    this.limestoneMat.colorNode = applyWeatherWetnessAlbedo(limeAo, {
      uWetness: this.uWetness,
      darkenStrength: 0.24
    })
    this.limestoneMat.roughnessNode = applyWeatherWetnessRoughness(float(0.82), {
      uWetness: this.uWetness,
      wetRoughMin: 0.18,
      wetRoughMax: 0.30
    })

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
    const cabinSpill = trainWindowSpillNode(7.8, 0.62).mul(wetGlaze.mul(0.7).add(0.55)).mul(float(1.0).sub(boardGap.mul(0.6)))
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
    const snowThaw = smoothstep(float(0.20), float(0.58), this.uSnowCover)
    const slateBase = applyWeatherWetnessAlbedo(color('#3b444e'), {
      uWetness: this.uWetness,
      snowMask: snowThaw,
      darkenStrength: 0.34
    })
    this.roofSnowMat.colorNode = mix(slateBase, color('#edf3f9'), snowThaw)
    this.roofSnowMat.roughnessNode = mix(
      applyWeatherWetnessRoughness(float(0.74), {
        uWetness: this.uWetness,
        snowMask: snowThaw,
        wetRoughMin: 0.09,
        wetRoughMax: 0.20
      }),
      float(0.74),
      snowThaw
    )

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
    this.roadMat.colorNode = applyWeatherWetnessAlbedo(color('#454c54'), {
      uWetness: this.uWetness,
      darkenStrength: 0.36
    })
    this.roadMat.roughnessNode = applyWeatherWetnessRoughness(float(0.90), {
      uWetness: this.uWetness,
      wetRoughMin: 0.07,
      wetRoughMax: 0.18
    })
    this.swissRedMat = new THREE.MeshStandardNodeMaterial({ color: '#c81d25', roughness: 0.36, metalness: 0.14 })
    this.amtrakBlueMat = new THREE.MeshStandardNodeMaterial({ color: '#0f56a3', roughness: 0.44, metalness: 0.22 })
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
    // Calibrated below the 1.12 bloom threshold so dusk/night windows glow warmly instead of clipping white
    this.villageWindowMat.emissiveNode = color('#ffbc68').mul(this.uWindowGlow.mul(0.76).clamp(0.0, 0.90))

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
    const makeUrbanMat = (hex: string, rough = 0.84, idx = 0) => {
      const m = new THREE.MeshStandardNodeMaterial({
        color: hex,
        map: concretePbr.albedo ?? null,
        normalMap: concretePbr.normal ?? null,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: concretePbr.roughness ?? null,
        roughness: rough,
        metalness: 0.04
      })
      const uTex = concretePbr.albedo ? texture(webp!.archConcrete.albedo, metricWallUv(0.24, 0.26)).rgb.mul(color(hex)) : color(hex)
      m.colorNode = applyWeatherWetnessAlbedo(
        applyWallGroundAndEaveAo(uTex, {
          heightAboveBase: metricLocal.y.max(float(0.0)),
          normalY: normalLocal.y,
          seed: float(idx + 2),
          uWetness: this.uWetness,
          tilePitchM: 16.0,
          baseDarken: 0.26,
          baseDesat: 0.24,
          overhangDarken: 0.28,
          tonalAmp: 0.12
        }),
        { uWetness: this.uWetness, darkenStrength: 0.22 }
      )
      m.roughnessNode = applyWeatherWetnessRoughness(float(rough), {
        uWetness: this.uWetness,
        wetRoughMin: 0.20,
        wetRoughMax: 0.34
      })
      return m
    }
    this.urbanRegionalMats = [
      makeUrbanMat('#c9baa3', 0.85, 0), // Europe: warm historic sandstone/limestone
      makeUrbanMat('#8b786c', 0.86, 1), // Americas: brick-slate metropolitan brownstone
      makeUrbanMat('#cfd6dd', 0.78, 2), // East Asia: pale architectural mineral concrete
      makeUrbanMat('#cea97c', 0.88, 3) // Silk Road / Anatolia: sun-warmed ochre plaster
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
    // 1. Vertex-colored sandstone, brick & granite masonry (auto-detects red brick vs dressed limestone/ashlar from vertexColor chroma)
    this.heroSandstoneMat = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.02
    })
    const hsUv = metricWallUv(0.24, 0.28)
    const hsTex = webp?.archConcrete.albedo ?? webp?.ashlarStone.albedo ?? null
    const hsGrain = hsTex ? mix(texture(hsTex, hsUv).rgb, color('#ffffff').rgb, float(0.32)) : color('#e8e2d6').rgb
    const hsWallU = metricLocal.x.add(metricLocal.z)
    const hsWallV = metricLocal.y
    const hsVert = smoothstep(float(0.35), float(0.65), abs(normalLocal.y).oneMinus())
    this.heroSandstoneMat.colorNode = Fn(() => {
      const vc = vertexColor().rgb.toVar()
      const baseCol = hsGrain.mul(vc).mul(color('#f2e6cf').rgb).toVar()
      const streak = tslFbm3(vec2(hsWallU.mul(0.22), hsWallV.mul(0.055))).toVar()
      const fine = tslFbm3(vec2(hsWallU.mul(1.8), hsWallV.mul(1.8))).toVar()
      // Pressed-brick courses on red-brick stations (New Haven, Poughkeepsie, Syracuse)
      const isBrick = smoothstep(float(0.10), float(0.22), vc.x.sub(vc.z)).mul(hsVert).toVar()
      const bPx = fwidth(hsWallU).div(0.23).max(fwidth(hsWallV).div(0.075)).toVar()
      const bVis = float(1.0).sub(smoothstep(float(0.32), float(0.95), bPx)).toVar()
      const bRow = floor(hsWallV.div(0.075)).toVar()
      const bU = hsWallU.div(0.23).add(bRow.mul(0.5)).toVar()
      const bCol = floor(bU).toVar()
      const bMortar = step(float(0.13), fract(hsWallV.div(0.075))).mul(step(float(0.06), fract(bU))).toVar()
      const bVar = fract(sin(bCol.mul(12.9898).add(bRow.mul(78.233))).mul(43758.5453)).sub(0.5).mul(0.22).toVar()
      const brickFace = baseCol.mul(float(0.96).add(bVar).add(fine.sub(0.5).mul(0.14))).toVar()
      const mortarCol = color('#b5ada0').mul(float(0.84).add(fine.mul(0.18))).toVar()
      const bricked = mix(mortarCol.mul(0.76), brickFace, bMortar).toVar()
      baseCol.assign(mix(baseCol, bricked, isBrick.mul(bVis).mul(0.76)))
      // Dressed ashlar limestone courses on stone stations (Chicago Union, Swiss sandstone)
      const isStone = float(1.0).sub(isBrick).mul(hsVert).toVar()
      const aPx = fwidth(hsWallU).div(1.25).max(fwidth(hsWallV).div(0.58)).toVar()
      const aVis = float(1.0).sub(smoothstep(float(0.28), float(0.88), aPx)).toVar()
      const aRow = floor(hsWallV.div(0.58)).toVar()
      const aU = hsWallU.div(1.25).add(aRow.mul(0.5)).toVar()
      const aJoint = step(float(0.032), fract(hsWallV.div(0.58))).mul(step(float(0.018), fract(aU))).toVar()
      const aTone = fract(sin(floor(aU).mul(19.13).add(aRow.mul(51.7))).mul(43758.5453)).sub(0.5).mul(0.12).toVar()
      const ashlar = mix(baseCol.mul(0.74), baseCol.mul(float(1.01).add(aTone)), aJoint).toVar()
      baseCol.assign(mix(baseCol, ashlar, isStone.mul(aVis).mul(0.68)))
      // Rainwater weathering streaks & mineral patina
      const grime = smoothstep(float(0.48), float(0.84), streak).mul(0.18).mul(hsVert).toVar()
      baseCol.assign(baseCol.mul(float(1.0).sub(grime)).mul(float(0.92).add(fine.mul(0.16))))
      const hsAo = applyWallGroundAndEaveAo(baseCol, {
        heightAboveBase: metricLocal.y.max(float(0.0)),
        normalY: normalLocal.y,
        uWetness: this.uWetness,
        tilePitchM: 14.0,
        baseDarken: 0.28,
        baseDesat: 0.24,
        overhangDarken: 0.30,
        tonalAmp: 0.10
      })
      return applyWeatherWetnessAlbedo(hsAo, {
        uWetness: this.uWetness,
        darkenStrength: 0.26
      })
    })()
    this.heroSandstoneMat.roughnessNode = applyWeatherWetnessRoughness(float(0.86), {
      uWetness: this.uWetness,
      wetRoughMin: 0.18,
      wetRoughMax: 0.30
    })

    // 1b. Neutral vertex-colored architectural concrete & pale granite (Tier 2 headhouses, columns, plazas & platform coping)
    this.heroConcreteMat = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.03
    })
    const hcGrain = hsTex ? mix(texture(hsTex, hsUv).rgb, color('#ffffff').rgb, float(0.42)) : color('#e6e8eb').rgb
    const hcPuddles = createPlatformPuddleNodes(this.uWetness, this.uDaylight, 0.82)
    const hcPool = createCanopyPoolEmissiveNode(
      this.uCanopyPoolA,
      this.uCanopyPoolB,
      this.uCanopyPoolWeight,
      this.uLampGlow,
      hcPuddles.puddleMask
    )
    this.heroConcreteMat.colorNode = Fn(() => {
      const vc = vertexColor().rgb.toVar()
      const baseCol = hcGrain.mul(vc).mul(color('#eceff2').rgb).toVar()
      const fine = tslFbm3(vec2(hsWallU.mul(1.4), hsWallV.mul(1.4))).toVar()
      const streak = tslFbm3(vec2(hsWallU.mul(0.24), hsWallV.mul(0.06))).toVar()
      const isUp = smoothstep(float(0.75), float(0.95), normalLocal.y).toVar()
      // Pressed-brick fallback when a concrete-bound hero mesh carries red-brick vertex tint
      const isRed = smoothstep(float(0.10), float(0.22), vc.x.sub(vc.z)).mul(hsVert).toVar()
      const bPx = fwidth(hsWallU).div(0.23).max(fwidth(hsWallV).div(0.075)).toVar()
      const bVis = float(1.0).sub(smoothstep(float(0.32), float(0.95), bPx)).toVar()
      const bRow = floor(hsWallV.div(0.075)).toVar()
      const bU = hsWallU.div(0.23).add(bRow.mul(0.5)).toVar()
      const bMortar = step(float(0.13), fract(hsWallV.div(0.075))).mul(step(float(0.06), fract(bU))).toVar()
      const bVar = fract(sin(floor(bU).mul(12.9898).add(bRow.mul(78.233))).mul(43758.5453)).sub(0.5).mul(0.22).toVar()
      const bricked = mix(color('#b5ada0').mul(0.72), baseCol.mul(float(0.96).add(bVar)), bMortar).toVar()
      baseCol.assign(mix(baseCol, bricked, isRed.mul(bVis).mul(0.76)))
      // Vertical cast-in-place architectural concrete formwork seams & tie-hole rhythm
      const fPx = fwidth(hsWallU).div(2.4).max(fwidth(hsWallV).div(1.2)).toVar()
      const fVis = float(1.0).sub(smoothstep(float(0.25), float(0.85), fPx)).mul(hsVert).mul(float(1.0).sub(isRed)).toVar()
      const fSeam = step(float(0.022), fract(hsWallU.div(2.4))).mul(step(float(0.024), fract(hsWallV.div(1.2)))).toVar()
      const fTone = fract(sin(floor(hsWallU.div(2.4)).mul(17.1).add(floor(hsWallV.div(1.2)).mul(43.7))).mul(43758.5453)).sub(0.5).mul(0.10).toVar()
      baseCol.assign(mix(baseCol, mix(baseCol.mul(0.78), baseCol.mul(float(1.0).add(fTone)), fSeam), fVis.mul(0.65)))
      // Horizontal roof/plaza concrete expansion joints (3.2 m grid) + weathering patina
      const sPx = fwidth(metricLocal.x).max(fwidth(metricLocal.z)).toVar()
      const sVis = float(1.0).sub(smoothstep(float(0.10), float(0.45), sPx)).mul(isUp).toVar()
      const sJoint = step(fract(metricLocal.x.div(3.2)), float(0.018).add(sPx.div(3.2)))
        .max(step(fract(metricLocal.z.div(3.2)), float(0.018).add(sPx.div(3.2)))).mul(sVis).toVar()
      const sTone = fract(sin(floor(metricLocal.x.div(3.2)).mul(12.9898).add(floor(metricLocal.z.div(3.2)).mul(78.233))).mul(43758.5453)).sub(0.5).mul(0.09).mul(sVis).toVar()
      const deckGrime = smoothstep(float(0.48), float(0.82), tslFbm3(metricLocal.xz.mul(0.14))).mul(0.20).mul(isUp).toVar()
      baseCol.assign(baseCol.mul(float(1.0).add(sTone).sub(sJoint.mul(0.22)).sub(deckGrime)))
      baseCol.assign(baseCol.mul(float(0.90).add(fine.mul(0.20))).mul(float(1.0).sub(smoothstep(float(0.48), float(0.84), streak).mul(0.18).mul(hsVert))))
      const hcAo = applyWallGroundAndEaveAo(baseCol, {
        heightAboveBase: metricLocal.y.max(float(0.0)),
        normalY: normalLocal.y,
        uWetness: this.uWetness,
        tilePitchM: 14.0,
        baseDarken: 0.28,
        baseDesat: 0.24,
        overhangDarken: 0.32,
        tonalAmp: 0.09
      })
      return hcAo.mul(hcPuddles.dampScale)
    })()
    this.heroConcreteMat.roughnessNode = hcPuddles.roughnessNode
    this.heroConcreteMat.emissiveNode = hcPuddles.skyReflEmissive.add(hcPool.mul(0.75))

    // 1c. Regional US/global hero brick masonry (`*_brick`, preserves each GLB's exact baseColorFactor via onObjectUpdate!)
    const uHeroBrickTint = uniform(new THREE.Color('#8a3c2e'))
    ;(uHeroBrickTint as unknown as { onObjectUpdate: (fn: (frame: { object?: THREE.Object3D }, self: THREE.UniformNode<'color', THREE.Color>) => void) => unknown }).onObjectUpdate(({ object }, self) => {
      const c = object?.userData?.heroBaseColor as THREE.Color | undefined
      if (c) self.value.copy(c)
      else self.value.set('#8a3c2e')
    })
    this.heroBrickMat = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      roughness: 0.86,
      metalness: 0.02
    })
    this.heroBrickMat.colorNode = Fn(() => {
      const baseCol = hsGrain.mul(uHeroBrickTint).toVar()
      const fine = tslFbm3(vec2(hsWallU.mul(2.1), hsWallV.mul(2.1))).toVar()
      const streak = tslFbm3(vec2(hsWallU.mul(0.22), hsWallV.mul(0.055))).toVar()
      const bPx = fwidth(hsWallU).div(0.23).max(fwidth(hsWallV).div(0.075)).toVar()
      const bVis = float(1.0).sub(smoothstep(float(0.16), float(0.42), bPx)).mul(hsVert).toVar()
      const bRow = floor(hsWallV.div(0.075)).toVar()
      const bU = hsWallU.div(0.23).add(bRow.mul(0.5)).toVar()
      const bCol = floor(bU).toVar()
      const bwV = fwidth(hsWallV).div(0.075).max(float(0.04)).min(float(0.25))
      const bwU = fwidth(hsWallU).div(0.23).max(float(0.03)).min(float(0.25))
      const bMortar = smoothstep(float(0.10), float(0.10).add(bwV), fract(hsWallV.div(0.075)))
        .mul(smoothstep(float(0.04), float(0.04).add(bwU), fract(bU))).toVar()
      const bVar = fract(sin(bCol.mul(12.9898).add(bRow.mul(78.233))).mul(43758.5453)).sub(0.5).mul(0.26).toVar()
      const brickFace = baseCol.mul(float(0.95).add(bVar).add(fine.sub(0.5).mul(0.16))).toVar()
      const mortarCol = color('#b8b0a2').mul(float(0.84).add(fine.mul(0.18))).toVar()
      const coursed = mix(baseCol.mul(float(0.92).add(fine.mul(0.16))), mix(mortarCol.mul(0.74), brickFace, bMortar), bVis.mul(0.78)).toVar()
      const grime = smoothstep(float(0.46), float(0.84), streak).mul(0.20).mul(hsVert).toVar()
      const weathered = coursed.mul(float(1.0).sub(grime)).toVar()
      const ao = applyWallGroundAndEaveAo(weathered, {
        heightAboveBase: metricLocal.y.max(float(0.0)),
        normalY: normalLocal.y,
        uWetness: this.uWetness,
        tilePitchM: 12.0,
        baseDarken: 0.30,
        baseDesat: 0.24,
        overhangDarken: 0.32,
        tonalAmp: 0.09
      })
      return applyWeatherWetnessAlbedo(ao, { uWetness: this.uWetness, darkenStrength: 0.28 })
    })()
    this.heroBrickMat.roughnessNode = applyWeatherWetnessRoughness(float(0.88), {
      uWetness: this.uWetness,
      wetRoughMin: 0.20,
      wetRoughMax: 0.34
    })

    // 1d. Regional US/global dressed limestone & architectural concrete (`*_limestone`, `*_trim_stone`, `*_stone`, `*_concrete`)
    const uHeroLimeTint = uniform(new THREE.Color('#cfc4ae'))
    ;(uHeroLimeTint as unknown as { onObjectUpdate: (fn: (frame: { object?: THREE.Object3D }, self: THREE.UniformNode<'color', THREE.Color>) => void) => unknown }).onObjectUpdate(({ object }, self) => {
      const c = object?.userData?.heroBaseColor as THREE.Color | undefined
      if (c) self.value.copy(c)
      else self.value.set('#cfc4ae')
    })
    this.heroLimestoneMat = new THREE.MeshStandardNodeMaterial({
      color: '#ffffff',
      roughness: 0.84,
      metalness: 0.02
    })
    this.heroLimestoneMat.colorNode = Fn(() => {
      const baseCol = hsGrain.mul(uHeroLimeTint).toVar()
      const fine = tslFbm3(vec2(hsWallU.mul(1.6), hsWallV.mul(1.6))).toVar()
      const streak = tslFbm3(vec2(hsWallU.mul(0.20), hsWallV.mul(0.05))).toVar()
      const isUp = smoothstep(float(0.75), float(0.95), normalLocal.y).toVar()
      // Dressed ashlar limestone block courses (1.35 m x 0.62 m) on vertical walls
      const aPx = fwidth(hsWallU).div(1.35).max(fwidth(hsWallV).div(0.62)).toVar()
      const aVis = float(1.0).sub(smoothstep(float(0.28), float(0.90), aPx)).mul(hsVert).toVar()
      const aRow = floor(hsWallV.div(0.62)).toVar()
      const aU = hsWallU.div(1.35).add(aRow.mul(0.5)).toVar()
      const aJoint = step(float(0.032), fract(hsWallV.div(0.62))).mul(step(float(0.018), fract(aU))).toVar()
      const aTone = fract(sin(floor(aU).mul(19.13).add(aRow.mul(51.7))).mul(43758.5453)).sub(0.5).mul(0.14).toVar()
      const ashlar = mix(baseCol.mul(0.74), baseCol.mul(float(1.01).add(aTone)), aJoint).toVar()
      baseCol.assign(mix(baseCol, ashlar, aVis.mul(0.74)))
      // Horizontal limestone coping / plaza roof joints (3.0 m)
      const sPx = fwidth(metricLocal.x).max(fwidth(metricLocal.z)).toVar()
      const sVis = float(1.0).sub(smoothstep(float(0.10), float(0.45), sPx)).mul(isUp).toVar()
      const sJoint = step(fract(metricLocal.x.div(3.0)), float(0.018).add(sPx.div(3.0)))
        .max(step(fract(metricLocal.z.div(3.0)), float(0.018).add(sPx.div(3.0)))).mul(sVis).toVar()
      const grime = smoothstep(float(0.46), float(0.84), streak).mul(0.20).mul(hsVert).toVar()
      const weathered = baseCol.mul(float(0.92).add(fine.mul(0.16))).mul(float(1.0).sub(grime).sub(sJoint.mul(0.20))).toVar()
      const ao = applyWallGroundAndEaveAo(weathered, {
        heightAboveBase: metricLocal.y.max(float(0.0)),
        normalY: normalLocal.y,
        uWetness: this.uWetness,
        tilePitchM: 14.0,
        baseDarken: 0.28,
        baseDesat: 0.24,
        overhangDarken: 0.30,
        tonalAmp: 0.09
      })
      return applyWeatherWetnessAlbedo(ao, { uWetness: this.uWetness, darkenStrength: 0.26 })
    })()
    this.heroLimestoneMat.roughnessNode = applyWeatherWetnessRoughness(float(0.84), {
      uWetness: this.uWetness,
      wetRoughMin: 0.18,
      wetRoughMax: 0.32
    })

    // 2. Weathered warm-charcoal station platform deck with 3.0 m expansion joints, aggregate grain, boarding scuff wear & canopy light pools
    this.heroAsphaltMat = new THREE.MeshStandardNodeMaterial({
      color: '#5a5c5e',
      roughness: 0.82,
      metalness: 0.02
    })
    const aspPuddles = createPlatformPuddleNodes(this.uWetness, this.uDaylight, 0.82)
    const aspPool = createCanopyPoolEmissiveNode(
      this.uCanopyPoolA,
      this.uCanopyPoolB,
      this.uCanopyPoolWeight,
      this.uLampGlow,
      aspPuddles.puddleMask
    )
    this.heroAsphaltMat.colorNode = Fn(() => {
      const aspGrain = tslFbm3(metricLocal.xz.mul(22.0)).toVar()
      const aspWear = tslFbm3(metricLocal.xz.mul(0.45)).toVar()
      const aspStain = smoothstep(float(0.48), float(0.76), tslFbm3(metricLocal.xz.mul(0.14))).toVar()
      const aPx = fwidth(metricLocal.x).max(fwidth(metricLocal.z)).toVar()
      const aVis = float(1.0).sub(smoothstep(float(0.08), float(0.40), aPx)).toVar()
      const jointZ = step(fract(metricLocal.z.div(3.0)), float(0.016).add(aPx.div(3.0))).mul(aVis).toVar()
      const jointX = step(fract(metricLocal.x.div(3.0)), float(0.016).add(aPx.div(3.0))).mul(aVis).toVar()
      const slabTone = fract(sin(floor(metricLocal.x.div(3.0)).mul(15.7).add(floor(metricLocal.z.div(3.0)).mul(63.1))).mul(43758.5453)).sub(0.5).mul(0.08).mul(aVis).toVar()
      // Subtle warm-neutral concrete/asphalt deck (fixes overly cold purple-slate platform look in evening light)
      const aspBase = color('#4e4d4a')
        .rgb.mul(mix(float(0.76), float(1.24), aspGrain))
        .mul(mix(float(0.88), float(1.12), aspWear).add(slabTone))
        .mul(mix(float(1.0), float(0.80), aspStain))
        .mul(float(1.0).sub(jointZ.max(jointX).mul(0.24)))
      return aspBase.mul(aspPuddles.dampScale)
    })()
    this.heroAsphaltMat.roughnessNode = aspPuddles.roughnessNode
    this.heroAsphaltMat.emissiveNode = trainWindowSpillNode(7.8, 0.44)
      .mul(float(0.46).add(this.uWetness.mul(0.54)).add(aspPuddles.puddleMask.mul(0.28)))
      .add(aspPuddles.skyReflEmissive)
      .add(aspPool)

    // 3. Station roofs: standing-seam zinc/slate ribs on pitched roofs; weathered bitumen-membrane seams,
    //    drainage ponding stains & mechanical pad footprints on flat station roofs (eliminates blank grey slabs!).
    this.heroSlateMat = new THREE.MeshStandardNodeMaterial({
      color: '#3f464e',
      roughness: 0.72,
      metalness: 0.10
    })
    const hSlateNoise = tslFbm3(metricLocal.xz.mul(0.28))
    const hSlateSnow = smoothstep(float(0.30), float(0.72), this.uSnowCover).mul(0.34)
    this.heroSlateMat.colorNode = Fn(() => {
      const fine = tslFbm3(metricLocal.xz.mul(2.4)).toVar()
      const blotch = tslFbm3(metricLocal.xz.mul(0.09)).toVar()
      const rPx = fwidth(metricLocal.x).max(fwidth(metricLocal.z)).toVar()
      const rVis = float(1.0).sub(smoothstep(float(0.12), float(0.55), rPx)).toVar()
      const isFlat = smoothstep(float(0.92), float(0.985), normalLocal.y).toVar()
      // Pitched roof: standing-seam metal / slate course ribs every 0.65 m
      const pitchRib = step(fract(metricLocal.z.div(0.65)), float(0.08).add(rPx.div(0.65))).mul(rVis).toVar()
      const pitchCol = color('#3b444f')
        .mul(mix(float(0.84), float(1.16), hSlateNoise))
        .mul(float(0.92).add(fine.mul(0.16)))
        .mul(float(1.0).sub(pitchRib.mul(0.26))).toVar()
      // Flat roof: rolled EPDM/tar-gravel membrane bands (1.35 m), drainage ponding grime & mechanical equipment pads
      const memSeam = step(fract(metricLocal.x.div(1.35)), float(0.032).add(rPx.div(1.35))).mul(rVis).toVar()
      const pond = smoothstep(float(0.46), float(0.80), blotch.mul(0.65).add(hSlateNoise.mul(0.35))).mul(0.30).toVar()
      const hCellX = floor(metricLocal.x.div(8.5)).toVar()
      const hCellZ = floor(metricLocal.z.div(8.5)).toVar()
      const hFx = fract(metricLocal.x.div(8.5)).toVar()
      const hFz = fract(metricLocal.z.div(8.5)).toVar()
      const hSeed = fract(sin(hCellX.mul(12.9898).add(hCellZ.mul(78.233))).mul(43758.5453)).toVar()
      const hOn = step(float(0.66), hSeed).mul(rVis).toVar()
      const hPad = step(float(0.26), hFx).mul(step(hFx, float(0.70))).mul(step(float(0.28), hFz)).mul(step(hFz, float(0.66))).mul(hOn).toVar()
      const hRim = step(float(0.22), hFx).mul(step(hFx, float(0.75))).mul(step(float(0.24), hFz)).mul(step(hFz, float(0.72))).mul(float(1.0).sub(hPad)).mul(hOn).toVar()
      const flatCol = color('#4d5054')
        .mul(mix(float(0.78), float(1.18), hSlateNoise.mul(0.6).add(fine.mul(0.4))))
        .mul(float(1.0).sub(pond).sub(memSeam.mul(0.22)).sub(hRim.mul(0.32))).toVar()
      flatCol.assign(mix(flatCol, color('#7e848a').mul(float(0.90).add(fine.mul(0.18))), hPad.mul(0.72)))
      const roofCol = mix(pitchCol, flatCol, isFlat).toVar()
      const wetRoof = applyWeatherWetnessAlbedo(roofCol, {
        uWetness: this.uWetness,
        snowMask: hSlateSnow,
        sheenNoise: hSlateNoise,
        darkenStrength: 0.34
      })
      return mix(wetRoof, color('#d6e1ec'), hSlateSnow)
    })()
    this.heroSlateMat.roughnessNode = applyWeatherWetnessRoughness(
      mix(float(0.66), float(0.86), smoothstep(float(0.92), float(0.985), normalLocal.y)).add(hSlateNoise.sub(0.5).mul(0.12)).clamp(0.45, 0.96),
      {
        uWetness: this.uWetness,
        snowMask: hSlateSnow,
        sheenNoise: hSlateNoise,
        wetRoughMin: 0.09,
        wetRoughMax: 0.20
      }
    )

    // 4. Crisp SBB white tactile safety strip & buffer beam stripes
    this.heroTactileMat = new THREE.MeshStandardNodeMaterial({
      color: '#eef0eb',
      roughness: 0.66,
      metalness: 0.0
    })
    this.heroTactileMat.emissiveNode = trainWindowSpillNode(7.8, 0.35)

    // 5. Architectural station window glazing: glossy Fresnel sky-reflecting glass in daylight,
    //    crisp architectural curtain-wall mullions + smooth continuous concourse depth lighting at dusk/night (zero blocky mosaic!).
    this.heroWindowMat = new THREE.MeshStandardNodeMaterial({
      color: '#233242',
      roughness: 0.10,
      metalness: 0.22
    })
    const nightWindowFactor = smoothstep(float(0.52), float(1.14), this.uWindowGlow)
    const winWorldU = positionWorld.x.add(positionWorld.z)
    const winWorldV = positionWorld.y
    const winMullion = smoothstep(float(0.072), float(0.042), abs(fract(winWorldU.div(1.95)).sub(0.5)).mul(1.95))
    const winTransom = smoothstep(float(0.085), float(0.052), abs(fract(winWorldV.div(3.25)).sub(0.5)).mul(3.25))
    const winFrame = winMullion.max(winTransom)
    const winNdotV = abs(normalView.normalize().dot(positionViewDirection.normalize())).clamp(0.0, 1.0)
    const winFres = pow(float(1.0).sub(winNdotV), float(2.8))

    this.heroWindowMat.colorNode = Fn(() => {
      // Smooth continuous architectural interior variation (eliminates blocky floor() cell mosaic while preserving crisp mullions!)
      const hallDepth = tslFbm3(vec2(winWorldU.mul(0.085), winWorldV.mul(0.11))).toVar()
      const softBay = sin(winWorldU.mul(0.85)).mul(0.14).add(0.86).toVar()
      const heightGrad = smoothstep(float(16.0), float(1.2), winWorldV).mul(0.32).add(0.68).toVar()
      const warmTint = mix(color('#d8a05c'), color('#f6d8a6'), hallDepth).toVar()
      const skyReflDay = mix(color('#2d435a'), color('#9bc6ea'), smoothstep(float(0.05), float(0.85), winFres.mul(0.75).add(smoothstep(float(2.0), float(18.0), winWorldV).mul(0.35)))).toVar()
      const glassDay = mix(color('#192533').mul(float(0.82).add(hallDepth.mul(0.36))), skyReflDay, winFres.mul(0.72).add(0.18)).toVar()
      const glassNight = mix(warmTint.mul(softBay.mul(heightGrad).mul(float(0.62).add(hallDepth.mul(0.38)))), color('#152236'), winFres.mul(0.45)).toVar()
      const glassCol = mix(glassDay, glassNight, nightWindowFactor.mul(0.88)).toVar()
      return mix(glassCol, color('#1d1f22'), winFrame.mul(0.92))
    })()

    this.heroWindowMat.emissiveNode = Fn(() => {
      const hallDepth = tslFbm3(vec2(winWorldU.mul(0.085), winWorldV.mul(0.11))).toVar()
      const interiorSoft = tslFbm3(vec2(winWorldU.mul(0.28), winWorldV.mul(0.34))).toVar()
      const softBay = sin(winWorldU.mul(0.85)).mul(0.16).add(0.84).toVar()
      const heightGrad = smoothstep(float(16.0), float(1.2), winWorldV).mul(0.34).add(0.66).toVar()
      const warmEmit = mix(color('#cf8a46'), color('#f5cc8c'), hallDepth.mul(0.65).add(interiorSoft.mul(0.35))).toVar()
      // Subtle daylight sky glint + smooth dusk/night interior glow strictly masked by mullions & capped below 1.12 bloom threshold
      const nightStrength = nightWindowFactor
        .mul(softBay)
        .mul(float(0.54).add(hallDepth.mul(0.46)))
        .mul(heightGrad)
        .mul(float(1.0).sub(winFres.mul(0.48)))
        .mul(float(1.0).sub(winFrame))
        .mul(0.82)
        .clamp(0.0, 0.86)
      const daySkyGlint = color('#8bbce4').mul(winFres.mul(0.24).mul(this.uDaylight).mul(float(1.0).sub(nightWindowFactor)).mul(float(1.0).sub(winFrame)))
      return warmEmit.mul(nightStrength).add(daySkyGlint)
    })()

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
      this.amtrakBlueMat,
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
      this.heroBrickMat,
      this.heroLimestoneMat,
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
      ...this.travelerCoatMats
    ]
  }

  /** A station whose mapped yard holds trains needs no generic neighbour train. */
  private syncNeighborTrain(stationId: string): void {
    for (const st of this.group.children) {
      if (st.userData.stationId !== stationId) continue
      for (const o of st.children) if (o.userData.parkedModelId) o.visible = !this.trainsInYard.has(stationId)
    }
  }

  /** Standing trains on the mapped yard tracks around a kit station (yardTrains.ts). */
  public bindYardTrains(stationId: string, cars: readonly YardTrainCar[], group: THREE.Group): () => void {
    const st = GLOBAL_STATIONS[getStationIndexById(stationId) - 1]
    if (!st) return () => undefined
    const spec = resolveYardTrainSpec(st.country, st.continentBand)
    let released = false
    let trains: THREE.Group | null = null
    this.withParkedTrain(spec, (exterior) => {
      if (released) return
      trains = this.standYardTrains(stationId, cars, group, spec, exterior, () => released)
    })
    return () => {
      released = true
      this.trainsInYard.delete(stationId)
      this.syncNeighborTrain(stationId)
      if (!trains) return
      trains.removeFromParent()
      disposeParkedCars(trains)
    }
  }

  /** Runs `place` at once, or after the models of the type have loaded. */
  private withParkedTrain(spec: TrainModelSpec, place: (exterior: TrainExterior) => void): void {
    const exteriors = this.trainExteriors
    if (!exteriors) return
    const run = () => {
      const exterior = this.disposed ? null : exteriors.getParked(spec)
      if (exterior) place(exterior)
    }
    if (exteriors.hasModels(spec)) run()
    else void exteriors.load(spec).then(run)
  }

  private standYardTrains(
    stationId: string,
    cars: readonly YardTrainCar[],
    group: THREE.Group,
    spec: TrainModelSpec,
    exterior: TrainExterior,
    isReleased: () => boolean
  ): THREE.Group {
    const up = new THREE.Vector3(0, 1, 0)
    const trains = buildParkedCars(
      cars.map((c) => ({ matrix: new THREE.Matrix4().makeRotationAxis(up, c.yaw).setPosition(c.x, c.y, c.z), part: c.part })),
      spec,
      exterior
    )
    trains.name = `YardTrains_${stationId}`
    this.trainsInYard.add(stationId)
    this.syncNeighborTrain(stationId)
    const show = () => {
      if (!isReleased() && !this.disposed) group.add(trains)
    }
    if (this.asyncCompile) this.asyncCompile(trains, true).then(show, show)
    else show()
    return trains
  }

  public setExternalHeroPool(entry: ExternalHeroPoolRegistration): void {
    this.externalHeroPools.set(entry.stationId, entry)
    this.lastTravelerStationIdx = -1
  }

  public clearExternalHeroPool(stationId: string): void {
    if (this.externalHeroPools.delete(stationId)) {
      this.lastTravelerStationIdx = -1
    }
  }

  public applyOriginShift(delta: THREE.Vector3): void {
    for (const st of this.stations.values()) {
      st.group.position.sub(delta)
      st.worldAnchor.sub(delta)
    }
    for (const ext of this.externalHeroPools.values()) {
      ext.worldAnchor.sub(delta)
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

    const duskStrength = stationCanopyDuskStrength(daylightFactor)
    this.uLampGlow.value = stationLampGlow(daylightFactor)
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
        st.signMat.emissiveIntensity = Math.min(0.56, this.uLampGlow.value * 0.38)
      }
      if (st.pidBoard) {
        st.pidBoard.screenMat.emissiveIntensity = Math.min(
          CANOPY_POOL_LIGHT_CONFIG.pidMaxEmissiveIntensity,
          this.uLampGlow.value * 0.42 + 0.14
        )
      }

      const heldForHandoff = this.isHeldForBranchHandoff(st)
      const distToTrain = heldForHandoff ? 0 : Math.abs(st.descriptor.stopS - trainS)
      // Keep stations visible out to 2,000m (aligned with 3.1+ km full-frame railway render distance!)
      st.group.visible = heldForHandoff || distToTrain < 2000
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

    for (const cMat of this.corridorSignMats) {
      cMat.emissiveIntensity = Math.min(0.56, this.uLampGlow.value * 0.40)
    }

    // Position the permanent canopy PointLight pool & 4-instance animated traveler pool at the nearest active station!
    let nearestExternal: ExternalHeroPoolRegistration | null = null
    if (!nearestLitStation && this.externalHeroPools.size > 0) {
      let bestExtDist = 340
      for (const ext of this.externalHeroPools.values()) {
        const dExt = Math.abs(ext.stopS - trainS)
        if (dExt < bestExtDist) {
          bestExtDist = dExt
          nearestExternal = ext
        }
      }
    }

    if (nearestLitStation) {
      const heroOv = this.heroOverrides.get(nearestLitStation.descriptor.stationId)
      if (heroOv?.signMat) {
        heroOv.signMat.emissiveIntensity = Math.min(0.56, this.uLampGlow.value * 0.40)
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
    } else if (nearestExternal) {
      const activeLight = THREE.MathUtils.lerp(
        CANOPY_POOL_LIGHT_CONFIG.dayIntensity,
        CANOPY_POOL_LIGHT_CONFIG.nightIntensity,
        duskStrength
      )
      const locs = nearestExternal.canopyLights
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
            .applyQuaternion(nearestExternal.basisQuat)
            .add(nearestExternal.worldAnchor)
          pt.position.copy(this.tmpLightPos)
          pt.intensity = activeLight
        } else {
          pt.intensity = 0
        }
      }

      const stIdx = nearestExternal.stationIndex
      const desiredTravelers = nearestExternal.travelers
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
          .applyQuaternion(nearestExternal.basisQuat)
          .add(nearestExternal.worldAnchor)
        slot.group.position.copy(this.tmpTravPos)
        const breathe = 1.0 + Math.sin(elapsed * 2.1 + slot.phaseOffset) * 0.008
        const swayYaw = Math.sin(elapsed * 0.65 + slot.phaseOffset) * 0.11
        slot.group.scale.set(1.0, breathe, 1.0)
        this.tmpTravYawQuat.setFromAxisAngle(this.yAxis, spec.baseYaw + swayYaw)
        this.tmpTravQuat.copy(nearestExternal.basisQuat).multiply(this.tmpTravYawQuat)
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

  public setBranchStationReadyCheck(fn: ((packId: string) => boolean) | null): void {
    this.isBranchStationReady = fn
  }

  private isHeldForBranchHandoff(st: BuiltStation): boolean {
    const portland = this.spline.portland
    if (!portland) return false
    const handoff = branchHandoffForStation(st.descriptor.stationId)
    if (!handoff) return false
    if (Math.abs(portland.distance - handoff.site.d) > BRANCH_HANDOFF_KEEP_M) return false
    return !(this.isBranchStationReady?.(handoff.packId) ?? false)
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
      // The polar, North Atlantic, and UK first-landing streamers own customs stops, elevated Greenland platforms,
      // bespoke Iceland/Faroe station heroes, and the Thurso stone hero.
      if (
        desc.stationId === 'qikiqtarjuaq' ||
        desc.country === 'Greenland' ||
        desc.stationId === 'reykjavik' ||
        desc.stationId === 'hofn' ||
        desc.stationId === 'torshavn' ||
        desc.stationId === 'lerwick' ||
        desc.stationId === 'thurso'
      ) continue
      if (Math.abs(desc.stopS - trainS) <= 2200) {
        keepIndices.add(idx)
      }
    }

    for (const [idx, st] of this.stations.entries()) {
      if (this.isHeldForBranchHandoff(st)) keepIndices.add(idx)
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
    const idx1 = GLOBAL_STATIONS.find((s) => s.id === stationId)?.stationNumber ?? -1
    const desc = idx1 >= 1 ? getStationDescriptor(idx1) : null
    const isCorridorStation =
      !desc && stationId.startsWith('r2-') && !stationId.startsWith('r2-pike-') && stationId !== 'r2-allston-viaduct'
    const curveBend = desc
      ? bendHeroStationAlongSpline(stationId, heroRoot, this.spline, desc.stopS, desc.index)
      : null
    const signTex =
      desc || isCorridorStation ? createStationSignTexture(stationId, desc, false) : null
    const signMat = signTex
      ? new THREE.MeshStandardNodeMaterial({
          color: '#ffffff',
          map: signTex,
          emissive: '#ffffff',
          emissiveMap: signTex,
          emissiveIntensity: Math.min(0.56, this.uLampGlow.value * 0.40),
          roughness: 0.24,
          metalness: 0.12
        })
      : null
    if (isCorridorStation && signMat) {
      this.corridorSignMats.add(signMat)
    }

    const canopyLights: THREE.Vector3[] = []
    const travelers: { localX: number; localZ: number; baseYaw: number; coatPaletteIdx: number }[] = []
    const avoidSockets: PidAvoidSocket[] = []
    const overheadMeshes: THREE.Mesh[] = []
    const euler = new THREE.Euler()
    const authoredMats = new Map<string, THREE.MeshStandardNodeMaterial>()
    const bindAuthoredPbr = (key: string, src: THREE.MeshStandardMaterial, finish: 'metal' | 'mineral' | 'paint' | 'cmu') => {
      const cached = authoredMats.get(key)
      if (cached) return cached
      // Keep the Blender/GLB linear tint and PBR factors; a shared grey metal or
      // limestone shader would erase the patina, blue CMU and teal seating.
      const mat = new THREE.MeshStandardNodeMaterial({
        name: key,
        color: src.color.clone(),
        roughness: src.roughness,
        metalness: src.metalness
      })
      const wallUv = metricWallUv(1, 1)
      const grain = tslFbm3(wallUv.mul(finish === 'metal' ? vec2(3, 80) : vec2(28, 28)))
      const amplitude = finish === 'mineral' || finish === 'cmu' ? 0.12 : 0.035
      let tone = color(src.color).mul(float(1).add(grain.sub(0.5).mul(amplitude)))
      // Gare du Palais. Its metal ribs are modelled, with mottled panels
      // between them. The masonry has wider joints in the carved ashlar.
      const copper = key === 'palais_copper'
      const ashlar = key === 'palais_ashlar'
      const masonry = ashlar || key === 'palais_brick'
      if (copper || masonry) {
        const wash = tslFbm3(wallUv.mul(vec2(1.23, 0.46)))
        const flecks = tslFbm3(wallUv.mul(6.2))
        const relief = wash.sub(0.5).mul(0.14).add(flecks.sub(0.5).mul(0.08))
        const tangent = vec3(normalLocal.z, 0, normalLocal.x.negate())
        mat.normalNode = transformNormalToView(normalLocal.add(tangent.mul(relief))
          .add(normalLocal.cross(tangent).mul(flecks.sub(0.5).mul(0.11))).normalize())
        mat.roughnessNode = applyWeatherWetnessRoughness(
          float(src.roughness).add(relief.mul(1.7)).clamp(0.1, 0.98),
          { uWetness: this.uWetness, wetRoughMin: 0.19, wetRoughMax: 0.37 }
        )
        if (copper) {
          const sheet = floor(wallUv.x.div(0.78))
          const stain = fract(sin(sheet.mul(45.93)).mul(711.2)).sub(0.5)
          const patina = wash.mul(0.64).add(stain.mul(0.18)).add(0.17).clamp(0, 1)
          tone = mix(color('#345957'), color('#83a99f'), patina).mul(flecks.mul(0.16).add(0.92))
        } else {
          const course = wallUv.y.div(ashlar ? 0.42 : 0.102)
          const row = floor(course)
          const joint = wallUv.x.div(ashlar ? 0.85 : 0.265).add(row.mul(0.5))
          const variation = fract(sin(floor(joint).mul(52.1).add(row.mul(37.7))).mul(917.51))
          const stone = color(src.color).mul(variation.mul(0.26).add(0.86))
          const mask = smoothstep(float(0.015), float(0.065), fract(joint))
            .mul(smoothstep(float(0.01), float(0.095), fract(course)))
          const visible = float(1).sub(smoothstep(float(0.16), float(0.68), fwidth(course)))
          const bed = ashlar ? color('#967f66') : color('#bba383')
          tone = mix(color(src.color), mix(bed, stone, mask), visible)
            .mul(wash.mul(0.34).add(0.83)).mul(flecks.mul(0.20).add(0.9))
        }
      }
      if (finish === 'cmu') {
        // Painted 400 x 200 mm block courses, with recessed joints in the same blue.
        const row = floor(wallUv.y.div(0.2))
        const u = wallUv.x.div(0.4).add(row.mul(0.5))
        const joint = smoothstep(float(0.025), float(0.025).add(fwidth(u)), fract(u))
          .mul(smoothstep(float(0.035), float(0.035).add(fwidth(wallUv.y).div(0.2)), fract(wallUv.y.div(0.2))))
        tone = tone.mul(mix(float(0.78), float(1), joint))
      }
      mat.colorNode = applyWeatherWetnessAlbedo(tone, { uWetness: this.uWetness, darkenStrength: 0.16 })
      if (!mat.roughnessNode) mat.roughnessNode = applyWeatherWetnessRoughness(
        float(src.roughness).add(grain.sub(0.5).mul(amplitude)).clamp(0.04, 1),
        { uWetness: this.uWetness, wetRoughMin: 0.18, wetRoughMax: 0.32 }
      )
      authoredMats.set(key, mat)
      return mat
    }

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
      else if (key === 'chi_amtrak_blue' || /_amtrak_blue$/.test(key)) bound = this.amtrakBlueMat
      else if (key === 'clock_face') bound = this.clockMat
      else if (key === 'sign_board' || key === 'departure_board') bound = signMat ?? this.ironMat
      else if (key === 'cedar_warm' || key === 'pointe_cedar' || key === 'timber_dark' || key === 'pointe_timber') {
        bound = bindAuthoredPbr(key, src as THREE.MeshStandardMaterial, 'paint')
      } else if (key === 'palais_copper' || key === 'alb_copper' || key === 'roc_copper' || key === 'syr_trim' ||
        key === 'cle_white_steel' || key === 'tol_vault_roof' || key === 'tol_verdigris' ||
        key === 'sb_aluminum' || key === 'sb_white_trim') {
        bound = bindAuthoredPbr(key, src as THREE.MeshStandardMaterial, 'metal')
        overheadMeshes.push(obj)
      } else if (key === 'palais_brick' || key === 'palais_ashlar' || key === 'erie_terra' || key === 'sb_buff_tan') {
        bound = bindAuthoredPbr(key, src as THREE.MeshStandardMaterial, 'mineral')
      } else if (key === 'sb_cmu_blue') {
        bound = bindAuthoredPbr(key, src as THREE.MeshStandardMaterial, 'cmu')
      } else if (key === 'sb_teal_seat') {
        bound = bindAuthoredPbr(key, src as THREE.MeshStandardMaterial, 'paint')
      } else if (/_brick$/.test(key)) {
        const srcCol = (src as THREE.MeshStandardMaterial | undefined)?.color
        if (srcCol) obj.userData.heroBaseColor = srcCol.clone()
        bound = this.heroBrickMat
      } else if (/_(limestone|trim_stone|stone|concrete)$/.test(key)) {
        const srcCol = (src as THREE.MeshStandardMaterial | undefined)?.color
        if (srcCol) obj.userData.heroBaseColor = srcCol.clone()
        bound = this.heroLimestoneMat
      } else if (/_(glass|glazing|glass_block)$/.test(key)) {
        bound = this.heroWindowMat
      } else if (/_(bronze|dark_steel)$/.test(key)) {
        const srcCol = (src as THREE.MeshStandardMaterial | undefined)?.color
        if (srcCol) obj.userData.heroBaseColor = srcCol.clone()
        bound = this.heroIronMat
      }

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

    if (overheadMeshes.length > 0 && canopyLights.length > 0) {
      for (let i = 0; i < canopyLights.length; i++) {
        clampCanopyLightUnderSoffit(canopyLights[i], overheadMeshes, PLATFORM_TOP_Y)
      }
    }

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

    const sites = heroRoot.userData.platformSites ??
      (desc && desc.stationTier === 'regional' && northeast(stationId) ? heroSites(heroRoot, desc.platformSide) : [])
    const removeProps = sites.length ? bindNortheastPlatform(heroRoot, sites, this.assets) : undefined
    return () => {
      removeProps?.()
      if (signMat) this.corridorSignMats.delete(signMat)
      const cur = this.heroOverrides.get(stationId)
      if (cur?.signMat === signMat && cur?.pidBoard === pidBoard) {
        this.heroOverrides.delete(stationId)
        this.lastTravelerStationIdx = -1
      }
      pidBoard?.dispose()
      signMat?.dispose()
      signTex?.dispose()
      for (const mat of authoredMats.values()) mat.dispose()
      authoredMats.clear()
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

    const isArcticStation = desc.settlementScale === 'arctic-hub' || desc.stationId === 'iqaluit' || desc.stationId === 'pangnirtung'
    const styleModels =
      isArcticStation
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
      worldAnchor: desc.stationId === 'boston-south'
        ? southOrigin(smp.worldPos, smp.flatLeft).sub(this.spline.originOffset)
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
      const yardTrack = trackMaterials(sleeperKindAtS(desc.stopS))
      const yardMats: YardArchitectMaterials = {
        signalRedMat: this.swissRedMat,
        stoneMat: this.stoneMat,
        safetyYellowMat: this.safetyYellowMat,
        timberDarkMat: this.timberDarkMat,
        yardSleeperMat: yardTrack.sleeper,
        yardTrackBedMat: yardTrack.bed, yardRailMat: yardTrack.rail,
        yardBallastMat: yardTrack.ballast,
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
      const surveyedYard = desc.stationId === 'boston-south' || desc.stationId === 'quebec-city'
      const heroOwnsSidingZone = desc.stationId === 'chicago-union'
      const trackLayout = heroOwnsSidingZone
        ? { ...yardLayout, extraTrackLocalXs: [], parkedTrainTrackLocalX: null }
        : yardLayout
      if (!surveyedYard && !heroOwnsSidingZone) buildStationYardTracksAndGantries(
        staticRoot,
        trackLayout,
        yardMats,
        {
          stopS: desc.stopS,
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
          isHero,
          electric: hasOverheadLine(desc.stopS),
          overheadFaces: stationPacksIfReady()?.entry(desc.stationId)?.yardCeilings,
          extraTracks: desc.stationId === 'zurich-hb' ? ZURICH_SURVEYED_TRACKS : undefined,
          throughContinuationStartZ: isThroughReverse ? foldMaxZ : undefined
        }
      )
      if (!isHero) {
        buildGrandTrainShed(staticRoot, desc, yardLayout, yardMats)
      }
      if (!surveyedYard && !heroOwnsSidingZone && yardLayout.parkedTrainTrackLocalX !== null) {
        const spec = resolveRegionalParkedTrainSpec(desc.country, desc.continentBand)
        const trackX = yardLayout.parkedTrainTrackLocalX
        const now = this.trainExteriors?.hasModels(spec)
        this.withParkedTrain(spec, (exterior) => {
          if (group.userData.disposed) return
          const parked = buildParkedNeighborTrain(trackX, spec, exterior)
          const show = () => {
            if (group.userData.disposed) return disposeParkedCars(parked)
            parked.visible = !this.trainsInYard.has(desc.stationId)
            group.add(parked)
          }
          if (!now && this.asyncCompile) this.asyncCompile(parked, true).then(show, show)
          else show()
        })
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

      if (usesStreetStation(desc.stationId) && desc.stationId !== 'iqaluit' && desc.stationId !== 'pangnirtung' && !POLAR_NUNAVIK_STATIONS.has(desc.stationId)) {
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
          new THREE.Vector3(canopyColX - sideSign * 0.4, PLATFORM_TOP_Y + 2.45, -18),
          new THREE.Vector3(canopyColX - sideSign * 0.4, PLATFORM_TOP_Y + 2.45, 14)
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

      const signTex = createStationSignTexture(desc.stationId, desc, true)
      job.signTexture = signTex
      // Use standard map + emissiveMap (ZERO per-station custom TSL node graph!) so ALL stations
      // hit the exact same WebGPU shader pipeline compiled at boot -> ZERO 300ms mid-cruise stalls!
      const signMat = new THREE.MeshStandardNodeMaterial({
        color: '#ffffff',
        map: signTex,
        emissive: '#ffffff',
        emissiveMap: signTex,
        emissiveIntensity: desc.stationStyle === 'cn-hsr-canopy' ? 0.56 : Math.min(0.56, this.uLampGlow.value * 0.38),
        roughness: 0.24,
        metalness: 0.14
      })
      signMat.userData.chunkOwned = true
      job.signMat = signMat
      const isPenn = desc.stationId === 'new-york-penn'
      const isLargeBoard = desc.stationStyle === 'cn-hsr-canopy' || desc.stationStyle === 'jp-concourse' || isPenn
      const signW = isPenn ? 2.56 : isLargeBoard ? 2.86 : 2.18
      const signH = isPenn ? 0.64 : isLargeBoard ? 0.72 : 0.54
      const signX = isPenn ? innerEdgeX + sideSign * 2.15 : isLargeBoard ? innerEdgeX + sideSign * 2.15 : canopyColX - sideSign * 1.84
      const signY = PLATFORM_TOP_Y + (isPenn ? 2.88 : isLargeBoard ? 3.12 : 2.84)
      const signZ = 0.6
      const addHangingBoard = (bx: number, by: number, bz: number, faceWindow: boolean, topY: number) => {
        const bW = faceWindow ? 0.08 : signW
        const bD = faceWindow ? signW : 0.08
        const board = new THREE.Mesh(new THREE.BoxGeometry(signW, signH, 0.08), signMat)
        board.position.set(bx, by, bz)
        if (faceWindow) board.rotation.y = Math.PI * 0.5
        group.add(board)

        const fTop = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.08, 0.05, bD + 0.08), this.ironMat)
        fTop.position.set(bx, by + signH * 0.5 + 0.015, bz)
        const fBot = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.08, 0.05, bD + 0.08), this.ironMat)
        fBot.position.set(bx, by - signH * 0.5 - 0.015, bz)
        staticRoot.add(fTop, fBot)
        const rH = Math.max(0.35, topY - (by + signH * 0.5))
        for (const off of [-signW * 0.38, signW * 0.38]) {
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, rH, 6), this.ironMat)
          rod.position.set(bx + (faceWindow ? 0 : off), by + signH * 0.5 + rH * 0.5, bz + (faceWindow ? off : 0))
          staticRoot.add(rod)
        }
      }

      const defaultTopY = suzhouHall ? 9.75 : isPenn ? 4.55 : signY + signH * 0.5 + (isLargeBoard ? 3.1 : 0.86)
      addHangingBoard(signX, signY, signZ, false, defaultTopY)

      if (isPenn) {
        // New York Penn underground platform: window-facing & cross-platform tri-band boards along the 188m consist span
        for (const wz of [-102, -74, -46, -18, 12]) {
          addHangingBoard(innerEdgeX + sideSign * 1.95, PLATFORM_TOP_Y + 2.66, wz, true, 4.55)
        }
        addHangingBoard(signX, signY, -32, false, 4.55)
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
        group.add(holder)
      }

      if (usesStreetStation(desc.stationId) && desc.stationId !== 'iqaluit' && desc.stationId !== 'pangnirtung') {
        const houseX = yardLayout.houseLocalX
        const houseGroundY = this.sampleJobLocalGroundY(job, houseX, -3.5)
        const houseAnchor = new THREE.Group()
        houseAnchor.name = 'HeroStationHouse'
        houseAnchor.position.set(houseX, houseGroundY, -3.5)

        if (desc.stationStyle === 'granite-terminal' && desc.stationTier === 'regional' && desc.settlementScale !== 'arctic-hub') {
          // Real-photo Granite Stone Regional Terminal (`03-bergen-stasjon.jpg`) with semicircular arched clock gable!
          const yardTrack = trackMaterials(sleeperKindAtS(desc.stopS))
          buildBergenGraniteTerminal(staticRoot, houseX, houseGroundY, {
            stoneMat: this.stoneMat,
            safetyYellowMat: this.safetyYellowMat,
            timberDarkMat: this.timberDarkMat,
            yardSleeperMat: yardTrack.sleeper,
            yardTrackBedMat: yardTrack.bed, yardRailMat: yardTrack.rail,
            yardBallastMat: yardTrack.ballast,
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
      if (!stepStaticMerge(job.staticMerge, liveMs(STATIC_MERGE_BUDGET_MS))) return null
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
      this.amtrakBlueMat,
      this.sapporoBoardMat,
      this.clockMat,
      this.arcticPanelMat,
      this.brickFacadeMat,
      this.cnCanopyWhiteMat,
      this.parisSteelMat,
      this.heroSandstoneMat,
      this.heroConcreteMat,
      this.heroBrickMat,
      this.heroLimestoneMat,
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
      ...this.travelerCoatMats
    ])
    const disposedGeoms = new Set<THREE.BufferGeometry>()
    const disposedMats = new Set<THREE.Material>()
    for (const o of st.group.children) if (o.userData.parkedModelId) disposeParkedCars(o)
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
    this.clockTex?.dispose()
    this.sapporoBoardTex?.dispose()
    disposeObject3D(this.group)
  }
}
