#!/usr/bin/env node
// Station reference pipeline. Usage: npm run refs:stations -- <command> [--only a,b] [--pilot] [--refresh] [--buildings-supplement overture] [--overture-release 2026-12-16.0]
// Commands: manifest | osm | rails | streets | road-graph | qa-overlay | visual | viewpoints | cards | kit | track | corridor | train | all | status
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { readManifest, writeManifest } from './lib/manifest.mjs'
import { MAP_DIR, OSM_DIR, OUT_DIR, REFS_DIR, ROOT, STREETS_DIR } from './lib/paths.mjs'
import { gzipSync } from 'node:zlib'
import { endpointLog, fetchArea, fetchFar, resolveStation } from './lib/osm.mjs'
import { DEFAULT_OVERTURE_RELEASE, applyOvertureSupplement, cutStation, dropRegion, ensureRegion, hasOsmium, prefetch, readElements, regionTimestamp, regionsFor, stationPbf } from './lib/extract.mjs'
import { derive, snapToTrack } from './lib/derive.mjs'
import { loadGround } from './lib/terrain.mjs'
import { collectVisual } from './lib/visual.mjs'
import { writeCards } from './lib/cards.mjs'
import { districtIds } from './lib/districts.mjs'
import { writeKit } from './lib/kit.mjs'
import { writeTerrainGrid } from './lib/terrainGrid.mjs'
import { collectViewpoints } from './lib/viewpoints.mjs'
import { TRAIN_REFS_DIR, collectTrainRefs } from './lib/trainRefs.mjs'
import { writeStreets } from './lib/streets.mjs'

const args = process.argv.slice(2)
const cmd = args.find((a) => !a.startsWith('--')) ?? 'status'
const flag = (name) => args.includes(`--${name}`)
const opt = (name) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : undefined
}

function selectStations(manifest, { defaultPilot = false } = {}) {
  const only = opt('only')?.split(',').map((s) => s.trim())
  if (only) return manifest.stations.filter((s) => only.includes(s.id))
  if (flag('pilot') || defaultPilot) return manifest.stations.filter((s) => s.pilot)
  return manifest.stations
}

// When every Overpass mirror fails, pause and retry the same station instead of failing the rest.
const OUTAGE_RETRIES = Number(opt('outage-retries') ?? 12)
const OUTAGE_PAUSE_MS = 600000

const RUN_LOG = join(OUT_DIR, 'run-log.json')

function readRunLog() {
  return existsSync(RUN_LOG) ? JSON.parse(readFileSync(RUN_LOG, 'utf8')) : { osm: {}, visual: {} }
}

function writeRunLog(log) {
  writeFileSync(RUN_LOG, JSON.stringify(log, null, 1) + '\n')
}

// Re-read before each write so a parallel `visual` and `osm` run do not overwrite each other.
function updateRunLog(section, id, value) {
  const log = readRunLog()
  log[section] = { ...(log[section] ?? {}), [id]: value }
  writeRunLog(log)
}

const SOURCE = opt('source') ?? (hasOsmium() ? 'extract' : 'overpass')
const BUILDINGS_SUPPLEMENT = opt('buildings-supplement')
if (BUILDINGS_SUPPLEMENT && BUILDINGS_SUPPLEMENT !== 'overture') {
  throw new Error(`unsupported --buildings-supplement "${BUILDINGS_SUPPLEMENT}" (supported: overture)`)
}
const OVERTURE_RELEASE = opt('overture-release') ?? DEFAULT_OVERTURE_RELEASE
const regionTimes = new Map()

