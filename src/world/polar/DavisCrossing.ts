import * as THREE from 'three/webgpu'
import { ASSET_MANIFEST, type AssetRegistry, type ModelKey } from '../../core/Assets'
import type { WorldSpline } from '../WorldSpline'
import { DOUBLE_TRACK_CENTER_LAT_M } from '../GlobalRailNetwork'
import { borderM, davisMetres, greenlandStop, lengthM } from './davisRoute'
import { ArcticSeaIce } from './ArcticSeaIce'
import {
  EAST_DECK, ISLAND, ISLAND_SCALE, MARINE_RAIL,
  STATION_CENTRE, WEST_DECK, davisHalfBore, davisRings
} from './davisDesign'

const parts = {
  station: ['greenland-station-kit', 'PolarStation'],
  span: ['greenland-station-kit', 'PolarSpan'],
  lot: ['greenland-station-kit', 'PolarForecourt'],
  customs: ['polar-checkpoint'], fence: ['polar-perimeter'], bridge: ['polar-viaduct'],
  island: ['polar-island'], maple: ['polar-lining'], sun: ['polar-lining-b'], seam: ['polar-border']
} as const satisfies Record<string, readonly [ModelKey, string?]>
type Part = keyof typeof parts | 'collar'
const keys = [...new Set(Object.values(parts).map(p => p[0]))]
const url = (key: ModelKey) => ASSET_MANIFEST[key].url
type Sample = Pick<WorldSpline, 'sampleLocal'>
const up = new THREE.Vector3(0, 1, 0)

/** Local placements in a bounded moving window. No geometry, lights or tracks are baked into the line. */
export function crossingMatrices(line: Sample, start: number, at: number) {
  const out = new Map<Part, THREE.Matrix4[]>()
  const put = (key: Part, matrix: THREE.Matrix4) => {
    if (!out.has(key)) out.set(key, [])
    out.get(key)!.push(matrix)
  }
  const point = (m: number, offset: number) => {
    const p = line.sampleLocal(start + m)
    return p.pos.clone().addScaledVector(p.flatRight, offset)
  }
  // Fit both ends of a repeat, even on grades. Its verticals remain vertical.
  function fit(a: number, b: number, size: number, datum: number, greenland = false) {
    const offset = greenland ? 0 : DOUBLE_TRACK_CENTER_LAT_M
    const first = point(a, offset), last = point(b, offset)
    const z = first.clone().sub(last).divideScalar(greenland ? -size : size)
    const x = up.clone().cross(z).normalize()
    return new THREE.Matrix4().makeBasis(x, up, z).setPosition(first.lerp(last, 0.5).addScaledVector(up, -datum))
  }
  if (Math.abs(at) < 2100) {
    put('customs', fit(STATION_CENTRE - 102, STATION_CENTRE + 102, 204, 0))
    for (let a = WEST_DECK - 60; a < WEST_DECK; a += 12) {
      put('fence', fit(a, a + 12, 12, 0).multiply(new THREE.Matrix4().makeTranslation(0, 0, 6)))
    }
  }
  const stop = greenlandStop(at, 2100)
  if (stop || Math.abs(at - lengthM) < 2100) {
    const mid = (stop?.m ?? lengthM) + STATION_CENTRE
    const station = fit(mid - 108, mid + 108, 216, 0, true)
    put('station', station)
    const lot = station.clone()
    if (stop?.rotated) lot.multiply(new THREE.Matrix4().makeTranslation(-4.2, 0, 0)).multiply(new THREE.Matrix4().makeRotationY(Math.PI))
    put('lot', lot)
    for (let a = 108; a < 396; a += 24) {
      put('span', fit(mid - a - 24, mid - a, 24, 0, true))
      put('span', fit(mid + a, mid + a + 24, 24, 0, true))
    }
  }
  if (stop) return out
  for (const side of [-1, 1]) {
    const halfBore = davisHalfBore(side)
    const rings = davisRings(side)
    const joint = borderM + side * halfBore
    const tip = joint + side * ISLAND
    const a = side < 0 ? WEST_DECK : tip
    const b = side < 0 ? tip : lengthM + EAST_DECK
    const count = Math.round((b - a) / 160), pitch = (b - a) / count
    const first = Math.max(0, Math.floor((at - 2400 - a) / pitch))
    const last = Math.min(count, Math.ceil((at + 2400 - a) / pitch))
    for (let i = first; i < last; i++) {
      put('bridge', fit(a + i * pitch, a + (i + 1) * pitch, 160, MARINE_RAIL))
    }
    if (Math.abs(at - (tip + joint) / 2) < 3400) {
      const p = line.sampleLocal(start + tip)
      const x = p.flatRight.clone().multiplyScalar(-side)
      const z = up.clone().cross(x).negate().multiplyScalar(ISLAND_SCALE)
      const origin = point(tip, DOUBLE_TRACK_CENTER_LAT_M).addScaledVector(x, 12).addScaledVector(z, -390)
      origin.y -= MARINE_RAIL
      put('island', new THREE.Matrix4().makeBasis(x, up, z).setPosition(origin))
    }
    if (Math.abs(at - joint) < 1800) put('collar', fit(joint - 0.5, joint + 0.5, 1, 0.58))
    const d = side * (at - borderM)
    for (let i = Math.max(0, Math.floor((d - 520) / 6)); i < rings && 6 * i < d + 520; i++) {
      const m = borderM + side * (15 + 6 * i)
      put(side < 0 ? 'maple' : 'sun', fit(m - 3, m + 3, 6, 0.58))
    }
  }
  if (Math.abs(at - borderM) < 540) put('seam', fit(borderM - 12, borderM + 12, 24, 0.58))
  return out
}

