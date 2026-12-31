#!/usr/bin/env node
/**
 * Checks the roads of the open cut, Back Bay to Allston, where baked decks, surveyed walls and mapped streets meet.
 * runLeg.mjs runs it for a line with `planCheck`. By itself: node tools/station-refs/portland/checkWest.mjs
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { loadSourceModules } from '../../../scripts/lib/ssr.mjs'

const ROOT = 'src/world/boston/portland', LEAD_M = 8_000, AZIMUTH = 20.321733 * Math.PI / 180, COS = Math.cos(AZIMUTH), SIN = Math.sin(AZIMUTH)
const ASPHALT = '#47494a', SLAB = 460, MEET_M = 4, CUT = [2_842, 5_200], json = (...p) => JSON.parse(readFileSync(join(ROOT, ...p)))

/** Metres from a point to a strip from `p` to `q`, `half` wide to each side. */
function toStrip([x, z], { p, q, half }) {
  const n = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, dir = [(q[0] - p[0]) / n, (q[1] - p[1]) / n], dx = x - p[0], dz = z - p[1]
  const along = dx * dir[0] + dz * dir[1], across = Math.abs(dx * dir[1] - dz * dir[0])
  return { off: Math.hypot(Math.max(0, -along, along - n), Math.max(0, across - half)), u: along / n, edge: Math.min(along, n - along, half - across) }
}

export async function planCheck() {
  const { server, modules: [{ portlandGeometry: rail }, { onCutFloor }, { portlandTowns }, { decodeRoads }] } = await loadSourceModules([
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
    const slabs = rows.filter(r => r.hex === ASPHALT && r.h === SLAB)

    // A wall, a coping or a fence that stands in a carriageway.
    const through = new Map()
    for (const r of rows) {
      if (slabs.includes(r) || r.half > 1.5) continue
      for (const u of [0, .25, .5, .75, 1]) {
        const at = [r.p[0] + (r.q[0] - r.p[0]) * u, r.p[1] + (r.q[1] - r.p[1]) * u], top = r.y + (r.y2 - r.y) * u + r.h / 2000
        if (slabs.some(s => { const { u: v, edge } = toStrip(at, s); return edge > 1 && top > s.y + (s.y2 - s.y) * v + SLAB / 2000 + .1 })) { through.set(r.d, [...through.get(r.d) ?? [], at]); break }
      }
    }
    for (const [d, list] of through) report('Wall through a road', `${list.length} bars of r2-pike-${d} stand in a carriageway, the first at x ${list[0][0].toFixed(0)}, z ${list[0][1].toFixed(0)}`)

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
      const foot = s.y2 < s.y ? s.q : s.p, gap = Math.min(...streets.map(t => toStrip(foot, t).off), ...slabs.filter(t => t !== s).map(t => toStrip(foot, t).off))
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
