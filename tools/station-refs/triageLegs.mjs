#!/usr/bin/env node
/**
 * CLI wrapper for inter-station leg triage & batch-repair worklist generation.
 *
 * Accepts either a full scan directory containing `per-leg/<legId>/` (and optional `summary.json`)
 * or a single `runLeg.mjs` output directory containing `faults.json` / `full-leg-faults.json`.
 *
 * Usage:
 *   node tools/station-refs/triageLegs.mjs /path/to/open-legs-scan-27607122 --top 25 --out /path/to/out
 *   node tools/station-refs/triageLegs.mjs /path/to/scan --fault street-gap --corridor "California Zephyr"
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { renderTriageMarkdown, triageLegsData } from './lib/legTriage.mjs'

function readJsonIfExists(filePath) {
  if (!existsSync(filePath)) return null
  return JSON.parse(readFileSync(filePath, 'utf8'))
}

function readTextIfExists(filePath) {
  if (!existsSync(filePath)) return ''
  return readFileSync(filePath, 'utf8')
}

export function loadLegsFromDir(scanDir) {
  const root = resolve(scanDir)
  const summary = readJsonIfExists(join(root, 'summary.json'))
  const summaryById = new Map((summary?.legs ?? []).map((l) => [l.id, l]))

  const perLegDir = join(root, 'per-leg')
  if (existsSync(perLegDir) && statSync(perLegDir).isDirectory()) {
    const legIds = readdirSync(perLegDir)
      .filter((name) => statSync(join(perLegDir, name)).isDirectory())
      .sort()
    return legIds.map((id) => {
      const dir = join(perLegDir, id)
      const meta = summaryById.get(id)
      const pass1 = readJsonIfExists(join(dir, 'pass1.json'))
      const rows =
        readJsonIfExists(join(dir, 'faults.json')) ??
        readJsonIfExists(join(dir, 'full-leg-faults.json')) ??
        []
      const runLog = readTextIfExists(join(dir, 'run.log'))
      return {
        id,
        corridor: meta?.corridor ?? null,
        from: meta?.from ?? pass1?.fromStation ?? null,
        to: meta?.to ?? pass1?.toStation ?? null,
        legKm: meta?.legKm ?? pass1?.legKm ?? null,
        rows: Array.isArray(rows) ? rows : rows.rows ?? [],
        pass1,
        runLog,
        summaryFailedChecks: meta?.failedChecks ?? []
      }
    })
  }

  // Fallback: single runLeg.mjs output directory.
  const rows =
    readJsonIfExists(join(root, 'faults.json')) ??
    readJsonIfExists(join(root, 'full-leg-faults.json'))
  if (rows !== null) {
    const pass1 = readJsonIfExists(join(root, 'pass1.json'))
    const runLog = readTextIfExists(join(root, 'run.log'))
    return [
      {
        id: pass1?.leg ?? basename(root),
        corridor: null,
        from: pass1?.fromStation ?? null,
        to: pass1?.toStation ?? null,
        legKm: pass1?.legKm ?? null,
        rows: Array.isArray(rows) ? rows : rows.rows ?? [],
        pass1,
        runLog,
        summaryFailedChecks: []
      }
    ]
  }

  throw new Error(`No per-leg/ directory or faults.json found under ${root}`)
}

export function parseArgs(argv) {
  const args = { scan: null, out: null, top: 25, fault: null, corridor: null, jsonOnly: false, help: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--scan' || a === '--in') args.scan = argv[++i]
    else if (a === '--out' || a === '-o') args.out = argv[++i]
    else if (a === '--top') args.top = Number(argv[++i])
    else if (a === '--fault') args.fault = argv[++i]
    else if (a === '--corridor') args.corridor = argv[++i]
    else if (a === '--json') args.jsonOnly = true
    else if (a === '--help' || a === '-h') args.help = true
    else if (!a.startsWith('-') && !args.scan) args.scan = a
    else throw new Error(`Unknown flag: ${a}`)
  }
  return args
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    console.log(
      'Usage: node tools/station-refs/triageLegs.mjs <scan-dir> [--top <N>] [--fault <kind>] [--corridor <name>] [--out <dir>] [--json]'
    )
    return
  }
  if (!args.scan) throw new Error('Missing <scan-dir> (or --scan <dir>)')

  const legs = loadLegsFromDir(args.scan)
  const report = triageLegsData(legs, { fault: args.fault, corridor: args.corridor, top: args.top })
  const md = renderTriageMarkdown(report, { sourceLabel: resolve(args.scan) })

  if (args.out) {
    const outDir = resolve(args.out)
    mkdirSync(outDir, { recursive: true })
    const jsonPath = join(outDir, 'worklist.json')
    const mdPath = join(outDir, 'worklist.md')
    writeFileSync(jsonPath, JSON.stringify(report, null, 2) + '\n', 'utf8')
    writeFileSync(mdPath, md, 'utf8')
    console.log(
      JSON.stringify({
        outDir,
        worklistMd: mdPath,
        worklistJson: jsonPath,
        legs: report.totals.legs,
        p0: report.totals.p0,
        p1: report.totals.p1,
        p2: report.totals.p2,
        clusters: report.clusterCount,
        shown: report.worklist.length,
        structuralP0Blockers: report.structuralBlockers.filter((b) => b.level === 'P0').length
      })
    )
    return
  }

  if (args.jsonOnly) console.log(JSON.stringify(report, null, 2))
  else process.stdout.write(md)
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (isDirectRun) {
  try {
    main()
  } catch (err) {
    console.error(`[legs:triage] ${err.message}`)
    process.exit(1)
  }
}
