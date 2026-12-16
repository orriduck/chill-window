#!/usr/bin/env node
/**
 * Far LOD for the train GLBs: meshopt-simplified copies with a bounded geometric error.
 * The error is relative to the model extent (~19 m), so 0.002 is about 4 cm: under 0.2 px wherever a
 * car is 16 px tall or less. The runtime swaps to these only below that screen size.
 *   node tools/asset-studio/build-train-far-lod.mjs [--error=0.002]
 */
import { statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { meshopt, prune, simplify, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const TRAIN_DIR = join(ROOT, 'public/models/train')
const FAR_LOD_SOURCES = ['coach-lounge.glb']
const error = Number(process.argv.find((a) => a.startsWith('--error='))?.split('=')[1] ?? 0.002)

const triangles = (doc) =>
  doc
    .getRoot()
    .listMeshes()
    .reduce((a, m) => a + m.listPrimitives().reduce((b, p) => b + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0)

export async function buildTrainFarLod() {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
  for (const file of FAR_LOD_SOURCES) {
    const doc = await io.read(join(TRAIN_DIR, file))
    const before = triangles(doc)
    await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0, error }), prune(), meshopt({ encoder: MeshoptEncoder }))
    const out = join(TRAIN_DIR, file.replace(/\.glb$/, '-far.glb'))
    await io.write(out, doc)
    console.log(`  [far-lod] ${file.padEnd(18)} ${before} -> ${Math.round(triangles(doc))} tris | ${(statSync(out).size / 1024).toFixed(0)} KB`)
  }
}

if (import.meta.url === `file://${resolve(process.argv[1] ?? '')}`) {
  await buildTrainFarLod()
}
