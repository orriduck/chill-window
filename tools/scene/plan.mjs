/** What stands at a place in the real world (OpenStreetMap), in the plan of the place, beside what the game draws there. */
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { CLEARANCE_HALF_M } from '../station-packs/clearance.mjs'
import { heightOf } from '../station-refs/lib/osm.mjs'
import { ROOT } from '../station-refs/lib/paths.mjs'
import { nearestOn } from './fit.mjs'
import { esc } from './picture.mjs'

/** Lanes, metres a lane and metres of both edges, for a street without a width on the map. */
const WIDTHS = {
  motorway: [2, 3.75, 4], trunk: [2, 3.5, 2], primary: [2, 3.5, 0.5], secondary: [2, 3.5, 0.5], tertiary: [2, 3.25, 0.5],
  unclassified: [2, 2.75, 0], residential: [2, 2.75, 0], living_street: [1, 4.5, 0], service: [1, 3.5, 0], busway: [1, 3.5, 0.5], track: [1, 3, 0]
}
const FOOT = /^(footway|path|steps|pedestrian|cycleway|bridleway|corridor|platform)$/
const FOOT_M = 2.2
/** A street of the game counts as this street within this distance. */
const ON_STREET_M = 4
const DRAWN = 0.6
const MISSING = 0.2
const STEP_M = 5
const LAND = ['parking', 'amenity', 'leisure', 'landuse', 'natural', 'man_made']
const LAND_M2 = 250
const HOUSE_M2 = 40
const DEFAULT_TREE_RADIUS_M = 3.5
const GREEN_LEISURE = new Set(['park', 'garden', 'recreation_ground', 'pitch', 'golf_course'])
const GREEN_LANDUSE = new Set(['grass', 'meadow', 'village_green', 'orchard', 'vineyard', 'allotments', 'cemetery'])
const PHOTO_M = 150
const PHOTO_DEG = 30

const round = (v, n = 1) => (v === null || v === undefined ? null : Number(v.toFixed(n)))
export const areaOf = (ring) => Math.abs(ring.reduce((t, [a, l], i) => { const [b, m] = ring[(i + 1) % ring.length]; return t + a * m - b * l }, 0)) / 2
const middle = (ring) => { const a = ring.map((p) => p[0]), l = ring.map((p) => p[1]); return [(Math.min(...a) + Math.max(...a)) / 2, (Math.min(...l) + Math.max(...l)) / 2] }
export const inside = ([a, l], ring) => { let hit = false; ring.forEach(([x, y], i) => { const [u, v] = ring.at(i - 1); if (y > l !== v > l && a < ((u - x) * (l - y)) / (v - y) + x) hit = !hit }); return hit }
const along = (p) => p.slice(1).flatMap((b, i) => { const a = p[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP_M)); return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * (k + 0.5)) / n, a[1] + ((b[1] - a[1]) * (k + 0.5)) / n]) })
// Overpass may clip a member outside the query bounds to null coordinates.
// Keep its complete neighbours without drawing an invented edge across a gap.
export const rings = (e, toPlan) => {
  const parts = e.type === 'relation' ? (e.members ?? []).filter((m) => m.role !== 'inner') : [e]
  return parts.filter((m) => m.geometry?.length > 3 && m.geometry.every(Boolean)).map((m) => m.geometry.map(toPlan))
}

function widthOf(t, cls) {
  const said = parseFloat(t.width), lanes = Number(t.lanes) || null
  if (said > 1 && said < 60) return [said, 'width on the map', lanes]
  if (FOOT.test(cls)) return [FOOT_M, 'usual for a path', null]
  const [usual, laneM, edgeM] = WIDTHS[cls.replace('_link', '')] ?? WIDTHS.service, n = lanes ?? (t.oneway === 'yes' && !/motorway|trunk/.test(cls) ? 1 : cls.endsWith('_link') ? 1 : usual)
  return [n * laneM + edgeM, lanes ? 'lanes on the map' : 'usual for its class', lanes]
}