async function loadSource(st) {
  if (SOURCE === 'overpass') {
    const resolved = await resolveStation(st, { refresh: flag('refresh') })
    const raw = await fetchArea(st, resolved, { refresh: flag('refresh') })
    const farRaw = await fetchFar(st, resolved, { refresh: flag('refresh') })
    if (BUILDINGS_SUPPLEMENT === 'overture') {
      const merged = await applyOvertureSupplement(st, raw.elements, { release: OVERTURE_RELEASE, refresh: flag('refresh') })
      raw.elements = merged.elements
      raw.buildingsSupplement = { provider: 'overture', release: merged.release, added: merged.added, backfilledHeights: merged.backfilledHeights }
    }
    return { resolved, src: { raw, farRaw }, endpoint: raw.endpoint }
  }
  const regions = regionsFor(st)
  if (!regions.length) throw new Error('no Geofabrik region covers the station')
  const prev = existsSync(stationPbf(st.id)) && existsSync(join(OSM_DIR, `${st.id}.json`)) ? JSON.parse(readFileSync(join(OSM_DIR, `${st.id}.json`), 'utf8')) : null
  if (!prev?.osmDataTimestamp) {
    for (const r of regions) {
      ensureRegion(r)
      if (!regionTimes.has(r.id)) regionTimes.set(r.id, regionTimestamp(r.id))
    }
  }
  let elements = await readElements(cutStation(st, regions))
  let buildingsSupplement
  if (BUILDINGS_SUPPLEMENT === 'overture') {
    const merged = await applyOvertureSupplement(st, elements, { release: OVERTURE_RELEASE, refresh: flag('refresh') })
    elements = merged.elements
    buildingsSupplement = { provider: 'overture', release: merged.release, added: merged.added, backfilledHeights: merged.backfilledHeights }
  }
  const resolved = await resolveStation(st, { elements })
  const endpoint = `geofabrik:${regions.map((r) => r.id).join('+')}`
  const osmBase = prev?.osmDataTimestamp ?? regionTimes.get(regions[0].id)
  const fetchedAt = prev?.fetched ?? new Date().toISOString().slice(0, 10)
  const raw = { center: { lat: resolved.lat, lon: resolved.lon }, endpoint, osmBase, fetchedAt, elements, ...(buildingsSupplement ? { buildingsSupplement } : {}) }
  return { resolved, src: { raw, full: true }, endpoint, regions }
}

async function processStation(st, out) {
  const loaded = await loadSource(st)
  const { src, endpoint } = loaded
  const raw = src.raw
  const resolved = snapToTrack(st, loaded.resolved, raw)
  const terrain = await loadGround(resolved.lat, resolved.lon, src.full ? 10300 : 5200)
  const { data, png, massing } = derive(st, resolved, src, terrain.ground)
  if (terrain.error) data.rings.terrainError = terrain.error
  const json = JSON.stringify(data)
  writeFileSync(out, json + '\n')
  const massingGz = gzipSync(JSON.stringify(massing), { level: 9 })
  const massingBytes = massingGz.length
  writeFileSync(join(OSM_DIR, `${st.id}.massing.json.gz`), massingGz)
  writeFileSync(join(MAP_DIR, `${st.id}.png`), png)
  const r = data.rings.rings
  return {
    log: {
      ok: true,
      endpoint,
      method: resolved.method,
      offsetFromTableM: resolved.offsetFromTableM,
      buildings: data.summary.buildingCount,
      rings: { A: r.A.buildings, B: r.B.buildings, C: r.C.buildings, D: r.D?.buildings },
      committedBytes: json.length + massingBytes + png.length,
      bytes: json.length,
      png: png.length
    },
    text: `${resolved.method} (+${resolved.offsetFromTableM} m) rings A/B/C/D ${r.A.buildings}/${r.B.buildings}/${r.C.buildings}/${r.D?.buildings ?? '-'}, C seen ${r.C.visibleFromTrackPct} %, tris ${data.rings.cost.total.triangles}, json ${(json.length / 1024).toFixed(0)} KB, png ${(png.length / 1024).toFixed(0)} KB`
  }
}

