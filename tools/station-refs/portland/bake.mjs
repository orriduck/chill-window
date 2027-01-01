#!/usr/bin/env node
/**
 * Writes the layout of each station between Boston and Portland: src/world/boston/portland/stationPlans/<pack>.json.
 *
 *   node tools/station-refs/portland/bake.mjs --fetch     # reads OpenStreetMap again into .cache/portland-stations/
 *   node tools/station-refs/portland/bake.mjs             # bakes from that cache
 *   node tools/station-refs/portland/bake.mjs --only r2-framingham
 *
 * A layout has map outlines (© OpenStreetMap contributors, ODbL 1.0) and the hand-made entry of specs.json.
 * stationPlan.ts builds the station from it with the shared parts of stationParts.ts.
 * Frame: metres from the track point of the site, x = west, z = north.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { limitApproachGrades } from './approachGrades.mjs'

const ROOT = resolve(import.meta.dirname, '../../..')
const CACHE = join(ROOT, '.cache/portland-stations', process.argv.includes('--local') ? process.argv[process.argv.indexOf('--only') + 1] + '.json' : 'osm.json')
const OUT = join(ROOT, 'src/world/boston/portland/stationPlans')
const RADIUS_M = 320
const sites = JSON.parse(readFileSync(join(ROOT, 'src/world/boston/portland/sites.json'))).filter(s => s.groundFit !== undefined)
const specs = JSON.parse(readFileSync(join(import.meta.dirname, 'specs.json')))
const args = process.argv.slice(2)
const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null

async function fetchOsm() {
  const kinds = ['way[building]', 'relation[building]', 'way[railway]', 'way[highway]', 'way[amenity=parking]', 'way[natural=water]', 'way[barrier]']
  const query = `[out:json][timeout:50];(${sites.map(s =>
    kinds.map(k => `${k.replace('[', `(around:${RADIUS_M},${s.trackLat},${s.trackLon})[`)};`).join('')).join('')});out geom;`
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST', body: new URLSearchParams({ data: query }), headers: { 'User-Agent': 'station-layout-bake/1.0' }
  })
  if (!res.ok) throw new Error(`Overpass answered ${res.status}`)
  mkdirSync(join(CACHE, '..'), { recursive: true })
  writeFileSync(CACHE, await res.text())
}

const area = p => p.reduce((a, [x, z], i) => { const [u, v] = p[(i + 1) % p.length]; return a + x * v - u * z }, 0) / 2
const flat = p => p.flatMap(([x, z]) => [Math.round(x * 10) / 10, Math.round(z * 10) / 10])
const closed = p => p.length > 3 && p[0][0] === p.at(-1)[0] && p[0][1] === p.at(-1)[1]
const key = ([x, z]) => `${x.toFixed(2)},${z.toFixed(2)}`

/** Kind and wall height. Map values win; else an estimate from use and size. */
function building(tags, sizeM2, id, city) {
  const b = tags.building
  const levels = Number.parseFloat(tags['building:levels'])
  const tagged = Number.parseFloat(tags.height) || (levels > 0 ? levels * 3.2 : 0)
  let kind = 'house'
  if (b === 'roof' || b === 'carport') kind = 'roof'
  else if (/garage|shed|hut/.test(b) || (b === 'yes' && sizeM2 < 45)) kind = 'shed'
  else if (/church|chapel/.test(b)) kind = 'church'
  else if (/industrial|warehouse|hangar/.test(b)) kind = 'plant'
  else if (b === 'parking' || tags.parking === 'multi-storey') kind = 'garage'
  else if (/office|hospital|university/.test(b)) kind = 'office'
  else if (/apartments|dormitory|hotel/.test(b) || (tags['addr:unit'] ?? '').includes(';')) kind = 'flats'
  else if (/retail|commercial|supermarket|school|civic|public|fire_station|train_station|transportation/.test(b) || tags.shop || tags.amenity) kind = 'shop'
  else if (sizeM2 > 1500) kind = 'plant'
  else if (sizeM2 > 330) kind = tags['addr:housenumber'] ? 'shop' : 'works'
  // A low yard building between city blocks has a flat roof. It is no cottage.
  const flat = city && b === 'yes' && kind === 'house'
  if (flat) kind = 'shop'
  const h = tagged || { house: 5.6, roof: 3.4, shed: 2.6, church: 7.5, plant: 7, office: 13, flats: 9.6, garage: 10, works: [4.4, 5.6, 7.6][id % 3], shop: [4.2, 7.2, 9.9][id % 3] }[kind]
  return { kind, h: Math.min(60, Math.round(h * 10) / 10), ...(flat ? { roof: 'flat' } : {}) }
}

