import * as THREE from 'three/webgpu'
import { createForestAsync, sceneWind, setSceneShaderHooks, withMaterialFeatures, type Forest, type ForestPlacement, type PlantShaderHook } from '@casmo/tree.js'
import { float } from 'three/tsl'
import realistic from '@casmo/tree.js/styles/realistic'
import { birch, elm, maple, pine, spruce } from '@casmo/tree.js/species'
import { sceneSnow, snowCoverHooks } from '@casmo/tree.js/weather'
import { withAssetVersion } from '../../core/assetVersion'
import type { TreeSpeciesId } from '../FoliageLibrary'
import { treeJsSeason } from './treeJsSeason'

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

const SOURCES: Partial<Record<TreeSpeciesId, { species: unknown; seed: number }>> = {
  'nordic-spruce': { species: spruce, seed: 11 },
  'scots-pine': { species: pine, seed: 23 },
  'tundra-pine': { species: spruce, seed: 37 },
  'silver-birch': { species: birch, seed: 41 },
  'autumn-maple': { species: maple, seed: 53 },
  'street-linden': { species: elm, seed: 67 }
}

const VARIANTS = 3
const LIGHT_M = 70
const IMPOSTOR_M = 260
const REBASE_M = 4_000
const FLUSH_S = 0.75
const SEASON_STEP = 0.01
/** Snow holds on flat tops only and never whitens a whole crown. */
const SNOW_LOOK = { slope: 48, softness: 30, strength: { bark: 0.6, leaves: 0.55, fruit: 0.3, flowers: 0.5 } }
const SNOW_AMOUNT_SCALE = 0.75

/** Crown lit as one volume, back-light capped well below tree.js's realistic default so back-lit conifers keep their colour. */
const MATERIAL_FEATURES = {
  crownNormals: 0.75,
  translucency: { strength: 0.22, edge: 0.45, ambient: 0.45 },
  occlusion: { strength: 0.65 }
}

/** Open-line photos put crown colour at about twice tree.js's realistic leaf albedo under our light. */
const LEAF_ALBEDO_GAIN = 1.4

/** Leaves are fully rough (no specular glare on the cards) and lifted to the photo crown brightness. */
const matteLeaves: PlantShaderHook = ({ color }) => ({ color: color.mul(LEAF_ALBEDO_GAIN), roughness: float(1) })

const tex = (name: string) => withAssetVersion(`/textures/foliage/${name}.webp`)

/** Our CC0 bark and leaf maps in place of tree.js's own, keyed by the realistic Style's texture names. */
const TEXTURE_URLS: Record<string, string> = {
  'realistic/bark.png': tex('bark_conifer_albedo'),
  'realistic/bark-normal.png': tex('bark_conifer_normal'),
  'realistic/bark-papery.png': tex('bark_birch_albedo'),
  'realistic/bark-papery-normal.png': tex('bark_birch_normal'),
  'realistic/bark-smooth.png': tex('bark_maple_albedo'),
  'realistic/bark-smooth-normal.png': tex('bark_maple_normal'),
  'realistic/bark-plated.png': tex('bark_conifer_albedo'),
  'realistic/bark-plated-normal.png': tex('bark_conifer_normal'),
  'realistic/bark-fibrous.png': tex('bark_maple_albedo'),
  'realistic/bark-fibrous-normal.png': tex('bark_maple_normal')
}

async function loadPixels(src: string): Promise<{ ctx: CanvasRenderingContext2D; canvas: HTMLCanvasElement; data: ImageData }> {
  const img = new Image()
  img.src = src
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0)
  return { ctx, canvas, data: ctx.getImageData(0, 0, canvas.width, canvas.height) }
}

