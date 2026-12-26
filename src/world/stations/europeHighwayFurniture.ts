import * as THREE from 'three/webgpu'
import { float, smoothstep, texture } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { HighwayFurnitureCollector, extrudeProfileZ, tintGeo, type HighwayFurnitureSample } from './highwayFurniture'
import type { ExitSign } from './legRoads'

type Node = THREE.Node<'float'>

const RAIL_SEG_M = 8
const RAIL_INSET_M = 0.24
/** On a deck the rail stands before the parapet. */
const RAIL_DECK_INSET_M = 0.6
/** A trunk road or ramp has a guard rail where the land beside it lies this much lower. */
const RAIL_DROP_M = 0.8
const POST_PITCH_M = 50
const WALL_SEG_M = 4
/** A noise wall this near to a road stands on the height of the road. */
const WALL_ROAD_M = 9
const WALL_FOOT_M = 0.5
const SIGN_REACH_M = 12
const SIGN_BEFORE_EXIT_M = 30
const SIGN_OUT_M = 2.4
const SIGN_W_M = 4.4
const SIGN_H_M = 2.5
const SIGN_FOOT_M = 2.1
const CELL_W = 384
const CELL_H = 218
const COLUMNS = 4
const MAX_SPANS = 4000

const SIGN_GREEN = '#00743f'
const SIGN_BLUE = '#0b4ea2'

interface PlacedSign { x: number; y: number; z: number; fx: number; fz: number; ground: number; cell: number }
interface WallPanel { x: number; z: number; dx: number; dz: number; len: number; foot: number; top: number; shade: number }

const WALL_SHADES = [0x9a8464, 0x8b9688, 0xb0aca2]

/** Steel guard rails, marker posts, noise walls and exit signs of the motorways of Switzerland, Austria and Germany. */
export class EuropeHighwayFurniture extends HighwayFurnitureCollector {
  override readonly style: 'us' | 'eu' = 'eu'
  private readonly posts: { x: number; y: number; z: number; fx: number; fz: number }[] = []
  private readonly panels: WallPanel[] = []
  private readonly signs: PlacedSign[] = []
  private readonly edges: { x: number; y: number; z: number }[] = []
  private readonly waiting: { x: number; z: number; sign: ExitSign }[]

  constructor(private readonly atlas: SignAtlas | null = null, signs: readonly { x: number; z: number; sign: ExitSign }[] = []) {
    super()
    this.waiting = [...signs]
  }

