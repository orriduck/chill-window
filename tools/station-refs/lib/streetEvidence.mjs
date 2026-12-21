// Offline only. Use an unfiltered osmium complete_ways cut, before building simplification
// discards collinear openings and roadGraph flattens surfaces to centre lines.
import { makeFrame } from './geo.mjs'

const decode = s => s.replace(/%([0-9a-f]+)%/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
const point = (a, b) => [a[0] - b[0], a[1] - b[1]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1]
const cross = (a, b) => a[0] * b[1] - a[1] * b[0]
const metric = s => /^(?:\d+\.?\d*|\.\d+)(?: ?m)?$/.test(s) && parseFloat(s) > 0 ? parseFloat(s) : null

export function readStreetOpl(text, { origin, travelBearingDeg }) {
  const frame = makeFrame(...origin, travelBearingDeg)
  const nodes = new Map(), ways = new Map()
  for (const line of text.split('\n')) {
    if (!/^[nw]\d+ /.test(line)) continue
    const [id, ...fields] = line.split(' ')
    const f = Object.fromEntries(fields.map(s => [s[0], s.slice(1)]))
    if (f.d !== 'V') continue
    const tags = Object.fromEntries((f.T || '').split(',').filter(Boolean).map(pair => pair.split('=').map(decode)))
    const base = { id, tags, version: +f.v, timestamp: f.t }
    if (id[0] === 'n') nodes.set(id, { ...base, xy: frame.toTrack(+f.y, +f.x) })
    else ways.set(id, { ...base, refs: f.N.split(',') })
  }
  const memberships = new Map()
  for (const { tags, refs } of ways.values()) {
    if (!tags.building || ['no', 'roof'].includes(tags.building)) continue
    for (const ref of new Set(refs)) memberships.set(ref, (memberships.get(ref) ?? 0) + 1)
  }
  return { nodes, ways, memberships }
}

function nearestEdge(p, ring) {
  let best
  for (let i = 1; i < ring.length; ++i) {
    const a = ring[i - 1], dir = point(ring[i], a), len = Math.hypot(...dir)
    if (!len) continue
    const u = Math.min(1, Math.max(0, dot(point(p, a), dir) / (len * len)))
    const d = Math.hypot(...point(p, a).map((x, j) => x - dir[j] * u))
    if (!best || d < best.d) best = { edge: i - 1, u, d, dir, len }
  }
  return best
}

// Outward section only. An intersection is a measurement, never a permission to fill the gap.
function sidewalk(tags, side) {
  const common = tags.sidewalk
  const value = tags['sidewalk:' + side] ?? tags['sidewalk:both'] ??
    (common === 'both' || common === side ? 'yes' : ['no', 'none', 'left', 'right'].includes(common) ? 'no'
      : common === 'separate' ? 'separate' : null)
  return { side, value, surface: tags['sidewalk:' + side + ':surface'] ?? tags['sidewalk:both:surface'] ?? null,
    widthM: metric(tags['sidewalk:' + side + ':width'] ?? tags['sidewalk:both:width']) }
}

function section(p, edge, ring, { ways, nodes }) {
  const area2 = ring.slice(1).reduce((sum, b, i) => sum + cross(ring[i], b), 0)
  if (!area2 || edge.u === 0 || edge.u === 1) return null
  const scale = Math.sign(area2) / edge.len
  const normal = [edge.dir[1] * scale, -edge.dir[0] * scale]
  const hits = []
  for (const { id, tags: t, refs } of ways.values()) {
    const kind = t['area:highway'] ?? t.highway
    if (!kind || (t.layer && t.layer !== '0') || (t.level && t.level !== '0') ||
        [t.indoor, t.bridge, t.tunnel].some(v => v && v !== 'no')) continue
    const area = Boolean(t['area:highway'] || t.area === 'yes')
    if (area && refs[0] !== refs.at(-1)) continue
    if (refs.some(ref => !nodes.has(ref))) continue
    const ts = []
    for (let i = 1; i < refs.length; i++) {
      const a = nodes.get(refs[i - 1])?.xy, b = nodes.get(refs[i])?.xy
      if (!a || !b) continue
      const seg = point(b, a), det = cross(normal, seg)
      if (!det) continue
      const u = cross(point(a, p), normal) / det
      if (u >= 0 && u < 1) ts.push({ distance: cross(point(a, p), seg) / det, side: det > 0 ? 'left' : 'right' })
    }
    ts.sort((a, b) => a.distance - b.distance)
    if (area && ts.length % 2) continue
    for (let i = 0; i < ts.length; i += area ? 2 : 1) {
      if ((area ? ts[i + 1] : ts[i]).distance < 0) continue
      hits.push({ id, kind, surface: t.surface ?? null, widthM: metric(t.width),
        rangeM: area ? [ts[i].distance, ts[i + 1].distance] : null, axisM: area ? null : ts[i].distance,
        sidewalk: area ? null : sidewalk(t, ts[i].side) })
    }
  }
  const dist = h => h.axisM ?? h.rangeM[0]
  hits.sort((a,b) => dist(a) - dist(b))
  const road = hits.find(h => /^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service|living_street)(_link)?$/.test(h.kind))
  return { normal, road: road ?? null, crossings: road ? hits.filter(h => dist(h) < dist(road)) : [] }
}

