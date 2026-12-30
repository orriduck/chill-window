import * as THREE from 'three/webgpu'
import { float, smoothstep, color } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Node = THREE.Node<'float'>

/** A single cross-section sample emitted directly from computed road/crossing deck vertices (tile-anchor-local). */
export interface HighwayFurnitureSample {
  /** Left edge of the paved carriageway (local to tile anchor). */
  lx: number
  ly: number
  lz: number
  /** Right edge of the paved carriageway (local to tile anchor). */
  rx: number
  ry: number
  rz: number
  /** Ground height below left and right edges (local to tile anchor; -Infinity if unknown). */
  lg: number
  rg: number
  /** True when the road is elevated on a bridge/viaduct/overbridge deck. */
  elevated: boolean
  /** True when this edge abuts another parallel/joining bridge deck (suppress outer barrier/pole there). */
  sharedL?: boolean
  sharedR?: boolean
  /** True on bridge approach embankments above grade (places W-beam guardrails). */
  approach?: boolean
  /** Real OSM road class (0 motorway, 1 trunk, 5 ramp/link, etc.). */
  cls: number
  /** Real OSM oneway flag (split interstate carriageways and ramps). */
  oneway: boolean
  /** Cumulative distance along this road/crossing polyline (m). */
  along: number
}

interface SpanPlacement {
  x: number
  y: number
  z: number
  dx: number
  dy: number
  dz: number
  len: number
}

interface PointPlacement {
  x: number
  y: number
  z: number
  /** Unit forward along carriageway (+Z local). */
  fx: number
  fz: number
  /** Unit inward toward carriageway center (+X local). */
  ix: number
  iz: number
  color?: number
}

/** Minimum height above terrain to install embankment W-beam guardrails (AASHTO clear-zone slope threshold). */
const GUARDRAIL_MIN_EMBANK_M = 0.22
const BARRIER_SEG_M = 8.0
const GUARDRAIL_SEG_M = 6.0
/** MUTCD/AASHTO typical arterial/interstate pole spacing (~45-55 m). */
const LIGHT_SPACING_M = 48.0
/** MUTCD Section 3F delineator spacing along highway ramps and shoulders (~18-24 m). */
const DELINEATOR_SPACING_M = 20.0

/** Per-tile instance caps sized so dense twin-interstate 3 km tiles (e.g. I-95) never run out mid-tile. */
const MAX_BARRIERS_PER_TILE = 2800
const MAX_GUARDRAILS_PER_TILE = 2200
const MAX_LIGHTS_PER_TILE = 400
const MAX_DELINEATORS_PER_TILE = 900

/**
 * Collects US highway furniture anchors from real OSM road tags (`cls`, `oneway`, `bridge`, `halfM`)
 * and computed deck/shoulder geometry (`buildTownRoad`, `buildCrossing`), placing standard US MUTCD/AASHTO
 * safety hardware with zero guessed destination/exit/route-number text.
 */
export class HighwayFurnitureCollector {
  readonly style: 'us' | 'eu' = 'us'
  protected readonly barriers: SpanPlacement[] = []
  protected readonly guardrails: SpanPlacement[] = []
  private readonly lights: PointPlacement[] = []
  private readonly delineators: PointPlacement[] = []
  private readonly lightSites: { x: number; z: number }[] = []

  private nextLightId = 0
  private readonly excludeLight?: (x: number, z: number) => boolean

  constructor(excludeLight?: (x: number, z: number) => boolean) {
    this.excludeLight = excludeLight
  }

  /** Process one contiguous road or overbridge crossing run. */
  addRun(samples: readonly HighwayFurnitureSample[]): void {
    if (samples.length < 2) return
    const first = samples[0]
    const isInterstate = first.cls === 0
    const isTrunk = first.cls === 1
    const isRamp = first.cls === 5 && first.oneway
    const hasElevated = samples.some((s) => s.elevated)
    if (!isInterstate && !isTrunk && !isRamp && !hasElevated) return

    let lightDist = LIGHT_SPACING_M * 0.45
    let delinDist = DELINEATOR_SPACING_M * 0.35
    const preferRightSide = (this.nextLightId++ % 2) === 0

    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i]
      const acx = (a.lx + a.rx) * 0.5, acz = (a.lz + a.rz) * 0.5
      const bcx = (b.lx + b.rx) * 0.5, bcz = (b.lz + b.rz) * 0.5
      const segLen = Math.hypot(bcx - acx, bcz - acz)
      if (segLen < 0.25 || segLen > 60) continue

