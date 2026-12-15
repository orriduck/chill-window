#!/usr/bin/env node
// Station reference pipeline. Usage: npm run refs:stations -- <command> [--only a,b] [--pilot] [--refresh]
// Commands: manifest | osm | visual | cards | all | status
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { readManifest, writeManifest } from './lib/manifest.mjs'
import { MAP_DIR, OSM_DIR, OUT_DIR, REFS_DIR } from './lib/paths.mjs'
import { gzipSync } from 'node:zlib'
import { endpointLog, fetchArea, fetchFar, resolveStation } from './lib/osm.mjs'
import { derive } from './lib/derive.mjs'
import { loadGround } from './lib/terrain.mjs'
import { collectVisual } from './lib/visual.mjs'
import { writeCards } from './lib/cards.mjs'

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

async function processStation(st, out) {
  const resolved = await resolveStation(st, { refresh: flag('refresh') })
  const raw = await fetchArea(st, resolved, { refresh: flag('refresh') })
  const farRaw = await fetchFar(st, resolved, { refresh: flag('refresh') })
  const terrain = await loadGround(resolved.lat, resolved.lon, 5200)
  const { data, png, massing } = derive(st, resolved, raw, farRaw, terrain.ground)
  if (terrain.error) data.rings.terrainError = terrain.error
  const json = JSON.stringify(data)
  writeFileSync(out, json + '\n')
  writeFileSync(join(OSM_DIR, `${st.id}.massing.json.gz`), gzipSync(JSON.stringify(massing), { level: 9 }))
  writeFileSync(join(MAP_DIR, `${st.id}.png`), png)
  const r = data.rings.rings
  return {
    log: {
      ok: true,
      endpoint: raw.endpoint,
      method: resolved.method,
      offsetFromTableM: resolved.offsetFromTableM,
      buildings: data.summary.buildingCount,
      rings: { A: r.A.buildings, B: r.B.buildings, C: r.C.buildings },
      bytes: json.length,
      png: png.length
    },
    text: `${resolved.method} (+${resolved.offsetFromTableM} m) rings A/B/C ${r.A.buildings}/${r.B.buildings}/${r.C.buildings}, C seen ${r.C.visibleFromTrackPct} %, tris ${data.rings.cost.total.triangles}, json ${(json.length / 1024).toFixed(0)} KB, png ${(png.length / 1024).toFixed(0)} KB`
  }
}

async function runOsm(manifest) {
  mkdirSync(OSM_DIR, { recursive: true })
  mkdirSync(MAP_DIR, { recursive: true })
  const list = selectStations(manifest)
  let i = 0
  for (const st of list) {
    i++
    const out = join(OSM_DIR, `${st.id}.json`)
    if (existsSync(out) && !flag('refresh') && !flag('rederive')) {
      console.log(`[${i}/${list.length}] ${st.id}: done (use --refresh or --rederive)`)
      continue
    }
    for (let attempt = 0; attempt < OUTAGE_RETRIES; attempt++) {
      try {
        const line = await processStation(st, out)
        updateRunLog('osm', st.id, line.log)
        console.log(`[${i}/${list.length}] ${st.id}: ${line.text}`)
        break
      } catch (err) {
        updateRunLog('osm', st.id, { ok: false, error: String(err.message).slice(0, 400) })
        console.error(`[${i}/${list.length}] ${st.id}: FAILED (attempt ${attempt + 1}/${OUTAGE_RETRIES}) ${err.message}`)
        if (attempt < OUTAGE_RETRIES - 1) await new Promise((r) => setTimeout(r, OUTAGE_PAUSE_MS))
      }
    }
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
if (cmd === 'osm' || cmd === 'all') await runOsm(manifest)
if (cmd === 'visual' || cmd === 'all') await runVisual(manifest)
if (cmd === 'cards' || cmd === 'all') console.log(`cards: ${writeCards(manifest)} written`)
if (cmd === 'status') status(manifest)
