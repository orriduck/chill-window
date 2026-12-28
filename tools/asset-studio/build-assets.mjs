#!/usr/bin/env node
/**
 * Chill Window 2.0 — Blender 5.3.0 Full Asset Foundry Orchestrator (`build-assets.mjs`)
 *
 * Usage:
 *   npm run assets:build                 # Build Wave 1 + Foliage/Trees + Wave 2 World/Stations
 *   node tools/asset-studio/build-assets.mjs --only=fleet
 *   node tools/asset-studio/build-assets.mjs --only=train
 *   node tools/asset-studio/build-assets.mjs --only=interior
 *   node tools/asset-studio/build-assets.mjs --only=world
 *   node tools/asset-studio/build-assets.mjs --only=trees
 */

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { optimizeGlbFile } from './optimize-assets.mjs'
import { buildPbrLibrary } from './build-pbr-library.mjs'
import { generateAssetHashesFile } from '../../scripts/generate-asset-hashes.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '../..')
const MODELS_DIR = resolve(ROOT, 'public/models')
const BLENDER_DIR = resolve(__dirname, 'blender')

const SLEEPERS = ['jr285', 'crh2e']
const PLAYER_FLEET = ['giruno', ...SLEEPERS, 'lyria', 'acela', 'cr220j', 'avelia', 'inoui']
const TRAIN_FILES = [
  ...['lounge', 'sleeper', 'deluxe', 'cafe'].map(saloon => `train/coach-${saloon}.glb`),
  'train/compartment-wall.glb',
  ...PLAYER_FLEET.map(id => `train/${id}-power.glb`),
  ...PLAYER_FLEET.slice(1).map(id => `train/${id}-coach.glb`)
]

const WAVE1_INTERIOR_FILES = [
  'interior/armchair.glb',
  'interior/lounge-table.glb',
  'interior/bistro-bench.glb',
  'interior/sleeper-berth.glb',
  'interior/sleeper-minicabin.glb',
  'interior/sleeper-deluxe.glb',
  'interior/table-lamp.glb',
  'interior/tea-service.glb',
  'interior/cafe-counter.glb',
  'interior/cafe-stool.glb',
  'interior/curtain-panel.glb',
  'interior/prop-gramophone.glb',
  'interior/prop-sketchbook.glb',
  'interior/prop-lantern.glb',
  'interior/prop-fern.glb',
  'interior/prop-spyglass.glb',
  'interior/prop-blanket.glb'
]

const WAVE2_WORLD_FILES = [
  'stations/station-house.glb',
  'stations/station-canopy-bay.glb',
  'stations/station-european-stone.glb',
  'stations/canopy-european-arch.glb',
  'stations/station-metro-terminal.glb',
  'stations/canopy-metro-modern.glb',
  'stations/station-eastasian-modern.glb',
  'stations/canopy-eastasian.glb',
  'stations/station-arctic-modern.glb',
  'stations/canopy-arctic-modern.glb',
  'stations/station-bench.glb',
  'stations/luggage-cart.glb',
  'stations/passenger-a.glb',
  'stations/passenger-b.glb',
  'stations/passenger-c.glb',
  'world/chalet-a.glb',
  'world/chalet-b.glb',
  'world/hokkaido-house-flat.glb',
  'world/hokkaido-house-gable.glb',
  'world/city-block-a.glb',
  'world/city-block-b.glb',
  'world/city-block-c.glb',
  'world/boathouse.glb',
  'world/lighthouse.glb',
  'world/observatory.glb',
  'world/tunnel-portal.glb',
  'world/level-crossing.glb',
  'world/boulder-crag-a.glb',
  'world/boulder-crag-b.glb',
  'world/nordic-car.glb',
  'world/marsh-reeds.glb',
  'world/cable-stayed-pylon.glb'
]

const WAVE2_TREE_FILES = [
  'trees/nordic-spruce.glb',
  'trees/scots-pine.glb',
  'trees/autumn-maple.glb',
  'trees/silver-birch.glb',
  'trees/tundra-pine.glb',
  'trees/riparian-willow.glb'
]

const REQUIRED_COACH_NODES = [
  'roof',
  'wall_left',
  'wall_right',
  'window_left',
  'window_right',
  'floor_chassis',
  'bogies',
  'end_bulkheads',
  'gangway_bellows'
]

function findBlenderBin() {
  const candidates = [
    process.env.BLENDER_BIN,
    '/opt/homebrew/bin/blender',
    '/Applications/Blender.app/Contents/MacOS/Blender',
    'blender'
  ].filter(Boolean)

  for (const bin of candidates) {
    const res = spawnSync(bin, ['--version'], { encoding: 'utf8' })
    if (res.status === 0 && res.stdout) {
      return { bin, version: res.stdout.split('\n')[0].trim() }
    }
  }
  throw new Error('Blender executable not found! Install Blender 5.x or set BLENDER_BIN.')
}