/** The real streets round the place, how much of each the game draws, and the streets of the game that the map does not have. */
export function streetsOf(place) {
  const { osm, plan, toPlan, near, km } = place, drawn = nearestOn(plan.streets.map((s) => s.points)), rows = [], nodes = new Map()
  const railBridges = osm.elements.filter((e) => e.tags?.railway && e.tags.bridge && e.tags.bridge !== 'no' && e.geometry).map((e) => e.geometry.map(toPlan)), onRailBridge = nearestOn(railBridges, 12)
  const levelNodes = new Set(osm.elements.filter((e) => e.tags?.railway && e.nodes).flatMap((e) => e.nodes))
  const signals = new Map(osm.elements.filter((e) => e.type === 'node').map((n) => [n.id, n.tags?.highway]))
  for (const e of osm.elements) {
    const t = e.tags ?? {}, cls = t.highway
    if (!cls || !e.geometry || e.type !== 'way' || t.area === 'yes' || /proposed|construction|elevator|platform/.test(cls)) continue
    const points = e.geometry.map(toPlan)
    if (!near(points)) continue
    const [widthM, widthFrom, lanes] = widthOf(t, cls), foot = FOOT.test(cls), at = along(points).filter((q) => near([q])), hits = at.map((q) => drawn(q)).filter((h) => h && h.d <= ON_STREET_M)
    const share = at.length ? hits.length / at.length : 0, counts = new Map()
    for (const h of hits) counts.set(h.line, (counts.get(h.line) ?? 0) + 1)
    const best = [...counts].sort((a, b) => b[1] - a[1])[0], own = best ? plan.streets[best[0]] : null
    const bridge = Boolean(t.bridge && t.bridge !== 'no'), tunnel = Boolean(t.tunnel && t.tunnel !== 'no') || t.covered === 'yes', layer = Number(t.layer) || 0
    let meets = null
    for (let i = 1; i < points.length && !meets; i++) {
      const [a, b] = [points[i - 1], points[i]]
      if (a[1] > 0 === b[1] > 0) continue
      const x = a[0] + ((b[0] - a[0]) * a[1]) / (a[1] - b[1])
      if (Math.abs(x) < place.reach * 1.2) meets = { km: round(km + x / 1_000, 3), level: tunnel ? 'under' : bridge || layer > 0 ? 'over' : onRailBridge([x, 0]) || layer < 0 ? 'under' : e.nodes.some((n) => levelNodes.has(n)) ? 'level' : 'not said' }
    }
    if (meets) { const c = plan.streets.filter((s) => ['over', 'under', 'level'].includes(s.kind)).find((s) => s.points.some(([a, l]) => Math.abs(a - (meets.km - km) * 1_000) < 15 && Math.abs(l) < 30)); meets.drawn = c?.kind ?? null }
    const row = {
      id: e.id, name: t.name ?? t.ref ?? null, cls, foot, ramp: cls.endsWith('_link'), lanes, widthM: round(widthM), widthFrom, oneway: t.oneway === 'yes' || cls === 'motorway' || cls === 'motorway_link', turn: t['turn:lanes'] ?? null, surface: t.surface ?? null,
      sidewalk: t.sidewalk ?? t['sidewalk:both'] ?? null, crossing: t.footway === 'crossing', bridge, tunnel, layer, nodes: e.nodes ?? [], lengthM: Math.round(at.length * STEP_M), meets, points,
      drawn: share >= DRAWN ? 'yes' : share < MISSING ? 'no' : 'partly', share: round(share, 2), offM: hits.length ? round(hits.map((h) => h.d).sort((a, b) => a - b)[hits.length >> 1]) : null, gameWidthM: own ? round(own.halfM * 2) : null, gameBridge: own?.bridge ?? null
    }
    rows.push(row)
    if (!foot) e.nodes.forEach((n, i) => { const arms = (i > 0) + (i < e.nodes.length - 1), kept = nodes.get(n); if (kept) { kept.arms += arms; kept.rows.push([row, i]) } else nodes.set(n, { id: n, at: points[i], arms, rows: [[row, i]] }) })
  }
  const junctions = [...nodes.values()].filter((n) => n.arms > 2 && near([n.at])).map((n) => ({ id: n.id, at: n.at.map((v) => round(v)), km: round(km + n.at[0] / 1_000, 3), left: round(n.at[1]), arms: n.arms, signals: signals.get(n.id) === 'traffic_signals', streets: [...new Set(n.rows.map(([r]) => r.name ?? r.cls))], rows: n.rows })).sort((a, b) => Math.hypot(a.at[0], a.at[1] - place.left) - Math.hypot(b.at[0], b.at[1] - place.left))
  const real = nearestOn(rows.map((r) => r.points)), extra = plan.streets.filter((s) => s.kind !== 'water' && near(s.points)).map((s) => { const at = along(s.points).filter((q) => near([q])); return { cls: s.cls, widthM: round(s.halfM * 2), lengthM: Math.round(at.length * STEP_M), at: s.points[s.points.length >> 1].map((v) => round(v)), off: at.filter((q) => !((real(q)?.d ?? 99) <= ON_STREET_M)).length / (at.length || 1) } }).filter((s) => s.off > 1 - DRAWN && s.lengthM > 15).map(({ off, ...s }) => s)
  return { rows, junctions, extra }
}

