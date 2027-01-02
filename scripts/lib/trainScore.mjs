// Scorecard rules for the train profile of the landscape-acceptance skill (.agents/skills/train-acceptance/SKILL.md).
// Same scale, judges and combine rule as scenery (landscapeScore.mjs); only the evidence and the caps differ.
// Every number the train verdict uses is in this file.

import { DIMENSIONS, LIMITS, combineScores, summariseRuns } from './landscapeScore.mjs'

export { DIMENSIONS, TARGET, JUDGED, scoreJudges, summariseRuns } from './landscapeScore.mjs'

/** Interior shots whose reference photos are framed like the render (cabin fills both), so colour and edges compare. */
export const AUTO_REF_SHOTS = ['seat-day', 'aisle', 'table']
/** Shots that need a reference photo for fidelity; dusk and night are judged on light, not likeness. */
export const FIDELITY_SHOTS = ['seat-day', 'aisle', 'window', 'table', 'ext-front', 'ext-side', 'bogie', 'roof', 'passing', 'passing-cr220j', 'passing-avelia-liberty', 'passing-tgv-m']
export const INTERIOR_SHOTS = ['seat-day', 'seat-dusk', 'seat-night', 'aisle', 'window', 'table']
export const NIGHT_SHOTS = ['seat-dusk', 'seat-night']

/** A box proxy: an untextured mesh this simple, drawn this often. */
const PROXY_TRIS = 12
const PROXY_NAME = /proxy|far_|_far|fallback|\blod\d?\b/i
const GLASS = /glass|glaz|window_pane/i
const EMISSIVE_ONLY = /glow|lamp_core|led|emissive|lightbar|screen|display|pid/i

const r2 = (v) => (v === null || v === undefined ? null : Math.round(v * 100) / 100)
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
const pct = (v) => Math.round(v * 100)

function cap(list, level, cause, size = 1) {
  list.push({ level, cause, size: r2(size) })
}

/** Cabin rows: the carriage the player sits in, without glass and pure light sources (they carry no surface). */
export function cabinRows(ev) {
  return (ev.materials ?? []).filter((r) => r.layer === 'player-active' && !GLASS.test(r.material) && !EMISSIVE_ONLY.test(r.material))
}

function share(rows, test) {
  const total = rows.reduce((a, r) => a + r.triangles, 0)
  if (!total) return null
  return rows.filter(test).reduce((a, r) => a + r.triangles, 0) / total
}

function autoRefs(ev) {
  return (ev.refs ?? []).filter((r) => AUTO_REF_SHOTS.includes(r.shot) && r.colourDist !== null && r.colourDist !== undefined)
}

export function scoreFidelity(ev) {
  const caps = []
  const refs = ev.refShots ?? {}
  const missing = FIDELITY_SHOTS.filter((s) => !(refs[s] > 0))
  if (missing.length) cap(caps, 3, `no reference photo of the real train for ${missing.join(', ')}: fidelity there is unmeasured`, missing.length / FIDELITY_SHOTS.length)
  const excess = colourExcess(ev)
  if (excess !== null) {
    if (excess > 0.2) cap(caps, 2, `cabin colours sit ${r2(excess)} further from the reference photos than the photos sit from each other (≤ 0.10 to pass)`, excess - 0.1)
    else if (excess > 0.1) cap(caps, 3, `cabin colours sit ${r2(excess)} further from the reference photos than the photos sit from each other (≤ 0.05 for 4)`, excess - 0.05)
  }
  return { measured: null, caps }
}

/**
 * Render-to-photo colour distance minus the photo-to-photo distance of the same shot (two real photos of one cabin
 * differ by 0.24–0.56 on v2.4.27's picks, so a fixed 0.30 bar would fail the photos themselves). Mean over shots.
 */
export function colourExcess(ev) {
  const per = AUTO_REF_SHOTS.map((shot) => {
    const rows = autoRefs(ev).filter((r) => r.shot === shot)
    const noise = ev.refNoise?.[shot] ?? ev.refNoise?.all ?? null
    return rows.length && noise !== null ? mean(rows.map((r) => r.colourDist)) - noise : null
  }).filter((v) => v !== null)
  return per.length ? mean(per) : null
}

