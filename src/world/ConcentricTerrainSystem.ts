import { ForestGroundShade, groundShadeBySurface } from './ForestGroundShade'
import { hasStationKitTerrainSourceWater, stationKitTerrainShore, stationKitTerrainVersion } from './stations/stationKits'
import { finishSteps, liveMs, runSteps, type Steps } from '../core/slicedWork'
import { refineTerrainSteps, terrainNormalSteps, terrainRefinementCache, type TerrainRefinementCache, terrainNormalAdjacency, updateTerrainNormals, type TerrainNormalAdjacency } from './stations/shoreTerrainAttributes'
import * as THREE from 'three/webgpu'
import { openFieldShare } from './openFields'
import { disposeObject3D } from '../core/disposeUtils'
import { WorldSpline } from './WorldSpline'
import { terminusFoldNear } from './terminus'
import {
  RING0_MAX_LATERAL_M,
  RING1_GRID_STEP_M,
  RING1_HALF_EXTENT_M,
  RING2_GRID_STEP_M,
  RING2_HALF_EXTENT_M,
  UnifiedWorldSurface
} from './UnifiedWorldSurface'

const OFF_LINE_M = -99
export const RING1_INNER_RECESS_M = 22.0 // Deep recess inside Ring 0 footprint -> ZERO snow pokethrough on track cuts, Loco, or Car 16 Tail!
/** Pitch of the Ring 0 centre line in `maskArraysAtFold`. */
const FOLD_MASK_PITCH_M = 16
/** Ring 1 stays level over the first rows of Ring 0 after the return, so the join has no gap. */
const FOLD_OVERLAP_M = 42
/** One frame of work on the next rings beside a mapped river bank. It doubles for each of these metres that the train is ahead, up to the limit. */
const BANK_BUDGET_MS = 4
const BANK_LAG_M = 64
const BANK_BUDGET_MAX_MS = 12
const SLIDE_ROWS_PER_STEP = 16
/** Each move also measures some rows of Ring 2 again, so that the sweep ends in time without an idle frame. */
const REFRESH_STEPS_PER_MOVE = 4
const RING2_REFRESH_ROWS_PER_FRAME = 3 // 603 points on each idle frame: the 201 rows take about 1.1 s at 60 fps and 2.2 s at 30 fps

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

interface ConcentricRingBuffer {
  name: string
  gridStep: number
  halfExtent: number
  cells: number
  vertsPerSide: number
  mesh: THREE.Mesh
  positions: Float32Array
  normals: Float32Array
  biomeData: Float32Array
  patchData: Float32Array
  rawHeights: Float32Array
  rawExactHeights: Float64Array
  nearestSArr: Float64Array
  lateralArr: Float32Array
  // Scratch swap arrays for zero-GC sliding-window incremental shifts
  tmpRawHeights: Float32Array
  tmpRawExactHeights: Float64Array
  tmpNormals: Float32Array
  tmpNearestS: Float64Array
  tmpLateral: Float32Array
  tmpBiome: Float32Array
  tmpPatch: Float32Array
  centerWX: number
  centerWZ: number
  built: boolean
}

export interface ConcentricTerrainStats {
  ring1CenterWX: number
  ring1CenterWZ: number
  ring2CenterWX: number
  ring2CenterWZ: number
  ring1CoverageRadiusM: number
  ring2CoverageRadiusM: number
  ring1Rebuilds: number
  ring2Rebuilds: number
  drawCalls: number
}

/**
 * 2-Ring Continuous World-Space Outer Terrain System (`ConcentricTerrainSystem`):
 * Pairs with Ring 0 (the high-detail ±220m spline corridor mesh in `WorldStreamer`) to form a
 * seamless 3-ring nested terrain architecture covering ±3,800m in ONLY 3 total draw calls:
 * - Ring 1 (Mid-Field): 2,400m × 2,400m (±1,200m), quantized to 24m world-space step (1 draw call)
 * - Ring 2 (Far Horizon): 7,600m × 7,600m (±3,800m), quantized to 76m world-space step (1 draw call)
 *
 * All vertices sample `UnifiedWorldSurface.evaluateWorldSurface(wx, wz)` with analytic gradient
 * normals, zero vertex swimming, zero GC allocations per step, and smooth inner recessing so
 * Ring 0 sits over Ring 1 and Ring 1 sits over Ring 2 with zero Z-fighting and zero cracks!
 */
export class ConcentricTerrainSystem {
  public readonly group = new THREE.Group()

  private readonly spline: WorldSpline
  private readonly surface: UnifiedWorldSurface
  public readonly ring1: ConcentricRingBuffer
  public readonly ring2: ConcentricRingBuffer

  /** Beside a mapped river bank a move of the rings is built here, a part in each frame, while the rings in view stay. */
  private spare: readonly [ConcentricRingBuffer, ConcentricRingBuffer] | null = null
  private next: { steps: Steps; frame: string; window: string; moves: [boolean, boolean]; rows: number } | null = null

  private lastRing0MinS = Number.NaN
  private lastRing0MaxS = Number.NaN
  private lastArmEnds = Number.NaN
  private lastRing2CacheCenterS = Number.NaN
  private ring2RefreshRow = 0
  private ring2RefreshDirty = false
  private ring1Rebuilds = 0
  private ring2Rebuilds = 0
  private readonly foldMaskS: Float64Array
  private readonly foldMaskLat: Float32Array

  constructor(
    spline: WorldSpline,
    surface: UnifiedWorldSurface,
    sharedTerrainMaterial: THREE.Material
  ) {
    this.spline = spline
    this.surface = surface
    this.group.name = 'ConcentricTerrainSystem'
    if (sharedTerrainMaterial instanceof THREE.MeshStandardNodeMaterial && sharedTerrainMaterial.colorNode) {
      groundShadeBySurface.set(surface, new ForestGroundShade(sharedTerrainMaterial))
    }

    this.ring1 = this.createRingBuffer(
      'TerrainRing1_MidField',
      RING1_GRID_STEP_M,
      RING1_HALF_EXTENT_M,
      sharedTerrainMaterial,
      true
    )
    this.ring2 = this.createRingBuffer(
      'TerrainRing2_FarHorizon',
      RING2_GRID_STEP_M,
      RING2_HALF_EXTENT_M,
      sharedTerrainMaterial,
      false
    )

    this.foldMaskS = new Float64Array(this.ring1.nearestSArr.length)
    this.foldMaskLat = new Float32Array(this.ring1.lateralArr.length)
    this.group.add(this.ring1.mesh, this.ring2.mesh)
  }

