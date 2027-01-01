import * as THREE from 'three/webgpu'
import { InstanceStage, type InstanceSink } from '../../core/instanceStage'
import { finishSteps, type Steps } from '../../core/slicedWork'
import { borderCrossingsInRange, type BorderCrossingSpec } from '../borderCrossing'
import { bridgeUnderLine } from '../crossings'
import { GLOBAL_LOOP_LENGTH_M } from '../GlobalRailNetwork'
import { clearOfTracks } from '../stations/stationKits'
import { SINGLE_TRACK_M, surveyedSecondTrackDrop } from '../surveyedRail'
import type { SplineSample } from '../WorldSpline'

export interface BorderStructureContext {
  sampleLocal(s: number): SplineSample
  track2LateralM(s: number): number
  sampleGroundY?(smp: SplineSample, lat: number): number
  hasOverhead?(s: number): boolean
}

// buildLineBridge in legCrossings.ts places the 30 cm coping inside the 4.7 m deck edge.
const parapet = { lateralM: 4.7 - 0.15, upM: -0.08 }
export function borderParapetAt(s: number) {
  return bridgeUnderLine(s) > 0 ? parapet : null
}

const BORDER_QUERY_PAD_M = 220
const MAX_BOXES = 180
const MAX_TAPERS = 96
const MAX_DISCS = 160

/** Trackside lateral clearance for primary IBC granite obelisks (outside catenary & sign masts, inside The Slash). */
const OBELISK_SIDE_LAT_M = 6.2
/** Distance along The Slash on each side of the corridor for IBC ridge repeater monuments. */
const REPEATER_LATS_M = [28, 64, 115, 185, 260] as const

const CONTACT_WIRE_Y = 5.65
const MESSENGER_WIRE_Y = 6.45

// Palette calibrated for natural sunlit/dusk contrast without unlit washout
const C_GRANITE_PLINTH = '#a8a49a'
const C_GRANITE_BODY = '#c8c3b8'
const C_GRANITE_LIGHT = '#d6d2c8'
const C_CAST_IRON = '#2c3136'
const C_BRASS_PLAQUE = '#b39157'
const C_INSULATOR_PORCELAIN = '#6d3e31'
const C_INSULATOR_RING = '#d97706'
const C_INSULATOR_STEEL = '#8c9298'
const C_TUNNEL_STRIPE_A = '#f59e0b'
const C_TUNNEL_STRIPE_B = '#ecebe6'

function makePooledMesh(
  geom: THREE.BufferGeometry,
  mat: THREE.Material,
  max: number,
  name: string
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geom, mat, max)
  mesh.name = name
  mesh.count = 0
  mesh.visible = false
  mesh.frustumCulled = false
  mesh.castShadow = false
  mesh.receiveShadow = false
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3)
  return mesh
}

/**
 * Lazy pooled international border crossing structures:
 * - `'forest-slash'`: International Boundary Commission granite/cast-iron obelisks, witness bollards & ridge repeater monuments marching straight up The Slash.
 * - `'open-rail'`: twin granite boundary monoliths with bronze plaques.
 * - `'river-bridge'`: parapet boundary plaques flanking the mid-span line.
 * - `'subsea-tunnel'`: high-contrast bore-wall stripe markers inside the tunnel.
 * - All neutral-section crossings (`neutralSection === true`) with overhead catenary: ceramic section-insulator assemblies at entry, mid, and exit.
 *
 * Uses 0 draw calls (all instanced meshes hidden, `count = 0`) whenever no border lies in chunk range.
 */
export class BorderCrossingStructures {
  readonly group = new THREE.Group()
  private readonly boxes: THREE.InstancedMesh
  private readonly tapers: THREE.InstancedMesh
  private readonly discs: THREE.InstancedMesh
  private readonly staged: Record<'boxes' | 'tapers' | 'discs', InstanceStage>
  private readonly stoneMat: THREE.MeshStandardNodeMaterial
  private readonly metalMat: THREE.MeshStandardNodeMaterial
  private readonly boxGeom = new THREE.BoxGeometry(1, 1, 1)
  private readonly taperGeom = new THREE.CylinderGeometry(0.62, 1.0, 1.0, 4).rotateY(Math.PI * 0.25)
  private readonly discGeom = new THREE.CylinderGeometry(1, 1, 1, 10)