      const segFx = (bcx - acx) / segLen, segFz = (bcz - acz) / segLen
      const widthA = Math.hypot(a.lx - a.rx, a.lz - a.rz)
      const widthB = Math.hypot(b.lx - b.rx, b.lz - b.rz)
      const avgWidth = (widthA + widthB) * 0.5
      if (avgWidth < 2.2) continue

      const elevatedSeg = a.elevated || b.elevated
      const approachSeg = Boolean(a.approach || b.approach)

      // 1. Continuous edge barriers: profiled F-shape concrete Jersey barriers on elevated bridges/viaducts
      //    and divided motorway median edges; W-beam galvanized steel guardrails on approach ramps & embankments.
      for (const side of ['L', 'R'] as const) {
        const shared = side === 'L' ? (a.sharedL || b.sharedL) : (a.sharedR || b.sharedR)
        if (shared) continue
        const p0x = side === 'L' ? a.lx : a.rx
        const p0y = side === 'L' ? a.ly : a.ry
        const p0z = side === 'L' ? a.lz : a.rz
        const p1x = side === 'L' ? b.lx : b.rx
        const p1y = side === 'L' ? b.ly : b.ry
        const p1z = side === 'L' ? b.lz : b.rz
        const g0 = side === 'L' ? a.lg : a.rg
        const g1 = side === 'L' ? b.lg : b.rg
        const edgeLen = Math.hypot(p1x - p0x, p1z - p0z)
        if (edgeLen < 0.4) continue

        const drop0 = Number.isFinite(g0) ? p0y - g0 : (elevatedSeg ? 4 : 0)
        const drop1 = Number.isFinite(g1) ? p1y - g1 : (elevatedSeg ? 4 : 0)
        const maxDrop = Math.max(drop0, drop1)

        // Offset slightly inward so barriers sit flush on the deck/shoulder edge, never floating over air.
        const inwardSign = side === 'L' ? -1 : 1
        const lvx = a.lx - a.rx
        const lvz = a.lz - a.rz
        const lLen = Math.hypot(lvx, lvz) || 1
        const ix = (lvx / lLen) * inwardSign, iz = (lvz / lLen) * inwardSign

        const useBarrier =
          (elevatedSeg && (isInterstate || isTrunk || isRamp || avgWidth >= 4.5)) ||
          (isInterstate && a.oneway && side === 'L' && maxDrop >= 0.0)
        // Require a genuine embankment drop (>= 0.80 m) on non-interstate at-grade trunks/ramps so flat Y-intersection
        // grass islands don't collect stray W-beam guardrail stubs along 25 cm lawn curbs.
        const railDropMin = isInterstate ? GUARDRAIL_MIN_EMBANK_M : 0.80
        const useGuardrail = !useBarrier && (
          ((isInterstate || isTrunk || isRamp) && (approachSeg || maxDrop >= railDropMin)) ||
          elevatedSeg
        )

        if (useBarrier && this.barriers.length < MAX_BARRIERS_PER_TILE) {
          const inset = 0.24
          const bx0 = p0x + ix * inset, bz0 = p0z + iz * inset
          const bx1 = p1x + ix * inset, bz1 = p1z + iz * inset
          if (side === 'L') this.pushSpan(this.barriers, bx1, p1y, bz1, bx0, p0y, bz0, BARRIER_SEG_M, MAX_BARRIERS_PER_TILE)
          else this.pushSpan(this.barriers, bx0, p0y, bz0, bx1, p1y, bz1, BARRIER_SEG_M, MAX_BARRIERS_PER_TILE)
        } else if (useGuardrail && this.guardrails.length < MAX_GUARDRAILS_PER_TILE) {
          const inset = 0.24
          const gx0 = p0x + ix * inset, gz0 = p0z + iz * inset
          const gx1 = p1x + ix * inset, gz1 = p1z + iz * inset
          // Reverse left-side span direction so W-beam face (+X) always faces inward toward travel lanes.
          if (side === 'L') this.pushSpan(this.guardrails, gx1, p1y, gz1, gx0, p0y, gz0, GUARDRAIL_SEG_M, MAX_GUARDRAILS_PER_TILE)
          else this.pushSpan(this.guardrails, gx0, p0y, gz0, gx1, p1y, gz1, GUARDRAIL_SEG_M, MAX_GUARDRAILS_PER_TILE)
        }
      }

