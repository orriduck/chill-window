import * as THREE from 'three/webgpu'
import { Fn, If, attribute, modelWorldMatrix, texture, uniform, vec3, vec4 } from 'three/tsl'
import { liveMs } from '../core/slicedWork'
import type { UnifiedWorldSurface } from './UnifiedWorldSurface'
import { WorldSpline, evaluateTrack2LateralOffset, getSegmentLevelCrossingS } from './WorldSpline'
import { aboveTreeLine, countryAtS, getLegAtDistance, getStationPlatformSideAtS } from './GlobalRailNetwork'
import { davisMetres, lengthM as davisLengthM } from './polar/davisRoute'
import { sampleLandformWeights, sampleSettlementDensity } from './TerrainPatchField'
import { isTerminusReturnS, terminusFoldNear } from './terminus'
import { BEACH_M, legScapeCover, legScapeShare, legWaterY } from './legScape'
import { legGroundNear, legHousesVersion } from './stations/houseFootprints'
import { trackClearanceVersion, trackGrassShare } from './trackClearance'
import { fieldGrass, openFieldShare } from './openFields'
import { GrassTileGroups } from './grassTileGroups'
import { insideStationKitCity, insideStationKitWater, stationKitGrassVersion, stationKitGrassAt, stationKitGrassNear } from './stations/stationKits'
import { type RoadSplatPatch, drawnRoadSplatVersion, readRoadSplatPatch, roadSplatGrassShare } from './stations/roadSplat'

interface VendorClock {
  getElapsed(): number
  getDelta(): number
}

interface VendorTerrainData {
  heightTexture?: { texture: THREE.Texture; dispose(): void }
  minHeight: number
  maxHeight: number
}

interface VendorTileMaterialHooks {
  setTerrainData?: (data: VendorTerrainData) => void
  setWorldOffset?: (x: number, z: number) => void
}

interface VendorGrass {
  // Existing GrassWorks terrain metadata and relocation API. Older adapters
  // without this capability keep the cold invalidation path.
  terrainData?: VendorTerrainData & { bounds: THREE.Box3 }
  terrainCenter?: THREE.Vector3
  cameraTile?: { x: number; z: number }
  repositionTiles?(x: number, z: number): void
  update(clock: VendorClock): void
  refreshTerrain(): Promise<VendorTerrainData>
  setEnabled(enabled: boolean): VendorGrass
  setInteraction(enabled: boolean): VendorGrass
  setGrassParams(params: Record<string, unknown>): VendorGrass
  getStats(): Record<string, unknown>
  dispose(): void
}

interface VendorGrassModule {
  create(config: Record<string, unknown>): Promise<VendorGrass>
}


const vendorModules = import.meta.glob<{ default: VendorGrassModule }>('/vendor/grassworks/src/index.js')

const FIELD_SIZE_M = 576
const GRID_VERTS = 145
const GRID_STEP_M = FIELD_SIZE_M / (GRID_VERTS - 1)
const MASK_RES = 512
const MAX_DISTANCE_M = 240
const OCCUPANCY_CELL_M = 4
const OCCUPANCY_N = FIELD_SIZE_M / OCCUPANCY_CELL_M
/** The vendor draws no blade under 5 % cover. */
const BLADE_GATE = 0.05
const EMPTY_TILE_LAYER = 31
/** Between city streets a blade past this distance is smaller than a pixel. The ground texture carries the green there. */
const CITY_REACH_M = 130
/** Beside a measured open line trees and houses fill the distance, so the blades end sooner there too. */
const LAND_REACH_M = 130
const CITY_FIELD_SHARE = 0.15
const TILE_SIZE_M = 16
const RECENTER_AFTER_M = 48
const LEAD_M = 72
const FAR_TAPER_START_M = 180
const FAR_TAPER_END_M = MAX_DISTANCE_M
const BEHIND_CULL_START_M = 52
const BEHIND_CULL_END_M = 96
const SHOULDER_EDGE_M = 4.5
const SHOULDER_RAMP_M = 2.6
/** In a kit city the grass cells clear the tracks, so grass may come this much closer to the bed. */
const CITY_SHOULDER_M = 1.3
const BLADE_HEIGHT_M = 0.36
const HEIGHT_WINDOW_BELOW_M = 14
const HEIGHT_WINDOW_ABOVE_M = 16
const ADVANCE_BUDGET_MS = 3.5
const GRID_CHUNK_ROWS = 1
const MASK_CHUNK_ROWS = 16
const SHIFT_WAIT_MAX_FRAMES = 90
const CENTER_SNAP_M = 48
/** Nominal visible blade count at 100% mask cover (forward-biased 240m reach with blind-spot trim; <= baseline total). */
const NOMINAL_VISIBLE_BLADES = 39_700

/**
 * Published near-ground blade-grass reach, forward heading bias, and far exponential taper parameters.
 * Expands visual reach from the old hard 96 m bald-ring cutoff to 240 m without increasing total instances.
 */
export const BLADE_GRASS_CONFIG = Object.freeze({
  fieldSizeM: FIELD_SIZE_M,
  gridVerts: GRID_VERTS,
  tileSizeM: TILE_SIZE_M,
  centerSnapM: CENTER_SNAP_M,
  maxDistanceM: MAX_DISTANCE_M,
  leadM: LEAD_M,
  farTaperStartM: FAR_TAPER_START_M,
  farTaperEndM: FAR_TAPER_END_M,
  behindCullStartM: BEHIND_CULL_START_M,
  behindCullEndM: BEHIND_CULL_END_M,
  nominalVisibleBlades: NOMINAL_VISIBLE_BLADES,
  lod: Object.freeze({
    // Preserve full near-window fidelity (detail 4, density 9 out to ~31 m); take savings strictly in far tiers + behind-camera trim.
    high: Object.freeze({ detail: 4, density: 9, distance: 0.13 }),
    medium: Object.freeze({ detail: 2, density: 4.2, distance: 0.32 }),
    low: Object.freeze({ detail: 1, density: 2.0, distance: 0.65 }),
    veryLow: Object.freeze({ detail: 1, density: 0.85, distance: 1.0 })
  })
})

/**
 * Exponential far-edge taper across [180, 240] m combined with a behind-camera blind-spot taper across
 * [-52, -96] m along the train heading vector so distant grass melts seamlessly into the terrain PBR
 * surface with zero traveling cutoff ring and zero wasted behind-train blades.
 */
