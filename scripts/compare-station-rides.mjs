// Compare matched pilot captures. Exit 1 means investigate, even for a pre-existing miss.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { join } from 'node:path'

const [dir, ...ids] = process.argv.slice(2)
if (!dir || !ids.length) throw Error('Usage: node scripts/compare-station-rides.mjs ROOT station-id [...]')
const mib = (n) => Number((n / 1048576).toFixed(2))
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))

function load(id, arm) {
  const file = (folder, name) => JSON.parse(readFileSync(join(dir, folder, id, name + '.json'), 'utf8'))
  const fixed = file('fixed-' + arm, 'fixed')
  const ride = file(arm, 'ride')
  assert.equal(fixed.st.id, id)
  assert.deepEqual(fixed.st, ride.st)
  for (const r of [ride, fixed]) {
    assert.deepEqual(r.errors, [])
    assert.equal(r.audio.muted, true)
  }
  assert.ok(fixed.ground.checked > 0 && fixed.ground.visible)
  const phases = ride.phases
  assert.deepEqual(
    phases.map((p) => p.label),
    [
      'steady-0',
      'steady-1',
      'steady-2',
      'steady-3',
      'steady-4',
      'in180',
      'in60',
      'stop',
      'dwell',
      'out60',
      'out180',
      'out300'
    ]
  )
  for (const m of phases)
    assert.ok(
      m.n > 0 &&
        m.backend === 'WebGPU' &&
        m.weather === 'clear' &&
        m.hour === 14.5 &&
        m.ground.floatingTreeCount === 0 &&
        m.ground.outOfTerrainBoundsTrees === 0
    )
  const fps = phases
    .slice(0, 5)
    .map((p) => p.fps)
    .sort((a, b) => a - b)
  const peak = (get) => Math.max(...phases.map(get))
  const summary = {
    ...fixed.ground,
    median: fps[2],
    range: [fps[0], fps[4]],
    movingMin: Math.min(...phases.slice(5).map((p) => p.fps)),
    p95: peak((p) => p.frame.p95),
    peakMs: peak((p) => p.frame.max),
    draws: peak((p) => p.draws.max),
    triangles: peak((p) => p.tris.max),
    geometries: peak((p) => p.geometries),
    textures: peak((p) => p.textures),
    heapMiB: mib(ride.heap.usedSize),
    backingMiB: mib(ride.heap.backingStorageSize)
  }
  assert.ok(
    Object.values(summary)
      .flat()
      .every((v) => v === true || Number.isFinite(v))
  )
  return { fixed, summary }
}

for (const id of ids) {
  const { fixed: a, summary: base } = load(id, 'base')
  const { fixed: b, summary: pilot } = load(id, 'pilot')
  assert.deepEqual(a.st, b.st)
  const names = ['ridge', 'street', 'fixed-300', 'fixed-180', 'fixed0', 'fixed180', 'fixed300']
  for (const r of [a, b])
    assert.deepEqual(
      r.frames.map((f) => f.name),
      names
    )
  const deltas = a.frames.map(({ cam, s, name }, i) => {
    const other = b.frames[i]
    assert.equal(s, other.s)
    assert.equal(cam.mode, other.cam.mode)
    assert.equal(cam.fov, other.cam.fov)
    if (name.startsWith('fixed')) {
      assert.equal(s, a.st.stop + Number(name.slice(5)))
      assert.equal(cam.fov, 54)
    }
    return { name, eye: distance(cam.position, other.cam.position), target: distance(cam.lookAt, other.cam.lookAt) }
  })
  const investigate = []
  if (pilot.gaps || pilot.checked !== base.checked || pilot.excluded !== base.excluded) investigate.push('ground')
  for (const key of ['triangles', 'geometries', 'textures', 'draws']) if (pilot[key] > base[key]) investigate.push(key)
  if (pilot.draws > 220) investigate.push('draw cap')
  if (pilot.movingMin < base.movingMin) investigate.push('moving minimum')
  if (pilot.p95 > 33.5 || pilot.median < 44.57) investigate.push('frame pacing')
  if (pilot.heapMiB > 89.89 || pilot.backingMiB > 257.42) investigate.push('memory')
  if (investigate.length) process.exitCode = 1
  console.log(
    JSON.stringify({ id, base, pilot, poseDifferences: deltas.filter((d) => d.eye || d.target), investigate })
  )
}
