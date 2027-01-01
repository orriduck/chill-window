import * as THREE from 'three/webgpu'
import {
  createForestAsync,
  DetailLevel,
  sceneWind,
  setSceneShaderHooks,
  withMaterialFeatures,
  type Forest,
  type ForestPlacement,
  type PlantShaderHook
} from '@casmo/tree.js'
import { float, smoothstep } from 'three/tsl'
import realistic from '@casmo/tree.js/styles/realistic'
import { birch, elm, maple, pine, spruce } from '@casmo/tree.js/species'
import { sceneSnow, snowCoverHooks } from '@casmo/tree.js/weather'
import { withAssetVersion } from '../../core/assetVersion'
import { loadKtx2RgbaPixels } from '../../core/ktx2Loader'
import type { TreeSpeciesId } from '../FoliageLibrary'

export interface TreeJsSpeciesSpec {
  id: TreeSpeciesId
  heightM: number
}

export interface TreeJsTreeBatch {
  speciesIdx: Uint8Array
  worldXYZ: Float64Array
  basis9: Float32Array
  count: number
}

export interface TreeJsSourceSpec {
  species: unknown
  seed: number
  /** Species sharing a bakeKey reuse one @casmo/tree.js Forest & impostor atlas (eliminating duplicate bake pipelines). */
  bakeKey: string
  /** Tree shapes to grow. Each shape costs up to nine draw calls. */
  variants?: number
}

const SOURCES: Partial<Record<TreeSpeciesId, TreeJsSourceSpec>> = {
  'nordic-spruce': { species: spruce, seed: 11, bakeKey: 'spruce' },
  'scots-pine': { species: pine, seed: 23, bakeKey: 'pine' },
  'tundra-pine': { species: spruce, seed: 11, bakeKey: 'spruce' },
  'silver-birch': { species: birch, seed: 41, bakeKey: 'birch' },
  'autumn-maple': { species: maple, seed: 53, bakeKey: 'maple' },
  'street-linden': { species: elm, seed: 67, bakeKey: 'elm', variants: 2 },
  'riparian-willow': { species: elm, seed: 67, bakeKey: 'elm', variants: 2 }
}

export interface TreeJsBakeGroup {
  bakeKey: string
  canonicalId: TreeSpeciesId
  canonicalHeightM: number
  src: TreeJsSourceSpec
  members: { spIdx: number; id: TreeSpeciesId; scaleRatio: number }[]
}

/**
 * Groups species by shared bakeKey so identical @casmo/tree.js species (e.g. nordic-spruce & tundra-pine)
 * bake one shared impostor atlas and Forest while preserving each species' exact target height via placement scale.
 */
export function planTreeJsForestBuilds(speciesList: readonly TreeJsSpeciesSpec[]): TreeJsBakeGroup[] {
  const byKey = new Map<string, { spIdx: number; spec: TreeJsSpeciesSpec; src: TreeJsSourceSpec }[]>()
  for (let i = 0; i < speciesList.length; i++) {
    const spec = speciesList[i]
    const src = SOURCES[spec.id]
    if (!src) continue
    let list = byKey.get(src.bakeKey)
    if (!list) {
      list = []
      byKey.set(src.bakeKey, list)
    }
    list.push({ spIdx: i, spec, src })
  }
  const groups: TreeJsBakeGroup[] = []
  for (const [bakeKey, entries] of byKey) {
    let canonical = entries[0]
    for (let i = 1; i < entries.length; i++) {
      if (entries[i].spec.heightM > canonical.spec.heightM) canonical = entries[i]
    }
    groups.push({
      bakeKey,
      canonicalId: canonical.spec.id,
      canonicalHeightM: canonical.spec.heightM,
      src: canonical.src,
      members: entries.map((e) => ({
        spIdx: e.spIdx,
        id: e.spec.id,
        scaleRatio: e.spec.heightM / canonical.spec.heightM
      }))
    })
  }
  return groups
}

