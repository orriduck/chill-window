// Scorecard rules for .agents/skills/landscape-acceptance/SKILL.md. This file holds every number the verdict uses.
// A dimension's score is the lowest of: its measured level (when the evidence fixes it), the blind judges' median,
// and every cap the evidence forces. Each cap carries a cause, so "how much worse" always names what to fix.

import { judgedCauses, rankByFrameShare } from './frameShare.mjs'

export const TARGET = 3

export const DIMENSIONS = [
  { id: 'fidelity', name: 'Fidelity to references', blocksMerge: false },
  { id: 'detail', name: 'Detail by view distance', blocksMerge: false },
  { id: 'richness', name: 'Richness', blocksMerge: false },
  { id: 'material', name: 'Material and light', blocksMerge: false },
  { id: 'completeness', name: 'Completeness and correctness', blocksMerge: true },
  { id: 'stability', name: 'Stability', blocksMerge: true },
  { id: 'performance', name: 'Performance', blocksMerge: true }
]

export const JUDGED = ['fidelity', 'detail', 'richness', 'material', 'completeness']

/** The station scorecard adds roads to the shared dimensions (the train profile reuses DIMENSIONS without it). */
export const LANDSCAPE_DIMENSIONS = [...DIMENSIONS.slice(0, 4), { id: 'roads', name: 'Roads against the OSM network', blocksMerge: false }, ...DIMENSIONS.slice(4)]
export const LANDSCAPE_JUDGED = [...JUDGED, 'roads']

export const LIMITS = { triangles: 850_000, platformTriangles: 1_100_000, drawCalls: 220, avgMs: 24, p95Ms: 34, maxMs: 50 }

/** Placeholder primitive: an untextured instanced mesh this simple, drawn this often (an 8-triangle "diamond" tree). */
const PLACEHOLDER_TRIS = 8
const PLACEHOLDER_INSTANCES = 20
const FACADE_MATERIAL = /facade|building|house|wall/i
const VEGETATION_MATERIAL = /tree|forest|foliage|leaf|bush|shrub/i

const r2 = (v) => (v === null || v === undefined ? null : Math.round(v * 100) / 100)
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
const median = (xs) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

function cap(list, level, cause, size = 1) {
  list.push({ level, cause, size: r2(size) })
}

function ladder(value, steps) {
  for (const [limit, level] of steps) if (value <= limit) return level
  return 0
}

export function scoreFidelity(ev) {
  const caps = []
  const L = ev.layout
  if (!L) cap(caps, 2, ev.hasKit === false ? 'no station kit: buildings are procedural, not placed from OSM (V1 does not apply)' : 'layout not measured (run verify:stations --layout)')
  else {
    const st = L.station?.iou
    if (st !== null && st !== undefined && st < 0.85) cap(caps, 2, `station building footprint IoU ${st} against OSM (pass ≥ 0.85)`, 0.85 - st)
    if (L.ringA && (L.ringA.medianIoU < 0.7 || L.ringA.centroidErrorP90M > 6)) cap(caps, 2, `ring A layout: median IoU ${L.ringA.medianIoU}, centroid p90 ${L.ringA.centroidErrorP90M} m`)
    if (L.ringB && (L.ringB.centroidErrorP90M > 12 || L.ringB.areaRatio < 0.85 || L.ringB.areaRatio > 1.15)) cap(caps, 3, `ring B layout: centroid p90 ${L.ringB.centroidErrorP90M} m, area ×${L.ringB.areaRatio}`)
  }
  const rms = ev.horizon?.bandRmsDeg
  if (rms !== null && rms !== undefined && rms > 1) cap(caps, 2, `far skyline and terrain silhouette (band) off the OSM profile by ${rms}° RMS (V3 ring D: ≤ 0.3°)`, rms / 10)
  else if (rms !== null && rms !== undefined && rms > 0.3) cap(caps, 3, `band profile ${rms}° RMS from OSM (≤ 0.3° for 4)`, rms / 10)
  const over = ev.horizon?.overshootPct ?? 0
  if (over > 10) {
    const w = (ev.horizon.worst ?? []).filter((x) => x.kind === 'overshoot').slice(0, 3)
    cap(caps, 2, `band stands ≥ 1.5° above the OSM skyline and terrain (0–10 km) in ${over} % of bearings (${w.map((x) => `${x.from}–${x.to}° by ${x.worstDeg}°`).join(', ')})`, over / 100)
  } else if (over > 2) cap(caps, 3, `band above the OSM skyline in ${over} % of bearings`, over / 100)
  const refs = (ev.refs ?? []).filter((r) => r.colourDist !== null && r.colourDist !== undefined)
  if (!refs.length) cap(caps, 3, 'no matched-viewpoint photo: fidelity to the place is unmeasured')
  else {
    const cd = mean(refs.map((r) => r.colourDist))
    if (cd > 0.45) cap(caps, 2, `colour palette distance to matched photos ${r2(cd)} (≤ 0.30 to pass)`, cd - 0.3)
    else if (cd > 0.3) cap(caps, 3, `colour palette distance to matched photos ${r2(cd)} (≤ 0.30 for 4)`, cd - 0.3)
    const sky = refs.map((r) => r.skylineIoU).filter((v) => v !== null && v !== undefined)
    if (sky.length && mean(sky) < 0.7) cap(caps, 2, `skyline overlap with matched photos ${r2(mean(sky))} (≥ 0.70)`, 0.7 - mean(sky))
  }
  return { measured: null, caps }
}