export function computeFarGrassTaper(distFromCamM: number, alongHeadingM: number): number {
  let farWeight = 1
  if (distFromCamM >= FAR_TAPER_END_M) return 0
  if (distFromCamM > FAR_TAPER_START_M) {
    const t = (distFromCamM - FAR_TAPER_START_M) / (FAR_TAPER_END_M - FAR_TAPER_START_M)
    farWeight = Math.exp(-3.8 * t * t) * (1 - t)
  }
  if (alongHeadingM <= -BEHIND_CULL_END_M) return 0
  if (alongHeadingM < -BEHIND_CULL_START_M) {
    const bt = (-alongHeadingM - BEHIND_CULL_START_M) / (BEHIND_CULL_END_M - BEHIND_CULL_START_M)
    const behindWeight = 1 - bt * bt * (3 - 2 * bt)
    return farWeight * behindWeight
  }
  return farWeight
}

/**
 * Zero-allocation live instance counter for a visible BladeGrassField buffer scene.
 * Sums visible InstancedMesh / InstancedBufferGeometry blade instances scaled by the baked grass-map cover share,
 * falling back to the weighted LOD blade estimate only when visible non-instanced tile meshes exist.
 */
export function countVisibleGrassInstances(root: THREE.Object3D, coverShare: number): number {
  if (!root.visible || !(coverShare > 0)) return 0
  const clampedCover = coverShare > 1 ? 1 : coverShare
  let instanced = 0
  let visibleMeshes = 0
  const visit = (node: THREE.Object3D): void => {
    if (!node.visible || node.name === 'BladeGrassBlocks') return
    if ((node as THREE.InstancedMesh).isInstancedMesh) {
      const c = (node as THREE.InstancedMesh).count
      if (c > 0) {
        instanced += c
        visibleMeshes++
      }
    } else if ((node as THREE.Mesh).isMesh) {
      visibleMeshes++
      const geom = (node as THREE.Mesh).geometry as THREE.InstancedBufferGeometry | undefined
      if (geom?.isInstancedBufferGeometry && Number.isFinite(geom.instanceCount) && geom.instanceCount > 0) {
        instanced += geom.instanceCount
      }
    }
    const children = node.children
    for (let i = 0; i < children.length; i++) visit(children[i])
  }
  visit(root)
  if (instanced > 0) return Math.max(1, Math.round(instanced * clampedCover))
  if (visibleMeshes > 0) return Math.max(1, Math.round(NOMINAL_VISIBLE_BLADES * clampedCover))
  return 0
}

export interface NearGrassSeason {
  snowCover: number
  dry: number
  dormant: number
  steppe: number
  marsh: number
  season: number | null
}

interface Palette {
  base: THREE.Color
  tip: THREE.Color
  variation: THREE.Color
  heightScale: number
}

// Color-matched to WorldStreamer.ts terrain PBR green/meadow patches (`pineDuff #1d2d1a/#3a4d2a`,
// `mossyHeather #34502b/#62723f`, `marshFloor #181f17/#666c32`, `steppeGrass #6b6338/#ad9654`)
// so blades dissolve seamlessly into the ground across the 180–240 m far taper.
const PAL = {
  greenBase: new THREE.Color('#25391f'),
  greenTip: new THREE.Color('#4d6535'),
  greenVar: new THREE.Color('#62723f'),
  dryBase: new THREE.Color('#3d4224'),
  dryTip: new THREE.Color('#7f7f41'),
  dryVar: new THREE.Color('#968f50'),
  dormantBase: new THREE.Color('#4d3f28'),
  dormantTip: new THREE.Color('#927b4e'),
  dormantVar: new THREE.Color('#a8925f'),
  steppeBase: new THREE.Color('#635a33'),
  steppeTip: new THREE.Color('#9d894c'),
  steppeVar: new THREE.Color('#b49c5a'),
  marshBase: new THREE.Color('#1d281a'),
  marshTip: new THREE.Color('#515e2d'),
  marshVar: new THREE.Color('#6b7036'),
  winterBase: new THREE.Color('#5e5342'),
  winterTip: new THREE.Color('#b8ab92'),
  winterVar: new THREE.Color('#dce3ea')
}

export function nearGrassPalette(input: NearGrassSeason, out: Palette): Palette {
  const { dry, dormant } = input
  const st = Math.min(1, input.steppe) * 0.86
  const m = Math.min(1, input.marsh) * 0.88
  const sn = Math.min(1, input.snowCover) * 0.88
  out.base.copy(PAL.greenBase).lerp(PAL.dryBase, dry).lerp(PAL.dormantBase, dormant).lerp(PAL.marshBase, m).lerp(PAL.steppeBase, st).lerp(PAL.winterBase, sn)
  out.tip.copy(PAL.greenTip).lerp(PAL.dryTip, dry).lerp(PAL.dormantTip, dormant).lerp(PAL.marshTip, m).lerp(PAL.steppeTip, st).lerp(PAL.winterTip, sn)
  out.variation.copy(PAL.greenVar).lerp(PAL.dryVar, dry).lerp(PAL.dormantVar, dormant).lerp(PAL.marshVar, m).lerp(PAL.steppeVar, st).lerp(PAL.winterVar, sn)
  out.heightScale = (1 + m * 0.45 + st * 0.2) * (1 - sn * 0.45)
  return out
}