const VARIANTS = 3
/**
 * Tightened LOD cutoffs tuned for tall foreground framing (18–28 m conifers, scale ~1.3–2.0 => Full crisp out to
 * ~55–84 m beside the window) while shifting denser far hillside trees (scale ~1.0–1.35) cleanly to shadow-free
 * Impostors around ~130–170 m so far density scales with zero FPS regression.
 */
export const TREEJS_LOD_CONFIG = {
  lightM: 40,
  impostorM: 120,
  fade: 0.2,
  /** Drop trees beyond the visible horizon radius so distant off-horizon slices never bloat GPU buffers. */
  maxDistanceM: 1140
} as const
const REBASE_M = 4_000
const FLUSH_S = 0.75
const SEASON_STEP = 0.01
/** Trees and leaves differ in timing by up to twice this value. More of it leaves no winter day on which all of them are bare. */
export const TREE_TIMING_SPREAD = 0.04
const FRUSTUM_PAD_M = 18
/** Snow holds on flat tops only and never whitens a whole crown. */
const SNOW_LOOK = { slope: 48, softness: 30, strength: { bark: 0.6, leaves: 0.55, fruit: 0.3, flowers: 0.5 } }
const SNOW_AMOUNT_SCALE = 0.75

/** Crown lit as one volume, back-light capped well below tree.js's realistic default so back-lit conifers keep their colour. */
const MATERIAL_FEATURES = {
  crownNormals: 0.74,
  translucency: { strength: 0.34, edge: 0.48, ambient: 0.76 },
  occlusion: { strength: 0.63 }
}

/** Open-line photos put crown colour at about twice tree.js's realistic leaf albedo under our light. */
const LEAF_ALBEDO_GAIN = 1.4

/**
 * tree.js uses front irradiance for both sides of a translucent leaf. Below
 * the crown that samples the dim ground twice. Wrap some sky light around
 * those lobes only, preserving the seasonal pigment and sun-facing tips.
 * The hook is leaf-masked even on a combined bark/leaf impostor.
 */
function matteLeaves(sunDir: THREE.Node<'vec3'>): PlantShaderHook {
  return ({ color, normal }) => {
    const underside = smoothstep(-0.72, 0.24, normal.y).oneMinus()
    const shade = smoothstep(-0.32, 0.08, normal.dot(sunDir)).oneMinus()
    const wrap = underside.mul(shade).mul(1.55).add(1)
    return { color: color.mul(LEAF_ALBEDO_GAIN).mul(wrap), roughness: float(1) }
  }
}

const tex = (name: string) => withAssetVersion(`/textures/foliage/${name}.ktx2`)

/** Our CC0 bark maps in place of tree.js's own, keyed by the realistic Style's texture names. */
const BARK_TEXTURE_KEYS: Record<string, string> = {
  'realistic/bark.png': 'bark_conifer_albedo',
  'realistic/bark-normal.png': 'bark_conifer_normal',
  'realistic/bark-papery.png': 'bark_birch_albedo',
  'realistic/bark-papery-normal.png': 'bark_birch_normal',
  'realistic/bark-smooth.png': 'bark_maple_albedo',
  'realistic/bark-smooth-normal.png': 'bark_maple_normal',
  'realistic/bark-plated.png': 'bark_conifer_albedo',
  'realistic/bark-plated-normal.png': 'bark_conifer_normal',
  'realistic/bark-fibrous.png': 'bark_maple_albedo',
  'realistic/bark-fibrous-normal.png': 'bark_maple_normal'
}

async function loadPixels(src: string): Promise<{ ctx: CanvasRenderingContext2D; canvas: HTMLCanvasElement; data: ImageData }> {
  const { data: rgba, width, height } = await loadKtx2RgbaPixels(src)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const imgData = ctx.createImageData(width, height)
  imgData.data.set(rgba)
  ctx.putImageData(imgData, 0, 0)
  return { ctx, canvas, data: imgData }
}