/** One surface for a junction: round corners, kerbs, footways and islands from the widths of its arms (junction.py). */
export function junctionSurface(junction, armM = 35) {
  const arms = junction.rows.flatMap(([row, i]) => [[-1, i], [1, i]].flatMap(([d, k]) => {
    const line = [row.points[k]]
    for (let j = k + d, sum = 0; j >= 0 && j < row.points.length && sum < armM; j += d) { const a = line.at(-1), b = row.points[j], n = Math.hypot(b[0] - a[0], b[1] - a[1]), t = Math.min(1, (armM - sum) / (n || 1)); line.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); sum += n }
    if (line.length < 2) return []
    if (d < 0) line.reverse()
    return [line.map(([a, l]) => [a, l, row.widthM / 2, row.widthM / 2])]
  }))
  const [a, l] = junction.at, r = armM * 0.9, clip = Array.from({ length: 24 }, (_, i) => [a + r * Math.cos((i * Math.PI) / 12), l + r * Math.sin((i * Math.PI) / 12)])
  return JSON.parse(execFileSync('uv', ['run', '-q', join(ROOT, 'tools/scene/junction.py')], { input: JSON.stringify([{ streets: arms, radius: 6, slope: [1, 0], clip, open: [] }]), maxBuffer: 1 << 26 }))[0]
}

/** Which real buildings stand here, what they are, and which of them the game draws. */
export function buildingsOf(place, photos = []) {
  const { osm, plan, toPlan, near, km, bearing } = place, used = new Set(), rows = []
  const houses = plan.houses.map((h, i) => ({ ...h, i, mid: middle(h.ring), area: areaOf(h.ring) }))
  for (const e of osm.elements) {
    const t = e.tags ?? {}
    if (!t.building || t.building === 'no') continue
    for (const ring of rings(e, toPlan)) {
      const mid = middle(ring), area = areaOf(ring)
      if (!near([mid]) || area < HOUSE_M2) continue
      const own = houses.filter((h) => Math.hypot(h.mid[0] - mid[0], h.mid[1] - mid[1]) < 150 && (inside(h.mid, ring) || inside(mid, h.ring))).sort((a, b) => Math.abs(a.area - area) - Math.abs(b.area - area))
      own.forEach((h) => used.add(h.i))
      const h = own[0], real = heightOf(t), a = ring.map((p) => p[0]), l = ring.map((p) => p[1]), [bx, by] = [mid[0], mid[1]]
      const views = photos.filter((p) => {
        const da = bx - p.along, dl = by - p.left, d = Math.hypot(da, dl), to = ((bearing * 180) / Math.PI - (Math.atan2(dl, da) * 180) / Math.PI + 720) % 360
        return d < PHOTO_M && Math.abs(((to - p.headingDeg + 540) % 360) - 180) < PHOTO_DEG
      }).slice(0, 3).map((p) => p.page)
      rows.push({
        id: `${e.type}/${e.id}`, name: t.name ?? t['addr:housename'] ?? null, address: t['addr:housenumber'] ? `${t['addr:housenumber']} ${t['addr:street'] ?? ''}`.trim() : null,
        use: t.amenity ?? t.shop ?? t.tourism ?? t.office ?? t.railway ?? (t.building === 'yes' ? null : t.building), levels: Number(t['building:levels']) || null, heightM: real ? round(real.h) : null, heightFrom: real?.src ?? null,
        look: { material: t['building:material'] ?? null, colour: t['building:colour'] ?? null, roof: t['roof:shape'] ?? null, roofMaterial: t['roof:material'] ?? null }, km: round(km + mid[0] / 1_000, 3), left: round(mid[1], 0),
        alongM: [Math.min(...a), Math.max(...a)].map((v) => round(v, 0)), leftM: [Math.min(...l), Math.max(...l)].map((v) => round(v, 0)), areaM2: Math.round(area), corners: ring.length - 1,
        drawn: h ? (Math.hypot(h.mid[0] - mid[0], h.mid[1] - mid[1]) > Math.max(6, Math.sqrt(area) * 0.3) ? 'moved' : 'yes') : 'no', gameHeightM: h?.heightM ? round(h.heightM) : null, gameAreaM2: h ? Math.round(h.area) : null, photos: views, ring
      })
    }
  }
  rows.sort((a, b) => b.areaM2 - a.areaM2)
  const extra = houses.filter((h) => !used.has(h.i) && near([h.mid]) && h.area > HOUSE_M2).map((h) => ({ km: round(km + h.mid[0] / 1_000, 3), left: round(h.mid[1], 0), areaM2: Math.round(h.area), heightM: round(h.heightM), ring: h.ring })).sort((a, b) => b.areaM2 - a.areaM2)
  return { rows, extra }
}