  override addRun(samples: readonly HighwayFurnitureSample[]): void {
    if (samples.length < 2) return
    const { cls, oneway } = samples[0], motorway = cls === 0, ramp = cls === 5 && oneway
    if (!motorway && cls !== 1 && !ramp) return
    let next = POST_PITCH_M / 2
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i], len = Math.hypot(b.lx + b.rx - a.lx - a.rx, b.lz + b.rz - a.lz - a.rz) / 2
      if (len < 0.25 || len > 60) continue
      const deck = a.elevated || b.elevated, inset = deck ? RAIL_DECK_INSET_M : RAIL_INSET_M
      const wide = Math.hypot(a.lx - a.rx, a.lz - a.rz) || 1, ox = (a.lx - a.rx) / wide, oz = (a.lz - a.rz) / wide
      this.edges.push({ x: b.lx, y: b.ly, z: b.lz }, { x: b.rx, y: b.ry, z: b.rz })
      if (!(a.sharedL || b.sharedL) && (motorway || deck || Math.max(a.ly - a.lg, b.ly - b.lg) >= RAIL_DROP_M)) {
        this.pushSpan(this.guardrails, b.lx - ox * inset, b.ly, b.lz - oz * inset, a.lx - ox * inset, a.ly, a.lz - oz * inset, RAIL_SEG_M, MAX_SPANS)
      }
      if (!(a.sharedR || b.sharedR)) {
        if (motorway || deck || Math.max(a.ry - a.rg, b.ry - b.rg) >= RAIL_DROP_M) {
          this.pushSpan(this.guardrails, a.rx + ox * inset, a.ry, a.rz + oz * inset, b.rx + ox * inset, b.ry, b.rz + oz * inset, RAIL_SEG_M, MAX_SPANS)
        }
        next -= len
        if (next <= 0) {
          next = POST_PITCH_M
          const f = Math.hypot(b.rx - a.rx, b.rz - a.rz) || 1
          this.posts.push({ x: b.rx + ox * 0.06, y: b.ry, z: b.rz + oz * 0.06, fx: (b.rx - a.rx) / f, fz: (b.rz - a.rz) / f })
        }
      }
    }
    if (motorway && oneway) this.placeSigns(samples)
  }

  private placeSigns(samples: readonly HighwayFurnitureSample[]): void {
    for (let w = this.waiting.length - 1; w >= 0; w--) {
      const { x, z, sign } = this.waiting[w]
      let best = -1, near = SIGN_REACH_M
      samples.forEach((s, i) => { const d = Math.hypot((s.lx + s.rx) / 2 - x, (s.lz + s.rz) / 2 - z); if (d < near) { near = d; best = i } })
      if (best < 0 || !this.atlas) continue
      if (!sign.aheadM) while (best > 1 && samples[best].along > samples[0].along && this.alongOf(samples, best, x, z) < SIGN_BEFORE_EXIT_M) best--
      const s = samples[best], p = samples[Math.max(0, best - 1)], q = samples[Math.min(samples.length - 1, best + 1)]
      const f = Math.hypot(q.rx - p.rx, q.rz - p.rz) || 1, fx = (q.rx - p.rx) / f, fz = (q.rz - p.rz) / f
      const wide = Math.hypot(s.lx - s.rx, s.lz - s.rz) || 1, out = SIGN_OUT_M / wide
      this.signs.push({
        x: s.rx + (s.rx - s.lx) * out, y: s.ry, z: s.rz + (s.rz - s.lz) * out, fx, fz,
        ground: Number.isFinite(s.rg) ? Math.min(s.rg, s.ry) : s.ry, cell: this.atlas.cellOf(sign)
      })
      this.waiting.splice(w, 1)
    }
  }

  private alongOf(samples: readonly HighwayFurnitureSample[], i: number, x: number, z: number): number {
    const s = samples[i]
    return Math.hypot((s.lx + s.rx) / 2 - x, (s.lz + s.rz) / 2 - z)
  }

  /** A noise wall with its corners local to the tile. Call it after the roads. */
  addWall(points: readonly { x: number; z: number }[], highM: number, ground: (x: number, z: number) => number, shade: number): void {
    const near = this.edges.filter((e) => points.some((p) => Math.hypot(p.x - e.x, p.z - e.z) < 120))
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], run = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(run / WALL_SEG_M))
      if (run < 0.5) continue
      for (let k = 0; k < n && this.panels.length < MAX_SPANS; k++) {
        const x = a.x + ((b.x - a.x) * (k + 0.5)) / n, z = a.z + ((b.z - a.z) * (k + 0.5)) / n, land = ground(x, z)
        if (!Number.isFinite(land)) continue
        let road = -Infinity, reach = WALL_ROAD_M
        for (const e of near) { const d = Math.hypot(e.x - x, e.z - z); if (d < reach) { reach = d; road = e.y } }
        this.panels.push({ x, z, dx: (b.x - a.x) / run, dz: (b.z - a.z) / run, len: run / n, foot: land - WALL_FOOT_M, top: Math.max(land, road) + highM, shade })
      }
    }
  }

  override get empty(): boolean {
    return super.empty && !this.posts.length && !this.panels.length && !this.signs.length
  }

  get europeCounts(): { rails: number; posts: number; panels: number; signs: number } {
    return { rails: this.guardrails.length, posts: this.posts.length, panels: this.panels.length, signs: this.signs.length }
  }

  override buildMeshes(uDaylight?: Node): THREE.InstancedMesh[] {
    const out = super.buildMeshes(uDaylight), assets = europeAssets(), m4 = new THREE.Matrix4(), tint = new THREE.Color()
    const lay = (name: string, geo: THREE.BufferGeometry, count: number, place: (i: number) => void, mat: THREE.Material = assets.matt): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(geo, mat, count)
      mesh.name = name
      mesh.matrixAutoUpdate = false
      mesh.receiveShadow = true
      mesh.userData.sharedGeo = true
      mesh.userData.isHighwayFurniture = true
      mesh.userData.kitReveal = 0
      for (let i = 0; i < count; i++) { place(i); mesh.setMatrixAt(i, m4) }
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
      out.push(mesh)
      return mesh
    }
    // Columns of the matrix: across, up, along.
    const frame = (fx: number, fz: number, x: number, y: number, z: number, high = 1, long = 1) => m4.set(fz, 0, fx * long, x, 0, high, 0, y, -fx, 0, fz * long, z, 0, 0, 0, 1)
    if (this.posts.length) lay('EuropeMarkerPosts', assets.post, this.posts.length, (i) => { const p = this.posts[i]; frame(p.fx, p.fz, p.x, p.y, p.z) })
    if (this.panels.length) {
      const walls = lay('EuropeNoiseWalls', assets.panel, this.panels.length, (i) => { const p = this.panels[i]; frame(p.dx, p.dz, p.x, p.foot, p.z, p.top - p.foot, p.len) })
      this.panels.forEach((p, i) => walls.setColorAt(i, tint.setHex(WALL_SHADES[p.shade % WALL_SHADES.length])))
      if (walls.instanceColor) walls.instanceColor.needsUpdate = true
    }
    if (this.signs.length && this.atlas) {
      const legs = lay('EuropeSignPosts', assets.signPosts, this.signs.length, (i) => { const s = this.signs[i], foot = s.ground - 0.5; frame(s.fx, s.fz, s.x, foot, s.z, s.y + SIGN_FOOT_M + SIGN_H_M - foot) }, assets.matt)
      legs.castShadow = false
      const byCell = new Map<number, PlacedSign[]>()
      for (const s of this.signs) { const l = byCell.get(s.cell); if (l) l.push(s); else byCell.set(s.cell, [s]) }
      for (const [cell, list] of byCell) lay('EuropeExitSign', this.atlas.board(cell), list.length, (i) => { const s = list[i]; frame(s.fx, s.fz, s.x, s.y + SIGN_FOOT_M, s.z) }, this.atlas.material(uDaylight))
    }
    return out
  }
}