const toUrl = (canvas: HTMLCanvasElement) =>
  new Promise<string>((res) => canvas.toBlob((b) => res(URL.createObjectURL(b!)), 'image/png'))

async function barkTextureUrls(): Promise<Record<string, string>> {
  const uniqueNames = [...new Set(Object.values(BARK_TEXTURE_KEYS))]
  const resolved = new Map<string, string>()
  await Promise.all(
    uniqueNames.map(async (name) => {
      const { canvas } = await loadPixels(tex(name))
      resolved.set(name, await toUrl(canvas))
    })
  )
  const out: Record<string, string> = {}
  for (const [styleKey, name] of Object.entries(BARK_TEXTURE_KEYS)) {
    out[styleKey] = resolved.get(name)!
  }
  return out
}

const luma = (px: Uint8ClampedArray, i: number) => 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]

/**
 * tree.js multiplies the Season colour onto the leaf map, so it wants a pale neutral card. Our CC0 sprays carry
 * baked colour (autumn birch and maple), so they become pale green-grey cards in memory (no new files).
 */
async function neutralLeafUrl(src: string): Promise<string> {
  const { ctx, canvas, data } = await loadPixels(src)
  const px = data.data
  let sum = 0
  let n = 0
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue
    sum += luma(px, i)
    n++
  }
  const mean = Math.max(1, sum / Math.max(1, n))
  for (let i = 0; i < px.length; i += 4) {
    const l = luma(px, i) / mean
    px[i] = Math.min(255, l * 196)
    px[i + 1] = Math.min(255, l * 212)
    px[i + 2] = Math.min(255, l * 182)
  }
  ctx.putImageData(data, 0, 0)
  return toUrl(canvas)
}

/** Leave windows between shoots large enough to survive minification. */
export function needleFanWidth(f: number, side: number): number {
  const taper = Math.sin(Math.PI * f) * (1.18 - 0.56 * f)
  const notch = Math.max(0, Math.cos(f * 23 + side * 1.8))
  return taper * (1 - 0.56 * notch * notch)
}

/**
 * A needle spray card (stem at the bottom centre, needles thinning to the tip, open gaps between them), drawn at
 * boot with the light range of our CC0 conifer albedo. Our conifer map is a round clump, which tree.js cards
 * stretch into flat plates.
 */
async function needleCardUrl(src: string): Promise<string> {
  const { data } = await loadPixels(src)
  const px = data.data
  const tones: number[] = []
  for (let i = 0; i < px.length; i += 64) if (px[i + 3] > 160) tones.push(luma(px, i))
  tones.sort((a, b) => a - b)
  const mean = tones.reduce((a, b) => a + b, 0) / Math.max(1, tones.length)
  const tone = (q: number) => (tones[Math.floor(q * (tones.length - 1))] ?? mean) / mean
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const shade = (l: number) => `rgb(${Math.min(255, l * 190) | 0},${Math.min(255, l * 210) | 0},${Math.min(255, l * 176) | 0})`
  const twigs = [
    { x0: 128, y0: 252, x1: 128, y1: 6, w: 3 },
    { x0: 128, y0: 179, x1: 48, y1: 76, w: 1.6 },
    { x0: 128, y0: 143, x1: 195, y1: 43, w: 1.6 }
  ]
  for (const t of twigs) {
    const len = Math.hypot(t.x1 - t.x0, t.y1 - t.y0)
    const dx = (t.x1 - t.x0) / len
    const dy = (t.y1 - t.y0) / len
    const count = Math.round(len / 2.2)
    for (let k = 0; k < count; k++) {
      const f = k / count
      const x = t.x0 + dx * len * f
      const y = t.y0 + dy * len * f
      const width = (t.w > 2 ? 40 : 26) * (0.75 + rnd() * 0.4)
      for (const side of [-1, 1]) {
        const reach = width * needleFanWidth(f, side)
        const a = Math.atan2(dy, dx) + side * (0.95 + rnd() * 0.3)
        ctx.strokeStyle = shade(tone(0.2 + rnd() * 0.7))
        ctx.lineWidth = 1.1 + rnd() * 0.6
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach)
        ctx.stroke()
      }
    }
    ctx.strokeStyle = 'rgb(92,70,52)'
    ctx.lineWidth = t.w
    ctx.beginPath()
    ctx.moveTo(t.x0, t.y0)
    ctx.lineTo(t.x1, t.y1)
    ctx.stroke()
  }
  return toUrl(canvas)
}

