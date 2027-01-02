import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, color, float, mix, modelWorldMatrix, positionLocal, positionWorld, sin, smoothstep, vec3, vec4 } from 'three/tsl'
import { tslFbm3 } from '../../core/tslNoise'
import { worldXZ } from '../../core/worldAnchor'
import type { WorldSpline } from '../WorldSpline'
import { WATER_ENV } from '../water/waterMaterial'
import { DAVIS_DIVE_PLAN, ISLAND, WEST_DECK } from './davisDesign'
import { lengthM } from './davisRoute'

type Node = any

const MAX_FLOES = 480
const CELL_M = 95
const REACH_CELLS = 18
const PIER_CLEAR_LAT_M = 20

function hash2(ix: number, iz: number, salt: number): number {
  const s = Math.sin(ix * 127.1 + iz * 311.7 + salt * 74.7) * 43758.5453123
  return s - Math.floor(s)
}

/**
 * Low-profile faceted sea-ice floe (~32 tris): matte snow plateau (+0.24 m),
 * chamfered frosted waterline rim (+0.10 m), and flared translucent glacial-cyan
 * submerged ice shelf (-0.42 m) so floes sit naturally in ocean swells without floating.
 */
function floeGeometry(): THREE.BufferGeometry {
  const sides = 8
  const radii = [1.0, 0.86, 1.08, 0.78, 0.96, 1.12, 0.82, 0.92]
  const pos: number[] = []
  const norm: number[] = []
  const col: number[] = []
  const idx: number[] = []

  // Top center vertex (0): matte snow white
  pos.push(0, 0.27, 0)
  norm.push(0, 1, 0)
  col.push(0.92, 0.96, 1.0)

  // Ring 1 (1..sides): top snow plateau rim
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2
    const r = radii[i] * 0.86
    pos.push(Math.cos(a) * r, 0.22 + (i % 2) * 0.03, Math.sin(a) * r)
    norm.push(Math.cos(a) * 0.18, 0.98, Math.sin(a) * 0.18)
    col.push(0.86, 0.93, 0.98)
  }

  // Ring 2 (1+sides..2*sides): fractured frosted ice waterline bevel
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2
    const r = radii[i]
    pos.push(Math.cos(a) * r, 0.03, Math.sin(a) * r)
    norm.push(Math.cos(a) * 0.86, 0.5, Math.sin(a) * 0.86)
    col.push(0.54, 0.78, 0.89)
  }

  // Ring 3 (1+2*sides..3*sides): flared submerged translucent cyan shelf
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2
    const r = radii[i] * 1.24
    pos.push(Math.cos(a) * r, -0.42, Math.sin(a) * r)
    norm.push(Math.cos(a) * 0.45, 0.89, Math.sin(a) * 0.45)
    col.push(0.14, 0.45, 0.58)
  }

  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides
    const t0 = 1 + i, t1 = 1 + next
    const w0 = 1 + sides + i, w1 = 1 + sides + next
    const s0 = 1 + 2 * sides + i, s1 = 1 + 2 * sides + next
    // Top cap (CCW +Y)
    idx.push(0, t1, t0)
    // Rim chamfer
    idx.push(t0, t1, w1, t0, w1, w0)
    // Submerged cyan shelf skirt
    idx.push(w0, w1, s1, w0, s1, s0)
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return g
}

function floeMaterial(): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({
    roughness: 0.84,
    metalness: 0.02,
    transparent: true,
    depthWrite: true
  })
  mat.name = 'ArcticSeaIceFloes'

  const vWorld = (modelWorldMatrix.mul(vec4(positionLocal, 1)) as Node).xyz
  const bobPhase = vWorld.x.mul(0.06).add(vWorld.z.mul(0.045))
  const bob = sin(WATER_ENV.uClock.mul(0.78).add(bobPhase)).mul(0.045)
  mat.positionNode = positionLocal.add(vec3(0, bob, 0))

  const p = worldXZ()
  const grain = tslFbm3(p.mul(0.28))
  const vCol = attribute('color', 'vec3') as Node
  const submerged = smoothstep(float(0.04), float(-0.18), positionLocal.y)
  const snowTop = smoothstep(float(0.10), float(0.22), positionLocal.y)
  // Matte wind-packed snow on top, frosty glacial cyan on submerged skirt; catches subtle twilight/aurora glow at night.
  const surfaceCol = vCol.mul(mix(float(0.88), float(1.08), grain))
  const nightGlow = mix(color('#3b5572'), color('#2f8f7a'), WATER_ENV.uAurora.clamp(0, 1))
    .mul(float(1).sub(WATER_ENV.uDaylight))
    .mul(mix(float(0.14), float(0.05), submerged))
  mat.colorNode = surfaceCol.add(nightGlow)
  mat.roughnessNode = mix(float(0.36), float(0.88), snowTop)

  const dist = cameraPosition.sub(positionWorld).length()
  const distFade = smoothstep(float(2300), float(1050), dist)
  const freezeGate = smoothstep(float(0.12), float(0.35), WATER_ENV.uFrozen)
  // Keep submerged rim slightly translucent so it feathers cleanly into cold Arctic water.
  mat.opacityNode = mix(float(1.0), float(0.74), submerged).mul(distFade).mul(freezeGate)
  return mat
}

/**
 * Single-draw-call GPU-instanced drifting sea-ice floes along the Davis Strait
 * marine crossing. Placed deterministically on a snapped world grid, clearing the
 * viaduct deck, piers, and artificial islands, fading smoothly toward the horizon.
 */
export class ArcticSeaIce {
  readonly mesh: THREE.InstancedMesh
  private readonly geometry: THREE.BufferGeometry
  private readonly material: THREE.MeshStandardNodeMaterial
  private lastCellX = Number.NaN
  private lastCellZ = Number.NaN
  private lastRebase = -1

