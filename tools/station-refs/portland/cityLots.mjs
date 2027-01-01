/** The ground and the large buildings beside the lines out of Boston, from OSM -> src/world/boston/portland/cityLots.json and cityHouses.json.
 *
 *   node tools/station-refs/portland/cityLots.mjs <areas.geojsonl> <buildings.geojsonl>
 *
 * areas: `osmium tags-filter massachusetts.osm.pbf a/amenity=parking a/leisure a/landuse a/natural a/place=square a/highway w/highway=service n/natural=tree`
 * buildings: `osmium tags-filter massachusetts.osm.pbf a/building a/building:part`, both in the box of cityGround.py and exported with `osmium export -a type,id`.
 * This part gives the streets and decks as the game draws them. cityHouses.py cuts the buildings, and then cityLots.py the ground between them.
 * sideRails.mjs runs before it: the land between its tracks is stones.
 * Run towns.mjs after it: it leaves out the boxes of these buildings.
 */
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { loadSourceModules } from '../../../scripts/lib/ssr.mjs'

const ROOT = 'src/world/boston/portland', LEAD_M = 8_000, AZIMUTH = 20.321733 * Math.PI / 180, COS = Math.cos(AZIMUTH), SIN = Math.sin(AZIMUTH)
/** Metres from Boston South on each line, between which the land gets its areas, and where the line lies under the city. */
const LEGS = { west: [1_800, 5_615], north: [-1_500, 5_615] }, COVER = [1_875, 2_846], CUT = [2_842, 5_200]
const json = (...p) => JSON.parse(readFileSync(join(ROOT, ...p)))
const { server, modules: [{ portlandGeometry: rail }, { onCutFloor }, { portlandTowns }, { decodeRoads }, { pikeRampWorldQuads }] } = await loadSourceModules([
  'geometry', 'westLand', 'towns'].map(f => `/${ROOT}/${f}.ts`).concat('/src/world/stations/legRoads.ts', `/${ROOT}/pikeRamps.ts`))
const out = { streets: [], solid: [], rails: [], legs: {} }
for (const [leg, [from, to]] of Object.entries(LEGS)) {
  const beside = (d, lateral) => {
    const p = rail.position(leg, d), a = rail.position(leg, d - 1), b = rail.position(leg, d + 1), n = Math.hypot(b.x - a.x, b.z - a.z)
    return [p.x + (b.z - a.z) / n * lateral, p.z - (b.x - a.x) / n * lateral]
  }
  const line = portlandTowns(leg)(0).line, place = ([past, lat]) => beside(LEAD_M - past, lat), near = (a, b) => LEAD_M - b < to + 400 && LEAD_M - a > from - 400
  const mapped = decodeRoads(await line.roads(), m => m + LEAD_M), town = line.filterRoads?.(mapped, (past, lat) => { const [x, z] = beside(LEAD_M - past, lat); return { x, z } }) ?? mapped
  for (const r of town.roads) if (near(r.from, r.to)) out.streets.push({ leg, cls: r.cls, half: r.halfM, bridge: Boolean(r.bridge), p: r.points.map(place) })
  await line.loadCrossings?.()
  for (const c of line.registeredCrossings?.() ?? []) if (near(c.from, c.to) && c.kind !== 'water') out.streets.push({ leg, cls: c.cls, half: c.halfM, bridge: true, p: c.points.map(p => place([p.past, p.lat])) })
  const line0 = []
  for (let d = from - 400; d <= to; d += 10) line0.push([d, ...beside(d, 0)])
  out.legs[leg] = { from, to, line: line0 }
  out.rails.push(...(leg === 'west' ? [line0.filter(([d]) => d >= COVER[1])] : [line0]).map(l => l.map(([, x, z]) => [x, z])))
  if (leg === 'west') for (let d = CUT[0]; d < CUT[1]; d += 6) {
    const on = Array.from({ length: 180 }, (_, i) => i - 90).filter(l => onCutFloor(d + 3, l, 0))
    if (on.length) out.solid.push([beside(d, on[0] - 1.5), beside(d, on.at(-1) + 1.5), beside(d + 6, on.at(-1) + 1.5), beside(d + 6, on[0] - 1.5)])
  }
}
for (const { poly } of pikeRampWorldQuads()) out.solid.push([0, 2, 4, 6].map(i => [poly[i], poly[i + 1]]))
const origins = new Map(json('westCorridor.json').map(t => [t.d, t.at]))
for (const f of readdirSync(join(ROOT, 'stationPlans')).filter(f => f.startsWith('r2-pike-'))) {
  const plan = json('stationPlans', f), d = Number(f.match(/\d+/g).at(-1)), at = origins.get(d), { x, z } = at ? { x: at[0], z: at[1] } : rail.position('west', d)
  const world = (u, v) => [x + (u * COS + v * SIN) / 1000, z + (v * COS - u * SIN) / 1000]
  for (const [, ax, az, bx, bz, , , w, h] of [...plan.beams, ...plan.cut ?? []]) if (h === 460 || h === 450) {
    const n = Math.hypot(bx - ax, bz - az) || 1, ox = (az - bz) / n * w / 2, oz = (bx - ax) / n * w / 2
    out.solid.push([world(ax + ox, az + oz), world(bx + ox, bz + oz), world(bx - ox, bz - oz), world(ax - ox, az - oz)])
  }
}
await server.close()
console.log(out.streets.length, 'streets', out.solid.length, 'solid', JSON.stringify(out.legs, (k, v) => k === 'line' ? v.length : v))
for (const [script, file] of [['cityHouses', 3], ['cityLots', 2]]) process.stdout.write(execFileSync('uv', ['run', '-q', `tools/station-refs/portland/${script}.py`, resolve(process.argv[file])], { input: JSON.stringify(out), maxBuffer: 1 << 28 }))
