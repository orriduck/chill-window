import * as THREE from 'three/webgpu'
import {
  abs,
  attribute,
  cameraPosition,
  color,
  float,
  fract,
  fwidth,
  max,
  min,
  mix,
  positionWorld,
  smoothstep,
  uniform,
  uv
} from 'three/tsl'
import { WIRE_FADE_END_M, WIRE_FADE_START_M, WIRE_MIN_SCREEN_PX, WIRE_PHYSICAL_HALF_WIDTH_M, createCatenaryWireMaterial, wirePxScale } from './catenaryWire'
import { DOUBLE_TRACK_CENTER_LAT_M, getLegAtDistance, sceneryFloor } from '../GlobalRailNetwork'
import { roadBlocksFence } from '../roadClearance'
import { trackGrassShare } from '../trackClearance'
import { clearOfTracks, onStationKitViaduct, underStationKitOverpass, underYardGantry } from '../stations/stationKits'
import { CONTACT_Y, MAST_SLOT_M, MESSENGER_Y, catenarySites } from './catenaryMast'
import { onGreatBridge } from '../regions/LegStructures'
import { SINGLE_TRACK_M, surveyedSecondTrackDrop } from '../surveyedRail'
import { TERMINUS_CAR_COUNT, TERMINUS_CAR_PITCH_M } from '../terminus'
import { FENCE_MIN_BUILT, legScapeCover } from '../legScape'
import { deckOverLine } from '../crossings'
import { computeViaductFactor, isCityCover, isSurveyedCorridor, MIN_CURVE_RADIUS_M, type SplineSample } from '../WorldSpline'

export { WIRE_FADE_END_M, WIRE_FADE_START_M, WIRE_MIN_SCREEN_PX, WIRE_PHYSICAL_HALF_WIDTH_M }

// ── Shared Near-Ground Railway Continuity Contracts ────────────────────────────────────────────

/** The upper wire under the ceiling of a covered cutting. */
const BORE_MESSENGER_M = 6.05
const UNDER_DECK_MESSENGER_M = 5.82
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

// ── Runtime WebGPU/TSL Continuity Context & Geometry Builders ──────────────────────────────────

export interface RailwayContinuityContext {
  sampleLocal(s: number): SplineSample
  track2LateralM(s: number): number
  sampleGroundY?(smp: SplineSample, lat: number): number
  nearLevelCrossing?(s: number): boolean
  insideCity?(s: number, wx: number, wz: number): boolean
  isTerminusReturn?(s: number): boolean
  hasOverhead?(s: number): boolean
  /** Whether the line fence also runs past the stop at `s`. */
  stationFence?(s: number, side: -1 | 1): boolean
}