// The settled map still owns all vendor culls. Only an overdue swap opens
// newly supported geometry, around the same terrain root as the blade shader.
function bindAdmission(next: FieldBuffer, prev: FieldBuffer) {
  const terrain = next.grass.terrainData
  if (!terrain?.heightTexture || !prev.grass.terrainData?.heightTexture) return
  const oldHeight = texture(prev.grass.terrainData.heightTexture.texture)
  const height = texture(terrain.heightTexture.texture)
  const from = texture(prev.mask)
  const to = texture(next.mask)
  const elapsed = uniform(1)
  const previousView = uniform(new THREE.Matrix4())
  const centers = uniform(new THREE.Vector4())
  const range = uniform(new THREE.Vector4())
  const instance = attribute('instancePosition', 'vec3')
  // Spread the starts over 100 ms of a half-second transition.
  const delay = attribute('instanceData', 'vec4').z.mul(0.2)
  // Tiles share a position graph. Keep its program cache key shared when
  // new tiles enter view, but never share recovery uniforms across buffers.
  const wrapped = new Map<THREE.Node, THREE.Node>()
  next.group.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.NodeMaterial | undefined
    const vendor = mat?.positionNode
    if (!mat || !vendor || !mat.userData.setGrassMap) return
    const cached = wrapped.get(vendor)
    if (cached) {
      mat.positionNode = cached
      return
    }
    const position = Fn(() => {
      const result = (vendor as THREE.Node<'vec3'>).toVar()
      // Preserve the vendor's rejected-vertex sentinel, including its 5% gate.
      If(elapsed.lessThan(1).and(result.y.lessThan(1e8)), () => {
        const xz = modelWorldMatrix.mul(vec4(instance, 1)).xz
        const uv = xz.sub(centers.zw).div(FIELD_SIZE_M).add(0.5)
        const oldUV = xz.sub(centers.xy).div(FIELD_SIZE_M).add(0.5)
        const oldY = oldHeight.sample(oldUV).r.mul(range.w).add(range.z)
        const clip = previousView.mul(vec4(xz.x, oldY, xz.y, 1))
        // A natural entrant already crossed the screen edge. Do not hide it.
        If(clip.x.abs().lessThan(clip.w).and(clip.y.abs().lessThan(clip.w))
          .and(clip.z.greaterThan(0)).and(clip.z.lessThan(clip.w)), () => {
          const y = height.sample(uv).r.mul(range.y).add(range.x).toVar()
          const old = from.sample(oldUV).r.oneMinus()
          const target = to.sample(uv).r.oneMinus().max(0.05)
          const initial = old.lessThan(0.05).select(0, old.div(target))
          // Delay by a stable instance key. Interpolate width separately so
          // tiny blades never open at sqrt(t) speed from zero.
          const t = elapsed.sub(delay).div(delay.oneMinus()).clamp()
          const scale = t.mix(initial, 1)
          const width = t.mix(initial.sqrt(), 1)
          const root = vec3(instance.x, y, instance.z)
          const base = old.lessThan(0.05).select(y, t.mix(oldY, y))
          result.assign(vec3(instance.x, base, instance.z).add(result.sub(root).mul(vec3(width, scale, width))))
        })
      })
      return result
    })()
    wrapped.set(vendor, position)
    mat.positionNode = position
  })
  return { elapsed, targetAge: 1, previousView, centers, range, height, oldHeight }
}

interface FieldBuffer {
  admission?: ReturnType<typeof bindAdmission>
  grass: VendorGrass
  group: THREE.Scene
  proxy: THREE.Mesh
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  mask: THREE.CanvasTexture
  heightTexture: { dispose(): void } | null
  chain: Promise<void>
  centerX: number
  centerZ: number
  originX: number
  originZ: number
  coverShare: number
  /** Mask cells of OCCUPANCY_CELL_M that hold any blade. */
  occupied: Uint8Array
  /** Part of the field lies between the streets of a kit city. */
  city: boolean
  land: boolean
  blocks: GrassTileGroups
}

interface FieldJob {
  target: FieldBuffer
  centerX: number
  centerZ: number
  originX: number
  originZ: number
  shiftDelta: THREE.Vector3 | null
  row: number
  heights: Float32Array
  cover: Float32Array
  /** Grid points inside a kit city, where the kit's own grass cells decide. */
  city: Uint8Array
  lat: Float32Array
  rightEdge: Float32Array
  refY: number
  memo: Map<number, number>
  img: ImageData | null
  roads: RoadSplatPatch | null
  maskRow: number
  phase: 'grid' | 'mask' | 'refresh' | 'ready'
}

export interface BladeGrassContext {
  renderer: THREE.WebGPURenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  spline: WorldSpline
  surface: UnifiedWorldSurface
}

export function snapToWorldGrid(local: number, origin: number, step = CENTER_SNAP_M): number {
  return Math.round((local + origin) / step) * step - origin
}

function cellHash(ix: number, iz: number): number {
  const h = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453
  return h - Math.floor(h)
}

export function tileHoldsBlades(occupied: Uint8Array, x0: number, x1: number, z0: number, z1: number): boolean {
  const cell = (v: number) => Math.min(OCCUPANCY_N - 1, Math.max(0, Math.floor(v / OCCUPANCY_CELL_M)))
  if (x1 < 0 || z1 < 0 || x0 > FIELD_SIZE_M || z0 > FIELD_SIZE_M) return false
  for (let r = cell(z0); r <= cell(z1); r++) for (let c = cell(x0); c <= cell(x1); c++) if (occupied[r * OCCUPANCY_N + c]) return true
  return false
}

/** Smooth value noise in [0, 1] on a `cellM` world grid. */
function valueNoise(gx: number, gz: number, cellM: number): number {
  const x = gx / cellM
  const z = gz / cellM
  const ix = Math.floor(x)
  const iz = Math.floor(z)
  const fx = x - ix
  const fz = z - iz
  const ux = fx * fx * (3 - 2 * fx)
  const uz = fz * fz * (3 - 2 * fz)
  const a = cellHash(ix, iz) + (cellHash(ix + 1, iz) - cellHash(ix, iz)) * ux
  const b = cellHash(ix, iz + 1) + (cellHash(ix + 1, iz + 1) - cellHash(ix, iz + 1)) * ux
  return a + (b - a) * uz
}

/**
 * Share of the grass that still shows through snow at a grid point: none buried at zero snow, and under deep
 * snow only dry tufts in drifted-thin patches (about a fifth of the ground), so the field reads as snow with
 * grass poking through instead of a grass carpet on white terrain.
 */
export function grassThroughSnow(snowCover: number, gx: number, gz: number): number {
  if (snowCover <= 0.05) return 1
  const n = valueNoise(gx, gz, 7) * 0.65 + valueNoise(gx + 91.7, gz - 33.1, 2.6) * 0.35
  const t = Math.min(1, snowCover) * 0.66
  return smooth01(t - 0.08, t + 0.08, n)
}

function smooth01(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

function buildProxyGeometry(): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(FIELD_SIZE_M, FIELD_SIZE_M, GRID_VERTS - 1, GRID_VERTS - 1)
  g.rotateX(-Math.PI / 2)
  return g
}

export class BladeGrassField {
  public readonly root = new THREE.Group()
  private readonly ctx: BladeGrassContext
  private readonly buffers: FieldBuffer[] = []
  private active = 0
  private job: FieldJob | null = null
  private lost = false
  private pendingAdmission: 'forced' | 'catchup' | null = null
  private readonly lastView = new THREE.Matrix4()
  private shiftWaitFrames = 0
  private readonly clock = { elapsed: 0, delta: 0, getElapsed: () => this.clock.elapsed, getDelta: () => this.clock.delta }
  private readonly palette: Palette = { base: new THREE.Color(), tip: new THREE.Color(), variation: new THREE.Color(), heightScale: 1 }
  private readonly lastPalette = { base: '', tip: '', variation: '', heightScale: -1 }
  private readonly forward = new THREE.Vector3(0, 0, -1)
  private snowCover = 0
  private bakedSnow = 0
  private bakedKits = 0
  private recenters = 0
  private readonly timing = { rowMs: 0, rows: 0, maskMs: 0, refreshMs: 0, lastAdvanceMs: 0 }
  private lastBake = { coverShare: 0, minY: 0, maxY: 0, refY: 0, centerX: 0, centerZ: 0 }
  private readonly tileScratch: THREE.Mesh[] = []

