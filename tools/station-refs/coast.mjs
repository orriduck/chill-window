#!/usr/bin/env node
/**
 * Adds the sea to the water of a station kit whose map card has no coastline.
 *
 * usage: node tools/station-refs/coast.mjs KIT_ID COAST.json [--reach METRES]
 *
 * COAST.json is the Overpass answer to `way["natural"="coastline"](south,west,north,east); out geom;` for a box round the
 * station. Sea: © OpenStreetMap contributors, ODbL 1.0. A second run replaces the sea of the first one.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { coastlineWaterPolygons } from './lib/coastline.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const EARTH_M = 6371008.8
/** Origins of kits whose frame is not the one of their map card. */
const ORIGINS = { 'boston-south': [42.3502374973, -71.0559364384] }
const SIDES = 64
const STEP_DM = 8

const [id, file, , reach] = process.argv.slice(2)
if (!id || !file) throw new Error('usage: coast.mjs KIT_ID COAST.json [--reach METRES]')
const path = resolve(ROOT, `public/stations/${id}.json`), kit = JSON.parse(readFileSync(path, 'utf8')), reachM = Number(reach ?? 2_100)
const [lat0, lon0] = ORIGINS[id] ?? JSON.parse(readFileSync(resolve(ROOT, `docs/landscape/stations/osm/${id}.json`), 'utf8')).frame.origin
const k = (Math.PI / 180) * EARTH_M, b = (kit.travelBearingDeg * Math.PI) / 180
const feats = JSON.parse(readFileSync(file, 'utf8')).elements.filter((e) => e.geometry?.length > 1)
  .map((e) => ({ id: `way/${e.id}`, kind: 'line', tags: e.tags, lines: [e.geometry.map(({ lat, lon }) => [(lon - lon0) * k * Math.cos((lat0 * Math.PI) / 180), (lat - lat0) * k])] }))

/** The part of a ring within `reachM` of the stop. */
function clip(ring) {
  for (let i = 0; i < SIDES && ring.length; i++) {
    const t = ((i + 0.5) / SIDES) * 2 * Math.PI, [nx, ny] = [Math.cos(t), Math.sin(t)], far = reachM * Math.cos(Math.PI / SIDES), over = ([x, y]) => x * nx + y * ny - far
    ring = ring.flatMap((p, j) => {
      const q = ring[(j + 1) % ring.length], [u, v] = [over(p), over(q)], cut = u * v < 0 ? [[p[0] + ((q[0] - p[0]) * u) / (u - v), p[1] + ((q[1] - p[1]) * u) / (u - v)]] : []
      return u <= 0 ? [p, ...cut] : cut
    })
  }
  return ring
}
const toKit = (ring) => ring.map(([e, n]) => [Math.round((n * Math.cos(b) + e * Math.sin(b)) * 10), Math.round((n * Math.sin(b) - e * Math.cos(b)) * 10)])
  .filter((p, i, all) => i === 0 || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > STEP_DM).flat()
const sea = coastlineWaterPolygons(feats, reachM + 100).map((p) => p.rings.map((r) => toKit(clip(r))).filter((r) => r.length >= 6)).filter((r) => r.length)
kit.water = [...kit.water.slice(0, kit.water.length - (kit.seas ?? 0)), ...sea]
kit.seas = sea.length
writeFileSync(path, JSON.stringify(kit) + '\n')
console.log(`${id}: ${sea.length} areas of sea, ${sea.flat().reduce((t, r) => t + r.length / 2, 0)} points`)
