#!/usr/bin/env node
/**
 * Finds the places of a station or of the open line that are probably wrong, and shows each one beside a satellite picture of the same spot.
 *
 * usage: node tools/station-refs/suspects.mjs KIT_ID [--reach METRES] [--at ALONG,LEFT ...] [options]
 *        node tools/station-refs/suspects.mjs --line FROM_STATION|all [--from KM] [--to KM] [--reach METRES] [--at KM,LEFT ...] [--each N] [--jobs N] [--json FILE] [options]
 * options: [--kind KIND] [--limit N] [--sheet DIR] [--open N] [--half METRES] [--port N]
 *
 * `--at` shows places of your own instead of the suspects, `--half` sets how much ground a picture shows. It prints one row per suspect: number, kind, metres along and left of the stop, latitude and longitude, what it is.
 * `--line` rides the open legs from stop to stop (lib/openLine.mjs) and prints the worst places first, with their kilometre from the first stop of the leg.
 * `--each N` keeps the worst N of each kind.
 * With --sheet and --open it needs a fresh `npm run build`. Each picture of --sheet shows the game from above, the game from the side (on the open line: from the
 * train, and from the camera outside), and the satellite view, the first and the last north up and in one scale. The pictures are for the eye only: write them outside the repository.
 * `--open N` stands at place N of the list in a muted browser window, until you close it.
 */
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { launchWebGpuBrowser, startPreview, waitFrames } from '../../scripts/lib/browser.mjs'
import { loadStationRoadGraph } from '../station-packs/bakeGlb.mjs'
import { loadNetworkFacts } from '../station-packs/bake.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const STEP_M = 3
const WET_RUN_M = 5
const JOIN_M = 2
const LARGE_M2 = 2_500
const HOUSE_ON_STREET_M = 4
/** Footways and paths really do pass through houses. */
const PATH_CLASS = 8
/** Suspects of one kind this near to each other are one place. */
const SAME_PLACE_M = 45
const FOV = 50
/** The open line is ridden in pieces of about this length. */
const PART_M = 48_000
/** On the open line the train stands this far before the place, so that it hides nothing. */
const BEHIND_M = 300

