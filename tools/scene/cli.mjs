#!/usr/bin/env node
/** One set of tools to look at, measure and draw a place beside any open line. `npm run scene -- --help`; the steps: .agents/skills/scene-toolkit. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import sharp from 'sharp'
import { ROOT } from '../station-refs/lib/paths.mjs'
import { openGame, VIEWS } from './game.mjs'
import { marked, sheet, svg } from './picture.mjs'
import { legName, openPlace, openScene, routeAt, spotAt } from './place.mjs'
import { buildingsOf, greensOf, guides, junctionSurface, landOf, streetsOf, treesOf } from './plan.mjs'
import { aerial, landHeights, streetPhotos } from './refs.mjs'
import { greenness, pointCloud } from './ground.mjs'
import { compareGround, compareLevels, faultMarks, gameLayers, groundPicture, places, realGround, realLevels } from './layers.mjs'

const HELP = `npm run scene -- <command> <leg> --at KM[,LEFT] [options]

<leg>   zurich-sargans, zurich-hb, boston-south, or boston-south-allston for the west cut of Boston
--at    kilometres from the first stop of the leg, and metres left of the rails (minus: right)

  where      the place on the real map, and how well the map fits
  refs       aerial photo, height of the land and street photos, each with its source and licence
  guide      the game from above, the aerial photo and a plan, with guide lines: rail, chainage, clearance, streets, buildings
  roads      every real street: lanes, width, bridge, tunnel, level at the rail, junctions, and what the game does not draw
  buildings  every real building: name, use, height, look, photos of it, and what the game does not draw; also the open ground
  layers     which way is over which one at each crossing, and what each piece of ground is: the game against the real place
  scan       pictures along the leg, with place and time on each
  shot       one picture from your own camera
  fps        rides on and measures the frame rate, from the seat and from outside
  all        refs, guide, roads, buildings and a scan of one place, with a report
  draw       no leg: sheet OUT COLS PICTURE... | mark OUT PICTURE X,Y,W,H,LABEL... | pair OUT BEFORE AFTER

--half M         half the width of the square round the place (150)
--junctions N    draw the surfaces of the N nearest junctions (2; needs uv)
--map-only       guide without the game
--no-trees       omit real and game tree overlays from guide
--sharp          a sharper aerial photo for your eye only, where the open one is coarse (the USA has 1 m)
--from KM --to KM --step M   the stretch of a scan (250 m) or of layers (squares of --half 300, side by side)
--views LIST     ${Object.keys(VIEWS).join(', ')} (left,right,chase,ground,high)
--hours LIST     local solar time (13)
--date YYYY-MM-DD  calendar date for season and temperature (2026-07-01)
--size WxH       viewport width and height for pictures (960x540)
--weather NAME   clear
--again          layers: judge what the last run drew, without the game
--jobs N         browsers at the same time (2, for layers 3)
--eye A,L,UP --look A,L,UP --fov DEG --train   the camera of a shot, in metres ahead, left and up from the rail
--seconds N      length of each fps ride (30); --views seat,chase,high (seat,chase)
--url URL        a preview that runs already; else the tool serves dist: run npm run build first
--out DIR        .verify/scene/<leg>/<km> (git ignores it)

Example:  npm run scene -- all zurich-sargans --at 30.0`

const argv = process.argv.slice(2), flag = (name) => argv.includes(`--${name}`), option = (name, or) => { const i = argv.indexOf(`--${name}`); return i < 0 ? or : argv[i + 1] }
const BARE = ['again', 'map-only', 'no-trees', 'sharp', 'train', 'help'], words = argv.filter((a, i) => !a.startsWith('--') && !(argv[i - 1]?.startsWith('--') && !BARE.includes(argv[i - 1].slice(2))))
const [command, name] = words, number = (key, or) => { const v = Number(option(key, or)); if (!Number.isFinite(v)) throw new Error(`--${key} needs a number`); return v }, numbers = (key, or) => String(option(key, or)).split(',').map(Number)
const SIZE = 1_000, CELL = [480, 270]
/** A square that is turned against the map needs this much of it. */
const REACH = 1.45

