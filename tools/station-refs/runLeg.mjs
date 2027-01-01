#!/usr/bin/env node
/**
 * One run for a stretch of line: bake its map data, check it, and grade each fault P0, P1 or P2 (tools/station-refs/lib/faults.mjs).
 *
 * usage: node tools/station-refs/runLeg.mjs LINE [--from KM] [--to KM] [--base REF] [--look N] [--out DIR]
 *        node tools/station-refs/runLeg.mjs LINE --profile PROFILE.json.gz --extract REGION.osm.pbf [--steps ...] [--keep] [--pin]   # bakes the data first
 *        node tools/station-refs/runLeg.mjs --faults                                                                             # the list of fault classes
 *
 * LINE is a file of tools/station-refs/lines/. Its stations must be open on your branch (src/world/openStations.ts).
 * --base REF measures that commit too, with the checks of this one, and lists added, gone and worsened places.
 * --levels DIR adds which way is on top at each crossing and what each piece of ground is, from a folder of
 *   `npm run scene -- layers LEG --from KM --to KM --out DIR`; --levels-before DIR is the same for the base. Give DIR more than once with commas.
 * --look N takes pictures of the N worst faults and of N places without a P0 or P1, in DIR/look: look at both. It needs a fresh `npm run build`.
 * It ends with 1 when a current P0/P1 is left (including needs-review), a check fails, or a matched fault worsens.
 * Pass-1 windows always use a single full-leg scan, even with --from/--to. The report is DIR/report.md; rows are in DIR/faults.json.
 */
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FAULTS, LEVELS, blocksFinder, compareFaults, gradeRow, layerRows, levelOfCheck } from './lib/faults.mjs'
import { inspectLeg } from './lib/finder.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), args = process.argv.slice(2), line = args[0]
const option = (name, or) => { const i = args.indexOf(`--${name}`); return i < 0 ? or : args[i + 1] }
if (args.includes('--faults')) {
  console.log(faultTable())
  process.exit(0)
}
const settings = resolve(ROOT, `tools/station-refs/lines/${line}.json`)
if (!line || !existsSync(settings)) throw new Error('usage: runLeg.mjs LINE [--from KM] [--to KM] [--base REF] [--look N] [--out DIR] [--profile FILE --extract FILE], or --faults')
const { from: station, planCheck } = JSON.parse(readFileSync(settings, 'utf8')), out = resolve(option('out', `/tmp/run-leg/${line}`))
if (out.startsWith(ROOT)) throw new Error('Write the report outside the repository')
const range = ['from', 'to'].flatMap((n) => (option(n) ? [`--${n}`, option(n)] : [])), fromKm = Number(option('from', 0)), toKm = Number(option('to', Infinity))
mkdirSync(out, { recursive: true })

if (option('profile')) {
  const pass = ['profile', 'extract', 'steps'].flatMap((n) => (option(n) ? [`--${n}`, option(n)] : []))
  await run(ROOT, 'tools/station-refs/rebakeLeg.mjs', line, ...pass, ...['--keep', '--pin'].filter((f) => args.includes(f)))
}

const base = option('base'), [{ checks, fullRows, rows }, heights, plans, old] = await Promise.all([
  inspectLeg({ leg: line, inspect: () => inspect(ROOT, 'full-leg-faults'), fromKm, toKm }),
  railHeights(),
  planCheck ? import(`./${planCheck}`).then((m) => m.planCheck()) : [],
  base ? atBase(base) : null
])
const layersOf = (name) => (option(name) ?? '').split(',').filter(Boolean).flatMap((dir) => layerRows(JSON.parse(readFileSync(resolve(dir, 'layers.json'), 'utf8')))).filter((r) => r.km >= fromKm && r.km <= toKm)
rows.push(...layersOf('levels')); old?.push(...layersOf('levels-before'))
const failed = [...checks.failures.map((text) => ({ check: /^\[(.*?)\]/.exec(text)[1], text: text.replace(/^\[.*?\] /, '') })), ...heights, ...plans].map((f) => ({ ...f, level: levelOfCheck(f.check) }))
const diff = old && compareFaults(rows, old), { added, gone, worsened } = diff ?? {}
writeFileSync(resolve(out, 'full-leg-faults.json'), JSON.stringify(fullRows, null, 1))
writeFileSync(resolve(out, 'faults.json'), JSON.stringify(rows, null, 1))
writeFileSync(resolve(out, 'pass1.json'), JSON.stringify(checks, null, 1))
if (diff) writeFileSync(resolve(out, 'diff.json'), JSON.stringify(diff, null, 1))
const report = write()
writeFileSync(resolve(out, 'report.md'), report)
console.log(report)
if (option('look')) await look(Number(option('look')))
process.exit(blocksFinder({ failed, rows: fullRows, diff }) ? 1 : 0)