/** Box stand-ins for whole cars (named proxy, far, fallback or LOD), not small box-shaped parts such as a battery box. */
export function proxyRows(ev) {
  return (ev.materials ?? []).filter((r) => r.trisPerInstance > 0 && r.trisPerInstance <= PROXY_TRIS && !r.maps.length && PROXY_NAME.test(r.material))
}

export function scoreDetail(ev) {
  const caps = []
  const cabin = cabinRows(ev)
  const textured = share(cabin, (r) => r.maps.length > 0)
  if (textured !== null) {
    if (textured < 0.25) cap(caps, 1, `${pct(1 - textured)} % of the cabin triangles sample no texture or normal map: flat colour surfaces`, 1 - textured)
    else if (textured < 0.6) cap(caps, 2, `only ${pct(textured)} % of the cabin triangles sample a texture or normal map (≥ 60 % to pass)`, 0.6 - textured)
  }
  const px = proxyRows(ev)
  if (px.length) {
    const n = px.reduce((a, r) => a + r.instances, 0)
    cap(caps, 1, `${n} box proxies in view (${px.slice(0, 3).map((r) => `${r.layer}/${r.material}: ${r.trisPerInstance} triangles × ${r.instances}`).join('; ')})`, n / 100)
  }
  const ratios = autoRefs(ev).map((r) => r.edgeRatio).filter((v) => v !== null && v !== undefined)
  if (ratios.length) {
    const er = mean(ratios)
    if (er < 0.5) cap(caps, 2, `cabin edge density ${r2(er)} × the reference photos (detail proxy, ≥ 0.75 to pass)`, 0.75 - er)
    else if (er < 0.75) cap(caps, 3, `cabin edge density ${r2(er)} × the reference photos`, 0.75 - er)
  }
  return { measured: null, caps }
}

export function scoreRichness(ev) {
  const caps = []
  const ratios = autoRefs(ev).map((r) => r.paletteRatio).filter((v) => v !== null && v !== undefined)
  if (ratios.length) {
    const pr = mean(ratios)
    if (pr < 0.5) cap(caps, 2, `cabin colour variety ${r2(pr)} × the reference photos (palette bins)`, 0.75 - pr)
    else if (pr < 0.75) cap(caps, 3, `cabin colour variety ${r2(pr)} × the reference photos (palette bins)`, 0.75 - pr)
  }
  return { measured: null, caps }
}

/** Material and light, after the ground-scene-realism skill: plastic look, glass, contact shadow, dark detail. */
export function scoreMaterial(ev) {
  const caps = []
  const cabin = cabinRows(ev)
  const rough = share(cabin, (r) => r.maps.some((m) => /rough|normal|bump/i.test(m)))
  if (rough !== null && rough < 0.3) cap(caps, 2, `${pct(1 - rough)} % of the cabin triangles have no roughness or normal variation: one uniform sheen reads as plastic`, 1 - rough)
  else if (rough !== null && rough < 0.6) cap(caps, 3, `${pct(1 - rough)} % of the cabin triangles have no roughness or normal variation`, 0.6 - rough)
  const shadowed = cabin.length ? cabin.reduce((a, r) => a + (r.receiveShadowTriangles ?? 0), 0) / Math.max(1, cabin.reduce((a, r) => a + r.triangles, 0)) : null
  const ao = share(cabin, (r) => r.maps.some((m) => /ao/i.test(m)))
  if (shadowed !== null && shadowed < 0.3 && (ao ?? 0) < 0.3) cap(caps, 2, `only ${pct(shadowed)} % of the cabin triangles receive shadows and ${pct(ao ?? 0)} % carry an AO map: no contact shadow under seats, tables and props`, 0.3 - shadowed)
  for (const n of (ev.light ?? []).filter((l) => NIGHT_SHOTS.includes(l.shot))) {
    if (n.crushedPct > 25) cap(caps, 2, `${n.shot}: ${n.crushedPct} % of the cabin pixels are crushed black (dark detail lost)`, n.crushedPct / 100)
    else if (n.crushedPct > 10) cap(caps, 3, `${n.shot}: ${n.crushedPct} % of the cabin pixels are crushed black`, n.crushedPct / 100)
    if (n.blownPct > 8) cap(caps, 2, `${n.shot}: ${n.blownPct} % of the cabin pixels are blown white (light sources clip)`, n.blownPct / 100)
  }
  return { measured: null, caps }
}