if (!command || flag('help')) { console.log(HELP); process.exit(0) }
if (command === 'draw') { await draw(words.slice(1)); process.exit(0) }
const COMMANDS = { where, refs, guide, roads, buildings, layers, scan, shot, fps, all }
if (!COMMANDS[command] || !name) { console.error(HELP); process.exit(1) }
const scene = await openScene(name), half = number('half', 150), [km, left = 0] = option('at') ? numbers('at') : option('kms') ? [numbers('kms')[0]] : [Number(option('from', NaN))]
if (!Number.isFinite(km)) throw new Error('Say the place: --at KM[,LEFT]')
const dir = resolve(option('out', join(ROOT, '.verify/scene', legName(scene.leg), `${km.toFixed(3)}${left ? `_${left}` : ''}`))), sources = [], notes = []
if (!relative(ROOT, dir).startsWith('..') && !/^\.(verify|cache)(\/|$)/.test(relative(ROOT, dir))) throw new Error('Write the pictures to .verify or outside the repository')
mkdirSync(dir, { recursive: true })
const shown = (path) => { const r = relative(process.cwd(), path); return r.startsWith('..') ? path : r }, save = (file, value) => { writeFileSync(join(dir, file), typeof value === 'string' ? value : JSON.stringify(value, null, 1)); return file }
let place = null, game = null, known = {}
const [viewW, viewH] = option('size') ? String(option('size')).split('x').map(Number) : [960, 540]
const at = async () => (place ??= await openPlace(scene, km, left, half)), play = async () => (game ??= await openGame({ url: option('url'), width: viewW, height: viewH }))
try {
  await COMMANDS[command]()
  if (command !== 'where' && place) { sources.push({ kind: 'map', name: 'OpenStreetMap', licence: 'ODbL 1.0', credit: '© OpenStreetMap contributors', mayPublish: true, dated: place.osm.dated }); save('sources.json', sources) }
  if (game?.errors.length) notes.push(`${game.errors.length} page errors: ${game.errors[0]}`)
  for (const n of notes) console.log(`! ${n}`)
  if (command !== 'where') console.log(shown(dir))
} finally { await game?.close(); await scene.close() }
process.exit(0)

async function where() {
  const p = await at(), c = p.toLatLon([0, left]), { fit } = p
  console.log(`${legName(scene.leg)} km ${km}${left ? `, ${left} m left` : ''}: ${c.lat.toFixed(6)}, ${c.lon.toFixed(6)}, heading ${Math.round(((p.bearing * 180) / Math.PI + 360) % 360)}°`)
  console.log(`${fit.ok ? 'The map fits' : 'THE MAP DOES NOT FIT'}: ${Math.round(fit.share * 100)} % of ${fit.streets} streets of the game lie on a real street${fit.medianM === null ? '' : `, half of them within ${fit.medianM.toFixed(1)} m`}`)
  if (!fit.ok) notes.push('Do not trust map, aerial photo and lists here: compare the pictures by eye first')
}

async function refs() {
  const p = await at()
  await where()
  const [air, land, photos] = await Promise.all([aerial(scene.countries, (q) => p.toLatLon(p.plan.fromPicture(q)), half, SIZE, flag('sharp')), landHeights(p).catch((e) => { notes.push(`no heights: ${e.message}`); return null }), streetPhotos(p)])
  known = { ...known, air, photos: photos.list }
  sources.push(air.source, ...(land ? [land.source] : []))
  await sharp(air.image).composite([credit(air.source)]).jpeg({ quality: 90 }).toFile(join(dir, air.source.mayPublish ? 'aerial.jpg' : 'aerial-LOOK-ONLY.jpg'))
  if (land) { save('heights.json', land); await sharp(section(land)).jpeg().toFile(join(dir, 'heights.jpg')) }
  save('photos.json', photos.list)
  if (photos.shown.length) await sheet(photos.shown.map(({ input, photo }) => ({ input, text: `${photo.distM} m, looks ${Math.round(photo.headingDeg)}°, ${photo.licence}, ${photo.captured ?? 'no date'}` })), 4, ...CELL, join(dir, 'photos.jpg'))
  console.log(`aerial: ${air.source.name} (${air.source.licence}); photos: ${photos.list.length} with a heading (${Object.entries(photos.state).map((e) => e.join(' ')).join(', ')})`)
  if (!air.source.mayPublish) notes.push('No open aerial photo for this country: the one here is for your eye only, never commit or post it')
}

