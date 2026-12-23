// Run from the repository root with npx vitest run tools/station-packs/beijingSouth.test.mjs
import assert from 'node:assert/strict'
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'vitest'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { buildPacks, loadNetworkFacts, sizeReport } from './bake.mjs'
import { bakeStationGlb } from './bakeGlb.mjs'
import { unpackKitRows } from './kitRows.mjs'
import * as geometry from '../../src/world/stations/StationKitGeometry'
import { addBeijingFronts, splitBeijingRoads } from './beijingSouth.mjs'

const id = 'beijing-south'
const kit = JSON.parse(readFileSync('public/stations/beijing-south.json'))

test('only the seven mapped surface ways are replaced, retaining the shared node and the two viaducts', () => {
  const { input, remainder, roadGraph } = splitBeijingRoads(kit)
  const through = input.roads.find(r => r.id === 150538023)
  const spur = input.roads.find(r => r.id === 150538034)
  assert.deepEqual(through.pts[1], spur.pts[0])
  assert.deepEqual(spur.pts[0], [193.9, -213])
  assert.equal(kit.roads.length - remainder.roads.length, 7)
  const bridges = rows => rows.filter(row => row[1] & 1)
  assert.deepEqual(bridges(remainder.roads), bridges(kit.roads))
  assert.equal(roadGraph.edges.length, 8)
  assert.deepEqual(roadGraph.bridges, [])
  assert.deepEqual(roadGraph.crossings, [])
  const changed = structuredClone(kit)
  changed.roads.find(r => r[3] === 1939 && r[4] === -2130)[1] = 1
  assert.throws(() => splitBeijingRoads(changed), /150538034/)
})

test('courses follow placed walls and paving stops at the mapped lot boundaries', () => {
  const { input } = splitBeijingRoads(kit)
  const placer = { fx: 0, fz: 1, lx: 1, lz: 0, ground: () => ({ mid: 0, high: 0, low: 0 }) }
  const placed = kit.a.map(([height, , , , , ...flat], index) => ({
    ring: 'A', index, heightM: height / 10,
    local: Array.from({ length: flat.length / 2 }, (_, i) => flat.slice(2 * i, 2 * i + 2).map(v => v / 10))
  }))
  const walls = geometry.newAcc(), streets = geometry.newAcc()
  assert.throws(() => addBeijingFronts(input, [], placer, geometry, walls, streets), /520617056/)
  addBeijingFronts(input, placed, placer, geometry, walls, streets)
  const vertices = acc => new Set(acc.idx.map(i => acc.pos.slice(i * 3, i * 3 + 3).map(v => v.toFixed(2)).join()))
  const belts = vertices(walls), paving = vertices(streets)
  for (const { pts } of input.fronts) {
    for (const [a, l] of pts) assert.ok(belts.has([l, 3.32, a].map(v => v.toFixed(2)).join()))
  }
  for (const { pts } of input.lots) {
    for (const [a, l] of pts) {
      for (const y of [0.09, -0.16]) assert.ok(paving.has([l, y, a].map(v => v.toFixed(2)).join()))
    }
  }
})

// Compare actual shared triangle edges after Meshopt decode, including Y. Both
// sets use the same node transform, so exact integer position keys suffice.
function checkJunctions(mesh) {
  const { index, attributes: { position, _tint: tint } } = mesh.geometry
  const ribbons = new Set(), boundary = new Set()
  const key = v => [position.getX(v), position.getY(v), position.getZ(v)].join(',')
  for (let i = 0; i < index.count; i += 3) {
    const v = index.getX(i)
    if (Math.round(tint.getW(v) * 255) !== 25) continue // service roads
    const junction = tint.getZ(v) > 0.99
    const pts = [v, index.getX(i + 1), index.getX(i + 2)].map(key)
    for (let j = 0; j < 3; j++) {
      const edge = [pts[j], pts[(j + 1) % 3]].sort().join('|')
      if (!junction) ribbons.add(edge)
      else if (!boundary.delete(edge)) boundary.add(edge) // cancel internal diagonals
    }
  }
  assert.equal(boundary.size, 24)
  // A global count can hide a missing arm at one node and an extra at another.
  // Walk each decoded fill perimeter independently of the input graph.
  const attachments = []
  while (boundary.size) {
    const first = boundary.values().next().value
    const [start, next] = first.split('|')
    boundary.delete(first)
    let end = next, count = Number(ribbons.has(first)), sides = 1
    while (end !== start) {
      const edge = [...boundary].find(e => e.split('|').includes(end))
      assert.ok(edge, 'open Beijing South junction perimeter')
      boundary.delete(edge)
      count += Number(ribbons.has(edge))
      sides++
      const [a, b] = edge.split('|')
      end = a === end ? b : a
    }
    assert.equal(sides, 6)
    attachments.push(count)
  }
  assert.deepEqual(attachments, [3, 3, 3, 3])
}

test('cold and cached Beijing packs preserve all twelve attachments and the runtime kit', async () => {
  const facts = await loadNetworkFacts(process.cwd(), { withBakeModules: true })
  const dir = mkdtempSync(join(tmpdir(), 'beijing-approach-'))
  try {
    for (const suffix of ['.json', '.terrain.json']) {
      copyFileSync('public/stations/' + id + suffix, join(dir, id + suffix))
    }
    const args = { stationsDir: dir, cacheDir: join(dir, 'cache'), stations: facts.stations, tracks: facts.tracks }
    const cold = await buildPacks({ ...args, bakeScene: opts => bakeStationGlb({ ...opts, mods: facts.mods }) })
    const warm = await buildPacks({ ...args, bakeScene: () => assert.fail('cache miss') })
    assert.deepEqual(warm.files, cold.files)
    const [pack] = cold.index.packs
    const trimmed = unpackKitRows(JSON.parse(cold.files.get(pack.path + 'kit.json')))
    for (const key of ['b', 'bf', 'c', 'd', 'trees', 'rails']) assert.deepEqual(trimmed[key], kit[key])
    const glb = cold.files.get(pack.path + 'scene.glb')
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const { scene } = await loader.parseAsync(Uint8Array.from(glb).buffer, '')
    checkJunctions(scene.getObjectByName('StationKit_beijing-south_roads_near'))
    const [report] = sizeReport(cold.index, cold.files)
    assert.ok(report.packRaw <= 4 * 1024 ** 2 && report.packGzip <= 1.5 * 1024 ** 2)
    console.log(id, pack.hash, report.packRaw, 'bytes, gzip', report.packGzip)
  } finally {
    await facts.close()
    rmSync(dir, { recursive: true, force: true })
  }
}, 60_000)