async function leafTextureUrls(): Promise<Record<string, string>> {
  const [needles, birchLeaf, mapleLeaf] = await Promise.all([
    needleCardUrl(tex('foliage_conifer_albedo')),
    neutralLeafUrl(tex('foliage_birch_albedo')),
    neutralLeafUrl(tex('foliage_maple_albedo'))
  ])
  return {
    'realistic/needles.png': needles,
    'realistic/scale.png': needles,
    'realistic/leaf.png': birchLeaf,
    'realistic/leaf-compound.png': birchLeaf,
    'realistic/leaf-lobed.png': mapleLeaf,
    'realistic/leaf-palmate.png': mapleLeaf
  }
}

interface SpeciesSliceBounds {
  cx: number
  cy: number
  cz: number
  radius: number
  minScale: number
  maxScale: number
}

interface SpeciesForest {
  bakeKey: string
  forest: Forest
  heightM: number
  keys: Set<string>
  sliceBounds: Map<number, SpeciesSliceBounds>
  lodConfigured: boolean
  impostorBaked: boolean
}

interface SpeciesBinding {
  shared: SpeciesForest
  scaleRatio: number
}

/**
 * Strips fruit and flower definitions before building a tree.js Forest.
 * Pine/spruce cones and maple umbels add up to ~7.5k–8k tris per tree and 24 extra indirect meshes
 * yet are sub-pixel from a moving train window.
 */
export function stripFruitAndFlowers<T extends { fruit?: unknown; flowers?: unknown }>(def: T): T {
  const { fruit: _fruit, flowers: _flowers, ...rest } = def
  return rest as T
}

/** The atlas encloses a sphere. The upright card's right axis is horizontal
 * for every azimuth, so bound it with the widest branch about the bake centre.
 * Leave one texel per side in a 64 px view for filtering and reprojection. */
export function impostorHalfWidth(center: readonly number[], half: number, parts: readonly Float32Array[]): number {
  let radiusSq = 0
  for (const p of parts) {
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i] - center[0], z = p[i + 2] - center[2]
      radiusSq = Math.max(radiusSq, x * x + z * z)
    }
  }
  return radiusSq > 0 && half > 0 ? Math.min(1, Math.sqrt(radiusSq) / half + 1 / 32) : 1
}

/**
 * tree.js subdivides its octahedral billboard into four wind rows. Interpolate
 * sway between the foot and tip instead. The indirect draw reads its index
 * count from a byte offset in the shared argument buffer, not the geometry.
 */
export function simplifyImpostorCard(geometry: THREE.BufferGeometry, halfWidth = 1): void {
  const { indirect, indirectOffset } = geometry
  const pos = geometry.getAttribute('position')
  if (!indirect || typeof indirectOffset !== 'number' || pos.count !== 10 || geometry.index?.count !== 24) return
  const first = indirectOffset / Uint32Array.BYTES_PER_ELEMENT
  if (indirect.array[first] !== 24) return
  // tree.js derives the four atlas projections from positionGeometry.xy.
  // Move the sample coordinates with the edges to avoid squeezing the crown.
  for (let i = 0; i < pos.count; i++) pos.setX(i, Math.sign(pos.getX(i)) * halfWidth)
  pos.needsUpdate = true
  geometry.setIndex([0, 1, 9, 0, 9, 8])
  indirect.array[first] = 6
  indirect.needsUpdate = true
}

