import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { US_URBAN_SPECS, matchUsUrbanSlot, obbsOverlap2D, type UsUrbanArchetypeId } from '../../world/stations/usUrbanMatch'

const MODELS_DIR = resolve(process.cwd(), 'src/world/stations/usUrbanModels')
const GLB_FILES: Record<UsUrbanArchetypeId, string> = {
  'apt-prewar': 'us-apt-prewar-brick.glb',
  'apt-modern': 'us-apt-modern-midrise.glb',
  'office-curtainwall': 'us-office-curtainwall.glb',
  'office-precast': 'us-office-precast.glb',
  'commercial-corner': 'us-commercial-corner.glb',
  'commercial-retail': 'us-commercial-retail.glb',
  'streetfront-mainst': 'us-streetfront-mainst.glb',
  'streetfront-brownstone': 'us-streetfront-brownstone.glb'
}

describe('US Urban & Town Architecture Kit (Batch 1)', () => {
  it('ships 8 Meshopt-compressed, 3-draw, texture-free GLBs with slope-embedded plinths and footprint containment', async () => {
    await MeshoptDecoder.ready
    const io = new NodeIO()
      .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })

    for (const [id, file] of Object.entries(GLB_FILES) as [UsUrbanArchetypeId, string][]) {
      const full = resolve(MODELS_DIR, file)
      expect(existsSync(full), `missing ${file}`).toBe(true)
      const buf = readFileSync(full)
      expect(buf.toString('utf8').includes('EXT_meshopt_compression'), `${file} must be Meshopt compressed`).toBe(true)

      const doc = await io.read(full)
      const root = doc.getRoot()
      expect(root.listTextures().length, `${file} must embed 0 textures`).toBe(0)

      const primitives = root.listMeshes().flatMap((m) => m.listPrimitives())
      expect(primitives.length, `${file} must batch cleanly into 3 draws`).toBe(3)
      const matNames = new Set(primitives.map((p) => p.getMaterial()?.getName()))
      expect(matNames).toEqual(new Set(['US_Wall_Main', 'US_Glass_Window', 'US_Detail_Mixed']))

      const detailPrim = primitives.find((p) => p.getMaterial()?.getName() === 'US_Detail_Mixed')
      expect(detailPrim?.getAttribute('COLOR_0'), `${file} detail mesh must carry vertex colors`).toBeTruthy()
      expect(US_URBAN_SPECS[id].plinthDepthM).toBe(3.5)
    }
  })

  it('matches all 4 urban categories strictly inside resolved OSM footprints with buried slope plinths', () => {
    const cases: { name: string; input: Parameters<typeof matchUsUrbanSlot>[0]; expectedCategory: string }[] = [
      {
        name: 'curtainwall office tower',
        input: { seed: 11, x: 20, z: 30, ux: 1, uz: 0, lengthM: 26, widthM: 19, heightM: 30, baseY: 1.0, groundY: 2.5 },
        expectedCategory: 'office'
      },
      {
        name: 'pre-war/modern apartment',
        input: { seed: 22, x: 10, z: -15, ux: 0, uz: 1, lengthM: 20, widthM: 13, heightM: 15, baseY: 0.0, groundY: 2.2, flags: 2 << 2 },
        expectedCategory: 'apartment'
      },
      {
        name: 'commercial district block',
        input: { seed: 33, x: -25, z: 12, ux: 1, uz: 0, lengthM: 19, widthM: 13.5, heightM: 8.0, baseY: 4.0, groundY: 4.4, flags: 3 << 2 },
        expectedCategory: 'commercial'
      },
      {
        name: 'Main St / brownstone street-front',
        input: { seed: 44, x: 5, z: 8, ux: 1, uz: 0, lengthM: 11.5, widthM: 10.5, heightM: 10.2, baseY: -1.0, groundY: 1.5 },
        expectedCategory: 'streetfront'
      }
    ]

    for (const c of cases) {
      const slot = matchUsUrbanSlot(c.input)
      expect(slot, c.name).not.toBeNull()
      const spec = US_URBAN_SPECS[slot!.archetype]
      expect(spec.category, c.name).toBe(c.expectedCategory)

      // Footprint containment: scaled W/D never exceeds resolved OSM footprint (preserves PR #642 street clearance).
      const maxDim = Math.max(c.input.lengthM, c.input.widthM)
      const minDim = Math.min(c.input.lengthM, c.input.widthM)
      const fitW = spec.nomW * slot!.sx
      const fitD = spec.nomD * slot!.sz
      expect(Math.max(fitW, fitD)).toBeLessThanOrEqual(maxDim * 0.98)
      expect(Math.min(fitW, fitD)).toBeLessThanOrEqual(minDim * 0.98)

      // Slope grounding: -3.5 m * sy plinth extends strictly below the lowest footprint corner baseY.
      expect(slot!.y - spec.plinthDepthM * slot!.sy).toBeLessThan(c.input.baseY)
    }
  })

  it('leaves small suburban houses, industrial sheds, and building wings untouched for procedural fallback', () => {
    expect(matchUsUrbanSlot({ seed: 1, x: 0, z: 0, ux: 1, uz: 0, lengthM: 10, widthM: 8, heightM: 5.5, baseY: 0, groundY: 0, flags: 1 << 2 })).toBeNull()
    expect(matchUsUrbanSlot({ seed: 2, x: 0, z: 0, ux: 1, uz: 0, lengthM: 22, widthM: 14, heightM: 12, baseY: 0, groundY: 0, flags: 4 << 2 })).toBeNull()
    expect(matchUsUrbanSlot({ seed: 3, x: 0, z: 0, ux: 1, uz: 0, lengthM: 18, widthM: 12, heightM: 14, baseY: 0, groundY: 0, flags: 128 })).toBeNull()
  })

  it('prevents 1-story commercial-retail stretching onto 3-story blocks and detects neighboring OBB collisions', () => {
    // penn-new-haven #18284 regression: 22.5 x 9.0 m, 10.5 m tall must pick a multi-story brick archetype, never 1-story commercial-retail.
    const slot = matchUsUrbanSlot({ seed: 18284, x: 0, z: 0, ux: 0.2, uz: 0.98, lengthM: 22.5, widthM: 9.0, heightM: 10.5, baseY: 0, groundY: 0, flags: 0 })
    expect(slot).not.toBeNull()
    expect(slot!.archetype).not.toBe('commercial-retail')
    expect(slot!.archetype).toBe('apt-prewar')

    // 2D SAT collision guard with architectural overhang margin catches closely-abutting neighbors.
    const a = { x: 0, z: 0, ux: 1, uz: 0, hu: 10, hv: 5 }
    const colliding = { x: 0, z: 10.4, ux: 1, uz: 0, hu: 7, hv: 5 }
    const clear = { x: 0, z: 12.0, ux: 1, uz: 0, hu: 7, hv: 5 }
    expect(obbsOverlap2D(a, colliding, 0.75)).toBe(true)
    expect(obbsOverlap2D(a, clear, 0.75)).toBe(false)
  })
})