// The round island vault is taller but narrower than the elliptical bore.
// A short concrete return closes both exposed end faces above the civil deck.
export function vaultCollar() {
  const face = new THREE.Shape()
  face.moveTo(-7.3, -0.3)
  face.lineTo(-5.25, -0.3)
  for (let i = 0; i <= 32; i++) {
    const angle = i * Math.PI / 32
    face.lineTo(-5.25 * Math.cos(angle), 3.12 + 4.45 * Math.sin(angle))
  }
  face.lineTo(5.25, -0.3)
  face.lineTo(7.3, -0.3)
  face.lineTo(7.3, 8.75)
  face.lineTo(-7.3, 8.75)
  face.closePath()
  return new THREE.ExtrudeGeometry(face, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5)
}

interface Batch { mesh: THREE.InstancedMesh; local: THREE.Matrix4; role: 'collar' | 'pier' | 'other' }

/** Own only the instance buffers and station enamel. Region templates retain their node transforms and materials. */
export class DavisCrossing {
  readonly group = new THREE.Group()
  private readonly batches = new Map<Part, Batch[]>()
  private readonly wanted = new Set<ModelKey>()
  private readonly paint = new Map<THREE.Material, THREE.MeshStandardNodeMaterial>()
  private last = NaN
  private colour = 0xe89d1c
  private rebase = -1
  private origin = new THREE.Vector3()
  private seaIce: ArcticSeaIce | null = null

  constructor(private assets: AssetRegistry) {
    this.group.name = 'DavisStrait'
  }