  private constructor(ctx: BladeGrassContext) {
    this.ctx = ctx
    this.root.name = 'BladeGrassField'
  }

  public static async create(ctx: BladeGrassContext, forward: THREE.Vector3): Promise<BladeGrassField | null> {
    const loader = Object.values(vendorModules)[0]
    if (!loader) return null
    const mod = await loader()
    const field = new BladeGrassField(ctx)
    field.forward.copy(forward).setY(0).normalize()
    ctx.scene.add(field.root)
    const cx = ctx.camera.position.x + field.forward.x * LEAD_M
    const cz = ctx.camera.position.z + field.forward.z * LEAD_M
    for (let i = 0; i < 2; i++) {
      const proxy = new THREE.Mesh(buildProxyGeometry(), new THREE.MeshBasicNodeMaterial())
      proxy.name = `BladeGrassTerrainProxy${i}`
      proxy.position.set(cx, 0, cz)
      const canvas = document.createElement('canvas')
      canvas.width = MASK_RES
      canvas.height = MASK_RES
      const c2d = canvas.getContext('2d', { willReadFrequently: false })!
      c2d.fillStyle = '#fff'
      c2d.fillRect(0, 0, MASK_RES, MASK_RES)
      const mask = new THREE.CanvasTexture(canvas)
      mask.flipY = false
      mask.colorSpace = THREE.NoColorSpace
      mask.generateMipmaps = false
      mask.minFilter = THREE.LinearFilter
      mask.magFilter = THREE.LinearFilter
      const group = new THREE.Scene()
      group.name = `BladeGrassBuffer${i}`
      group.visible = false
      field.root.add(group)
      const buf = { group, proxy, canvas, ctx: c2d, mask, heightTexture: null, chain: Promise.resolve(), centerX: cx, centerZ: cz, coverShare: 0, occupied: new Uint8Array(OCCUPANCY_N * OCCUPANCY_N), city: false, land: false } as unknown as FieldBuffer
      const job = field.startJob(buf, cx, cz, null)
      field.runJobSync(job)
      buf.grass = await mod.default.create({
        camera: ctx.camera,
        scene: group,
        renderer: ctx.renderer,
        terrain: proxy,
        grassMap: mask,
        tileSize: TILE_SIZE_M,
        maxDistance: MAX_DISTANCE_M,
        grassType: 'blade',
        castShadow: false,
        receiveShadow: true,
        lodTransitionWidth: 0.08,
        lodEndTransitionWidth: 0.25,
        lod: {
          high: { ...BLADE_GRASS_CONFIG.lod.high },
          medium: { ...BLADE_GRASS_CONFIG.lod.medium },
          low: { ...BLADE_GRASS_CONFIG.lod.low },
          veryLow: { ...BLADE_GRASS_CONFIG.lod.veryLow }
        },
        grassParams: {
          bladeWidth: 0.06,
          bladeHeight: BLADE_HEIGHT_M,
          bladeStiffness: 0.7,
          baseBend: 0.15,
          baseBendScale: 1,
          windIntensity: 0.55,
          windDirection: 0.6,
          windNoiseScale: 0.08,
          simulationSpeed: 0.45,
          sheen: 0.12,
          aoIntensity: 0.55,
          heightVariationIntensity: 0.55,
          widthVariationIntensity: 0.4,
          colorVariationIntensity: 0.35,
          colorNoiseScale: 0.06,
          baseColor: '#25391f',
          tipColor: '#4d6535',
          variationColor: '#62723f'
        }
      })
      buf.grass.setInteraction(false)
      buf.blocks = new GrassTileGroups(TILE_SIZE_M, EMPTY_TILE_LAYER)
      group.add(buf.blocks.root)
      buf.grass.setEnabled(i === 0)
      field.buffers.push(buf)
      field.job = null
    }
    field.bindAdmissions()
    field.active = 0
    field.buffers[0].group.visible = true
    return field
  }

  private bindAdmissions(): void {
    for (const [i, buf] of this.buffers.entries()) buf.admission = bindAdmission(buf, this.buffers[1 - i])
  }

  private setWorldOffset: ((x: number, z: number) => void) | null = null

  /** Pure `.visible` toggle for viewpoint profiles (zero disposal, zero shader recompile). */
  public setViewVisible(visible: boolean): void {
    this.root.visible = visible
  }

  public isViewVisible(): boolean {
    return this.root.visible
  }

  /** Zero-allocation live blade instance count for the active buffer (0 when hidden, lost, or zero mask cover). */
  public getActiveInstanceCount(): number {
    if (!this.root.visible || this.lost) return 0
    const act = this.buffers[this.active]
    if (!act || !act.group.visible) return 0
    return countVisibleGrassInstances(act.group, act.coverShare)
  }

  public applyOriginShift(delta: THREE.Vector3): void {
    const job = this.job
    if (job && job.shiftDelta && job.phase === 'ready' && job.shiftDelta.equals(delta)) {
      this.swapTo(job)
      return
    }
    if (this.rebaseActive(delta)) {
      // The standby was sampled in the new frame. Its eventual refresh can
      // finish normally. A pre-shift job is discarded before activation.
      if (job?.shiftDelta?.equals(delta)) job.shiftDelta = null
      this.pendingAdmission = 'forced'
      this.lastView.multiplyMatrices(this.ctx.camera.projectionMatrix, this.ctx.camera.matrixWorldInverse)
        .multiply(new THREE.Matrix4().makeTranslation(delta.x, 0, delta.z))
      return
    }
    this.invalidate(this.ctx.camera.position.clone().sub(delta), this.forward)
  }