interface EuropeAssets { post: THREE.BufferGeometry; panel: THREE.BufferGeometry; signPosts: THREE.BufferGeometry; matt: THREE.MeshStandardNodeMaterial }
let assets: EuropeAssets | null = null

function europeAssets(): EuropeAssets {
  if (assets) return assets
  const join = (parts: THREE.BufferGeometry[]) => {
    const geo = mergeGeometries(parts)!
    for (const p of parts) p.dispose()
    geo.computeBoundingSphere()
    return geo
  }
  const body: [number, number][] = [[-0.06, -0.4], [0.06, -0.4], [0.06, 0.98], [-0.06, 1.05]]
  const post = join([
    extrudeProfileZ(body, 0.05, 0xf1f1ec, () => 0xf1f1ec),
    tintGeo(new THREE.BoxGeometry(0.125, 0.2, 0.105).translate(0, 0.78, 0), 0x17181a),
    tintGeo(new THREE.BoxGeometry(0.05, 0.13, 0.112).translate(0, 0.78, 0), 0xe9edf0)
  ])
  // One panel is 1 m long and 1 m high: the instance gives its real size.
  const boards = Array.from({ length: 6 }, (_, i) => tintGeo(new THREE.BoxGeometry(i % 2 ? 0.11 : 0.15, 1 / 6, 1).translate(0, (i + 0.5) / 6, 0), i % 2 ? 0xc9c9c9 : 0xf2f2f2))
  const panel = join([...boards, tintGeo(new THREE.BoxGeometry(0.24, 1.02, 0.045).translate(0, 0.51, 0.5), 0x8d9296), tintGeo(new THREE.BoxGeometry(0.2, 0.02, 1).translate(0, 1.005, 0), 0xa9adb0)])
  const signPosts = join([-SIGN_W_M / 3, SIGN_W_M / 3].map((x) => tintGeo(new THREE.BoxGeometry(0.14, 0.98, 0.14).translate(x, 0.49, 0.12), 0x8b9197)))
  const matt = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05 })
  assets = { post, panel, signPosts, matt }
  return assets
}

/** The faces of all exit signs of one line on one texture. */
export class SignAtlas {
  private readonly cells = new Map<string, number>()
  private readonly boards = new Map<number, THREE.BufferGeometry>()
  private readonly map: THREE.CanvasTexture
  private readonly rows: number
  private mat: THREE.MeshStandardNodeMaterial | null = null

  private constructor(faces: readonly ExitSign[], canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
    faces.forEach((f, i) => {
      this.cells.set(faceKey(f), i)
      drawSign(ctx, f, (i % COLUMNS) * CELL_W, Math.floor(i / COLUMNS) * CELL_H)
    })
    this.rows = Math.ceil(faces.length / COLUMNS)
    this.map = new THREE.CanvasTexture(canvas)
    this.map.colorSpace = THREE.SRGBColorSpace
    this.map.anisotropy = 8
    this.map.generateMipmaps = true
    this.map.minFilter = THREE.LinearMipmapLinearFilter
  }