function credit(source) {
  return { input: svg(SIZE, 20, `<rect width="100%" height="100%" fill="#000" fill-opacity=".6"/><text x="6" y="14" font-size="12" fill="#fff">${source.credit} (${source.licence})</text>`), left: 0, top: SIZE - 20 }
}

/** The land across the line (top) and along it (bottom), in metres over the land at the rail. */
function section({ across, along }) {
  const W = 1_000, H = 260, draw = (rows, top, title) => {
    const xs = rows.map((r) => r[0]), ys = rows.map((r) => r[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(-5, ...ys), y1 = Math.max(5, ...ys), X = (v) => 50 + ((v - x0) / (x1 - x0)) * (W - 70), Y = (v) => top + H - 30 - ((v - y0) / (y1 - y0)) * (H - 70)
    return `<text x="50" y="${top + 18}" font-size="14" fill="#fff">${title}</text><line x1="50" x2="${W - 20}" y1="${Y(0)}" y2="${Y(0)}" stroke="#777"/><line x1="${X(0)}" x2="${X(0)}" y1="${top + 26}" y2="${top + H - 26}" stroke="#ff2bd6"/><polyline points="${rows.map((r) => `${X(r[0])},${Y(r[1])}`).join(' ')}" fill="none" stroke="#7fd08a" stroke-width="2"/>${[y0, 0, y1].map((v) => `<text x="6" y="${Y(v) + 4}" font-size="11" fill="#ccc">${v.toFixed(0)} m</text>`).join('')}${[x0, x1].map((v) => `<text x="${X(v) - 14}" y="${top + H - 10}" font-size="11" fill="#ccc">${v} m</text>`).join('')}`
  }
  return svg(W, 2 * H, `<rect width="100%" height="100%" fill="#1b1b1b"/>${draw([...across].sort((a, b) => b[0] - a[0]).map(([d, h]) => [-d, h]), 0, 'Land across the line: left of the train on the left')}${draw(along, H, 'Land along the line')}`)
}

async function lists() {
  const p = await at()
  known.streets ??= streetsOf(p)
  known.buildings ??= buildingsOf(p, known.photos)
  known.greens ??= greensOf(p)
  known.trees ??= treesOf(p)
  known.surfaces ??= known.streets.junctions.slice(0, number('junctions', 2)).map((j) => junctionSurface(j))
  return known
}

async function guide() {
  const showTrees = !flag('no-trees')
  const p = await at(), lists0 = await lists(), shownLists = showTrees ? lists0 : { ...lists0, trees: null }, k = SIZE / 2 / half, straight = (q) => { const [a, l] = p.plan.toPicture(q); return [SIZE / 2 - l * k, SIZE / 2 - a * k] }, cells = [], over = async (input, file, how, source, text = '') => {
    await sharp(input).composite([{ input: svg(SIZE, SIZE, guides(p, shownLists, straight, k, SIZE, how)) }, ...(source ? [credit(source)] : [])]).jpeg({ quality: 90 }).toFile(join(dir, file))
    cells.push({ input: join(dir, file), text })
  }
  await where()
  known.air ??= await aerial(scene.countries, (q) => p.toLatLon(p.plan.fromPicture(q)), half, SIZE, flag('sharp'))
  if (!sources.includes(known.air.source)) sources.push(known.air.source)
  const look = known.air.source.mayPublish ? '' : '-LOOK-ONLY'
  if (!flag('map-only')) {
    const g = await play(), spot = await g.stand(spotAt(scene, km, left)), top = await g.above(spot, half, left, SIZE)
    p.plan.trees = showTrees ? await g.trees(spot, half, left) : []
    await sharp(top).jpeg({ quality: 90 }).toFile(join(dir, 'game.jpg'))
    const caption = showTrees ? `Game with map lines · lime dashes mark ${p.plan.trees.length} game trees` : 'Game with map lines'
    await over(top, 'game-guide.jpg', { game: false, gameTrees: true }, undefined, caption)
    await sharp(top).composite([{ input: await sharp(known.air.image).ensureAlpha(0.5).png().toBuffer() }, credit(known.air.source)]).jpeg({ quality: 90 }).toFile(join(dir, `game-over-aerial${look}.jpg`))
    cells.push({ input: join(dir, `game-over-aerial${look}.jpg`), text: 'aerial photo over the game, half and half' })
    cells.unshift({ input: top, text: `game, km ${km}, ahead is up, ${2 * half} m wide` })
  }
  const t = lists0.trees
  save('trees.json', {
    greens: lists0.greens.map(({ ring, ...r }) => ({ ...r, ring: ring.map((q) => q.map((v) => Number(v.toFixed(1)))) })),
    woods: t.woods.map(({ ring, ...r }) => ({ ...r, ring: ring.map((q) => q.map((v) => Number(v.toFixed(1)))) })),
    rows: t.rows.map(({ points, ...r }) => ({ ...r, points: points.map((q) => q.map((v) => Number(v.toFixed(1)))) })),
    points: t.points,
    game: (p.plan.trees ?? []).map(([along, l, radiusM, kind]) => ({ along, left: l, radiusM, kind })),
    coveredLayers: ['ForestLodSystem (procedural corridor & horizon forest, ForestFraming, fieldRowTrees, stationKitTrees: OSM/rim/verge/fill)'],
    uncoveredLayers: ['GroundCoverRing (grass, heather/juniper/bracken shrubs, marsh reeds — not trees)']
  })
  cells.push({ input: await sharp(known.air.image).composite([credit(known.air.source)]).png().toBuffer(), text: `aerial photo, ${known.air.source.name}` })
  await over(known.air.image, `aerial-guide${look}.jpg`, { game: true }, known.air.source)
  const planCaption = showTrees && p.plan.trees?.length ? 'Map · lime dashes show game trees' : 'Map'
  await over(await sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: '#26302a' } }).png().toBuffer(), 'plan.jpg', { game: false, gameTrees: true, fill: true }, { credit: '© OpenStreetMap contributors', licence: 'ODbL 1.0' }, planCaption)
  await sheet(cells, 3, 640, 640, join(dir, `guide${look}.jpg`))
  const live = !showTrees ? 'hidden (--no-trees)' : flag('map-only') ? 'not loaded (--map-only)' : p.plan.trees.length
  console.log(`trees: real ${t.points.length} pts / ${t.woods.length} woods / ${t.rows.length} rows, green ${lists0.greens.length} areas, game ${live}`)
  console.log('guide lines: pink rail and clearance, cyan real building, mint dashed green space (park/garden/meadow/lawn), green real wood/row/tree (dashed: scrub), lime dashed game tree, orange dashes game, red real but not drawn; white kerbs by street width')
}