/** What the open ground is: car parks, parks, pitches, water, building land. */
export function landOf({ osm, toPlan, near, km }) {
  return osm.elements.flatMap((e) => {
    const t = e.tags ?? {}, key = LAND.find((k) => t[k])
    if (!key || t.building || t.highway) return []
    return rings(e, toPlan).filter((r) => near(r) && areaOf(r) > LAND_M2).map((ring) => { const mid = middle(ring); return { id: `${e.type}/${e.id}`, name: t.name ?? null, use: t.amenity === 'parking' ? `parking (${t.parking ?? 'surface'})` : `${key}=${t[key]}`, access: t.access ?? null, km: round(km + mid[0] / 1_000, 3), left: round(mid[1], 0), areaM2: Math.round(areaOf(ring)), ring } })
  }).sort((a, b) => a.areaM2 - b.areaM2)
}

function touchesWindow(pts, place, closed) {
  const { near, reach: r, left } = place, l0 = left ?? 0
  if (near(pts)) return true
  if (closed && [[-r, l0 - r], [r, l0 - r], [r, l0 + r], [-r, l0 + r]].some((c) => inside(c, pts))) return true
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i]
    if (Math.max(ax, bx) >= -r && Math.min(ax, bx) <= r && Math.max(ay, by) >= l0 - r && Math.min(ay, by) <= l0 + r) return true
  }
  return false
}

/** Real open green spaces (parks, gardens, lawns, meadows, orchards, vineyards, allotments, cemeteries, grasslands) inside or touching the guide window. */
export function greensOf(place) {
  const { osm, toPlan, km } = place, greens = []
  for (const e of osm.elements) {
    if (e.type !== 'way' && e.type !== 'relation') continue
    const t = e.tags ?? {}
    if ((t.building && t.building !== 'no') || t.highway) continue
    const use = GREEN_LEISURE.has(t.leisure)
      ? `leisure=${t.leisure}`
      : GREEN_LANDUSE.has(t.landuse)
        ? `landuse=${t.landuse}`
        : t.natural === 'grassland'
          ? 'natural=grassland'
          : null
    if (!use) continue
    for (const ring of rings(e, toPlan)) {
      const area = areaOf(ring)
      if (area <= 0 || !touchesWindow(ring, place, true)) continue
      const mid = middle(ring)
      greens.push({ id: `${e.type}/${e.id}`, use, name: t.name ?? null, km: round(km + mid[0] / 1_000, 3), left: round(mid[1], 1), areaM2: Math.round(area), ring })
    }
  }
  greens.sort((a, b) => b.areaM2 - a.areaM2)
  return greens
}

