#!/usr/bin/env node
/**
 * Chill Window 2.0 — Blender 5.3.0 Asset Foundry Orchestrator (`build-assets.mjs`)
 *
 * Usage:
 *   npm run assets:build
 *   node tools/asset-studio/build-assets.mjs --only=train
 *   node tools/asset-studio/build-assets.mjs --only=interior
 *   node tools/asset-studio/build-assets.mjs --no-opt
 */

import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { optimizeGlbFile } from './optimize-assets.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '../..')
const MODELS_DIR = resolve(ROOT, 'public/models')
const BLENDER_DIR = resolve(__dirname, 'blender')

const WAVE1_TRAIN_FILES = [
  'train/locomotive.glb',
  'train/coach-lounge.glb',
  'train/coach-cafe.glb',
  'train/coach-tail.glb'
]

const WAVE1_INTERIOR_FILES = [
  'interior/armchair.glb',
  'interior/lounge-table.glb',
  'interior/parlor-stove.glb',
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
  const materials = gltf.materials || []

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

  const nodeNames = new Set(nodes.map((n) => n.name).filter(Boolean))
  const matNames = materials.map((m) => m.name || 'unnamed')
  return {
    bytes: statSync(filepath).size,
    triangles,
    nodesCount: nodes.length,
    meshesCount: meshes.length,
    nodeNames,
    matNames
  }
}

function runBlenderScript(blenderBin, scriptName, extraArgs = []) {
  const scriptPath = resolve(BLENDER_DIR, scriptName)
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
      MODELS_DIR,
      ...extraArgs
    ],
    { stdio: 'inherit' }
  )
  if (res.status !== 0) {
    throw new Error(`${scriptName} failed with exit code ${res.status}`)
  }
}

async function main() {
  const args = process.argv.slice(2)
  const onlyArg = args.find((a) => a.startsWith('--only='))?.split('=')[1]
  const skipOpt = args.includes('--no-opt')

  const { bin: blenderBin, version } = findBlenderBin()
  console.log(`Chill Window 2.0 Asset Foundry — ${version}`)

  const producedRel = []
  if (!onlyArg || onlyArg === 'train') {
    runBlenderScript(blenderBin, 'build_train.py')
    producedRel.push(...WAVE1_TRAIN_FILES)
  }
  if (!onlyArg || onlyArg === 'interior') {
    runBlenderScript(blenderBin, 'build_interior.py')
    producedRel.push(...WAVE1_INTERIOR_FILES)
  }

  const producedPaths = producedRel.map((rel) => resolve(MODELS_DIR, rel))
  for (const fp of producedPaths) {
    if (!existsSync(fp)) {
      throw new Error(`Expected GLB not generated: ${relative(ROOT, fp)}`)
    }
  }

  if (!skipOpt) {
    console.log('\n==> Optimizing Wave 1 GLBs (dedup + prune + meshopt + WebP)...')
    await MeshoptDecoder.ready
    await MeshoptEncoder.ready
    const io = new NodeIO()
      .registerExtensions(ALL_EXTENSIONS)
      .registerDependencies({
        'meshopt.decoder': MeshoptDecoder,
        'meshopt.encoder': MeshoptEncoder
      })
    for (const fp of producedPaths) {
      const r = await optimizeGlbFile(fp, { io })
      const pct = r.beforeBytes > 0 ? (100 * (1 - r.afterBytes / r.beforeBytes)).toFixed(1) : '0.0'
      console.log(
        `  [opt] ${r.file.padEnd(32)} ${(r.beforeBytes / 1024).toFixed(1).padStart(7)} KB -> ${(r.afterBytes / 1024).toFixed(1).padStart(6)} KB (-${pct}%)`
      )
    }
  }

  console.log('\n==> Verifying Wave 1 GLB contracts & budgets...')
  let totalBytes = 0
  let totalTris = 0
  for (const rel of producedRel) {
    const fp = resolve(MODELS_DIR, rel)
    const stats = parseGlbStats(fp)
    totalBytes += stats.bytes
    totalTris += stats.triangles

    if (rel.startsWith('train/coach-')) {
      const missing = REQUIRED_COACH_NODES.filter((n) => !stats.nodeNames.has(n))
      if (missing.length > 0) {
        throw new Error(`${rel}: missing required cutaway/structural nodes: ${missing.join(', ')}`)
      }
    }
    if (rel === 'train/locomotive.glb') {
      for (const req of ['chassis', 'bogies', 'wheel_axle_0', 'pantograph']) {
        if (!stats.nodeNames.has(req)) {
          throw new Error(`${rel}: missing required locomotive node '${req}'`)
        }
      }
    }
    if (rel === 'interior/prop-gramophone.glb' && !stats.nodeNames.has('turntable')) {
      throw new Error(`${rel}: missing required animated node 'turntable'`)
    }

    console.log(
      `  [OK] ${rel.padEnd(32)} ${(stats.bytes / 1024).toFixed(1).padStart(7)} KB | ${stats.triangles.toLocaleString().padStart(7)} tris | ${stats.meshesCount.toString().padStart(2)} meshes`
    )
  }

  const totalMb = totalBytes / (1024 * 1024)
  console.log(
    `\nWave 1 total: ${producedRel.length} GLBs, ${totalTris.toLocaleString()} tris, ${totalMb.toFixed(2)} MB (budget <= 4.00 MB)`
  )
  if (totalMb > 4.0) {
    throw new Error(`Wave 1 GLB total ${totalMb.toFixed(2)} MB exceeds 4.00 MB Wave 1 budget!`)
  }
}

main().catch((err) => {
  console.error('[assets:build ERROR]', err)
  process.exit(1)
})