function buildingRows(ev) {
  const rows = ev.materials ?? []
  const kit = rows.filter((r) => r.layer === 'stationKits')
  const pool = kit.length ? kit : rows
  return pool.filter((r) => FACADE_MATERIAL.test(r.material))
}

export function placeholderRows(ev) {
  return (ev.materials ?? []).filter((r) => r.trisPerInstance <= PLACEHOLDER_TRIS && r.instances >= PLACEHOLDER_INSTANCES && r.instances > r.meshes && !r.maps.length)
}

export function scoreDetail(ev) {
  const caps = []
  const facades = buildingRows(ev)
  const tris = facades.reduce((a, r) => a + r.triangles, 0)
  const textured = facades.filter((r) => r.maps.length).reduce((a, r) => a + r.triangles, 0)
  if (facades.length && tris > 0) {
    const share = textured / tris
    if (share < 0.1) cap(caps, 1, `facades sample no texture or normal map on ${Math.round((1 - share) * 100)} % of their triangles: flat walls with a painted window grid, no window depth, cornices or balconies`, 1 - share)
    else if (share < 0.6) cap(caps, 2, `only ${Math.round(share * 100)} % of facade triangles carry texture or normal maps`, 0.6 - share)
  }
  const ph = placeholderRows(ev)
  if (ph.length) {
    const n = ph.reduce((a, r) => a + r.instances, 0)
    cap(caps, 1, `${n} placeholder primitives in view (${ph.map((r) => `${r.material}: ${r.trisPerInstance} triangles × ${r.instances}`).join('; ')})`, n / 1000)
  }
  const ratios = (ev.refs ?? []).map((r) => r.edgeRatio).filter((v) => v !== null && v !== undefined)
  if (ratios.length) {
    const er = mean(ratios)
    if (er < 0.5) cap(caps, 2, `edge density ${r2(er)} × the matched photos (detail proxy, ≥ 0.75 to pass)`, 0.75 - er)
    else if (er < 0.75) cap(caps, 3, `edge density ${r2(er)} × the matched photos`, 0.75 - er)
  }
  return { measured: null, caps }
}