  /** A forced horizontal rebase changes coordinates, not the sampled terrain. */
  private rebaseActive(delta: THREE.Vector3): boolean {
    const buf = this.buffers[this.active]
    const origin = this.ctx.spline.originOffset
    if (this.lost || !buf || delta.y !== 0) return false
    if (Math.abs(origin.x - delta.x - buf.originX) > 1e-6 || Math.abs(origin.z - delta.z - buf.originZ) > 1e-6) return false

    // The camera rig shifts after this call. Compare in the old frame and
    // never carry terrain into a disjoint jump.
    const cam = this.ctx.camera.position
    const dx = Math.max(0, Math.abs(cam.x - buf.centerX) - FIELD_SIZE_M / 2)
    const dz = Math.max(0, Math.abs(cam.z - buf.centerZ) - FIELD_SIZE_M / 2)
    if (Math.hypot(dx, dz) >= MAX_DISTANCE_M) return false
    const grass = buf.grass
    const { terrainData, terrainCenter, cameraTile } = grass
    if (!terrainData?.bounds || !terrainCenter || !cameraTile || !grass.repositionTiles) return false

    buf.centerX = snapToWorldGrid(buf.centerX - delta.x, origin.x)
    buf.centerZ = snapToWorldGrid(buf.centerZ - delta.z, origin.z)
    buf.originX = origin.x
    buf.originZ = origin.z
    buf.proxy.position.set(buf.centerX, 0, buf.centerZ)
    buf.proxy.updateMatrixWorld(true)
    terrainData.bounds.min.sub(delta)
    terrainData.bounds.max.sub(delta)
    terrainData.bounds.getCenter(terrainCenter)
    // Terrain bounds are copied into material uniforms. Keep the existing
    // height texture, grass map, root hashes and camera-relative tile indices.
    buf.group.traverse((o) => {
      const hooks = ((o as THREE.Mesh).material as THREE.Material | undefined)?.userData as VendorTileMaterialHooks | undefined
      hooks?.setTerrainData?.(terrainData)
      hooks?.setWorldOffset?.(origin.x, origin.z)
    })
    grass.repositionTiles(cameraTile.x, cameraTile.z)
    return true
  }

  public invalidate(focus: THREE.Vector3, forward: THREE.Vector3): void {
    this.lost = true
    this.pendingAdmission = null
    for (const b of this.buffers) if (b.admission) b.admission.elapsed.value = 1
    for (const b of this.buffers) b.group.visible = false
    if (forward.lengthSq() > 1e-6) this.forward.set(forward.x, 0, forward.z).normalize()
    const act = this.buffers[this.active]
    const job = this.startJob(act, focus.x + this.forward.x * LEAD_M, focus.z + this.forward.z * LEAD_M, null)
    this.job = job
    while (job.phase === 'grid') this.sampleRows(job, GRID_VERTS)
    while (!this.paintMask(job, MASK_RES)) {}
    this.startRefresh(job)
  }

  /** Delays the floating-origin shift until the standby field is baked in the post-shift frame. */
  public gateOriginShift(spline: WorldSpline, s: number): THREE.Vector3 | null {
    const pending = spline.peekOriginShift(s)
    if (!pending) {
      this.shiftWaitFrames = 0
      return null
    }
    this.shiftWaitFrames++
    if (this.shiftWaitFrames > SHIFT_WAIT_MAX_FRAMES) {
      this.shiftWaitFrames = 0
      return spline.shiftOriginBy(this.job?.shiftDelta ?? pending)
    }
    const job = this.job
    if (job && !job.shiftDelta) return null
    if (!job) {
      const cam = this.ctx.camera.position
      const cx = cam.x - pending.x + this.forward.x * LEAD_M
      const cz = cam.z - pending.z + this.forward.z * LEAD_M
      this.job = this.startJob(this.buffers[1 - this.active], cx, cz, pending)
      return null
    }
    if (job.phase !== 'ready') return null
    this.shiftWaitFrames = 0
    return spline.shiftOriginBy(job.shiftDelta!)
  }

  private syncWorldOffset(): void {
    const o = this.ctx.spline.originOffset
    this.setWorldOffset?.(o.x, o.z)
  }

  public update(elapsed: number, dt: number, forward: THREE.Vector3, season: NearGrassSeason): void {
    if (!this.root.visible) return
    this.syncWorldOffset()
    this.clock.elapsed = elapsed
    this.clock.delta = dt
    if (forward.lengthSq() > 1e-6) this.forward.set(forward.x, 0, forward.z).normalize()
    this.applySeason(season)
    this.snowCover = season.snowCover

    const cam = this.ctx.camera.position
    const act = this.buffers[this.active]

    const admission = act.admission
    if (admission && admission.elapsed.value < 1 && dt > 0) {
      // Keep the half-second clock within one nominal tick. Allow a quarter
      // tick more while blades are small, tapering to a full tick at maturity.
      const tick = 2 / 45
      const step = tick * (1 + 0.25 * (1 - admission.elapsed.value))
      admission.targetAge += dt * 2
      const next = Math.max(admission.elapsed.value + step, admission.targetAge - tick)
      admission.elapsed.value = Math.min(1, admission.targetAge, next)
    }
    if (!this.job) {
      const dx = cam.x - act.centerX
      const dz = cam.z - act.centerZ
      const origin = this.ctx.spline.originOffset
      const tx = snapToWorldGrid(cam.x + this.forward.x * LEAD_M, origin.x)
      const tz = snapToWorldGrid(cam.z + this.forward.z * LEAD_M, origin.z)
      const moved = tx !== act.centerX || tz !== act.centerZ
      const snowChanged = Math.abs(this.snowCover - this.bakedSnow) > 0.1
      const kitsChanged = this.bakedKits !== stationKitGrassVersion() + drawnRoadSplatVersion() + trackClearanceVersion() + legHousesVersion()
      if (this.lost || snowChanged || kitsChanged || (moved && Math.hypot(dx, dz) > RECENTER_AFTER_M)) {
        this.bakedSnow = this.snowCover
        this.bakedKits = stationKitGrassVersion() + drawnRoadSplatVersion() + trackClearanceVersion() + legHousesVersion()
        const target = this.lost ? act : this.buffers[1 - this.active]
        this.job = this.startJob(target, tx, tz, null)
      }
    }
    // A late buffer can already be one recenter behind. Cover only the
    // immediate catch-up job, never arm a later unrelated ordinary swap.
    if (!this.job && this.pendingAdmission === 'catchup') this.pendingAdmission = null
    if (this.job) {
      if (!this.job.shiftDelta && (this.job.originX !== this.ctx.spline.originOffset.x || this.job.originZ !== this.ctx.spline.originOffset.z)) {
        // Let a pending vendor operation settle before reusing its proxy.
        if (this.job.phase !== 'refresh') this.job = null
      } else {
        this.advanceJob(this.job)
      }
      if (this.job?.phase === 'ready' && !this.job.shiftDelta) {
        this.lastView.multiplyMatrices(this.ctx.camera.projectionMatrix, this.ctx.camera.matrixWorldInverse)
        this.swapTo(this.job)
      }
    }

    if (this.pendingAdmission) this.lastView.multiplyMatrices(this.ctx.camera.projectionMatrix, this.ctx.camera.matrixWorldInverse)
    if (!this.lost) act.grass.update(this.clock)
    const nowAct = this.buffers[this.active]
    if (nowAct !== act && !this.lost) nowAct.grass.update(this.clock)
    this.groupTiles(nowAct)
  }