/** Sag of the upper wire in a span of 60 m; it grows with the square of the span. */
const SAG_60_M = 0.95
/** Droppers hang the contact wire on the upper wire. They are thinner than both. */
const DROPPER_PITCH_M = 8
const DROPPER_SHARE = 0.4
/** Below a station bridge the upper wire comes down over this length. */
const UNDER_DECK_RAMP_M = 40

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

  // Galvanized top/bottom tension rails + clean tubular fence posts every 3.2 m + terminal end posts at every run boundary (near only)
  const topRail = smoothstep(float(0.91), float(0.95), uvNode.y)
  const botRail = float(1.0).sub(smoothstep(float(0.04), float(0.08), uvNode.y))
  const postPhase = abs(fract(uvNode.x.div(3.2)).sub(0.5))
  const postMask = float(1.0).sub(smoothstep(float(0.02), float(0.038), postPhase))
  const runSpan = attribute('aRunSpan', 'vec2')
  const endDist = min(abs(uvNode.x.sub(runSpan.x)), abs(uvNode.x.sub(runSpan.y)))
  const endPostMask = float(1.0).sub(smoothstep(float(0.055), float(0.10), endDist))
  const nearAlpha = max(diamondMask.mul(0.78), max(max(topRail, botRail).mul(0.92), max(postMask, endPostMask).mul(0.92)))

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
  private readonly maxWireQuads = Math.ceil((WIRE_GEOM_BACK_M + WIRE_GEOM_AHEAD_M) / 4 + 4) * 5


  constructor() {
    this.group.name = 'RailwayContinuity'
    this.wireMat = createCatenaryWireMaterial(this.uWirePxScale)
    this.wireMesh = this.allocateWireRibbonMesh()

    this.fenceMat = createChainLinkFenceMaterial()
    this.handrailMat = createGuardrailHandrailMaterial()
    this.postsMat = createGuardrailPostsMaterial()

    this.fenceMesh = this.allocateRibbonMesh(this.maxFenceSegs, this.fenceMat, 'TracksideChainLinkFence')
    this.fenceMesh.geometry.setAttribute('aRunSpan', new THREE.BufferAttribute(new Float32Array(this.maxFenceSegs * 4 * 2), 2))
    // 2 rails (top + mid) × 3 visible faces (top, outer, inner) = 6 quads per longitudinal step
    this.handrailMesh = this.allocateRibbonMesh(this.maxGuardSegs * 6, this.handrailMat, 'TracksideGuardrailHandrail')
    this.postsMesh = this.allocateRibbonMesh(this.maxGuardSegs, this.postsMat, 'TracksideGuardrailPosts')

    this.group.add(this.wireMesh, this.fenceMesh, this.handrailMesh, this.postsMesh)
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
    if (camera instanceof THREE.PerspectiveCamera) this.uWirePxScale.value = wirePxScale(camera)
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
    this.rebuildOverheadWires(centerS, ctx)
    this.rebuildChainLinkFence(centerS, ctx)
    this.rebuildGuardrails(centerS, ctx, minS)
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
    const supports = catenarySites(ctx, startS - MAST_SLOT_M, endS + MAST_SLOT_M).map((site) => site.s)
    for (let s = Math.floor(startS / 30) * 30 + 15; s <= endS; s += 30) if (underYardGantry(s)) supports.push(s)
    supports.sort((a, b) => a - b)
    const decks: number[] = []
    for (let s = startS; s <= endS; s += stepM) {
      const { worldPos } = ctx.sampleLocal(s)
      if (underStationKitOverpass(worldPos.x, worldPos.z, worldPos.y)) decks.push(s)
    }
    let next = 0
    /** Height of the upper wire. `s` never goes back by more than one step. */
    const messengerY = (s: number, baseY: number, bore: boolean): number => {
      if (bore) return baseY + BORE_MESSENGER_M
      while (next < supports.length && supports[next] < s) next++
      while (next > 0 && supports[next - 1] >= s) next--
      const before = supports[next - 1] ?? -Infinity, after = supports[next] ?? Infinity
      const half = Math.min(MAST_SLOT_M / 2, (after - before) / 2), d = Math.min(half, s - before, after - s)
      const free = MESSENGER_Y - SAG_60_M * (half / (MAST_SLOT_M / 2)) ** 2 * (1 - (1 - d / half) ** 2)
      let deck = deckOverLine(s)
      for (const at of decks) deck = Math.min(deck, Math.abs(at - s))
      return baseY + Math.min(free, UNDER_DECK_MESSENGER_M + (deck / UNDER_DECK_RAMP_M) * (MESSENGER_Y - UNDER_DECK_MESSENGER_M))
    }

    let quadCount = 0
    const pushWireQuad = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, share = 1) => {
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
      side[sOff] = -share; side[sOff + 1] = -share; side[sOff + 2] = share; side[sOff + 3] = share
      quadCount++
    }

    let prevSmp: SplineSample | null = null
    for (let s = startS; s <= endS; s += stepM) {
      const smp = ctx.sampleLocal(s)
      if (prevSmp) {
        const isSteelTruss = prevSmp.viaductFactor > 0.35 && prevSmp.bridgeVariant === 'steel-truss'
        if (ctx.hasOverhead?.(s) !== false && ctx.hasOverhead?.(prevSmp.s) !== false && (isCityCover(s) || (prevSmp.tunnelFactor <= 0.28 && smp.tunnelFactor <= 0.28)) && !isSteelTruss) {
          const t2A = ctx.track2LateralM(prevSmp.s)
          const t2B = ctx.track2LateralM(smp.s)
          const oneTrack = t2A < SINGLE_TRACK_M || t2B < SINGLE_TRACK_M || surveyedSecondTrackDrop(s) > 0
          for (let ti = 0; ti < (oneTrack ? 1 : 2); ti++) {
            const latA = ti === 0 ? 0 : t2A
            const latB = ti === 0 ? 0 : t2B
            const ax = prevSmp.pos.x + prevSmp.flatRight.x * latA
            const az = prevSmp.pos.z + prevSmp.flatRight.z * latA
            const bx = smp.pos.x + smp.flatRight.x * latB
            const bz = smp.pos.z + smp.flatRight.z * latB
            const upper = messengerY(smp.s, smp.pos.y, smp.tunnelFactor > 0.28)
            pushWireQuad(ax, prevSmp.pos.y + CONTACT_Y, az, bx, smp.pos.y + CONTACT_Y, bz)
            pushWireQuad(ax, messengerY(prevSmp.s, prevSmp.pos.y, prevSmp.tunnelFactor > 0.28), az, bx, upper, bz)
            if (s % DROPPER_PITCH_M === 0) pushWireQuad(bx, smp.pos.y + CONTACT_Y, bz, bx, upper, bz, DROPPER_SHARE)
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
    const runSpanAttr = geom.getAttribute('aRunSpan') as THREE.BufferAttribute
    const pos = posAttr.array as Float32Array
    const norm = normAttr.array as Float32Array
    const uvs = uvAttr.array as Float32Array
    const runSpans = runSpanAttr.array as Float32Array

    const startS = Math.floor((centerS - FENCE_BACK_M) / FENCE_STEP_M) * FENCE_STEP_M
    const endS = Math.ceil((centerS + FENCE_AHEAD_M) / FENCE_STEP_M) * FENCE_STEP_M
    // Rebase by whole repeats of both the 3.2 m posts and the 5.8 diamonds per metre.
    const uvOriginS = sceneryFloor(startS, 1040)
    // Evaluate each shared centreline knot once. A skipped knot breaks both sides,
    // while city limits and shoulder height still apply independently per side.
    const knots: SplineSample[] = []
    for (let s = startS; s <= endS; s += FENCE_STEP_M) {
      if (ctx.isTerminusReturn?.(s) || ctx.nearLevelCrossing?.(s) || isSurveyedCorridor(s)) continue
      const smp = ctx.sampleLocal(s)
      if (smp.tunnelFactor > 0.18 || smp.viaductFactor > 0.22 ||
          smp.snowShedFactor > 0.18 || (smp.stationFactor > 0.08 && !ctx.stationFence)) continue
      knots.push(smp)
    }
    let quadCount = 0
    const flushRun = (firstQuad: number, lastQuad: number, startU: number, endU: number) => {
      if (lastQuad < firstQuad) return
      for (let q = firstQuad; q <= lastQuad; q++) {
        for (let v = 0; v < 4; v++) {
          const i = (q * 4 + v) * 2
          runSpans[i] = startU
          runSpans[i + 1] = endU
        }
      }
    }
    for (const side of [-1, 1] as const) {
      let px = 0, py0 = 0, py1 = 0, pz = 0, ps = -Infinity
      let runFirstQuad = -1
      let runStartU = 0
      let runEndU = 0
      for (const smp of knots) {
        const s = smp.s
        if (smp.stationFactor > 0.08 && !ctx.stationFence?.(s, side)) continue
        const lat = side < 0 ? -FENCE_LATERAL_OFFSET_M : ctx.track2LateralM(s) + FENCE_LATERAL_OFFSET_M
        if ((legScapeCover(s, side * 60)?.built ?? 1) < FENCE_MIN_BUILT) continue
        const wx = smp.worldPos.x + smp.flatRight.x * lat
        const wz = smp.worldPos.z + smp.flatRight.z * lat
        if (ctx.insideCity?.(s, wx, wz) || trackGrassShare(wx, wz) === 0) {
          continue
        }
        const gy = ctx.sampleGroundY ? ctx.sampleGroundY(smp, lat) : smp.pos.y - 0.42
        // Omit submerged water/fjord edges and extreme cliff drops (where embankment guardrail takes over)
        if (gy < 0.35 || smp.pos.y - gy > EMBANKMENT_GUARDRAIL_MIN_DROP_M) {
          continue
        }
        const cy0 = gy - FENCE_EMBED_M
        const cy1 = gy + FENCE_HEIGHT_M
        // Skip trackside fence segments that cut across drawn road pavement at fence height.
        if (roadBlocksFence(wx, wz, cy0, cy1)) {
          continue
        }
        const cx = smp.pos.x + smp.flatRight.x * lat
        const cz = smp.pos.z + smp.flatRight.z * lat

        let connected = s - ps === FENCE_STEP_M
        if (connected && ctx.sampleGroundY && (gy < 2.0 || smp.pos.y - gy > EMBANKMENT_GUARDRAIL_MIN_DROP_M * 0.5)) {
          const midSmp = ctx.sampleLocal((ps + s) * 0.5)
          const midGy = ctx.sampleGroundY(midSmp, lat)
          if (midGy < 0.35 || midSmp.pos.y - midGy > EMBANKMENT_GUARDRAIL_MIN_DROP_M) connected = false
        }
        if (connected) {
          const q = quadCount++
          const nx = -smp.flatRight.x * side
          const nz = -smp.flatRight.z * side
          const u0 = ps - uvOriginS
          const u1 = s - uvOriginS
          this.pushQuad(
            pos, norm, uvs, q,
            px, py0, pz,
            cx, cy0, cz,
            px, py1, pz,
            cx, cy1, cz,
            nx, 0, nz,
            u0, 0, u1, 1
          )
          if (runFirstQuad < 0) {
            runFirstQuad = q
            runStartU = u0
          }
          runEndU = u1
        } else if (runFirstQuad >= 0) {
          flushRun(runFirstQuad, quadCount - 1, runStartU, runEndU)
          runFirstQuad = -1
        }
        px = cx; py0 = cy0; py1 = cy1; pz = cz; ps = s
      }
      if (runFirstQuad >= 0) flushRun(runFirstQuad, quadCount - 1, runStartU, runEndU)
    }

    posAttr.needsUpdate = true
    normAttr.needsUpdate = true
    uvAttr.needsUpdate = true
    runSpanAttr.needsUpdate = true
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
    if (ctx.nearLevelCrossing?.(s) || onStationKitViaduct(s) || onGreatBridge(s)) return null
    const lat = side < 0 ? -4.55 : ctx.track2LateralM(s) + 4.55
    if (clearOfTracks(s, lat) !== lat) return null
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
    const uvOriginS = sceneryFloor(startS, 900)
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
            origin = sceneryFloor(prevPt.s - localS + leg.viaductRangeInLeg[0], 1000)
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
    wireDrawCount: number
    fenceDrawCount: number
    handrailDrawCount: number
    postsDrawCount: number
    fenceUsesAlphaTest: boolean
  } {
    return {
      wireDrawCount: this.wireMesh.geometry.drawRange.count,
      fenceDrawCount: this.fenceMesh.geometry.drawRange.count,
      handrailDrawCount: this.handrailMesh.geometry.drawRange.count,
      postsDrawCount: this.postsMesh.geometry.drawRange.count,
      fenceUsesAlphaTest: (this.fenceMat.alphaTest ?? 0) > 0
    }
  }

  dispose(): void {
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
