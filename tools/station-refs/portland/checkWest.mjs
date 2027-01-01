#!/usr/bin/env node
/**
 * Checks the roads of the open cut, Back Bay to Allston, where baked decks, surveyed walls and mapped streets meet.
 * runLeg.mjs runs it for a line with `planCheck`. By itself: node tools/station-refs/portland/checkWest.mjs
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { loadSourceModules } from '../../../scripts/lib/ssr.mjs'

const ROOT = 'src/world/boston/portland', LEAD_M = 8_000, AZIMUTH = 20.321733 * Math.PI / 180, COS = Math.cos(AZIMUTH), SIN = Math.sin(AZIMUTH)
const ASPHALT = '#47494a', SLAB = 460, JUNCTION = 450, MEET_M = 4, CUT = [2_842, 5_200], OVER_M = 2_100, END_WITHIN_M = 120, END_DECK_M = 8, TUNNEL_FLOOR = 200, TUNNEL_ROOF = '#4d4c49', json = (...p) => JSON.parse(readFileSync(join(ROOT, ...p)))

const MAP = '.cache/portland-towns/west-0.roads.json', STREET = /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street)(_link)?$/

/** Metres from a point to a strip from `p` to `q`, `half` wide to each side. */
function toStrip([x, z], { p, q, half }) {
  if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-3) return { off: Math.max(0, Math.hypot(x - p[0], z - p[1]) - half), u: 0, edge: half - Math.hypot(x - p[0], z - p[1]) }
  const n = Math.hypot(q[0] - p[0], q[1] - p[1]), dir = [(q[0] - p[0]) / n, (q[1] - p[1]) / n], dx = x - p[0], dz = z - p[1]
  const along = dx * dir[0] + dz * dir[1], across = Math.abs(dx * dir[1] - dz * dir[0])
  return { off: Math.hypot(Math.max(0, -along, along - n), Math.max(0, across - half)), u: along / n, edge: Math.min(along, n - along, half - across) }
}