async function roads() {
  const { streets } = await lists(), cars = streets.rows.filter((r) => !r.foot), paths = streets.rows.filter((r) => r.foot), lost = (rows) => rows.filter((r) => r.drawn === 'no').reduce((t, r) => t + r.lengthM, 0)
  save('roads.json', { streets: streets.rows.map(({ points, ...r }) => ({ ...r, points: points.map((q) => q.map((v) => Number(v.toFixed(1)))) })), junctions: streets.junctions.map(({ rows, ...j }) => j), surfaces: known.surfaces, notOnTheMap: streets.extra })
  console.table(cars.sort((a, b) => b.widthM - a.widthM).slice(0, 30).map((r) => ({ street: (r.name ?? '-').slice(0, 26), class: r.cls, lanes: r.lanes ?? '', width: r.widthM, 'width from': r.widthFrom, way: [r.oneway && 'one-way', r.bridge && 'bridge', r.tunnel && 'tunnel', r.layer && `layer ${r.layer}`].filter(Boolean).join(' '), 'at the rail': r.meets ? `${r.meets.level} km ${r.meets.km} (game: ${r.meets.drawn ?? 'none'})` : '', drawn: r.drawn, 'game width': r.gameWidthM ?? '' })))
  const wrong = cars.filter((r) => r.meets && ['over', 'under', 'level'].includes(r.meets.level) && r.meets.drawn !== r.meets.level)
  console.log(`${cars.length} streets, ${lost(cars)} m not drawn; ${paths.length} footways, ${lost(paths)} m not drawn; ${streets.junctions.length} junctions; ${streets.extra.length} streets of the game are not on the map${wrong.length ? `; other level at the rail: ${wrong.map((r) => `${r.name ?? r.cls} km ${r.meets.km}`).join(', ')}` : ''}`)
}