  /** The library submits every tile in view. Tiles without a blade are left out, and the others are drawn in blocks. */
  private groupTiles(buf: FieldBuffer): void {
    const x0 = buf.centerX - FIELD_SIZE_M / 2, z0 = buf.centerZ - FIELD_SIZE_M / 2, reach = TILE_SIZE_M / 2 + 1
    const cam = this.ctx.camera.position, far = buf.city ? CITY_REACH_M : buf.land ? LAND_REACH_M : Infinity
    const farSq = far * far
    const tiles = this.tileScratch
    tiles.length = 0
    const children = buf.group.children
    for (let i = 0; i < children.length; i++) {
      const o = children[i]
      if ((o as THREE.Mesh).isMesh && o.visible) tiles.push(o as THREE.Mesh)
    }
    const origin = this.ctx.spline.originOffset
    buf.blocks.update(tiles, origin.x, origin.z, ({ position: { x, z } }) => {
      const dx = x - cam.x
      const dz = z - cam.z
      return dx * dx + dz * dz < farSq && tileHoldsBlades(buf.occupied, x - x0 - reach, x - x0 + reach, z - z0 - reach, z - z0 + reach)
    })
  }

  public getStats(): Record<string, unknown> {
    const act = this.buffers[this.active]
    return {
      ...(act?.grass.getStats() ?? {}),
      recenters: this.recenters,
      tileDraws: act?.blocks.draws ?? 0,
      msPerRow: Math.round((this.timing.rowMs / Math.max(1, this.timing.rows)) * 100) / 100,
      maskMs: Math.round(this.timing.maskMs * 10) / 10,
      refreshMs: Math.round(this.timing.refreshMs * 10) / 10,
      lastAdvanceMs: Math.round(this.timing.lastAdvanceMs * 100) / 100,
      bake: this.lastBake,
      camera: this.ctx.camera.position.toArray().map((v) => Math.round(v)),
      lost: this.lost,
      jobPhase: this.job?.phase ?? null
    }
  }

  public dispose(): void {
    this.job = null
    for (const b of this.buffers) {
      b.blocks.dispose()
      b.grass.dispose()
      b.heightTexture?.dispose()
      b.mask.dispose()
      b.proxy.geometry.dispose()
      ;(b.proxy.material as THREE.Material).dispose()
    }
    this.root.removeFromParent()
  }

  private applySeason(season: NearGrassSeason): void {
    const p = nearGrassPalette(season, this.palette)
    const base = `#${p.base.getHexString()}`
    const tip = `#${p.tip.getHexString()}`
    const variation = `#${p.variation.getHexString()}`
    const h = Math.round(p.heightScale * 100) / 100
    const lp = this.lastPalette
    if (lp.base === base && lp.tip === tip && lp.variation === variation && lp.heightScale === h) return
    lp.base = base
    lp.tip = tip
    lp.variation = variation
    lp.heightScale = h
    const params = { baseColor: base, tipColor: tip, variationColor: variation, bladeHeight: BLADE_HEIGHT_M * h }
    for (const b of this.buffers) b.grass.setGrassParams(params)
  }

  private swapTo(job: FieldJob): void {
    const next = job.target
    const prevIdx = this.active
    const nextIdx = this.buffers.indexOf(next)
    this.job = null
    this.lost = false
    let catchUp = false
    const a = next.admission
    if (a) a.elapsed.value = 1
    if (nextIdx !== prevIdx) {
      const prev = this.buffers[prevIdx]
      const td = next.grass.terrainData
      const prior = prev.grass.terrainData
      if (a && td?.heightTexture && prior?.heightTexture &&
          prev.originX === next.originX && prev.originZ === next.originZ &&
          Math.abs(this.ctx.camera.position.x - prev.centerX) < FIELD_SIZE_M / 2 &&
          Math.abs(this.ctx.camera.position.z - prev.centerZ) < FIELD_SIZE_M / 2) {
        a.previousView.value.copy(this.lastView)
        a.centers.value.set(prev.centerX, prev.centerZ, next.centerX, next.centerZ)
        a.range.value.set(td.minHeight, td.maxHeight - td.minHeight, prior.minHeight, prior.maxHeight - prior.minHeight)
        a.targetAge = 0
        a.elapsed.value = 0
        catchUp = this.pendingAdmission === 'forced'
      }
      prev.group.visible = false
      prev.grass.setEnabled(false)
    }
    this.pendingAdmission = catchUp ? 'catchup' : null
    next.grass.setEnabled(true)
    next.group.visible = true
    this.syncWorldOffset()
    this.active = nextIdx
    this.recenters++
  }

  private startJob(target: FieldBuffer, centerX: number, centerZ: number, shiftDelta: THREE.Vector3 | null): FieldJob {
    const origin = this.ctx.spline.originOffset
    const n = GRID_VERTS * GRID_VERTS
    const originX = origin.x + (shiftDelta?.x ?? 0)
    const originZ = origin.z + (shiftDelta?.z ?? 0)
    return {
      target,
      centerX: snapToWorldGrid(centerX, originX),
      centerZ: snapToWorldGrid(centerZ, originZ),
      originX,
      originZ,
      shiftDelta: shiftDelta ? shiftDelta.clone() : null,
      row: 0,
      heights: new Float32Array(n),
      cover: new Float32Array(n),
      city: new Uint8Array(n),
      lat: new Float32Array(n),
      rightEdge: new Float32Array(n),
      refY: Number.NaN,
      memo: new Map(),
      img: null,
      roads: null,
      maskRow: 0,
      phase: 'grid'
    }
  }

  private runJobSync(job: FieldJob): void {
    while (job.phase === 'grid') this.sampleRows(job, GRID_VERTS)
    while (!this.paintMask(job, MASK_RES)) {}
    this.commitProxy(job)
    job.phase = 'ready'
  }

