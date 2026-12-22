import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import {
  abs,
  attribute,
  cameraPosition,
  color,
  cross,
  float,
  fract,
  fwidth,
  max,
  mix,
  modelWorldMatrix,
  positionGeometry,
  positionWorld,
  pow,
  smoothstep,
  uniform,
  uv,
  vec3,
  vec4
} from 'three/tsl'
import { DOUBLE_TRACK_CENTER_LAT_M, DOUBLE_TRACK_SPACING_M, getLegAtDistance } from '../GlobalRailNetwork'
import { TERMINUS_CAR_COUNT, TERMINUS_CAR_PITCH_M } from '../terminus'
import { computeViaductFactor, MIN_CURVE_RADIUS_M, type SplineSample } from '../WorldSpline'

// ── Shared Near-Ground Railway Continuity Contracts ────────────────────────────────────────────

/** Near hero catenary band: full sculpted 27-box Warren lattice portals around the train. */
export const CATENARY_NEAR_AHEAD_M = 270
/** Minimum guaranteed continuous reach of the far ultra-low-poly catenary mast queue ahead of the train. */
export const CATENARY_FAR_MIN_AHEAD_M = 800
/** Maximum continuous catenary mast queue reach matching the adaptive rail spine. */
export const CATENARY_FAR_MAX_AHEAD_M = 2400
/** Longitudinal spacing between double-track catenary portals (s mod 60 = 15, 45). */
export const CATENARY_MAST_PITCH_M = 30

/** Physical overhead wire half-width up close (40 mm visual span). */
export const WIRE_PHYSICAL_HALF_WIDTH_M = 0.02
/** Minimum screen-space wire thickness in pixels (>= 1.0 px core + soft AA fringe). */
export const WIRE_MIN_SCREEN_PX = 2.0
/** Camera-to-wire distance where smooth alpha fade-out begins (full opacity <= 180 m). */
export const WIRE_FADE_START_M = 180
/** Camera-to-wire distance where wire reaches alpha 0 (within 250–350 m reach target). */
export const WIRE_FADE_END_M = 340
/** Wire geometry spans strictly past WIRE_FADE_END_M so wires never snap off abruptly in mid-air. */
export const WIRE_GEOM_BACK_M = 360
export const WIRE_GEOM_AHEAD_M = 380

/** Chain-link fence diamond mesh -> non-cutout translucent grey continuous ribbon transition. */
export const FENCE_MESH_FADE_START_M = 24
export const FENCE_RIBBON_SOLID_M = 40
export const FENCE_FADE_OUT_START_M = 260
export const FENCE_FADE_OUT_END_M = 420
export const FENCE_LATERAL_OFFSET_M = 4.65
export const FENCE_HEIGHT_M = 1.65
export const FENCE_EMBED_M = 0.14
// The chunk follows the train reference. After a reversal even the lounge is 283 m behind it.
export const FENCE_BACK_M = FENCE_FADE_OUT_END_M + TERMINUS_CAR_COUNT * TERMINUS_CAR_PITCH_M
export const FENCE_AHEAD_M = 420
export const FENCE_STEP_M = 4

/** Bridge & embankment continuous longitudinal handrail + near-only faded stanchions. */
export const GUARDRAIL_BACK_M = 260
export const GUARDRAIL_AHEAD_M = 620
export const GUARDRAIL_STEP_M = 4
export const GUARDRAIL_POST_FADE_START_M = 32
export const GUARDRAIL_POST_FADE_END_M = 58
export const EMBANKMENT_GUARDRAIL_MIN_DROP_M = 1.35

// Hold the deck across all seats and camera glides, independent of view direction.
// 620 m chord + eye and shoulder offsets, converted to arc on the tightest regular bend.
// Allow ±350 m eye offset, a 60 m chunk plus four ticks at 200 km/h (72 m), and one cell.
const bendDiameter = 2 * MIN_CURVE_RADIUS_M
const bridgeArc = bendDiameter * Math.asin((GUARDRAIL_AHEAD_M + 4 + 14) / bendDiameter)
// WorldStreamer retires rear structures one chunk before pooled props refresh.
const BRIDGE_BACK_M = 960 - 60
const BRIDGE_AHEAD_M = Math.ceil((350 + 72 + bridgeArc) / GUARDRAIL_STEP_M) * GUARDRAIL_STEP_M + GUARDRAIL_STEP_M

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v
}

function smoothstepCpu(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0))
  return t * t * (3 - 2 * t)
}

/** Classify whether a mast at signed offset `dsFromCenterM` uses near sculpted or far low-poly geometry. */
export function classifyCatenaryMastTier(dsFromCenterM: number): 'near' | 'far' | 'none' {
  if (!Number.isFinite(dsFromCenterM)) return 'none'
  if (Math.abs(dsFromCenterM) <= CATENARY_NEAR_AHEAD_M) return 'near'
  if (dsFromCenterM >= -960 && dsFromCenterM <= CATENARY_FAR_MAX_AHEAD_M) return 'far'
  return 'none'
}

export interface WireContinuityEval {
  halfWidthM: number
  screenPx: number
  coverage: number
  distanceFade: number
  alpha: number
}

/**
 * Pure CPU mirror of the WebGPU/TSL overhead wire shader (`PooledCatenaryWire`):
 * - Enforces a screen-space `>= 1 px` width floor (`WIRE_MIN_SCREEN_PX = 1.25 px`)
 * - Applies energy-conserving coverage attenuation when expanded
 * - Applies strictly monotonic distance alpha fade across `180..340 m` (zero hard cutoff before `380 m`)
 */