async function buildings() {
  known.photos ??= (await streetPhotos(await at(), 0)).list
  const { buildings: b } = await lists(), land = landOf(await at()), plain = ({ ring, ...r }) => ({ ...r, ring: ring.map((q) => q.map((v) => Number(v.toFixed(1)))) })
  save('buildings.json', { buildings: b.rows.map(plain), notOnTheMap: b.extra.map(plain), ground: land.map(plain) })
  console.table(b.rows.slice(0, 25).map((r) => ({ building: (r.name ?? r.address ?? r.id).slice(0, 34), use: r.use ?? '', km: r.km, left: r.left, size: `${r.alongM[1] - r.alongM[0]}x${r.leftM[1] - r.leftM[0]}`, floors: r.levels ?? '', height: r.heightM ?? '', 'height from': r.heightFrom ?? '', look: Object.values(r.look).filter(Boolean).join(' '), photos: r.photos.length, drawn: r.drawn, 'game height': r.gameHeightM ?? '' })))
  if (land.length) console.table(land.slice(0, 15).map((l) => ({ ground: l.use, name: l.name ?? '', km: l.km, left: l.left, m2: l.areaM2 })))
  const count = (k) => b.rows.filter((r) => r.drawn === k).length
  console.log(`${b.rows.length} buildings: ${count('yes')} drawn, ${count('moved')} in another place, ${count('no')} not drawn; ${b.extra.length} houses of the game are not on the map`)
}