  constructor() {
    this.geometry = floeGeometry()
    this.material = floeMaterial()
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, MAX_FLOES)
    this.mesh.name = 'ArcticSeaIceFloes'
    this.mesh.count = 0
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    this.mesh.castShadow = false
    this.mesh.receiveShadow = true
  }

  update(line: WorldSpline, startS: number, davisM: number): void {
    // Only populate floes along open marine bridge reaches (never inside the subsea tunnel bore!).
    const westIslandEnd = DAVIS_DIVE_PLAN.westPortalM - ISLAND * 0.15
    const eastIslandStart = DAVIS_DIVE_PLAN.eastPortalM + ISLAND * 0.15
    const inWestMarine = davisM >= WEST_DECK + 60 && davisM <= westIslandEnd
    const inEastMarine = davisM >= eastIslandStart && davisM <= lengthM - 500
    if (!inWestMarine && !inEastMarine) {
      if (this.mesh.visible) {
        this.mesh.visible = false
        this.mesh.count = 0
      }
      return
    }

    const focus = line.sampleLocal(startS + davisM)
    const cx = Math.floor(focus.worldPos.x / CELL_M)
    const cz = Math.floor(focus.worldPos.z / CELL_M)
    const rebase = line.getRebaseVersion()
    if (cx === this.lastCellX && cz === this.lastCellZ && rebase === this.lastRebase) return
    this.lastCellX = cx
    this.lastCellZ = cz
    this.lastRebase = rebase

    // Build a polyline of bridge points near the train so no floe ever intersects a pier or ice collar.
    const bridgePts: number[] = []
    for (let dm = -2200; dm <= 2200; dm += 90) {
      const p = line.sampleLocal(startS + davisM + dm).worldPos
      bridgePts.push(p.x, p.z)
    }
    const nearBridge = (wx: number, wz: number): boolean => {
      for (let i = 0; i < bridgePts.length; i += 2) {
        if (Math.hypot(wx - bridgePts[i], wz - bridgePts[i + 1]) < PIER_CLEAR_LAT_M) return true
      }
      return false
    }

    const ox = line.originOffset.x
    const oz = line.originOffset.z
    const mat4 = new THREE.Matrix4()
    const pos = new THREE.Vector3()
    const quat = new THREE.Quaternion()
    const scl = new THREE.Vector3()
    const up = new THREE.Vector3(0, 1, 0)
    const shoreBoost = davisM < 2800 || davisM > lengthM - 3200 ? 0.14 : 0
    let count = 0

    for (let dz = -REACH_CELLS; dz <= REACH_CELLS && count < MAX_FLOES; dz++) {
      for (let dx = -REACH_CELLS; dx <= REACH_CELLS && count < MAX_FLOES; dx++) {
        if (dx * dx + dz * dz > REACH_CELLS * REACH_CELLS) continue
        const ix = cx + dx
        const iz = cz + dz
        // Wind-driven drift bands: cluster floes naturally into open-water leads & scattered pack bands.
        const band = 0.5 + 0.5 * Math.sin(ix * 0.36 + iz * 0.24) * Math.cos(ix * 0.17 - iz * 0.31)
        const density = hash2(ix, iz, 1.1)
        if (density > 0.38 + band * 0.32 + shoreBoost) continue

        // Hero floe plus 1-2 smaller companion brash cakes clustered downwind for organic pack-ice rhythm
        const inCell = density < 0.22 ? 3 : density < 0.42 ? 2 : 1
        const cellOriginX = (ix + hash2(ix, iz, 3.7)) * CELL_M
        const cellOriginZ = (iz + hash2(ix, iz, 7.9)) * CELL_M
        for (let k = 0; k < inCell && count < MAX_FLOES; k++) {
          const scatter = k === 0 ? 0 : 12 + hash2(ix, iz, 29.1 + k * 7.3) * 26
          const angle = hash2(ix, iz, 41.3 + k * 13.7) * Math.PI * 2
          const wx = cellOriginX + Math.cos(angle) * scatter
          const wz = cellOriginZ + Math.sin(angle) * scatter
          // Keep floes strictly seaward of the Qikiqtarjuaq shore approach (first ~320 m is graded land).
          const relAlong = (wx - focus.worldPos.x) * focus.tangent.x + (wz - focus.worldPos.z) * focus.tangent.z
          if (inWestMarine && davisM + relAlong < 320) continue
          if (inEastMarine && davisM + relAlong > lengthM - 760) continue
          if (nearBridge(wx, wz)) continue

          const rSize = hash2(ix, iz, 13.3 + k * 5.7)
          const rAspect = hash2(ix, iz, 19.7 + k * 7.3)
          const yaw = hash2(ix, iz, 23.1 + k * 3.1) * Math.PI * 2
          const baseRadius = k === 0
            ? 3.8 + Math.pow(rSize, 1.7) * 13.5
            : 1.4 + Math.pow(rSize, 1.5) * 3.8
          const sx = baseRadius * (0.76 + rAspect * 0.54)
          const sz = baseRadius * (0.76 + (1 - rAspect) * 0.54)
          const sy = k === 0 ? 0.65 + rSize * 0.85 : 0.45 + rSize * 0.45

          pos.set(wx - ox, 0.0, wz - oz)
          quat.setFromAxisAngle(up, yaw)
          scl.set(sx, sy, sz)
          mat4.compose(pos, quat, scl)
          this.mesh.setMatrixAt(count++, mat4)
        }
      }
    }

    this.mesh.count = count
    this.mesh.visible = count > 0
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.computeBoundingSphere()
  }

  dispose(): void {
    this.mesh.dispose()
    this.geometry.dispose()
    this.material.dispose()
  }
}