export function evaluateWireContinuity(
  distanceM: number,
  metersPerPxAt1m = 0.00075
): WireContinuityEval {
  const d = Math.max(0.1, Number.isFinite(distanceM) ? distanceM : 0.1)
  const pxScale = Math.max(1e-6, metersPerPxAt1m)
  const minHalfW = d * pxScale * (WIRE_MIN_SCREEN_PX * 0.5)
  const halfWidthM = Math.max(WIRE_PHYSICAL_HALF_WIDTH_M, minHalfW)
  const screenPx = (halfWidthM * 2) / (d * pxScale)
  const coverage = Math.max(0.34, Math.min(1.0, Math.pow(WIRE_PHYSICAL_HALF_WIDTH_M / halfWidthM, 0.35)))
  const distanceFade = 1.0 - smoothstepCpu(WIRE_FADE_START_M, WIRE_FADE_END_M, d)
  return {
    halfWidthM,
    screenPx,
    coverage,
    distanceFade,
    alpha: coverage * distanceFade
  }
}

export interface FenceContinuityEval {
  /** 1 near (< 24 m), smoothly dropping to 0 by 40 m. */
  diamondWeight: number
  /** 0 near (< 24 m), smoothly reaching 1 at 40 m+ (translucent grey continuous ribbon). */
  ribbonWeight: number
  /** Effective opacity of the non-cutout translucent grey ribbon. */
  ribbonOpacity: number
  /** Far fade multiplier (1 up to 260 m, 0 at 420 m). */
  farFade: number
  /** Always false: zero alphaTest cutout aliasing/moiré. */
  usesAlphaTestCutout: false
}

/**
 * Pure CPU mirror of the WebGPU/TSL chain-link fence shader:
 * Smoothly transitions from anti-aliased diamond mesh (`< 40 m`) to a non-cutout translucent grey
 * continuous ribbon (`>= 40 m`) that blends softly into the ballast/embankment without moiré flash.
 */
export function evaluateFenceContinuity(distanceM: number): FenceContinuityEval {
  const d = Math.max(0, Number.isFinite(distanceM) ? distanceM : 0)
  const ribbonWeight = smoothstepCpu(FENCE_MESH_FADE_START_M, FENCE_RIBBON_SOLID_M, d)
  const diamondWeight = 1.0 - ribbonWeight
  const farFade = 1.0 - smoothstepCpu(FENCE_FADE_OUT_START_M, FENCE_FADE_OUT_END_M, d)
  const ribbonOpacity = 0.46 * ribbonWeight * farFade
  return {
    diamondWeight,
    ribbonWeight,
    ribbonOpacity,
    farFade,
    usesAlphaTestCutout: false
  }
}

export interface GuardrailContinuityEval {
  /** Longitudinal handrail remains unbroken across the entire visible bridge/embankment span. */
  handrailContinuous: boolean
  /** Solid continuous longitudinal handrail visibility in [0, 1]. */
  handrailOpacity: number
  /** Near-only vertical stanchion weight (1 close up, 0 beyond 58 m -> zero post pop-in ahead!). */
  postDetailWeight: number
}

/**
 * Pure CPU mirror of the bridge & embankment guardrail continuity contract:
 * Keeps the longitudinal handrail line continuous out to `620 m` while dissolving dense vertical
 * stanchion posts smoothly across `32..58 m` so posts never pop in ahead of the train.
 */
export function evaluateGuardrailContinuity(distanceM: number): GuardrailContinuityEval {
  const d = Math.max(0, Number.isFinite(distanceM) ? distanceM : 0)
  const handrailContinuous = d <= GUARDRAIL_AHEAD_M
  const postDetailWeight = 1.0 - smoothstepCpu(GUARDRAIL_POST_FADE_START_M, GUARDRAIL_POST_FADE_END_M, d)
  return {
    handrailContinuous,
    handrailOpacity: handrailContinuous ? 1.0 : 0.0,
    postDetailWeight
  }
}

// ── Runtime WebGPU/TSL Continuity Context & Geometry Builders ──────────────────────────────────

export interface RailwayContinuityContext {
  sampleLocal(s: number): SplineSample
  track2LateralM(s: number): number
  sampleGroundY?(smp: SplineSample, lat: number): number
  nearLevelCrossing?(s: number): boolean
  insideCity?(s: number, wx: number, wz: number): boolean
  isTerminusReturn?(s: number): boolean
  catenarySteelMat?: THREE.Material
}

const MAST_LEFT_X = 2.85
const MAST_RIGHT_X = -DOUBLE_TRACK_SPACING_M - 2.85
const MAX_FAR_MASTS = 128

function buildFarLowPolyMastGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const midX = (MAST_LEFT_X + MAST_RIGHT_X) * 0.5
  const spanW = MAST_LEFT_X - MAST_RIGHT_X + 0.36
  for (const cx of [MAST_LEFT_X, MAST_RIGHT_X]) {
    const col = new THREE.BoxGeometry(0.28, 8.15, 0.28)
    col.translate(cx, 3.22, 0)
    parts.push(col)
  }
  const beam = new THREE.BoxGeometry(spanW, 0.28, 0.22)
  beam.translate(midX, 6.67, 0)
  parts.push(beam)
  const merged = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  return merged ?? new THREE.BoxGeometry(0.28, 8.15, 0.28)
}