/** Real woods, forest, scrub, tree rows and individual mapped trees inside or touching the guide window. */
export function treesOf(place) {
  const { osm, toPlan, near, km } = place
  const woods = [], rows = [], points = []
  for (const e of osm.elements) {
    const t = e.tags ?? {}
    const use = t.natural === 'wood' ? 'natural=wood' : t.landuse === 'forest' ? 'landuse=forest' : t.natural === 'scrub' ? 'natural=scrub' : null
    if (use && (e.type === 'way' || e.type === 'relation')) {
      for (const ring of rings(e, toPlan)) {
        const area = areaOf(ring)
        if (area <= 0 || !touchesWindow(ring, place, true)) continue
        const mid = middle(ring)
        woods.push({ id: `${e.type}/${e.id}`, use, name: t.name ?? null, leafType: t.leaf_type ?? null, km: round(km + mid[0] / 1_000, 3), left: round(mid[1], 1), areaM2: Math.round(area), ring })
      }
    } else if (t.natural === 'tree_row' && e.type === 'way' && e.geometry?.length >= 2) {
      const pts = e.geometry.map(toPlan)
      if (touchesWindow(pts, place, false)) rows.push({ id: `way/${e.id}`, species: t.species ?? t['species:en'] ?? null, leafType: t.leaf_type ?? null, points: pts })
    } else if (t.natural === 'tree' && e.type === 'node' && Number.isFinite(e.lat) && Number.isFinite(e.lon)) {
      const [a, l] = toPlan(e)
      if (!near([[a, l]])) continue
      const crown = parseFloat(t.diameter_crown), circ = parseFloat(t.circumference)
      const [radiusM, radiusFrom] = crown > 0 && crown < 80
        ? [Math.max(0.5, crown / 2), 'diameter_crown']
        : circ > 0 && circ < 20
          ? [Math.min(12, Math.max(1.5, circ * 2)), 'circumference']
          : [DEFAULT_TREE_RADIUS_M, 'default']
      points.push({ id: `node/${e.id}`, at: [round(a), round(l)], km: round(km + a / 1_000, 3), left: round(l, 1), radiusM: round(radiusM), radiusFrom, species: t.species ?? t['species:en'] ?? null, leafType: t.leaf_type ?? null })
    }
  }
  woods.sort((a, b) => b.areaM2 - a.areaM2)
  return { woods, rows, points }
}

const REAL = { motorway: '#ff4d4d', trunk: '#ff8a3d', primary: '#ffc21a', secondary: '#ffe45c', tertiary: '#c8f060', service: '#7fc4ff', foot: '#ff8df0' }
const strokeOf = (r) => REAL[r.foot ? 'foot' : r.cls.replace('_link', '')] ?? '#ffffff'