export function scoreCompleteness(ev) {
  const caps = []
  const gate = ev.interiors
  if (!gate) cap(caps, 2, 'static interior gate (check-interiors) not run')
  else if (!gate.ok) cap(caps, 1, `static interior gate fails: ${gate.detail ?? 'see log'} (floating or buried props, missing sockets)`, 1)
  const occluded = (ev.viewpoints ?? []).filter((v) => v.occluded)
  if (occluded.length) cap(caps, 2, `camera blocked by an opaque mesh closer than 0.55 m in ${occluded.map((v) => `${v.shot} (${v.hit})`).join(', ')}`, occluded.length / 6)
  const measured = caps.length ? null : 3
  if (measured === 3) cap(caps, 3, 'gaps, seams, z-fighting and light leaks are not measured automatically; the judges decide above 3', 0)
  return { measured, caps }
}

export function scoreStability(ev) {
  const caps = []
  const s = ev.stability
  if (!s) return { measured: null, caps: [{ level: 2, cause: 'stability tests not run', size: 1 }] }
  if (!s.ok) return { measured: 1, caps: [{ level: 1, cause: `train stability tests fail: ${s.failed ?? 'see log'}`, size: 1 }] }
  const sweep = ev.partsSweep
  if (!sweep) cap(caps, 2, 'live LOD sweep (visible train parts against camera distance) not run')
  else {
    for (const [who, rows] of Object.entries(sweep)) {
      const changed = rows.filter((r) => r.changed)
      if (changed.length) cap(caps, 1, `${who} train swaps parts with camera distance (${changed.map((r) => `${r.label}: −${r.lost.slice(0, 3).join(', ')}${r.added.length ? ` +${r.added.slice(0, 3).join(', ')}` : ''}`).join('; ')})`, changed.length / rows.length)
    }
  }
  cap(caps, 3, 'frame-to-frame pop check during a passing encounter is not automated; tests and the live sweep cap stability at 3', 0)
  return { measured: 4, caps }
}

/** Note level for the train's own triangles in one view (player's consist plus the passing train). Reported only. */
export const TRAIN_TRIANGLES = 425_000
/** The budget of a frame that leaves room for slower machines; 60 fps needs 16.7 ms. */
export const GPU_BUDGET_MS = 22.2

/** Per-shot stats over runs, with the uncapped GPU frame time next to the capped numbers. */
export function summariseTrainRuns(runs) {
  // realFps reads 0 when a camera-mode switch resets the profile window mid-sample; the frame deltas stay valid.
  runs = runs.map((r) => ({ ...r, shots: (r.shots ?? []).map((s) => (s.fps > 0 || !(s.avgMs > 0) ? s : { ...s, fps: r2(1000 / s.avgMs) })) }))
  const base = summariseRuns(runs)
  const stat = (id, k) => {
    const v = runs.flatMap((r) => r.shots ?? []).filter((s) => s.id === id).map((s) => s[k]).filter((x) => typeof x === 'number')
    return { mean: r2(mean(v)), spread: v.length ? r2(Math.max(...v) - Math.min(...v)) : null, max: v.length ? Math.max(...v) : null }
  }
  return base.map((s) => ({ ...s, gpuAvgMs: stat(s.id, 'gpuAvgMs'), gpuP95Ms: stat(s.id, 'gpuP95Ms') }))
}

/**
 * Whole frame, measured: a steady 60 fps at the step, draw calls, and the uncapped frame time (vsync off, no cap), which
 * is the real GPU cost. Triangle counts are only a proxy for that cost, so they are reported, not capped.
 */