function createCatenaryWireMaterial(uWirePxScale: THREE.UniformNode<'float', number>): THREE.MeshBasicNodeMaterial {
  const mat = new THREE.MeshBasicNodeMaterial({
    color: '#252d36',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  mat.name = 'PooledCatenaryWireMat'
  const wireSide = attribute('aWireSide', 'float')
  const wireTan = attribute('aWireTangent', 'vec3')
  const wireWorldCenter = modelWorldMatrix.mul(vec4(positionGeometry, float(1.0))).xyz
  const wireToVert = wireWorldCenter.sub(cameraPosition)
  const wireVertDist = wireToVert.length().max(0.1)
  const wireViewDir = wireToVert.div(wireVertDist)
  const wireRawCross = cross(wireViewDir, wireTan)
  const wireCrossLen = wireRawCross.length()
  const wireSideAxis = wireCrossLen.greaterThan(1e-4).select(
    wireRawCross.div(wireCrossLen.max(1e-4)),
    vec3(0, 1, 0)
  )
  const wirePhysHalfW = float(WIRE_PHYSICAL_HALF_WIDTH_M)
  const wireExpandedHalfW = max(wirePhysHalfW, wireVertDist.mul(uWirePxScale).mul(WIRE_MIN_SCREEN_PX * 0.5))
  mat.positionNode = positionGeometry.add(wireSideAxis.mul(wireSide.mul(wireExpandedHalfW)))

  const wireFragDist = positionWorld.sub(cameraPosition).length()
  const wireFragExpandedHalfW = max(wirePhysHalfW, wireFragDist.mul(uWirePxScale).mul(WIRE_MIN_SCREEN_PX * 0.5))
  const wireCoverage = pow(wirePhysHalfW.div(wireFragExpandedHalfW), float(0.35)).clamp(0.34, 1.0)
  const wireEdgeAA = smoothstep(float(1.0), float(0.45), abs(wireSide))
  const wireDistFade = float(1.0).sub(smoothstep(float(WIRE_FADE_START_M), float(WIRE_FADE_END_M), wireFragDist))
  mat.colorNode = mix(
    color('#181e26'),
    color('#465260'),
    smoothstep(float(110.0), float(330.0), wireFragDist).mul(0.55)
  )
  mat.opacityNode = wireEdgeAA.mul(wireCoverage).mul(wireDistFade)
  return mat
}

function createChainLinkFenceMaterial(): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    roughness: 0.84,
    metalness: 0.08
  })
  mat.name = 'TracksideChainLinkFenceMat'

  const dist = positionWorld.sub(cameraPosition).length()
  const uvNode = uv()
  // uv.x = arc-length metres along the fence, uv.y = 0 (bottom) .. 1 (top)
  const du = uvNode.x.mul(5.8)
  const dv = uvNode.y.mul(FENCE_HEIGHT_M * 5.8)

  // Anti-aliased diagonal chain-link diamond lattice (strictly near < 40 m)
  const diagA = du.add(dv)
  const diagB = du.sub(dv)
  const fwA = fwidth(diagA).mul(0.85).max(0.035)
  const fwB = fwidth(diagB).mul(0.85).max(0.035)
  const dA = abs(fract(diagA).sub(0.5))
  const dB = abs(fract(diagB).sub(0.5))
  const wireA = float(1.0).sub(smoothstep(float(0.075), float(0.075).add(fwA), dA))
  const wireB = float(1.0).sub(smoothstep(float(0.075), float(0.075).add(fwB), dB))
  const diamondMask = max(wireA, wireB)

  // Galvanized top/bottom tension rails + clean tubular fence posts every 3.2 m (near only)
  const topRail = smoothstep(float(0.91), float(0.95), uvNode.y)
  const botRail = float(1.0).sub(smoothstep(float(0.04), float(0.08), uvNode.y))
  const postPhase = abs(fract(uvNode.x.div(3.2)).sub(0.5))
  const postMask = float(1.0).sub(smoothstep(float(0.02), float(0.038), postPhase))
  const nearAlpha = max(diamondMask.mul(0.78), max(max(topRail, botRail).mul(0.92), postMask.mul(0.92)))

  // Smoothly transition across 24..40 m into a uniform non-cutout translucent grey continuous ribbon
  const ribbonT = smoothstep(float(FENCE_MESH_FADE_START_M), float(FENCE_RIBBON_SOLID_M), dist)
  const edgeSoft = smoothstep(float(0.0), float(0.08), uvNode.y).mul(
    float(1.0).sub(smoothstep(float(0.96), float(1.0), uvNode.y).mul(0.25))
  )
  const farRibbonAlpha = mix(float(0.46), float(0.64), topRail).mul(edgeSoft)
  const farFade = float(1.0).sub(smoothstep(float(FENCE_FADE_OUT_START_M), float(FENCE_FADE_OUT_END_M), dist))

  // Neutral steel-grey near -> soft ballast/embankment-blended grey beyond 40 m (zero bright-white moiré!)
  mat.colorNode = mix(color('#9ca4ac'), color('#84898f'), ribbonT)
  mat.opacityNode = mix(nearAlpha, farRibbonAlpha, ribbonT).mul(farFade)
  return mat
}

function createGuardrailHandrailMaterial(): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({
    color: '#535c66',
    roughness: 0.44,
    metalness: 0.56,
    side: THREE.DoubleSide
  })
  mat.name = 'TracksideGuardrailHandrailMat'
  const dist = positionWorld.sub(cameraPosition).length()
  // Softly blend metallic contrast into calm architectural steel-grey at distance so the handrail line stays unbroken
  mat.colorNode = mix(color('#535c66'), color('#66707a'), smoothstep(float(80.0), float(420.0), dist).mul(0.55))
  return mat
}