function run(cwd, script, ...argv) {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [script, ...argv], { cwd }), text = []
    for (const s of [child.stdout, child.stderr]) s.on('data', (d) => text.push(d))
    child.on('error', fail)
    child.on('close', (code) => (code ? fail(new Error(`${script} stopped with ${code}\n${Buffer.concat(text).toString().slice(-2_000)}`)) : done(Buffer.concat(text).toString())))
  })
}

async function inspect(root, name) {
  const file = resolve(out, `${name}.json`)
  await run(root, 'tools/station-refs/suspects.mjs', '--line', station, '--limit', '0', '--json', file, ...(option('jobs') ? ['--jobs', option('jobs')] : []))
  return JSON.parse(readFileSync(file, 'utf8')).map(gradeRow).sort((a, b) => a.level.localeCompare(b.level) || (b.deg ?? 90) - (a.deg ?? 90))
}

async function railHeights() {
  const { loadSourceModules } = await import('../../scripts/lib/ssr.mjs'), { GROUND_FILE, HEIGHT_MODULES, gameHeights, judgeHeights } = await import('../../scripts/lib/legHeights.mjs')
  const { server, modules } = await loadSourceModules(HEIGHT_MODULES)
  await modules[8].loadScapes()
  const legs = gameHeights(modules).filter((l) => l.id.startsWith(station))
  await server.close()
  return judgeHeights(legs, JSON.parse(readFileSync(resolve(ROOT, GROUND_FILE), 'utf8'))).filter((r) => r.fault).map((r) => ({ check: 'Rail heights', text: `${r.id}: ${r.fault}` }))
}

/** The rows of another commit, measured with the checks of this one. */
async function atBase(ref) {
  const dir = resolve(out, 'base')
  const drop = () => { if (existsSync(dir)) execFileSync('git', ['worktree', 'remove', '--force', dir], { cwd: ROOT }) }
  drop()
  execFileSync('git', ['worktree', 'add', '--detach', '--quiet', dir, ref], { cwd: ROOT })
  try {
    symlinkSync(resolve(ROOT, 'node_modules'), resolve(dir, 'node_modules'))
    for (const file of ['suspects.mjs', 'lib/openLine.mjs', 'lib/roadShape.mjs']) cpSync(resolve(ROOT, 'tools/station-refs', file), resolve(dir, 'tools/station-refs', file))
    const full = await inspect(dir, 'base-full-leg-faults'), rows = full.filter((r) => r.km >= fromKm && r.km <= toKm)
    writeFileSync(resolve(out, 'base-faults.json'), JSON.stringify(rows, null, 1))
    return rows
  } finally {
    rmSync(resolve(dir, 'node_modules'), { force: true })
    drop()
  }
}

function count(list, level) {
  return list.filter((f) => f.level === level).length
}