function parseGlbStats(filepath) {
  const buf = readFileSync(filepath)
  if (buf.readUInt32LE(0) !== 0x46546c67 || buf.readUInt32LE(4) !== 2) {
    throw new Error(`${filepath}: invalid glTF 2.0 binary header`)
  }
  const jsonLen = buf.readUInt32LE(12)
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'))
  const accessors = gltf.accessors || []
  const meshes = gltf.meshes || []
  const nodes = gltf.nodes || []

  let triangles = 0
  for (const mesh of meshes) {
    for (const prim of mesh.primitives || []) {
      if ((prim.mode ?? 4) !== 4) continue
      if (prim.indices !== undefined) {
        triangles += Math.floor((accessors[prim.indices]?.count ?? 0) / 3)
      } else if (prim.attributes?.POSITION !== undefined) {
        triangles += Math.floor((accessors[prim.attributes.POSITION]?.count ?? 0) / 3)
      }
    }
  }

  return {
    bytes: statSync(filepath).size,
    triangles,
    meshesCount: meshes.length,
    nodeNames: new Set(nodes.map((n) => n.name).filter(Boolean))
  }
}

function runBlenderScript(blenderBin, scriptPath, extraArgs = []) {
  console.log(`\n==> Running Blender script: ${relative(ROOT, scriptPath)}`)
  const res = spawnSync(
    blenderBin,
    [
      '--background',
      '--factory-startup',
      '--python-exit-code',
      '1',
      '--python',
      scriptPath,
      '--',
      ...extraArgs
    ],
    { stdio: 'inherit' }
  )
  if (res.status !== 0) {
    throw new Error(`${relative(ROOT, scriptPath)} failed with exit code ${res.status}`)
  }
}