const args = process.argv.slice(2), id = args.find((a) => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--'))
const option = (name, or) => { const i = args.indexOf(`--${name}`); return i < 0 ? or : args[i + 1] }
const line = option('line')
if (!id && !line) throw new Error('usage: suspects.mjs KIT_ID | --line FROM_STATION|all [--sheet DIR] [--open N] [--reach METRES] [--kind KIND] [--limit N] [--port N]')
const HALF_M = Number(option('half', 90)), sheetDir = option('sheet'), only = option('kind'), limit = Number(option('limit', 24)), opened = Number(option('open', 0))
if (sheetDir && !relative(ROOT, resolve(sheetDir)).startsWith('..')) throw new Error('Write the pictures outside the repository')
const places = args.flatMap((a, i) => a === '--at' ? [args[i + 1].split(',').map(Number)] : [])
if (line) {
  await openLine()
  process.exit(0)
}
const reachM = Number(option('reach', 3_000))

const kit = JSON.parse(readFileSync(resolve(ROOT, `public/stations/${id}.json`), 'utf8'))
const { frame: mapped } = JSON.parse(readFileSync(resolve(ROOT, `docs/landscape/stations/osm/${id}.json`), 'utf8'))
// The kit of Boston was rebuilt round the end of its tracks, with a bearing of its own.
const frame = kit.travelBearingDeg === mapped.travelBearingDeg ? mapped : { origin: [42.3502374973, -71.0559364384], travelBearingDeg: kit.travelBearingDeg }
const facts = await loadNetworkFacts(ROOT, { withBakeModules: true })
const net = await facts.load('/src/world/GlobalRailNetwork.ts'), geom = await facts.load('/src/world/stations/StationKitGeometry.ts')
const stopS = net.getStationStopS(net.getStationIndexById(id))
// The kit of Boston starts at the platform, the train stops beside it: [left, along] of the kit in the frame of the stop.
const { Vector3 } = await import('three'), { southOrigin } = await facts.load('/src/world/boston/ProvidenceApproach.ts')
const own = frame === mapped ? null : (({ x, z }) => [x, z])(southOrigin(new Vector3(), new Vector3(1, 0, 0)))
const found = places.length ? places.map((at) => ({ kind: 'place', at, what: 'your place' })) : find()
await facts.close()
found.forEach((f, i) => console.log(`${String(i + 1).padStart(3)}  ${f.kind.padEnd(16)} ${String(Math.round(f.at[0])).padStart(6)} ${String(Math.round(f.at[1])).padStart(6)}  ${latLon(f.at).map((v) => v.toFixed(5)).join(',')}  ${f.what}`))
console.log(`${found.length} suspects at ${id}`)
const spots = found.map((f) => {
  // The train stands beside the place, or at the stop where the line does not go on.
  const s = own || stopS + f.at[0] < 0 ? stopS : stopS + f.at[0], [lat, lon] = latLon(f.at)
  return { name: id, text: `${f.kind}  ${Math.round(f.at[0])},${Math.round(f.at[1])}  ${f.what}`, s, base: stopS - s, at: f.at, lat, lon, bearing: (frame.travelBearingDeg * Math.PI) / 180, own }
})
await look(spots)
process.exit(0)

async function look(list) {
  if (opened) await show([list[opened - 1]], true)
  if (sheetDir) await show(list.slice(0, limit), false)
}

/** The open legs, each in a process of its own: a leg takes up to 40 s. */
async function openLine() {
  const { openWorld, inspectLeg, latLonOf, savedRideAt, KINDS } = await import('./lib/openLine.mjs'), t0 = performance.now(), one = option('leg-part')
  const world = await openWorld(), legs = world.legs.filter((l) => line === 'all' || l.from === line)
  if (!legs.length) throw new Error(`No open leg starts at ${line}. Known: ${world.legs.map((l) => l.from).join(', ')}`)
  const range = { reachM: Number(option('reach', 600)), fromM: Number(option('from', 0)) * 1_000, toM: Number(option('to', 1e6)) * 1_000 }
  if (one) {
    const [fromM, toM] = one.split(',').map(Number)
    await new Promise((done) => process.send(null, done))
    const rows = await inspectLeg(world, legs[0], { ...range, fromM, toM })
    await new Promise((done) => process.send(rows, done))
    return
  }
  let found = []
  if (places.length) found = places.map(([km, left]) => ({ leg: legs[0], kind: 'place', km: km * 1_000, s: legs[0].fromS + km * 1_000 - legs[0].fromStop(legs[0].fromS), right: -left, size: 0, score: 0, count: 1, what: 'your place' }))
  else {
    // Pieces of a leg that end between two tiles of the houses: a place on the seam comes out twice at most.
    const parts = legs.flatMap((leg) => {
      const first = Math.max(range.fromM, leg.fromStop(leg.fromS)), last = Math.min(range.toM, leg.fromStop(leg.toS)), n = Math.max(1, Math.ceil((last - first) / PART_M))
      return Array.from({ length: n }, (_, k) => [leg, first + ((last - first) * k) / n, first + ((last - first) * (k + 1)) / n])
    })
    await Promise.all(Array.from({ length: Math.min(parts.length, Number(option('jobs', Math.max(1, Math.ceil(availableParallelism() * 0.6))))) }, async () => {
      while (parts.length) {
        const [leg, a, b] = parts.shift()
        for (const f of await inChild(leg, a, b)) if (!only || f.kind === only) found.push({ ...f, leg })
      }
    }))
    found.sort((a, b) => b.score - a.score)
  }
  for (const f of found) Object.assign(f, latLonOf(world, f.leg, f.s, f.right))
  await world.close()
  const side = (f) => (Math.abs(f.right) < 0.5 ? 'on the line' : `${Math.abs(Math.round(f.right))} m ${f.right > 0 ? 'right' : 'left'}`), unit = (f) => KINDS[f.kind]?.size ?? ''
  const row = (f, i) => `${String(i + 1).padStart(3)}  ${f.leg.id}  km ${(f.km / 1000).toFixed(2)}  ${side(f)}  ${f.kind}  ${f.size.toFixed(1)} ${unit(f)}  ${f.lat.toFixed(5)},${f.lon.toFixed(5)}  ${f.what}`
  const each = Number(option('each', Infinity)), shown = found.filter((f, i) => !Number.isFinite(each) || found.slice(0, i).filter((o) => o.kind === f.kind).length < each)
  shown.slice(0, limit).forEach((f, i) => console.log(row(f, i)))
  const kinds = Object.keys(KINDS).filter((k) => found.some((f) => f.kind === k))
  if (!places.length) console.table(Object.fromEntries([...legs.map((l) => [l.id, found.filter((f) => f.leg === l)]), ['all', found]].map(([name, rows]) => [name, Object.fromEntries([...kinds.map((k) => [k, rows.filter((f) => f.kind === k).length]), ['all', rows.length]])])))
  console.log(`${found.length} suspects on ${legs.length} open legs in ${Math.round((performance.now() - t0) / 1000)} s`)
  if (option('json')) writeFileSync(option('json'), JSON.stringify(found.map(({ leg, s, km, right, bearing, ...f }) => ({ leg: leg.id, km: Number((km / 1000).toFixed(3)), right: Math.round(right), routeM: Math.round(s), ...f })), null, 1))
  await look(shown.map((f) => {
    const s = f.leg.branch ? Math.max(f.leg.fromS, f.s - BEHIND_M) : f.s - BEHIND_M
    return {
      name: f.leg.from, text: `${f.leg.id}  km ${(f.km / 1000).toFixed(2)}  ${side(f)}  ${f.kind}  ${f.what}`, s, base: f.s - s, at: [0, -f.right], lat: f.lat, lon: f.lon, bearing: f.bearing, own: null, fromTrain: true,
      ride: savedRideAt(world, f.leg, s)
    }
  }))
}

/** Rows of one piece of a leg from a process of its own. */
function inChild(leg, fromM, toM) {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--line', leg.from, '--leg-part', `${fromM},${toM}`, '--reach', option('reach', '600')], { cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] })
    let rows = null
    child.on('message', (m) => { rows = m ?? rows })
    child.on('exit', (code) => (code === 0 && rows ? done(rows) : fail(new Error(`${leg.id}: the ride stopped with ${code}`))))
  })
}