const toUrl = (canvas: HTMLCanvasElement) =>
  new Promise<string>((res) => canvas.toBlob((b) => res(URL.createObjectURL(b!)), 'image/png'))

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
    { x0: 128, y0: 150, x1: 62, y1: 40, w: 1.6 },
    { x0: 128, y0: 128, x1: 196, y1: 30, w: 1.6 }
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
      const reach = (t.w > 2 ? 40 : 26) * Math.sin(Math.PI * Math.min(1, f * 1.15)) * (0.75 + rnd() * 0.4)
      for (const side of [-1, 1]) {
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

interface SpeciesForest {
  forest: Forest
  keys: Set<string>
}

/**
 * tree.js Forests for the species it can draw: one Forest per species, Full → Light → Impostor picked on the GPU.
 * Trees come in per slice from `ForestLodSystem` (world space); the group follows floating-origin shifts.
 */
export class TreeJsForestLayer {
  public readonly group = new THREE.Group()
  private readonly forests = new Map<number, SpeciesForest>()
  private readonly sliceKeys = new Map<number, { spIdx: number; key: string }[]>()
  private readonly pending = new Map<number, TreeJsTreeBatch[]>()
  private readonly queued = new Map<number, TreeJsTreeBatch[] | null>()
  private lastFlush = -Infinity
  private flushNow = false
  private readonly baseOrigin = new THREE.Vector3()
  private readonly snowHooks = snowCoverHooks()
  public ready = false

  constructor(
    private readonly speciesList: readonly TreeJsSpeciesSpec[],
    private readonly currentOrigin: () => THREE.Vector3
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
    const urls: Record<string, string> = { ...TEXTURE_URLS, ...(await leafTextureUrls()) }
    const jobs: Promise<void>[] = []
    for (let i = 0; i < this.speciesList.length; i++) {
      const spec = this.speciesList[i]
      const src = SOURCES[spec.id]
      if (!src) continue
      const def = withMaterialFeatures(
        realistic.apply(src.species as Parameters<typeof realistic.apply>[0], undefined, {
          targetHeight: [spec.heightM * 0.92, spec.heightM * 1.08]
        }),
        MATERIAL_FEATURES
      )
      jobs.push(
        createForestAsync(def, [], {
          variants: VARIANTS,
          seed: src.seed,
          textures: { urls },
          shaderHooks: { leaves: matteLeaves },
          lod: { light: LIGHT_M, impostor: IMPOSTOR_M, fade: 0.2, impostorAtlas: { size: 512, frames: 8 } }
        }).then((forest) => {
          forest.name = `treejs:${spec.id}`
          this.forests.set(i, { forest, keys: new Set() })
          this.group.add(forest)
        })
      )
    }
    await Promise.all(jobs)
    this.ready = true
    for (const [sl, batches] of this.pending) this.applySlice(sl, batches)
    this.pending.clear()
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
    for (let b = 0; b < batches.length; b++) {
      const batch = batches[b]
      for (let i = 0; i < batch.count; i++) {
        const spIdx = batch.speciesIdx[i]
        const sf = this.forests.get(spIdx)
        if (!sf) continue
        const wx = batch.worldXYZ[i * 3]
        const wz = batch.worldXYZ[i * 3 + 2]
        const key = `${Math.round(wx * 10)}:${Math.round(wz * 10)}`
        if (sf.keys.has(key)) continue
        const basis = batch.basis9
        const o = i * 9
        const placement: ForestPlacement = {
          id: key,
          position: [wx - ox, batch.worldXYZ[i * 3 + 1], wz - oz],
          rotation: Math.atan2(basis[o + 6], basis[o]),
          scale: basis[o + 4]
        }
        sf.forest.addPlant(placement)
        sf.keys.add(key)
        keys.push({ spIdx, key })
      }
    }
    this.sliceKeys.set(sl, keys)
  }

  private applyDrop(sl: number): void {
    this.pending.delete(sl)
    const keys = this.sliceKeys.get(sl)
    if (!keys) return
    for (const { spIdx, key } of keys) {
      const sf = this.forests.get(spIdx)
      if (sf && sf.keys.delete(key)) sf.forest.removePlant(key)
    }
    this.sliceKeys.delete(sl)
  }

  public clear(): void {
    for (const sl of [...this.sliceKeys.keys()]) this.applyDrop(sl)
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
    const sf = this.forests.get(spIdx)
    if (!sf) return null
    return sf.forest.variants.flatMap((v) => [v.wood.geometry, v.leaves.geometry])
  }





  public update(dayOfYear: number, latDeg: number, snow: number, elapsed: number, camera?: THREE.Camera): void {
    const season = Math.round(treeJsSeason(dayOfYear, latDeg) / SEASON_STEP) * SEASON_STEP
    if (this.queued.size > 0 && (this.flushNow || elapsed - this.lastFlush >= FLUSH_S || elapsed < this.lastFlush)) {
      this.flush()
      this.flushNow = false
      this.lastFlush = elapsed
    }
    sceneWind.time = elapsed
    sceneSnow.amount = THREE.MathUtils.clamp(snow * SNOW_AMOUNT_SCALE, 0, 1)
    for (const { forest } of this.forests.values()) {
      if (Math.abs(forest.season - season) > SEASON_STEP * 0.5) forest.season = season
      if (camera && forest.lod && forest.lod.camera !== camera) forest.lod = { camera }
    }
  }

  public treeCount(): number {
    let n = 0
    for (const { forest } of this.forests.values()) n += forest.size
    return n
  }

  public dispose(): void {
    setSceneShaderHooks({})
    for (const { forest } of this.forests.values()) forest.dispose()
    this.forests.clear()
    this.sliceKeys.clear()
  }
}
