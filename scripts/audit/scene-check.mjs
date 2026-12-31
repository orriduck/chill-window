#!/usr/bin/env node
/**
 * Fast programmatic scene defect & curb-anchor audit CLI.
 *
 * Usage:
 *   node scripts/audit/scene-check.mjs --station providence
 *   node scripts/audit/scene-check.mjs --all
 *   node scripts/audit/scene-check.mjs --all --out /tmp/scene-check/custom.json
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { auditScene } from '../../src/world/audit/sceneInvariants.ts'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const STATIONS_DIR = join(ROOT, 'public/stations')
const LEVELS_DIR = join(ROOT, 'tools/station-refs/levels')

const KIT_ROAD_FLAG_BRIDGE = 1
const KIT_ROAD_FLAG_ONEWAY = 2

function decodeLayer(flags) {
  const raw = (flags >> 2) & 7
  return raw >= 4 ? raw - 8 : raw
}

function decodeFlatPointsDm(flat) {
  const pts = []
  for (let i = 0; i + 1 < flat.length; i += 2) {
    pts.push({ x: flat[i] * 0.1, z: flat[i + 1] * 0.1 })
  }
  return pts
}

function decodeKitRoads(rawRoads, idPrefix) {
  if (!Array.isArray(rawRoads)) return []
  const out = []
  for (let r = 0; r < rawRoads.length; r++) {
    const row = rawRoads[r]
    if (!Array.isArray(row) || row.length < 6) continue
    let cls, bridge, oneway, layer, halfWidthM, coordOffset
    if (row.length % 2 === 1 && row.length >= 7) {
      cls = row[0]
      const flags = row[1]
      bridge = Boolean(flags & KIT_ROAD_FLAG_BRIDGE)
      oneway = Boolean(flags & KIT_ROAD_FLAG_ONEWAY)
      layer = decodeLayer(flags)
      halfWidthM = row[2] * 0.1
      coordOffset = 3
    } else {
      cls = row[0]
      bridge = Boolean(row[1])
      oneway = false
      layer = bridge ? 1 : 0
      halfWidthM = cls <= 1 ? 5.5 : cls <= 4 ? 4.0 : 2.8
      coordOffset = 2
    }
    const pts = []
    for (let i = coordOffset; i + 1 < row.length; i += 2) {
      pts.push({ x: row[i] * 0.1, z: row[i + 1] * 0.1 })
    }
    if (pts.length >= 2) {
      out.push({ id: `${idPrefix}r${r}`, cls, bridge, oneway, layer, halfWidthM, pts })
    }
  }
  return out
}

function loadRoadLevels(stationId) {
  const gzPath = join(LEVELS_DIR, `${stationId}.out.json.gz`)
  const jsonPath = join(LEVELS_DIR, `${stationId}.out.json`)
  let raw = null
  if (existsSync(gzPath)) {
    raw = JSON.parse(gunzipSync(readFileSync(gzPath)).toString('utf8'))
  } else if (existsSync(jsonPath)) {
    raw = JSON.parse(readFileSync(jsonPath, 'utf8'))
  } else {
    return null
  }

  const roads = []
  if (Array.isArray(raw.roads)) {
    for (let i = 0; i < raw.roads.length; i++) {
      const row = raw.roads[i]
      if (!Array.isArray(row) || row.length < 9) continue
      const cls = row[0]
      const flags = row[1]
      const oneway = Boolean(flags & 1)
      const bridge = Boolean(flags & 2)
      const halfWidthM = row[2]
      const pts = []
      for (let j = 3; j + 2 < row.length; j += 3) {
        pts.push({ x: row[j], z: row[j + 1], y: row[j + 2] })
      }
      if (pts.length >= 2) {
        roads.push({ id: `lvl-${i}`, cls, oneway, bridge, layer: bridge ? 1 : 0, halfWidthM, pts })
      }
    }
  }
  const mouths = Array.isArray(raw.mouths)
    ? raw.mouths.filter((m) => Array.isArray(m) && m.length >= 2).map((m) => ({ x: m[0], z: m[1], radiusM: 10 }))
    : []
  return { roads, mouths }
}

function loadStationInput(stationId) {
  const jsonPath = join(STATIONS_DIR, `${stationId}.json`)
  if (!existsSync(jsonPath)) {
    throw new Error(`Station file not found: ${jsonPath}`)
  }
  const kit = JSON.parse(readFileSync(jsonPath, 'utf8'))

  const levels = loadRoadLevels(stationId)
  const roads = levels ? [...levels.roads, ...decodeKitRoads(kit.roads, 'kit-')] : decodeKitRoads(kit.roads, '')
  const mouths = levels ? levels.mouths : []

  if (Array.isArray(kit.railMouths) && Array.isArray(kit.rails)) {
    for (const [rowIdx, endFlag] of kit.railMouths) {
      const railRow = kit.rails[rowIdx]
      if (!Array.isArray(railRow) || railRow.length < 4) continue
      const i = endFlag === 0 ? 0 : railRow.length - 2
      mouths.push({ x: railRow[i] * 0.1, z: railRow[i + 1] * 0.1, radiusM: 10 })
    }
  }

  const props = []
  if (Array.isArray(kit.trees)) {
    const excluded = new Set(Array.isArray(kit.excludedTreeIndices) ? kit.excludedTreeIndices : [])
    for (let i = 0; i + 1 < kit.trees.length; i += 2) {
      const idx = i / 2
      if (excluded.has(idx)) continue
      props.push({ id: `tree-${idx}`, kind: 'tree', x: kit.trees[i] * 0.1, z: kit.trees[i + 1] * 0.1 })
    }
  }

  const tracks = Array.isArray(kit.rails)
    ? kit.rails
        .filter((r) => Array.isArray(r) && r.length >= 4)
        .map((r) => ({ pts: decodeFlatPointsDm(r), halfWidthM: 2.9 }))
    : []

  const water = Array.isArray(kit.water)
    ? kit.water
        .filter((poly) => Array.isArray(poly) && Array.isArray(poly[0]) && poly[0].length >= 6)
        .map((poly) => ({ ring: decodeFlatPointsDm(poly[0]) }))
    : []

  return {
    has3DRoadLevels: Boolean(levels),
    input: {
      stationId,
      roads,
      props,
      mouths,
      tracks,
      water,
    },
  }
}

function listStationIds() {
  return readdirSync(STATIONS_DIR)
    .filter((f) => f.endsWith('.json') && !f.endsWith('.terrain.json'))
    .map((f) => basename(f, '.json'))
    .sort()
}

function parseArgs(argv) {
  const args = { all: false, station: null, out: null }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--all') args.all = true
    else if (a === '--station') args.station = argv[++i]
    else if (a === '--out') args.out = argv[++i]
    else if (a === '-h' || a === '--help') {
      console.log('Usage: node scripts/audit/scene-check.mjs (--station <id> | --all) [--out <path>]')
      process.exit(0)
    }
  }
  return args
}

function formatMarkdownTable(reports, limit = 15) {
  const sorted = [...reports].sort((a, b) => b.summary.defectScore - a.summary.defectScore)
  const slice = sorted.slice(0, limit)
  const lines = [
    '| Rank | Station | Score | 3D Levels | Steep >8% | Dangling | Span >40m | Jct Nodes | Props in Jct | Flat Hwy Cross | Crossing | Curb Anchors |',
    '| ---: | :--- | ---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ]
  slice.forEach((r, idx) => {
    const c = r.summary.counts
    lines.push(
      `| ${idx + 1} | \`${r.summary.stationId}\` | ${r.summary.defectScore} | ${r.has3DRoadLevels ? 'yes' : 'no'} | ${c.steepSpans} | ${c.danglingEnds} | ${c.longSpans} | ${c.junctionNodes} | ${c.propsInJunctions} | ${c.flattenedInterchanges} | ${c.crossingIssues} | ${c.curbAnchors} |`
    )
  })
  return lines.join('\n')
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.all && !args.station) {
    console.error('Error: specify --station <id> or --all')
    process.exit(1)
  }

  const ids = args.all ? listStationIds() : [args.station]
  const started = Date.now()
  const reports = []

  for (const id of ids) {
    const { has3DRoadLevels, input } = loadStationInput(id)
    const report = auditScene(input)
    reports.push({ ...report, has3DRoadLevels })
  }

  const elapsedMs = Date.now() - started
  const outJson = args.out
    ? resolve(args.out)
    : join('/tmp/scene-check', args.all ? 'all-stations.json' : `${args.station}.json`)
  const outMd = outJson.endsWith('.json') ? outJson.replace(/\.json$/, '.md') : `${outJson}.md`
  mkdirSync(dirname(outJson), { recursive: true })

  const ranked = [...reports].sort((a, b) => b.summary.defectScore - a.summary.defectScore)
  const payload = {
    generatedAt: new Date().toISOString(),
    stationCount: reports.length,
    elapsedMs,
    summaries: ranked.map((r) => ({ ...r.summary, has3DRoadLevels: r.has3DRoadLevels })),
    reports: args.all ? undefined : reports,
    topDetails: args.all ? ranked.slice(0, 15) : undefined,
  }
  writeFileSync(outJson, JSON.stringify(payload, null, 2))

  const header = args.all
    ? `# Scene Check — All ${reports.length} Stations (Top 15 Worst)\n\nElapsed: ${elapsedMs} ms\n\n`
    : `# Scene Check — ${args.station}\n\nElapsed: ${elapsedMs} ms\n\n`
  const md = header + formatMarkdownTable(reports, args.all ? 15 : reports.length) + '\n'
  writeFileSync(outMd, md)

  console.log(md)
  console.log(`JSON report: ${outJson}`)
  console.log(`Markdown report: ${outMd}`)
}

main()