function find() {
  const water = geom.kitWater(kit), out = [], pairs = (row, from, scale = 0.1) => { const p = []; for (let i = from; i + 1 < row.length; i += 2) p.push([row[i] * scale, row[i + 1] * scale]); return p }
  const graph = loadStationRoadGraph(id), far = (r) => pairs(r, geom.decodeKitRoad(r).coordOffset).some((p) => Math.hypot(...p) > geom.ROAD_NEAR_MAX_M)
  const rows = graph ? [...graph.edges, ...kit.roads.filter(far)] : kit.roads
  const streets = rows.map((r) => { const d = geom.decodeKitRoad(r); return { ...d, line: pairs(r, d.coordOffset) } }).filter((s) => s.line.length > 1)
  const cells = new Map(), cellOf = (v) => Math.floor(v / 50)
  for (const s of streets) for (let i = 1; i < s.line.length; i++) {
    const [[a0, l0], [a1, l1]] = [s.line[i - 1], s.line[i]]
    for (let x = cellOf(Math.min(a0, a1) - 10); x <= cellOf(Math.max(a0, a1) + 10); x++) for (let y = cellOf(Math.min(l0, l1) - 10); y <= cellOf(Math.max(l0, l1) + 10); y++) cells.set(`${x},${y}`, [...(cells.get(`${x},${y}`) ?? []), [s, a0, l0, a1, l1]])
  }
  const joined = ([a, l], own) => (cells.get(`${cellOf(a)},${cellOf(l)}`) ?? []).some(([s, a0, l0, a1, l1]) => {
    if (s === own) return false
    const da = a1 - a0, dl = l1 - l0, t = Math.min(1, Math.max(0, ((a - a0) * da + (l - l0) * dl) / Math.max(1e-6, da * da + dl * dl)))
    return Math.hypot(a - a0 - da * t, l - l0 - dl * t) < s.halfWidthM + JOIN_M
  })
  const add = (kind, at, what) => {
    if (Math.hypot(...at) > reachM || (only && kind !== only)) return
    const near = out.find((o) => o.kind === kind && Math.hypot(o.at[0] - at[0], o.at[1] - at[1]) < SAME_PLACE_M)
    if (near) near.count++
    else out.push({ kind, at, what, count: 1 })
  }
  for (const s of streets) {
    const wet = wetRuns(s.line, water)
    for (const [mid, long] of wet) if (long > WET_RUN_M) add(s.bridge ? 'bridge-on-water' : 'street-in-water', mid, `${s.bridge ? 'bridge' : 'street without a bridge'}, class ${s.cls}, ${Math.round(long)} m over water`)
    for (const p of [s.line[0], s.line.at(-1)]) {
      if (joined(p, s)) continue
      if (water.contains(...p)) add('ends-in-water', p, `class ${s.cls} stops in the water`)
      else if (s.bridge) add('bridge-end', p, `a bridge of class ${s.cls} ends with no street behind it`)
    }
  }
  const area = (p) => Math.abs(p.reduce((t, [a, l], i) => { const [b, m] = p[(i + 1) % p.length]; return t + a * m - b * l }, 0)) / 2
  for (const row of kit.a) {
    const p = pairs(row, 5), m = area(p), mid = p.reduce((t, q) => [t[0] + q[0] / p.length, t[1] + q[1] / p.length], [0, 0]), wet = p.filter((q) => water.contains(...q)).length
    if (wet > 0) add('house-in-water', mid, `${wet} of ${p.length} corners in the water`)
    else if (m > LARGE_M2) add('large-building', mid, `${Math.round(m)} m2: is it there, and as high as the real one?`)
  }
  for (const row of [...kit.b, ...(kit.e ?? [])]) {
    const p = pairs(row, 1, 0.1).length ? pairs(row, 1, 1) : [], wet = p.filter((q) => water.contains(...q)).length
    if (wet > 0) add('house-in-water', p[0], `${wet} of ${p.length} corners in the water`)
  }
  for (const row of [...kit.b, ...(kit.e ?? [])]) {
    const p = pairs(row, 1, 1), on = streets.find((s) => s.cls < PATH_CLASS && !s.bridge && !(s.layer < 0) && s.line.some((q, i) => i > 0 && runInside(s.line[i - 1], q, p) > HOUSE_ON_STREET_M))
    if (on) add('house-on-street', p[0], `a street of class ${on.cls} runs through the house`)
  }
  const first = ['street-in-water', 'ends-in-water', 'bridge-end', 'bridge-on-water', 'house-in-water', 'house-on-street', 'large-building']
  return out.sort((x, y) => first.indexOf(x.kind) - first.indexOf(y.kind) || Math.hypot(...x.at) - Math.hypot(...y.at))
}