export async function planCheck() {
  const { server, modules: [{ portlandGeometry: rail }, { onCutFloor, westLand }, { portlandTowns }, { decodeRoads }] } = await loadSourceModules([
    '/src/world/boston/portland/geometry.ts', '/src/world/boston/portland/westLand.ts', '/src/world/boston/portland/towns.ts', '/src/world/stations/legRoads.ts'
  ])
  try {
    const faults = [], report = (check, text) => faults.push({ check, text })
    const beside = (d, lateral) => {
      const p = rail.position('west', d), a = rail.position('west', d - 1), b = rail.position('west', d + 1), n = Math.hypot(b.x - a.x, b.z - a.z)
      return [p.x + (b.z - a.z) / n * lateral, p.z - (b.x - a.x) / n * lateral]
    }
    const origins = new Map(json('westCorridor.json').map(t => [t.d, t.at]))
    const frame = d => {
      const at = origins.get(d), { x, z } = at ? { x: at[0], z: at[1] } : rail.position('west', d)
      return (u, v) => [x + u * COS + v * SIN, z - u * SIN + v * COS]
    }
    const rows = readdirSync(join(ROOT, 'stationPlans')).filter(f => f.startsWith('r2-pike-')).flatMap(f => {
      const plan = json('stationPlans', f), d = Number(f.match(/\d+/g).at(-1)), world = frame(d)
      return [...plan.beams, ...plan.cut ?? []].map(b => ({ d, hex: plan.colours[b[0]], h: b[8], p: world(b[1] / 1000, b[2] / 1000), q: world(b[3] / 1000, b[4] / 1000), y: b[5] / 1000, y2: b[6] / 1000, half: b[7] / 2000 }))
    })
    const slabs = rows.filter(r => r.hex === ASPHALT && r.h === SLAB), junctions = rows.filter(r => r.hex === ASPHALT && r.h === JUNCTION)

    // A wall, a coping or a fence that stands in a carriageway. Paint is thinner.
    const through = new Map()
    for (const r of rows) {
      if (slabs.includes(r) || r.half > 1.5 || r.h < 40) continue
      for (const u of [0, .25, .5, .75, 1]) {
        const at = [r.p[0] + (r.q[0] - r.p[0]) * u, r.p[1] + (r.q[1] - r.p[1]) * u], top = r.y + (r.y2 - r.y) * u + r.h / 2000
        if (slabs.some(s => { const { u: v, edge } = toStrip(at, s); return edge > 1 && top > s.y + (s.y2 - s.y) * v + SLAB / 2000 + .1 })) { through.set(r.d, [...through.get(r.d) ?? [], at]); break }
      }
    }
    for (const [d, list] of through) report('Wall through a road', `${list.length} bars of r2-pike-${d} stand in a carriageway, the first at x ${list[0][0].toFixed(0)}, z ${list[0][1].toFixed(0)}`)

    // The Pike goes on from mouth to mouth under Back Bay, and the land lies over its roof.
    const floors = rows.filter(r => r.hex === ASPHALT && r.h === TUNNEL_FLOOR), roofs = rows.filter(r => r.hex === TUNNEL_ROOF)
    for (const [name, lats] of [['inner', [-12, -19]], ['outer', [-27, -30.5]]]) {
      const at = (d, side) => beside(d, lats[0] + (lats[1] - lats[0]) * Math.max(0, Math.min(1, (d - 1_905) / 70, (2_480 - d) / 190)) * side)
      const open = Array.from({ length: 194 }, (_, i) => 1_878 + i * 5).filter(d => !floors.some(r => toStrip(at(d, 1), r).off < .1))
      if (open.length) report('Road stops in a tunnel', `the ${name} carriageway of the Pike has no road at ${open[0]} m and ${open.length - 1} more places`)
    }
    for (let d = 2_065; d < 2_835; d += 10) for (const lat of [-14, -20, -26, -32]) {
      const e = beside(d, lat), under = roofs.map(r => ({ r, s: toStrip(e, r) })).find(({ s }) => s.off < .1)
      if (under && under.r.y + (under.r.y2 - under.r.y) * under.s.u + under.r.h / 2000 > westLand(d, lat) + .05) report('Road stops in a tunnel', `the roof stands out of the land at ${d} m, ${lat} m beside the line`)
    }

    const line = portlandTowns('west')(0).line, toGame = m => m + LEAD_M
    const mapped = decodeRoads((await line.roads()), toGame), town = line.filterRoads(mapped, (past, lat) => { const [x, z] = beside(LEAD_M - past, lat); return { x, z } })
    const place = ([past, lat]) => beside(LEAD_M - past, lat)
    const near = r => LEAD_M - r.to < CUT[1] + 200 && LEAD_M - r.from > CUT[0] - 200
    const streets = town.roads.filter(near).flatMap(r => r.points.slice(1).map((p, i) => ({ p: place(r.points[i]), q: place(p), half: r.halfM })))
    const lansdowne = json('sites.json').find(s => s.pack === 'r2-lansdowne'), site = frame(lansdowne.d)
    for (const { p, w } of json('stationPlans', 'r2-lansdowne.json').roads) for (let i = 2; i < p.length; i += 2) streets.push({ p: site(p[i - 2], p[i - 1]), q: site(p[i], p[i + 1]), half: w / 2 })

    // Each ramp comes down on a street or on the landing of another ramp.
    const ramps = slabs.filter(s => Math.abs(s.y - s.y2) > .5)
    for (const s of ramps) {
      const foot = s.y2 < s.y ? s.q : s.p, n = Math.hypot(s.q[0] - s.p[0], s.q[1] - s.p[1]) || 1, side = [-(s.q[1] - s.p[1]) / n * s.half * .7, (s.q[0] - s.p[0]) / n * s.half * .7]
      const gap = Math.min(...[-1, 0, 1].flatMap(k => { const at = [foot[0] + side[0] * k, foot[1] + side[1] * k]; return [...streets, ...junctions, ...slabs.filter(t => t !== s)].map(t => toStrip(at, t).off) }))
      if (gap > MEET_M) report('Ramp without a street', `a ramp of r2-pike-${s.d} ends ${gap.toFixed(0)} m from the next street, x ${foot[0].toFixed(0)}, z ${foot[1].toFixed(0)}`)
    }
    // A bridge of the map that a baked deck replaces: its street reaches that deck.
    const kept = new Set(town.roads), same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1
    const gone = mapped.roads.filter(r => r.bridge && r.cls <= 3 && !kept.has(r)).flatMap(r => [r.points[0], r.points.at(-1)])
    for (const r of town.roads.filter(r => near(r) && !r.bridge && r.cls <= 3)) for (const end of [r.points[0], r.points.at(-1)]) {
      if (!gone.some(g => same(g, end))) continue
      const gap = Math.min(...slabs.map(s => toStrip(place(end), s).off))
      if (gap > MEET_M) report('Ramp without a street', `the street at ${(LEAD_M - end[0]).toFixed(0)} m, ${end[1]} m beside the line, stops ${gap.toFixed(0)} m before its deck`)
    }
    // A street that ends in the land while the map carries it on. It needs the download of towns.mjs --fetch.
    if (existsSync(MAP)) {
      const SURVEY = { lat: 42.3502374973, lon: -71.0559364384, m: 6371008.8 * Math.PI / 180 }
      const survey = ([lon, lat]) => { const e = (lon - SURVEY.lon) * SURVEY.m * Math.cos(SURVEY.lat * Math.PI / 180), n = (lat - SURVEY.lat) * SURVEY.m; return [n * SIN - e * COS, n * COS + e * SIN] }
      const map = JSON.parse(readFileSync(MAP)).filter(w => STREET.test(w.highway) && (w.tunnel ?? 'no') === 'no').flatMap(w => { const p = w.points.map(survey); return p.slice(1).map((q, i) => ({ p: p[i], q, half: 0 })) })
      const plans = json('sites.json').filter(s => s.leg === 'west' && s.pack).flatMap(s => json('stationPlans', `${s.pack}.json`).roads.map(({ p, w }) => { const at = frame(s.d); return Array.from({ length: p.length / 2 - 1 }, (_, i) => ({ p: at(p[2 * i], p[2 * i + 1]), q: at(p[2 * i + 2], p[2 * i + 3]), half: w / 2 })) }).flat())
      const drawn = town.roads.filter(r => LEAD_M - r.to < CUT[1] && LEAD_M - r.from > OVER_M - 100).map(r => ({ r, parts: r.points.slice(1).map((p, i) => ({ p: place(r.points[i]), q: place(p), half: r.halfM })) }))
      for (const { r, parts } of drawn) for (const [end, before] of [[0, 1], [r.points.length - 1, r.points.length - 2]]) {
        const [past, lat] = r.points[end], d = LEAD_M - past
        if (d < OVER_M || d > CUT[1] - 20 || Math.abs(lat) > END_WITHIN_M) continue
        const e = place(r.points[end]), b = place(r.points[before]), n = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1, ahead = [e[0] + (e[0] - b[0]) / n * 12, e[1] + (e[1] - b[1]) / n * 12]
        const near = list => list.some(s => toStrip(e, s).off < 2)
        if (drawn.some(o => o.r !== r && near(o.parts)) || near(plans) || [...slabs, ...junctions].some(s => toStrip(e, s).off < END_DECK_M)) continue
        if (map.some(s => toStrip(ahead, s).off < 5)) report('Street ends too early', `a street of class ${r.cls} ends at ${d.toFixed(0)} m, ${lat.toFixed(0)} m beside the line, and the map carries it on`)
      }
    }
    // Only the Pike and the railway use the floor of the cut.
    const inCut = d => d > CUT[0] + 4 && d < CUT[1]
    for (const r of town.roads.filter(r => near(r) && !r.bridge && r.cls !== 0)) {
      const on = r.points.find(([past, lat]) => inCut(LEAD_M - past) && onCutFloor(LEAD_M - past, lat, 0))
      if (on) report('Street or house in the cut', `a street of class ${r.cls} at ${(LEAD_M - on[0]).toFixed(0)} m, ${on[1]} m beside the line`)
    }
    return faults
  } finally {
    await server.close()
  }
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const faults = await planCheck()
  console.log(faults.length ? faults.map(f => `${f.check}: ${f.text}`).join('\n') : 'All pass.')
  process.exitCode = faults.length ? 1 : 0
}
