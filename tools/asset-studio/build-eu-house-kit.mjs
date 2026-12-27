#!/usr/bin/env node
/**
 * Builds the houses beside the open European legs into `src/world/stations/euHouseModels/` (leg assets: 0 B in the
 * shared boot and in the initial JS). Each model becomes one mesh, so a type of house is one draw. The alpha of
 * COLOR_0 names the part: PARTS index / 6.
 *
 *   BLENDER_PYTHON=<python with bpy 5.3> node tools/asset-studio/build-eu-house-kit.mjs [model ...]
 *
 * Without BLENDER_PYTHON it runs Blender (BLENDER_BIN or /opt/homebrew/bin/blender). The textures need `basisu`.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { Document, NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { quantize, reorder, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const HERE = import.meta.dirname, OUT = resolve(HERE, '../../src/world/stations/euHouseModels')
const PARTS = ['EU_Plaster', 'EU_Timber', 'EU_Timber_Turned', 'EU_Roof', 'EU_Detail', 'EU_Glass', 'EU_Leaf']
const only = process.argv.slice(2), raw = mkdtempSync(join(tmpdir(), 'eu-houses-'))
mkdirSync(OUT, { recursive: true })

const python = process.env.BLENDER_PYTHON, script = join(HERE, 'blender/eu_houses.py')
const quiet = { stdio: ['ignore', 'ignore', 'inherit'] }
if (python) execFileSync(python, [script, '--', raw, ...only], quiet)
else execFileSync(process.env.BLENDER_BIN ?? '/opt/homebrew/bin/blender', ['--background', '--factory-startup', '--python-exit-code', '1', '--python', script, '--', raw, ...only], quiet)

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready])
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
let total = 0
for (const file of readdirSync(raw).filter((f) => f.endsWith('.raw.glb')).sort()) {
  const name = basename(file, '.raw.glb'), src = await io.read(join(raw, file))
  const pos = [], normal = [], colour = [], index = []
  for (const node of src.getRoot().listNodes()) for (const prim of node.getMesh()?.listPrimitives() ?? []) {
    const part = PARTS.indexOf(prim.getMaterial().getName()), at = pos.length / 3
    const p = prim.getAttribute('POSITION'), n = prim.getAttribute('NORMAL'), uv = prim.getAttribute('TEXCOORD_0'), c = prim.getAttribute('COLOR_1') ?? prim.getAttribute('COLOR_0')
    for (let i = 0; i < p.getCount(); i++) {
      const q = p.getElement(i, []), m = n.getElement(i, [])
      pos.push(...q); normal.push(...m)
      // U runs level on an upright part, so a turned board shows a V that does not go up.
      const level = Math.hypot(m[0], m[2]) || 1, along = Math.abs(m[1]) > 0.98 ? q[0] : (q[0] * m[2] - q[2] * m[0]) / level
      const turned = PARTS[part] === 'EU_Timber' && Math.abs(uv.getElement(i, [])[0] - along) > 1e-3
      colour.push(...c.getElement(i, []).slice(0, 3), (turned ? 2 : part) / 6)
    }
    for (const i of prim.getIndices().getArray()) index.push(at + i)
  }
  const doc = new Document(), buffer = doc.createBuffer(), attribute = (type, data) => doc.createAccessor().setType(type).setArray(new Float32Array(data)).setBuffer(buffer)
  const prim = doc.createPrimitive().setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(index)).setBuffer(buffer))
    .setAttribute('POSITION', attribute('VEC3', pos)).setAttribute('NORMAL', attribute('VEC3', normal)).setAttribute('COLOR_0', attribute('VEC4', colour))
    .setMaterial(doc.createMaterial('EU_House'))
  doc.createScene().addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)))
  await doc.transform(weld(), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }), reorder({ encoder: MeshoptEncoder, target: 'size' }))
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  await io.write(join(OUT, `${name}.glb`), doc)
  const bytes = readFileSync(join(OUT, `${name}.glb`)); total += bytes.length
  const box = [0, 1, 2].map((k) => pos.filter((_, i) => i % 3 === k).reduce(([a, b], x) => [Math.min(a, x), Math.max(b, x)], [9e9, -9e9]).map((x) => x.toFixed(1)).join('..'))
  console.log(`${name}: ${(bytes.length / 1024).toFixed(1)} KB, ${(gzipSync(bytes).length / 1024).toFixed(1)} KB gzip, ${index.length / 3} triangles, box ${box.join(' ')}`)
}
if (!only.length) {
  execFileSync(python ?? 'python3', [join(HERE, 'build-eu-house-textures.py'), raw], quiet)
  for (const file of readdirSync(raw).filter((f) => f.endsWith('.png'))) {
    const out = join(OUT, file.replace('.png', '.ktx2'))
    execFileSync('basisu', ['-ktx2', '-uastc', '-uastc_level', '2', '-uastc_rdo_l', '1.5', '-ktx2_zstandard_level', '19', '-linear', '-mipmap', '-output_file', out, join(raw, file)], quiet)
    const bytes = readFileSync(out).length; total += bytes
    console.log(`${basename(out)}: ${(bytes / 1024).toFixed(1)} KB`)
  }
}
console.log(`total ${(total / 1024 / 1024).toFixed(2)} MB`)
rmSync(raw, { recursive: true })