      // 2. Cobra-head streetlights along interstates, trunks, overbridges, and viaducts.
      lightDist -= segLen
      const spacing = elevatedSeg ? 38.0 : LIGHT_SPACING_M
      if (lightDist <= 0 && (isInterstate || isTrunk || elevatedSeg) && avgWidth >= 5.0 && this.lights.length < MAX_LIGHTS_PER_TILE) {
        lightDist = spacing
        const midX = (acx + bcx) * 0.5, midZ = (acz + bcz) * 0.5
        if (this.isFarFrom(this.lightSites, midX, midZ, 24)) {
          const lx = (a.lx + b.lx) * 0.5, ly = (a.ly + b.ly) * 0.5, lz = (a.lz + b.lz) * 0.5
          const rx = (a.rx + b.rx) * 0.5, ry = (a.ry + b.ry) * 0.5, rz = (a.rz + b.rz) * 0.5
          const sL = a.sharedL || b.sharedL, sR = a.sharedR || b.sharedR
          const pickRight = (preferRightSide && !sR) || Boolean(sL && !sR)
          if ((!pickRight && !sL) || (pickRight && !sR)) {
            const px = pickRight ? rx : lx, py = pickRight ? ry : ly, pz = pickRight ? rz : lz
            const oppX = pickRight ? lx : rx, oppZ = pickRight ? lz : rz
            const dLen = Math.hypot(oppX - px, oppZ - pz) || 1
            const ix = (oppX - px) / dLen, iz = (oppZ - pz) / dLen
            const inset = elevatedSeg ? 0.24 : -0.10
            const lightX = px + ix * inset, lightZ = pz + iz * inset
            if (!this.excludeLight || !this.excludeLight(lightX, lightZ)) {
              this.lights.push({ x: lightX, y: py, z: lightZ, fx: segFx, fz: segFz, ix, iz })
              this.lightSites.push({ x: midX, z: midZ })
            }
          }
        }
      }