export function scoreRichness(ev) {
  const caps = []
  const near = (ev.near ?? []).filter((s) => s.periodicity !== null && s.maskPct >= 5)
  const per = median(near.map((s) => s.periodicity))
  if (per !== null && per >= 0.45) cap(caps, 2, `one facade pattern repeats across the view (row periodicity ${r2(per)}, photos stay under 0.35)`, per - 0.35)
  const ratios = (ev.refs ?? []).map((r) => r.paletteRatio).filter((v) => v !== null && v !== undefined)
  if (ratios.length) {
    const pr = mean(ratios)
    if (pr < 0.5) cap(caps, 2, `colour variety ${r2(pr)} × the matched photos (palette bins)`, 0.75 - pr)
    else if (pr < 0.75) cap(caps, 3, `colour variety ${r2(pr)} × the matched photos (palette bins)`, 0.75 - pr)
  } else if (near.length) {
    const bins = median(near.map((s) => s.paletteBins))
    if (bins < 6) cap(caps, 2, `only ${bins} colour bins hold ≥ 1 % of the buildings in view`, (6 - bins) / 6)
  }
  const veg = (ev.materials ?? []).filter((r) => (VEGETATION_MATERIAL.test(r.material) || VEGETATION_MATERIAL.test(r.layer)) && r.instances > r.meshes)
  const kinds = new Set(veg.map((r) => `${r.material}|${r.trisPerInstance}`)).size
  if (veg.length && kinds < 3) cap(caps, 3, `${kinds} tree model(s) in view`, (3 - kinds) / 3)
  return { measured: null, caps }
}

export function scoreMaterial(ev) {
  const caps = []
  const facades = buildingRows(ev)
  const tris = facades.reduce((a, r) => a + r.triangles, 0)
  const rough = facades.filter((r) => r.maps.some((m) => /rough|normal|bump/i.test(m))).reduce((a, r) => a + r.triangles, 0)
  if (tris > 0 && rough / tris < 0.1) cap(caps, 2, 'facades have no roughness or normal variation: one uniform sheen reads as plastic', 1 - rough / tris)
  return { measured: null, caps }
}

/** Roads limits (see the skill's Roads section). Each cap names the measured fact. */
export const ROAD_RULES = {
  network: [[0.6, 3], [0.4, 2], [0.2, 1]],
  networkPhoto: { iou: 0.75, p90M: 1.5 },
  centrelineP90M: 4,
  junctionRecall: [[0.9, 3], [0.7, 2], [0.4, 1]],
  sameWidthRatio: 1.2,
  hierarchyShare: [[0.85, 3], [0.65, 2]],
  widthErrorPct: [[25, 3], [45, 2]],
  gapsPerKm: [[0.1, 3], [0.5, 2], [1.5, 1]],
  partsRatio: 2,
  junctionBadPct: [[5, 3], [20, 2], [50, 1]],
  furnitureRecall: [[0.85, 3], [0.5, 2], [0.2, 1]],
  minOsmItems: 3,
  minTramKm: 0.5
}

const climb = (value, steps) => {
  for (const [limit, level] of steps) if (value >= limit) return level
  return 0
}