/** How many metres of a street piece lie inside an outline. */
function runInside([a0, l0], [a1, l1], ring) {
  const long = Math.hypot(a1 - a0, l1 - l0), n = Math.max(1, Math.ceil(long))
  if (ring.every(([a]) => a < Math.min(a0, a1)) || ring.every(([a]) => a > Math.max(a0, a1)) || ring.every(([, l]) => l < Math.min(l0, l1)) || ring.every(([, l]) => l > Math.max(l0, l1))) return 0
  let inside = 0
  for (let k = 0; k < n; k++) {
    const a = a0 + ((a1 - a0) * (k + 0.5)) / n, l = l0 + ((l1 - l0) * (k + 0.5)) / n
    let hit = false
    ring.forEach(([ai, li], i) => { const [aj, lj] = ring.at(i - 1); if (li > l !== lj > l && a < ((aj - ai) * (l - li)) / (lj - li) + ai) hit = !hit })
    if (hit) inside += long / n
  }
  return inside
}

function wetRuns(line, water) {
  const runs = []
  let from = null, long = 0, last = null
  const close = () => { if (from) runs.push([[(from[0] + last[0]) / 2, (from[1] + last[1]) / 2], long]); from = null; long = 0 }
  line.slice(1).forEach(([b, m], i) => {
    const [a, l] = line[i], d = Math.hypot(b - a, m - l), n = Math.max(1, Math.ceil(d / STEP_M))
    for (let k = 0; k < n; k++) {
      const p = [a + ((b - a) * (k + 0.5)) / n, l + ((m - l) * (k + 0.5)) / n]
      if (!water.contains(...p)) { close(); continue }
      from ??= p
      last = p
      long += d / n
    }
  })
  close()
  return runs
}

