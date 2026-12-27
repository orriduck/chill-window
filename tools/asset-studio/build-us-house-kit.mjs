// Blender 5.3, Python with numpy and Pillow, basisu. Run from the repo root.
// Fold material identity into alpha, keeping metric UVs and the painted Blender colour set.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Document, NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const dir = import.meta.dirname,
  out = resolve(dir, '../../src/world/stations/usHouseModels')
const parts = ['Siding', 'Brick', 'Shingle', 'Wood', 'Leaf', 'Metal', 'Trim', 'Pane']
const raw = mkdtempSync(join(tmpdir(), 'us-houses-'))
const dims = {}
mkdirSync(out, { recursive: true })
const run = (bin, args) => execFileSync(bin, args, { stdio: ['ignore', 'ignore', 'inherit'] })
try {
  run(process.env.BLENDER_BIN ?? 'blender', [
    '--background',
    '--factory-startup',
    '--python-exit-code',
    '1',
    '--python',
    join(dir, 'blender/us_houses.py'),
    '--',
    raw
  ])
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
  const io = new NodeIO()
    .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
  for (const file of readdirSync(raw)
    .filter((f) => f.endsWith('.glb'))
    .sort()) {
    const name = file.slice(0, -4),
      src = await io.read(join(raw, file))
    const pos = [],
      nor = [],
      uv = [],
      col = [],
      idx = []
    for (const mesh of src.getRoot().listMeshes())
      for (const p of mesh.listPrimitives()) {
        const part = parts.indexOf(p.getMaterial().getName().slice(3)),
          start = pos.length / 3
        const paint = p.getAttribute('COLOR_1') ?? p.getAttribute('COLOR_0')
        if (part < 0 || !paint) throw new Error('Unknown part or missing colours in ' + file)
        for (let i = 0; i < paint.getCount(); i++) {
          pos.push(...p.getAttribute('POSITION').getElement(i, []))
          nor.push(...p.getAttribute('NORMAL').getElement(i, []))
          uv.push(...p.getAttribute('TEXCOORD_0').getElement(i, []))
          col.push(...paint.getElement(i, []).slice(0, 3), part / 7)
        }
        for (const i of p.getIndices().getArray()) idx.push(start + i)
      }
    const doc = new Document(),
      buf = doc.createBuffer()
    const attr = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buf)
    const prim = doc
      .createPrimitive()
      .setIndices(attr('SCALAR', new Uint32Array(idx)))
      .setMaterial(doc.createMaterial('US_House'))
    for (const [key, type, data] of [
      ['POSITION', 'VEC3', pos],
      ['NORMAL', 'VEC3', nor],
      ['TEXCOORD_0', 'VEC2', uv],
      ['COLOR_0', 'VEC4', col]
    ]) {
      prim.setAttribute(key, attr(type, new Float32Array(data)))
    }
    const lo = prim.getAttribute('POSITION').getMin([]),
      hi = prim.getAttribute('POSITION').getMax([])
    // Include every overhang and project the front door onto the centred envelope.
    const mid = (lo[0] + hi[0]) / 2
    dims[name] = [hi[0] - lo[0], hi[2] - lo[2], hi[1], -lo[1], -mid].map((n) => Math.round(n * 10000) / 10000)
    doc.createScene().addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)))
    await doc.transform(
      dedup(),
      prune({ keepAttributes: true }),
      weld(),
      quantize({ quantizePosition: 16, quantizeNormal: 8, quantizeColor: 8 }),
      reorder({ encoder: MeshoptEncoder, target: 'size' })
    )
    doc
      .createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
    await io.write(join(out, file), doc)
    console.log(name, idx.length / 3, 'triangles', dims[name])
  }
  writeFileSync(join(out, 'dimensions.json'), JSON.stringify(dims, null, 2) + '\n')
  const png = join(raw, 'us-grain.png')
  run(process.env.PYTHON ?? 'python3', [join(dir, 'build-us-house-atlas.py'), png])
  run(process.env.BASISU ?? 'basisu', [
    '-ktx2',
    '-uastc',
    '-uastc_level',
    '2',
    '-uastc_rdo_l',
    '1.5',
    '-linear',
    '-mipmap',
    '-output_file',
    join(out, 'us-grain.ktx2'),
    png
  ])
} finally {
  rmSync(raw, { recursive: true, force: true })
}
