import { BRIDGE_BED_Y } from '../trackBedPattern'
import * as THREE from 'three/webgpu'
import { Fn, color, float, fract, mix, normalWorld, positionWorld, smoothstep, step, uniform, vec2 } from 'three/tsl'
import { tslNoise2D } from '../../core/tslNoise'
import type { SplineSample } from '../WorldSpline'
import { mergeStaticMeshesByMaterial } from '../../core/staticMerge'
import { worldXZ } from '../../core/worldAnchor'
import { buildWallGroundAndEaveAo, buildWeatherWetnessAlbedo, buildWeatherWetnessRoughness } from '../surfaceShading'

/**
 * Chinese high-speed rail box-girder viaduct (Jiangnan bridge kit): a continuous concrete box girder
 * with parapets on round-ended piers with flared caps, one pier every 32 m of route distance.
 * Built per 60 m world chunk from the chunk's spline samples, like the other bridge builders.
 */

export const BOX_GIRDER_SPAN_M = 32
const GIRDER_DEPTH_M = 3.2
const CAP_DEPTH_M = 1.5

/** Cross-section relative to the double-track centre: [lateral, dy]. Clockwise as seen along +s. */
function girderProfile(c: number): [number, number][] {
  return [
    [c - 6.3, -0.45],
    [c - 6.3, 0.95],
    [c - 5.95, 0.95],
    [c - 5.95, BRIDGE_BED_Y],
    [c + 5.95, BRIDGE_BED_Y],
    [c + 5.95, 0.95],
    [c + 6.3, 0.95],
    [c + 6.3, -0.45],
    [c + 5.4, -0.78],
    [c + 3.3, -1.05],
    [c + 2.6, -GIRDER_DEPTH_M],
    [c - 2.6, -GIRDER_DEPTH_M],
    [c - 3.3, -1.05],
    [c - 5.4, -0.78],
    [c - 6.3, -0.45]
  ]
}

/** Weathered concrete: mottled tone, formwork joints, rain streaks, wall-base/underside AO, and live weather wetness. */
export function createBoxGirderMaterial(uWetness: any = uniform(0.05)): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0 })
  const y = positionWorld.y
  const u = positionWorld.x.add(positionWorld.z)
  const tone = tslNoise2D(worldXZ().mul(0.021)).mul(0.6).add(tslNoise2D(worldXZ().mul(0.13)).mul(0.4))
  const streak = smoothstep(0.45, 0.9, tslNoise2D(vec2(u.mul(0.55), y.mul(0.035))))
  const hJoint = smoothstep(0.93, 0.98, fract(y.div(1.2)))
  const vJoint = smoothstep(0.95, 0.99, fract(u.div(2.4)))
  const wetBand = float(1).sub(smoothstep(1.4, 2.6, y.add(tslNoise2D(vec2(u.mul(0.3), float(0.5))).mul(0.6))))
  const algae = float(1).sub(smoothstep(0.2, 0.9, y))
  const contact = step(0.9, normalWorld.y).mul(float(1).sub(step(0.3, y)))

  mat.colorNode = Fn(() => {
    const col = mix(color('#c2bfb6'), color('#a19d94'), tone).toVar()
    col.assign(col.mul(float(1).sub(hJoint.max(vJoint).mul(0.09))))
    col.assign(mix(col, color('#7d786e'), streak.mul(0.32)))
    col.assign(buildWallGroundAndEaveAo(col, {
      heightAboveBase: y.max(float(0)),
      normalY: normalWorld.y,
      uWetness,
      tilePitchM: 12.0,
      baseDarken: 0.34,
      baseDesat: 0.28,
      overhangDarken: 0.40,
      tonalAmp: 0.13
    }))
    col.assign(buildWeatherWetnessAlbedo(col, {
      uWetness,
      sheenNoise: tone,
      darkenStrength: 0.30
    }))
    col.assign(mix(col, color('#4a463e'), wetBand.mul(0.85)))
    col.assign(mix(col, color('#333a2c'), algae.mul(0.75)))
    col.assign(mix(col, color('#1c1f1b'), contact))
    return col
  })()

  mat.roughnessNode = Fn(() => {
    const weatherRough = buildWeatherWetnessRoughness(float(0.88), {
      uWetness,
      sheenNoise: tone,
      wetRoughMin: 0.14,
      wetRoughMax: 0.26
    })
    return mix(mix(weatherRough, float(0.22), wetBand), float(0.95), contact)
  })()
  return mat
}