/** Squares along the leg, each one real and in the game. */
async function layers() {
  const wide = number('half', 300), last = number('to', km), spots = []
  for (let d = km; d <= last + 1e-9; d += (2 * wide) / 1_000) spots.push(Number(d.toFixed(3)))
  const crossings = [], pieces = [], area = { right: 0, wrong: 0, 'not sure': 0 }, rows = [], source = (o) => { if (o && !sources.some((n) => n.name === o.name)) sources.push(o) }
  const real = async (at) => {
    const p = await openPlace(scene, at, left, wide), middle = p.toLatLon([0, left]), [cloud, green, air] = await Promise.all([pointCloud(middle, wide * REACH), greenness(scene.countries, middle, wide * REACH).catch((e) => { notes.push(`km ${at}: ${e.message}`); return null }), aerial(scene.countries, (q) => p.toLatLon(p.plan.fromPicture(q)), wide, SIZE)])
    for (const o of [cloud?.source, green?.source, air.source]) source(o)
    if (!p.fit.ok) notes.push(`km ${at}: the map fits only ${Math.round(p.fit.share * 100)} % of the streets of the game`)
    return { air, levels: realLevels(p, wide, cloud), ground: realGround(p, wide, cloud, green), onMap: (r) => { const { lat, lon } = p.toLatLon(p.plan.fromPicture(r.at)); return { ...r, lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)) } } }
  }
  // What the game drew stays in the folder: --again judges it without the game.
  const draw = async (g, at) => {
    const file = (n) => join(dir, `layers-${at.toFixed(3)}-${n}`)
    if (!g) return { top: readFileSync(file('plain.jpg')), bare: readFileSync(file('bare.png')), seen: JSON.parse(gunzipSync(readFileSync(file('surfaces.json.gz')))) }
    const spot = await g.stand(spotAt(scene, at, left)), top = await g.above(spot, wide, left, SIZE), bare = await g.above(spot, wide, left, SIZE, { bare: true }), seen = await g.surfaces(spot, wide, left)
    await sharp(top).jpeg({ quality: 92 }).toFile(file('plain.jpg'))
    writeFileSync(file('bare.png'), bare)
    writeFileSync(file('surfaces.json.gz'), gzipSync(JSON.stringify(seen), { level: 1 }))
    return { top, bare, seen }
  }
  const judge = async (g, i) => {
    const at = spots[i], known = real(at), { top, bare, seen } = await draw(g, at), drawn = await gameLayers(seen, bare), { air, levels, ground, onMap } = await known
    const ups = compareLevels(levels, drawn, at), land = compareGround(ground, drawn, at), marks = faultMarks(land, ups, SIZE), file = (n) => `layers-${at.toFixed(3)}-${n}.jpg`, look = air.source.mayPublish ? '' : '-LOOK-ONLY'
    crossings.push(...places(ups).map(onMap)); pieces.push(...land.pieces.map(onMap))
    for (const k of Object.keys(area)) area[k] += land.count[k]
    for (const [n, image, kinds] of [[`real${look}`, air.image, ground.map], ['game', top, land.drawn]]) await sharp(image).composite([{ input: await groundPicture(ground.side, kinds, SIZE) }, { input: marks }]).jpeg({ quality: 86 }).toFile(join(dir, file(n)))
    rows[i] = [{ input: join(dir, file(`real${look}`)), text: `km ${at.toFixed(2)}  real: map, point cloud and photo` }, { input: join(dir, file('game')), text: `km ${at.toFixed(2)}  game` }]
  }
  const pairs = spots.flatMap((_, i) => (i % 2 ? [] : [[i, i + 1].filter((n) => n < spots.length)])), jobs = Math.min(number('jobs', 3), pairs.length), first = flag('again') ? null : await play(), games = [first, ...(await Promise.all(Array.from({ length: jobs - 1 }, () => first && openGame({ url: first.url }))))]
  try {
    await Promise.all(games.map(async (g) => {
      for (let pair = pairs.shift(); pair; pair = pairs.shift()) {
        // Two squares from one stop of the train, which stands between them: a start of the game takes the longest.
        if (g && pair.length > 1) await g.stand(spotAt(scene, spots[pair[0]] + wide / 1_000))
        for (const i of pair) await judge(g, i)
      }
    }))
  } finally { await Promise.all(games.slice(1).map((g) => g?.close())) }
  crossings.sort((a, b) => a.km - b.km)
  pieces.sort((a, b) => b.areaM2 - a.areaM2)
  await sheet(rows.flat(), 2, 900, 900, join(dir, 'layers.jpg'))
  const count = (list) => Object.fromEntries(['right', 'wrong', 'not sure', 'hidden'].map((k) => [k, list.filter((c) => c.state === k).length])), total = Object.values(area).reduce((a, b) => a + b, 0)
  save('layers.json', { leg: legName(scene.leg), fromKm: km, toKm: last, half: wide, crossings: count(crossings), groundShare: Object.fromEntries(Object.entries(area).map(([k, v]) => [k, Number((v / total).toFixed(4))])), levels: crossings, pieces })
  console.log(`crossings: ${Object.entries(count(crossings)).map(([k, v]) => `${v} ${k}`).join(', ')}`)
  console.table(crossings.filter((c) => c.state === 'wrong').slice(0, 60).map((c) => ({ km: c.km.toFixed(2), left: Math.round(c.left), fault: c.fault, over: c.upper.slice(0, 34), under: c.lower.slice(0, 34), 'real m': c.realM?.toFixed(1) ?? '', 'game m': c.gameM?.toFixed(1) ?? '' })))
  console.log(`ground: ${Object.entries(area).map(([k, v]) => `${Math.round((v / total) * 100)} % ${k}`).join(', ')}; ${pieces.length} wrong pieces`)
  const faults = {}
  for (const q of pieces) { const f = (faults[q.fault] ??= { pieces: 0, m2: 0 }); f.pieces++; f.m2 += q.areaM2 }
  console.table(faults)
}