      // 3. Roadside MUTCD reflector/delineator posts (white outer right edge, amber left/median edge).
      delinDist -= segLen
      if (delinDist <= 0 && (isInterstate || isTrunk || isRamp) && this.delineators.length < MAX_DELINEATORS_PER_TILE) {
        delinDist = DELINEATOR_SPACING_M
        const lx = (a.lx + b.lx) * 0.5, ly = (a.ly + b.ly) * 0.5, lz = (a.lz + b.lz) * 0.5
        const rx = (a.rx + b.rx) * 0.5, ry = (a.ry + b.ry) * 0.5, rz = (a.rz + b.rz) * 0.5
        const dLen = Math.hypot(lx - rx, lz - rz) || 1
        const toLx = (lx - rx) / dLen, toLz = (lz - rz) / dLen
        if (!a.sharedR && !b.sharedR && this.delineators.length < MAX_DELINEATORS_PER_TILE) {
          this.delineators.push({
            x: rx + toLx * 0.12, y: ry, z: rz + toLz * 0.12,
            fx: segFx, fz: segFz, ix: toLx, iz: toLz,
            color: 0xf4f6f8 // MUTCD white outer right edge
          })
        }
        if (!a.sharedL && !b.sharedL && (isInterstate || isRamp) && this.delineators.length < MAX_DELINEATORS_PER_TILE) {
          this.delineators.push({
            x: lx - toLx * 0.12, y: ly, z: lz - toLz * 0.12,
            fx: segFx, fz: segFz, ix: -toLx, iz: -toLz,
            color: 0xf5b82e // MUTCD amber left/median edge
          })
        }
      }
    }
  }

  get counts(): { barriers: number; guardrails: number; lights: number; delineators: number } {
    return {
      barriers: this.barriers.length,
      guardrails: this.guardrails.length,
      lights: this.lights.length,
      delineators: this.delineators.length
    }
  }

  get empty(): boolean {
    return this.barriers.length === 0 && this.guardrails.length === 0 &&
      this.lights.length === 0 && this.delineators.length === 0
  }

  private isFarFrom(sites: readonly { x: number; z: number }[], x: number, z: number, minDist: number): boolean {
    const minD2 = minDist * minDist
    for (let i = 0; i < sites.length; i++) {
      const dx = sites[i].x - x, dz = sites[i].z - z
      if (dx * dx + dz * dz < minD2) return false
    }
    return true
  }

  protected pushSpan(
    out: SpanPlacement[],
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    segM: number,
    maxCount: number
  ): void {
    const horiz = Math.hypot(x1 - x0, z1 - z0)
    if (horiz < 0.4) return
    const n = Math.max(1, Math.round(horiz / segM))
    for (let k = 0; k < n && out.length < maxCount; k++) {
      const t0 = k / n, t1 = (k + 1) / n
      const ax = x0 + (x1 - x0) * t0, ay = y0 + (y1 - y0) * t0, az = z0 + (z1 - z0) * t0
      const bx = x0 + (x1 - x0) * t1, by = y0 + (y1 - y0) * t1, bz = z0 + (z1 - z0) * t1
      const len = Math.hypot(bx - ax, by - ay, bz - az)
      if (len < 0.35) continue
      out.push({
        x: (ax + bx) * 0.5,
        y: (ay + by) * 0.5,
        z: (az + bz) * 0.5,
        dx: (bx - ax) / len,
        dy: (by - ay) / len,
        dz: (bz - az) / len,
        len
      })
    }
  }

  /** Build instanced WebGPU meshes for this tile (all geometries & materials shared lazily — 0 MB boot bloat). */
  buildMeshes(uDaylight?: Node): THREE.InstancedMesh[] {
    if (this.empty) return []
    const assets = getSharedAssets(uDaylight)
    const meshes: THREE.InstancedMesh[] = []
    const mat4 = new THREE.Matrix4()
    const pos = new THREE.Vector3()
    const quat = new THREE.Quaternion()
    const scale = new THREE.Vector3()
    const up = new THREE.Vector3(0, 1, 0)
    const basisX = new THREE.Vector3()
    const basisY = new THREE.Vector3()
    const basisZ = new THREE.Vector3()
    const basis = new THREE.Matrix4()
    const tmpCol = new THREE.Color()

    const makeInst = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material, count: number): THREE.InstancedMesh => {
      const m = new THREE.InstancedMesh(geo, mat, count)
      m.name = name
      m.matrixAutoUpdate = false
      m.castShadow = false
      m.receiveShadow = true
      m.userData.sharedGeo = true
      m.userData.isHighwayFurniture = true
      m.userData.kitReveal = 0
      return m
    }

    const setSpanMatrix = (m: THREE.InstancedMesh, idx: number, s: SpanPlacement): void => {
      basisZ.set(s.dx, s.dy, s.dz).normalize()
      basisX.crossVectors(up, basisZ)
      if (basisX.lengthSq() < 1e-6) basisX.set(1, 0, 0)
      basisX.normalize()
      basisY.crossVectors(basisZ, basisX).normalize()
      basis.makeBasis(basisX, basisY, basisZ)
      quat.setFromRotationMatrix(basis)
      pos.set(s.x, s.y, s.z)
      // Slight overlap (+1.5%) eliminates hairline cracks between consecutive precast/rail segments.
      scale.set(1, 1, s.len * 1.015)
      mat4.compose(pos, quat, scale)
      m.setMatrixAt(idx, mat4)
    }

    if (this.barriers.length > 0) {
      const m = makeInst('HighwayJerseyBarriers', assets.jerseyGeo, assets.concreteMat, this.barriers.length)
      for (let i = 0; i < this.barriers.length; i++) setSpanMatrix(m, i, this.barriers[i])
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
      meshes.push(m)
    }

    if (this.guardrails.length > 0) {
      const m = makeInst('HighwayGuardrails', assets.guardrailGeo, assets.galvMat, this.guardrails.length)
      for (let i = 0; i < this.guardrails.length; i++) setSpanMatrix(m, i, this.guardrails[i])
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
      meshes.push(m)
    }

    if (this.lights.length > 0) {
      const poles = makeInst('HighwayCobraPoles', assets.cobraPoleGeo, assets.galvMat, this.lights.length)
      const bulbs = makeInst('HighwayCobraBulbs', assets.cobraBulbGeo, assets.bulbMat, this.lights.length)
      bulbs.receiveShadow = false
      for (let i = 0; i < this.lights.length; i++) {
        const l = this.lights[i]
        basisX.set(l.ix, 0, l.iz).normalize()
        basisY.set(0, 1, 0)
        basisZ.crossVectors(basisX, basisY).normalize()
        basis.makeBasis(basisX, basisY, basisZ)
        quat.setFromRotationMatrix(basis)
        pos.set(l.x, l.y, l.z)
        scale.set(1, 1, 1)
        mat4.compose(pos, quat, scale)
        poles.setMatrixAt(i, mat4)
        bulbs.setMatrixAt(i, mat4)
      }
      poles.instanceMatrix.needsUpdate = true
      bulbs.instanceMatrix.needsUpdate = true
      poles.computeBoundingSphere()
      bulbs.computeBoundingSphere()
      meshes.push(poles, bulbs)
    }

    if (this.delineators.length > 0) {
      const posts = makeInst('HighwayDelineators', assets.delineatorPostGeo, assets.concreteMat, this.delineators.length)
      const refl = makeInst('HighwayDelineatorReflectors', assets.delineatorReflGeo, assets.reflectorMat, this.delineators.length)
      refl.receiveShadow = false
      for (let i = 0; i < this.delineators.length; i++) {
        const d = this.delineators[i]
        basisX.set(d.ix, 0, d.iz).normalize()
        basisZ.crossVectors(basisX, up).normalize()
        basis.makeBasis(basisX, up, basisZ)
        quat.setFromRotationMatrix(basis)
        pos.set(d.x, d.y, d.z)
        scale.set(1, 1, 1)
        mat4.compose(pos, quat, scale)
        posts.setMatrixAt(i, mat4)
        refl.setMatrixAt(i, mat4)
        refl.setColorAt(i, tmpCol.setHex(d.color ?? 0xf4f6f8))
      }
      posts.instanceMatrix.needsUpdate = true
      refl.instanceMatrix.needsUpdate = true
      if (refl.instanceColor) refl.instanceColor.needsUpdate = true
      posts.computeBoundingSphere()
      refl.computeBoundingSphere()
      meshes.push(posts, refl)
    }

    return meshes
  }
}