function createGuardrailPostsMaterial(): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({
    color: '#767d85',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    roughness: 0.56,
    metalness: 0.42
  })
  mat.name = 'TracksideGuardrailPostsMat'
  const dist = positionWorld.sub(cameraPosition).length()
  const uvNode = uv()
  // Clean vertical stanchions every 3.6 m, fading cleanly to 0 across 32..58 m (zero pop-in ahead!)
  const postPhase = abs(fract(uvNode.x.div(3.6)).sub(0.5))
  const fw = fwidth(uvNode.x.div(3.6)).mul(0.75).max(0.008)
  const postMask = float(1.0).sub(smoothstep(float(0.016), float(0.016).add(fw), postPhase))
  const postFade = float(1.0).sub(smoothstep(float(GUARDRAIL_POST_FADE_START_M), float(GUARDRAIL_POST_FADE_END_M), dist))
  mat.opacityNode = postMask.mul(postFade).mul(0.92)
  return mat
}

interface GuardrailRunPoint {
  s: number
  lat: number
  baseY: number
  topY: number
  midY: number
}

/**
 * Dynamic pooled near-ground continuity layer loaded inside the lazy `trackside` chunk:
 * 1. `TracksideChainLinkFence`: 1 draw call non-cutout diamond -> 40 m+ translucent grey ribbon.
 * 2. `TracksideGuardrailHandrail`: 1 draw call unbroken longitudinal dual-rail bridge & embankment handrail.
 * 3. `TracksideGuardrailPosts`: 1 draw call near-only (`<= 58 m`) smoothly faded vertical stanchions.
 */
export class RailwayContinuitySystem {
  readonly group = new THREE.Group()
  private readonly fallbackMastMat: THREE.MeshStandardNodeMaterial
  private readonly farMastGeom: THREE.BufferGeometry
  private readonly farMastMesh: THREE.InstancedMesh
  private readonly uWirePxScale = uniform(0.00075)
  private readonly wireMat: THREE.MeshBasicNodeMaterial
  private readonly wireMesh: THREE.Mesh
  private readonly fenceMat: THREE.MeshStandardNodeMaterial
  private readonly handrailMat: THREE.MeshStandardNodeMaterial
  private readonly postsMat: THREE.MeshStandardNodeMaterial

  private readonly fenceMesh: THREE.Mesh
  private readonly handrailMesh: THREE.Mesh
  private readonly postsMesh: THREE.Mesh

  private readonly maxFenceSegs = Math.ceil((FENCE_BACK_M + FENCE_AHEAD_M) / FENCE_STEP_M) * 2 + 16
  private readonly maxGuardSegs = 2 * (Math.ceil((BRIDGE_BACK_M + BRIDGE_AHEAD_M) / GUARDRAIL_STEP_M) + 1)
  private readonly maxWireQuads = Math.ceil((WIRE_GEOM_BACK_M + WIRE_GEOM_AHEAD_M) / 4 + 4) * 4

  private readonly scratchPos = new THREE.Vector3()
  private readonly scratchFwd = new THREE.Vector3()
  private readonly scratchLeft = new THREE.Vector3()
  private readonly scratchUp = new THREE.Vector3(0, 1, 0)
  private readonly scratchBasis = new THREE.Matrix4()
  private readonly scratchMat = new THREE.Matrix4()

  constructor() {
    this.group.name = 'RailwayContinuity'
    this.fallbackMastMat = new THREE.MeshStandardNodeMaterial({ color: '#434d58', roughness: 0.55, metalness: 0.65 })
    this.farMastGeom = buildFarLowPolyMastGeometry()
    this.farMastMesh = new THREE.InstancedMesh(this.farMastGeom, this.fallbackMastMat, MAX_FAR_MASTS)
    this.farMastMesh.name = 'PooledCatenaryMastsFar'
    this.farMastMesh.count = 0
    this.farMastMesh.visible = false
    this.farMastMesh.frustumCulled = false
    this.farMastMesh.castShadow = false
    this.farMastMesh.receiveShadow = false

    this.wireMat = createCatenaryWireMaterial(this.uWirePxScale)
    this.wireMesh = this.allocateWireRibbonMesh()

    this.fenceMat = createChainLinkFenceMaterial()
    this.handrailMat = createGuardrailHandrailMaterial()
    this.postsMat = createGuardrailPostsMaterial()

    this.fenceMesh = this.allocateRibbonMesh(this.maxFenceSegs, this.fenceMat, 'TracksideChainLinkFence')
    // 2 rails (top + mid) × 3 visible faces (top, outer, inner) = 6 quads per longitudinal step
    this.handrailMesh = this.allocateRibbonMesh(this.maxGuardSegs * 6, this.handrailMat, 'TracksideGuardrailHandrail')
    this.postsMesh = this.allocateRibbonMesh(this.maxGuardSegs, this.postsMat, 'TracksideGuardrailPosts')

    this.group.add(this.farMastMesh, this.wireMesh, this.fenceMesh, this.handrailMesh, this.postsMesh)
  }

  private allocateWireRibbonMesh(): THREE.Mesh {
    const maxQuads = this.maxWireQuads
    const positions = new Float32Array(maxQuads * 4 * 3)
    const tangents = new Float32Array(maxQuads * 4 * 3)
    const sides = new Float32Array(maxQuads * 4)
    const indices = new Uint32Array(maxQuads * 6)
    for (let q = 0; q < maxQuads; q++) {
      const v0 = q * 4
      const i0 = q * 6
      indices[i0] = v0
      indices[i0 + 1] = v0 + 1
      indices[i0 + 2] = v0 + 2
      indices[i0 + 3] = v0 + 1
      indices[i0 + 4] = v0 + 3
      indices[i0 + 5] = v0 + 2
    }
    const geom = new THREE.BufferGeometry()
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geom.setAttribute('aWireTangent', new THREE.BufferAttribute(tangents, 3))
    geom.setAttribute('aWireSide', new THREE.BufferAttribute(sides, 1))
    geom.setIndex(new THREE.BufferAttribute(indices, 1))
    geom.setDrawRange(0, 0)
    const mesh = new THREE.Mesh(geom, this.wireMat)
    mesh.name = 'PooledCatenaryWire'
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.castShadow = false
    mesh.receiveShadow = false
    return mesh
  }