function write() {
  const where = (f) => `km ${f.km.toFixed(2)}, ${Math.abs(f.right)} m ${f.right < 0 ? 'left' : 'right'}`, bad = fullRows.filter((f) => f.level !== 'P2'), most = 40
  const kinds = [...new Set([...rows, ...(old ?? [])].map((f) => f.kind))], cell = (list, k) => ['P0', 'P1', 'P2'].map((l) => count(list.filter((f) => f.kind === k), l)).join(' / ')
  const windows = checks.checks.suspects.windows
  return [
    `# ${line}${range.length ? `, km ${fromKm} to ${Number.isFinite(toKm) ? toKm : 'the end'}` : ''}`, '',
    'Pass-1 is strict. Checks, suspect windows and current P0/P1 blockers cover the **whole leg**; the comparison table uses the requested range.', '',
    `| Level | ${old ? `At ${base} | Now | Added | Worsened | Gone` : 'Faults'} |`, `| --- | ${old ? '---: | ---: | ---: | ---: | ---:' : '---:'} |`,
    ...['P0', 'P1', 'P2'].map((l) => `| ${l} | ${old ? `${count(old, l)} | ${count(rows, l)} | ${count(added, l)} | ${count(worsened.map((w) => w.after), l)} | ${count(gone, l)}` : count(rows, l)} |`), '',
    ...Object.entries(LEVELS).map(([l, text]) => `- **${l}**: ${text}`), '',
    'A **needs-review** row keeps its measured level: a possible false positive is not a P2 waiver. Current P0/P1 and any worsening block this run, even with --base.', '',
    '## Checks of the whole line', '',
    ...(failed.length ? failed.map((f) => `- **${f.level}** ${f.check}: ${f.text}`) : ['- All pass.']), ...checks.warnings.map((w) => `- Warning: ${w}`), '',
    '## Full-leg suspect windows', '',
    '| Window | Range (km) | Total | High-severity |', '| --- | --- | ---: | ---: |',
    ...windows.map((w) => `| ${w.label} | ${w.fromKm}–${w.toKm} | ${w.total} | ${w.highSeverityCount} |`), '',
    `## Kinds (P0 / P1 / P2)`, '', `| Kind | ${old ? `At ${base} | Now` : 'Now'} |`, `| --- | ${old ? '---: | ---:' : '---:'} |`, ...kinds.map((k) => `| ${k} | ${old ? `${cell(old, k)} | ` : ''}${cell(rows, k)} |`), '',
    ...(old ? ['## Worsened places', '', ...worsened.map(({ before, after, reasons }) => `- **${before.level} → ${after.level}**, size ${before.size} → ${after.size}: ${after.kind}, ${where(after)} (${reasons.join(', ')})`), ...(worsened.length ? [] : ['None.']), ''] : []),
    '## Current places to fix or review (whole leg)', '',
    ...(bad.length ? bad.slice(0, most).map((f, i) => `${i + 1}. **${f.level}** [${f.status}] ${where(f)}, ${f.lat.toFixed(5)},${f.lon.toFixed(5)}: ${f.what} (${f.kind}${f.deg === null ? '' : `, ${f.deg} degrees from the ${f.seen === 'seat' ? 'seat' : 'camera outside'}`})${f.reviewReason ? ` — ${f.reviewReason}` : ''}`) : ['None.']),
    ...(bad.length > most ? [``, `${bad.length - most} more are in full-leg-faults.json.`] : []), ''
  ].join('\n')
}

/** Pictures of the worst places and, against misses, of places that the list calls clean. */
async function look(n) {
  const worst = rows.filter((f) => f.level !== 'P2').slice(0, n), last = Math.min(toKm, Math.max(...rows.map((r) => r.km)))
  const clean = Array.from({ length: n * 6 }, (_, i) => [fromKm + ((last - fromKm) * ((i * 0.618034) % 1)), i % 2 ? 40 : -40]).filter(([km, right]) => !rows.some((f) => f.level !== 'P2' && Math.abs(f.km - km) < 0.15 && Math.abs(f.right - right) < 150)).slice(0, n)
  for (const [name, places] of [['worst', worst.map((f) => [f.km, f.right])], ['clean', clean]]) {
    if (!places.length) continue
    const at = places.flatMap(([km, right]) => ['--at', `${km.toFixed(3)},${-right}`]), dir = resolve(out, 'look', name)
    rmSync(dir, { recursive: true, force: true })
    execFileSync('/usr/bin/lockf', ['-k', '-t', '900', '/tmp/chill-window-gpu.lock', process.execPath, 'tools/station-refs/suspects.mjs', '--line', station, ...at, '--limit', String(n), '--sheet', dir], { cwd: ROOT, stdio: 'inherit' })
  }
}

function faultTable() {
  const stops = { builder: 'Prevented by the builder', gate: 'Caught by a check', text: 'Only written down' }
  return ['| Fault | Worst level | Today | Where | First seen |', '| --- | --- | --- | --- | --- |', ...FAULTS.map((f) => `| ${f.id} | ${f.always ?? f.most ?? (f.kinds ? 'P0' : 'any')} | ${stops[f.stop]} | ${f.by}${f.kinds ? `: \`${f.kinds.join('`, `')}\`` : ''} | ${f.from} |`)].join('\n')
}
