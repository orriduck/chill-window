import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { InstanceStage } from '../../core/instanceStage'
import { finishSteps, type Steps } from '../../core/slicedWork'
import { beamSiteSteps, type BeamSite, type BeamStyle } from './catenaryBeamSites'
import { CONTACT_Y, MESSENGER_Y, type CatenaryLine } from './catenaryMast'
import { box, cyl, insulator, tube } from './paintedParts'

const BEAM_BOTTOM_Y = 7.7
const LATTICE_DEPTH_M = 1.3
const PANEL_M = 3
const BACK_M = 960
const AHEAD_M = 2_400
const MAX_SITES = 60

const OLD = new THREE.Color('#645c54')
const GALV = new THREE.Color('#8b9092')
const DROP = new THREE.Color('#8d8f8e')
const CONCRETE = new THREE.Color('#9b978e')
const CERAMIC = new THREE.Color('#5b3426')

function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  out.computeBoundingSphere()
  return out
}

/** Tapered tower of four angles with lacing on every side; it goes on above the beam. */
function latticeTower(): THREE.BufferGeometry {
  const foot = -0.42, top = 11.6, parts: THREE.BufferGeometry[] = [box(1.25, 1.3, 1.05, 0, foot - 0.55, 0, CONCRETE)]
  const half = (y: number): [number, number] => { const t = (y - foot) / (top - foot); return [0.46 - 0.24 * t, 0.36 - 0.18 * t] }
  const corner = (y: number, k: number): [number, number, number] => { const [x, z] = half(y); return [k === 0 || k === 3 ? -x : x, y, k < 2 ? -z : z] }
  for (let k = 0; k < 4; k++) parts.push(tube(corner(foot, k), corner(top, k), 0.05, OLD, 4))
  const rows = 11, at = (i: number) => foot + ((top - foot) * i) / rows
  for (let i = 0; i < rows; i++) for (let k = 0; k < 4; k++) parts.push(tube(corner(at(i), (k + (i % 2)) % 4), corner(at(i + 1), (k + 1 - (i % 2)) % 4), 0.024, OLD, 4))
  for (let k = 0; k < 4; k++) parts.push(tube(corner(top, k), corner(top, (k + 1) % 4), 0.035, OLD, 4))
  return merged(parts)
}

/** One panel of the beam, from x = 0 to `PANEL_M`. */
function latticePanel(): THREE.BufferGeometry {
  const y0 = BEAM_BOTTOM_Y, y1 = y0 + LATTICE_DEPTH_M, h = PANEL_M / 2, parts: THREE.BufferGeometry[] = []
  for (const z of [-0.3, 0.3]) {
    for (const y of [y0, y1]) parts.push(box(PANEL_M, 0.1, 0.1, h, y, z, OLD))
    parts.push(tube([0, y0, z], [h, y1, z], 0.032, OLD, 4), tube([h, y1, z], [PANEL_M, y0, z], 0.032, OLD, 4), tube([h, y0, z], [h, y1, z], 0.024, OLD, 4))
  }
  for (const y of [y0, y1]) parts.push(tube([0, y, -0.3], [h, y, 0.3], 0.02, OLD, 4), tube([h, y, 0.3], [PANEL_M, y, -0.3], 0.02, OLD, 4))
  return merged(parts)
}

function portalColumn(): THREE.BufferGeometry {
  const foot = -0.42, top = BEAM_BOTTOM_Y + 0.62, h = top - foot, mid = (top + foot) / 2
  return merged([
    box(0.022, h, 0.32, -0.17, mid, 0, GALV), box(0.022, h, 0.32, 0.17, mid, 0, GALV), box(0.32, h, 0.014, 0, mid, 0, GALV),
    box(0.55, 0.035, 0.55, 0, foot + 0.018, 0, GALV), cyl(0.44, 0.46, 1.2, 0, foot - 1.2, 0, CONCRETE, 12)
  ])
}

function portalPanel(): THREE.BufferGeometry {
  const y = BEAM_BOTTOM_Y, h = PANEL_M / 2
  return merged([box(PANEL_M, 0.024, 0.3, h, y + 0.012, 0, GALV), box(PANEL_M, 0.024, 0.3, h, y + 0.52, 0, GALV), box(PANEL_M, 0.5, 0.014, h, y + 0.266, 0, GALV)])
}

