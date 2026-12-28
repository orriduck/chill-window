#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mergeCaptureSets } from './batches.mjs'
import { adoptCorrections, adoptReviews, readCSV } from './adopt.mjs'
import { digest, importCaptures, makePlan, makeTask, markdown, repositoryInputs, reviewTemplate, summarize } from './audit.mjs'

const HELP = `Offline desktop WINDOW review (Node 26; no browser, network or GPU).
node tools/art-audit/cli.mjs plan --out plan.json [--inventory inventory.json --samples sample-plan.json] [--priority-plan priority-large-stations.json]
node tools/art-audit/cli.mjs import --plan plan.json --records records.jsonl --images image-root --out captures.json [--previous retake.json] [--pack-index FULL_SHA256]
node tools/art-audit/cli.mjs merge --plan plan.json --captures old.json --captures fresh.json --index-proof comparison.json --byte-proof bytes.json --out combined.json
node tools/art-audit/cli.mjs assign --plan plan.json --package station:zurich-hb --role finder --reviewer alice --out tasks/alice.json
node tools/art-audit/cli.mjs template --plan plan.json --captures captures.json --task tasks/alice.json --out reviews/alice.json
node tools/art-audit/cli.mjs report --plan plan.json --captures captures.json --images image-root --reviews reviews --out report.md [--json report.json] [--corrections corrections.json] [--check]
node tools/art-audit/cli.mjs invalidate --captures captures.json --sample sample-id --side left --reason changed-pack --out retake.json
node tools/art-audit/cli.mjs adopt --plan plan.json --captures captures.json --reviewed reviewed.csv --findings findings.jsonl --role finder --reviewer team-a --out reviews/team-a.json
node tools/art-audit/cli.mjs adopt-corrections --captures captures.json --input corrections.json --checked-at ISO_DATE --reviewer rereader --out corrections-normalized.json
All outputs are new files (never overwritten). Import accepts repeated --records.
report --check exits 2 for incomplete review; malformed input/arguments exit 1.
See docs/landscape/DESKTOP_REVIEW.md for capture, annotation and reuse rules.`

function main(argv) {
  const [command, ...args] = argv
  if (!command || command === '--help' || command === 'help') { console.log(HELP); return }
  const allowed = {
    merge: ['out', 'plan', 'captures', 'index-proof', 'byte-proof'],
    adopt: ['out', 'plan', 'captures', 'reviewed', 'findings', 'role', 'reviewer'], 'adopt-corrections': ['out', 'captures', 'input', 'checked-at', 'reviewer'],
    plan: ['out', 'inventory', 'samples', 'priority-plan'], import: ['out', 'plan', 'records', 'images', 'previous', 'pack-index'],
    assign: ['out', 'plan', 'package', 'role', 'reviewer'], template: ['out', 'plan', 'captures', 'task'],
    report: ['out', 'plan', 'captures', 'images', 'reviews', 'json', 'corrections', 'check'], invalidate: ['out', 'captures', 'sample', 'side', 'reason']
  }[command]
  if (!allowed) throw new Error(`Unknown command: ${command}`)
  const opts = {}
  for (let i = 0; i < args.length; i++) {
    const name = args[i].slice(2)
    if (!args[i].startsWith('--') || !allowed.includes(name)) throw new Error(`Unknown argument: ${args[i]}`)
    if (name === 'check') { opts.check = true; continue }
    const value = args[++i]
    if (!value || value.startsWith('--')) throw new Error(`Missing --${name} value`)
    if (name === 'records' || name === 'captures' && command === 'merge') (opts[name] ??= []).push(value)
    else { if (opts[name]) throw new Error(`Duplicate --${name}`); opts[name] = value }
  }
  const need = key => { if (!opts[key]) throw new Error(`Missing --${key}`); return opts[key] }
  const load = key => JSON.parse(readFileSync(need(key), 'utf8'))
  const save = (path, value) => { mkdirSync(dirname(resolve(path)), { recursive: true }); writeFileSync(path, typeof value === 'string' ? value : `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' }) }
  const out = need('out')
  if (command === 'merge') {
    save(out, mergeCaptureSets(load('plan'), need('captures').map(f => JSON.parse(readFileSync(f, 'utf8'))), load('index-proof'), load('byte-proof')))
  } else if (command === 'adopt') {
    const rows = readCSV(readFileSync(need('reviewed'), 'utf8'))
    const findings = readFileSync(need('findings'), 'utf8').split('\n').filter(s => s.trim()).map(s => JSON.parse(s))
    save(out, adoptReviews(load('plan'), load('captures'), rows, findings, need('role'), need('reviewer')))
  } else if (command === 'adopt-corrections') {
    save(out, adoptCorrections(load('captures'), load('input'), need('checked-at'), need('reviewer')))
  } else if (command === 'plan') {
    if (Boolean(opts.inventory) !== Boolean(opts.samples)) throw new Error('Use --inventory and --samples together')
    const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
    const inputs = opts.inventory ? { inventory: load('inventory'), samples: load('samples') } : repositoryInputs(root, execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim())
    save(out, makePlan(inputs.inventory, inputs.samples, opts['priority-plan'] ? load('priority-plan') : []))
  } else if (command === 'import') {
    const records = need('records').flatMap(file => readFileSync(file, 'utf8').split('\n').filter(s => s.trim()).map(line => JSON.parse(line)))
    const selected = opts['pack-index'] ? records.filter(r => r.sourceState?.packIndexSha256 === opts['pack-index']) : records
    if (!selected.length) throw new Error('No records for the requested content fingerprint')
    save(out, importCaptures(load('plan'), selected, need('images'), opts.previous ? load('previous') : null))
  } else if (command === 'assign') {
    save(out, makeTask(load('plan'), need('package'), need('role'), need('reviewer')))
  } else if (command === 'template') {
    save(out, reviewTemplate(load('plan'), load('captures'), load('task')))
  } else if (command === 'invalidate') {
    const captures = load('captures'), sampleId = need('sample'), side = need('side')
    if (!captures.captures.some(c => c.sampleId === sampleId && c.side === side)) throw new Error('Unknown sample/side')
    captures.invalidations.push({ sampleId, side, imageSha256: captures.captures.find(c => c.sampleId === sampleId && c.side === side).imageSha256, reason: need('reason') })
    save(out, captures)
  } else {
    const files = readdirSync(need('reviews')).filter(f => f.endsWith('.json')).sort()
    const bundles = files.map(f => JSON.parse(readFileSync(resolve(opts.reviews, f), 'utf8')))
    const reviews = bundles.flatMap(b => b.reviews ?? [b])
    const report = summarize(load('plan'), load('captures'), reviews, need('images'), opts.corrections ? load('corrections') : [])
    report.importErrors = bundles.flatMap(b => b.importSummary?.errors ?? [])
    if (report.importErrors.length) report.complete = false
    save(out, markdown(report, relative(dirname(resolve(out)), resolve(opts.images)).replaceAll('\\', '/')))
    if (opts.json) save(opts.json, report)
    console.log(JSON.stringify({ revision: report.revision, ...report.metrics, complete: report.complete, errors: report.badReviews.length, reportDigest: digest(report) }))
    if (opts.check && !report.complete) process.exitCode = 2
  }
}
try { main(process.argv.slice(2)) } catch (error) { console.error(error.message); process.exitCode = 1 }
