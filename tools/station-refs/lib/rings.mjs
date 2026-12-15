import { FAR_RADIUS_M, NEAR_RING_M, OUTER_RADIUS_M, RADIUS_M, featureCentre, heightOf, ringsArea, round } from './osm.mjs'

export const EYE_HEIGHT_M = 3.5
export const TILE_M = 250
export const BIN_DEG = 0.25
export const TERRAIN_STEP_M = 60
export const TERRAIN_STEP_OUTER_M = 80
export const OUTER_MIN_HEIGHT_M = 40
export const VIEWPOINT_ALONG_M = [-2000, -1000, 0, 1000, 2000]
export const BOUNDING_BOX_FILL = 0.7
export const BUDGET = { meanTriangles: 850000, drawCalls: 220, trainAndInteriorTriangles: 240000 }

const DEFAULT_HEIGHT = {
  house: 7, detached: 7, semidetached_house: 7, terrace: 9, bungalow: 4, residential: 10, apartments: 15,
  commercial: 14, office: 18, retail: 7, industrial: 9, warehouse: 9, garage: 3, garages: 3, shed: 3, roof: 5,
  hut: 3, cabin: 4, farm: 7, farm_auxiliary: 6, barn: 7, church: 18, cathedral: 30, school: 12, university: 15,
  hospital: 20, hotel: 20, train_station: 12, transportation: 9, service: 4, construction: 10, kiosk: 3
}

/** Height in metres plus where it came from: 0 = height tag, 1 = levels, 2 = default for the building type. */
export function buildingHeight(tags) {
  const h = heightOf(tags)
  if (h) return { h: h.h, src: h.src === 'height' ? 0 : 1 }
  return { h: DEFAULT_HEIGHT[tags.building] ?? 8, src: 2 }
}

/** Far-ring buildings from the bounding-box query, in the station's EN frame. */
export function farBuildings(farRaw, frame) {
  const out = []
  for (const el of farRaw.elements) {
    if (!el.bounds || !el.tags?.building) continue
    const b = el.bounds
    const [e0, n0] = frame.toEN(b.minlat, b.minlon)
    const [e1, n1] = frame.toEN(b.maxlat, b.maxlon)
    const e = (e0 + e1) / 2
    const n = (n0 + n1) / 2
    const d = Math.hypot(e, n)
    if (d <= RADIUS_M || d > FAR_RADIUS_M) continue
    const w = Math.abs(e1 - e0)
    const hgt = Math.abs(n1 - n0)
    const { h, src } = buildingHeight(el.tags)
    out.push({ e, n, d, area: w * hgt * BOUNDING_BOX_FILL, r: Math.hypot(w, hgt) / 2, h, src, ring: 'C' })
  }
  return out
}

/** Buildings between rMin and rMax from EN features (extract source). minH keeps only taller ones. */
export function buildingsFromFeatures(feats, rMin, rMax, ring, minH = 0, taggedOnly = false) {
  const out = []
  for (const f of feats) {
    if (f.kind !== 'area' || !f.tags.building) continue
    const [e, n] = featureCentre(f)
    const d = Math.hypot(e, n)
    if (d <= rMin || d > rMax) continue
    const { h, src } = buildingHeight(f.tags)
    if (h < minH || (taggedOnly && src === 2)) continue
    const area = ringsArea(f.rings)
    out.push({ e, n, d, area, r: Math.sqrt(area) / 1.6, h, src, ring, tags: f.tags, id: f.id })
  }
  return out
}