/** What hangs over one track: the insulator of the upper wire, and a drop post with the arm that holds the contact wire. */
function hanger(): THREE.BufferGeometry {
  const x = 1.35, y = 6.05
  return merged([
    ...insulator([0, BEAM_BOTTOM_Y - 0.05, 0], [0, MESSENGER_Y + 0.1, 0], 0.1, 5, CERAMIC),
    box(0.06, 0.12, 0.09, 0, MESSENGER_Y + 0.04, 0, DROP),
    tube([x, BEAM_BOTTOM_Y, 0], [x, y - 0.25, 0], 0.04, DROP, 6),
    ...insulator([x, y, 0], [x - 0.42, y, 0], 0.08, 4, CERAMIC),
    tube([x - 0.42, y, 0], [0.35, y, 0], 0.024, DROP, 5),
    tube([0.5, y, 0], [0, CONTACT_Y + 0.02, 0], 0.014, DROP, 4)
  ])
}

export class CatenaryBeams {
  readonly group = new THREE.Group()
  private readonly material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.25 })
  private readonly parts: Record<BeamStyle, { leg: THREE.InstancedMesh; panel: THREE.InstancedMesh }>
  private readonly hangers: THREE.InstancedMesh
  private readonly staged = new Map<THREE.InstancedMesh, InstanceStage>()

  constructor() {
    this.group.name = 'CatenaryBeams'
    this.material.name = 'CatenaryBeam'
    const mesh = (name: string, geometry: THREE.BufferGeometry, most: number) => {
      const m = new THREE.InstancedMesh(geometry, this.material, most)
      m.name = name
      m.count = 0
      m.visible = false
      m.frustumCulled = false
      m.receiveShadow = true
      this.group.add(m)
      this.staged.set(m, new InstanceStage(m))
      return m
    }
    this.parts = {
      lattice: { leg: mesh('CatenaryLatticeTowers', latticeTower(), MAX_SITES * 2), panel: mesh('CatenaryLatticeBeams', latticePanel(), MAX_SITES * 12) },
      portal: { leg: mesh('CatenaryPortalColumns', portalColumn(), MAX_SITES * 2), panel: mesh('CatenaryPortalBeams', portalPanel(), MAX_SITES * 12) }
    }
    this.hangers = mesh('CatenaryHangers', hanger(), MAX_SITES * 2)
  }

  rebuild(centerS: number, line: CatenaryLine): void {
    finishSteps(this.rebuildSteps(centerS, line))()
  }

  *rebuildSteps(centerS: number, line: CatenaryLine): Steps<() => void> {
    const counts = new Map<InstanceStage, number>([...this.staged.values()].map((stage) => [stage, 0]))
    const m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), z = new THREE.Vector3(), x = new THREE.Vector3()
    const put = (mesh: THREE.InstancedMesh, { smp }: BeamSite, lat: number, stretch = 1, turn = 1) => {
      const stage = this.staged.get(mesh)!, n = counts.get(stage)!
      if (n >= stage.max) return
      x.set(smp.flatRight.x, 0, smp.flatRight.z).multiplyScalar(turn)
      z.crossVectors(x, up)
      m.makeBasis(x.multiplyScalar(stretch), up, z).setPosition(smp.pos.x + smp.flatRight.x * lat, smp.pos.y, smp.pos.z + smp.flatRight.z * lat)
      stage.setMatrixAt(n, m)
      counts.set(stage, n + 1)
    }
    for (const site of yield* beamSiteSteps(line, centerS - BACK_M, centerS + AHEAD_M)) {
      const { leg, panel } = this.parts[site.style], [from, to] = site.legs, n = Math.max(1, Math.round((to - from) / PANEL_M)), stretch = (to - from) / n / PANEL_M
      put(leg, site, from)
      put(leg, site, to)
      for (let k = 0; k < n; k++) put(panel, site, from + k * PANEL_M * stretch, stretch)
      put(this.hangers, site, 0, 1, -1)
      if (site.right !== null) put(this.hangers, site, site.right)
    }
    return () => { for (const [stage, n] of counts) stage.show(n) }
  }

  dispose(): void {
    for (const mesh of this.group.children as THREE.InstancedMesh[]) { mesh.geometry.dispose(); mesh.dispose() }
    this.material.dispose()
  }
}
