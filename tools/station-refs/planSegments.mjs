#!/usr/bin/env node
/**
 * Read-only planner that slices open measured corridor legs into deterministic
 * 20 km x 5 km (±2.5 km lateral) Swarm-ready refinement segments, grouped by priority:
 *   P1: Chicago <-> New York (Lake Shore Limited & Empire Corridor)
 *   P2: NEC & Maine (New York Penn -> Boston -> Portland -> Brunswick)
 *   P3: Europe (Zurich -> Sargans -> Innsbruck -> Salzburg)
 *
 * Usage:
 *   node tools/station-refs/planSegments.mjs
 *   node tools/station-refs/planSegments.mjs --format json
 *   node tools/station-refs/planSegments.mjs --priority P1 --format md
 *   node tools/station-refs/planSegments.mjs --line erie-buffalo
 *   node tools/station-refs/planSegments.mjs --summary
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

export const DEFAULT_STEP_KM = 20
export const DEFAULT_WIDTH_KM = 5
export const DEFAULT_OVERLAP_KM = 0.5
export const DEFAULT_MIN_TAIL_KM = 4

/** Priority corridor station sequences (travel order, west-to-east). */
const PRIORITY_GROUPS = [
  {
    code: 'P1',
    label: 'P1: Chicago ↔ New York',
    stations: new Set([
      'chicago-union',
      'south-bend',
      'toledo',
      'cleveland',
      'erie',
      'buffalo-depew',
      'rochester',
      'syracuse',
      'albany-rensselaer',
      'poughkeepsie',
      'new-york-penn'
    ]),
    matchLeg: (from, to) => PRIORITY_GROUPS[0].stations.has(from) && PRIORITY_GROUPS[0].stations.has(to)
  },
  {
    code: 'P2',
    label: 'P2: NEC & Maine',
    stations: new Set([
      'new-york-penn',
      'new-haven-union',
      'providence',
      'boston-south',
      'portland-me',
      'freeport',
      'brunswick'
    ]),
    matchLeg: (from, to) => PRIORITY_GROUPS[1].stations.has(from) && PRIORITY_GROUPS[1].stations.has(to)
  },
  {
    code: 'P3',
    label: 'P3: Europe',
    stations: new Set(['zurich-hb', 'sargans', 'innsbruck-hbf', 'salzburg-hbf']),
    matchLeg: () => true
  }
]

const round2 = (v) => Math.round(v * 100) / 100