export function scoreRoads(ev) {
  const caps = []
  const R = ev.roads
  if (!R || R.missing) return { measured: null, caps: [{ level: 2, cause: `roads not measured${R?.missing ? ` (${R.missing})` : ''}`, size: 1 }] }
  const Z = ROAD_RULES
  let measured = 4
  for (const z of Object.values(R.zones)) {
    if (z.iou === null) continue
    const lvl = z.iou >= Z.networkPhoto.iou && (z.centrelineErrorP90M ?? 99) <= Z.networkPhoto.p90M ? 4 : climb(z.iou, Z.network)
    if (lvl < 4) cap(caps, lvl, `road network within ${z.radiusM} m: top-down road mask overlaps OSM by IoU ${z.iou} (recall ${z.recall}, precision ${z.precision}; pass ≥ ${Z.network[0][0]})`, 1 - z.iou)
    const p90Limit = Math.max(Z.centrelineP90M, 3 * (z.metresPerPixel ?? 0))
    if ((z.centrelineErrorP90M ?? 0) > p90Limit) cap(caps, 2, `road centrelines within ${z.radiusM} m sit ${z.centrelineErrorP90M} m (p90) off OSM (limit ${Math.round(p90Limit * 10) / 10} m)`, z.centrelineErrorP90M / 20)
    const J = z.junctions
    if (J?.recall !== null && J?.recall !== undefined) {
      const jl = climb(J.recall, Z.junctionRecall)
      if (jl < 4 && J.recall < Z.junctionRecall[0][0]) cap(caps, jl, `${J.matched} of ${J.osm} OSM junctions within ${z.radiusM} m have a scene junction within 12 m (${Math.round(J.recall * 100)} %)`, 1 - J.recall)
    }
    if (z.gapsPerKm !== null && z.gapsPerKm > Z.gapsPerKm[0][0]) cap(caps, climb(-z.gapsPerKm, Z.gapsPerKm.map(([v, l]) => [-v, l])), `patchy road pieces within ${z.radiusM} m: ${z.gaps + z.bridgeGaps} gaps where OSM is continuous (${z.bridgeGaps} on bridges; ${z.gapsPerKm} per km, ${z.danglingEnds} dangling ends)`, z.gapsPerKm / 2)
    if (z.osmParts && z.sceneParts > z.osmParts * Z.partsRatio) cap(caps, 2, `road surface within ${z.radiusM} m falls into ${z.sceneParts} separate pieces where OSM has ${z.osmParts}`, z.sceneParts / z.osmParts / 10)
    const H = z.hierarchy
    if (H && H.sceneMajorToMinor !== null && H.osmMajorToMinor) {
      if (H.sceneMajorToMinor < Z.sameWidthRatio) cap(caps, 1, `all roads the same width within ${z.radiusM} m: ${H.busyGroup ?? 'major'} roads ×${H.sceneMajorToMinor} the residential width (OSM ×${H.osmMajorToMinor})`, 1)
      else {
        const share = Math.min(1, (H.sceneMajorToMinor - 1) / Math.max(0.01, H.osmMajorToMinor - 1))
        const hl = climb(share, Z.hierarchyShare)
        if (hl < 4 && share < Z.hierarchyShare[0][0]) cap(caps, hl, `road hierarchy flat within ${z.radiusM} m: ${H.busyGroup ?? 'major'} roads ×${H.sceneMajorToMinor} the residential width, OSM ×${H.osmMajorToMinor}`, 1 - share)
      }
      if (H.widthErrorMedianPct > Z.widthErrorPct[0][0]) cap(caps, H.widthErrorMedianPct > Z.widthErrorPct[1][0] ? 1 : 2, `road widths within ${z.radiusM} m ${H.widthErrorMedianPct} % off the OSM width (tagged, lanes × 3.25 m or class) per way, median`, H.widthErrorMedianPct / 100)
    }
    const S = z.junctionSurface
    if (S && S.badPct > Z.junctionBadPct[0][0]) cap(caps, climb(-S.badPct, Z.junctionBadPct.map(([v, l]) => [-v, l])), `junctions not one surface within ${z.radiusM} m: ${S.badPct} % of ${S.measured} simple junctions (notched corners, missing junction fill ${S.notchPct} %; markings running through ${S.paintThroughPct} %)`, S.badPct / 100)
  }
  const F = R.furniture ?? {}
  const furniture = (label, osmCount, recall, size) => {
    if (osmCount < Z.minOsmItems || recall === null || recall === undefined) return
    const lvl = climb(recall, Z.furnitureRecall)
    if (recall < Z.furnitureRecall[0][0]) cap(caps, lvl, `${label}: ${Math.round(recall * 100)} % present of ${osmCount} in OSM`, size)
  }
  furniture(`traffic signals missing at signalised junctions (scene ${F.signals?.scene ?? 0} signals)`, F.signals?.osmJunctions ?? 0, F.signals?.recall, 1 - (F.signals?.recall ?? 0))
  furniture('painted crossings within 500 m', F.crossings?.osm ?? 0, F.crossings?.recall, 1 - (F.crossings?.recall ?? 0))
  if ((F.tram?.osmKm ?? 0) >= Z.minTramKm && F.tram.coverage !== null) {
    const lvl = climb(F.tram.coverage, Z.furnitureRecall)
    if (F.tram.coverage < Z.furnitureRecall[0][0]) cap(caps, lvl, `tram tracks: ${Math.round(F.tram.coverage * 100)} % of ${F.tram.osmKm} km of OSM tram line drawn`, 1 - F.tram.coverage)
  }
  for (const c of caps) measured = Math.min(measured, c.level)
  return { measured, caps }
}