export function scorePerformance(ev) {
  const caps = []
  const shots = ev.perf?.shots ?? []
  if (!shots.length) return { measured: null, caps: [{ level: 2, cause: 'performance not measured', size: 1 }] }
  let worst = 0
  const over = []
  for (const s of shots) {
    const checks = [
      ['uncapped avg frame', (s.gpuAvgMs?.max ?? 0) / GPU_BUDGET_MS],
      ['uncapped p95 frame', (s.gpuP95Ms?.max ?? 0) / LIMITS.p95Ms],
      ['draw calls', s.drawCalls.max / LIMITS.drawCalls],
      ['max frame', s.maxMs.max / LIMITS.maxMs]
    ]
    for (const [k, ratio] of checks) {
      worst = Math.max(worst, ratio)
      if (ratio > 1) over.push({ shot: s.id, k, ratio })
    }
  }
  if (shots.some((s) => s.gpuAvgMs?.max === null || s.gpuAvgMs?.max === undefined)) cap(caps, 3, 'uncapped frame time not measured', 0)
  const fpsLow = shots.filter((s) => s.fps.mean !== null && s.fps.mean < 57)
  const tight = shots.every((s) => (s.gpuAvgMs?.max ?? Infinity) <= GPU_BUDGET_MS * 0.85 && s.drawCalls.max <= LIMITS.drawCalls * 0.85)
  let measured = worst <= 1 ? (tight ? 4 : 3) : worst <= 1.1 ? 2 : worst <= 1.25 ? 1 : 0
  for (const o of over.sort((a, b) => b.ratio - a.ratio).slice(0, 3)) caps.push({ level: measured, cause: `${o.shot}: ${o.k} ${r2(o.ratio)} × the limit`, size: r2(o.ratio - 1) })
  if (fpsLow.length) cap(caps, 2, `below a steady 60 fps in ${fpsLow.map((s) => `${s.id} (${s.fps.mean})`).join(', ')}`, fpsLow.length / shots.length)
  if (ev.perf?.runs < 2) cap(caps, 3, 'one run is not a number: use --runs 3 for the spread', 0)
  if (ev.perf?.budgets && !ev.perf.budgets.ok) cap(caps, 2, `check:budgets fails: ${ev.perf.budgets.detail}`, 1)
  if ((ev.perf?.errors ?? []).length) cap(caps, 2, `${ev.perf.errors.length} console or page errors`, 1)
  return { measured: Math.min(measured, 4), caps }
}

/** Whole-frame triangles over the scenery limit: reported in the scorecard for the landscape owner, not a train cap. */
export function sceneryOverBudget(ev) {
  return (ev.perf?.shots ?? []).filter((s) => s.triangles.max > LIMITS.triangles).map((s) => ({ shot: s.id, triangles: s.triangles.max, ratio: r2(s.triangles.max / LIMITS.triangles) }))
}

/** Visible part lists per camera distance → rows that differ from the closest one (a LOD swap or a dropped part). */
export function compareParts(samples) {
  const ref = samples.find((s) => s.parts.length)
  if (!ref) return []
  const base = new Set(ref.parts)
  return samples
    .filter((s) => s.parts.length)
    .map((s) => {
      const now = new Set(s.parts)
      const lost = [...base].filter((p) => !now.has(p))
      const added = [...now].filter((p) => !base.has(p))
      return { label: s.label, parts: s.parts.length, lost, added, changed: lost.length > 0 || added.length > 0 }
    })
}

/** Share of crushed (luma < 5) and blown (luma > 250) pixels, and the mean luma, of an RGBA image (inside `mask`). */
export function lightStats(img, mask = null) {
  let crushed = 0
  let blown = 0
  let sum = 0
  let n = 0
  for (let p = 0, i = 0; p < img.w * img.h; p++, i += 4) {
    if (mask && !mask[p]) continue
    n++
    const l = 0.2126 * img.data[i] + 0.7152 * img.data[i + 1] + 0.0722 * img.data[i + 2]
    sum += l
    if (l < 5) crushed++
    else if (l > 250) blown++
  }
  if (!n) return { crushedPct: null, blownPct: null, meanLuma: null }
  return { crushedPct: r2((crushed / n) * 100), blownPct: r2((blown / n) * 100), meanLuma: r2(sum / n) }
}

const SCORERS = { fidelity: scoreFidelity, detail: scoreDetail, richness: scoreRichness, material: scoreMaterial, completeness: scoreCompleteness, stability: scoreStability, performance: scorePerformance }

export function scoreTrain(ev, { baseline = null } = {}) {
  return combineScores(ev, DIMENSIONS, SCORERS, { baseline, profile: 'train' })
}