/** Guide lines over a picture. `px` takes a point of the plan to the picture, `k` is pixels a metre. */
export function guides(place, { streets, buildings, greens = null, trees = null, surfaces = [] }, px, k, size, { game = true, gameTrees = game, fill = false } = {}) {
  const pts = (p) => p.map((q) => px(q).map((v) => v.toFixed(1)).join()).join(' '), out = [], names = []
  const line = (p, c, w, more = '') => out.push(`<polyline points="${pts(p)}" fill="none" stroke="${c}" stroke-width="${w}" ${more}/>`)
  const text = (p, t, c, s = 11) => { const [x, y] = px(p); if (x > 4 && y > 26 && x < size - 20 && y < size - 24 && !names.some(([u, v]) => Math.abs(u - x) < 90 && Math.abs(v - y) < 12)) { names.push([x, y]); out.push(`<text x="${x.toFixed(0)}" y="${y.toFixed(0)}" font-size="${s}" fill="${c}" stroke="#000" stroke-width="2.4" paint-order="stroke">${esc(t)}</text>`) } }
  const edge = (p, off) => p.map(([a, l], i) => { const [x0, y0] = p[Math.max(0, i - 1)], [x1, y1] = p[Math.min(p.length - 1, i + 1)], n = Math.hypot(x1 - x0, y1 - y0) || 1; return [a - ((y1 - y0) / n) * off, l + ((x1 - x0) / n) * off] })
  if (greens) {
    for (const g of greens) {
      out.push(`<polygon data-layer="green" data-use="${esc(g.use)}" points="${pts(g.ring)}" fill="#7fe5c2" fill-opacity=".12" stroke="#7fe5c2" stroke-width="1" stroke-dasharray="4 3"/>`)
    }
  }
  if (trees) {
    for (const w of trees.woods) {
      const scrub = w.use === 'natural=scrub'
      out.push(`<polygon data-layer="wood" points="${pts(w.ring)}" fill="#2ecc71" fill-opacity="${scrub ? '.10' : '.16'}" stroke="#2ecc71" stroke-width="1.1"${scrub ? ' stroke-dasharray="5 4"' : ''}/>`)
    }
  }
  for (const b of buildings.rows) out.push(`<polygon points="${pts(b.ring)}" fill="${fill ? '#2b6f73' : 'none'}" fill-opacity=".55" stroke="${b.drawn === 'no' ? '#ff3b3b' : '#35e0e0'}" stroke-width="1.6"/>`)
  if (game) for (const h of place.plan.houses) out.push(`<polygon points="${pts(h.ring)}" fill="none" stroke="#ff9d1c" stroke-width="1" stroke-dasharray="4 3"/>`)
  for (const s of surfaces) for (const [key, c] of [['footway', '#b9b2a4'], ['kerb', '#fff'], ['road', '#5b6066']]) for (const q of s[key]) out.push(`<polygon points="${pts(q)}" fill="${c}" fill-opacity=".6"/>`)
  for (const r of streets.rows) {
    const dash = r.tunnel ? 'stroke-dasharray="5 5"' : ''
    if (r.foot) { line(r.points, strokeOf(r), 1, dash); continue }
    if (fill) line(r.points, r.bridge ? '#8d949c' : '#4a4f55', r.widthM * k)
    for (const side of [-1, 1]) line(edge(r.points, (side * r.widthM) / 2), r.drawn === 'no' ? '#ff3b3b' : strokeOf(r), 1.3, dash)
  }
  if (game) for (const s of place.plan.streets) line(s.points, '#ff9d1c', 1, 'stroke-dasharray="4 3"')
  if (trees) {
    for (const row of trees.rows) line(row.points, '#38e86c', 1.6, 'data-layer="tree_row" stroke-dasharray="2 3" stroke-linecap="round"')
    for (const t of trees.points) {
      const [cx, cy] = px(t.at), rad = Math.max(2, Math.min(20, t.radiusM * k))
      out.push(`<circle data-layer="tree" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rad.toFixed(1)}" fill="none" stroke="#38e86c" stroke-width="1.2"/>`)
    }
  }
  if (gameTrees && trees && place.plan.trees?.length) {
    for (const [a, l, radiusM = DEFAULT_TREE_RADIUS_M] of place.plan.trees) {
      const [cx, cy] = px([a, l]), rad = Math.max(1.8, Math.min(18, radiusM * k))
      out.push(`<circle data-layer="game_tree" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rad.toFixed(1)}" fill="none" stroke="#d4ff2a" stroke-width="1.8" stroke-dasharray="4 3"/>`)
    }
  }
  const rail = place.plan.rail, two = place.plan.track2
  for (const at of two ? [0, two] : [0]) { line(rail.map(([a]) => [a, at]), '#ff2bd6', 1.8); for (const side of [-1, 1]) line(rail.map(([a]) => [a, at + side * CLEARANCE_HALF_M]), '#ff2bd6', 0.7, 'stroke-dasharray="3 3"') }
  const step = place.reach > 200 ? 100 : place.reach > 80 ? 50 : 10, zero = place.km * 1_000
  for (let m = Math.ceil((zero - place.reach) / step) * step; m <= zero + place.reach; m += step) { line([[m - zero, -5], [m - zero, 5]], '#ff2bd6', 2); text([m - zero, 6], `km ${(m / 1_000).toFixed(step < 100 ? 2 : 1)}`, '#ff9bec') }
  for (const b of buildings.rows.slice(0, 40)) if (b.name || b.heightM) text([(b.alongM[0] + b.alongM[1]) / 2, b.leftM[1] - 2], [b.name, b.levels ? `${b.levels} fl` : b.heightM ? `${b.heightM} m` : ''].filter(Boolean).join(' '), '#9ff')
  for (const r of streets.rows) if (r.name && !r.foot) { const inPlace = r.points.filter((p) => place.near([p])); text(inPlace[inPlace.length >> 1] ?? r.points[0], `${r.name}${r.lanes ? ` ${r.lanes}L` : ''}${r.oneway ? ' ›' : ''}${r.bridge ? ' [bridge]' : ''}${r.tunnel ? ' [tunnel]' : ''}`, '#fff') }
  return out.join('')
}