export function scoreCompleteness(ev) {
  const caps = []
  const H = ev.horizon
  let measured = null
  if (!H) cap(caps, 2, 'horizon sweep not measured')
  else {
    const bad = (H.visibleGapPct ?? 0) + (H.floatingPct ?? 0)
    measured = ladder(bad, [[1, 4], [3, 3], [10, 2], [25, 1]])
    if ((H.holePct ?? 0) > 1) measured = Math.min(measured, (H.holePct ?? 0) > 10 ? 2 : 3)
    const where = (k) => (H.worst ?? []).filter((w) => w.kind === k).slice(0, 3).map((w) => `${w.from}–${w.to}°`).join(', ')
    const parts = [
      H.visibleGapPct > 0 ? `open sky where OSM has hills or a skyline in ${H.visibleGapPct} % of bearings (${where('gap')})` : null,
      H.floatingPct > 0 ? `band pieces hanging in the sky (bottom ≥ 1° above the ground line) in ${H.floatingPct} % (${where('floating')})` : null,
      H.holePct > 1 ? `sky through holes in the band in ${H.holePct} % (${where('holes')})` : null
    ].filter(Boolean)
    if (parts.length && measured < 4) caps.push({ level: measured, cause: `horizon band over the 360° sweep: ${parts.join('; ')}`, size: r2((bad + (H.holePct ?? 0)) / 100) })
  }
  const g = ev.groundContact
  if (g && (g.floatingTreeCount > 0 || g.outOfTerrainBoundsTrees > 0)) cap(caps, 2, `${g.floatingTreeCount} floating trees, ${g.outOfTerrainBoundsTrees} out of terrain bounds`, 1)
  return { measured, caps }
}

export function scoreStability(ev) {
  const caps = []
  const s = ev.stability
  if (!s) return { measured: null, caps: [{ level: 2, cause: 'stability tests not run', size: 1 }] }
  if (!s.ok) return { measured: 1, caps: [{ level: 1, cause: `render-stability tests fail: ${s.failed ?? 'see log'}`, size: 1 }] }
  cap(caps, 3, 'V5 border capture (frame diff across the 0.5 km and 2 km borders) is not automated yet; tests alone cap stability at 3', 0)
  return { measured: 4, caps }
}

/** Per-shot numbers over all runs: mean and spread (max − min). */
export function summariseRuns(runs) {
  const byShot = new Map()
  for (const run of runs) for (const s of run.shots ?? []) {
    if (!byShot.has(s.id)) byShot.set(s.id, { id: s.id, camera: s.camera, rows: [] })
    byShot.get(s.id).rows.push(s)
  }
  const stat = (rows, k) => {
    const v = rows.map((r) => r[k]).filter((x) => typeof x === 'number')
    return { mean: r2(mean(v)), spread: v.length ? r2(Math.max(...v) - Math.min(...v)) : null, max: v.length ? Math.max(...v) : null }
  }
  return [...byShot.values()].map(({ id, camera, rows }) => ({
    id,
    camera,
    runs: rows.length,
    triangles: stat(rows, 'triangles'),
    drawCalls: stat(rows, 'drawCalls'),
    fps: stat(rows, 'fps'),
    avgMs: stat(rows, 'avgMs'),
    p95Ms: stat(rows, 'p95Ms'),
    maxMs: stat(rows, 'maxMs')
  }))
}

export const ROUTE_COVERAGE = { kinds: ['city', 'approach', 'mountains', 'open'], countries: 2 }

/** Frame-time stability on route runs (verify-route-stability.mjs). Triangles and draw calls are diagnostics only. */
export function scorePerformance(ev) {
  const caps = []
  const segs = ev.perf?.route?.segments ?? []
  if (!segs.length) return { measured: null, caps: [{ level: 2, cause: 'route stability run not measured', size: 1 }] }
  const measured = Math.min(4, ...segs.map((s) => s.level))
  for (const s of [...segs].sort((x, y) => x.level - y.level).filter((s) => s.level < 4).slice(0, 3))
    caps.push({ level: s.level, cause: `${s.label} (${s.station}, ${s.country}): ${s.why}`, size: r2(4 - s.level) })
  const kinds = new Set(segs.map((s) => s.kind))
  const missing = ROUTE_COVERAGE.kinds.filter((k) => !kinds.has(k))
  const countries = new Set(segs.map((s) => s.country)).size
  if (missing.length) cap(caps, 3, `route run misses ${missing.join(', ')} segments`, missing.length)
  if (countries < ROUTE_COVERAGE.countries) cap(caps, 3, `route run covers ${countries} country, needs ${ROUTE_COVERAGE.countries}`, 1)
  const errs = [...(ev.perf?.errors ?? []), ...(ev.perf.route.errors ?? [])]
  if (errs.length) cap(caps, 2, `${errs.length} console or page errors`, 1)
  return { measured, caps }
}

