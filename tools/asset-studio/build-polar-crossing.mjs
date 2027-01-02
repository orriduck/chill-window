/** Export only the detached Issue 611 kit. The long platforms need 16-bit positions. */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { bakePolarKit } from './polar-materials.mjs'
import { generateAssetHashesFile } from '../../scripts/generate-asset-hashes.mjs'

const root = resolve(import.meta.dirname, '../..')
const temp = mkdtempSync(join(tmpdir(), 'polar-kit-'))
const selected = process.argv.slice(2)
const names = selected.length ? selected : ['checkpoint', 'perimeter', 'viaduct', 'island', 'lining', 'lining-b', 'border']
try {
  execFileSync(process.env.BLENDER_BIN || 'blender', [
    '-b', '-t', '3', '--factory-startup', '--python-exit-code', '1',
    '-P', join(import.meta.dirname, 'blender/polar_crossing.py'), '--', temp, ...names
  ], { stdio: 'inherit' })
  for (const name of names) {
    const file = 'polar-' + name + '.glb'
    await bakePolarKit(join(temp, file), join(root, 'public/models/world', file))
  }
  generateAssetHashesFile(root)
} finally {
  rmSync(temp, { recursive: true, force: true })
}
