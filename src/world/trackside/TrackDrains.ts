import * as THREE from 'three/webgpu'
import { attribute, float, fract, fwidth, abs, mix, smoothstep, uv } from 'three/tsl'
import { finishSteps, type Steps } from '../../core/slicedWork'
import { tslNoise2D } from '../../core/tslNoise'
import { worldXZ } from '../../core/worldAnchor'
import { countryAtS } from '../GlobalRailNetwork'
import { roadBlocksFence } from '../roadClearance'
import { trackGrassShare } from '../trackClearance'
import type { RailwayContinuityContext } from './RailwayContinuity'

/**
 * Drains of concrete half shells at the foot of the slope in a cutting. Swiss and Austrian lines have them; North American
 * lines have open ditches, which the land itself forms.
 */
const LAT_M = 3.95
const SLOPE_AT_M = 15
const RISE_MIN_M = 1.2
const LEVEL_M = 0.9
const STEP_M = 4
const REACH_M = 420
const MIN_STEPS = 8
/** Profile: metres across, metres over the ground, and the light that reaches it. */
const PROFILE: readonly (readonly [number, number, number])[] = [[-0.31, -0.12, 1], [-0.31, 0.1, 1], [-0.24, 0.1, 1], [-0.14, 0.035, 0.6], [0.14, 0.035, 0.42], [0.24, 0.1, 0.8], [0.31, 0.1, 1], [0.31, -0.12, 1]]
const FACES = PROFILE.length - 1
const MAX_QUADS = 2 * (Math.ceil((2 * REACH_M) / STEP_M) + 1) * FACES

function drainMaterial(): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0 })
  mat.name = 'TrackDrain'
  const along = uv().x, px = fwidth(along).max(0.001)
  const joint = float(1).sub(smoothstep(float(0.012), float(0.012).add(px), abs(fract(along).sub(0.5)))).mul(smoothstep(0.25, 0.05, px))
  const stain = tslNoise2D(worldXZ().mul(1.7)), grain = tslNoise2D(worldXZ().mul(23))
  mat.colorNode = mix(attribute('color', 'vec3'), attribute('color', 'vec3').mul(0.62), stain.mul(0.7).add(grain.mul(0.3))).mul(float(1).sub(joint.mul(0.55)))
  return mat
}

const isAlpine = (s: number): boolean => { const c = countryAtS(s); return c === 'Switzerland' || c === 'Austria' }

export class TrackDrains {
  readonly group = new THREE.Group()
  private readonly mesh: THREE.Mesh
  private readonly pos = new Float32Array(MAX_QUADS * 12)
  private readonly nrm = new Float32Array(MAX_QUADS * 12)
  private readonly tint = new Float32Array(MAX_QUADS * 12)
  private readonly along = new Float32Array(MAX_QUADS * 8)

  constructor() {
    this.group.name = 'TrackDrains'
    const g = new THREE.BufferGeometry(), index = new Uint32Array(MAX_QUADS * 6)
    for (let q = 0; q < MAX_QUADS; q++) index.set([4 * q, 4 * q + 2, 4 * q + 1, 4 * q, 4 * q + 3, 4 * q + 2], q * 6)
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3))
    g.setAttribute('color', new THREE.BufferAttribute(this.tint, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(this.along, 2))
    g.setIndex(new THREE.BufferAttribute(index, 1))
    g.setDrawRange(0, 0)
    this.mesh = new THREE.Mesh(g, drainMaterial())
    this.mesh.name = 'TrackDrains'
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.group.add(this.mesh)
  }

  rebuild(centerS: number, ctx: RailwayContinuityContext): void {
    finishSteps(this.rebuildSteps(centerS, ctx))()
  }

  *rebuildSteps(centerS: number, ctx: RailwayContinuityContext): Steps<() => void> {
    const s0 = Math.floor((centerS - REACH_M) / STEP_M) * STEP_M, s1 = centerS + REACH_M, ground = ctx.sampleGroundY
    let quads = 0
    const runs: Row[][] = []
    if (ground && (isAlpine(s0) || isAlpine(s1))) for (const side of [-1, 1]) {
      let run: Row[] = []
      const close = () => { if (run.length > MIN_STEPS) runs.push(run); run = [] }
      for (let s = s0; s <= s1; s += STEP_M) {
        yield
        const smp = ctx.sampleLocal(s), lat = side < 0 ? -LAT_M : ctx.track2LateralM(s) + LAT_M
        const open = isAlpine(s) && smp.tunnelFactor < 0.05 && smp.viaductFactor < 0.05 && smp.stationFactor < 0.05 && !ctx.nearLevelCrossing?.(s) && !ctx.isTerminusReturn?.(s)
        const y = open ? ground(smp, lat) : 0
        const wx = smp.worldPos.x + smp.flatRight.x * lat, wz = smp.worldPos.z + smp.flatRight.z * lat
        if (!open || Math.abs(y - smp.pos.y + 0.4) > LEVEL_M || ground(smp, lat + side * SLOPE_AT_M) - y < RISE_MIN_M || trackGrassShare(wx, wz) === 0 || ctx.insideCity?.(s, wx, wz) || roadBlocksFence(wx, wz, y, y + 1)) { close(); continue }
        run.push({ s, x: smp.pos.x + smp.flatRight.x * lat, y, z: smp.pos.z + smp.flatRight.z * lat, rx: smp.flatRight.x, rz: smp.flatRight.z })
      }
      close()
    }
    for (const run of runs) for (let i = 1; i < run.length; i++) for (let f = 0; f < FACES && quads < MAX_QUADS; f++) this.quad(quads++, run[i - 1], run[i], f, s0)
    return () => {
      const g = this.mesh.geometry
      g.setDrawRange(0, quads * 6)
      this.mesh.visible = quads > 0
      if (quads) for (const name of ['position', 'normal', 'color', 'uv']) g.getAttribute(name).needsUpdate = true
    }
  }

  private quad(q: number, p: Row, n: Row, f: number, s0: number): void {
    const [a, b] = [PROFILE[f], PROFILE[f + 1]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), across = -dy / l, up = dx / l
    ;([[p, a], [n, a], [n, b], [p, b]] as const).forEach(([row, [off, h, light]], k) => {
      const o = q * 12 + k * 3
      this.pos[o] = row.x + row.rx * off; this.pos[o + 1] = row.y + h; this.pos[o + 2] = row.z + row.rz * off
      this.nrm[o] = row.rx * across; this.nrm[o + 1] = up; this.nrm[o + 2] = row.rz * across
      this.tint[o] = 0.42 * light; this.tint[o + 1] = 0.4 * light; this.tint[o + 2] = 0.36 * light
      this.along[q * 8 + k * 2] = row.s - s0
      this.along[q * 8 + k * 2 + 1] = off
    })
  }

  dispose(): void {
    this.mesh.geometry.dispose()
    ;(this.mesh.material as THREE.Material).dispose()
  }
}

interface Row { s: number; x: number; y: number; z: number; rx: number; rz: number }