  private create(part: Part): Batch[] {
    if (part === 'collar') {
      const mesh = new THREE.InstancedMesh(vaultCollar(), new THREE.MeshStandardNodeMaterial({ color: 0x74828a, roughness: 0.86 }), 1)
      mesh.name = 'VaultCollar'
      mesh.receiveShadow = true
      this.group.add(mesh)
      const batches: Batch[] = [{ mesh, local: new THREE.Matrix4(), role: 'other' }]
      this.batches.set(part, batches)
      return batches
    }
    const [key, name] = parts[part]
    const template = this.assets.getRegionTemplate(url(key))
    const root = name ? template?.getObjectByName(name) : template
    if (!root) return []
    root.updateWorldMatrix(true, true)
    const batches: Batch[] = []
    root.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      let mat = o.material
      if (mat.name === 'CoastalEnamel') {
        if (!this.paint.has(mat)) {
          const ochre = mat.clone()
          ochre.color.setHex(this.colour)
          this.paint.set(mat, ochre)
        }
        mat = this.paint.get(mat)!
      }
      const capacity = part === 'maple' || part === 'sun' ? 176 : part === 'bridge' ? 34 : part === 'span' ? 24 : part === 'fence' ? 5 : 2
      const mesh = new THREE.InstancedMesh(o.geometry, mat, capacity)
      mesh.name = part + '/' + o.name
      mesh.receiveShadow = true
      this.group.add(mesh)
      const base = o.parent?.name && o.parent !== root ? o.parent.name : o.name
      const role: Batch['role'] = part === 'bridge' && /^IceCollars(?:$|_)/.test(base)
        ? 'collar'
        : part === 'bridge' && /^MarinePiers(?:$|_)/.test(base)
          ? 'pier'
          : 'other'
      batches.push({ mesh, local: o.matrixWorld.clone(), role })
    })
    this.batches.set(part, batches)
    return batches
  }

  update(line: WorldSpline, s: number) {
    const m = davisMetres(s)
    const stop = greenlandStop(m, 5000)
    if (!stop && (m < -5000 || m > lengthM + 5000)) {
      if (this.wanted.size) this.dispose()
      return
    }
    this.colour = stop?.colour ?? 0xe89d1c
    for (const mat of this.paint.values()) mat.color.setHex(this.colour)
    for (const key of keys) {
      if (stop && key !== 'greenland-station-kit') continue
      if (this.wanted.has(key)) continue
      this.wanted.add(key)
      void this.assets.loadRegionAsset(url(key)).then(() => {
        if (!this.wanted.has(key)) this.assets.releaseRegionAsset(url(key))
        this.last = NaN
      }).catch(err => console.warn('Davis Strait asset unavailable', key, err))
    }
    this.group.position.subVectors(this.origin, line.originOffset)
    if (Math.abs(m - this.last) < 48 && this.rebase === line.getRebaseVersion()) return
    this.last = m
    this.rebase = line.getRebaseVersion()
    const placements = crossingMatrices(line, s - m, m)
    for (const [part, batches] of this.batches) {
      if (!placements.has(part)) for (const { mesh } of batches) mesh.visible = false
    }
    const matrix = new THREE.Matrix4()
    for (const [part, rows] of placements) {
      for (const { mesh, local, role } of this.batches.get(part) ?? this.create(part)) {
        mesh.visible = true
        mesh.count = rows.length
        rows.forEach((row, i) => {
          matrix.copy(row)
          // Keep the collars on the tide plane (y = 0) and stretch pier shafts from below sea level up to the raised girder.
          if (role === 'collar') matrix.elements[13] = 0
          if (role === 'pier') {
            matrix.elements[5] += matrix.elements[13] / 13.38
            matrix.elements[13] = 0
          }
          mesh.setMatrixAt(i, matrix.multiply(local))
        })
        mesh.instanceMatrix.needsUpdate = true
        mesh.computeBoundingSphere()
      }
    }
    if (!this.seaIce) {
      this.seaIce = new ArcticSeaIce()
      this.group.add(this.seaIce.mesh)
    }
    this.seaIce.update(line, s - m, m)
    this.origin.copy(line.originOffset)
    this.group.position.set(0, 0, 0)
  }

  dispose() {
    for (const [part, batches] of this.batches) for (const { mesh } of batches) {
      mesh.dispose()
      if (part === 'collar') {
        mesh.geometry.dispose()
        ;(mesh.material as THREE.Material).dispose()
      }
    }
    this.seaIce?.dispose()
    this.seaIce = null
    this.group.clear()
    this.batches.clear()
    for (const mat of this.paint.values()) mat.dispose()
    this.paint.clear()
    for (const key of this.wanted) this.assets.releaseRegionAsset(url(key))
    this.wanted.clear()
    this.last = NaN
  }
}