interface SharedAssets {
  jerseyGeo: THREE.BufferGeometry
  guardrailGeo: THREE.BufferGeometry
  cobraPoleGeo: THREE.BufferGeometry
  cobraBulbGeo: THREE.BufferGeometry
  delineatorPostGeo: THREE.BufferGeometry
  delineatorReflGeo: THREE.BufferGeometry
  concreteMat: THREE.MeshStandardNodeMaterial
  galvMat: THREE.MeshStandardNodeMaterial
  bulbMat: THREE.MeshStandardNodeMaterial
  reflectorMat: THREE.MeshStandardNodeMaterial
}

let cachedAssets: SharedAssets | null = null
let cachedDaylight: Node | undefined

export function tintGeo(geo: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo
  if (g.hasAttribute('uv')) g.deleteAttribute('uv')
  const n = g.getAttribute('position').count
  const c = new THREE.Color(hex)
  const arr = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r
    arr[i * 3 + 1] = c.g
    arr[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  return g
}

/** Extrudes a closed 2D cross-section `[x, y]` CCW along `z in [-halfLen, +halfLen]` with crisp flat-shaded normals. */
export function extrudeProfileZ(profile: readonly [number, number][], halfLen: number, capHex: number, sideHex: (segIdx: number) => number): THREE.BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const c = new THREE.Color()
  const n = profile.length
  const pushTri = (a: [number, number, number], b: [number, number, number], d: [number, number, number], hex: number) => {
    pos.push(...a, ...b, ...d)
    c.setHex(hex)
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b)
  }
  for (let i = 0; i < n; i++) {
    const [x0, y0] = profile[i]
    const [x1, y1] = profile[(i + 1) % n]
    const hex = sideHex(i)
    pushTri([x0, y0, -halfLen], [x1, y1, -halfLen], [x1, y1, halfLen], hex)
    pushTri([x0, y0, -halfLen], [x1, y1, halfLen], [x0, y0, halfLen], hex)
  }
  for (let i = 1; i + 1 < n; i++) {
    const [x0, y0] = profile[0], [x1, y1] = profile[i], [x2, y2] = profile[i + 1]
    pushTri([x0, y0, -halfLen], [x2, y2, -halfLen], [x1, y1, -halfLen], capHex)
    pushTri([x0, y0, halfLen], [x1, y1, halfLen], [x2, y2, halfLen], capHex)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

function createJerseyBarrierGeometry(): THREE.BufferGeometry {
  // Real US F-shape / New Jersey concrete barrier profile (base 0.62 m, lower slope to 0.34 m, upper near-vertical to 0.96 m).
  const profile: [number, number][] = [
    [-0.31, -0.06],
    [0.31, -0.06],
    [0.31, 0.08],
    [0.15, 0.34],
    [0.09, 0.96],
    [-0.09, 0.96],
    [-0.15, 0.34],
    [-0.31, 0.08]
  ]
  return extrudeProfileZ(profile, 0.5, 0x99958d, (i) => {
    if (i === 4) return 0xcdc9c0 // lighter concrete top cap
    if (i === 1 || i === 7) return 0xa09c93 // weathered toe
    return 0xbcb8af
  })
}

function createGuardrailGeometry(): THREE.BufferGeometry {
  // Unit-length (1.0 m in Z) corrugated W-beam steel ribbon + steel I-posts & blockout spacers anchored -0.45 m.
  const railProfile: [number, number][] = [
    [-0.04, 0.51],
    [0.04, 0.56],
    [0.01, 0.67],
    [0.04, 0.78],
    [-0.04, 0.83],
    [-0.07, 0.78],
    [-0.04, 0.67],
    [-0.07, 0.56]
  ]
  const rail = extrudeProfileZ(railProfile, 0.5, 0x8e969e, () => 0xb2b9c0)
  // Two vertical galvanized I-posts per unit length (at 4 m scale => posts every 2.0 m, standard US AASHTO spacing).
  const parts: THREE.BufferGeometry[] = [rail]
  for (const z of [-0.25, 0.25]) {
    const post = new THREE.BoxGeometry(0.11, 1.32, 0.025).translate(-0.14, 0.21, z)
    const blockout = new THREE.BoxGeometry(0.14, 0.34, 0.022).translate(-0.08, 0.67, z)
    parts.push(tintGeo(post, 0x6f777f), tintGeo(blockout, 0x5c646c))
  }
  const merged = mergeGeometries(parts)!
  for (const p of parts) p.dispose()
  merged.computeBoundingSphere()
  return merged
}

function createCobraLightGeometries(): { pole: THREE.BufferGeometry; bulb: THREE.BufferGeometry } {
  const parts: THREE.BufferGeometry[] = []
  parts.push(tintGeo(new THREE.BoxGeometry(0.42, 0.68, 0.42).translate(0, -0.12, 0), 0x9b9890))
  parts.push(tintGeo(new THREE.CylinderGeometry(0.075, 0.145, 9.0, 8).translate(0, 4.72, 0), 0x9ca4ac))
  const armPts: [number, number][] = [
    [0.0, 8.65],
    [0.75, 9.30],
    [1.60, 9.76],
    [2.45, 9.96],
    [2.95, 9.94]
  ]
  for (let i = 1; i < armPts.length; i++) {
    const [x0, y0] = armPts[i - 1], [x1, y1] = armPts[i]
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy)
    const seg = new THREE.CylinderGeometry(0.042, 0.052, len + 0.06, 6)
    seg.rotateZ(-Math.PI * 0.5 + Math.atan2(dy, dx))
    seg.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, 0)
    parts.push(tintGeo(seg, 0x969ea6))
  }
  parts.push(tintGeo(new THREE.BoxGeometry(0.82, 0.14, 0.36).translate(2.98, 9.92, 0), 0x626870))
  const pole = mergeGeometries(parts)!
  for (const p of parts) p.dispose()
  pole.computeBoundingSphere()

  const bulb = new THREE.BoxGeometry(0.62, 0.06, 0.26).translate(2.98, 9.83, 0).toNonIndexed()
  bulb.computeBoundingSphere()
  return { pole, bulb }
}