/** Named landmarks between rMin and rMax from EN features. */
export function landmarksFromFeatures(feats, frame, rMin, rMax, cap = 30) {
  const out = []
  for (const f of feats) {
    const t = f.tags
    const tall = t.building && (heightOf(t)?.h ?? 0) >= 60
    const named = t.name || t['name:en']
    const ok =
      (['tower', 'chimney', 'water_tower', 'lighthouse', 'communications_tower'].includes(t.man_made)) ||
      (t.natural === 'peak' && named) ||
      (t.wikidata && (t.tourism || t.historic || t.amenity === 'place_of_worship' || t.building || t.man_made)) ||
      tall
    if (!ok) continue
    const [e, n] = featureCentre(f)
    const d = Math.hypot(e, n)
    if (d <= rMin || d > rMax) continue
    const [a, l] = frame.enToTrack(e, n)
    out.push({
      id: f.id,
      n: t.name ?? t['name:en'],
      kind: t.natural === 'peak' ? 'peak' : t.man_made ?? t.tourism ?? t.historic ?? (t.amenity ? `worship:${t.religion ?? '?'}` : `building:${t.building}`),
      wd: t.wikidata,
      hEst: heightOf(t) ? round(heightOf(t).h, 0) : t.ele ? `ele ${t.ele}` : undefined,
      distM: Math.round(d),
      bearingDeg: Math.round(((Math.atan2(e, n) * 180) / Math.PI + 360) % 360),
      c: [round(a, 0), round(l, 0)],
      ll: frame.fromEN(e, n).map((v) => round(v, 6))
    })
  }
  out.sort((x, y) => (x.wd ? 0 : 1) - (y.wd ? 0 : 1) || (y.hEst > 0 ? y.hEst : 0) - (x.hEst > 0 ? x.hEst : 0) || x.distM - y.distM)
  const kept = []
  for (const l of out) {
    const same = (k) => (l.wd && k.wd === l.wd) || (l.n && k.n === l.n && Math.hypot(k.c[0] - l.c[0], k.c[1] - l.c[1]) < 300)
    if (!kept.some(same)) kept.push(l)
  }
  return kept.slice(0, cap)
}

export function farLandmarks(farRaw, frame) {
  const out = []
  for (const el of farRaw.elements) {
    if (el.bounds && el.tags?.building && !el.tags.wikidata) continue
    const lat = el.lat ?? el.center?.lat
    const lon = el.lon ?? el.center?.lon
    if (lat == null) continue
    const [e, n] = frame.toEN(lat, lon)
    const d = Math.hypot(e, n)
    if (d <= RADIUS_M || d > FAR_RADIUS_M) continue
    const t = el.tags ?? {}
    if (!t.name && !t.man_made) continue
    const [a, l] = frame.enToTrack(e, n)
    out.push({
      id: `${el.type}/${el.id}`,
      n: t.name ?? t['name:en'],
      kind: t.natural === 'peak' ? 'peak' : t.man_made ?? t.tourism ?? t.historic ?? (t.amenity ? `worship:${t.religion ?? '?'}` : `building:${t.building}`),
      wd: t.wikidata,
      hEst: heightOf(t) ? round(heightOf(t).h, 0) : t.ele ? `ele ${t.ele}` : undefined,
      distM: Math.round(d),
      c: [round(a, 0), round(l, 0)],
      ll: [round(lat, 6), round(lon, 6)]
    })
  }
  return out.sort((x, y) => (x.wd ? 0 : 1) - (y.wd ? 0 : 1) || x.distM - y.distM).slice(0, 30)
}

/** Track viewpoints: points on the main line near along = -2..+2 km, else on the straight travel axis. */
export function trackViewpoints(railLines, frame) {
  return VIEWPOINT_ALONG_M.map((target) => {
    let best = null
    for (const pts of railLines) {
      for (const [e, n] of pts) {
        const [a, l] = frame.enToTrack(e, n)
        if (Math.abs(l) > 400) continue
        const err = Math.abs(a - target)
        if (!best || err < best.err) best = { err, e, n }
      }
    }
    if (best && best.err < 150) return { along: target, e: best.e, n: best.n, onRail: true }
    const b = (frame.travelBearingDeg * Math.PI) / 180
    return { along: target, e: Math.sin(b) * target, n: Math.cos(b) * target, onRail: false }
  })
}

const NB = Math.round(360 / BIN_DEG)

/**
 * 2.5D occlusion on flat ground: buildings sorted by distance, a running maximum elevation angle per azimuth bin.
 * A building is visible from a viewpoint when its top rises above everything nearer in at least one bin it spans.
 */
function sweep(vp, all, markVisible) {
  const eye = vp.ground + EYE_HEIGHT_M
  const items = []
  for (let i = 0; i < all.length; i++) {
    const b = all[i]
    const de = b.e - vp.e
    const dn = b.n - vp.n
    const d = Math.hypot(de, dn)
    if (d < 5) continue
    items.push([d, i, de, dn])
  }
  items.sort((x, y) => x[0] - y[0])
  const runMax = new Float32Array(NB).fill(-Math.PI / 2)
  for (const [d, i, de, dn] of items) {
    const b = all[i]
    const ang = Math.atan2(b.top - eye, d)
    const az = ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360
    const half = Math.min(45, (Math.atan2(b.r, d) * 180) / Math.PI)
    const lo = Math.floor((az - half) / BIN_DEG)
    const hi = Math.floor((az + half) / BIN_DEG)
    let vis = false
    for (let k = lo; k <= hi; k++) {
      const bin = ((k % NB) + NB) % NB
      if (ang > runMax[bin] + 1e-4) {
        vis = true
        runMax[bin] = ang
      }
    }
    if (vis) markVisible(i)
  }
}

