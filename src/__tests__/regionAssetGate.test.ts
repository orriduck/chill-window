import { afterEach, describe, expect, it } from 'vitest'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { Document, NodeIO } from '@gltf-transform/core'
// @ts-expect-error -- ESM Node CI script without TypeScript declaration file
import { REGION_BUDGETS, checkRegionGlb, evaluateRegions, readRegionIds } from '../../scripts/ci/check-regions.mjs'
import { REGION_IDS } from '../world/regions/RegionSpec'

interface GlbSpec {
  tris?: number
  baseY?: number
  sockets?: [string, number, number, number][]
  lod1?: boolean
}

async function buildGlb(spec: GlbSpec): Promise<Uint8Array> {
  const doc = new Document()
  const buffer = doc.createBuffer()
  const scene = doc.createScene()
  const addMesh = (name: string, tris: number) => {
    const pos = new Float32Array(tris * 9)
    for (let i = 0; i < tris; i++) {
      const x = (i % 50) * 0.2
      const z = Math.floor(i / 50) * 0.2
      pos.set([x, spec.baseY ?? 0, z, x + 0.2, spec.baseY ?? 0, z, x, 6, z + 0.2], i * 9)
    }
    const acc = doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(buffer)
    const prim = doc.createPrimitive().setAttribute('POSITION', acc)
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)))
  }
  addMesh('body', spec.tris ?? 120)
  if (spec.lod1) addMesh('body_lod1', 40)
  for (const [name, x, y, z] of spec.sockets ?? []) scene.addChild(doc.createNode(name).setTranslation([x, y, z]))
  return new NodeIO().writeBinary(doc)
}

const corners = (y = 0): [string, number, number, number][] => [
  ['socket_ground_0', 0, y, 0],
  ['socket_ground_1', 6, y, 0],
  ['socket_ground_2', 6, y, 8],
  ['socket_ground_3', 0, y, 8]
]

const roots: string[] = []
function makeRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'cw-regions-'))
  roots.push(root)
  mkdirSync(join(root, 'src/world/regions'), { recursive: true })
  copyFileSync(resolve('src/world/regions/RegionSpec.ts'), join(root, 'src/world/regions/RegionSpec.ts'))
  return root
}
function put(root: string, rel: string, data: Uint8Array | string) {
  mkdirSync(dirname(join(root, rel)), { recursive: true })
  writeFileSync(join(root, rel), data)
}
const failing = (report: { checks: { name: string; ok: boolean; detail: string }[] }) =>
  report.checks.filter((c) => !c.ok).map((c) => `${c.name}: ${c.detail}`)

afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true })
})

describe('check:regions gate', () => {
  it('reads the same region ids as RegionSpec.ts', () => {
    expect(readRegionIds(resolve('.'))).toEqual([...REGION_IDS])
  })

  it('passes the repository today', () => {
    expect(failing(evaluateRegions(resolve('.')))).toEqual([])
  })

  it('passes a well-formed region kit', async () => {
    const root = makeRoot()
    put(root, 'public/models/regions/jiangnan/building-house-a.glb', await buildGlb({ sockets: corners() }))
    put(root, 'public/models/regions/jiangnan/bridge-box-girder.glb', await buildGlb({ sockets: [['socket_pier_foot_0', 0, -12, 0]] }))
    put(root, 'public/models/regions/shared/building-slab-tower.glb', await buildGlb({ tris: 3000, lod1: true, sockets: corners() }))
    put(root, 'public/textures/regions/jiangnan/roof-tile_normal.webp', new Uint8Array(20 * 1024))
    expect(failing(evaluateRegions(root))).toEqual([])
  })

  it('fails unknown folders, stray files and boot-set leaks', () => {
    const root = makeRoot()
    put(root, 'public/models/regions/atlantis/prop-a.glb', 'x')
    put(root, 'public/models/regions/loose.glb', 'x')
    put(root, 'src/world/Leak.ts', "export const u = '/models/regions/jiangnan/building-a.glb'\n")
    const bad = failing(evaluateRegions(root)).join('\n')
    expect(bad).toMatch(/unknown folders: atlantis/)
    expect(bad).toMatch(/outside a region folder: public\/models\/regions\/loose\.glb/)
    expect(bad).toMatch(/region asset URLs named in src\/world\/Leak\.ts/)
  })

  it('fails a region over its budget unless a waiver with a reason raises it', () => {
    const root = makeRoot()
    put(root, 'public/textures/regions/hokkaido/snow-fence_albedo.webp', new Uint8Array(REGION_BUDGETS.regionTextureBytes + 1))
    expect(failing(evaluateRegions(root)).join()).toMatch(/hokkaido: textures 40\.0 KB > 40\.0 KB/)
    expect(failing(evaluateRegions(root, { waivers: { hokkaido: { textureBytes: 64 * 1024 } } })).join()).toMatch(/waiver "hokkaido" needs a reason/)
    expect(failing(evaluateRegions(root, { waivers: { hokkaido: { textureBytes: 64 * 1024, reason: 'snow fence atlas, Chen approved' } } }))).toEqual([])
  })

  it('checks sockets, footprint level, triangle caps and LOD1 per kit', async () => {
    const root = makeRoot()
    const file = (name: string) => join(root, 'public/models/regions/jiangnan', name)
    const cases: [string, GlbSpec, RegExp | null][] = [
      ['building-ok.glb', { sockets: corners() }, null],
      ['building-no-sockets.glb', {}, /0 socket_ground_\* corners/],
      ['building-tilted.glb', { sockets: [...corners().slice(0, 3), ['socket_ground_3', 0, 0.08, 8]] }, /corners 0\.080 m apart/],
      ['building-floating.glb', { baseY: -0.3, sockets: corners() }, /off the mesh base/],
      ['building-heavy.glb', { tris: 2400, sockets: corners() }, /no LOD1 node/],
      ['building-huge.glb', { tris: 7000, lod1: true, sockets: corners() }, /building cap 6000/],
      ['bridge-no-piers.glb', {}, /no socket_pier_foot_\*/],
      ['skyline-shanghai.glb', { tris: 900 }, /skyline cap 800/],
      ['house-a.glb', {}, /unknown kit prefix/]
    ]
    for (const [name, spec] of cases) put(root, `public/models/regions/jiangnan/${name}`, await buildGlb(spec))
    for (const [name, , expected] of cases) {
      const problems = checkRegionGlb(file(name)).join('; ')
      if (expected) expect(problems, name).toMatch(expected)
      else expect(problems, name).toBe('')
    }
  })
})