async function runOsm(manifest) {
  mkdirSync(OSM_DIR, { recursive: true })
  mkdirSync(MAP_DIR, { recursive: true })
  let list = selectStations(manifest)
  // Extract source: group stations by region and drop each region file once its last station is cut.
  const needs = new Map()
  if (SOURCE === 'extract') {
    const regionOf = new Map(list.map((st) => [st.id, regionsFor(st)]))
    list = [...list].sort((a, b) => regionOf.get(a.id)[0].id.localeCompare(regionOf.get(b.id)[0].id))
    for (const rs of regionOf.values()) for (const r of rs) needs.set(r.id, (needs.get(r.id) ?? 0) + 1)
    list.release = (st) => {
      for (const r of regionOf.get(st.id)) {
        needs.set(r.id, needs.get(r.id) - 1)
        if (needs.get(r.id) === 0 && !flag('keep-extracts')) dropRegion(r.id)
      }
    }
  }
  const retries = SOURCE === 'extract' ? 2 : OUTAGE_RETRIES
  const pause = SOURCE === 'extract' ? 30000 : OUTAGE_PAUSE_MS
  let i = 0
  for (const st of list) {
    i++
    const out = join(OSM_DIR, `${st.id}.json`)
    if (existsSync(out) && !flag('refresh') && !flag('rederive') && !flag('upgrade')) {
      console.log(`[${i}/${list.length}] ${st.id}: done (use --refresh or --rederive)`)
      list.release?.(st)
      continue
    }
    if (flag('upgrade') && existsSync(out) && JSON.parse(readFileSync(out, 'utf8')).rings?.D) {
      list.release?.(st)
      continue
    }
    for (let attempt = 0; attempt < retries; attempt++) {
      try {
        const line = await processStation(st, out)
        updateRunLog('osm', st.id, line.log)
        console.log(`[${i}/${list.length}] ${st.id}: ${line.text}`)
        break
      } catch (err) {
        updateRunLog('osm', st.id, { ok: false, error: String(err.message).slice(0, 400) })
        console.error(`[${i}/${list.length}] ${st.id}: FAILED (attempt ${attempt + 1}/${retries}) ${process.env.DEBUG ? err.stack : err.message}`)
        if (attempt < retries - 1) await new Promise((r) => setTimeout(r, pause))
      }
    }
    list.release?.(st)
  }
  const used = {}
  for (const e of endpointLog) used[e.endpoint] = (used[e.endpoint] ?? []).concat(e.ok ? 'ok' : e.error)
  const log = readRunLog()
  log.overpassEndpoints = { ...(log.overpassEndpoints ?? {}), ...Object.fromEntries(Object.entries(used).map(([k, v]) => [k, { ok: v.filter((x) => x === 'ok').length, failed: v.filter((x) => x !== 'ok').length, lastError: v.filter((x) => x !== 'ok').pop() }])) }
  writeRunLog(log)
}

async function runVisual(manifest) {
  mkdirSync(REFS_DIR, { recursive: true })
  for (const st of selectStations(manifest, { defaultPilot: !flag('all-stations') })) {
    const osmPath = join(OSM_DIR, `${st.id}.json`)
    const osm = existsSync(osmPath) ? JSON.parse(readFileSync(osmPath, 'utf8')) : null
    const refs = await collectVisual(st, osm, { refresh: flag('refresh') })
    writeFileSync(join(REFS_DIR, `${st.id}.json`), JSON.stringify(refs, null, 1) + '\n')
    updateRunLog('visual', st.id, Object.fromEntries(Object.entries(refs.sourceStatus).map(([k, v]) => [k, v.status])))
    console.log(`${st.id}: ${Object.entries(refs.sourceStatus).map(([k, v]) => `${k}=${v.status}${v.count != null ? `(${v.count})` : ''}`).join(' ')}`)
  }
}

function status(manifest) {
  const log = readRunLog()
  const ok = Object.values(log.osm).filter((v) => v.ok).length
  const failed = Object.entries(log.osm).filter(([, v]) => !v.ok)
  console.log(`stations: ${manifest.stations.length}, osm ok: ${ok}, failed: ${failed.length}, visual: ${Object.keys(log.visual).length}`)
  for (const [id, v] of failed) console.log(`  ${id}: ${v.error}`)
}