function pushStrip(
  positions: number[],
  normals: number[],
  indices: number[],
  samples: SplineSample[],
  a: [number, number],
  b: [number, number]
): void {
  const dl = b[0] - a[0]
  const dy = b[1] - a[1]
  const len = Math.hypot(dl, dy)
  if (len < 1e-4) return
  const nl = -dy / len
  const ny = dl / len
  const base = positions.length / 3
  for (const smp of samples) {
    for (const [lat, h] of [a, b]) {
      positions.push(smp.pos.x + smp.flatRight.x * lat, smp.pos.y + h, smp.pos.z + smp.flatRight.z * lat)
      normals.push(smp.flatRight.x * nl, ny, smp.flatRight.z * nl)
    }
  }
  const p0 = samples[0]
  const p1 = samples[Math.min(1, samples.length - 1)]
  const ax = p0.flatRight.x * a[0]
  const az = p0.flatRight.z * a[0]
  const e1 = [p0.flatRight.x * b[0] - ax, dy, p0.flatRight.z * b[0] - az]
  const e2 = [p1.pos.x - p0.pos.x, p1.pos.y - p0.pos.y, p1.pos.z - p0.pos.z]
  const cx = e1[1] * e2[2] - e1[2] * e2[1]
  const cy = e1[2] * e2[0] - e1[0] * e2[2]
  const cz = e1[0] * e2[1] - e1[1] * e2[0]
  const flip = cx * p0.flatRight.x * nl + cy * ny + cz * p0.flatRight.z * nl < 0
  for (let r = 0; r < samples.length - 1; r++) {
    const i0 = base + r * 2
    const i1 = i0 + 1
    const i2 = i0 + 2
    const i3 = i0 + 3
    if (flip) indices.push(i0, i2, i1, i1, i2, i3)
    else indices.push(i0, i1, i2, i1, i3, i2)
  }
}

let pierGeomCache: THREE.BufferGeometry | null = null
let capGeomCache: THREE.BufferGeometry | null = null

/** Unit-height round-ended pier shaft (2.2 m along the track, 5.6 m across), base at y = 0. */
let collarGeomCache: THREE.BufferGeometry | null = null

/** Flat dark collar around the pier foot at the waterline: the contact shadow the water plane cannot receive. */
function collarGeometry(): THREE.BufferGeometry {
  if (collarGeomCache) return collarGeomCache
  const n = 12
  const at = (t: number, grow: number): [number, number] => {
    const a = (t / n) * Math.PI * 2
    const c = Math.cos(a)
    const sn = Math.sin(a)
    return [c * (1.7 + 1.1 + grow), sn * (1.1 + grow)]
  }
  const pos: number[] = []
  for (let i = 0; i < n; i++) {
    const [ix0, iz0] = at(i, 0)
    const [ix1, iz1] = at(i + 1, 0)
    const [ox0, oz0] = at(i, 1)
    const [ox1, oz1] = at(i + 1, 1)
    pos.push(ix0, 0, iz0, ox1, 0, oz1, ox0, 0, oz0, ix0, 0, iz0, ix1, 0, iz1, ox1, 0, oz1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  collarGeomCache = g
  return g
}

function pierGeometry(): THREE.BufferGeometry {
  if (pierGeomCache) return pierGeomCache
  const shape = new THREE.Shape()
  const hw = 1.1
  const hl = 1.7
  shape.moveTo(-hl, -hw)
  shape.lineTo(hl, -hw)
  shape.absarc(hl, 0, hw, -Math.PI / 2, Math.PI / 2, false)
  shape.lineTo(-hl, hw)
  shape.absarc(-hl, 0, hw, Math.PI / 2, (Math.PI * 3) / 2, false)
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, curveSegments: 6 })
  g.rotateX(-Math.PI / 2)
  g.deleteAttribute('uv')
  pierGeomCache = g
  return g
}

/** Flared pier cap: narrow at the shaft, wide under the girder. Base at y = 0, height 1. */
function capGeometry(): THREE.BufferGeometry {
  if (capGeomCache) return capGeomCache
  const raw = new THREE.CylinderGeometry(1, 1, 1, 4, 1)
  const pos = raw.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const top = pos.getY(i) > 0
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const sx = top ? 4.6 : 3.0
    const sz = top ? 1.9 : 1.3
    pos.setXYZ(i, Math.sign(x) * (Math.abs(x) > 0.5 ? sx : 0) + 0, pos.getY(i) + 0.5, Math.sign(z) * (Math.abs(z) > 0.5 ? sz : 0))
  }
  raw.rotateY(Math.PI / 4)
  raw.computeVertexNormals()
  raw.deleteAttribute('uv')
  const g = raw.toNonIndexed()
  raw.dispose()
  capGeomCache = g
  return g
}

/** Box-girder deck and the piers that fall inside this chunk. `centerLat`: double-track centre offset. */
export interface BoxGirderOptions {
  /** Arctic/Greenland concrete viaduct mode: ground-anchored piers, adaptive 64 m tall-valley spans, and fjord waterline ice collars. */
  arctic?: boolean
  /** Exact terrain/seabed height sampler in world coordinates `(wx, wz)`. */
  sampleGroundY?: (wx: number, wz: number) => number
  /** Active fjord/sea water elevation in scene Y coordinates, or `-Infinity` over dry valleys. */
  waterY?: number
}