  private readonly rangeScratch: BorderCrossingSpec[] = []
  private readonly up = new THREE.Vector3(0, 1, 0)
  private readonly fwd = new THREE.Vector3()
  private readonly left = new THREE.Vector3()
  private readonly base = new THREE.Matrix4()
  private readonly local = new THREE.Matrix4()
  private readonly out = new THREE.Matrix4()
  private readonly pos = new THREE.Vector3()
  private readonly q = new THREE.Quaternion()
  private readonly qRotX90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI * 0.5)
  private readonly qIdentity = new THREE.Quaternion()
  private readonly scl = new THREE.Vector3()
  private readonly col = new THREE.Color()

  constructor() {
    this.group.name = 'BorderCrossingStructures'
    this.stoneMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.78, metalness: 0.04 })
    this.stoneMat.name = 'BorderStoneMat'
    this.metalMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.44, metalness: 0.52 })
    this.metalMat.name = 'BorderMetalMat'

    this.boxes = makePooledMesh(this.boxGeom, this.stoneMat, MAX_BOXES, 'BorderCrossingBoxes')
    this.tapers = makePooledMesh(this.taperGeom, this.metalMat, MAX_TAPERS, 'BorderCrossingObelisks')
    this.discs = makePooledMesh(this.discGeom, this.metalMat, MAX_DISCS, 'BorderCrossingInsulators')
    this.group.add(this.boxes, this.tapers, this.discs)
    this.staged = { boxes: new InstanceStage(this.boxes), tapers: new InstanceStage(this.tapers), discs: new InstanceStage(this.discs) }
  }

  private put(
    mesh: InstanceSink,
    index: number,
    max: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    hex: string,
    rotX90 = false
  ): number {
    if (index >= max) return index
    this.local.compose(
      this.pos.set(x, y, z),
      rotX90 ? this.qRotX90 : this.qIdentity,
      this.scl.set(sx, sy, sz)
    )
    this.out.multiplyMatrices(this.base, this.local)
    mesh.setMatrixAt(index, this.out)
    mesh.setColorAt(index, this.col.set(hex))
    return index + 1
  }

  private setWorldBase(wx: number, wy: number, wz: number, smp: SplineSample, yawOffset = 0): void {
    this.fwd.set(smp.tangent.x, 0, smp.tangent.z).normalize()
    // A reflected instance culls the outward faces of the plinth and plaque.
    this.left.crossVectors(this.up, this.fwd)
    if (yawOffset !== 0) {
      this.q.setFromAxisAngle(this.up, yawOffset)
      this.fwd.applyQuaternion(this.q)
      this.left.applyQuaternion(this.q)
    }
    this.base.makeBasis(this.left, this.up, this.fwd).setPosition(wx, wy, wz)
  }

  /** Ground Y relative to spline sample at lateral offset `lat`, falling back cleanly to rail level. */
  private groundY(ctx: BorderStructureContext, smp: SplineSample, lat: number): number {
    const gy = ctx.sampleGroundY ? ctx.sampleGroundY(smp, lat) : smp.pos.y
    return Number.isFinite(gy) ? gy : smp.pos.y
  }

  rebuild(minS: number, maxS: number, ctx: BorderStructureContext): void {
    finishSteps(this.rebuildSteps(minS, maxS, ctx))()
  }

  *rebuildSteps(minS: number, maxS: number, ctx: BorderStructureContext): Steps<() => void> {
    const { boxes, tapers, discs } = this.staged
    const lo = minS - BORDER_QUERY_PAD_M
    const hi = maxS + BORDER_QUERY_PAD_M
    const crossings = borderCrossingsInRange(lo, hi, this.rangeScratch)

    let nBox = 0
    let nTaper = 0
    let nDisc = 0

    if (crossings.length > 0) {
      const lapStart = Math.floor(lo / GLOBAL_LOOP_LENGTH_M)
      const lapEnd = Math.floor(hi / GLOBAL_LOOP_LENGTH_M)

      for (let ci = 0; ci < crossings.length; ci++) {
        const spec = crossings[ci]
        for (let lap = lapStart; lap <= lapEnd; lap++) {
          const worldBorderS = lap * GLOBAL_LOOP_LENGTH_M + spec.borderS
          if (worldBorderS < lo || worldBorderS > hi) continue

          yield
          const borderSmp = ctx.sampleLocal(worldBorderS)
          const t2Lat = ctx.track2LateralM(worldBorderS)
          const oneTrack = t2Lat < SINGLE_TRACK_M || surveyedSecondTrackDrop(worldBorderS) > 0

          if (spec.style === 'forest-slash') {
            // 1. Primary IBC Granite & Cast-Iron Boundary Obelisks flanking the tracks
            const tanSlash = Math.tan(spec.slashAngleRad)
            const leftLatRaw = clearOfTracks(worldBorderS, -OBELISK_SIDE_LAT_M) ?? -OBELISK_SIDE_LAT_M
            const rightLatRaw = clearOfTracks(worldBorderS, (oneTrack ? 0 : t2Lat) + OBELISK_SIDE_LAT_M) ?? ((oneTrack ? 0 : t2Lat) + OBELISK_SIDE_LAT_M)
            for (const lat of [leftLatRaw, rightLatRaw]) {
              const obS = worldBorderS + lat * tanSlash
              const obSmp = ctx.sampleLocal(obS)
              const gy = this.groundY(ctx, obSmp, lat)
              const wx = obSmp.pos.x + obSmp.flatRight.x * lat
              const wz = obSmp.pos.z + obSmp.flatRight.z * lat
              this.setWorldBase(wx, gy - 0.12, wz, obSmp, -spec.slashAngleRad)

              // Stepped granite base plinth + pedestal + bronze plaque bands
              nBox = this.put(boxes, nBox, MAX_BOXES, 0, 0.22, 0, 1.18, 0.44, 1.18, C_GRANITE_PLINTH)
              nBox = this.put(boxes, nBox, MAX_BOXES, 0, 0.60, 0, 0.84, 0.34, 0.84, C_GRANITE_BODY)
              nBox = this.put(boxes, nBox, MAX_BOXES, 0, 1.18, 0.26, 0.28, 0.20, 0.04, C_BRASS_PLAQUE)
              nBox = this.put(boxes, nBox, MAX_BOXES, 0, 1.18, -0.26, 0.28, 0.20, 0.04, C_BRASS_PLAQUE)
              // Tapered granite die + dark cast-iron IBC obelisk shaft + cap pyramidion
              nTaper = this.put(tapers, nTaper, MAX_TAPERS, 0, 1.24, 0, 0.44, 0.96, 0.44, C_GRANITE_LIGHT)
              nTaper = this.put(tapers, nTaper, MAX_TAPERS, 0, 2.52, 0, 0.24, 1.68, 0.24, C_CAST_IRON)
              nTaper = this.put(tapers, nTaper, MAX_TAPERS, 0, 3.48, 0, 0.15, 0.26, 0.15, C_BRASS_PLAQUE)
              // Twin witness bollards flanking the obelisk along the trackside
              nDisc = this.put(discs, nDisc, MAX_DISCS, 0, 0.36, -1.65, 0.12, 0.72, 0.12, C_GRANITE_BODY)
              nDisc = this.put(discs, nDisc, MAX_DISCS, 0, 0.36, 1.65, 0.12, 0.72, 0.12, C_GRANITE_BODY)
            }

            // 2. Ridge Repeater IBC line monuments marching straight along The Slash
            for (let ri = 0; ri < REPEATER_LATS_M.length; ri++) {
              const dist = REPEATER_LATS_M[ri]
              if (dist > spec.slashReachM - 16) continue
              for (const side of [-1, 1] as const) {
                yield
                const lat = side * dist
                const mS = worldBorderS + lat * tanSlash
                const mSmp = ctx.sampleLocal(mS)
                const gy = this.groundY(ctx, mSmp, lat)
                const wx = mSmp.pos.x + mSmp.flatRight.x * lat
                const wz = mSmp.pos.z + mSmp.flatRight.z * lat
                this.setWorldBase(wx, gy - 0.18, wz, mSmp, -spec.slashAngleRad)

                nBox = this.put(boxes, nBox, MAX_BOXES, 0, 0.24, 0, 0.78, 0.48, 0.78, C_GRANITE_PLINTH)
                nTaper = this.put(tapers, nTaper, MAX_TAPERS, 0, 1.18, 0, 0.28, 1.48, 0.28, C_GRANITE_LIGHT)
                nTaper = this.put(tapers, nTaper, MAX_TAPERS, 0, 2.02, 0, 0.17, 0.24, 0.17, C_CAST_IRON)
              }
            }
          } else if (spec.style === 'open-rail') {
            const leftLat = clearOfTracks(worldBorderS, -5.4) ?? -5.4
            const rightLat = clearOfTracks(worldBorderS, (oneTrack ? 0 : t2Lat) + 5.4) ?? ((oneTrack ? 0 : t2Lat) + 5.4)
            for (const lat of [leftLat, rightLat]) {
              const gy = this.groundY(ctx, borderSmp, lat)
              const wx = borderSmp.pos.x + borderSmp.flatRight.x * lat
              const wz = borderSmp.pos.z + borderSmp.flatRight.z * lat
              this.setWorldBase(wx, gy - 0.1, wz, borderSmp)

              nBox = this.put(boxes, nBox, MAX_BOXES, 0, 0.18, 0, 0.92, 0.36, 0.92, C_GRANITE_PLINTH)
              nTaper = this.put(tapers, nTaper, MAX_TAPERS, 0, 1.1, 0, 0.34, 1.48, 0.34, C_GRANITE_BODY)
              nBox = this.put(boxes, nBox, MAX_BOXES, 0, 1.05, 0.2, 0.26, 0.18, 0.04, C_BRASS_PLAQUE)
              nBox = this.put(boxes, nBox, MAX_BOXES, 0, 1.05, -0.2, 0.26, 0.18, 0.04, C_BRASS_PLAQUE)
            }
          } else if (spec.style === 'river-bridge') {
            // Parapet boundary plaques flanking mid-bridge span
            const mount = borderParapetAt(worldBorderS)
            const edge = mount?.lateralM ?? 3.45
            for (const lat of [-edge, (oneTrack ? 0 : t2Lat) + edge]) {
              const wx = borderSmp.pos.x + borderSmp.flatRight.x * lat
              const wz = borderSmp.pos.z + borderSmp.flatRight.z * lat
              this.setWorldBase(wx, borderSmp.pos.y + (mount?.upM ?? 0), wz, borderSmp)

              nBox = this.put(boxes, nBox, MAX_BOXES, 0, 0.88, 0, 0.18, 1.76, 0.92, C_GRANITE_BODY)
              nBox = this.put(boxes, nBox, MAX_BOXES, 0, 1.28, 0.0, 0.22, 0.52, 0.64, C_BRASS_PLAQUE)
            }
          } else {
            // Subsea tunnel: bore-wall boundary stripe plaques (no sky obelisk / slash repeaters)
            const rightWall = (oneTrack ? 0 : t2Lat) + 3.35
            for (const lat of [-3.35, rightWall]) {
              const wx = borderSmp.pos.x + borderSmp.flatRight.x * lat
              const wz = borderSmp.pos.z + borderSmp.flatRight.z * lat
              this.setWorldBase(wx, borderSmp.pos.y, wz, borderSmp)

              nBox = this.put(boxes, nBox, MAX_BOXES, 0, 2.15, -0.32, 0.08, 1.85, 0.42, C_TUNNEL_STRIPE_A)
              nBox = this.put(boxes, nBox, MAX_BOXES, 0, 2.15, 0.32, 0.08, 1.85, 0.42, C_TUNNEL_STRIPE_B)
            }
          }

          // 3. Neutral-section overhead phase-break section insulators (non-subsea crossings with overhead catenary)
          if (spec.neutralSection && spec.style !== 'subsea-tunnel') {
            const offsets = [-spec.neutralHalfSpanM, 0, spec.neutralHalfSpanM]
            for (let oi = 0; oi < offsets.length; oi++) {
              const insS = worldBorderS + offsets[oi]
              if (insS < lo || insS > hi) continue
              if (ctx.hasOverhead?.(insS) === false) continue
              const insSmp = ctx.sampleLocal(insS)
              if (insSmp.tunnelFactor > 0.28) continue
              const insT2 = ctx.track2LateralM(insS)
              const insOneTrack = insT2 < SINGLE_TRACK_M || surveyedSecondTrackDrop(insS) > 0
              const trackCount = insOneTrack ? 1 : 2
              const isMid = oi === 1

              for (let ti = 0; ti < trackCount; ti++) {
                const lat = ti === 0 ? 0 : insT2
                const wx = insSmp.pos.x + insSmp.flatRight.x * lat
                const wz = insSmp.pos.z + insSmp.flatRight.z * lat
                this.setWorldBase(wx, insSmp.pos.y, wz, insSmp)

                // Galvanized parallel bridge bar + dual vertical drop hangers spanning contact & messenger wires
                const ringCol = isMid ? C_INSULATOR_PORCELAIN : C_INSULATOR_RING
                nBox = this.put(boxes, nBox, MAX_BOXES, 0, CONTACT_WIRE_Y + 0.06, 0, 0.14, 0.07, 1.72, C_INSULATOR_STEEL)
                nBox = this.put(boxes, nBox, MAX_BOXES, 0, CONTACT_WIRE_Y + 0.42, -0.68, 0.04, 0.72, 0.04, C_INSULATOR_STEEL)
                nBox = this.put(boxes, nBox, MAX_BOXES, 0, CONTACT_WIRE_Y + 0.42, 0.68, 0.04, 0.72, 0.04, C_INSULATOR_STEEL)
                // Porcelain ribbed insulator discs along contact wire and messenger wire
                for (let di = -2; di <= 2; di++) {
                  const dz = di * 0.26
                  const isEdge = Math.abs(di) === 2
                  nDisc = this.put(
                    discs,
                    nDisc,
                    MAX_DISCS,
                    0,
                    CONTACT_WIRE_Y,
                    dz,
                    isEdge ? 0.14 : 0.11,
                    0.07,
                    isEdge ? 0.14 : 0.11,
                    di === 0 ? ringCol : C_INSULATOR_PORCELAIN,
                    true
                  )
                  nDisc = this.put(
                    discs,
                    nDisc,
                    MAX_DISCS,
                    0,
                    MESSENGER_WIRE_Y,
                    dz * 0.85,
                    0.10,
                    0.06,
                    0.10,
                    di === 0 ? ringCol : C_INSULATOR_PORCELAIN,
                    true
                  )
                }
              }
            }
          }
        }
      }
    }

    return () => {
      boxes.show(nBox)
      tapers.show(nTaper)
      discs.show(nDisc)
    }
  }

  getStats(): { boxes: number; tapers: number; discs: number; drawCalls: number } {
    const drawCalls =
      (this.boxes.visible ? 1 : 0) +
      (this.tapers.visible ? 1 : 0) +
      (this.discs.visible ? 1 : 0)
    return { boxes: this.boxes.count, tapers: this.tapers.count, discs: this.discs.count, drawCalls }
  }

  dispose(): void {
    this.stoneMat.dispose()
    this.metalMat.dispose()
    this.boxGeom.dispose()
    this.taperGeom.dispose()
    this.discGeom.dispose()
    this.boxes.dispose()
    this.tapers.dispose()
    this.discs.dispose()
  }
}
