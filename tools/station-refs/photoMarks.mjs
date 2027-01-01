#!/usr/bin/env node
/**
 * Reads the paint and the kerbs of the streets beside an open leg from the national aerial photo (tools/scene/paint.mjs) and brings
 * the streets of the game to their place: paint lies on the street, kerbs lie at its edges.
 *
 *   node tools/station-refs/photoMarks.mjs <leg> [--from KM] [--to KM] [--reach M] [--read]
 *
 * `--read` only reads the photo, kilometre by kilometre, into the cache outside the repository, so that several runs can share a leg.
 * Without it the missing kilometres are read too, and `photo.ts` is written beside the `roads.ts` of the leg.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import { readPaint } from '../scene/paint.mjs'
import { joinLines, moveKm, runs } from '../scene/paintFit.mjs'
import { legName, openPlace, openScene, planAt } from '../scene/place.mjs'
import { aerial } from '../scene/refs.mjs'
import { cachePath, readCache, writeCache } from './lib/http.mjs'
import { ROOT } from './lib/paths.mjs'

const [name] = process.argv.slice(2), option = (key, or) => { const i = process.argv.indexOf(`--${key}`); return i < 0 ? or : Number(process.argv[i + 1]) }
if (!name || name.startsWith('--')) throw new Error('usage: photoMarks.mjs <leg> [--from KM] [--to KM] [--reach M] [--read]')
const VERSION = 3, CORE_M = 50, RIM_M = 15, PER_M = 10, LAST_CLS = 5, ASIDE_M = 5, WORST_PX_M = 0.3
const BOSTON = { 'boston-south-allston': 'west', 'boston-south-portland-me': 'north' }
const reach = option('reach', 200), readOnly = process.argv.includes('--read'), scene = await openScene(name), { world: { m }, leg } = scene
const ends = [leg.fromS, leg.toS].map((s) => leg.fromStop(s) / 1_000).sort((a, b) => a - b), from = Math.max(ends[0], option('from', ends[0])), to = Math.min(ends[1], option('to', ends[1]))

/** The photo of one kilometre: lines, crossings and how well the road shows, in metres ahead and left of its middle. */
async function readKm(km) {
  const path = cachePath('photo-marks', `v${VERSION},${legName(leg)},${km.toFixed(2)},${reach}`), kept = readCache(path)
  if (kept) return kept
  const place = await openPlace(scene, km, 0, 500 + RIM_M), out = { ok: place.fit.ok, fit: place.fit, lines: [], zebras: [], bits: [], arrows: [], seen: [], source: null }
  if (!place.fit.ok) { writeCache(path, out); return out }
  const streets = place.plan.streets.filter((s) => s.cls <= LAST_CLS).map((s) => ({ halfM: s.halfM, points: s.points.map(place.plan.toPicture) })), H = CORE_M + RIM_M, size = 2 * H * PER_M
  for (let u = -500 + CORE_M; u < 500; u += 2 * CORE_M) for (let v = -reach + CORE_M; v < reach + CORE_M; v += 2 * CORE_M) {
    const px = ([a, l]) => [(H - (l - v)) * PER_M, (H - (a - u)) * PER_M], back = ([x, y]) => [u + H - y / PER_M, v + H - x / PER_M]
    const here = streets.filter((s) => s.points.some((p, i) => i && crosses(s.points[i - 1], p, u, v, CORE_M + 2)))
    if (!here.length) continue
    const air = await aerial(scene.countries, ([a, l]) => place.toLatLon(place.plan.fromPicture([a + u, l + v])), H, size)
    if (!air.source.mayPublish || (156_543 * 0.72) / 2 ** air.source.zoom > WORST_PX_M) continue
    out.source ??= air.source
    const zone = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%"/>${here.map((s) => `<polyline points="${s.points.map((q) => px(q).join()).join(' ')}" fill="none" stroke="#fff" stroke-linejoin="round" stroke-width="${(s.halfM + ASIDE_M) * 2 * PER_M}"/>`).join('')}</svg>`)).extractChannel(0).raw().toBuffer()
    const raw = await sharp(air.image).removeAlpha().raw().toBuffer({ resolveWithObject: true }), paint = readPaint({ data: raw.data, size, channels: raw.info.channels }, PER_M, (x, y) => zone[y * size + x] > 128)
    const core = ([a, l]) => Math.abs(a - u) <= CORE_M && Math.abs(l - v) <= CORE_M, short = (p) => p.map((q) => q.map((x) => Math.round(x * 100) / 100))
    for (const l of paint.lines) {
      let run = []
      const close = () => { if (run.length > 1) out.lines.push({ points: short(run), kerb: l.kerb, yellow: l.yellow, fill: +l.fill.toFixed(2), dashM: +l.dashM.toFixed(1), gapM: +l.gapM.toFixed(1), widthM: +l.widthM.toFixed(2), over: Math.round(l.beside.over), lane: l.beside.lane.map(Number) }); run = [] }
      for (const q of dense(l.points.map(back))) { if (core(q)) run.push(q); else close() }
      close()
    }
    for (const z of paint.zebras) { const a = back(z.from), b = back(z.to); if (core([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])) out.zebras.push({ from: short([a])[0], to: short([b])[0], deepM: +z.deepM.toFixed(1), pitchM: +z.pitchM.toFixed(2), count: z.count, yellow: z.yellow }) }
    for (const b of paint.bits) { const p = b.points.map(back); if (core(p[p.length >> 1])) out.bits.push({ points: short(p), yellow: b.yellow, widthM: +b.widthM.toFixed(2) }) }
    for (const r of paint.arrows) { const at = back(r.at); if (core(at)) out.arrows.push({ at: short([at])[0], way: [-r.way[1], -r.way[0]].map((x) => +x.toFixed(3)), turn: r.turn, lengthM: +r.lengthM.toFixed(1) }) }
    // Calm ground shows its paint: one cell for each five metres.
    for (let a = -CORE_M + 2.5; a < CORE_M; a += 5) for (let l = -CORE_M + 2.5; l < CORE_M; l += 5) { const [x, y] = px([u + a, v + l]).map(Math.floor); if (zone[y * size + x] > 128 && paint.clear(x, y, 2 * PER_M)) out.seen.push([u + a, v + l]) }
  }
  writeCache(path, out)
  return out
}
const TURNS = ['unclear', 'through', 'left', 'right']
/** Distance along the line as the data count it: the game only slides them, a little more or less from street to street. */
function dataPlace(game, data) {
  const own = new Map(data.map((r) => [r.id, r])), steps = game.map((r) => [r.points[0][0], own.get(r.id).points[0][0] - r.points[0][0]]).sort((a, b) => a[0] - b[0])
  return (past) => { let lo = 0, hi = steps.length - 1; while (lo < hi) { const k = (lo + hi) >> 1; if (steps[k][0] < past) lo = k + 1; else hi = k } return past + steps[lo][1] }
}
/** Decimetres, each place from the one before. */
function packed(points, toData) { let a = 0, b = 0; return points.flatMap(([past, right]) => { const p = Math.round(toData(past) * 10), r = Math.round(right * 10), out = [p - a, r - b]; a = p; b = r; return out }) }
/** Leaves out the points that lie on the line between their neighbours. */
function thinned(p, far) {
  if (p.length < 3) return p
  const [a, b] = [p[0], p.at(-1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  let at = 0, most = 0
  p.forEach((q, i) => { const d = Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / l; if (i && i < p.length - 1 && d > most) { most = d; at = i } })
  return most > far ? [...thinned(p.slice(0, at + 1), far), ...thinned(p.slice(at), far).slice(1)] : [a, b]
}
const crosses = (a, b, u, v, r) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10)); for (let i = 0; i <= n; i++) if (Math.abs(a[0] + ((b[0] - a[0]) * i) / n - u) < r + 5 && Math.abs(a[1] + ((b[1] - a[1]) * i) / n - v) < r + 5) return true; return false }
const dense = (p) => p.flatMap((b, i) => { if (!i) return [b]; const a = p[i - 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)); return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n]) })