/**
 * Configures shadow casting and receiving on tree.js Detail Level indirect meshes:
 * - Full: casts & receives shadows (keeps near-window tree shadows grounding the corridor)
 * - Light: no shadow casting (cuts 36 meshes × 3 CSM cascades), receives shadows
 * - Impostor: neither casts nor receives shadows (distant billboards >150m away)
 * Returns true once every variant's Detail Level meshes are attached and configured.
 */
export function configureDetailLevelShadows(forest: Forest): boolean {
  if (!forest.lodActive || forest.variants.length === 0) return false
  for (const variant of forest.variants) {
    if (!variant.levels) return false
  }
  for (const variant of forest.variants) {
    for (const { level, meshes } of variant.levels!.levels) {
      const cast = level === DetailLevel.Full
      const receive = level !== DetailLevel.Impostor
      for (const mesh of meshes) {
        if (level === DetailLevel.Impostor && variant.impostor) {
          const { center, half } = variant.impostor.bounds
          const { wood, leaves } = variant.data
          simplifyImpostorCard(mesh.geometry, impostorHalfWidth(center, half, [wood.positions, leaves.positions]))
        }
        mesh.castShadow = cast
        mesh.receiveShadow = receive
      }
    }
  }
  return true
}

/**
 * tree.js Forests for the species it can draw: one Forest per species, Full → Light → Impostor picked on the GPU.
 * Trees come in per slice from `ForestLodSystem` (world space); the group follows floating-origin shifts.
 */
export class TreeJsForestLayer {
  public readonly group = new THREE.Group()
  public readonly lodConfig = TREEJS_LOD_CONFIG
  private readonly uniqueForests: SpeciesForest[] = []
  private readonly forests = new Map<number, SpeciesBinding>()
  private readonly sliceKeys = new Map<number, { spIdx: number; key: string }[]>()
  private readonly pending = new Map<number, TreeJsTreeBatch[]>()
  private readonly queued = new Map<number, TreeJsTreeBatch[] | null>()
  private lastFlush = -Infinity
  private flushNow = false
  private readonly baseOrigin = new THREE.Vector3()
  private readonly snowHooks = snowCoverHooks()
  private readonly frustum = new THREE.Frustum()
  private readonly projScreen = new THREE.Matrix4()
  private readonly tmpCamPos = new THREE.Vector3()
  private readonly tmpSphere = new THREE.Sphere()
  public ready = false

  constructor(
    private readonly speciesList: readonly TreeJsSpeciesSpec[],
    private readonly currentOrigin: () => THREE.Vector3,
    private readonly sunDir: THREE.Node<'vec3'>
  ) {
    this.group.name = 'TreeJsForestLayer'
    this.baseOrigin.copy(currentOrigin())
    this.snowHooks.set(SNOW_LOOK)
    setSceneShaderHooks(this.snowHooks)
    sceneWind.set({ direction: [1, 0, -0.35], strength: 0.25 })
  }

  public handles(spIdx: number): boolean {
    return Boolean(SOURCES[this.speciesList[spIdx]?.id])
  }

