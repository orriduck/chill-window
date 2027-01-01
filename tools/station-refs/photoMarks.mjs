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
import { moveKm, runs } from '../scene/paintFit.mjs'
import { legName, openPlace, openScene, planAt } from '../scene/place.mjs'
import { aerial } from '../scene/refs.mjs'
import { cachePath, readCache, writeCache } from './lib/http.mjs'
import { ROOT } from './lib/paths.mjs'

const [name] = process.argv.slice(2), option = (key, or) => { const i = process.argv.indexOf(`--${key}`); return i < 0 ? or : Number(process.argv[i + 1]) }
if (!name || name.startsWith('--')) throw new Error('usage: photoMarks.mjs <leg> [--from KM] [--to KM] [--reach M] [--read]')
const VERSION = 2, CORE_M = 50, RIM_M = 15, PER_M = 10, LAST_CLS = 5, ASIDE_M = 5, WORST_PX_M = 0.3
const BOSTON = { 'boston-south-allston': 'west', 'boston-south-portland-me': 'north' }
const reach = option('reach', 200), readOnly = process.argv.includes('--read'), scene = await openScene(name), { world: { m }, leg } = scene
const ends = [leg.fromS, leg.toS].map((s) => leg.fromStop(s) / 1_000).sort((a, b) => a - b), from = Math.max(ends[0], option('from', ends[0])), to = Math.min(ends[1], option('to', ends[1]))

/** The photo of one kilometre: lines, crossings and how well the road shows, in metres ahead and left of its middle. */
async function readKm(km) {
  const path = cachePath('photo-marks', `v${VERSION},${legName(leg)},${km.toFixed(2)},${reach}`), kept = readCache(path)
  if (kept) return kept
  const place = await openPlace(scene, km, 0, 500 + RIM_M), out = { ok: place.fit.ok, fit: place.fit, lines: [], zebras: [], seen: [], source: null }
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
    // Calm ground shows its paint: one cell for each five metres.
    for (let a = -CORE_M + 2.5; a < CORE_M; a += 5) for (let l = -CORE_M + 2.5; l < CORE_M; l += 5) { const [x, y] = px([u + a, v + l]).map(Math.floor); if (zone[y * size + x] > 128 && paint.clear(x, y, 2 * PER_M)) out.seen.push([u + a, v + l]) }
  }
  writeCache(path, out)
  return out
}
const crosses = (a, b, u, v, r) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10)); for (let i = 0; i <= n; i++) if (Math.abs(a[0] + ((b[0] - a[0]) * i) / n - u) < r + 5 && Math.abs(a[1] + ((b[1] - a[1]) * i) / n - v) < r + 5) return true; return false }
const dense = (p) => p.flatMap((b, i) => { if (!i) return [b]; const a = p[i - 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)); return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n]) })

const kms = []
for (let km = Math.floor(from) + 0.5; km < to; km++) if (km > ends[0] && km < ends[1]) kms.push(km)
const read = new Map()
for (const km of kms) { const t = Date.now(), r = await readKm(km); read.set(km, r); process.stderr.write(`km ${km}: ${r.ok ? `${r.lines.length} lines, ${r.zebras.length} crossings` : 'no fit'}, ${Date.now() - t} ms\n`) }
if (!readOnly) {
  const first = await planAt(scene, kms[0], 10), { towns, toGame } = scene.laid, roads = await towns.line.roads(), out = { lines: [], crossings: [], streets: [] }
  const game = m.roads.decodeRoads(roads, toGame).roads, data = m.roads.decodeRoads(roads).roads, shift = new Map(game.map((r) => { const own = data.find((d) => d.id === r.id); return [r.id, own.points[0][0] - r.points[0][0]] }))
  void first
  const parts = new Map()
  for (const km of kms) {
    if (!read.get(km)?.ok) continue
    const here = await planAt(scene, km, 10), near = [-1, 0, 1].flatMap((d) => (read.get(km + d)?.ok ? [{ d, r: read.get(km + d) }] : [])), views = await Promise.all(near.map(({ d }) => planAt(scene, km + d, 10)))
    const bring = (i) => (q) => { const [a, l] = views[i].plan.fromPicture(q); return here.plan.toPicture([a + near[i].d * 1_000, l]) }
    const got = moveKm({
      lines: near.flatMap(({ r }, i) => r.lines.map((l) => ({ ...l, points: l.points.map(bring(i)) }))), zebras: near.flatMap(({ r }, i) => r.zebras.map((z) => ({ ...z, from: bring(i)(z.from), to: bring(i)(z.to) }))), seen: near.flatMap(({ r }, i) => r.seen.map(bring(i))),
      streets: game.filter((r) => r.cls <= LAST_CLS && r.to > here.past - 900 && r.from < here.past + 900 && r.points.some((p) => Math.abs(p[1]) < reach + 60)).map((r) => ({ id: r.id, cls: r.cls, halfM: r.halfM, oneway: r.oneway, junction: r.junction, points: r.points.map(([p, right]) => here.plan.toPicture([(p - here.past) * here.way, -right * here.way])) })),
      fixed: towns.crossings.flatMap((c) => c.kind === 'under' ? [] : [c.points[0], c.points.at(-1)].filter((p) => Math.abs(p.past - here.past) < 1_000).map((p) => here.plan.toPicture([(p.past - here.past) * here.way, -p.lat * here.way])))
    })
    const data = (q) => { const [a, l] = here.plan.fromPicture(q); return [here.past + a * here.way, -l * here.way] }, own = (q) => Math.abs(here.plan.fromPicture(q)[0]) <= 500
    if (process.env.FIT_DEBUG) (out.debug ??= []).push({ km, ...got })
    for (const s of got.streets) { const p = s.points.filter(({ q }) => own(q)).map(({ at, q }) => ({ at, p: data(q) })); if (p.length) { const kept = parts.get(s.id) ?? { half: s.halfM, moved: false, p: [] }; kept.p.push(...p); kept.moved ||= s.moved; if (s.moved) kept.half = s.halfM; parts.set(s.id, kept) } }
    for (const l of got.lines) for (const run of runs(l.points, own)) out.lines.push({ ...l, points: run.map(data) })
    for (const z of got.zebras) if (own([(z.from[0] + z.to[0]) / 2, (z.from[1] + z.to[1]) / 2])) out.crossings.push({ ...z, from: data(z.from), to: data(z.to) })
  }
  process.stderr.write(`${out.lines.length} lines, ${out.crossings.length} crossings, ${[...parts.values()].filter((p) => p.moved).length} of ${parts.size} streets moved\n`)
  writeFileSync('/tmp/mk/fit.json', JSON.stringify(out.debug ?? []))
  await scene.close()
  process.exit(0)
  const side = BOSTON[legName(leg)], line = scene.laid.towns.line
  const file = side ? join(ROOT, `src/world/boston/portland/towns/${side}Photo.ts`) : join(ROOT, 'src/generated/lines', line.id, 'photo.ts'), type = side ? '../../../stations/roadPhoto' : '../../../world/stations/roadPhoto', source = [...read.values()].find((r) => r.source)?.source
  writeFileSync(file, `// Generated by tools/station-refs/photoMarks.mjs. Photo: ${source?.credit}, ${source?.licence}.\nimport type { RoadPhotoData } from '${type}'\n\nexport const PHOTO: RoadPhotoData = ${JSON.stringify(data)}\n`)
  console.log(file.slice(ROOT.length + 1), Object.entries(out).map(([k, v]) => `${k} ${v.length}`).join(', '))
}
await scene.close()
process.exit(0)