const kms = []
for (let km = Math.floor(from) + 0.5; km < to; km++) if (km > ends[0] && km < ends[1]) kms.push(km)
const read = new Map()
for (const km of kms) { const t = Date.now(), r = await readKm(km); read.set(km, r); process.stderr.write(`km ${km}: ${r.ok ? `${r.lines.length} lines, ${r.zebras.length} crossings` : 'no fit'}, ${Date.now() - t} ms\n`) }
if (!readOnly) {
  await planAt(scene, kms[0], 10)
  const { towns, toGame } = scene.laid, roads = await towns.line.roads(), out = { lines: [], crossings: [], arrows: [], streets: [], widths: [] }
  const game = m.roads.decodeRoads(roads, toGame).roads, data = m.roads.decodeRoads(roads).roads, toData = dataPlace(game, data)
  const parts = new Map()
  for (const km of kms) {
    if (!read.get(km)?.ok) continue
    const here = await planAt(scene, km, 10), near = [-1, 0, 1].flatMap((d) => (read.get(km + d)?.ok ? [{ d, r: read.get(km + d) }] : [])), views = await Promise.all(near.map(({ d }) => planAt(scene, km + d, 10)))
    const bring = (i) => (q) => { const [a, l] = views[i].plan.fromPicture(q); return here.plan.toPicture([a + near[i].d * 1_000, l]) }
    const got = moveKm({
      lines: near.flatMap(({ r }, i) => r.lines.map((l) => ({ ...l, points: l.points.map(bring(i)) }))), bits: near.flatMap(({ r }, i) => r.bits.map((b) => ({ ...b, points: b.points.map(bring(i)) }))), arrows: near.flatMap(({ r }, i) => r.arrows.map((w) => { const half = w.lengthM / 2, tail = bring(i)([w.at[0] - w.way[0] * half, w.at[1] - w.way[1] * half]), tip = bring(i)([w.at[0] + w.way[0] * half, w.at[1] + w.way[1] * half]); return { ...w, tail, tip, at: bring(i)(w.at) } })),
      zebras: near.flatMap(({ r }, i) => r.zebras.map((z) => ({ ...z, from: bring(i)(z.from), to: bring(i)(z.to) }))), seen: near.flatMap(({ r }, i) => r.seen.map(bring(i))),
      streets: game.filter((r) => r.cls <= LAST_CLS && r.to > here.past - 900 && r.from < here.past + 900 && r.points.some((p) => Math.abs(p[1]) < reach + 60)).map((r) => ({ id: r.id, cls: r.cls, halfM: r.halfM, oneway: r.oneway, junction: r.junction, points: r.points.map(([p, right]) => here.plan.toPicture([(p - here.past) * here.way, -right * here.way])) })),
      fixed: towns.crossings.flatMap((c) => c.kind === 'under' ? [] : [c.points[0], c.points.at(-1)].filter((p) => Math.abs(p.past - here.past) < 1_000).map((p) => here.plan.toPicture([(p.past - here.past) * here.way, -p.lat * here.way])))
    })
    const place = (q) => { const [a, l] = here.plan.fromPicture(q); return [here.past + a * here.way, -l * here.way] }, own = (q) => Math.abs(here.plan.fromPicture(q)[0]) <= 500
    if (process.env.FIT_DEBUG) (out.debug ??= []).push({ km, ...got })
    for (const s of got.streets) { const p = s.points.filter(({ q }) => own(q)).map(({ at, q }) => ({ at, p: place(q) })); if (p.length) { const kept = parts.get(s.id) ?? { half: s.was, moved: false, whole: s.points.length, n: 0, seen: 0, p: [] }; kept.p.push(...p); kept.n += p.length; if (s.photo) kept.seen += p.length; if (s.moved) { kept.half = kept.moved ? Math.max(kept.half, s.halfM) : s.halfM; kept.moved = true } if (own(s.points[s.points.length >> 1].q)) kept.wide = s.wide; parts.set(s.id, kept) } }
    for (const l of got.painted) for (const run of runs(l.points, own)) out.lines.push({ ...l, points: run.map(place) })
    for (const z of got.zebras) if (own([(z.from[0] + z.to[0]) / 2, (z.from[1] + z.to[1]) / 2])) out.crossings.push([z.yellow ? 1 : 0, Math.round(z.deepM * 10), ...packed([place(z.from), place(z.to)], toData)])
    for (const r of got.arrows) if (own(r.at)) out.arrows.push([TURNS.indexOf(r.turn), ...packed([place(r.tail), place(r.tip)], toData)])
  }
  const all = joinLines(out.lines)
  out.lines = all.map((l) => { const solid = l.fill >= 0.6; return [l.yellow ? 1 : 0, Math.round(l.widthM * 100), solid ? 0 : Math.max(3, Math.round(l.dashM * 10)), solid ? 0 : Math.max(3, Math.round(l.gapM * 10)), ...packed(thinned(l.points, 0.08), toData)] })
  for (const [id, s] of parts) {
    const row = [id, Math.round(s.half * 8), s.seen >= s.n / 2 ? 1 : 0]
    // A street that leaves the kilometres of this run keeps its place.
    const first = s.p.reduce((a, b) => (b.at < a.at ? b : a)), last = s.p.reduce((a, b) => (b.at > a.at ? b : a)), own = game.find((r) => r.id === id).points, near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 14
    if (s.moved && near(first.p, own[0]) && near(last.p, own.at(-1))) row.push(...packed(thinned(s.p.sort((a, b) => a.at - b.at).map(({ p }) => p), 0.1), toData))
    else if (!row[2] && !s.moved) continue
    out.streets.push(row)
    if (s.wide && row.length > 3 && Math.max(...s.wide.map((w) => w[1])) - Math.min(...s.wide.map((w) => w[1])) > 0.15) out.widths.push([id, ...s.wide.flatMap(([at, w]) => [Math.round(at * 10), Math.round(w * 20)])])
  }
  out.streets.sort((a, b) => a[0] - b[0])
  process.stderr.write(`${out.lines.length} lines, ${out.crossings.length} crossings, ${out.arrows.length} arrows, ${out.streets.filter((r) => r.length > 3).length} of ${parts.size} streets moved, ${out.streets.filter((r) => r[2]).length} with their own paint\n`)
  if (process.env.FIT_DEBUG) { writeFileSync(process.env.FIT_DEBUG, JSON.stringify(out.debug)); delete out.debug }
  const photo = { roads: m.marks.roadsKey(roads), ...out }, side = BOSTON[legName(leg)], line = scene.laid.towns.line
  const file = side ? join(ROOT, `src/world/boston/portland/towns/${side}Photo.ts`) : join(ROOT, 'src/generated/lines', line.id, 'photo.ts'), type = side ? '../../../stations/roadPhoto' : '../../../world/stations/roadPhoto', source = [...read.values()].find((r) => r.source)?.source
  writeFileSync(file, `// Generated by tools/station-refs/photoMarks.mjs. Photo: ${source?.credit}, ${source?.licence}.\nimport type { RoadPhotoData } from '${type}'\n\nexport const PHOTO: RoadPhotoData = ${JSON.stringify(photo)}\n`)
  console.log(file.slice(ROOT.length + 1), `${Math.round(JSON.stringify(photo).length / 1024)} KB`)
}
await scene.close()
process.exit(0)