  private advanceJob(job: FieldJob): void {
    const tStart = performance.now()
    if (job.phase === 'grid') {
      const r0 = job.row
      while (job.phase === 'grid') {
        this.sampleRows(job, GRID_CHUNK_ROWS)
        if (performance.now() - tStart >= liveMs(ADVANCE_BUDGET_MS)) break
      }
      const elapsed = performance.now() - tStart
      this.timing.rowMs += elapsed
      this.timing.rows += job.row - r0
      this.timing.lastAdvanceMs = elapsed
      return
    }
    if (job.phase === 'mask') {
      // Protect the old textures only until coverage settles. Grid and
      // scratch image work can continue up to the actual canvas write.
      const admissionActive = (this.buffers[this.active].admission?.elapsed.value ?? 1) < 1
      let done = false
      while (job.phase === 'mask') {
        if (admissionActive && job.maskRow + MASK_CHUNK_ROWS >= MASK_RES) {
          this.timing.lastAdvanceMs = performance.now() - tStart
          return
        }
        done = this.paintMask(job, MASK_CHUNK_ROWS)
        if (done || performance.now() - tStart >= liveMs(ADVANCE_BUDGET_MS)) break
      }
      const maskElapsed = performance.now() - tStart
      this.timing.maskMs = Math.max(this.timing.maskMs, maskElapsed)
      if (!done) {
        this.timing.lastAdvanceMs = maskElapsed
        return
      }
      const t1 = performance.now()
      this.startRefresh(job)
      this.timing.refreshMs = performance.now() - t1
      this.timing.lastAdvanceMs = performance.now() - tStart
      return
    }
    this.timing.lastAdvanceMs = 0
  }

  private startRefresh(job: FieldJob): void {
    this.commitProxy(job)
    job.phase = 'refresh'
    const buf = job.target
    buf.chain = buf.chain
      .then(() => buf.grass.refreshTerrain())
      .then((td) => {
        if (this.job !== job) {
          if (td?.heightTexture !== buf.heightTexture) td?.heightTexture?.dispose()
          return
        }
        buf.group.traverse((o) => {
          const mat = (o as THREE.Mesh).material as THREE.Material | undefined
          const hooks = mat?.userData as VendorTileMaterialHooks | undefined
          hooks?.setTerrainData?.(td)
          if (hooks?.setWorldOffset) this.setWorldOffset = hooks.setWorldOffset
        })
        if (buf.admission && td?.heightTexture) {
          buf.admission.height.value = td.heightTexture.texture
          const other = this.buffers[1 - this.buffers.indexOf(buf)].admission
          if (other) other.oldHeight.value = td.heightTexture.texture
        }
        if (buf.heightTexture !== td?.heightTexture) buf.heightTexture?.dispose()
        buf.heightTexture = td?.heightTexture ?? null
        if (this.job === job) job.phase = 'ready'
      })
      .catch(() => {
        if (this.job === job) this.job = null
      })
  }

  private sampleRows(job: FieldJob, rows: number): void {
    const surface = this.ctx.surface
    const half = FIELD_SIZE_M / 2
    const rowEnd = Math.min(GRID_VERTS, job.row + rows)
    const besideFold = terminusFoldNear((surface.ring0MinS + surface.ring0MaxS) / 2) !== null
    for (let r = job.row; r < rowEnd; r++) {
      const lz = job.centerZ - half + r * GRID_STEP_M
      for (let c = 0; c < GRID_VERTS; c++) {
        const lx = job.centerX - half + c * GRID_STEP_M
        const gx = lx + job.originX
        const gz = lz + job.originZ
        const proj = surface.projectWorldXZToSpline(gx, gz, besideFold)
        const tri = surface.sampleRing0TriangleHeight(proj.s, proj.lateralM, job.memo)
        const i = r * GRID_VERTS + c
        job.heights[i] = tri.y
        job.lat[i] = proj.lateralM
        job.rightEdge[i] = evaluateTrack2LateralOffset(proj.s) + SHOULDER_EDGE_M
        if (Number.isNaN(job.refY) && r >= GRID_VERTS >> 1) {
          job.refY = proj.trackElev
          job.target.land = legScapeShare(proj.s) > 0.5
        }
        const city = surface.paved(gx, gz) || insideStationKitCity(proj.s, gx, gz, surface.getStopWorldPos())
        job.city[i] = city ? 1 : 0
        job.cover[i] = insideStationKitWater(gx, gz) || (city && !stationKitGrassNear(gx, gz)) ? 0 : this.coverAt(proj, tri.y, tri.slope, gx, gz)
      }
    }
    job.row = rowEnd
    if (job.row >= GRID_VERTS) job.phase = 'mask'
  }

  private coverAt(
    proj: { s: number; lateralM: number; viaductFactor: number; tunnelFactor: number; stationFactor: number },
    y: number,
    slope: number,
    gx: number,
    gz: number
  ): number {
    const s = proj.s
    const lateral = proj.lateralM
    const dm = davisMetres(s)
    const c = countryAtS(s)
    if (isTerminusReturnS(s) || c === 'Greenland' || c === 'Iceland' || c === 'Faroe Islands' || (dm >= 68 && dm <= davisLengthM - 490)) return 0
    const absLat = Math.abs(lateral)
    if (proj.viaductFactor > 0.22 && absLat < 32) return 0
    if (proj.tunnelFactor > 0.14 && absLat < 22) return 0
    const ground = legGroundNear(s, s)
    if (ground?.near(gx, gz, 0.35)) return 0
    if (!ground && proj.stationFactor > 0.1) {
      const platLat = lateral * -getStationPlatformSideAtS(s)
      if (absLat < 44 || (platLat > -42 && platLat < 78)) return 0
    }
    const location = getLegAtDistance(s)
    if (aboveTreeLine(location)) return 0
    if (proj.tunnelFactor > 0.14 && location.leg.legKind === 'subsea-tunnel' && absLat < 62) return 0
    const crS = getSegmentLevelCrossingS(location.segIndex)
    if (crS !== null && Math.abs(s - crS) < 12 && absLat < 56) return 0
    if (slope > 0.78 || y < Math.max(0.04, legWaterY(s) + BEACH_M) || legScapeCover(s, lateral)?.lake) return 0
    if (y < 1.4) {
      const lw = sampleLandformWeights(s, lateral)
      const wet = lw.marsh + lw.riverForest > 0.26
      if (!wet && lw.coast > 0.2) return 0
    }
    let cover = (1 - smooth01(0.6, 0.78, slope) * 0.6) * grassThroughSnow(this.snowCover, gx, gz)
    if (absLat < 42 && sampleSettlementDensity(s).zone === 'approach') cover *= 0.55
    return cover * fieldGrass(openFieldShare(s, lateral), gx, gz)
  }