if (cmd === 'manifest' || cmd === 'all') {
  const m = await writeManifest()
  console.log(`manifest: ${m.stationCount} stations`)
}
const manifest = readManifest()
if (cmd === 'track') {
  const { buildRealLine, writeRealTrackModule } = await import('./lib/track.mjs')
  const terminusIds = new Set((opt('terminus') ?? 'zurich-hb').split(','))
  const game = flag('no-settle') ? null : await (await import('./lib/settle.mjs')).openSettle()
  for (const st of selectStations(manifest)) {
    const r = await buildRealLine(st, { refresh: flag('refresh'), terminus: terminusIds.has(st.id), settle: game?.settle })
    if (r.settled) console.log(`${st.id} drawn line off the traced track, before and after settling:`, JSON.stringify(r.settled))
    for (const leg of ['inbound', 'outbound']) console.log(`${st.id} ${leg}: ${r[leg].kappa.length * r.stepM} m, off the real line max ${r[leg].maxErrM} m, p90 ${r[leg].p90ErrM} m within 9.6 km`)
  }
  await game?.close()
  const { readdirSync } = await import('node:fs')
  writeRealTrackModule(readdirSync(OSM_DIR).filter((f) => f.endsWith('.line.json')).map((f) => f.replace('.line.json', '')))
}
if (cmd === 'corridor') {
  const { writeCorridor } = await import('./lib/corridor.mjs')
  for (const st of selectStations(manifest, { defaultPilot: true })) {
    console.log('corridor', JSON.stringify(await writeCorridor(st, { buildingsSupplement: BUILDINGS_SUPPLEMENT, overtureRelease: OVERTURE_RELEASE, refresh: flag('refresh') })))
  }
}
if (cmd === 'prefetch') {
  const todo = selectStations(manifest).filter((st) => {
    const out = join(OSM_DIR, `${st.id}.json`)
    return !existsSync(out) || !JSON.parse(readFileSync(out, 'utf8')).rings?.D
  })
  const regions = new Map()
  for (const st of [...todo].sort((a, b) => regionsFor(a)[0].id.localeCompare(regionsFor(b)[0].id))) for (const r of regionsFor(st)) regions.set(r.id, r)
  console.log(`prefetch: ${regions.size} regions for ${todo.length} stations`)
  await prefetch([...regions.values()], Number(opt('jobs') ?? 3))
}
if (cmd === 'osm' || cmd === 'all') await runOsm(manifest)
if (cmd === 'rails') {
  const { writeYardRails } = await import('./lib/yardRails.mjs')
  for (const st of selectStations(manifest, { defaultPilot: true })) console.log('rails', JSON.stringify(await writeYardRails(st, OSM_DIR, Number(opt('line-m') ?? 10_500))))
}
if (cmd === 'streets') {
  for (const st of selectStations(manifest, { defaultPilot: true })) {
    const regions = regionsFor(st)
    for (const r of regions) ensureRegion(r)
    console.log('streets', JSON.stringify(await writeStreets(st, regions, regionTimestamp(regions[0].id))))
    if (!flag('keep-extracts')) for (const r of regions) dropRegion(r.id)
  }
}
if (cmd === 'decks') {
  const { writeDecks } = await import('./lib/decks.mjs')
  const [st] = selectStations(manifest), ways = opt('ways')?.split(',')
  if (!opt('only') || !st || !ways) throw new Error('usage: cli.mjs decks --only <id> --ways <OSM way>,<OSM way>')
  console.log('decks', JSON.stringify(await writeDecks(st, ways, OSM_DIR, join(ROOT, 'public/stations'))))
}
if (cmd === 'visual' || cmd === 'all') await runVisual(manifest)
if (cmd === 'viewpoints') {
  for (const st of selectStations(manifest, { defaultPilot: true })) {
    const v = await collectViewpoints(st)
    console.log(`viewpoints ${st.id}: ${v.viewpoints.length} (panoramax ${v.sources.panoramax}, commons ${v.sources.commons}, manual ${v.sources.manual}); missing for ${v.missing.map((m) => m.shot).join(', ') || 'none'}`)
  }
}
if (cmd === 'train') {
  const only = process.argv.find((a) => a.startsWith('--model='))?.split('=')[1]
  const dirs = only ? [join(TRAIN_REFS_DIR, 'passing', only)] : [TRAIN_REFS_DIR]
  for (const d of dirs) console.log('train refs', d.replace(ROOT + '/', ''), JSON.stringify(await collectTrainRefs(d)))
}
if (cmd === 'palette') {
  const { measurePalette } = await import('./lib/palette.mjs')
  for (const st of selectStations(manifest, { defaultPilot: true })) console.log('palette', JSON.stringify(await measurePalette(st.id)))
}
if (cmd === 'cards' || cmd === 'all') console.log(`cards: ${writeCards(manifest)} written`)
if (cmd === 'status') status(manifest)
if (cmd === 'road-graph') {
  const { benchmarkStationRoadGraph } = await import('./lib/roadGraph.mjs')
  const ids = opt('only')?.split(',').map((s) => s.trim()) ?? ['zurich-hb', 'basel-sbb', 'plovdiv']
  const results = []
  for (const id of ids) {
    const sPath = join(STREETS_DIR, `${id}.json`)
    if (!existsSync(sPath)) {
      console.error(`road-graph: missing ${sPath}`)
      process.exitCode = 1
      continue
    }
    const oPath = join(OSM_DIR, `${id}.json`)
    const kPath = join(ROOT, 'public/stations', `${id}.json`)
    const streets = JSON.parse(readFileSync(sPath, 'utf8'))
    const osm = existsSync(oPath) ? JSON.parse(readFileSync(oPath, 'utf8')) : null
    const kit = existsSync(kPath) ? JSON.parse(readFileSync(kPath, 'utf8')) : null
    results.push(benchmarkStationRoadGraph({ id, streets, osm, kit }))
  }
  if (flag('json')) {
    console.log(JSON.stringify(results, null, 2))
  } else {
    for (const r of results) {
      const b = r.before
      const a = r.after
      const sz = r.size
      console.log(
        `${r.id} (${r.runtimeMs} ms): seams ${b.seams}->${a.seams}, junctions ${b.junctions}->${a.junctions} (bad ${b.badJunctionsPct}%->${a.badJunctionsPct}%, pinnedDrift ${a.pinnedJunctionMaxDriftM} m), p90 ${a.centrelineDriftP90M} m, stubs ${b.microStubs}->${a.microStubs}, duals ${a.pairedDualCarriageways} (${a.pairedBoulevards} blvds), bridges ${a.bridgesTotal} (rail ${a.railBridgesPreserved}, water ${a.waterBridges}, maxGrade ${a.maxRampGrade}), portals ${a.tunnelPortals}, jsonGz ${(sz.compiledJson.gzipBytes / 1024).toFixed(1)} KB (binGz ${(sz.compiledBinary.gzipBytes / 1024).toFixed(1)} KB, estGlbGzDelta ${sz.estimatedPackImpact.estimatedGlbGzipDeltaBytes} B)`
      )
    }
  }
}
if (cmd === 'qa-overlay') {
  const { buildQaOverlayManifest, fetchOrthoTiles, writeQaOverlayHtml } = await import('./lib/qaOverlay.mjs')
  const zoom = Number(opt('zoom') ?? 16)
  const halfExtentM = Number(opt('radius') ?? 500)
  const doFetch = flag('fetch') && !flag('dry-run') && !flag('manifest')
  const htmlOut = opt('html')
  const out = []
  for (const st of selectStations(manifest, { defaultPilot: true })) {
    const oPath = join(OSM_DIR, `${st.id}.json`)
    const osm = existsSync(oPath) ? JSON.parse(readFileSync(oPath, 'utf8')) : null
    const point = osm?.resolved ? { lat: osm.resolved.lat, lon: osm.resolved.lon } : { lat: st.lat, lon: st.lon }
    const m = buildQaOverlayManifest({
      id: st.id,
      name: st.name,
      country: st.country,
      lat: point.lat,
      lon: point.lon,
      zoom,
      halfExtentM,
      travelBearingDeg: osm?.frame?.travelBearingDeg ?? st.bearingToNextDeg ?? 0
    })
    if (doFetch) m.fetch = await fetchOrthoTiles(m)
    if (htmlOut) writeQaOverlayHtml(m, htmlOut)
    out.push(m)
  }
  if (flag('json') || flag('manifest')) {
    console.log(JSON.stringify(out.length === 1 ? out[0] : out, null, 2))
  } else {
    for (const m of out) {
      const f = m.fetch ? `, fetched=${m.fetch.fetched} cached=${m.fetch.cached} failed=${m.fetch.failed}` : ' (dry-run)'
      console.log(`qa-overlay ${m.id} (${m.country}): ortho=${m.ortho.provider ?? 'none'} tiles=${m.ortho.tileCount} z=${m.zoom} street=panoramax,mapillary,kartaview${f}`)
    }
  }
}
if (cmd === 'kit') {
  const line = readFileSync(join(ROOT, 'src/world/stations/stationKits.ts'), 'utf8').match(/STATION_KIT_IDS[^=]*=\s*\[([^\]]*)\]/)
  const listed = [...(line?.[1] ?? '').matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1])
  const ids = opt('only')?.split(',').map((s) => s.trim()) ?? [...listed, ...districtIds]
  for (const id of ids) console.log('kit', JSON.stringify(writeKit(id, OSM_DIR, join(ROOT, 'public/stations'))))
  for (const id of ids) console.log('terrain', JSON.stringify(await writeTerrainGrid(id, OSM_DIR, join(ROOT, 'public/stations'))))
}