  updateCamera(camera?: THREE.Camera): void {
    if (camera instanceof THREE.PerspectiveCamera) {
      const vh = typeof window !== 'undefined' ? Math.max(480, window.innerHeight) : 800
      this.uWirePxScale.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5))) / vh
    }
  }

  private allocateRibbonMesh(maxQuads: number, mat: THREE.Material, name: string): THREE.Mesh {
    const geom = new THREE.BufferGeometry()
    const pos = new Float32Array(maxQuads * 4 * 3)
    const norm = new Float32Array(maxQuads * 4 * 3)
    const uvs = new Float32Array(maxQuads * 4 * 2)
    const indices = new Uint32Array(maxQuads * 6)
    for (let q = 0; q < maxQuads; q++) {
      const v0 = q * 4
      const i0 = q * 6
      indices[i0] = v0
      indices[i0 + 1] = v0 + 1
      indices[i0 + 2] = v0 + 2
      indices[i0 + 3] = v0 + 1
      indices[i0 + 4] = v0 + 3
      indices[i0 + 5] = v0 + 2
    }
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geom.setAttribute('normal', new THREE.BufferAttribute(norm, 3))
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geom.setIndex(new THREE.BufferAttribute(indices, 1))
    geom.setDrawRange(0, 0)
    const mesh = new THREE.Mesh(geom, mat)
    mesh.name = name
    mesh.visible = false
    mesh.frustumCulled = false
    mesh.castShadow = false
    mesh.receiveShadow = false
    return mesh
  }

  private pushQuad(
    pos: Float32Array,
    norm: Float32Array,
    uvs: Float32Array,
    quadIdx: number,
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    nx: number, ny: number, nz: number,
    u0: number, v0: number, u1: number, v1: number
  ): void {
    const p = quadIdx * 12
    pos[p] = ax; pos[p + 1] = ay; pos[p + 2] = az
    pos[p + 3] = bx; pos[p + 4] = by; pos[p + 5] = bz
    pos[p + 6] = cx; pos[p + 7] = cy; pos[p + 8] = cz
    pos[p + 9] = dx; pos[p + 10] = dy; pos[p + 11] = dz
    for (let k = 0; k < 4; k++) {
      const np = p + k * 3
      norm[np] = nx; norm[np + 1] = ny; norm[np + 2] = nz
    }
    const u = quadIdx * 8
    uvs[u] = u0; uvs[u + 1] = v0
    uvs[u + 2] = u1; uvs[u + 3] = v0
    uvs[u + 4] = u0; uvs[u + 5] = v1
    uvs[u + 6] = u1; uvs[u + 7] = v1
  }

  rebuild(centerS: number, ctx: RailwayContinuityContext, minS = centerS - 960): void {
    this.rebuildFarCatenaryMasts(centerS, minS, ctx)
    this.rebuildOverheadWires(centerS, ctx)
    this.rebuildChainLinkFence(centerS, ctx)
    this.rebuildGuardrails(centerS, ctx, minS)
  }

  private rebuildFarCatenaryMasts(centerS: number, minS: number, ctx: RailwayContinuityContext): void {
    if (ctx.catenarySteelMat && this.farMastMesh.material !== ctx.catenarySteelMat) {
      this.farMastMesh.material = ctx.catenarySteelMat
    }
    let farCount = 0
    const firstS = Math.floor(minS / 60) * 60 + 15
    const endS = centerS + CATENARY_FAR_MAX_AHEAD_M + 17
    for (let ms = firstS; ms <= endS; ms += CATENARY_MAST_PITCH_M) {
      if (farCount >= MAX_FAR_MASTS) break
      if (Math.abs(ms - centerS) <= CATENARY_NEAR_AHEAD_M) continue
      if (ctx.isTerminusReturn?.(ms)) continue
      const smp = ctx.sampleLocal(ms)
      if (smp.tunnelFactor > 0.25 || smp.stationFactor > 0.08) continue
      if (smp.viaductFactor > 0.35 && (smp.bridgeVariant === 'steel-truss' || smp.bridgeVariant === 'cable-stayed')) continue
      this.scratchPos.set(smp.pos.x, smp.pos.y - 0.3, smp.pos.z)
      this.scratchFwd.set(smp.tangent.x, 0, smp.tangent.z).normalize()
      this.scratchLeft.crossVectors(this.scratchUp, this.scratchFwd).normalize()
      this.scratchBasis.makeBasis(this.scratchLeft, this.scratchUp, this.scratchFwd)
      this.scratchMat.copy(this.scratchBasis).setPosition(this.scratchPos)
      this.farMastMesh.setMatrixAt(farCount++, this.scratchMat)
    }
    this.farMastMesh.count = farCount
    this.farMastMesh.visible = farCount > 0
    if (farCount > 0) this.farMastMesh.instanceMatrix.needsUpdate = true
  }

  private rebuildOverheadWires(centerS: number, ctx: RailwayContinuityContext): void {
    const geom = this.wireMesh.geometry
    const posAttr = geom.getAttribute('position') as THREE.BufferAttribute
    const tanAttr = geom.getAttribute('aWireTangent') as THREE.BufferAttribute
    const sideAttr = geom.getAttribute('aWireSide') as THREE.BufferAttribute
    const pos = posAttr.array as Float32Array
    const tan = tanAttr.array as Float32Array
    const side = sideAttr.array as Float32Array
    const maxQuads = this.maxWireQuads

    const stepM = 4
    const startS = Math.floor((centerS - WIRE_GEOM_BACK_M) / stepM) * stepM
    const endS = Math.ceil((centerS + WIRE_GEOM_AHEAD_M) / stepM) * stepM
    const messengerY = (s: number, baseY: number): number => {
      const spanU = ((((s - 15) % 30) + 30) % 30) / 15 - 1
      return baseY + 6.38 - 0.18 * (1 - spanU * spanU)
    }

    let quadCount = 0
    const pushWireQuad = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
      if (quadCount >= maxQuads) return
      const dx = bx - ax, dy = by - ay, dz = bz - az
      const len = Math.hypot(dx, dy, dz)
      if (len < 1e-4) return
      const tx = dx / len, ty = dy / len, tz = dz / len
      const p = quadCount * 12
      const sOff = quadCount * 4
      pos[p] = ax; pos[p + 1] = ay; pos[p + 2] = az
      pos[p + 3] = bx; pos[p + 4] = by; pos[p + 5] = bz
      pos[p + 6] = ax; pos[p + 7] = ay; pos[p + 8] = az
      pos[p + 9] = bx; pos[p + 10] = by; pos[p + 11] = bz
      for (let k = 0; k < 4; k++) {
        const tp = p + k * 3
        tan[tp] = tx; tan[tp + 1] = ty; tan[tp + 2] = tz
      }
      side[sOff] = -1; side[sOff + 1] = -1; side[sOff + 2] = 1; side[sOff + 3] = 1
      quadCount++
    }

    let prevSmp: SplineSample | null = null
    for (let s = startS; s <= endS; s += stepM) {
      const smp = ctx.sampleLocal(s)
      if (prevSmp) {
        const isSteelTruss = prevSmp.viaductFactor > 0.35 && prevSmp.bridgeVariant === 'steel-truss'
        if (prevSmp.tunnelFactor <= 0.28 && smp.tunnelFactor <= 0.28 && !isSteelTruss) {
          const t2A = ctx.track2LateralM(prevSmp.s)
          const t2B = ctx.track2LateralM(smp.s)
          for (let ti = 0; ti < 2; ti++) {
            const latA = ti === 0 ? 0 : t2A
            const latB = ti === 0 ? 0 : t2B
            const ax = prevSmp.pos.x + prevSmp.flatRight.x * latA
            const az = prevSmp.pos.z + prevSmp.flatRight.z * latA
            const bx = smp.pos.x + smp.flatRight.x * latB
            const bz = smp.pos.z + smp.flatRight.z * latB
            pushWireQuad(ax, prevSmp.pos.y + 5.65, az, bx, smp.pos.y + 5.65, bz)
            pushWireQuad(ax, messengerY(prevSmp.s, prevSmp.pos.y), az, bx, messengerY(smp.s, smp.pos.y), bz)
          }
        }
      }
      prevSmp = smp
    }

    posAttr.needsUpdate = true
    tanAttr.needsUpdate = true
    sideAttr.needsUpdate = true
    const idxCount = quadCount * 6
    geom.setDrawRange(0, idxCount)
    this.wireMesh.visible = idxCount > 0
  }

  private rebuildChainLinkFence(centerS: number, ctx: RailwayContinuityContext): void {
    const geom = this.fenceMesh.geometry
    const posAttr = geom.getAttribute('position') as THREE.BufferAttribute
    const normAttr = geom.getAttribute('normal') as THREE.BufferAttribute
    const uvAttr = geom.getAttribute('uv') as THREE.BufferAttribute
    const pos = posAttr.array as Float32Array
    const norm = normAttr.array as Float32Array
    const uvs = uvAttr.array as Float32Array

    const startS = Math.floor((centerS - FENCE_BACK_M) / FENCE_STEP_M) * FENCE_STEP_M
    const endS = Math.ceil((centerS + FENCE_AHEAD_M) / FENCE_STEP_M) * FENCE_STEP_M
    // Rebase by whole repeats of both the 3.2 m posts and the 5.8 diamonds per metre.
    const uvOriginS = Math.floor(startS / 1040) * 1040
    // Evaluate each shared centreline knot once. A skipped knot breaks both sides,
    // while city limits and shoulder height still apply independently per side.
    const knots: SplineSample[] = []
    for (let s = startS; s <= endS; s += FENCE_STEP_M) {
      if (ctx.isTerminusReturn?.(s) || ctx.nearLevelCrossing?.(s)) continue
      const smp = ctx.sampleLocal(s)
      if (smp.tunnelFactor > 0.18 || smp.viaductFactor > 0.22 ||
          smp.snowShedFactor > 0.18 || smp.stationFactor > 0.08) continue
      knots.push(smp)
    }
    let quadCount = 0
    for (const side of [-1, 1] as const) {
      let px = 0, py0 = 0, py1 = 0, pz = 0, ps = -Infinity
      for (const smp of knots) {
        const s = smp.s
        const lat = side < 0 ? -FENCE_LATERAL_OFFSET_M : ctx.track2LateralM(s) + FENCE_LATERAL_OFFSET_M
        const wx = smp.worldPos.x + smp.flatRight.x * lat
        const wz = smp.worldPos.z + smp.flatRight.z * lat
        if (ctx.insideCity?.(s, wx, wz)) {
          continue
        }
        const gy = ctx.sampleGroundY ? ctx.sampleGroundY(smp, lat) : smp.pos.y - 0.42
        // Omit submerged water/fjord edges and extreme cliff drops (where embankment guardrail takes over)
        if (gy < 0.35 || smp.pos.y - gy > EMBANKMENT_GUARDRAIL_MIN_DROP_M) {
          continue
        }
        const cx = smp.pos.x + smp.flatRight.x * lat
        const cz = smp.pos.z + smp.flatRight.z * lat
        const cy0 = gy - FENCE_EMBED_M
        const cy1 = gy + FENCE_HEIGHT_M

        if (s - ps === FENCE_STEP_M) {
          const nx = -smp.flatRight.x * side
          const nz = -smp.flatRight.z * side
          this.pushQuad(
            pos, norm, uvs, quadCount++,
            px, py0, pz,
            cx, cy0, cz,
            px, py1, pz,
            cx, cy1, cz,
            nx, 0, nz,
            ps - uvOriginS, 0, s - uvOriginS, 1
          )
        }
        px = cx; py0 = cy0; py1 = cy1; pz = cz; ps = s
      }
    }

    posAttr.needsUpdate = true
    normAttr.needsUpdate = true
    uvAttr.needsUpdate = true
    geom.setDrawRange(0, quadCount * 6)
    this.fenceMesh.visible = quadCount > 0
  }

  private sampleGuardrailPoint(
    s: number,
    side: -1 | 1,
    smp: SplineSample,
    ctx: RailwayContinuityContext
  ): GuardrailRunPoint | null {
    if (smp.tunnelFactor > 0.2 || smp.snowShedFactor > 0.2 || smp.stationFactor > 0.08) return null
    if (ctx.isTerminusReturn?.(s)) return null

    // 1. Open bridges & viaducts (stone-arch, box-girder, cable-stayed — steel-truss has its own truss chords)
    if (smp.viaductFactor > 0.25) {
      if (smp.bridgeVariant === 'steel-truss') return null
      const cLat = DOUBLE_TRACK_CENTER_LAT_M
      if (smp.bridgeVariant === 'box-girder') {
        const lat = cLat + side * 6.12
        const baseY = smp.pos.y + 0.95
        return { s, lat, baseY, topY: baseY + 0.38, midY: baseY + 0.19 }
      }
      if (smp.bridgeVariant === 'cable-stayed') {
        const lat = cLat + side * 5.34
        const baseY = smp.pos.y + 0.94
        return { s, lat, baseY, topY: baseY + 0.38, midY: baseY + 0.19 }
      }
      // Default European stone-arch viaduct: mount cleanly on top of masonry coping (dy = +0.78 m)
      const lat = cLat + side * 5.05
      const baseY = smp.pos.y + 0.78
      return { s, lat, baseY, topY: baseY + 0.50, midY: baseY + 0.26 }
    }

    // 2. High/steep open-line embankments where outer ground drops sharply below the ballast shoulder
    if (ctx.nearLevelCrossing?.(s)) return null
    const lat = side < 0 ? -4.55 : ctx.track2LateralM(s) + 4.55
    const gy = ctx.sampleGroundY ? ctx.sampleGroundY(smp, lat) : smp.pos.y - 0.42
    if (smp.pos.y - gy <= EMBANKMENT_GUARDRAIL_MIN_DROP_M) return null
    const baseY = smp.pos.y - 0.32
    return { s, lat, baseY, topY: baseY + 1.02, midY: baseY + 0.56 }
  }

  private rebuildGuardrails(centerS: number, ctx: RailwayContinuityContext, minS = centerS - 960): void {
    const hGeom = this.handrailMesh.geometry
    const hPosAttr = hGeom.getAttribute('position') as THREE.BufferAttribute
    const hNormAttr = hGeom.getAttribute('normal') as THREE.BufferAttribute
    const hUvAttr = hGeom.getAttribute('uv') as THREE.BufferAttribute
    const hPos = hPosAttr.array as Float32Array
    const hNorm = hNormAttr.array as Float32Array
    const hUvs = hUvAttr.array as Float32Array

    const pGeom = this.postsMesh.geometry
    const pPosAttr = pGeom.getAttribute('position') as THREE.BufferAttribute
    const pNormAttr = pGeom.getAttribute('normal') as THREE.BufferAttribute
    const pUvAttr = pGeom.getAttribute('uv') as THREE.BufferAttribute
    const pPos = pPosAttr.array as Float32Array
    const pNorm = pNormAttr.array as Float32Array
    const pUvs = pUvAttr.array as Float32Array

    const startS = Math.floor((centerS - GUARDRAIL_BACK_M) / GUARDRAIL_STEP_M) * GUARDRAIL_STEP_M
    const endS = Math.ceil((centerS + GUARDRAIL_AHEAD_M) / GUARDRAIL_STEP_M) * GUARDRAIL_STEP_M
    // 900 m is exactly 250 post periods. Keep open-line UVs small without phase jumps.
    const uvOriginS = Math.floor(startS / 900) * 900
    // Outside the train strip, test just the shoulder knot touching each deck end.
    // Its actual drop and all exclusions still go through sampleGuardrailPoint.
    const supported = Math.max(centerS - BRIDGE_BACK_M, minS + 60)
    const first = Math.min(startS, Math.ceil(supported / GUARDRAIL_STEP_M) * GUARDRAIL_STEP_M)
    const last = Math.ceil((centerS + BRIDGE_AHEAD_M) / GUARDRAIL_STEP_M) * GUARDRAIL_STEP_M
    const knots: SplineSample[] = []
    for (let s = first; s <= last; s += GUARDRAIL_STEP_M) {
      if (s < startS || s > endS) {
        const v = computeViaductFactor(s)
        if (v === 0) continue
        if (v <= 0.25 && computeViaductFactor(s - GUARDRAIL_STEP_M) <= 0.25 &&
            computeViaductFactor(s + GUARDRAIL_STEP_M) <= 0.25) continue
      }
      knots.push(ctx.sampleLocal(s))
    }
    const maxRailQuads = this.maxGuardSegs * 6
    let hQuad = 0
    let pQuad = 0

    for (const side of [-1, 1] as const) {
      let prevPt: GuardrailRunPoint | null = null
      let prevSmp: SplineSample | null = null

      for (const smp of knots) {
        if (hQuad + 6 > maxRailQuads || pQuad >= this.maxGuardSegs) break
        const s = smp.s
        const cur = this.sampleGuardrailPoint(s, side, smp, ctx)
        if (!cur) {
          prevPt = null
          prevSmp = null
          continue
        }

        if (prevPt && prevSmp && s - prevPt.s === GUARDRAIL_STEP_M && Math.abs(cur.lat - prevPt.lat) < 1.8) {
          const rx0 = prevSmp.flatRight.x, rz0 = prevSmp.flatRight.z
          const rx1 = smp.flatRight.x, rz1 = smp.flatRight.z
          const ax = prevSmp.pos.x + rx0 * prevPt.lat
          const az = prevSmp.pos.z + rz0 * prevPt.lat
          const bx = smp.pos.x + rx1 * cur.lat
          const bz = smp.pos.z + rz1 * cur.lat
          // The shoulder-to-deck interval shares the deck phase from either end.
          let origin = uvOriginS
          if (prevSmp.viaductFactor > 0.25 || smp.viaductFactor > 0.25) {
            const { leg, localS } = getLegAtDistance(prevPt.s)
            origin = Math.floor((prevPt.s - localS + leg.viaductRangeInLeg[0]) / 1000) * 1000
          }
          const u0 = prevPt.s - origin
          const u1 = cur.s - origin

          // Emit two unbroken 3D longitudinal rails (top handrail + mid knee rail): top, outer & inner faces
          const rails: readonly [number, number, number, number][] = [
            [prevPt.topY, cur.topY, 0.055, 0.048],
            [prevPt.midY, cur.midY, 0.036, 0.032]
          ]
          for (const [ya, yb, hw, hh] of rails) {
            // Top face
            this.pushQuad(
              hPos, hNorm, hUvs, hQuad++,
              ax - rx0 * hw, ya + hh, az - rz0 * hw,
              bx - rx1 * hw, yb + hh, bz - rz1 * hw,
              ax + rx0 * hw, ya + hh, az + rz0 * hw,
              bx + rx1 * hw, yb + hh, bz + rz1 * hw,
              0, 1, 0, u0, 0, u1, 1
            )
            // Outer side face
            this.pushQuad(
              hPos, hNorm, hUvs, hQuad++,
              ax + rx0 * (hw * side), ya - hh, az + rz0 * (hw * side),
              bx + rx1 * (hw * side), yb - hh, bz + rz1 * (hw * side),
              ax + rx0 * (hw * side), ya + hh, az + rz0 * (hw * side),
              bx + rx1 * (hw * side), yb + hh, bz + rz1 * (hw * side),
              rx1 * side, 0, rz1 * side, u0, 0, u1, 1
            )
            // Inner track-facing side face
            this.pushQuad(
              hPos, hNorm, hUvs, hQuad++,
              ax - rx0 * (hw * side), ya - hh, az - rz0 * (hw * side),
              bx - rx1 * (hw * side), yb - hh, bz - rz1 * (hw * side),
              ax - rx0 * (hw * side), ya + hh, az - rz0 * (hw * side),
              bx - rx1 * (hw * side), yb + hh, bz - rz1 * (hw * side),
              -rx1 * side, 0, -rz1 * side, u0, 0, u1, 1
            )
          }

          // Near-only vertical stanchion web (smoothly fades out across 32..58 m in TSL!)
          this.pushQuad(
            pPos, pNorm, pUvs, pQuad++,
            ax, prevPt.baseY, az,
            bx, cur.baseY, bz,
            ax, prevPt.topY, az,
            bx, cur.topY, bz,
            -rx1 * side, 0, -rz1 * side, u0, 0, u1, 1
          )
        }

        prevPt = cur
        prevSmp = smp
      }
    }

    // The bound includes a full deck in both directions. Upload only drawn vertices.
    for (const attr of [hPosAttr, hNormAttr, hUvAttr, pPosAttr, pNormAttr, pUvAttr]) {
      const quads = attr === hPosAttr || attr === hNormAttr || attr === hUvAttr ? hQuad : pQuad
      attr.clearUpdateRanges()
      if (quads === 0) continue
      attr.addUpdateRange(0, quads * 4 * attr.itemSize)
      attr.needsUpdate = true
    }
    hGeom.setDrawRange(0, hQuad * 6)
    this.handrailMesh.visible = hQuad > 0

    pGeom.setDrawRange(0, pQuad * 6)
    this.postsMesh.visible = pQuad > 0
  }

  getDiagnosticsForTest(): {
    farMastCount: number
    wireDrawCount: number
    fenceDrawCount: number
    handrailDrawCount: number
    postsDrawCount: number
    fenceUsesAlphaTest: boolean
  } {
    return {
      farMastCount: this.farMastMesh.count,
      wireDrawCount: this.wireMesh.geometry.drawRange.count,
      fenceDrawCount: this.fenceMesh.geometry.drawRange.count,
      handrailDrawCount: this.handrailMesh.geometry.drawRange.count,
      postsDrawCount: this.postsMesh.geometry.drawRange.count,
      fenceUsesAlphaTest: (this.fenceMat.alphaTest ?? 0) > 0
    }
  }

  dispose(): void {
    this.farMastGeom.dispose()
    this.farMastMesh.dispose()
    this.fallbackMastMat.dispose()
    this.wireMesh.geometry.dispose()
    this.wireMat.dispose()
    this.fenceMesh.geometry.dispose()
    this.handrailMesh.geometry.dispose()
    this.postsMesh.geometry.dispose()
    this.fenceMat.dispose()
    this.handrailMat.dispose()
    this.postsMat.dispose()
  }
}