const ROAD_W = { motorway: 11, trunk: 9, primary: 9, secondary: 8.5, tertiary: 8, residential: 7, unclassified: 6.5, busway: 7, service: 4.5 }

// At Portland the enclosed approach is tagged layer=-1 under the roof. NNEPRA's
// platform figures 1 and 2 show the path above ground and an open entrance slab.
// Only this mapped walk is included. Keep other below-grade ways out of the plan.
function coveredWalk(plan, row, { widthM, heightM, openEndM }) {
  plan.paths.push(flat(row))
  // The last stretch is an open slab up to the platform fence.
  const length = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1])
  const run = row.slice(1).map((b, i) => length(row[i], b))
  const unit = run.map((m, i) => row[i + 1].map((x, k) => (x - row[i][k]) / m))
  let remaining = run.reduce((sum, m) => sum + m, 0) - openEndM
  // The two bays at a bend share one mitre, including at the turn outside the depot.
  function edge([x, z], [dx, dz], [ex, ez] = [dx, dz]) {
    const w = widthM / (2 * (1 + dx * ex + dz * ez))
    return [-1, 1].map(side => [x - side * (dz + ez) * w, z + side * (dx + ex) * w])
  }
  let a = edge(row[0], unit[0])
  for (let i = 0; i < run.length && remaining > 0; i++) {
    const m = Math.min(run[i], remaining), bays = Math.ceil(m / 6)
    for (let k = 1; k <= bays; k++) {
      const at = row[i].map((x, j) => x + unit[i][j] * m * k / bays)
      const b = edge(at, unit[i], k === bays && m === run[i] ? unit[i + 1] : undefined)
      plan.buildings.push({ p: flat([a[0], b[0], b[1], a[1]]), kind: 'roof', walk: true, h: heightM, color: '#d8dcd9' })
      a = b
    }
    remaining -= m
  }
}