  public async build(): Promise<void> {
    const [barks, leaves] = await Promise.all([barkTextureUrls(), leafTextureUrls()])
    const urls: Record<string, string> = { ...barks, ...leaves }
    const groups = planTreeJsForestBuilds(this.speciesList)
    const jobs: Promise<void>[] = []
    for (const grp of groups) {
      const rawDef = realistic.apply(grp.src.species as Parameters<typeof realistic.apply>[0], undefined, {
        targetHeight: [grp.canonicalHeightM * 0.92, grp.canonicalHeightM * 1.08]
      })
      const def = withMaterialFeatures(stripFruitAndFlowers({ ...rawDef, variation: { ...rawDef.variation, season: TREE_TIMING_SPREAD } }), MATERIAL_FEATURES)
      jobs.push(
        createForestAsync(def, [], {
          variants: grp.src.variants ?? VARIANTS,
          seed: grp.src.seed,
          textures: { urls },
          shaderHooks: { leaves: matteLeaves(this.sunDir) },
          lod: {
            light: TREEJS_LOD_CONFIG.lightM,
            impostor: TREEJS_LOD_CONFIG.impostorM,
            fade: TREEJS_LOD_CONFIG.fade,
            impostorAtlas: { size: 512, frames: 8 }
          }
        }).then((forest) => {
          forest.name = `treejs:${grp.canonicalId}`
          const sf: SpeciesForest = {
            bakeKey: grp.bakeKey,
            forest,
            heightM: grp.canonicalHeightM,
            keys: new Set(),
            sliceBounds: new Map(),
            lodConfigured: false,
            impostorBaked: false
          }
          forest.lodReady.then(() => {
            sf.impostorBaked = true
            if (!sf.lodConfigured) sf.lodConfigured = configureDetailLevelShadows(forest)
          })
          this.uniqueForests.push(sf)
          for (const member of grp.members) {
            this.forests.set(member.spIdx, { shared: sf, scaleRatio: member.scaleRatio })
          }
          this.group.add(forest)
        })
      )
    }
    await Promise.all(jobs)
    this.ready = true
    for (const [sl, batches] of this.pending) this.applySlice(sl, batches)
    this.pending.clear()
  }

  public uniqueForestCount(): number {
    return this.uniqueForests.length
  }

  public setSlice(sl: number, batches: TreeJsTreeBatch[]): void {
    this.queued.set(sl, batches)
  }

  public dropSlice(sl: number): void {
    this.queued.set(sl, null)
  }

  private flush(): void {
    for (const [sl, batches] of this.queued) {
      if (batches) this.applySlice(sl, batches)
      else this.applyDrop(sl)
    }
    this.queued.clear()
  }

  private applySlice(sl: number, batches: TreeJsTreeBatch[]): void {
    if (!this.ready) {
      this.pending.set(sl, batches)
      return
    }
    this.applyDrop(sl)
    const ox = this.baseOrigin.x
    const oz = this.baseOrigin.z
    const keys: { spIdx: number; key: string }[] = []
    const boundsAcc = new Map<
      SpeciesForest,
      { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number; minScale: number; maxScale: number }
    >()
    for (let b = 0; b < batches.length; b++) {
      const batch = batches[b]
      for (let i = 0; i < batch.count; i++) {
        const spIdx = batch.speciesIdx[i]
        const binding = this.forests.get(spIdx)
        if (!binding) continue
        const sf = binding.shared
        const wx = batch.worldXYZ[i * 3]
        const wy = batch.worldXYZ[i * 3 + 1]
        const wz = batch.worldXYZ[i * 3 + 2]
        const key = `${spIdx}:${Math.round(wx * 10)}:${Math.round(wz * 10)}`
        if (sf.keys.has(key)) continue
        const basis = batch.basis9
        const o = i * 9
        const lx = wx - ox
        const lz = wz - oz
        const scale = basis[o + 4] * binding.scaleRatio
        const placement: ForestPlacement = {
          id: key,
          position: [lx, wy, lz],
          rotation: Math.atan2(basis[o + 6], basis[o]),
          scale
        }
        sf.forest.addPlant(placement)
        sf.keys.add(key)
        keys.push({ spIdx, key })
        let acc = boundsAcc.get(sf)
        if (!acc) {
          acc = { minX: lx, maxX: lx, minY: wy, maxY: wy, minZ: lz, maxZ: lz, minScale: scale, maxScale: scale }
          boundsAcc.set(sf, acc)
        } else {
          if (lx < acc.minX) acc.minX = lx
          if (lx > acc.maxX) acc.maxX = lx
          if (wy < acc.minY) acc.minY = wy
          if (wy > acc.maxY) acc.maxY = wy
          if (lz < acc.minZ) acc.minZ = lz
          if (lz > acc.maxZ) acc.maxZ = lz
          if (scale < acc.minScale) acc.minScale = scale
          if (scale > acc.maxScale) acc.maxScale = scale
        }
      }
    }
    for (const [sf, acc] of boundsAcc) {
      const crownH = sf.heightM * acc.maxScale
      const cx = (acc.minX + acc.maxX) * 0.5
      const cy = (acc.minY + acc.maxY + crownH) * 0.5
      const cz = (acc.minZ + acc.maxZ) * 0.5
      const halfDiag = Math.hypot(
        (acc.maxX - acc.minX) * 0.5,
        (acc.maxY - acc.minY + crownH) * 0.5,
        (acc.maxZ - acc.minZ) * 0.5
      )
      sf.sliceBounds.set(sl, {
        cx,
        cy,
        cz,
        radius: halfDiag + crownH * 0.65,
        minScale: acc.minScale,
        maxScale: acc.maxScale
      })
    }
    this.sliceKeys.set(sl, keys)
  }

