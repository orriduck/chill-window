// Faults of the side tracks that the player can see from the train, against the known ones in trackKnown.json.
// A row there is [fault, metres along, metres left of the stop]. The list must not grow: fix the track, or its data.
//   node tools/station-packs/trackCheck.mjs          print the faults of all stations
//   node tools/station-packs/trackCheck.mjs --write  write the list anew
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const FILE = new URL('./trackKnown.json', import.meta.url)
/** Farther from the line the train, the banks and the houses hide a track, or it is smaller than its fault. */
const SEEN_M = 60
const SEEN_ALONG_M = 5_000
/** Faults nearer than this are one place. */
const PLACE_M = 25
const STEP_M = 0.12
const BURIED_M = 0.42
const IN_AIR_M = 1.5

/** Places as [fault, along, left]. */
export function trackFaults({ geomMod, netMod, auditMod }, kit, placer, ex) {
  const graph = { runs: [], buffers: [], stats: null }
  for (const _ of geomMod.buildRails(kit, placer, ex, geomMod.newAcc(), kit.railM ?? 2_000, undefined, graph)) void _
  const beside = new Map()
  for (const { pts } of graph.runs) for (const p of pts) beside.set(`${p.x},${p.z}`, Math.abs(p.gl))
  const { tracks } = geomMod.kitTracks(graph, placer, ex)
  const seen = (n) => (beside.get(`${n.x},${n.z}`) ?? Infinity) < SEEN_M && Math.hypot(n.x, n.z) < SEEN_ALONG_M
  const shown = tracks.filter((t) => t.fixed || t.nodes.some(seen))
  const report = auditMod.auditTrackNetwork(new netMod.TrackNetwork(shown), 1, seen), out = []
  const add = (fault, x, z) => {
    const a = Math.round(x * placer.fx + z * placer.fz), l = Math.round(x * placer.lx + z * placer.lz)
    if (!out.some(([f, a1, l1]) => f === fault && Math.hypot(a - a1, l - l1) < PLACE_M)) out.push([fault, a, l])
  }
  const near = (x, z) => Math.abs(placer.track(x, z)[1]) < SEEN_M && Math.hypot(x, z) < SEEN_ALONG_M
  for (const [x, z] of report.crossedSleepers) if (near(x, z)) add('crossed sleepers', x, z)
  for (const [x, z, h] of report.steps) if (h > STEP_M) add('step', x, z)
  for (const [x, z] of report.holes) add('hole', x, z)
  for (const [x, z] of report.bedOverRail) add('bed over sleepers', x, z)
  for (const { pts, ends } of graph.runs) {
    for (const p of pts) if (!p.rise && seen(p) && placer.ground(p.x, p.z).high - p.y > BURIED_M && placer.deckY?.(p.ga, p.gl) === undefined) add('in the ground', p.x, p.z)
    for (const side of [0, 1]) {
      const p = pts[side ? pts.length - 1 : 0]
      if (ends[side] === 'dead-end' && seen(p) && p.y - placer.ground(p.x, p.z).high > IN_AIR_M && placer.deckY?.(p.ga, p.gl) === undefined) add('end in the air', p.x, p.z)
    }
  }
  return out
}

const known = () => JSON.parse(readFileSync(FILE, 'utf8'))

export function newTrackFaults(id, faults, list = known()) {
  return faults.filter(([f, a, l]) => !(list[id] ?? []).some(([f1, a1, l1]) => f === f1 && Math.hypot(a - a1, l - l1) < 2 * PLACE_M)).map(([f, a, l]) => `  ${f} at ${a} m along, ${l} m left of the stop`)
}

/** Throws on a fault that is not in the list. With `TRACK_FAULTS_DIR` it writes the faults there. */
export function checkTracks(mods, id, kit, placer, ex) {
  const faults = trackFaults(mods, kit, placer, ex)
  if (process.env.TRACK_FAULTS_DIR) return writeFileSync(join(process.env.TRACK_FAULTS_DIR, `${id}.json`), JSON.stringify(faults))
  const added = newTrackFaults(id, faults)
  if (added.length) throw new Error(`${id}: new track faults:\n${added.join('\n')}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const write = process.argv.includes('--write'), dir = mkdtempSync(join(tmpdir(), 'track-faults-'))
  execFileSync('node', ['tools/station-packs/bake.mjs', '--jobs', '6', '--out', join(dir, 'packs')], { stdio: 'inherit', env: { ...process.env, TRACK_FAULTS_DIR: dir, CHILL_PACK_CACHE_DIR: join(dir, 'cache') } })
  const rows = []
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const id = file.slice(0, -5), faults = JSON.parse(readFileSync(join(dir, file), 'utf8')), count = {}
    for (const [f] of faults) count[f] = (count[f] ?? 0) + 1
    if (!faults.length) continue
    console.log(id, JSON.stringify(count))
    rows.push(`  ${JSON.stringify(id)}: ${JSON.stringify(faults)}`)
    if (!write) for (const line of newTrackFaults(id, faults)) console.log('new' + line)
  }
  if (write) writeFileSync(FILE, `{\n${rows.join(',\n')}\n}\n`)
  rmSync(dir, { recursive: true })
}
