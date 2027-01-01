#!/usr/bin/env node
/**
 * Rivers and ponds beside the line out of Boston, out to 900 m -> src/world/boston/portland/sideWater.json.
 *
 * features.py and charles.py give the water near the line. This adds the rest of the same water from the map (ODbL), so that a river
 * does not end in a field. Its level is that of the piece that it goes on from, or the measured one (USGS 3DEP, public domain).
 *
 * What the station kits draw already stays out: run `npm run scene layers` of both legs before this, without the file in the build.
 *
 * usage: node tools/station-refs/portland/sideWater.mjs WATER.geojsonl --drawn DIR    (natural=water of the map, by `osmium export`)
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pointCloud } from '../../scene/ground.mjs'
import { ROOT } from '../lib/paths.mjs'
import { HALF_M, LEGS, fromSurvey, openSquares } from './drawn.mjs'
import { Bed, hypot, median } from './deckHeights.mjs'

const AZ = (20.321733 * Math.PI) / 180, COS = Math.cos(AZ), SIN = Math.sin(AZ), SEEN_M = HALF_M * 1.45, DRAWN = 0.5, LOW = 0.1
const dir = join(ROOT, 'src/world/boston/portland'), json = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))
const [file, flag, drawnDir] = process.argv.slice(2)
if (flag !== '--drawn' || !drawnDir) { console.error('usage: node sideWater.mjs WATER.geojsonl --drawn DIR'); process.exit(1) }

let rail
const lines = {}, beds = {}, clouds = []
for (const leg of Object.keys(LEGS)) {
  const bed = (beds[leg] = new Bed()), ds = []
  for (const { place, scene, d, stack } of await openSquares(leg, drawnDir)) {
    rail ??= (await scene.world.load('/src/world/boston/portland/geometry.ts')).portlandGeometry
    const cloud = await pointCloud(place.toLatLon([0, 0]), SEEN_M), p = rail.position(leg, d)
    clouds.push({ at: [p.x, p.z], cloud, stack }); ds.push(d)
    bed.add(d - HALF_M, d + HALF_M, (e, l) => { const a = rail.position(leg, e), b = rail.position(leg, e + 1), n = Math.hypot(b.x - a.x, b.z - a.z) || 1; return cloud.read(fromSurvey([a.x + ((b.z - a.z) / n) * l, a.z - ((b.x - a.x) / n) * l])) })
  }
  lines[leg] = []
  for (let d = Math.min(...ds) - HALF_M; d <= Math.min(rail.toe, Math.max(...ds) + HALF_M); d += 10) { const p = rail.position(leg, d); lines[leg].push([d, p.x, p.z]) }
}
const near = json('northFeatures.json').filter((f) => f.water).map((f) => { const o = rail.position('north', rail.toe - f.at); return { level: f.level, ring: f.water.map(([x, z]) => [o.x + x * COS + z * SIN, o.z - x * SIN + z * COS]) } })
const known = [...near, { level: near[2].level, ring: json('charlesRiver.json') }]
const pieces = JSON.parse(execFileSync('uv', ['run', '-q', 'tools/station-refs/portland/sideWater.py', resolve(file)], { input: JSON.stringify({ lines, known: known.map((k) => k.ring) }), maxBuffer: 1 << 28 }))
const measured = (probe) => {
  const v = probe.flatMap((q) => { const c = clouds.reduce((b, s) => (hypot(s.at, q) < hypot(b.at, q) ? s : b)).cloud.read(fromSurvey(q)); return c && Number.isFinite(c.land) ? [c.land] : [] })
  return v.length ? median(v) : null
}
/** The shore tells the level where the laser gets nothing back from the water. */
const shore = (ring) => { const v = ring.flatMap((q) => { const s = clouds.reduce((b, c) => (hypot(c.at, q) < hypot(b.at, q) ? c : b)), c = s.cloud.read(fromSurvey(q)); return c && Number.isFinite(c.land) ? [c.land] : [] }).sort((a, b) => a - b); return v.length > 3 ? v[Math.floor(v.length * LOW)] : null }
const wet = (probe) => { const v = probe.flatMap((q) => clouds.map((c) => c.stack(q)).filter(Boolean).slice(0, 1).map((s) => s.some(([, kind]) => kind === 'water'))); return v.length ? v.filter(Boolean).length / v.length : null }
/** Of a body that a station kit draws in part, only the pieces that were seen dry. */
const dry = new Set(pieces.filter((p) => wet(p.probe) !== null && wet(p.probe) < DRAWN).map((p) => p.body))
const levelOf = ({ known: of, probe, ring }) => of.length ? median(of.map((i) => known[i].level)) : measured(probe) ?? shore(ring)
const out = [], left = []
for (const { body, leg, d, known: of, probe, area, ring } of pieces) {
  if (!dry.has(body) || (wet(probe) ?? (leg === 'west' && of.length ? 1 : 0)) >= DRAWN) continue
  const others = pieces.filter((p) => p.body === body).map(levelOf).filter((v) => v !== null), level = levelOf({ known: of, probe, ring }) ?? (others.length ? median(others) : null)
  if (level === null) { left.push(`${leg} d ${d}: ${area} m2, no level`); continue }
  const o = rail.position(leg, d), water = ring.map(([x, z]) => [(x - o.x) * COS - (z - o.z) * SIN, (x - o.x) * SIN + (z - o.z) * COS].map((v) => Math.round(v * 10) / 10))
  out.push({ leg, d, level: Math.round(level * 100) / 100, ...(leg === 'west' ? { overRailM: Math.round((level - beds.west.height(d)) * 100) / 100 } : {}), water })
}
out.sort((a, b) => a.leg.localeCompare(b.leg) || b.d - a.d)
writeFileSync(join(dir, 'sideWater.json'), `${JSON.stringify(out)}\n`)
for (const t of left) console.log(`  ${t}`)
console.log(out.map((w) => `${w.leg} ${w.d} level ${w.level} ${w.overRailM ?? ''} ${w.water.length}p`).join('\n'))
console.log(`${out.length} pieces, ${(readFileSync(join(dir, 'sideWater.json')).length / 1024).toFixed(0)} KB`)
process.exit(0)
