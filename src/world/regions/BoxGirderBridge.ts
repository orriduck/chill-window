import * as THREE from 'three/webgpu'
import { color, float, fract, mix, positionWorld, smoothstep } from 'three/tsl'
import { tslNoise2D } from '../../core/tslNoise'
import type { SplineSample } from '../WorldSpline'
import { mergeStaticMeshesByMaterial } from '../../core/Assets'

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
    [c - 5.95, -0.16],
    [c + 5.95, -0.16],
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

/** Concrete with formwork bands, rain streaks and a dark wet band at the waterline. */
export function createBoxGirderMaterial(): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.86, metalness: 0 })
  const y = positionWorld.y
  const tone = tslNoise2D(positionWorld.xz.mul(0.05))
  const streak = tslNoise2D(positionWorld.xz.mul(0.9).add(y.mul(0.02)))
  const bands = smoothstep(0.9, 0.97, fract(y.div(1.2)))
  let col: any = mix(color('#c3c1ba'), color('#b2b0a8'), tone)
  col = col.mul(float(1).sub(bands.mul(0.05))).mul(float(1).sub(streak.mul(0.08)))
  const wet = float(1).sub(smoothstep(0.1, 0.9, y))
  mat.colorNode = mix(col, color('#5f5c56'), wet.mul(0.75))
  mat.roughnessNode = mix(float(0.86), float(0.4), wet)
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
  pierGeomCache = g
  return g
}

/** Flared pier cap: narrow at the shaft, wide under the girder. Base at y = 0, height 1. */
function capGeometry(): THREE.BufferGeometry {
  if (capGeomCache) return capGeomCache
  const g = new THREE.CylinderGeometry(1, 1, 1, 4, 1)
  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const top = pos.getY(i) > 0
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const sx = top ? 4.6 : 3.0
    const sz = top ? 1.9 : 1.3
    pos.setXYZ(i, Math.sign(x) * (Math.abs(x) > 0.5 ? sx : 0) + 0, pos.getY(i) + 0.5, Math.sign(z) * (Math.abs(z) > 0.5 ? sz : 0))
  }
  g.rotateY(Math.PI / 4)
  g.computeVertexNormals()
  capGeomCache = g
  return g
}

/** Box-girder deck and the piers that fall inside this chunk. `centerLat`: double-track centre offset. */
export function buildBoxGirderBridge(samples: SplineSample[], mat: THREE.Material, centerLat: number): THREE.Group {
  const g = new THREE.Group()
  g.name = 'BoxGirderViaduct'
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  const profile = girderProfile(centerLat)
  for (let i = 0; i < profile.length - 1; i++) pushStrip(positions, normals, indices, samples, profile[i], profile[i + 1])
  const deck = new THREE.BufferGeometry()
  deck.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  deck.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  deck.setIndex(indices)
  const deckMesh = new THREE.Mesh(deck, mat)
  deckMesh.castShadow = true
  deckMesh.receiveShadow = true
  g.add(deckMesh)

  const s0 = samples[0].s
  const s1 = samples[samples.length - 1].s
  const up = new THREE.Vector3(0, 1, 0)
  const fwd = new THREE.Vector3()
  const left = new THREE.Vector3()
  const basis = new THREE.Matrix4()
  for (let ps = Math.ceil(s0 / BOX_GIRDER_SPAN_M) * BOX_GIRDER_SPAN_M; ps < s1; ps += BOX_GIRDER_SPAN_M) {
    let k = 0
    while (k < samples.length - 2 && samples[k + 1].s <= ps) k++
    const a = samples[k]
    const b = samples[k + 1]
    const t = Math.max(0, Math.min(1, (ps - a.s) / Math.max(1e-6, b.s - a.s)))
    const px = a.pos.x + (b.pos.x - a.pos.x) * t + a.flatRight.x * centerLat
    const pz = a.pos.z + (b.pos.z - a.pos.z) * t + a.flatRight.z * centerLat
    const deckY = a.pos.y + (b.pos.y - a.pos.y) * t
    const capTop = deckY - GIRDER_DEPTH_M
    const shaftTop = capTop - CAP_DEPTH_M
    const footY = -2.5
    if (shaftTop - footY < 1) continue
    fwd.set(a.tangent.x, 0, a.tangent.z).normalize()
    left.crossVectors(up, fwd).normalize()
    basis.makeBasis(fwd, up, left)
    const shaft = new THREE.Mesh(pierGeometry(), mat)
    shaft.quaternion.setFromRotationMatrix(basis)
    shaft.position.set(px, footY, pz)
    shaft.scale.set(1, shaftTop - footY, 1)
    shaft.castShadow = true
    shaft.receiveShadow = true
    shaft.userData.sharedAssetGeom = true
    const cap = new THREE.Mesh(capGeometry(), mat)
    cap.quaternion.copy(shaft.quaternion)
    cap.position.set(px, shaftTop, pz)
    cap.scale.set(1, CAP_DEPTH_M, 1)
    cap.castShadow = true
    cap.userData.sharedAssetGeom = true
    g.add(shaft, cap)
  }
  mergeStaticMeshesByMaterial(g)
  return g
}