function bake(site, elements) {
  const lat0 = site.trackLat, lon0 = site.trackLon, kx = 111195 * Math.cos(lat0 * Math.PI / 180)
  const local = g => g.filter(Boolean).map(p => [-(p.lon - lon0) * kx, (p.lat - lat0) * 111195])
  const spec = specs[site.pack] ?? {}
  const plan = { source: 'OpenStreetMap contributors, ODbL 1.0', buildings: [], roads: [], paths: [], parking: [], water: [], tracks: [], platforms: [], fences: [], high: spec.high ?? false, ...(spec.singleTrack ? { singleTrack: true } : {}), parts: spec.parts ?? [], ...(spec.platforms ? { decks: spec.platforms } : {}), ...(spec.hall ? { hall: spec.hall } : {}), ...(spec.estimated ? { estimated: true } : {}) }
  const roads = []
  for (const e of elements) {
    const t = e.tags ?? {}
    const outer = e.type === 'relation' ? (e.members ?? []).filter(m => m.role === 'outer' && m.geometry).sort((a, b) => b.geometry.length - a.geometry.length)[0]?.geometry : e.geometry
    if (!outer) continue
    const p = local(outer)
    if (spec.keep && (t.building || t.railway === 'platform') && !spec.keep.includes(e.id)) continue
    if (!p.some(([x, z]) => Math.hypot(x, z) < RADIUS_M)) continue
    if (t.building) {
      if (!closed(p) || spec.drop?.includes(e.id) || /underground/.test(t.location ?? '')) continue
      const ring = p.slice(0, -1), size = Math.abs(area(ring))
      if (size < 8) continue
      const own = spec.buildings?.[e.id]
      plan.buildings.push({ p: flat(ring), ...building(t, size, e.id, spec.city), ...(t['building:material'] === 'brick' ? { wall: 'brick' } : {}), ...own })
    } else if (t.railway === 'platform') plan.platforms.push({ p: flat(closed(p) ? p.slice(0, -1) : p), ...(closed(p) ? {} : { line: true }) })
    else if (t.railway === 'rail') plan.tracks.push(flat(p))
    else if (t.amenity === 'parking' && closed(p) && !/underground|multi-storey/.test(t.parking ?? '')) plan.parking.push(flat(p.slice(0, -1)))
    else if (t.natural === 'water' && closed(p)) plan.water.push(flat(p.slice(0, -1)))
    else if (/^(fence|wall|retaining_wall)$/.test(t.barrier ?? '')) {
      // These chain-link screens follow the bridge parapets in the Pike
      // tiles. A second fence at station grade cuts through all eight lanes.
      if (site.pack === 'r2-lansdowne' && (e.id === 822646982 || e.id === 835177515)) continue
      plan.fences.push(flat(p))
    }
    else if (t.highway) {
      if (spec.coveredWalk?.way === e.id && t.highway === 'footway' && t.covered === 'yes' && !t.tunnel) {
        // The covered way now runs to the depot door. Its platform branch
        // starts at a shared node. Older extracts still have a single way.
        const branch = elements.find(w => w.id === spec.coveredWalk.branch)
        if (branch) {
          const junction = e.nodes.indexOf(branch.nodes[0])
          if (junction < 1) throw Error('Disconnected Portland platform walk')
          plan.paths.push(flat(p.slice(0, junction + 1)))
          coveredWalk(plan, [...p.slice(junction).reverse(), ...local(branch.geometry).slice(1)], spec.coveredWalk)
        } else coveredWalk(plan, p, spec.coveredWalk)
        continue
      }
      // The Framingham cut carries both directions of the Pike in the same grade-separated model.
      if (site.pack === 'r2-lansdowne' && t.ref === 'I 90' && t.highway === 'motorway') continue
      if (t.tunnel || Number(t.layer) < 0 || t.highway === 'construction' || t.indoor === 'yes') continue
      const kind = t.highway.replace('_link', '')
      const ramp = spec.rampWidthM && t.highway === 'motorway_link' && t.lanes === '1'
      if (ROAD_W[kind]) roads.push({ p, crossing: e.id === spec.gradeCrossing, w: ramp ? spec.rampWidthM : t.service === 'parking_aisle' ? 5.5 : ROAD_W[kind], bridge: Boolean(t.bridge), span: t.bridge && spec.spans?.[e.id], kind })
      else if (/footway|path|cycleway|pedestrian/.test(kind) && !t.bridge) plan.paths.push(flat(p))
    }
  }
  // A road on a bridge comes down at 8 % on the roads that join it.
  const up = new Map()
  for (const r of roads) if (r.bridge) for (const q of r.p) up.set(key(q), 6.8)
  for (let pass = 0; pass < 12; pass++) for (const r of roads) for (const dir of [1, -1]) {
    const row = dir > 0 ? r.p : r.p.toReversed()
    for (let i = 1; i < row.length; i++) {
      const h = (up.get(key(row[i - 1])) ?? 0) - 0.08 * Math.hypot(row[i][0] - row[i - 1][0], row[i][1] - row[i - 1][1])
      if (h > (up.get(key(row[i])) ?? 0)) up.set(key(row[i]), h)
    }
  }
  for (const r of roads) {
    const h = r.p.map(q => Math.round((up.get(key(q)) ?? 0) * 10) / 10)
    plan.roads.push({ p: flat(r.p), w: r.w, ...(r.crossing ? { crossing: true } : {}), ...(/primary|secondary|tertiary|trunk|motorway/.test(r.kind) ? { main: true } : {}), ...(h.some(Boolean) ? { h } : {}), ...(r.bridge ? { bridge: true } : {}), ...(r.span ? { span: r.span } : {}) })
  }
  if (site.pack === 'r2-portland-transportation-center') limitApproachGrades(plan.roads)
  // The streets and buildings round Back Bay come from towns.mjs and cityLots.mjs.
  if (site.pack === 'r2-back-bay-7') Object.assign(plan, { buildings: [], roads: [], paths: [] })
  return plan
}

if (args.includes('--fetch') || !existsSync(CACHE)) await fetchOsm()
const { elements } = JSON.parse(readFileSync(CACHE))
mkdirSync(OUT, { recursive: true })
let raw = 0, zip = 0
for (const site of sites) {
  if (!site.groundFit || (only && !only.includes(site.pack))) continue
  const text = JSON.stringify(bake(site, elements))
  writeFileSync(join(OUT, `${site.pack}.json`), `${text}\n`)
  raw += text.length
  zip += gzipSync(text).length
}
console.log(`[portland] ${(raw / 1024).toFixed(0)} KB raw, ${(zip / 1024).toFixed(0)} KB gzip`)