/** Parse `OPEN_SECTIONS` statically from `src/world/openStations.ts` without Vite SSR boot. */
export function readOpenSections(root = ROOT) {
  const src = readFileSync(join(root, 'src/world/openStations.ts'), 'utf8')
  const match = src.match(/export\s+const\s+OPEN_SECTIONS[^=]*=\s*(\[[\s\S]*?\n\])/)
  if (!match) throw new Error('Could not parse OPEN_SECTIONS from src/world/openStations.ts')
  const sections = []
  for (const row of match[1].matchAll(/\[([^\]]+)\]/g)) {
    const ids = [...row[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
    if (ids.length) sections.push(ids)
  }
  return sections
}

/** Load all measured line specs from `tools/station-refs/lines/*.json`. */
export function readMeasuredLineConfigs(root = ROOT) {
  const dir = join(root, 'tools/station-refs/lines')
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((file) => {
      const id = file.replace(/\.json$/, '')
      const cfg = JSON.parse(readFileSync(join(dir, file), 'utf8'))
      return { id, file: `tools/station-refs/lines/${file}`, ...cfg }
    })
}

export function classifyPriority(from, to) {
  for (const g of PRIORITY_GROUPS) {
    if (g.matchLeg(from, to)) return { code: g.code, label: g.label }
  }
  return { code: 'P3', label: 'P3: Europe' }
}

/** Infer terrain/height data source tag from line JSON. */
function inferTerrainSource(cfg) {
  if (cfg.crossings?.source) return cfg.crossings.source
  if (cfg.from === 'boston-south' || cfg.from === 'portland-me' || cfg.from === 'freeport') return '3dep (portland)'
  if (cfg.heightDatum) return cfg.heightDatum
  return 'estimated-dem'
}

/**
 * Deterministically slice a leg of `legM` metres into nominal `stepKm` segments.
 * A trailing tail shorter than `minTailKm` is absorbed into the final segment
 * so no tiny boundary stub is created.
 */
export function sliceLegSegments(leg, opts = {}) {
  const stepKm = opts.stepKm ?? DEFAULT_STEP_KM
  const widthKm = opts.widthKm ?? DEFAULT_WIDTH_KM
  const overlapKm = opts.overlapKm ?? DEFAULT_OVERLAP_KM
  const minTailKm = opts.minTailKm ?? DEFAULT_MIN_TAIL_KM
  const legKm = round2(leg.legM / 1000)

  const spans = []
  let startKm = 0
  while (startKm < legKm - 1e-6) {
    const nextKm = round2(startKm + stepKm)
    const isLast = nextKm >= legKm || legKm - nextKm < minTailKm
    const endKm = isLast ? legKm : nextKm
    spans.push([startKm, endKm])
    if (isLast) break
    startKm = endKm
  }

  const totalInLeg = spans.length
  const lateralHalfKm = round2(widthKm / 2)

  return spans.map(([sKm, eKm], idx) => {
    const index = idx + 1
    const segId = `${leg.id}-s${String(index).padStart(2, '0')}`
    const inspectFromKm = round2(Math.max(0, sKm - (idx > 0 ? overlapKm : 0)))
    const inspectToKm = round2(Math.min(legKm, eKm + (index < totalInLeg ? overlapKm : 0)))

    const ownedStations = []
    if (index === 1) ownedStations.push(leg.from)
    if (index === totalInLeg && leg.toIsSectionEnd) ownedStations.push(leg.to)

    const arrivalStation = index === totalInLeg && !leg.toIsSectionEnd ? leg.to : null

    return {
      id: segId,
      priority: leg.priority,
      priorityLabel: leg.priorityLabel,
      lineId: leg.id,
      fromStation: leg.from,
      toStation: leg.to,
      index,
      totalInLeg,
      startKm: sKm,
      endKm: eKm,
      lengthKm: round2(eKm - sKm),
      inspectFromKm,
      inspectToKm,
      lateralHalfKm,
      ownedStations,
      arrivalStation,
      terrainSource: leg.terrainSource,
      inspectorCmd: `node tools/station-refs/suspects.mjs --line ${leg.from} --from ${inspectFromKm} --to ${inspectToKm} --reach 600`,
      cardPath: `docs/landscape/segments/${segId}.md`
    }
  })
}

export function planCorridorSegments(root = ROOT, opts = {}) {
  const sections = readOpenSections(root)
  const configs = readMeasuredLineConfigs(root)
  const byPair = new Map(configs.map((c) => [`${c.from}->${c.to}`, c]))

  const openLegs = []
  const missingOpenLegs = []

  for (const section of sections) {
    for (let i = 0; i < section.length - 1; i++) {
      const from = section[i]
      const to = section[i + 1]
      const cfg = byPair.get(`${from}->${to}`)
      if (!cfg) {
        missingOpenLegs.push({ from, to })
        continue
      }
      const prio = classifyPriority(from, to)
      openLegs.push({
        id: cfg.id,
        from,
        to,
        legM: cfg.legM,
        legKm: round2(cfg.legM / 1000),
        priority: prio.code,
        priorityLabel: prio.label,
        toIsSectionEnd: i + 1 === section.length - 1,
        terrainSource: inferTerrainSource(cfg),
        lineFile: cfg.file
      })
    }
  }

  const priorityRank = { P1: 1, P2: 2, P3: 3 }
  openLegs.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority])

  const filteredLegs = openLegs.filter((leg) => {
    if (opts.priority && opts.priority !== 'all' && leg.priority !== opts.priority.toUpperCase()) return false
    if (opts.line && leg.id !== opts.line && leg.from !== opts.line) return false
    return true
  })

  const legsWithSegments = filteredLegs.map((leg) => {
    const segments = sliceLegSegments(leg, opts)
    return { ...leg, segmentCount: segments.length, segments }
  })

  const summaryByPriority = ['P1', 'P2', 'P3'].map((code) => {
    const matching = legsWithSegments.filter((l) => l.priority === code)
    const label = PRIORITY_GROUPS.find((g) => g.code === code).label
    return {
      priority: code,
      label,
      legs: matching.length,
      segments: matching.reduce((sum, l) => sum + l.segmentCount, 0),
      totalKm: round2(matching.reduce((sum, l) => sum + l.legKm, 0))
    }
  })

  return {
    config: {
      stepKm: opts.stepKm ?? DEFAULT_STEP_KM,
      widthKm: opts.widthKm ?? DEFAULT_WIDTH_KM,
      lateralHalfKm: round2((opts.widthKm ?? DEFAULT_WIDTH_KM) / 2),
      overlapKm: opts.overlapKm ?? DEFAULT_OVERLAP_KM,
      minTailKm: opts.minTailKm ?? DEFAULT_MIN_TAIL_KM
    },
    totals: {
      legs: legsWithSegments.length,
      segments: legsWithSegments.reduce((sum, l) => sum + l.segmentCount, 0),
      totalKm: round2(legsWithSegments.reduce((sum, l) => sum + l.legKm, 0))
    },
    summaryByPriority,
    missingOpenLegs,
    legs: legsWithSegments
  }
}