export function streetEvidence(building, row, source) {
  const way = source.ways.get(building.id.replace(/^way\//, 'w'))
  const ring = building.local[0]
  const unknown = { id: building.id, levels: null, openings: null, status: 'unknown' }
  if (!way || !ring || ring.length < 4 || way.refs[0] !== way.refs.at(-1)) return unknown
  const vertices = way.refs.slice(0, -1).map(id => source.nodes.get(id))
  if (!vertices.length || vertices.some(v => !v)) return unknown
  const coords = ring.slice(0, -1).flat().map(n => Math.round(10 * n))
  // Quantized card vertices must be a subset of source points, in the same station frame.
  if (row.length !== coords.length + 5 || coords.some((v,i) => v !== row[i + 5]) ||
      !ring.every(p => vertices.some(v => p.every((x,i) => Math.round(x*10) === Math.round(v.xy[i]*10)))) ||
      way.tags.building !== building.b || way.tags['building:levels'] !== building.lv) {
    return { ...unknown, status: 'conflict' }
  }
  const levels = /^[1-9]\d*$/.test(building.lv) ? Number(building.lv) : null
  const openings = []
  for (const { id, tags, xy } of vertices) {
    if (!tags.entrance && !tags.window && !tags.door) continue
    const edge = nearestEdge(xy, ring)
    if (!edge) continue
    const { dir, len, ...projection } = edge
    const shared = source.memberships?.get(id) > 1
    openings.push({ id, xy, shared, entrance: tags.entrance ?? null, door: tags.door ?? null,
      window: tags.window ?? null, widthM: metric(tags.width), level: tags.level ?? null,
      projection, section: !shared && tags.entrance && tags.entrance !== 'no' ? section(xy, edge, ring, source) : null })
  }
  return { id: building.id, status: 'matched', version: way.version, timestamp: way.timestamp,
    levels, minLevel: way.tags['building:min_level'] ?? null, minHeight: way.tags.min_height ?? null,
    openings: openings.length ? openings : null }
}

// Compile the sparse field with the kit, never carry row indices to another revision.
// No neutral window pattern on raised buildings, mixed structures or missing levels.
export function apartmentFronts(card, kit, source, select) {
  const outlines = card.buildings.filter(b => !['roof', 'no'].includes(b.b) && b.local?.[0]?.length >= 4)
  if (card.id !== kit.id || outlines.length !== kit.a.length) throw Error('Mismatched kit and OSM card')
  const fronts = {}, rows = []
  for (const [i,b] of outlines.entries()) {
    if (b.b !== 'apartments' || !select(b)) continue
    const record = streetEvidence(b, kit.a[i], source)
    rows.push({ i, c: b.c, ...record })
    if (b.local.length !== 1 || record.status !== 'matched' || record.levels < 2 || record.levels > 10 ||
        (record.minLevel != null && record.minLevel !== '0') ||
        (record.minHeight != null && record.minHeight !== '0')) continue
    const wayId = Number(b.id.split('/')[1])
    if (Number.isSafeInteger(wayId)) fronts[i] = [record.levels, wayId]
  }
  return { fronts, rows }
}

// Keep the source identity and quantised outline together. Ring indices can change on the next card.
export function frontageInput(evidence, kit) {
  const { station, attribution, license, cardTimestamp, hashes, bounds, rows } = evidence
  const apartments = rows.filter(r => kit.apartmentFronts[r.i]).map(r => ({
    way: r.id, levels: r.levels, outlineDm: kit.a[r.i].slice(5),
    entries: (r.openings ?? []).flatMap(o => {
      const road = o.section?.road
      if (!road?.axisM || o.projection.d > 0.25 || (o.level && o.level !== '0')) return []
      const path = o.section.crossings.find(h => h.kind === 'footway' && h.axisM > 0)
      if (road.sidewalk.value !== 'yes' && !(road.sidewalk.value === 'separate' && path)) return []
      return [{ node: o.id, xy: o.xy, edge: o.projection.edge, road: road.id, axisM: road.axisM,
        sidewalk: road.sidewalk, ...(path ? { footway: path.id, pathM: path.axisM } : {}) }]
    })
  }))
  return { station, attribution, license, cardTimestamp, hashes, bounds, apartments }
}

export function joinFrontages(card, kit, input) {
  if (kit.id !== input.station || card.id !== kit.id) throw Error('Mismatched frontage station')
  const ways = card.buildings.filter(b => !['roof', 'no'].includes(b.b) && b.local?.[0]?.length >= 4)
  const apartmentFronts = {}, frontageSections = []
  for (const { way, levels, outlineDm, entries } of input.apartments) {
    const i = ways.findIndex(b => b.id === way)
    const row = kit.a[i]
    if (!row || ways[i].b !== 'apartments' || Number(ways[i].lv) !== levels ||
        row.length !== outlineDm.length + 5 || outlineDm.some((v, j) => row[j + 5] !== v)) {
      throw Error('Recompile stale frontage evidence for ' + way)
    }
    apartmentFronts[i] = [levels, Number(way.split('/')[1])]
    for (const { edge, xy, axisM } of entries) frontageSections.push([i, edge, ...xy, axisM])
  }
  return { ...kit, apartmentFronts, frontageSections }
}