async function scan() {
  const views = String(option('views', 'left,right,chase,ground,high')).split(','), hours = numbers('hours', '13'), step = number('step', 250) / 1_000, last = number('to', km), places = []
  for (const v of views) if (!VIEWS[v]) throw new Error(`No view ${v}. Known: ${Object.keys(VIEWS).join(', ')}`)
  const kms = option('kms') ? numbers('kms') : (() => { const list = []; for (let d = km; d <= last + 1e-9; d += step) list.push(Number(d.toFixed(3))); return list })()
  for (const d of kms) for (const hour of hours) places.push({ km: Number(d.toFixed(3)), hour })
  const jobs = Math.min(number('jobs', 2), places.length), first = await play(), games = [first, ...(await Promise.all(Array.from({ length: jobs - 1 }, () => openGame({ url: first.url, width: viewW, height: viewH }))))], share = Math.ceil(places.length / games.length), cells = []
  try {
    await Promise.all(games.map(async (g, j) => {
      for (let i = j * share; i < Math.min(places.length, (j + 1) * share); i++) {
        const p = places[i], spot = await g.stand(spotAt(scene, p.km), { hour: p.hour, weather: option('weather', 'clear'), date: option('date', '2026-07-01') }), time = `${String(Math.floor(p.hour)).padStart(2, '0')}:${String(Math.round((p.hour % 1) * 60)).padStart(2, '0')}`
        for (const [v, view] of views.entries()) {
          const input = await g.shoot(spot, VIEWS[view], v ? 5 : 12), text = `${legName(scene.leg)}  km ${p.km.toFixed(3)}  ${view}  ${time}`, file = `scan-${p.km.toFixed(3)}-${time.replace(':', '')}-${view}.jpg`
          await sharp(input).jpeg({ quality: 90 }).toFile(join(dir, file))
          cells[i * views.length + v] = { input, text }
        }
      }
    }))
  } finally { await Promise.all(games.slice(1).map((g) => g.close())) }
  const page = views.length * 8
  for (let i = 0; i * page < cells.length; i++) await sheet(cells.slice(i * page, (i + 1) * page), views.length, ...CELL, join(dir, `scan${cells.length > page ? `-${i + 1}` : ''}.jpg`))
  for (const g of games) if (g.errors.length && g !== game) notes.push(`${g.errors.length} page errors: ${g.errors[0]}`)
  console.log(`${places.length} places, ${cells.length} pictures`)
}

async function shot() {
  const g = await play(), spot = await g.stand(spotAt(scene, km, left), { hour: numbers('hours', '13')[0], weather: option('weather', 'clear'), date: option('date', '2026-07-01') }), [eye, look] = ['eye', 'look'].map((k) => { const v = numbers(k, ''); if (v.length !== 3 || !v.every(Number.isFinite)) throw new Error(`--${k} needs AHEAD,LEFT,UP`); return v })
  const file = `shot-${eye.join('_')}-${look.join('_')}.jpg`
  await sharp(await g.shoot(spot, { position: eye, lookAt: look, fov: number('fov', 55), train: flag('train') }, 15)).jpeg({ quality: 92 }).toFile(join(dir, file))
  console.log(file)
}