function skylineProfile(vp, all, ring) {
  const eye = vp.ground + EYE_HEIGHT_M
  const bins = new Float32Array(180).fill(-90)
  for (const b of all) {
    if (ring && b.ring !== ring) continue
    const de = b.e - vp.e
    const dn = b.n - vp.n
    const d = Math.hypot(de, dn)
    if (d < 5) continue
    const ang = (Math.atan2(b.top - eye, d) * 180) / Math.PI
    const az = ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360
    const k = Math.floor(az / 2) % 180
    if (ang > bins[k]) bins[k] = ang
  }
  return Array.from(bins, (v) => (v === -90 ? null : round(v, 2)))
}

function triCountExtruded(nVerts, pitched) {
  const n = Math.max(3, nVerts)
  return 2 * n + (n - 2) + (pitched ? n + 2 : 0)
}

/**
 * Rings, visibility and cost.
 * near: [{e, n, r, h, src, area, ring: 'A'|'B', verts, vertsSimplified, pitched}]
 */
export function analyseRings({ near, far = [], outer = [], frame, railLines, ground }) {
  const g = (e, n) => (ground ? ground(...frame.fromEN(e, n)) : 0)
  const buildings = near.concat(far, outer)
  const reach = outer.length ? OUTER_RADIUS_M : FAR_RADIUS_M
  const step = outer.length ? TERRAIN_STEP_OUTER_M : TERRAIN_STEP_M
  for (const b of buildings) b.top = g(b.e, b.n) + b.h
  const terrainCells = []
  if (ground) {
    for (let e = -reach; e <= reach; e += step) {
      for (let n = -reach; n <= reach; n += step) {
        if (Math.hypot(e, n) <= reach) terrainCells.push({ e, n, r: step * 0.71, h: 0, top: g(e, n), area: 0, ring: 'T' })
      }
    }
  }
  const all = buildings.concat(terrainCells)
  const candidates = trackViewpoints(railLines, frame)
  const onRail = candidates.filter((v) => v.onRail)
  const vps = (onRail.length ? onRail : candidates.filter((v) => v.along === 0)).map((v) => ({ ...v, ground: g(v.e, v.n) }))
  if (!vps.some((v) => v.along === 0)) vps.push({ ...candidates.find((v) => v.along === 0), ground: g(0, 0) })
  const visible = new Uint8Array(all.length)
  for (const vp of vps) sweep(vp, all, (i) => (visible[i] = 1))

  const ringStats = {}
  for (const ring of outer.length ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C']) {
    const list = all.map((b, i) => [b, visible[i]]).filter(([b]) => b.ring === ring)
    const area = list.reduce((s, [b]) => s + b.area, 0)
    const visList = list.filter(([, v]) => v)
    ringStats[ring] = {
      buildings: list.length,
      footprintM2: Math.round(area),
      heightTaggedPct: list.length ? round((100 * list.filter(([b]) => b.src < 2).length) / list.length, 1) : 0,
      visibleFromTrackPct: list.length ? round((100 * visList.length) / list.length, 1) : 0,
      visibleFootprintPct: area ? round((100 * visList.reduce((s, [b]) => s + b.area, 0)) / area, 1) : 0
    }
  }

  // Far ring tiles in track-local coordinates.
  const tiles = new Map()
  all.forEach((b, i) => {
    if (b.ring !== 'C') return
    const [a, l] = frame.enToTrack(b.e, b.n)
    const key = `${Math.floor(a / TILE_M)},${Math.floor(l / TILE_M)}`
    const t = tiles.get(key) ?? { i: Math.floor(a / TILE_M), j: Math.floor(l / TILE_M), count: 0, area: 0, hs: [], vis: 0 }
    t.count++
    t.area += b.area
    t.hs.push(b.h)
    if (visible[i]) t.vis++
    tiles.set(key, t)
  })
  const tileRows = [...tiles.values()]
    .sort((x, y) => x.i - y.i || x.j - y.j)
    .map((t) => {
      const hs = t.hs.sort((x, y) => x - y)
      return [t.i, t.j, t.count, Math.round(t.area), round(hs.reduce((s, v) => s + v, 0) / hs.length, 1), round(hs[Math.floor(hs.length * 0.9)], 1), round(hs[hs.length - 1], 1), t.vis]
    })
  const visibleTiles = tileRows.filter((r) => r[7] > 0).length

  // Cost model.
  const triA = near.filter((b) => b.ring === 'A').reduce((s, b) => s + triCountExtruded(b.verts, b.pitched), 0)
  const triB = near.filter((b) => b.ring === 'B').reduce((s, b) => s + triCountExtruded(b.vertsSimplified, false), 0)
  const boxesB = ringStats.B.buildings * 10
  const blockTris = (rows) => rows.reduce((s, r) => s + Math.min(r[2], 4) * 10, 0)
  const triC = blockTris(tileRows)
  const triCVisible = blockTris(tileRows.filter((r) => r[7] > 0))
  const chunksB = new Set(near.filter((b) => b.ring === 'B').map((b) => `${Math.floor(b.e / 1000)},${Math.floor(b.n / 1000)}`)).size
  const triD = all.reduce((sum, b, i) => sum + (b.ring === 'D' && visible[i] ? 10 : 0), 0)
  const headroom = BUDGET.meanTriangles - BUDGET.trainAndInteriorTriangles
  const cost = {
    model: {
      A: 'unique extruded footprints (0.5 m simplified) with roof: 2n wall + (n-2) cap triangles, +n+2 for pitched roofs; merged per material, about 8 materials + 4 for the station building',
      B: 'extruded footprints simplified to 2 m with flat roofs, merged per 1 km chunk (1 draw call each); alternative: one instanced box per building (10 triangles, 1 draw call)',
      D: `5-10 km, buildings of ${OUTER_MIN_HEIGHT_M} m and taller with a height tag: one box (10 triangles) per tall building seen from the track, merged into 1 draw call; everything else belongs in the horizon band`,
      C: 'merged low-poly tiles: up to 4 boxes (10 triangles each) per 250 m tile, merged into 8 sectors (8 draw calls); only tiles seen from the track need geometry, the rest goes into a horizon band'
    },
    triangles: { A: triA, B: triB, BBoxInstanced: boxesB, C: triC, CVisibleOnly: triCVisible, DVisibleOnly: triD },
    drawCalls: { A: ringStats.A.buildings ? 12 : 0, B: chunksB, BBoxInstanced: ringStats.B.buildings ? 1 : 0, C: tileRows.length ? 8 : 0, D: triD ? 1 : 0 },
    budget: BUDGET,
    triangleHeadroom: headroom
  }
  const totalTri = triA + triB + triCVisible + triD
  const totalDc = cost.drawCalls.A + cost.drawCalls.B + cost.drawCalls.C + cost.drawCalls.D
  cost.total = {
    triangles: totalTri,
    trianglesPctOfHeadroom: round((100 * totalTri) / headroom, 1),
    drawCalls: totalDc,
    drawCallsPctOfBudget: round((100 * totalDc) / BUDGET.drawCalls, 1)
  }

  const station = vps.find((v) => v.along === 0)
  return {
    skippedViewpoints: candidates.filter((c) => !vps.some((v) => v.along === c.along)).map((c) => c.along),
    viewpoints: vps.map((v) => ({ along: v.along, onRail: v.onRail, groundM: Math.round(v.ground), ll: frame.fromEN(v.e, v.n).map((x) => round(x, 6)) })),
    method: `${ground ? 'terrain from AWS Terrain Tiles z12 (60 m cells as occluders, building bases on the ground)' : 'flat ground (terrain tiles unavailable)'}, buildings as occluders, eye ${EYE_HEIGHT_M} m above ground, ${BIN_DEG} deg azimuth bins, ${VIEWPOINT_ALONG_M.length} viewpoints along the track; far-ring footprints are bounding box x ${BOUNDING_BOX_FILL}; unknown heights use a default per building type`,
    rings: ringStats,
    farTiles: {
      tileM: TILE_M,
      columns: ['i (along/250)', 'j (left/250)', 'count', 'footprintM2', 'meanH', 'p90H', 'maxH', 'visibleCount'],
      count: tileRows.length,
      visibleTiles,
      rows: tileRows
    },
    skyline: {
      from: 'station viewpoint, 2 deg azimuth bins clockwise from north, max elevation angle in degrees',
      near: skylineProfile(station, all, 'A').map((v, k) => {
        const b = skylineProfile(station, all, 'B')[k]
        return v == null ? b : b == null ? v : Math.max(v, b)
      }),
      far: skylineProfile(station, all, 'C'),
      outer: outer.length ? skylineProfile(station, all, 'D') : null,
      terrain: ground ? skylineProfile(station, all, 'T') : null
    },
    outerVisible: all.filter((b, i) => b.ring === 'D' && visible[i]).map((b) => b.id),
    cost
  }
}