  private paintMask(job: FieldJob, rows: number): boolean {
    const N = GRID_VERTS
    if (!job.img) {
      const lo = job.refY - HEIGHT_WINDOW_BELOW_M
      const hi = job.refY + HEIGHT_WINDOW_ABOVE_M
      for (let i = 0; i < N * N; i++) {
        const y = job.heights[i]
        if (y < lo || y > hi) {
          job.cover[i] = -1
          job.heights[i] = Math.min(hi, Math.max(lo, y))
        }
      }
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (job.cover[r * N + c] !== -1) continue
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const rr = r + dr
              const cc = c + dc
              if (rr < 0 || cc < 0 || rr >= N || cc >= N) continue
              const j = rr * N + cc
              if (job.cover[j] > 0) job.cover[j] = 0
            }
          }
        }
      }
      for (let i = 0; i < N * N; i++) if (job.cover[i] < 0) job.cover[i] = 0
      job.img = job.target.ctx.createImageData(MASK_RES, MASK_RES)
      job.maskRow = 0
      job.roads = readRoadSplatPatch(job.centerX + job.originX, job.centerZ + job.originZ, FIELD_SIZE_M)
    }
    const px = job.img.data
    const scale = (N - 1) / (MASK_RES - 1)
    const halfField = FIELD_SIZE_M * 0.5
    const pxStepM = FIELD_SIZE_M / (MASK_RES - 1)
    const fx = this.forward.x
    const fz = this.forward.z
    const vEnd = Math.min(MASK_RES, job.maskRow + rows)
    for (let v = job.maskRow; v < vEnd; v++) {
      const fr = v * scale
      const r0 = Math.min(N - 2, Math.floor(fr))
      const tr = fr - r0
      // Pixel offset relative to the un-biased camera anchor (buffer center sits +LEAD_M ahead along forward)
      const dzCam = -halfField + v * pxStepM + fz * LEAD_M
      for (let u = 0; u < MASK_RES; u++) {
        const fc = u * scale
        const c0 = Math.min(N - 2, Math.floor(fc))
        const tc = fc - c0
        const i00 = r0 * N + c0
        const i01 = i00 + 1
        const i10 = i00 + N
        const i11 = i10 + 1
        const k00 = job.cover[i00]
        const k01 = job.cover[i01]
        const k10 = job.cover[i10]
        const k11 = job.cover[i11]
        let h = 0
        if (k00 + k01 + k10 + k11 > 0) {
          const dxCam = -halfField + u * pxStepM + fx * LEAD_M
          const distCam = Math.hypot(dxCam, dzCam)
          const alongHeading = dxCam * fx + dzCam * fz
          const farTaper = computeFarGrassTaper(distCam, alongHeading)
          if (farTaper > 0) {
            const w00 = (1 - tr) * (1 - tc)
            const w01 = (1 - tr) * tc
            const w10 = tr * (1 - tc)
            const w11 = tr * tc
            const cov = k00 * w00 + k01 * w01 + k10 * w10 + k11 * w11
            const lat = job.lat[i00] * w00 + job.lat[i01] * w01 + job.lat[i10] * w10 + job.lat[i11] * w11
            const re = job.rightEdge[i00] * w00 + job.rightEdge[i01] * w01 + job.rightEdge[i10] * w10 + job.rightEdge[i11] * w11
            const inCity = Boolean(job.city[i00] || job.city[i01] || job.city[i10] || job.city[i11])
            const beyond = (lat < 0 ? -lat - SHOULDER_EDGE_M : lat - re) + (inCity ? CITY_SHOULDER_M : 0)
            const shoulder = beyond <= 0 ? 0 : smooth01(0, 0.35, beyond) * (0.3 + 0.7 * smooth01(0, SHOULDER_RAMP_M, beyond))
            h = cov * shoulder * farTaper
            if (h > 0) {
              const gx = job.centerX - halfField + u * pxStepM + job.originX
              const gz = job.centerZ - halfField + v * pxStepM + job.originZ
              h *= trackGrassShare(gx, gz)
              if (job.roads) h *= roadSplatGrassShare(job.roads, gx, gz)
              if (inCity) h *= stationKitGrassAt(gx, gz, valueNoise(gx, gz, 6) + 0.3 * (1 - smooth01(2.5, 6, beyond)))
            }
          }
        }
        const o = (v * MASK_RES + u) * 4
        const g = Math.round((1 - h) * 255)
        px[o] = g
        px[o + 1] = g
        px[o + 2] = g
        px[o + 3] = 255
      }
    }
    job.maskRow = vEnd
    if (vEnd < MASK_RES) return false
    let covered = 0
    const occupied = job.target.occupied.fill(0)
    job.target.city = job.city.reduce((n, c) => n + c, 0) > job.city.length * CITY_FIELD_SHARE
    const toCell = OCCUPANCY_N / MASK_RES
    for (let o = 0; o < px.length; o += 4) {
      if (px[o] < 250) covered++
      if (px[o] >= 255 * (1 - BLADE_GATE)) continue
      const k = o / 4
      occupied[Math.floor(Math.floor(k / MASK_RES) * toCell) * OCCUPANCY_N + Math.floor((k % MASK_RES) * toCell)] = 1
    }
    let minY = Infinity
    let maxY = -Infinity
    for (let i = 0; i < N * N; i++) {
      minY = Math.min(minY, job.heights[i])
      maxY = Math.max(maxY, job.heights[i])
    }
    const coverShare = covered / (MASK_RES * MASK_RES)
    job.target.coverShare = coverShare
    this.lastBake = { coverShare, minY, maxY, refY: job.refY, centerX: job.centerX, centerZ: job.centerZ }
    job.target.ctx.putImageData(job.img, 0, 0)
    job.target.mask.needsUpdate = true
    return true
  }

  private commitProxy(job: FieldJob): void {
    const buf = job.target
    const pos = buf.proxy.geometry.getAttribute('position') as THREE.BufferAttribute
    const arr = pos.array as Float32Array
    const half = FIELD_SIZE_M / 2
    for (let i = 0; i < pos.count; i++) {
      const lx = arr[i * 3]
      const lz = arr[i * 3 + 2]
      const c = Math.round((lx + half) / GRID_STEP_M)
      const r = Math.round((lz + half) / GRID_STEP_M)
      arr[i * 3 + 1] = job.heights[r * GRID_VERTS + c]
    }
    pos.needsUpdate = true
    buf.proxy.geometry.computeBoundingBox()
    buf.proxy.geometry.computeBoundingSphere()
    buf.proxy.position.set(job.centerX, 0, job.centerZ)
    buf.proxy.updateMatrixWorld(true)
    buf.centerX = job.centerX
    buf.centerZ = job.centerZ
    buf.originX = job.originX
    buf.originZ = job.originZ
  }
}