async function fps() {
  const views = String(option('views', 'seat,chase')).split(','), rows = []
  for (const view of views) {
    const g = await openGame({ url: option('url'), width: 1_440, height: 900, dpr: 1.5 })
    try {
      await g.stand(spotAt(scene, km), { hour: numbers('hours', '13')[0], weather: option('weather', 'clear'), date: option('date', '2026-07-01') })
      const r = await g.ride(view, number('seconds', 30)), kmOf = (s) => (scene.leg.fromStop(s) / 1_000).toFixed(2)
      rows.push({ view, km: `${kmOf(r.fromS)}-${kmOf(r.toS)}`, fps: r.fps, 'worst second': r.worstSecondFps, 'p95 ms': r.p95Ms, 'p99 ms': r.p99Ms, 'max ms': r.maxMs, hitches: r.hitches, draws: r.draws, 'M triangles': Number((r.triangles / 1e6).toFixed(1)) })
    } finally { await g.close() }
  }
  save('fps.json', rows)
  console.table(rows)
  console.log('Name the machine with these numbers, keep the display on, and run one ride at a time')
}

async function all() {
  await refs()
  await guide()
  await roads()
  await buildings()
  await scan()
  const p = await at(), c = p.toLatLon([0, left]), { streets, buildings: b } = known, missing = (rows, f) => rows.filter((r) => r.drawn === 'no').slice(0, 12).map(f).join('\n') || '- none'
  save('report.md', `# ${legName(scene.leg)}, km ${km}${left ? `, ${left} m left` : ''}\n\n${c.lat.toFixed(5)}, ${c.lon.toFixed(5)}. ${Math.round(p.fit.share * 100)} % of the game's streets lie on a real street (median ${p.fit.medianM?.toFixed(1) ?? '-'} m). Route distance ${Math.round(routeAt(scene, km))} m.\n\n## Streets the game does not draw\n\n${missing(streets.rows.filter((r) => !r.foot), (r) => `- ${r.name ?? r.cls}: ${r.cls}, ${r.widthM} m wide (${r.widthFrom}), ${r.lengthM} m`)}\n\n## Buildings the game does not draw\n\n${missing(b.rows, (r) => `- ${r.name ?? r.address ?? r.id}: ${r.use ?? 'no use on the map'}, ${r.areaM2} m2, ${r.levels ? `${r.levels} floors` : r.heightM ? `${r.heightM} m` : 'no height on the map'}, km ${r.km}, ${r.left} m left`)}\n\n## Sources\n\n${[...sources, { name: 'OpenStreetMap', licence: 'ODbL 1.0', credit: '© OpenStreetMap contributors', mayPublish: true }].map((s) => `- ${s.name}: ${s.credit}, ${s.licence}${s.mayPublish ? '' : ' **Do not commit or post.**'}`).join('\n')}\n`)
}

async function draw([kind, out, ...rest]) {
  const need = { sheet: 2, mark: 2, pair: 2 }[kind]
  if (!need || rest.length < need) throw new Error('draw sheet OUT COLS PICTURE... | draw mark OUT PICTURE X,Y,W,H,LABEL... | draw pair OUT BEFORE AFTER')
  mkdirSync(dirname(resolve(out)), { recursive: true })
  if (kind === 'mark') return marked(readFileSync(rest[0]), rest.slice(1).map((b) => b.split(',').map((v, i) => (i < 4 ? Number(v) : v))), out)
  const [cols, files] = kind === 'pair' ? [2, rest] : [Number(rest[0]), rest.slice(1)], { width, height } = await sharp(files[0]).metadata(), w = Math.min(width, Math.floor(2_400 / cols)), h = Math.round((w * height) / width)
  await sheet(files.map((input, i) => ({ input, text: kind === 'pair' ? ['before', 'after'][i] : input.split('/').at(-1) })), cols, w, h, out)
}