async function main() {
  const args = process.argv.slice(2)
  const onlyArg = args.find((a) => a.startsWith('--only='))?.split('=')[1]
  const skipOpt = args.includes('--no-opt')

  const { bin: blenderBin, version } = findBlenderBin()
  console.log(`Chill Window 2.0 Asset Foundry — ${version}`)

  const toOptimizeRel = []
  const verifyRel = []
  const fleetFiles = new Set()

  if (!onlyArg || onlyArg === 'pbr') {
    buildPbrLibrary()
  }
  if (onlyArg === 'sleepers') {
    for (const script of ['train_fleet.py', 'build_fleet.py']) {
      runBlenderScript(blenderBin, resolve(BLENDER_DIR, script), [MODELS_DIR, '--sleepers'])
    }
    for (const id of SLEEPERS) {
      for (const file of [`train/${id}-power.glb`, `train/${id}-coach.glb`, `interior/${id}-bay.glb`]) {
        fleetFiles.add(file)
        toOptimizeRel.push(file)
        verifyRel.push(file)
      }
    }
  }
  if (!onlyArg || onlyArg === 'train') {
    runBlenderScript(blenderBin, resolve(BLENDER_DIR, 'build_train.py'), [MODELS_DIR])
    runBlenderScript(blenderBin, resolve(BLENDER_DIR, 'train_fleet.py'), [MODELS_DIR])
    toOptimizeRel.push(...TRAIN_FILES)
    verifyRel.push(...TRAIN_FILES)
  }
  if (!onlyArg || onlyArg === 'interior') {
    runBlenderScript(blenderBin, resolve(BLENDER_DIR, 'build_interior.py'), [MODELS_DIR])
    toOptimizeRel.push(...WAVE1_INTERIOR_FILES)
    verifyRel.push(...WAVE1_INTERIOR_FILES)
  }
  if (!onlyArg || onlyArg === 'fleet') {
    runBlenderScript(blenderBin, resolve(BLENDER_DIR, 'build_fleet.py'), [MODELS_DIR])
    const fleet = [
      ...SLEEPERS.map(id => `interior/${id}-bay.glb`),
      ...PLAYER_FLEET.slice(1).filter(id => !SLEEPERS.includes(id)).flatMap(id => [`interior/seat-${id}.glb`, `interior/seat-${id}-standard.glb`, `interior/cafe-${id}.glb`]),
      'interior/cr200j-wy.glb', 'interior/cr200j-we.glb', 'interior/sleeper-six.glb', 'interior/cabin-modules.glb',
      ...['quiet', 'family', 'second'].map(id => 'interior/seat-' + id + '.glb')
    ]
    for (const file of fleet) fleetFiles.add(file)
    toOptimizeRel.push(...fleet)
    verifyRel.push(...fleet)
  }
  if (!onlyArg || onlyArg === 'world') {
    runBlenderScript(blenderBin, resolve(BLENDER_DIR, 'build_world_assets.py'), [MODELS_DIR])
    toOptimizeRel.push(...WAVE2_WORLD_FILES)
    verifyRel.push(...WAVE2_WORLD_FILES)
  }
  if (!onlyArg || onlyArg === 'trees') {
    runBlenderScript(blenderBin, resolve(__dirname, 'build-foliage-textures.py'))
    const photoRes = spawnSync('uv', ['run', '--quiet', '--with', 'numpy', '--with', 'pillow', 'python', resolve(__dirname, 'build-foliage-photo.py')], {
      stdio: 'inherit'
    })
    if (photoRes.status !== 0) {
      throw new Error(`build-foliage-photo.py failed with exit code ${photoRes.status}`)
    }
    console.log('\n==> Baking 5 multi-species 2-mesh tree GLBs...')
    const treeRes = spawnSync(process.execPath, [resolve(__dirname, 'bake-trees.mjs')], {
      stdio: 'inherit'
    })
    if (treeRes.status !== 0) {
      throw new Error(`bake-trees.mjs failed with exit code ${treeRes.status}`)
    }
    verifyRel.push(...WAVE2_TREE_FILES)
  }

  for (const rel of verifyRel) {
    const fp = resolve(MODELS_DIR, rel)
    if (!existsSync(fp)) {
      throw new Error(`Expected GLB not generated: ${relative(ROOT, fp)}`)
    }
  }

  if (!skipOpt && toOptimizeRel.length > 0) {
    console.log('\n==> Optimizing Blender GLBs (dedup + prune + meshopt + WebP)...')
    await MeshoptDecoder.ready
    await MeshoptEncoder.ready
    const io = new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({
        'meshopt.decoder': MeshoptDecoder,
        'meshopt.encoder': MeshoptEncoder
      })
    for (const rel of toOptimizeRel) {
      const r = await optimizeGlbFile(resolve(MODELS_DIR, rel), { io, level: fleetFiles.has(rel) || TRAIN_FILES.includes(rel) ? 'high' : 'medium' })
      const pct = r.beforeBytes > 0 ? (100 * (1 - r.afterBytes / r.beforeBytes)).toFixed(1) : '0.0'
      console.log(
        `  [opt] ${r.file.padEnd(32)} ${(r.beforeBytes / 1024).toFixed(1).padStart(7)} KB -> ${(r.afterBytes / 1024).toFixed(1).padStart(6)} KB (-${pct}%)`
      )
    }
  }

  console.log('\n==> Verifying GLB contracts & 10 MB total budget...')
  let totalBytes = 0
  let totalTris = 0
  for (const rel of verifyRel) {
    const stats = parseGlbStats(resolve(MODELS_DIR, rel))
    totalBytes += stats.bytes
    totalTris += stats.triangles

    if (rel.startsWith('train/coach-') || rel.endsWith('-coach.glb')) {
      const missing = REQUIRED_COACH_NODES.filter((n) => !stats.nodeNames.has(n))
      if (missing.length > 0) throw new Error(`${rel}: missing nodes ${missing.join(', ')}`)
    }
    if (rel === 'world/level-crossing.glb' && !stats.nodeNames.has('gate_boom')) {
      throw new Error(`${rel}: missing animated node 'gate_boom'`)
    }
    if (
      (rel === 'stations/station-canopy-bay.glb' || rel.startsWith('stations/canopy-')) &&
      !stats.nodeNames.has('clock_node')
    ) {
      throw new Error(`${rel}: missing 'clock_node'`)
    }
    if (rel.startsWith('trees/')) {
      if (!stats.nodeNames.has('trunk') || !stats.nodeNames.has('canopy')) {
        throw new Error(`${rel}: expected 2-mesh 'trunk' + 'canopy'`)
      }
    }

    console.log(
      `  [OK] ${rel.padEnd(34)} ${(stats.bytes / 1024).toFixed(1).padStart(7)} KB | ${stats.triangles.toLocaleString().padStart(7)} tris | ${stats.meshesCount.toString().padStart(2)} meshes`
    )
  }

  const totalMb = totalBytes / (1024 * 1024)
  console.log(
    `\nAsset Foundry total: ${verifyRel.length} GLBs, ${totalTris.toLocaleString()} tris, ${totalMb.toFixed(2)} MB (budget <= 10.00 MB)`
  )
  if (totalMb > 10.0) {
    throw new Error(`Total GLB size ${totalMb.toFixed(2)} MB exceeds 10.00 MB budget!`)
  }

  const hashRes = generateAssetHashesFile(ROOT)
  console.log(
    `[asset-hashes] ${hashRes.changed ? 'Updated' : 'Up-to-date'}: src/generated/assetHashes.ts (${hashRes.count} assets hashed)`
  )
}

main().catch((err) => {
  console.error('[assets:build ERROR]', err)
  process.exit(1)
})