export function formatMarkdown(plan, { summaryOnly = false } = {}) {
  const { config, totals, summaryByPriority, legs } = plan
  const lines = [
    `# Corridor Refinement Plan (${config.stepKm} km × ${config.widthKm} km, ±${config.lateralHalfKm} km lateral, ±${config.overlapKm} km overlap)`,
    '',
    '## Priority Summary',
    '',
    '| Priority | Corridor | Open Legs | Segments | Total km |',
    '| --- | --- | ---: | ---: | ---: |'
  ]
  for (const row of summaryByPriority) {
    if (row.legs === 0 && legs.length > 0) continue
    lines.push(`| ${row.priority} | ${row.label.replace(/^P\d:\s*/, '')} | ${row.legs} | ${row.segments} | ${row.totalKm.toFixed(2)} |`)
  }
  lines.push(`| **Total** | **All selected open legs** | **${totals.legs}** | **${totals.segments}** | **${totals.totalKm.toFixed(2)}** |`)

  if (summaryOnly) return `${lines.join('\n')}\n`

  for (const code of ['P1', 'P2', 'P3']) {
    const groupLegs = legs.filter((l) => l.priority === code)
    if (!groupLegs.length) continue
    lines.push('', `## ${groupLegs[0].priorityLabel}`)
    for (const leg of groupLegs) {
      lines.push(
        '',
        `### ${leg.id} (${leg.from} → ${leg.to}, ${leg.legKm.toFixed(2)} km, ${leg.segmentCount} segments, terrain: ${leg.terrainSource})`,
        '',
        '| Segment ID | Range (km) | Length (km) | Inspect (km) | Owned Stations | Arrival Seam |',
        '| --- | --- | ---: | --- | --- | --- |'
      )
      for (const s of leg.segments) {
        const owned = s.ownedStations.length ? s.ownedStations.map((id) => `\`${id}\``).join(', ') : '—'
        const arrival = s.arrivalStation ? `\`${s.arrivalStation}\`` : '—'
        lines.push(
          `| \`${s.id}\` | ${s.startKm.toFixed(2)}–${s.endKm.toFixed(2)} | ${s.lengthKm.toFixed(2)} | ${s.inspectFromKm.toFixed(2)}–${s.inspectToKm.toFixed(2)} | ${owned} | ${arrival} |`
        )
      }
    }
  }
  return `${lines.join('\n')}\n`
}

function parseCliArgs(argv) {
  const opts = { format: 'md', priority: 'all', line: null, summaryOnly: false, help: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--help' || a === '-h') opts.help = true
    else if (a === '--summary') opts.summaryOnly = true
    else if (a === '--format') opts.format = argv[++i] ?? 'md'
    else if (a === '--priority') opts.priority = argv[++i] ?? 'all'
    else if (a === '--line') opts.line = argv[++i] ?? null
    else if (a === '--step-km') opts.stepKm = Number(argv[++i])
    else if (a === '--width-km') opts.widthKm = Number(argv[++i])
    else if (a === '--overlap-km') opts.overlapKm = Number(argv[++i])
    else if (a === '--min-tail-km') opts.minTailKm = Number(argv[++i])
    else throw new Error(`Unknown option: ${a}`)
  }
  if (!['md', 'json'].includes(opts.format)) throw new Error(`Unsupported --format "${opts.format}" (expected md or json)`)
  return opts
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const opts = parseCliArgs(process.argv.slice(2))
  if (opts.help) {
    console.log('Usage: node tools/station-refs/planSegments.mjs [--format md|json] [--priority P1|P2|P3|all] [--line <lineId|fromStation>] [--summary] [--step-km 20] [--width-km 5] [--overlap-km 0.5] [--min-tail-km 4]')
    process.exit(0)
  }
  const plan = planCorridorSegments(ROOT, opts)
  if (opts.format === 'json') process.stdout.write(`${JSON.stringify(plan, null, 2)}\n`)
  else process.stdout.write(formatMarkdown(plan, { summaryOnly: opts.summaryOnly }))
}
