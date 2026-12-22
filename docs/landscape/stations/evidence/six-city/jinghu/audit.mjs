// Run from the repository root after npm run build. Read-only inventory.
// A path missing from this inventory still needs manual review before deletion.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { computeAssetHashes, parseGeneratedAssetHashes } from '../../../../../../scripts/generate-asset-hashes.mjs'

const files = dir => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter(f => f.isFile()).map(f => join(f.parentPath, f.name).slice(dir.length + 1)).sort()
const hashes = computeAssetHashes()
assert.deepEqual(hashes, parseGeneratedAssetHashes())
for (const dir of ['stations', 'models/stations', 'textures', 'packs']) {
  const src = files('public/' + dir)
  assert.deepEqual(files('dist/' + dir), src, 'Old or missing files under dist/' + dir)
  for (const file of src) {
    const path = dir + '/' + file
    assert(readFileSync('public/' + path).equals(readFileSync('dist/' + path)), 'Stale ' + path)
  }
}
const { packs } = JSON.parse(readFileSync('dist/packs/index.json'))
const expected = ['index.json']
for (const pack of packs) {
  const manifest = JSON.parse(readFileSync('dist/packs/' + pack.path + 'manifest.json'))
  for (const key of ['id', 'hash', 'files']) assert.deepEqual(manifest[key], pack[key], pack.id)
  expected.push(pack.path + 'manifest.json', ...Object.values(pack.files).map(f => pack.path + f.file))
}
assert.deepEqual(files('dist/packs'), expected.sort())
const heroes = packs.filter(p => p.files.hero)
assert.deepEqual(files('public/stations').filter(p => p.endsWith('.glb')), heroes.map(p => p.id + '.hero.glb').sort())
for (const p of heroes) {
  const source = readFileSync('public/stations/' + p.id + '.hero.glb')
  assert(source.equals(readFileSync('dist/packs/' + p.path + p.files.hero.file)), p.id)
}
const shared = files('public/models/stations').filter(p => p.endsWith('.glb'))
const registry = readFileSync('src/core/Assets.ts', 'utf8')
for (const file of shared) {
  const url = '/models/stations/' + file
  assert(hashes[url] && registry.includes("withAssetVersion('" + url + "')"), url)
}
for (const path of [...shared.map(f => 'models/stations/' + f), ...heroes.map(p => 'stations/' + p.id + '.hero.glb')]) {
  const buf = readFileSync('public/' + path)
  const gltf = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)))
  assert(!gltf.images?.length && !gltf.textures?.length, 'Review dedicated textures for ' + path)
}
console.log({ packs: packs.length, heroes: heroes.length, shared: shared.length, hashes: Object.keys(hashes).length })