  private applyDrop(sl: number): void {
    this.pending.delete(sl)
    for (const sf of this.uniqueForests) sf.sliceBounds.delete(sl)
    const keys = this.sliceKeys.get(sl)
    if (!keys) return
    for (const { spIdx, key } of keys) {
      const sf = this.forests.get(spIdx)?.shared
      if (sf && sf.keys.delete(key)) sf.forest.removePlant(key)
    }
    this.sliceKeys.delete(sl)
  }

  public clear(): void {
    for (const sl of [...this.sliceKeys.keys()]) this.applyDrop(sl)
    for (const sf of this.uniqueForests) sf.sliceBounds.clear()
    this.pending.clear()
    this.queued.clear()
    this.flushNow = true
  }

  /** Keeps the forest group at the scene position of its base origin; returns true when the trees must be re-added. */
  public syncOrigin(): boolean {
    const cur = this.currentOrigin()
    this.group.position.set(this.baseOrigin.x - cur.x, 0, this.baseOrigin.z - cur.z)
    if (Math.hypot(this.group.position.x, this.group.position.z) < REBASE_M) return false
    this.baseOrigin.copy(cur)
    this.group.position.set(0, 0, 0)
    return true
  }

  /** Every Variant's Full wood and leaf geometry of a species (tree-local, before the placement scale). */
  public geometries(spIdx: number): THREE.BufferGeometry[] | null {
    const sf = this.forests.get(spIdx)?.shared
    if (!sf) return null
    return sf.forest.variants.flatMap((v) => [v.wood.geometry, v.leaves.geometry])
  }

  private updateLevelVisibility(sf: SpeciesForest, camera: THREE.Camera): void {
    const gx = this.group.position.x
    const gz = this.group.position.z
    const camX = this.tmpCamPos.x
    const camY = this.tmpCamPos.y
    const camZ = this.tmpCamPos.z
    const halfFade = TREEJS_LOD_CONFIG.fade * 0.5
    const lightLo = TREEJS_LOD_CONFIG.lightM * (1 - halfFade)
    const lightHi = TREEJS_LOD_CONFIG.lightM * (1 + halfFade)
    const impLo = TREEJS_LOD_CONFIG.impostorM * (1 - halfFade)
    const impHi = TREEJS_LOD_CONFIG.impostorM * (1 + halfFade)
    const maxDist = TREEJS_LOD_CONFIG.maxDistanceM

    let hasFull = false
    let hasLight = false
    let hasImpostor = false

    for (const b of sf.sliceBounds.values()) {
      const sx = b.cx + gx
      const sy = b.cy
      const sz = b.cz + gz
      const d = Math.hypot(sx - camX, sy - camY, sz - camZ)
      const dMin = Math.max(0, d - b.radius)
      const dMax = d + b.radius
      if (dMin > maxDist) continue

      // Keep Full visible regardless of frustum so near off-screen trees still cast grounding shadows.
      if (!hasFull && dMin <= lightHi * b.maxScale) {
        hasFull = true
      }

      const wantLight = !hasLight && dMin <= impHi * b.maxScale && dMax >= lightLo * b.minScale
      const wantImpostor = !hasImpostor && dMax >= impLo * b.minScale
      if (wantLight || wantImpostor) {
        this.tmpSphere.center.set(sx, sy, sz)
        this.tmpSphere.radius = b.radius + FRUSTUM_PAD_M
        if (this.frustum.intersectsSphere(this.tmpSphere)) {
          if (wantLight) hasLight = true
          if (wantImpostor) hasImpostor = true
        }
      }

      if (hasFull && hasLight && hasImpostor) break
    }

    // Until impostors finish baking, tree.js draws distant trees at Light.
    const drawLight = sf.impostorBaked ? hasLight : hasLight || hasImpostor
    const drawImpostor = sf.impostorBaked ? hasImpostor : false

    for (const variant of sf.forest.variants) {
      if (!variant.levels) continue
      for (const { level, meshes } of variant.levels.levels) {
        const vis = level === DetailLevel.Full ? hasFull : level === DetailLevel.Light ? drawLight : drawImpostor
        for (const mesh of meshes) mesh.visible = vis
      }
    }
    // Keep camera param referenced for future per-camera hooks
    void camera
  }

