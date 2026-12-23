import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { lineLengthInsideCircle, makeFrame, round, simplifyIndices } from './geo.mjs'
import { CORRIDOR_LINE_M, lineIndex, lineWithin } from './corridor.mjs'
import { RADIUS_M, overpass } from './osm.mjs'

/** Yard tracks lie 4-5 m apart: the 2 m tolerance of roads would push neighbours together. */
export const YARD_RAIL_TOLERANCE_M = 0.3
/** Past the city disk only the tracks beside the real line are kept: the train passes them, the city hides the rest. */
export const LINE_RAIL_HALF_M = 120
const LINE_QUERY_STEP_M = 250
const KINDS = new Set(['rail', 'narrow_gauge'])

/**
 * Open-air tracks of the city disk, and of the band along the real line past it, in the station frame. Nodes shared by two ways (switches, diamonds) are kept
 * through the simplification, so the ways still meet.
 */
export function yardRails(elements, frame, beside = () => false) {
  const ways = elements.filter((e) => e.type === 'way' && KINDS.has(e.tags?.railway) && e.tags.tunnel !== 'yes' && e.geometry?.length > 1)
  const key = (g) => `${g.lat},${g.lon}`
  const uses = new Map()
  for (const w of ways) for (const g of w.geometry) uses.set(key(g), (uses.get(key(g)) ?? 0) + 1)
  const rails = []
  for (const w of ways) {
    const en = w.geometry.map((g) => frame.toEN(g.lat, g.lon))
    if (lineLengthInsideCircle(en, RADIUS_M) <= 0 && !en.some((p) => beside(...frame.enToTrack(...p)))) continue
    const keep = new Set()
    let from = 0
    for (let i = 1; i < en.length; i++) {
      if (i < en.length - 1 && uses.get(key(w.geometry[i])) < 2) continue
      for (const k of simplifyIndices(en.slice(from, i + 1), YARD_RAIL_TOLERANCE_M)) keep.add(from + k)
      from = i
    }
    const t = w.tags
    const local = [...keep].sort((a, b) => a - b).map((i) => frame.enToTrack(...en[i]).map((v) => round(v, 1)))
    rails.push({ id: `way/${w.id}`, kind: t.railway, service: t.service, usage: t.usage, gauge: t.gauge, electrified: t.electrified, bridge: t.bridge, layer: t.layer, local })
  }
  return rails.sort((a, b) => Number(a.id.slice(4)) - Number(b.id.slice(4)))
}

/** Real line of both legs past the city disk (osm/<id>.line.json), or none when the station has no traced line. */
function realLine(id, osmDir) {
  const path = join(osmDir, `${id}.line.json`)
  if (!existsSync(path)) return []
  const real = JSON.parse(readFileSync(path, 'utf8'))
  return ['inbound', 'outbound'].map((leg) => lineWithin(real[leg].line, CORRIDOR_LINE_M))
}

function lineQuery(lines, frame) {
  const b = (frame.travelBearingDeg * Math.PI) / 180
  return lines
    .map((line) => {
      const pts = []
      let run = LINE_QUERY_STEP_M
      line.forEach(([a, l], i) => {
        if (i) run += Math.hypot(a - line[i - 1][0], l - line[i - 1][1])
        if (run < LINE_QUERY_STEP_M && i < line.length - 1) return
        run = 0
        pts.push(frame.fromEN(a * Math.sin(b) - l * Math.cos(b), a * Math.cos(b) + l * Math.sin(b)).map((v) => v.toFixed(5)).join(','))
      })
      return `way["railway"~"^(rail|narrow_gauge)$"](around:${LINE_RAIL_HALF_M},${pts.join(',')});`
    })
    .join('')
}

/** Refresh only the tracks of an existing station card. Its frame, buildings and streets stay as they are. */
export async function writeYardRails(st, osmDir) {
  const path = join(osmDir, `${st.id}.json`)
  const card = JSON.parse(readFileSync(path, 'utf8'))
  const [lat, lon] = card.frame.origin
  const frame = makeFrame(lat, lon, card.frame.travelBearingDeg)
  const lines = realLine(st.id, osmDir)
  const dist = lineIndex(lines, LINE_RAIL_HALF_M)
  const res = await overpass(`[out:json][timeout:90];(way["railway"~"^(rail|narrow_gauge)$"](around:${RADIUS_M},${lat},${lon});${lineQuery(lines, frame)});out tags geom;`, st.country)
  const before = card.rails.length
  card.rails = yardRails(res.json.elements, frame, (a, l) => dist(a, l) <= LINE_RAIL_HALF_M)
  if (lines.length) card.railsLineM = CORRIDOR_LINE_M
  card.railsOsmTimestamp = res.json.osm3s?.timestamp_osm_base
  writeFileSync(path, JSON.stringify(card) + '\n')
  return { id: st.id, before, after: card.rails.length, endpoint: res.endpoint }
}