  /**
   * Beside a reversing station the arrival and the departure line run next to each other, and Ring 0 follows only one of them.
   * A vertex can be nearest to the other one, so its place is measured again from the line that Ring 0 follows.
   */
  private maskArraysAtFold(ring: ConcentricRingBuffer, ring0MinS: number, ring0MaxS: number): { s: Float64Array; lat: Float32Array } {
    const fold = terminusFoldNear((ring0MinS + ring0MaxS) / 2)
    if (!fold) return { s: ring.nearestSArr, lat: ring.lateralArr }
    const { vertsPerSide: n, gridStep, centerWX, centerWZ, nearestSArr } = ring, half = ring.cells * 0.5, reach = Math.ceil(RING0_MAX_LATERAL_M / gridStep)
    const { worldPos: first, tangent: out } = this.spline.sampleLocal(fold.throatS)
    this.foldMaskS.set(nearestSArr)
    this.foldMaskLat.set(ring.lateralArr)
    // Ring 0 does not draw the return over the inbound line a second time.
    // Keep a grid cell level at both ends. Otherwise the 22 m recess under
    // Ring 0 pulls the forecourt down between its last row and the buffers.
    const arrivalEnd = fold.foldS - FOLD_OVERLAP_M
    const outside = (s: number) => s <= ring0MinS || s >= ring0MaxS || (s >= arrivalEnd && s < fold.throatS + FOLD_OVERLAP_M)
    for (let i = 0; i < nearestSArr.length; i++) if (outside(nearestSArr[i])) this.foldMaskLat[i] = RING0_MAX_LATERAL_M
    for (let s = ring0MinS + FOLD_MASK_PITCH_M; s < ring0MaxS; s += FOLD_MASK_PITCH_M) {
      if (s > fold.foldS && s < fold.throatS) continue
      const { worldPos: p, tangent: t } = this.spline.sampleLocal(s), flat = Math.hypot(t.x, t.z) || 1
      const cx = Math.round((p.x - centerWX) / gridStep + half), cz = Math.round((p.z - centerWZ) / gridStep + half)
      for (let iz = Math.max(0, cz - reach); iz <= Math.min(n - 1, cz + reach); iz++) {
        for (let ix = Math.max(0, cx - reach); ix <= Math.min(n - 1, cx + reach); ix++) {
          const i = iz * n + ix
          if (!outside(nearestSArr[i])) continue
          const dx = centerWX + (ix - half) * gridStep - p.x, dz = centerWZ + (iz - half) * gridStep - p.z, ahead = (dx * t.x + dz * t.z) / flat
          if (Math.abs(ahead) > FOLD_MASK_PITCH_M || (s <= fold.foldS && s + ahead >= arrivalEnd)) continue
          if (s >= fold.throatS && s < fold.throatS + RING0_MAX_LATERAL_M && (dx + p.x - first.x) * out.x + (dz + p.z - first.z) * out.z < FOLD_OVERLAP_M) continue
          const d = Math.hypot(dx, dz)
          if (d < this.foldMaskLat[i]) {
            this.foldMaskLat[i] = d
            this.foldMaskS[i] = s
          }
        }
      }
    }
    return { s: this.foldMaskS, lat: this.foldMaskLat }
  }

  private createRingBuffer(
    name: string,
    gridStep: number,
    halfExtent: number,
    material: THREE.Material,
    receiveShadow: boolean
  ): ConcentricRingBuffer {
    const cells = Math.round((halfExtent * 2) / gridStep)
    const vertsPerSide = cells + 1
    const vertCount = vertsPerSide * vertsPerSide

    const positions = new Float32Array(vertCount * 3)
    const normals = new Float32Array(vertCount * 3)
    // Metres inside the path of the line: ring 0 alone shows it.
    const uvs = new Float32Array(vertCount * 2).fill(OFF_LINE_M)
    const biomeData = new Float32Array(vertCount * 4)
    const patchData = new Float32Array(vertCount * 4)
    const rawHeights = new Float32Array(vertCount)
    const rawExactHeights = new Float64Array(0)
    const nearestSArr = new Float64Array(vertCount)
    const lateralArr = new Float32Array(vertCount)
    const tmpRawHeights = new Float32Array(vertCount)
    const tmpRawExactHeights = new Float64Array(0)
    const tmpNormals = new Float32Array(vertCount * 3)
    const tmpNearestS = new Float64Array(vertCount)
    const tmpLateral = new Float32Array(vertCount)
    const tmpBiome = new Float32Array(vertCount * 4)
    const tmpPatch = new Float32Array(vertCount * 4)

    // Pre-populate static local X/Z offsets & CCW upward-facing triangle indices
    // Diagonal runs from (1,0) to (0,1) matching `UnifiedWorldSurface.sampleGridTriangleHeight` bit-for-bit!
    let pIdx = 0
    for (let iz = 0; iz < vertsPerSide; iz++) {
      const lz = (iz - cells * 0.5) * gridStep
      for (let ix = 0; ix < vertsPerSide; ix++) {
        const lx = (ix - cells * 0.5) * gridStep
        positions[pIdx] = lx
        positions[pIdx + 1] = 0
        positions[pIdx + 2] = lz
        normals[pIdx] = 0
        normals[pIdx + 1] = 1
        normals[pIdx + 2] = 0
        pIdx += 3
      }
    }

    const indexCount = cells * cells * 6
    const indices = vertCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount)
    let iPtr = 0
    for (let iz = 0; iz < cells; iz++) {
      for (let ix = 0; ix < cells; ix++) {
        const i0 = iz * vertsPerSide + ix
        const i1 = i0 + 1
        const i2 = i0 + vertsPerSide
        const i3 = i2 + 1
        // CCW upward-facing (+Y): (i0, i2, i1) and (i1, i2, i3)
        indices[iPtr++] = i0
        indices[iPtr++] = i2
        indices[iPtr++] = i1
        indices[iPtr++] = i1
        indices[iPtr++] = i2
        indices[iPtr++] = i3
      }
    }

    const geom = new THREE.BufferGeometry()
    const posAttr = new THREE.BufferAttribute(positions, 3)
    const normAttr = new THREE.BufferAttribute(normals, 3)
    const uvAttr = new THREE.BufferAttribute(uvs, 2)
    const biomeAttr = new THREE.BufferAttribute(biomeData, 4)
    const patchAttr = new THREE.BufferAttribute(patchData, 4)

    geom.setAttribute('position', posAttr)
    geom.setAttribute('normal', normAttr)
    geom.setAttribute('uv', uvAttr)
    geom.setAttribute('aBiomeData', biomeAttr)
    geom.setAttribute('aPatchData', patchAttr)
    const indexAttr = new THREE.BufferAttribute(indices, 1)
    geom.setIndex(indexAttr)

    const mesh = new THREE.Mesh(geom, material)
    mesh.name = name
    mesh.frustumCulled = false
    mesh.castShadow = false
    mesh.receiveShadow = receiveShadow

