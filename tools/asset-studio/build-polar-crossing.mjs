/** Export only the detached Issue 611 kit. The long platforms need 16-bit positions. */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, weld } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import { generateAssetHashesFile } from '../../scripts/generate-asset-hashes.mjs'

const root = resolve(import.meta.dirname, '../..')
const temp = mkdtempSync(join(tmpdir(), 'polar-kit-'))
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })

try {
  execFileSync(process.env.BLENDER_BIN || 'blender', [
    '-b', '-t', '3', '--factory-startup', '--python-exit-code', '1',
    '-P', join(import.meta.dirname, 'blender/polar_crossing.py'), '--', temp
  ], { stdio: 'inherit' })
  for (const name of ['checkpoint', 'perimeter', 'viaduct', 'island', 'lining', 'lining-b', 'border']) {
    const file = 'polar-' + name + '.glb'
    const doc = await io.read(join(temp, file))
    await doc.transform(dedup(), prune(), weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16 }))
    await io.write(join(root, 'public/models/world', file), doc)
  }
  generateAssetHashesFile(root)
} finally {
  rmSync(temp, { recursive: true, force: true })
}