  /** null where there is no canvas (tests) or no sign. */
  static of(signs: readonly ExitSign[]): SignAtlas | null {
    if (typeof document === 'undefined' || !signs.length) return null
    const faces = [...new Map(signs.map((s) => [faceKey(s), s])).values()], canvas = document.createElement('canvas')
    canvas.width = COLUMNS * CELL_W
    canvas.height = Math.ceil(faces.length / COLUMNS) * CELL_H
    const ctx = canvas.getContext('2d')
    return ctx ? new SignAtlas(faces, canvas, ctx) : null
  }

  cellOf(sign: ExitSign): number {
    return this.cells.get(faceKey(sign)) ?? 0
  }

  material(uDaylight?: Node): THREE.MeshStandardNodeMaterial {
    if (!this.mat) {
      this.mat = new THREE.MeshStandardNodeMaterial({ map: this.map, roughness: 0.55, metalness: 0 })
      // The face throws back the light of the cars.
      if (uDaylight) this.mat.emissiveNode = texture(this.map).rgb.mul(float(1).sub(smoothstep(0.22, 0.62, uDaylight)).mul(0.4))
    }
    return this.mat
  }

  /** The board of one sign: the face looks back along the road (-Z), +X points to the left of a driver. */
  board(cell: number): THREE.BufferGeometry {
    const known = this.boards.get(cell)
    if (known) return known
    const u0 = (cell % COLUMNS) / COLUMNS, u1 = u0 + 1 / COLUMNS, v1 = 1 - Math.floor(cell / COLUMNS) / this.rows, v0 = v1 - 1 / this.rows, w = SIGN_W_M / 2, edge = 0.012 / COLUMNS
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute([w, 0, 0, -w, 0, 0, -w, SIGN_H_M, 0, w, SIGN_H_M, 0, w, 0, 0.04, -w, 0, 0.04, -w, SIGN_H_M, 0.04, w, SIGN_H_M, 0.04], 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3))
    // The back takes the pale rim of the face.
    const rim = [u0 + edge, v0 + edge]
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v1, ...rim, ...rim, ...rim, ...rim], 2))
    geo.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6])
    geo.computeBoundingSphere()
    this.boards.set(cell, geo)
    return geo
  }

  dispose(): void {
    this.map.dispose()
    this.mat?.dispose()
    for (const g of this.boards.values()) g.dispose()
  }
}

const faceKey = (s: ExitSign) => `${s.country}|${s.ref}|${s.name}|${s.aheadM}`

/** White letters on green in Switzerland and on blue in Austria and Germany, with the number of the exit. */
function drawSign(ctx: CanvasRenderingContext2D, s: ExitSign, x: number, y: number): void {
  const ground = s.country === 'ch' ? SIGN_GREEN : SIGN_BLUE, pad = 9
  ctx.fillStyle = '#c9cdd0'
  ctx.fillRect(x, y, CELL_W, CELL_H)
  ctx.fillStyle = ground
  ctx.fillRect(x + 4, y + 4, CELL_W - 8, CELL_H - 8)
  ctx.strokeStyle = ctx.fillStyle = '#ffffff'
  ctx.lineWidth = 5
  ctx.strokeRect(x + pad, y + pad, CELL_W - 2 * pad, CELL_H - 2 * pad)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  if (s.ref) {
    ctx.font = 'bold 40px Helvetica, Arial, sans-serif'
    const w = Math.max(56, ctx.measureText(s.ref).width + 26)
    ctx.lineWidth = 4
    ctx.strokeRect(x + 28, y + 30, w, 50)
    ctx.fillText(s.ref, x + 28 + (w - ctx.measureText(s.ref).width) / 2, y + 57)
  }
  let size = 52
  do ctx.font = `bold ${size}px Helvetica, Arial, sans-serif`
  while (ctx.measureText(s.name).width > CELL_W - 60 && (size -= 2) > 20)
  ctx.fillText(s.name, x + 28, y + 120)
  ctx.font = 'bold 40px Helvetica, Arial, sans-serif'
  if (s.aheadM) {
    ctx.fillText(`${s.aheadM} m`, x + 28, y + 176)
    return
  }
  ctx.fillText('Ausfahrt', x + 28, y + 176)
  const ax = x + CELL_W - 82, ay = y + 92
  ctx.lineWidth = 13
  ctx.beginPath()
  ctx.moveTo(ax, ay)
  ctx.lineTo(ax + 42, ay - 46)
  ctx.moveTo(ax + 6, ay - 50)
  ctx.lineTo(ax + 46, ay - 50)
  ctx.lineTo(ax + 46, ay - 10)
  ctx.stroke()
}