function latLon([along, left]) {
  const b = (frame.travelBearingDeg * Math.PI) / 180, [lat, lon] = frame.origin, m = (6371008.8 * Math.PI) / 180
  const east = along * Math.sin(b) - left * Math.cos(b), north = along * Math.cos(b) + left * Math.sin(b)
  return [lat + north / m, lon + east / (m * Math.cos((lat * Math.PI) / 180))]
}

async function satellite({ lat, lon }, px) {
  const r = 6378137, x = (lon * Math.PI * r) / 180, y = Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * r, h = HALF_M / Math.cos((lat * Math.PI) / 180)
  const answer = await fetch(`https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${x - h},${y - h},${x + h},${y + h}&bboxSR=3857&imageSR=3857&size=${px},${px}&format=jpg&f=image`)
  if (!answer.ok) throw new Error(`satellite picture: ${answer.status}`)
  return Buffer.from(await answer.arrayBuffer())
}

/** The route past Boston is not on the world loop: the game starts there from a saved ride. */
function rideOf({ ride }) {
  if (!ride) return { routeDistanceM: 0, visitedStationIds: ['zurich-hb'], backgroundTrack: null }
  const { routeM, ...boston } = ride
  return { routeDistanceM: routeM, visitedStationIds: ['boston-south'], backgroundTrack: null, boston }
}