  public update(leaves: number, snow: number, elapsed: number, camera?: THREE.Camera): void {
    const season = Math.round(leaves / SEASON_STEP) * SEASON_STEP
    if (this.queued.size > 0 && (this.flushNow || elapsed - this.lastFlush >= FLUSH_S || elapsed < this.lastFlush)) {
      this.flush()
      this.flushNow = false
      this.lastFlush = elapsed
    }
    sceneWind.time = elapsed
    sceneSnow.amount = THREE.MathUtils.clamp(snow * SNOW_AMOUNT_SCALE, 0, 1)

    if (camera) {
      camera.updateMatrixWorld()
      camera.getWorldPosition(this.tmpCamPos)
      this.projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      this.frustum.setFromProjectionMatrix(this.projScreen)
    }

    for (const sf of this.uniqueForests) {
      const { forest } = sf
      if (!sf.lodConfigured && forest.lodActive) {
        sf.lodConfigured = configureDetailLevelShadows(forest)
      }
      if (Math.abs(forest.season - season) > SEASON_STEP * 0.5) forest.season = season
      if (camera && forest.lod && forest.lod.camera !== camera) forest.lod = { camera }

      // Wait until boot warmup finishes baking impostors before hiding empty forests.
      if (sf.impostorBaked) {
        const active = forest.size > 0
        forest.visible = active
        if (active && sf.lodConfigured && camera) {
          this.updateLevelVisibility(sf, camera)
        }
      }
    }
  }

  public async prepareDetailLevelsForWarmup(
    renderer: THREE.WebGPURenderer,
    scene: THREE.Scene,
    camera: THREE.Camera
  ): Promise<void> {
    if (!this.ready) return
    for (const sf of this.uniqueForests) {
      const { forest } = sf
      if (!sf.impostorBaked) {
        forest.beforeInstancedRender(renderer, scene, camera)
        await forest.lodReady
        sf.impostorBaked = true
      }
      if (!sf.lodConfigured && forest.lodActive) {
        sf.lodConfigured = configureDetailLevelShadows(forest)
      }
      if (forest.lodActive) {
        for (const variant of forest.variants) {
          for (const mesh of variant.meshes) {
            mesh.userData.skipWarmup = true
          }
        }
      }
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
    }
  }

  public treeCount(): number {
    let n = 0
    for (const { forest } of this.uniqueForests) n += forest.size
    return n
  }

  public dispose(): void {
    setSceneShaderHooks({})
    for (const { forest } of this.uniqueForests) forest.dispose()
    this.uniqueForests.length = 0
    this.forests.clear()
    this.sliceKeys.clear()
  }
}