function createDelineatorGeometries(): { post: THREE.BufferGeometry; refl: THREE.BufferGeometry } {
  const post = tintGeo(new THREE.BoxGeometry(0.075, 1.32, 0.04).translate(0, 0.36, 0), 0xd8dce0)
  const refl = new THREE.BoxGeometry(0.09, 0.22, 0.055).translate(0, 0.88, 0).toNonIndexed()
  post.computeBoundingSphere()
  refl.computeBoundingSphere()
  return { post, refl }
}

function getSharedAssets(uDaylight?: Node): SharedAssets {
  if (cachedAssets && (cachedDaylight === uDaylight || !uDaylight)) return cachedAssets
  if (cachedAssets) {
    const night = float(1).sub(smoothstep(0.22, 0.62, uDaylight!))
    cachedAssets.bulbMat.emissiveNode = color('#ffe3b2').mul(night.mul(1.85).add(0.06))
    cachedAssets.reflectorMat.emissiveNode = color('#fff0cf').mul(night.mul(0.85))
    cachedDaylight = uDaylight
    return cachedAssets
  }

  const jerseyGeo = createJerseyBarrierGeometry()
  const guardrailGeo = createGuardrailGeometry()
  const { pole: cobraPoleGeo, bulb: cobraBulbGeo } = createCobraLightGeometries()
  const { post: delineatorPostGeo, refl: delineatorReflGeo } = createDelineatorGeometries()

  const night = uDaylight ? float(1).sub(smoothstep(0.22, 0.62, uDaylight)) : float(0)

  const concreteMat = new THREE.MeshStandardNodeMaterial({
    vertexColors: true,
    roughness: 0.90,
    metalness: 0.02
  })
  const galvMat = new THREE.MeshStandardNodeMaterial({
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.68
  })
  const bulbMat = new THREE.MeshStandardNodeMaterial({
    color: 0xe6dcc8,
    roughness: 0.35,
    metalness: 0.05
  })
  bulbMat.emissiveNode = color('#ffe3b2').mul(night.mul(1.85).add(0.06))

  const reflectorMat = new THREE.MeshStandardNodeMaterial({
    color: 0xffffff,
    roughness: 0.25,
    metalness: 0.1
  })
  reflectorMat.emissiveNode = color('#fff0cf').mul(night.mul(0.85))

  cachedDaylight = uDaylight
  cachedAssets = {
    jerseyGeo,
    guardrailGeo,
    cobraPoleGeo,
    cobraBulbGeo,
    delineatorPostGeo,
    delineatorReflGeo,
    concreteMat,
    galvMat,
    bulbMat,
    reflectorMat
  }
  return cachedAssets
}
