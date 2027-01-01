#!/usr/bin/env node
/**
 * Height of the Grand Junction between Allston and the Charles, from the USGS point cloud -> `rail` in northGround.json.
 *
 * ground.py takes the mean height of the rail over 225 m, so the climb over Soldiers Field Road was gone and the road lay on the track.
 * This puts the measured height back. The Turnpike and the bridges beside it stand SHIFT_M higher in the game than the land of the north
 * arm, because each has its own zero; the rail goes over from the one to the other on the river bridge. Run it after ground.py north.
 *
 * usage: node tools/station-refs/portland/railHeights.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pointCloud } from '../../scene/ground.mjs'
import { loadSourceModules } from '../../../scripts/lib/ssr.mjs'
import { ROOT } from '../lib/paths.mjs'
import { fromSurvey } from './drawn.mjs'
import { median } from './deckHeights.mjs'

/** Metres from Boston South: the measured part, where the Turnpike zero counts in full, and the height that the rail has at the switch. */
const FROM_D = 4_940, TO_D = 5_455, INTO_M = 130, AT_SWITCH_M = 3.2, SHIFT_M = 1.46, LAND_D = 4_650, HALF_M = 300, NEAR_M = 20
/** The river and the Boston University Bridge are not the rail. */
const WATER_M = 1.5, OVER_M = 7
const path = join(ROOT, 'src/world/boston/portland/northGround.json'), text = readFileSync(path, 'utf8'), data = JSON.parse(text)
const { server, modules: [{ portlandGeometry: rail }] } = await loadSourceModules(['/src/world/boston/portland/geometry.ts'])
const at = (d, l = 0) => { const a = rail.position('north', d), b = rail.position('north', d + 1), n = Math.hypot(b.x - a.x, b.z - a.z) || 1; return fromSurvey([a.x + ((b.z - a.z) / n) * l, a.z - ((b.x - a.x) / n) * l]) }
const clouds = []
for (let d = LAND_D; d <= TO_D + HALF_M; d += HALF_M) clouds.push({ d, cloud: await pointCloud(at(Math.min(d, rail.toe)), 435) })
const real = (d) => {
  const { cloud } = clouds.reduce((b, c) => (Math.abs(c.d - d) < Math.abs(b.d - d) ? c : b)), v = []
  for (let e = d - NEAR_M; e <= d + NEAR_M; e += 4) for (const l of [-2, 0, 2]) { const c = cloud.read(at(e, l)); const y = c && [c.land, c.deck].find((y) => Number.isFinite(y) && y > WATER_M && y < OVER_M); if (Number.isFinite(y)) v.push(y) }
  return v.length > 5 ? median(v) : null
}
const smooth = (u) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t) }
const rows = data.rail.flatMap((old, i) => { const d = rail.toe - i * data.step; return d < LAND_D || d > TO_D ? [] : [{ i, d, old: old / 10, y: real(d) }] })
for (const r of rows) if (r.y === null) {
  const a = rows.findLast((q) => q.d > r.d && q.y !== null), b = rows.find((q) => q.d < r.d && q.y !== null)
  r.between = a && b ? a.y + ((b.y - a.y) * (a.d - r.d)) / (a.d - b.d) : (a ?? b)?.y
}
for (const { i, d, old, y, between } of rows) {
  const want = (y ?? between) + SHIFT_M * smooth((d - LAND_D) / (FROM_D - LAND_D)), share = smooth((TO_D - d) / INTO_M)
  data.rail[i] = Math.round((AT_SWITCH_M + (want - AT_SWITCH_M) * share) * 10)
  console.log(d.toFixed(0), old, y?.toFixed(2) ?? `(${between.toFixed(2)})`, '->', data.rail[i] / 10)
}
await server.close()
writeFileSync(path, `${JSON.stringify(data)}\n`)
process.exit(0)