/**
 * Judge answers: { judge, items: { <itemId>: { real?: 'A'|'B', scores: { A: {dim: 0-4}, B?: {...} } } } }.
 * The key maps each item to { A: 'render'|'photo', B?: ... }. A judge who scores the real photos below 3 on
 * average is dropped (they do not use the scale). Agreement: share of judge pairs within one level.
 * `carried` ({ <shot>: { <dim>: score } }) holds the earlier judged score of each shot left out of the pack because
 * its render did not change (see UNCHANGED_SHOT_MAX_DIFF); it counts as one more render item for every kept judge.
 * `perShot` gives each shot's median render score over the kept judges, so the next run can carry it.
 * A dimension's judged score is the median of those per-shot medians (carried shots included), not the median of
 * per-judge means: per-judge means moved a score across a rounding edge although no shot's median changed.
 */
export function scoreJudges(key, answers, judged = JUDGED, { carried = {} } = {}) {
  const kept = []
  const dropped = []
  for (const a of answers) {
    const photo = []
    for (const [item, ans] of Object.entries(a.items ?? {})) {
      const k = key[item]
      if (!k) continue
      for (const side of ['A', 'B']) if (k[side] === 'photo' && ans.scores?.[side]) photo.push(...judged.map((d) => ans.scores[side][d]).filter((v) => typeof v === 'number'))
    }
    const pm = mean(photo)
    if (pm !== null && pm < 3) dropped.push({ judge: a.judge, photoMean: r2(pm) })
    else kept.push(a)
  }
  const shotMedians = {}
  for (const [item, k] of Object.entries(key)) {
    const side = ['A', 'B'].find((x) => k[x] === 'render')
    if (!side) continue
    const shotDims = {}
    for (const d of judged) {
      const vals = kept.map((a) => a.items?.[item]?.scores?.[side]?.[d]).filter((v) => typeof v === 'number')
      if (vals.length) shotDims[d] = r2(median(vals))
    }
    shotMedians[k.shot ?? item] = shotDims
  }
  for (const [shot, c] of Object.entries(carried)) shotMedians[shot] = c
  const dims = {}
  for (const d of judged) {
    const shotVals = Object.values(shotMedians).map((m) => m?.[d]).filter((v) => typeof v === 'number')
    const perJudge = []
    const photoPerJudge = []
    for (const a of kept) {
      const r = []
      const p = []
      for (const [item, ans] of Object.entries(a.items ?? {})) {
        const k = key[item]
        if (!k) continue
        for (const side of ['A', 'B']) {
          const v = ans.scores?.[side]?.[d]
          if (typeof v !== 'number') continue
          if (k[side] === 'render') r.push(v)
          else if (k[side] === 'photo') p.push(v)
        }
      }
      for (const c of Object.values(carried)) if (typeof c?.[d] === 'number') r.push(c[d])
      if (r.length) perJudge.push(mean(r))
      if (p.length) photoPerJudge.push(mean(p))
    }
    let pairs = 0
    let agree = 0
    for (let i = 0; i < perJudge.length; i++) for (let j = i + 1; j < perJudge.length; j++) {
      pairs++
      if (Math.abs(perJudge[i] - perJudge[j]) <= 1) agree++
    }
    dims[d] = {
      median: shotVals.length ? r2(median(shotVals)) : null,
      perJudge: perJudge.map(r2),
      photoMedian: photoPerJudge.length ? r2(median(photoPerJudge)) : null,
      agreement: pairs ? r2(agree / pairs) : null
    }
  }
  let realTotal = 0
  let realRight = 0
  for (const a of kept)
    for (const [item, ans] of Object.entries(a.items ?? {})) {
      const k = key[item]
      if (!k?.B || !ans.real) continue
      realTotal++
      if (k[ans.real] === 'photo') realRight++
    }
  const perShot = {}
  for (const k of Object.values(key)) if (k.shot && ['A', 'B'].some((x) => k[x] === 'render')) perShot[k.shot] = { dims: shotMedians[k.shot] }
  for (const [shot, c] of Object.entries(carried)) perShot[shot] = { dims: c, carried: true }
  return { judges: kept.length, dropped, dims, photoSpotted: realTotal ? r2(realRight / realTotal) : null, perShot }
}