export function buildBoxGirderBridge(
  samples: SplineSample[],
  mat: THREE.Material,
  centerLat: number,
  options?: BoxGirderOptions
): THREE.Group {
  const g = new THREE.Group()
  g.name = 'BoxGirderViaduct'
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  const profile = girderProfile(centerLat)
  for (let i = 0; i < profile.length - 1; i++) pushStrip(positions, normals, indices, samples, profile[i], profile[i + 1])
  const deckIndexed = new THREE.BufferGeometry()
  deckIndexed.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  deckIndexed.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  deckIndexed.setIndex(indices)
  const deck = deckIndexed.toNonIndexed()
  deckIndexed.dispose()
  const deckMesh = new THREE.Mesh(deck, mat)
  deckMesh.castShadow = true
  deckMesh.receiveShadow = true
  g.add(deckMesh)

  const s0 = samples[0].s
  const s1 = samples[samples.length - 1].s
  const up = new THREE.Vector3(0, 1, 0)
  const fwd = new THREE.Vector3()
  const left = new THREE.Vector3()
  const arctic = Boolean(options?.arctic)
  const waterY = options?.waterY ?? 0
  const hasWater = Number.isFinite(waterY)
  const basis = new THREE.Matrix4()
  for (let ps = Math.ceil(s0 / BOX_GIRDER_SPAN_M) * BOX_GIRDER_SPAN_M; ps < s1; ps += BOX_GIRDER_SPAN_M) {
    let k = 0
    while (k < samples.length - 2 && samples[k + 1].s <= ps) k++
    const a = samples[k]
    const b = samples[k + 1]
    const t = Math.max(0, Math.min(1, (ps - a.s) / Math.max(1e-6, b.s - a.s)))
    const px = a.pos.x + (b.pos.x - a.pos.x) * t + a.flatRight.x * centerLat
    const pz = a.pos.z + (b.pos.z - a.pos.z) * t + a.flatRight.z * centerLat
    const wx = a.worldPos.x + (b.worldPos.x - a.worldPos.x) * t + a.flatRight.x * centerLat
    const wz = a.worldPos.z + (b.worldPos.z - a.worldPos.z) * t + a.flatRight.z * centerLat
    const deckY = a.pos.y + (b.pos.y - a.pos.y) * t
    const capTop = deckY - GIRDER_DEPTH_M
    const shaftTop = capTop - CAP_DEPTH_M
    let footY = -2.5
    let pierScaleXZ = 1.0
    let inWater = !arctic
    if (arctic) {
      const groundY = options?.sampleGroundY ? options.sampleGroundY(wx, wz) : deckY - 22
      const visibleBaseY = hasWater ? Math.max(groundY, waterY) : groundY
      const clearH = Math.max(4, deckY - visibleBaseY)
      if (clearH > 44 && Math.round(ps / BOX_GIRDER_SPAN_M) % 2 !== 0) continue
      inWater = hasWater && groundY <= waterY + 0.6 && deckY > waterY + 4.0
      footY = inWater ? Math.min(groundY - 4.0, waterY - 8.5) : groundY - 5.0
      pierScaleXZ = clearH > 35 ? 1.0 + Math.min(0.85, (clearH - 35) / 170) : 1.0
    }
    if (shaftTop - footY < 1) continue
    fwd.set(a.tangent.x, 0, a.tangent.z).normalize()
    left.crossVectors(up, fwd).normalize()
    basis.makeBasis(fwd, up, left)
    const shaft = new THREE.Mesh(pierGeometry(), mat)
    shaft.quaternion.setFromRotationMatrix(basis)
    shaft.position.set(px, footY, pz)
    shaft.scale.set(pierScaleXZ, shaftTop - footY, pierScaleXZ)
    shaft.castShadow = true
    shaft.receiveShadow = true
    shaft.userData.sharedAssetGeom = true
    const cap = new THREE.Mesh(capGeometry(), mat)
    cap.quaternion.copy(shaft.quaternion)
    cap.position.set(px, shaftTop, pz)
    cap.scale.set(Math.max(1, pierScaleXZ * 0.85), CAP_DEPTH_M, Math.max(1, pierScaleXZ * 0.85))
    cap.castShadow = true
    cap.userData.sharedAssetGeom = true
    g.add(shaft, cap)
    if (inWater) {
      const collar = new THREE.Mesh(collarGeometry(), mat)
      collar.quaternion.copy(shaft.quaternion)
      collar.position.set(px, waterY + 0.05, pz)
      collar.scale.set(pierScaleXZ, 1, pierScaleXZ)
      collar.userData.sharedAssetGeom = true
      g.add(collar)
      if (arctic && shaftTop > waterY + 1.8) {
        const fender = new THREE.Mesh(pierGeometry(), mat)
        fender.quaternion.copy(shaft.quaternion)
        fender.position.set(px, waterY - 1.8, pz)
        fender.scale.set(pierScaleXZ * 1.24, 3.2, pierScaleXZ * 1.24)
        fender.castShadow = true
        fender.receiveShadow = true
        fender.userData.sharedAssetGeom = true
        g.add(fender)
      }
    }
  }
  mergeStaticMeshesByMaterial(g)
  return g
}