/** Pictures of places, or a window at the first one that stays until you close it. */
async function show(list, stay) {
  const sharp = (await import('sharp')).default, dir = sheetDir && resolve(sheetDir), px = 480
  if (!stay) mkdirSync(dir, { recursive: true })
  const preview = await startPreview(Number(option('port', 4420))), { browser, context } = await launchWebGpuBrowser(stay ? { headless: false } : { width: px, height: px, dpr: 1 })
  try {
    let page = null
    const start = async (spot) => {
      await page?.close()
      page = await context.newPage()
      await page.addInitScript((ride) => localStorage.setItem('chill-window:journey-progress:v2', ride), JSON.stringify(rideOf(spot)))
      await page.goto(`${preview.url}&debugCamera=1&stations=all`)
      await page.waitForFunction(() => Boolean(window.__CHILL_WINDOW_ENGINE__ && window.__chillDebug && document.querySelector('.hud-shell')), null, { timeout: 180_000 })
      await page.addStyleTag({ content: '.loading-screen,.hud-shell{display:none!important}' })
      if (spot.ride && !await page.evaluate((s) => Math.abs(window.__CHILL_WINDOW_ENGINE__.getMotionDiagnostics().s - s) < 100, spot.s)) throw new Error('The game did not take the saved ride')
    }
    // Along the line, so that the game loads each stretch once.
    for (const [i, spot] of [...list.entries()].sort(([, a], [, b]) => a.s - b.s)) {
      if (!page || spot.ride) await start(spot)
      const shots = []
      // From above, from the side or the train, and on the open line from the camera outside.
      for (const side of stay ? [true] : spot.fromTrain ? [false, true, 'outside'] : [false, true]) {
        await page.evaluate(async ({ s, base, at, bearing, half, fov, side, own, ride, fromTrain, first }) => {
          const e = window.__CHILL_WINDOW_ENGINE__, cam = window.__chillDebug.camera
          if (first) {
            e.setActiveDrawer('none'); e.setFreezeForTest({ motion: true })
            if (!ride) e.setRouteDistanceForTest(s)
            e.setClimateForTest({ localSolarTime: 13, weather: 'clear', wetness: 0.1, freezeClock: true, nowMs: Date.parse('2026-07-01T12:00:00Z') })
            const t0 = performance.now()
            while (performance.now() - t0 < 40_000) {
              const kits = e.getStationSurroundingsDiagnostics?.().stations ?? []
              if (performance.now() - t0 > 4_000 && kits.every((k) => k.state === 'ready' && (k.reveal ?? 1) >= 1)) break
              await new Promise((r) => setTimeout(r, 100))
            }
          }
          const read = (along, left) => cam.set({ position: { along, left, up: 0 }, lookAt: { along, left, up: -1 }, fov }).position
          const o = read(base, 0), f = read(base + 1, 0), l = read(base, 1), dir = (p) => { const x = p[0] - o[0], z = p[2] - o[2], n = Math.hypot(x, z); return [x / n, z / n] }
          const [fx, fz] = own ? [0, 1] : dir(f), [lx, lz] = own ? [1, 0] : dir(l), [ox, oz] = own ?? [o[0], o[2]], x = ox + fx * at[0] + lx * at[1], z = oz + fz * at[0] + lz * at[1]
          const nx = fx * Math.cos(bearing) + lx * Math.sin(bearing), nz = fz * Math.cos(bearing) + lz * Math.sin(bearing), y = cam.groundY([x, 0, z])
          const h = half / Math.tan((fov * Math.PI) / 360)
          if (side === 'outside') cam.set({ position: { along: base - 95, left: at[1] * 0.35 - Math.sign(at[1]) * 25, up: 34 }, lookAt: [x, y, z], fov })
          else if (side && fromTrain) cam.set({ position: { along: base - Math.max(25, Math.abs(at[1]) * 0.6), left: Math.sign(at[1]) * 2, up: 7 }, lookAt: [x, y + 1, z], fov })
          else cam.set(side ? { position: [x - nx * half * 0.8, y + half * 0.35, z - nz * half * 0.8], lookAt: [x, y, z], fov } : { position: [x - nx, y + h, z - nz], lookAt: [x, y, z], fov })
        }, { ...spot, half: HALF_M, fov: FOV, side, first: stay || !side })
        if (stay) continue
        await waitFrames(page, side ? 20 : 45)
        shots.push(Buffer.from((await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())).split(',')[1], 'base64'))
      }
      if (stay) {
        console.log(`The window stands at ${spot.text}. Close it to go on.`)
        await page.waitForEvent('close', { timeout: 0 })
        return
      }
      const tiles = await Promise.all([...shots, await satellite(spot, px)].map((b) => sharp(b).resize(px, px, { fit: 'cover' }).toBuffer()))
      const text = `${i + 1}  ${spot.text}`.replace(/[<&]/g, ' ')
      const label = Buffer.from(`<svg width="${px * tiles.length}" height="26"><rect width="100%" height="100%" fill="#111"/><text x="8" y="18" font-size="15" font-family="sans-serif" fill="#fff">${text}</text></svg>`)
      await sharp({ create: { width: px * tiles.length, height: px + 26, channels: 3, background: '#111' } })
        .composite([{ input: label, left: 0, top: 0 }, ...tiles.map((input, k) => ({ input, left: k * px, top: 26 }))])
        .jpeg({ quality: 82 }).toFile(resolve(dir, `${spot.name}-${String(i + 1).padStart(2, '0')}.jpg`))
    }
    console.log(`${list.length} pictures in ${dir}`)
  } finally { await browser.close(); preview.stop() }
}
