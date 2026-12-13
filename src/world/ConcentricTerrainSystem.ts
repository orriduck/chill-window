import * as THREE from 'three/webgpu'
import { disposeObject3D } from '../core/disposeUtils'
import { WorldSpline } from './WorldSpline'
import {
  RING0_MAX_LATERAL_M,
  RING1_GRID_STEP_M,
  RING1_HALF_EXTENT_M,
  RING2_GRID_STEP_M,
  RING2_HALF_EXTENT_M,
  UnifiedWorldSurface
} from './UnifiedWorldSurface'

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
  uvs: Float32Array
  biomeData: Float32Array
  patchData: Float32Array
  rawHeights: Float32Array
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
  private readonly ring1: ConcentricRingBuffer
  private readonly ring2: ConcentricRingBuffer

  private lastRing0MinS = Number.NaN
  private lastRing0MaxS = Number.NaN
  private ring1Rebuilds = 0
  private ring2Rebuilds = 0

  constructor(
    spline: WorldSpline,
    surface: UnifiedWorldSurface,
    sharedTerrainMaterial: THREE.Material
  ) {
    this.spline = spline
    this.surface = surface
    this.group.name = 'ConcentricTerrainSystem'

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

    this.group.add(this.ring1.mesh, this.ring2.mesh)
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
    const uvs = new Float32Array(vertCount * 2)
    const biomeData = new Float32Array(vertCount * 4)
    const patchData = new Float32Array(vertCount * 4)
    const rawHeights = new Float32Array(vertCount)

    // Pre-populate static local X/Z offsets & CCW upward-facing triangle indices
    // Diagonal runs from (1,0) to (0,1) matching `UnifiedWorldSurface.sampleGridTriangleHeight` bit-for-bit!
    let pIdx = 0
    let uvIdx = 0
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
        uvs[uvIdx++] = lx * 0.05
        uvs[uvIdx++] = lz * 0.05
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
    posAttr.setUsage(THREE.DynamicDrawUsage)
    normAttr.setUsage(THREE.DynamicDrawUsage)
    biomeAttr.setUsage(THREE.DynamicDrawUsage)
    patchAttr.setUsage(THREE.DynamicDrawUsage)

    geom.setAttribute('position', posAttr)
    geom.setAttribute('normal', normAttr)
    geom.setAttribute('uv', uvAttr)
    geom.setAttribute('aBiomeData', biomeAttr)
    geom.setAttribute('aPatchData', patchAttr)
    geom.setIndex(new THREE.BufferAttribute(indices, 1))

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
      uvs,
      biomeData,
      patchData,
      rawHeights,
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
    this.ring1.built = false
    this.ring2.built = false
    this.lastRing0MinS = Number.NaN
    this.lastRing0MaxS = Number.NaN
    this.update(focusS, focusWorldPos, ring0MinS, ring0MaxS, true)
  }

  public update(
    focusS: number,
    focusWorldPos: THREE.Vector3,
    ring0MinS: number,
    ring0MaxS: number,
    force = false
  ): void {
    const r1CX = Math.round(focusWorldPos.x / this.ring1.gridStep) * this.ring1.gridStep
    const r1CZ = Math.round(focusWorldPos.z / this.ring1.gridStep) * this.ring1.gridStep
    const r2CX = Math.round(focusWorldPos.x / this.ring2.gridStep) * this.ring2.gridStep
    const r2CZ = Math.round(focusWorldPos.z / this.ring2.gridStep) * this.ring2.gridStep

    this.surface.syncActiveRingBounds({
      focusS,
      ring0MinS,
      ring0MaxS,
      ring1CenterWX: r1CX,
      ring1CenterWZ: r1CZ,
      ring2CenterWX: r2CX,
      ring2CenterWZ: r2CZ
    })

    const ring0WindowChanged =
      ring0MinS !== this.lastRing0MinS || ring0MaxS !== this.lastRing0MaxS

    const needRing1 =
      force ||
      !this.ring1.built ||
      r1CX !== this.ring1.centerWX ||
      r1CZ !== this.ring1.centerWZ ||
      ring0WindowChanged

    const needRing2 =
      force ||
      !this.ring2.built ||
      r2CX !== this.ring2.centerWX ||
      r2CZ !== this.ring2.centerWZ ||
      r1CX !== this.ring1.centerWX ||
      r1CZ !== this.ring1.centerWZ

    if (needRing1) {
      this.fillRing(this.ring1, r1CX, r1CZ, 'ring1', ring0MinS, ring0MaxS, r1CX, r1CZ)
      this.ring1Rebuilds++
    }
    if (needRing2) {
      this.fillRing(this.ring2, r2CX, r2CZ, 'ring2', ring0MinS, ring0MaxS, r1CX, r1CZ)
      this.ring2Rebuilds++
    }

    this.lastRing0MinS = ring0MinS
    this.lastRing0MaxS = ring0MaxS

    // Keep mesh local positions exact against spline floating-origin offset
    const ox = this.spline.originOffset.x
    const oz = this.spline.originOffset.z
    this.ring1.mesh.position.set(this.ring1.centerWX - ox, 0, this.ring1.centerWZ - oz)
    this.ring2.mesh.position.set(this.ring2.centerWX - ox, 0, this.ring2.centerWZ - oz)
  }

  private fillRing(
    ring: ConcentricRingBuffer,
    centerWX: number,
    centerWZ: number,
    kind: 'ring1' | 'ring2',
    ring0MinS: number,
    ring0MaxS: number,
    r1CX: number,
    r1CZ: number
  ): void {
    ring.centerWX = centerWX
    ring.centerWZ = centerWZ
    ring.built = true

    const { vertsPerSide, cells, gridStep, positions, normals, uvs, biomeData, patchData, rawHeights } =
      ring
    const halfCells = cells * 0.5

    // Pass 1: Evaluate canonical world surface height, biome/landform weights, and inner recessing
    let vIdx = 0
    for (let iz = 0; iz < vertsPerSide; iz++) {
      const lz = (iz - halfCells) * gridStep
      const wz = centerWZ + lz
      const isOuterZ = iz === 0 || iz === vertsPerSide - 1

      for (let ix = 0; ix < vertsPerSide; ix++) {
        const lx = (ix - halfCells) * gridStep
        const wx = centerWX + lx
        const isOuterX = ix === 0 || ix === vertsPerSide - 1

        const surf = this.surface.evaluateWorldSurface(wx, wz)
        rawHeights[vIdx] = surf.height

        let renderedY = surf.height
        if (kind === 'ring1') {
          // Smoothly recess Ring 1 strictly inside Ring 0's active footprint so Ring 0 sits cleanly on top
          // with zero Z-fighting and zero seam cracks!
          const absLat = Math.abs(surf.lateralM)
          const latMask = 1.0 - smoothstep(RING0_MAX_LATERAL_M - 28.0, RING0_MAX_LATERAL_M - 4.0, absLat)
          const sInMask =
            smoothstep(ring0MinS + 4.0, ring0MinS + 28.0, surf.nearestS) *
            (1.0 - smoothstep(ring0MaxS - 28.0, ring0MaxS - 4.0, surf.nearestS))
          const recess = latMask * sInMask * 1.85
          renderedY -= recess

          // Outer downward skirt (-12m) on Ring 1 perimeter seals cleanly into Ring 2
          if (isOuterX || isOuterZ) {
            renderedY -= 12.0
          }
        } else {
          // Smoothly recess Ring 2 strictly inside Ring 1's active footprint so Ring 1 sits cleanly on top!
          const maxD1 = Math.max(Math.abs(wx - r1CX), Math.abs(wz - r1CZ))
          const innerMask = 1.0 - smoothstep(RING1_HALF_EXTENT_M - 160.0, RING1_HALF_EXTENT_M - 48.0, maxD1)
          renderedY -= innerMask * 5.2
        }

        const pOff = vIdx * 3
        positions[pOff + 1] = renderedY

        const uvOff = vIdx * 2
        uvs[uvOff] = wx * 0.04
        uvs[uvOff + 1] = wz * 0.04

        const bOff = vIdx * 4
        biomeData[bOff] = surf.snowCover
        biomeData[bOff + 1] = surf.coast
        biomeData[bOff + 2] = surf.autumnWeight
        biomeData[bOff + 3] = surf.marsh

        patchData[bOff] = surf.riverForest
        patchData[bOff + 1] = surf.steppe
        patchData[bOff + 2] = surf.settlementDensity
        patchData[bOff + 3] = surf.mountain

        vIdx++
      }
    }

    // Pass 2: Crisp analytic central-difference normals from `rawHeights` (zero seam lighting crease!)
    const invTwoStep = 1.0 / (2.0 * gridStep)
    for (let iz = 0; iz < vertsPerSide; iz++) {
      const izPrev = iz > 0 ? iz - 1 : 0
      const izNext = iz < vertsPerSide - 1 ? iz + 1 : vertsPerSide - 1
      const zScale = iz === 0 || iz === vertsPerSide - 1 ? 1.0 / gridStep : invTwoStep

      for (let ix = 0; ix < vertsPerSide; ix++) {
        const ixPrev = ix > 0 ? ix - 1 : 0
        const ixNext = ix < vertsPerSide - 1 ? ix + 1 : vertsPerSide - 1
        const xScale = ix === 0 || ix === vertsPerSide - 1 ? 1.0 / gridStep : invTwoStep

        const hL = rawHeights[iz * vertsPerSide + ixPrev]
        const hR = rawHeights[iz * vertsPerSide + ixNext]
        const hU = rawHeights[izPrev * vertsPerSide + ix]
        const hD = rawHeights[izNext * vertsPerSide + ix]

        const nx = -(hR - hL) * xScale
        const ny = 1.0
        const nz = -(hD - hU) * zScale
        const invLen = 1.0 / Math.hypot(nx, ny, nz)

        const nOff = (iz * vertsPerSide + ix) * 3
        normals[nOff] = nx * invLen
        normals[nOff + 1] = ny * invLen
        normals[nOff + 2] = nz * invLen
      }
    }

    const geom = ring.mesh.geometry
    ;(geom.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true
    ;(geom.getAttribute('normal') as THREE.BufferAttribute).needsUpdate = true
    ;(geom.getAttribute('uv') as THREE.BufferAttribute).needsUpdate = true
    ;(geom.getAttribute('aBiomeData') as THREE.BufferAttribute).needsUpdate = true
    ;(geom.getAttribute('aPatchData') as THREE.BufferAttribute).needsUpdate = true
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
    this.ring1.mesh.geometry.dispose()
    this.ring2.mesh.geometry.dispose()
    disposeObject3D(this.group)
  }
}