/**
 * A shot whose render differs from the baseline render by less than this mean absolute difference (0–255 levels per
 * channel) keeps its earlier judged score and is not judged again: judges gave unchanged renders different scores from
 * run to run, and that noise blocked merges. Unchanged train shots measure 0–0.17; a cabin wall change that the judges
 * can see measured 0.57–0.91 on the window shots, so the limit sits well below that.
 */
export const UNCHANGED_SHOT_MAX_DIFF = 0.3

/** The earlier judged scores to carry for shots whose render did not change, from the baseline scorecard. */
export function carriedJudgeScores(baselineJudges, diffs) {
  const out = {}
  const per = baselineJudges?.perShot ?? {}
  for (const [shot, diff] of Object.entries(diffs)) {
    if (typeof diff !== 'number' || diff >= UNCHANGED_SHOT_MAX_DIFF) continue
    if (per[shot]?.dims && Object.keys(per[shot].dims).length) out[shot] = per[shot].dims
  }
  return out
}

const SCORERS = { fidelity: scoreFidelity, detail: scoreDetail, richness: scoreRichness, material: scoreMaterial, roads: scoreRoads, completeness: scoreCompleteness, stability: scoreStability, performance: scorePerformance }

export function scoreLandscape(ev, { baseline = null } = {}) {
  return combineScores(ev, LANDSCAPE_DIMENSIONS, SCORERS, { baseline })
}

/** One scorecard from per-dimension scorers: the score is the lowest of measured, judged and every cap. */
export function combineScores(ev, dimensions, scorers, { baseline = null, profile = 'landscape' } = {}) {
  const judges = ev.judges ?? null
  const dims = dimensions.map((d) => {
    const { measured, caps } = scorers[d.id](ev)
    const judged = judges?.dims?.[d.id]?.median ?? null
    const candidates = [measured, judged !== null ? Math.round(judged) : null, ...caps.map((c) => c.level)].filter((v) => v !== null && v !== undefined)
    const score = candidates.length && (measured !== null || judged !== null || caps.length) ? Math.max(0, Math.min(4, ...candidates)) : null
    const binding = caps.filter((c) => c.level === score && score < 4)
    return {
      id: d.id,
      name: d.name,
      blocksMerge: d.blocksMerge,
      score,
      measured,
      judged,
      gap: score === null ? TARGET : Math.max(0, TARGET - score),
      toPhoto: score === null ? 4 : 4 - score,
      caps,
      binding
    }
  })
  let causes = dims
    .flatMap((d) => d.caps.filter((c) => c.level < TARGET).map((c) => ({ dimension: d.id, lost: TARGET - c.level, ...c })))
    .sort((a, b) => b.lost - a.lost || b.size - a.size)
  if (ev.frameShare) causes = rankByFrameShare([...causes, ...judgedCauses(judges?.notes, dims, TARGET, profile)], ev.frameShare, profile)
  const regressions = baseline
    ? dims.filter((d) => {
        const b = baseline.dimensions?.find((x) => x.id === d.id)
        return b && b.score !== null && d.score !== null && d.score < b.score
      }).map((d) => d.id)
    : []
  const accepted = dims.every((d) => d.score !== null && d.score >= TARGET)
  const mergeBlockedBy = [...dims.filter((d) => d.blocksMerge && (d.score === null || d.score < TARGET)).map((d) => d.id), ...regressions.map((id) => `${id} (regressed)`)]
  return {
    target: TARGET,
    dimensions: dims,
    totalGap: dims.reduce((a, d) => a + d.gap, 0),
    accepted,
    mergeBlockedBy,
    frameShareVersion: ev.frameShare?.version ?? null,
    topCauses: causes.slice(0, 3),
    allCauses: causes
  }
}