    return {
      name,
      gridStep,
      halfExtent,
      cells,
      vertsPerSide,
      mesh,
      positions,
      normals,
      biomeData,
      patchData,
      rawHeights,
      rawExactHeights,
      nearestSArr,
      lateralArr,
      tmpRawHeights,
      tmpRawExactHeights,
      tmpNormals,
      tmpNearestS,
      tmpLateral,
      tmpBiome,
      tmpPatch,
      centerWX: Number.NaN,
      centerWZ: Number.NaN,
      built: false
    }
  }

  public applyOriginShift(delta: THREE.Vector3): void {
    this.ring1.mesh.position.x -= delta.x
    this.ring1.mesh.position.z -= delta.z
    this.ring2.mesh.position.x -= delta.x
    this.ring2.mesh.position.z -= delta.z
  }

  public rebuildAround(
    focusS: number,
    focusWorldPos: THREE.Vector3,
    ring0MinS: number,
    ring0MaxS: number
  ): void {
    finishSteps(this.rebuildSteps(focusS, focusWorldPos, ring0MinS, ring0MaxS))
  }

  public *rebuildSteps(focusS: number, focusWorldPos: THREE.Vector3, ring0MinS: number, ring0MaxS: number): Steps {
    this.next = null
    this.ring1.built = false
    this.ring2.built = false
    this.lastRing0MinS = Number.NaN
    this.lastRing0MaxS = Number.NaN
    this.lastRing2CacheCenterS = Number.NaN
    this.ring2RefreshRow = 0
    this.ring2RefreshDirty = false
    yield* this.updateSteps(focusS, focusWorldPos, ring0MinS, ring0MaxS, true)
  }

  public update(
    focusS: number,
    focusWorldPos: THREE.Vector3,
    ring0MinS: number,
    ring0MaxS: number,
    force = false
  ): void {
    finishSteps(this.updateSteps(focusS, focusWorldPos, ring0MinS, ring0MaxS, force))
  }

  private *updateSteps(
    focusS: number,
    focusWorldPos: THREE.Vector3,
    ring0MinS: number,
    ring0MaxS: number,
    force: boolean
  ): Steps {
    const r1CX = Math.round(focusWorldPos.x / this.ring1.gridStep) * this.ring1.gridStep
    const r1CZ = Math.round(focusWorldPos.z / this.ring1.gridStep) * this.ring1.gridStep
    const r2CX = Math.round(focusWorldPos.x / this.ring2.gridStep) * this.ring2.gridStep
    const r2CZ = Math.round(focusWorldPos.z / this.ring2.gridStep) * this.ring2.gridStep

    const armEnds = Math.max(this.surface.armEndS.west, 0) + Math.max(this.surface.armEndS.north, 0) * 2
    const ring0WindowChanged =
      ring0MinS !== this.lastRing0MinS || ring0MaxS !== this.lastRing0MaxS || armEnds !== this.lastArmEnds

    const ring1WantsShift =
      force || !this.ring1.built || r1CX !== this.ring1.centerWX || r1CZ !== this.ring1.centerWZ
    const ring2WantsShift =
      force || !this.ring2.built || r2CX !== this.ring2.centerWX || r2CZ !== this.ring2.centerWZ

    if (!force && this.ring1.built && this.ring2.built && hasStationKitTerrainSourceWater()) {
      this.updateBesideBank(focusS, [r1CX, r1CZ], [r2CX, r2CZ], [ring1WantsShift, ring2WantsShift], ring0MinS, ring0MaxS, `${ring0MinS}:${ring0MaxS}:${armEnds}`, ring0WindowChanged)
      this.lastRing0MinS = ring0MinS
      this.lastRing0MaxS = ring0MaxS
      this.lastArmEnds = armEnds
      return
    }
    this.next = null

    // Strict Ring 1 vs Ring 2 Staggering:
    // During live cruising (`!force`), NEVER rebuild Ring 1 and Ring 2 on the same frame!
    // Ring 1 (closer, visible mid-field) takes priority; Ring 2 defers cleanly by 1 frame (16.7ms).
    const doRing1Shift = ring1WantsShift
    const doRing2Shift = ring2WantsShift && (force || !this.ring2.built || !doRing1Shift)

    const effectiveR1CX = doRing1Shift ? r1CX : this.ring1.centerWX
    const effectiveR1CZ = doRing1Shift ? r1CZ : this.ring1.centerWZ
    const effectiveR2CX = doRing2Shift ? r2CX : this.ring2.centerWX
    const effectiveR2CZ = doRing2Shift ? r2CZ : this.ring2.centerWZ

    // Sync UnifiedWorldSurface with the EXACT active rendered ring centers (keeps floatingTreeCount === 0!)
    this.surface.syncActiveRingBounds({
      focusS,
      ring0MinS,
      ring0MaxS,
      ring1CenterWX: effectiveR1CX,
      ring1CenterWZ: effectiveR1CZ,
      ring2CenterWX: effectiveR2CX,
      ring2CenterWZ: effectiveR2CZ
    })

    const cacheBounds = this.surface.getCacheBounds()
    const cacheCenterS = cacheBounds ? cacheBounds.centerS : Number.NaN

    if (doRing1Shift) {
      yield* this.fillRingIncremental(this.ring1, effectiveR1CX, effectiveR1CZ, 'ring1', ring0MinS, ring0MaxS, effectiveR1CX, effectiveR1CZ, force)
      this.ring1Rebuilds++
    } else if (ring0WindowChanged) {
      // Fast O(N) recess-only update (zero surface evaluations -> ~0.12ms!)
      this.applyRecessAndMarkDirty(this.ring1, 'ring1', ring0MinS, ring0MaxS, effectiveR1CX, effectiveR1CZ, false)
    }

    if (doRing2Shift) {
      const wasRing2RefreshDirty = this.ring2RefreshDirty
      const slide = yield* this.fillRingIncremental(
        this.ring2,
        effectiveR2CX,
        effectiveR2CZ,
        'ring2',
        ring0MinS,
        ring0MaxS,
        effectiveR1CX,
        effectiveR1CZ,
        force,
        wasRing2RefreshDirty
      )
      this.ring2Rebuilds++
      this.ring2RefreshDirty = false
      if (!slide.didSlide) {
        // Full rebuild evaluated every vertex against the current cache center.
        this.lastRing2CacheCenterS = cacheCenterS
        this.ring2RefreshRow = this.ring2.vertsPerSide
      } else if (cacheCenterS !== this.lastRing2CacheCenterS) {
        // Spline cache moved -> schedule rolling interior refresh across subsequent idle frames.
        this.lastRing2CacheCenterS = cacheCenterS
        this.ring2RefreshRow = 0
      } else if (this.ring2RefreshRow < this.ring2.vertsPerSide) {
        // Keep active rolling sweep aligned with surviving shifted rows.
        this.ring2RefreshRow = Math.max(0, Math.min(this.ring2.vertsPerSide, this.ring2RefreshRow - slide.dzCells))
      }
    } else {
      if (cacheCenterS !== this.lastRing2CacheCenterS) {
        this.lastRing2CacheCenterS = cacheCenterS
        this.ring2RefreshRow = 0
      }
      if (doRing1Shift) {
        // Fast O(N) recess-only update for Ring 2 inner seam (zero surface evaluations -> ~0.10ms!)
        this.applyRecessAndMarkDirty(this.ring2, 'ring2', ring0MinS, ring0MaxS, effectiveR1CX, effectiveR1CZ, false)
      } else if (this.ring2.built && this.ring2RefreshRow < this.ring2.vertsPerSide) {
        this.refreshRing2Rows(this.ring2)
        if (this.ring2RefreshDirty && this.ring2RefreshRow >= this.ring2.vertsPerSide) {
          this.applyRecessAndMarkDirty(this.ring2, 'ring2', ring0MinS, ring0MaxS, effectiveR1CX, effectiveR1CZ, true)
          this.ring2RefreshDirty = false
        }
      }
    }

    this.lastRing0MinS = ring0MinS
    this.lastRing0MaxS = ring0MaxS
    this.lastArmEnds = armEnds

    this.placeMeshes()
  }

  private updateBesideBank(
    focusS: number, to1: [number, number], to2: [number, number], moves: [boolean, boolean],
    ring0MinS: number, ring0MaxS: number, window: string, windowChanged: boolean
  ): void {
    const { ring1, ring2 } = this, frame = this.mappedShoreFrame()
    const sync = () => this.surface.syncActiveRingBounds({
      focusS, ring0MinS, ring0MaxS,
      ring1CenterWX: ring1.centerWX, ring1CenterWZ: ring1.centerWZ, ring2CenterWX: ring2.centerWX, ring2CenterWZ: ring2.centerWZ
    })
    sync()
    if (this.next && this.next.frame !== frame) {
      this.next = null
      this.ring2RefreshRow = 0
    }
    // Ring 0 has its new ends in this frame, so the hole under it moves in this frame too.
    if (windowChanged) this.applyRecessAndMarkDirty(ring1, 'ring1', ring0MinS, ring0MaxS, ring1.centerWX, ring1.centerWZ, false)

    const cacheCenterS = this.surface.getCacheBounds()?.centerS ?? Number.NaN
    if (cacheCenterS !== this.lastRing2CacheCenterS) {
      this.lastRing2CacheCenterS = cacheCenterS
      this.ring2RefreshRow = 0
    }
    const refreshed = this.ring2RefreshDirty && this.ring2RefreshRow >= ring2.vertsPerSide
    if (!this.next && (moves[0] || moves[1] || refreshed)) {
      this.ring2RefreshDirty = false
      this.next = { steps: this.nextRingSteps(to1, to2, moves, ring0MinS, ring0MaxS), frame, window, moves, rows: Math.round((to2[1] - ring2.centerWZ) / ring2.gridStep) }
    }
    const { next } = this
    if (!next) {
      if (this.ring2RefreshRow < ring2.vertsPerSide) this.refreshRing2Rows(ring2)
    } else if (runSteps(next.steps, Math.min(BANK_BUDGET_MAX_MS, liveMs(BANK_BUDGET_MS) * 2 ** Math.floor(Math.hypot(to1[0] - ring1.centerWX, to1[1] - ring1.centerWZ) / BANK_LAG_M)))) {
      const [spare1, spare2] = this.spare!
      if (next.moves[0]) {
        if (next.window !== window) this.applyRecessAndMarkDirty(spare1, 'ring1', ring0MinS, ring0MaxS, spare1.centerWX, spare1.centerWZ, false)
        this.show(ring1, spare1)
        this.ring1Rebuilds++
      }
      this.show(ring2, spare2)
      this.ring2RefreshDirty = false
      if (next.moves[1]) {
        this.ring2Rebuilds++
        this.ring2RefreshRow = Math.max(0, Math.min(ring2.vertsPerSide, this.ring2RefreshRow - next.rows))
      }
      this.next = null
      sync()
    }
    this.placeMeshes()
  }

  private *nextRingSteps(to1: [number, number], to2: [number, number], moves: [boolean, boolean], ring0MinS: number, ring0MaxS: number): Steps {
    this.spare ??= [this.ring1, this.ring2].map((ring) => this.createRingBuffer(`${ring.name}_Next`, ring.gridStep, ring.halfExtent, ring.mesh.material as THREE.Material, ring.mesh.receiveShadow)) as [ConcentricRingBuffer, ConcentricRingBuffer]
    const [ring1, ring2] = this.spare
    yield
    if (moves[0]) {
      this.copyRing(this.ring1, ring1)
      yield* this.fillRingIncremental(ring1, to1[0], to1[1], 'ring1', ring0MinS, ring0MaxS, to1[0], to1[1], false)
    }
    yield
    this.copyRing(this.ring2, ring2)
    for (let i = 0; i < REFRESH_STEPS_PER_MOVE && this.ring2RefreshRow < ring2.vertsPerSide; i++) {
      yield
      this.refreshRing2Rows(ring2)
    }
    yield
    const [x, z] = moves[0] ? to1 : [this.ring1.centerWX, this.ring1.centerWZ]
    if (moves[1]) yield* this.fillRingIncremental(ring2, to2[0], to2[1], 'ring2', ring0MinS, ring0MaxS, x, z, false)
    else yield* this.recessSteps(ring2, 'ring2', ring0MinS, ring0MaxS, x, z, true)
  }

  private copyRing(from: ConcentricRingBuffer, to: ConcentricRingBuffer): void {
    for (const k of ['rawHeights', 'nearestSArr', 'lateralArr', 'normals', 'biomeData', 'patchData'] as const) to[k].set(from[k])
    to.rawExactHeights = from.rawExactHeights.slice()
    to.tmpRawExactHeights = new Float64Array(from.rawExactHeights.length)
    Object.assign(to, { centerWX: from.centerWX, centerWZ: from.centerWZ, built: from.built })
    const exact = this.nativeExactFrames.get(from), cache = this.shoreRefinementCaches.get(from)
    if (exact === undefined) this.nativeExactFrames.delete(to)
    else this.nativeExactFrames.set(to, exact)
    if (!cache) return
    const own = this.shoreRefinementCaches.get(to) ?? terrainRefinementCache()
    // Both rings read the cells that are built. Only the layout of them is its own.
    own.cells = cache.cells
    if (own.frame !== cache.frame) delete own.layout
    own.frame = cache.frame
    this.shoreRefinementCaches.set(to, own)
  }

  /** Puts the built ring in view. Its old buffers take the next move. */
  private show(ring: ConcentricRingBuffer, built: ConcentricRingBuffer): void {
    const { mesh, name } = ring, { mesh: spareMesh, name: spareName } = built, old = { ...ring }
    Object.assign(ring, built, { mesh, name })
    Object.assign(built, old, { mesh: spareMesh, name: spareName })
    ;[mesh.geometry, spareMesh.geometry] = [spareMesh.geometry, mesh.geometry]
    ;[mesh.userData.sourceShoreBase, spareMesh.userData.sourceShoreBase] = [spareMesh.userData.sourceShoreBase, mesh.userData.sourceShoreBase]
    const swap = <T>(of: WeakMap<ConcentricRingBuffer, T>): void => {
      const a = of.get(ring), b = of.get(built)
      if (b === undefined) of.delete(ring)
      else of.set(ring, b)
      if (a === undefined) of.delete(built)
      else of.set(built, a)
    }
    swap(this.nativeExactFrames)
    swap(this.shoreRefinementAdjacency)
    swap(this.shoreRefinementBuffers)
    swap(this.shoreRefinementNormals)
    swap(this.shoreRefinementCaches)
  }

  /** Keep mesh local positions exact against spline floating-origin offset. */
  private placeMeshes(): void {
    const ox = this.spline.originOffset.x
    const oz = this.spline.originOffset.z
    this.ring1.mesh.position.set(this.ring1.centerWX - ox, 0, this.ring1.centerWZ - oz)
    this.ring2.mesh.position.set(this.ring2.centerWX - ox, 0, this.ring2.centerWZ - oz)
  }

  private refreshRing2Rows(ring: ConcentricRingBuffer): void {
    this.ensureNativeExactFrame(ring)
    const {
      vertsPerSide,
      cells,
      gridStep,
      biomeData,
      patchData,
      rawHeights,
      rawExactHeights,
      nearestSArr,
      lateralArr,
      centerWX,
      centerWZ
    } = ring
    const halfCells = cells * 0.5
    const endRow = Math.min(vertsPerSide, this.ring2RefreshRow + RING2_REFRESH_ROWS_PER_FRAME)

    for (let iz = this.ring2RefreshRow; iz < endRow; iz++) {
      const wz = centerWZ + (iz - halfCells) * gridStep
      const rowOff = iz * vertsPerSide
      for (let ix = 0; ix < vertsPerSide; ix++) {
        const wx = centerWX + (ix - halfCells) * gridStep
        const vIdx = rowOff + ix
        const surf = this.surface.evaluateWorldSurface(wx, wz)
        rawExactHeights[vIdx] = surf.height
        if (
          Math.abs(surf.height - rawHeights[vIdx]) > 1e-3 ||
          Math.abs(this.surface.stripKey(surf) - nearestSArr[vIdx]) > 1e-2 ||
          Math.abs(surf.lateralM - lateralArr[vIdx]) > 1e-2
        ) {
          rawHeights[vIdx] = surf.height
          rawExactHeights[vIdx] = surf.height
          nearestSArr[vIdx] = this.surface.stripKey(surf)
          lateralArr[vIdx] = surf.lateralM

          const bOff = vIdx * 4
          biomeData[bOff] = surf.snowCover
          biomeData[bOff + 1] = surf.coast
          biomeData[bOff + 2] = surf.autumnWeight
          biomeData[bOff + 3] = surf.marsh

          patchData[bOff] = surf.riverForest
          patchData[bOff + 1] = surf.steppe
          patchData[bOff + 2] = surf.settlementDensity
          patchData[bOff + 3] = openFieldShare(surf.nearestS, surf.lateralM)

          this.ring2RefreshDirty = true
        }
      }
    }

    this.ring2RefreshRow = endRow
  }

  private *fillRingIncremental(
    ring: ConcentricRingBuffer,
    centerWX: number,
    centerWZ: number,
    kind: 'ring1' | 'ring2',
    ring0MinS: number,
    ring0MaxS: number,
    r1CX: number,
    r1CZ: number,
    forceFull: boolean,
    forceFullNormals = false
  ): Steps<{ didSlide: boolean; dzCells: number }> {
    this.ensureNativeExactFrame(ring)
    const {
      vertsPerSide,
      cells,
      gridStep,
      normals,
      biomeData,
      patchData,
      rawHeights,
      rawExactHeights,
      nearestSArr,
      lateralArr,
      tmpRawHeights,
      tmpRawExactHeights,
      tmpNormals,
      tmpNearestS,
      tmpLateral,
      tmpBiome,
      tmpPatch
    } = ring

    const dxCells = ring.built && !forceFull ? Math.round((centerWX - ring.centerWX) / gridStep) : vertsPerSide
    const dzCells = ring.built && !forceFull ? Math.round((centerWZ - ring.centerWZ) / gridStep) : vertsPerSide
    const canSlide =
      ring.built &&
      !forceFull &&
      Math.abs(dxCells) < vertsPerSide &&
      Math.abs(dzCells) < vertsPerSide &&
      (dxCells !== 0 || dzCells !== 0)

    ring.centerWX = centerWX
    ring.centerWZ = centerWZ
    ring.built = true

    const halfCells = cells * 0.5

    if (canSlide) {
      // Snapshot surviving interior cells + normals into pre-allocated scratch buffers (zero GC!)
      tmpRawHeights.set(rawHeights)
      tmpRawExactHeights.set(rawExactHeights)
      tmpNormals.set(normals)
      tmpNearestS.set(nearestSArr)
      tmpLateral.set(lateralArr)
      tmpBiome.set(biomeData)
      tmpPatch.set(patchData)

      for (let iz = 0; iz < vertsPerSide; iz++) {
        if (iz % SLIDE_ROWS_PER_STEP === 0) yield
        const srcZ = iz + dzCells
        const zValid = srcZ >= 0 && srcZ < vertsPerSide
        const wz = centerWZ + (iz - halfCells) * gridStep
        const rowDst = iz * vertsPerSide
        const rowSrc = srcZ * vertsPerSide

        for (let ix = 0; ix < vertsPerSide; ix++) {
          const srcX = ix + dxCells
          const vDst = rowDst + ix
          if (zValid && srcX >= 0 && srcX < vertsPerSide) {
            const vSrc = rowSrc + srcX
            rawHeights[vDst] = tmpRawHeights[vSrc]
            rawExactHeights[vDst] = tmpRawExactHeights[vSrc]
            nearestSArr[vDst] = tmpNearestS[vSrc]
            lateralArr[vDst] = tmpLateral[vSrc]

            const nD = vDst * 3
            const nS = vSrc * 3
            normals[nD] = tmpNormals[nS]
            normals[nD + 1] = tmpNormals[nS + 1]
            normals[nD + 2] = tmpNormals[nS + 2]


            const bD = vDst * 4
            const bS = vSrc * 4
            biomeData[bD] = tmpBiome[bS]
            biomeData[bD + 1] = tmpBiome[bS + 1]
            biomeData[bD + 2] = tmpBiome[bS + 2]
            biomeData[bD + 3] = tmpBiome[bS + 3]

            patchData[bD] = tmpPatch[bS]
            patchData[bD + 1] = tmpPatch[bS + 1]
            patchData[bD + 2] = tmpPatch[bS + 2]
            patchData[bD + 3] = tmpPatch[bS + 3]
          } else {
            const wx = centerWX + (ix - halfCells) * gridStep
            const surf = this.surface.evaluateWorldSurface(wx, wz)
            rawHeights[vDst] = surf.height
            rawExactHeights[vDst] = surf.height
            nearestSArr[vDst] = this.surface.stripKey(surf)
            lateralArr[vDst] = surf.lateralM


            const bD = vDst * 4
            biomeData[bD] = surf.snowCover
            biomeData[bD + 1] = surf.coast
            biomeData[bD + 2] = surf.autumnWeight
            biomeData[bD + 3] = surf.marsh

            patchData[bD] = surf.riverForest
            patchData[bD + 1] = surf.steppe
            patchData[bD + 2] = surf.settlementDensity
            patchData[bD + 3] = openFieldShare(surf.nearestS, surf.lateralM)
          }
        }
      }
      yield* this.recessSteps(
        ring,
        kind,
        ring0MinS,
        ring0MaxS,
        r1CX,
        r1CZ,
        true,
        forceFullNormals ? 0 : dxCells,
        forceFullNormals ? 0 : dzCells
      )
      return { didSlide: true, dzCells }
    } else {
      // Full grid population (boot & teleport jumps only!)
      let vIdx = 0
      for (let iz = 0; iz < vertsPerSide; iz++) {
        const wz = centerWZ + (iz - halfCells) * gridStep
        for (let ix = 0; ix < vertsPerSide; ix++) {
          const wx = centerWX + (ix - halfCells) * gridStep
          const surf = this.surface.evaluateWorldSurface(wx, wz)
          rawHeights[vIdx] = surf.height
          rawExactHeights[vIdx] = surf.height
          nearestSArr[vIdx] = this.surface.stripKey(surf)
          lateralArr[vIdx] = surf.lateralM


          const bOff = vIdx * 4
          biomeData[bOff] = surf.snowCover
          biomeData[bOff + 1] = surf.coast
          biomeData[bOff + 2] = surf.autumnWeight
          biomeData[bOff + 3] = surf.marsh

          patchData[bOff] = surf.riverForest
          patchData[bOff + 1] = surf.steppe
          patchData[bOff + 2] = surf.settlementDensity
          patchData[bOff + 3] = openFieldShare(surf.nearestS, surf.lateralM)
          vIdx++
        }
        if (iz % 4 === 3) yield
      }
      this.applyRecess(ring, kind, ring0MinS, ring0MaxS, r1CX, r1CZ, true)
      yield* this.refineMappedShore(ring)
      return { didSlide: false, dzCells: 0 }
    }
  }

  private applyRecessAndMarkDirty(ring: ConcentricRingBuffer, ...rest: [kind: 'ring1' | 'ring2', ring0MinS: number, ring0MaxS: number, r1CX: number, r1CZ: number, recomputeNormalsAndAttrs: boolean, slideDx?: number, slideDz?: number]): void {
    finishSteps(this.recessSteps(ring, ...rest))
  }

  private *recessSteps(ring: ConcentricRingBuffer, ...rest: Parameters<ConcentricTerrainSystem['applyRecess']> extends [unknown, ...infer R] ? R : never): Steps {
    yield
    this.applyRecess(ring, ...rest)
    yield* this.refineMappedShore(ring)
  }

  private applyRecess(
    ring: ConcentricRingBuffer,
    kind: 'ring1' | 'ring2',
    ring0MinS: number,
    ring0MaxS: number,
    r1CX: number,
    r1CZ: number,
    recomputeNormalsAndAttrs: boolean,
    slideDx = 0,
    slideDz = 0
  ): void {
    const baseGeometry = ring.mesh.userData.sourceShoreBase ??= {
      attributes: { ...ring.mesh.geometry.attributes }, index: ring.mesh.geometry.getIndex()
    }
    for (const [name, attr] of Object.entries(baseGeometry.attributes)) ring.mesh.geometry.setAttribute(name, attr as THREE.BufferAttribute)
    ring.mesh.geometry.setIndex(baseGeometry.index)
    const {
      vertsPerSide,
      cells,
      gridStep,
      positions,
      normals,
      rawHeights,
      centerWX,
      centerWZ
    } = ring
    const { s: nearestSArr, lat: lateralArr } = kind === 'ring1' ? this.maskArraysAtFold(ring, ring0MinS, ring0MaxS) : { s: ring.nearestSArr, lat: ring.lateralArr }
    const halfCells = cells * 0.5

    let vIdx = 0
    for (let iz = 0; iz < vertsPerSide; iz++) {
      const isOuterZ = iz === 0 || iz === vertsPerSide - 1
      const wz = centerWZ + (iz - halfCells) * gridStep
      for (let ix = 0; ix < vertsPerSide; ix++) {
        const isOuterX = ix === 0 || ix === vertsPerSide - 1
        let renderedY = rawHeights[vIdx]

        if (kind === 'ring1') {
          const absLat = Math.abs(lateralArr[vIdx])
          if (absLat < RING0_MAX_LATERAL_M) {
            const ns = nearestSArr[vIdx]
            const [stripMin, stripMax] = this.surface.stripRange(ns)
            if (stripMax > stripMin) {
              // Finish the -22 m recess before RING0_MAX_LATERAL_M - RING1_GRID_STEP_M * sqrt(2) (~174.7 m)
              // so Ring 1 triangles crossing Ring 0's outer edge (220 m) stay at true elevation with zero shoreline cut.
              const deepMask = 1.0 - smoothstep(RING0_MAX_LATERAL_M - 96.0, RING0_MAX_LATERAL_M - 48.0, absLat)
              const seamBias = (1.0 - smoothstep(RING0_MAX_LATERAL_M - 48.0, RING0_MAX_LATERAL_M - 4.0, absLat)) * 0.12
              const sInMask =
                smoothstep(stripMin + 8.0, stripMin + 56.0, ns) *
                (1.0 - smoothstep(stripMax - 56.0, stripMax - 8.0, ns))
              renderedY -= (deepMask * RING1_INNER_RECESS_M + seamBias) * sInMask
            }
          }
          if (isOuterX || isOuterZ) {
            renderedY -= 16.0
          }
        } else {
          const wx = centerWX + (ix - halfCells) * gridStep
          const maxD1 = Math.max(Math.abs(wx - r1CX), Math.abs(wz - r1CZ))
          if (maxD1 < RING1_HALF_EXTENT_M) {
            const innerMask = 1.0 - smoothstep(RING1_HALF_EXTENT_M - 220.0, RING1_HALF_EXTENT_M - 64.0, maxD1)
            renderedY -= innerMask * 8.5
          }
        }

        positions[vIdx * 3 + 1] = renderedY
        vIdx++
      }
    }

    const geom = ring.mesh.geometry
    ;(geom.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true

    // ART-02 Hard Guarantee: index-mask every Ring 1 quad completely inside Ring 0's active footprint
    // so Ring 1 NEVER pokes up through track cuttings, mountain tunnel portals, Lead Locomotive, or Car 16 Tail!
    if (kind === 'ring1') {
      const idxAttr = geom.getIndex()
      if (idxAttr) {
        const idxArr = idxAttr.array as Uint16Array | Uint32Array
        const maxMaskLat = RING0_MAX_LATERAL_M - 34.0
        const inside = (i: number): boolean => {
          if (Math.abs(lateralArr[i]) >= maxMaskLat) return false
          const [min, max] = this.surface.stripRange(nearestSArr[i])
          return nearestSArr[i] > min + 34.0 && nearestSArr[i] < max - 34.0
        }
        let iPtr = 0
        for (let iz = 0; iz < cells; iz++) {
          const row0 = iz * vertsPerSide
          const row1 = row0 + vertsPerSide
          for (let ix = 0; ix < cells; ix++) {
            const i0 = row0 + ix
            const i1 = i0 + 1
            const i2 = row1 + ix
            const i3 = i2 + 1
            const allInsideRing0 = inside(i0) && inside(i1) && inside(i2) && inside(i3)
            if (allInsideRing0) {
              idxArr[iPtr++] = i0
              idxArr[iPtr++] = i0
              idxArr[iPtr++] = i0
              idxArr[iPtr++] = i0
              idxArr[iPtr++] = i0
              idxArr[iPtr++] = i0
            } else {
              idxArr[iPtr++] = i0
              idxArr[iPtr++] = i2
              idxArr[iPtr++] = i1
              idxArr[iPtr++] = i1
              idxArr[iPtr++] = i2
              idxArr[iPtr++] = i3
            }
          }
        }
        idxAttr.needsUpdate = true
      }
    } else {
      // Also index-mask every Ring 2 quad completely inside Ring 1's active footprint (±1,440m)
      // so coarse Ring 2 mountain triangles NEVER poke through Ring 0/1 tunnel portals or track cuttings!
      const idxAttr = geom.getIndex()
      if (idxAttr) {
        const idxArr = idxAttr.array as Uint16Array | Uint32Array
        const innerCut = RING1_HALF_EXTENT_M - 160.0
        let iPtr = 0
        for (let iz = 0; iz < cells; iz++) {
          const wz0 = centerWZ + (iz - halfCells) * gridStep
          const wz1 = wz0 + gridStep
          const zInside = Math.abs(wz0 - r1CZ) < innerCut && Math.abs(wz1 - r1CZ) < innerCut
          const row0 = iz * vertsPerSide
          const row1 = row0 + vertsPerSide
          for (let ix = 0; ix < cells; ix++) {
            const i0 = row0 + ix
            const i1 = i0 + 1
            const i2 = row1 + ix
            const i3 = i2 + 1
            let insideRing1 = false
            if (zInside) {
              const wx0 = centerWX + (ix - halfCells) * gridStep
              const wx1 = wx0 + gridStep
              insideRing1 = Math.abs(wx0 - r1CX) < innerCut && Math.abs(wx1 - r1CX) < innerCut
            }
            if (insideRing1) {
              idxArr[iPtr++] = i0
              idxArr[iPtr++] = i0
              idxArr[iPtr++] = i0
              idxArr[iPtr++] = i0
              idxArr[iPtr++] = i0
              idxArr[iPtr++] = i0
            } else {
              idxArr[iPtr++] = i0
              idxArr[iPtr++] = i2
              idxArr[iPtr++] = i1
              idxArr[iPtr++] = i1
              idxArr[iPtr++] = i2
              idxArr[iPtr++] = i3
            }
          }
        }
        idxAttr.needsUpdate = true
      }
    }

    if (recomputeNormalsAndAttrs) {
      // Crisp analytic central-difference normals from `rawHeights` (zero seam lighting crease!)
      // On incremental slides, only recompute newly evaluated border rows/cols + 2-cell halo (15x faster!).
      const invTwoStep = 1.0 / (2.0 * gridStep)
      const invStep = 1.0 / gridStep
      const incrementalNorms = slideDx !== 0 || slideDz !== 0
      const zMinKeep = slideDz < 0 ? Math.abs(slideDz) + 2 : 2
      const zMaxKeep = slideDz > 0 ? vertsPerSide - 1 - slideDz - 2 : vertsPerSide - 3
      const xMinKeep = slideDx < 0 ? Math.abs(slideDx) + 2 : 2
      const xMaxKeep = slideDx > 0 ? vertsPerSide - 1 - slideDx - 2 : vertsPerSide - 3

      for (let iz = 0; iz < vertsPerSide; iz++) {
        const izPrev = iz > 0 ? iz - 1 : 0
        const izNext = iz < vertsPerSide - 1 ? iz + 1 : vertsPerSide - 1
        const zScale = iz === 0 || iz === vertsPerSide - 1 ? invStep : invTwoStep
        const rowOff = iz * vertsPerSide
        const rowPrev = izPrev * vertsPerSide
        const rowNext = izNext * vertsPerSide
        const zInteriorKeep = incrementalNorms && iz >= zMinKeep && iz <= zMaxKeep

        for (let ix = 0; ix < vertsPerSide; ix++) {
          if (zInteriorKeep && ix >= xMinKeep && ix <= xMaxKeep) {
            ix = xMaxKeep
            continue
          }
          const ixPrev = ix > 0 ? ix - 1 : 0
          const ixNext = ix < vertsPerSide - 1 ? ix + 1 : vertsPerSide - 1
          const xScale = ix === 0 || ix === vertsPerSide - 1 ? invStep : invTwoStep

          const hL = rawHeights[rowOff + ixPrev]
          const hR = rawHeights[rowOff + ixNext]
          const hU = rawHeights[rowPrev + ix]
          const hD = rawHeights[rowNext + ix]

          const nx = -(hR - hL) * xScale
          const nz = -(hD - hU) * zScale
          const invLen = 1.0 / Math.sqrt(nx * nx + 1.0 + nz * nz)

          const nOff = (rowOff + ix) * 3
          normals[nOff] = nx * invLen
          normals[nOff + 1] = invLen
          normals[nOff + 2] = nz * invLen
        }
      }

      ;(geom.getAttribute('normal') as THREE.BufferAttribute).needsUpdate = true
      ;(geom.getAttribute('aBiomeData') as THREE.BufferAttribute).needsUpdate = true
      ;(geom.getAttribute('aPatchData') as THREE.BufferAttribute).needsUpdate = true
    }
  }

  private readonly nativeExactFrames = new WeakMap<ConcentricRingBuffer,string>()

  /** Without the centre of the projection cache: it snaps to a fixed grid, so a move of it changes no height. */
  private mappedShoreFrame():string {
    return `${stationKitTerrainVersion()}:${this.spline.getAnchorS()}:${this.spline.getRebaseVersion()}:${this.spline.portland?.leg??''}`
  }

  private ensureNativeExactFrame(ring:ConcentricRingBuffer):void {
    if(!hasStationKitTerrainSourceWater()){
      if(ring.rawExactHeights.length){ring.rawExactHeights=new Float64Array(0);ring.tmpRawExactHeights=new Float64Array(0)}
      this.nativeExactFrames.delete(ring);return
    }
    const frame=this.mappedShoreFrame()
    if(ring.rawExactHeights.length!==ring.rawHeights.length){ring.rawExactHeights=new Float64Array(ring.rawHeights.length).fill(Number.NaN);ring.tmpRawExactHeights=new Float64Array(ring.rawHeights.length).fill(Number.NaN)}
    if(this.nativeExactFrames.get(ring)!==frame){ring.rawExactHeights.fill(Number.NaN);this.nativeExactFrames.set(ring,frame)}
  }

  private readonly shoreRefinementAdjacency = new WeakMap<ConcentricRingBuffer,TerrainNormalAdjacency>()

  private readonly shoreRefinementBuffers = new WeakMap<ConcentricRingBuffer,Map<string,THREE.BufferAttribute>>()

  private readonly shoreRefinementNormals = new WeakMap<ConcentricRingBuffer,THREE.BufferAttribute>()

  private readonly shoreRefinementCaches = new WeakMap<ConcentricRingBuffer,TerrainRefinementCache>()

  private *refineMappedShore(ring: ConcentricRingBuffer): Steps {
    if(!hasStationKitTerrainSourceWater()){this.shoreRefinementCaches.delete(ring);this.shoreRefinementNormals.delete(ring);this.shoreRefinementBuffers.delete(ring);this.shoreRefinementAdjacency.delete(ring);return}
    const base = ring.mesh.geometry, step=ring.gridStep, half=ring.cells*.5
    let cache=this.shoreRefinementCaches.get(ring)
    if(!cache){cache=terrainRefinementCache();this.shoreRefinementCaches.set(ring,cache)}
    const frame=this.mappedShoreFrame()
    const near = (x:number,z:number,reach:number) => stationKitTerrainShore(this.surface.projectWorldXZToSpline(x,z).s,this.surface.getStopWorldPos())?.nearBoundary(x,z,reach) ?? false
    const attributes = {
      uv: {array:base.getAttribute('uv').array,itemSize:2},
      aBiomeData: {array:ring.biomeData,itemSize:4}, aPatchData: {array:ring.patchData,itemSize:4}
    }
    const refined = yield* refineTerrainSteps(ring.centerWX-half*step,ring.centerWZ-half*step,ring.cells,step,ring.centerWX,ring.centerWZ,ring.positions,ring.rawHeights,base.getIndex()!.array,attributes,(x,z)=>this.surface.evaluateWorldSurface(x,z).height,near,cache,frame,this.nativeExactFrames?.get(ring)===frame?ring.rawExactHeights:undefined,ring.gridStep===RING1_GRID_STEP_M)
    if(!refined)return
    let buffers=this.shoreRefinementBuffers.get(ring)
    if(!buffers){buffers=new Map();this.shoreRefinementBuffers.set(ring,buffers)}
    const attribute=(name:string,array:Float32Array|Uint32Array,size:number)=>{
      let old=buffers!.get(name)
      if(!old||old.array.buffer!==array.buffer||old.array.byteOffset!==array.byteOffset||old.array.length!==array.length){old=new THREE.BufferAttribute(array,size);buffers!.set(name,old)}
      old.needsUpdate=true
      return old
    }
    base.setAttribute('position',attribute('position',refined.positions,3))
    base.setIndex(attribute('index',refined.indices,1))
    for(const[name,a]of Object.entries(refined.attributes))base.setAttribute(name,attribute(name,a.array,a.itemSize))
    let normal=this.shoreRefinementNormals.get(ring)
    if(!normal||normal.count!==refined.positions.length/3){normal=new THREE.BufferAttribute(new Float32Array(refined.positions.length),3);this.shoreRefinementNormals.set(ring,normal)}
    base.setAttribute('normal',normal)
    const adjacency=this.shoreRefinementAdjacency.get(ring)
    if(refined.normalChanges&&adjacency){
      const result=updateTerrainNormals(refined.positions,refined.indices,normal.array as Float32Array,refined.normalChanges,adjacency)
      Object.assign(cache.stats,{normalVerticesUpdated:result.vertices,normalFaceVisits:result.faceVisits})
      if(result.vertices)normal.needsUpdate=true
    }else{
      yield* terrainNormalSteps(refined.positions,refined.indices,normal.array as Float32Array)
      normal.needsUpdate=true
      yield
      this.shoreRefinementAdjacency.set(ring,terrainNormalAdjacency(ring.cells,refined.positions.length/3,refined.topology??refined.indices))
      Object.assign(cache.stats,{normalVerticesUpdated:refined.positions.length/3,normalFaceVisits:refined.indices.length/3})
    }
  }

  public getStats(): ConcentricTerrainStats {
    return {
      ring1CenterWX: this.ring1.centerWX,
      ring1CenterWZ: this.ring1.centerWZ,
      ring2CenterWX: this.ring2.centerWX,
      ring2CenterWZ: this.ring2.centerWZ,
      ring1CoverageRadiusM: RING1_HALF_EXTENT_M,
      ring2CoverageRadiusM: RING2_HALF_EXTENT_M,
      ring1Rebuilds: this.ring1Rebuilds,
      ring2Rebuilds: this.ring2Rebuilds,
      drawCalls: 2
    }
  }

  public dispose(): void {
    groundShadeBySurface.get(this.surface)?.map.dispose()
    groundShadeBySurface.delete(this.surface)
    this.ring1.mesh.geometry.dispose()
    this.ring2.mesh.geometry.dispose()
    for (const ring of this.spare ?? []) ring.mesh.geometry.dispose()
    disposeObject3D(this.group)
  }
}
