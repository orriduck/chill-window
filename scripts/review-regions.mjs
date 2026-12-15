/**
 * Blind region review (docs/LANDSCAPE_PLAN.md 4.3). Builds a shuffled image pack from the verify:regions
 * review shots, with the answer key kept apart from the pack.
 *
 *   npm run review:regions                         # capture review shots, build the pack + AI pre-check
 *   npm run review:regions -- --skip-capture       # reuse .verify/review/shots
 *   npm run review:regions -- --serve              # open review.html locally; answers go to review-result.json
 *   npm run review:regions -- --score <answers.json>
 *
 * Pass: >= 80 % of target-region images named correctly and no confusion with the alps.
 */

import { spawnSync } from 'node:child_process'
import { randomInt } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { MIN_REVIEW_ACCURACY, NOT_SURE, scoreReview } from './lib/reviewScore.mjs'

const REVIEW_SHOTS = ['window-left', 'window-right', 'window-dusk', 'exterior-bridge', 'hub-approach']
const ROOT = resolve('.verify/review')
const SHOTS_DIR = resolve(ROOT, 'shots')
const PACK_DIR = resolve(ROOT, 'pack')
const KEY_PATH = resolve(ROOT, 'key', 'answer-key.json')

function parseArgs(argv) {
  const opts = { skipCapture: false, serve: false, score: null, regions: [], port: 4190 }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--skip-capture') opts.skipCapture = true
    else if (a === '--serve') opts.serve = true
    else if (a === '--score' && argv[i + 1]) opts.score = resolve(argv[++i])
    else if (a === '--region' && argv[i + 1]) opts.regions.push(argv[++i])
    else if (a === '--port' && argv[i + 1]) opts.port = Number(argv[++i]) || opts.port
  }
  return opts
}

function shuffle(items) {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function capture(opts) {
  const args = ['scripts/verify-regions.mjs', '--review', '--out-dir', SHOTS_DIR, ...opts.regions.flatMap((r) => ['--region', r])]
  const res = spawnSync(process.execPath, args, { stdio: 'inherit' })
  if (res.status !== 0) throw new Error('verify-regions --review failed; fix it before the review')
}

function readShotReport() {
  const path = resolve(SHOTS_DIR, 'report.json')
  if (!existsSync(path)) throw new Error(`No review shots at ${SHOTS_DIR}; run without --skip-capture`)
  return JSON.parse(readFileSync(path, 'utf8'))
}

function reviewHtml(images, choices) {
  const options = (id) =>
    [...choices, { id: NOT_SURE, name: 'Not sure' }]
      .map((c) => `<label><input type="radio" name="${id}" value="${c.id}"> ${c.name}</label>`)
      .join('\n')
  const cards = images
    .map((img) => `<section><h2>${img.id}</h2><img src="images/${img.id}.webp" alt="${img.id}"><div class="opts">${options(img.id)}</div></section>`)
    .join('\n')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Chill Window blind region review</title>
<style>
body{font:15px system-ui,sans-serif;max-width:1320px;margin:24px auto;padding:0 16px;background:#111;color:#eee}
section{margin:0 0 40px}img{width:100%;border-radius:6px}.opts{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:10px}
button{font:inherit;padding:10px 22px}#status{margin-left:12px}
</style></head><body>
<h1>Blind region review</h1>
<p>For each view, pick the region it reads as. Pick "Not sure" when nothing fits. Do not look up the answers.</p>
${cards}
<button id="submit">Submit answers</button><span id="status"></span>
<script>
document.getElementById('submit').onclick = async () => {
  const answers = {}
  for (const s of document.querySelectorAll('section')) {
    const id = s.querySelector('h2').textContent
    const picked = s.querySelector('input:checked')
    if (!picked) { document.getElementById('status').textContent = 'Answer ' + id + ' first.'; s.scrollIntoView(); return }
    answers[id] = picked.value
  }
  const res = await fetch('/result', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reviewer: 'chen', answers }) })
  document.getElementById('status').textContent = res.ok ? 'Saved. You can close this tab.' : 'Save failed.'
}
</script></body></html>
`
}

function aiPrompt(images, choices) {
  return `# AI pre-check: blind region review

You are a blind reviewer for a scenic railway game. Each image in \`images/\` is a view from the train.
For each image, name the landscape region it reads as, using only what you see (terrain, plants, fields,
buildings, bridges, water, light). If nothing fits, answer \`${NOT_SURE}\`.

Allowed answers (use the id):

${[...choices, { id: NOT_SURE, name: 'Not sure' }].map((c) => `- \`${c.id}\` — ${c.name}`).join('\n')}

Write \`ai-answers.json\` next to this file in the shape of \`answers-template.json\`:
\`{ "reviewer": "ai", "answers": { "<image id>": "<region id>" }, "notes": { "<image id>": "<one line why>" } }\`.

Then score it: \`npm run review:regions -- --score .verify/review/pack/ai-answers.json\`.

Images: ${images.map((i) => i.id).join(', ')}
`
}

function buildPack(report) {
  const targets = report.targets
  const entries = []
  for (const r of report.regions) {
    for (const shot of r.shots) {
      if (!REVIEW_SHOTS.includes(shot.id)) continue
      entries.push({ region: r.region, shot: shot.id, src: resolve(SHOTS_DIR, r.region, `${shot.id}.webp`) })
    }
  }
  if (entries.length === 0) throw new Error('review shots are empty')
  rmSync(PACK_DIR, { recursive: true, force: true })
  mkdirSync(resolve(PACK_DIR, 'images'), { recursive: true })
  mkdirSync(resolve(KEY_PATH, '..'), { recursive: true })
  const images = shuffle(entries).map((e, i) => ({ ...e, id: `view-${String(i + 1).padStart(2, '0')}` }))
  for (const img of images) copyFileSync(img.src, resolve(PACK_DIR, 'images', `${img.id}.webp`))
  const choices = report.regions
    .map((r) => ({ id: r.region, name: r.name ?? r.region }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const key = Object.fromEntries(images.map((i) => [i.id, i.region]))
  writeFileSync(
    KEY_PATH,
    JSON.stringify({ createdAt: new Date().toISOString(), version: report.version, targets, key, shots: Object.fromEntries(images.map((i) => [i.id, `${i.region}/${i.shot}`])) }, null, 2)
  )
  writeFileSync(resolve(PACK_DIR, 'review.html'), reviewHtml(images, choices))
  writeFileSync(resolve(PACK_DIR, 'ai-precheck.md'), aiPrompt(images, choices))
  writeFileSync(
    resolve(PACK_DIR, 'answers-template.json'),
    JSON.stringify({ reviewer: '', answers: Object.fromEntries(images.map((i) => [i.id, ''])), notes: {} }, null, 2)
  )
  console.log(`[review] ${images.length} images from ${choices.length} regions (targets: ${targets.join(', ')}) -> ${PACK_DIR}`)
  console.log(`[review] answer key kept apart at ${KEY_PATH}`)
}

function score(answersPath) {
  if (!existsSync(KEY_PATH)) throw new Error(`No answer key at ${KEY_PATH}; build the pack first`)
  const keyFile = JSON.parse(readFileSync(KEY_PATH, 'utf8'))
  const submitted = JSON.parse(readFileSync(answersPath, 'utf8'))
  const result = scoreReview(keyFile.key, submitted.answers ?? {}, keyFile.targets)
  const out = { reviewer: submitted.reviewer ?? 'unknown', scoredAt: new Date().toISOString(), version: keyFile.version, targets: keyFile.targets, ...result }
  out.detail = Object.entries(keyFile.key).map(([id, truth]) => ({ id, shot: keyFile.shots[id], truth, pick: submitted.answers?.[id] ?? null }))
  const outPath = answersPath.replace(/\.json$/, '') + '.score.json'
  writeFileSync(outPath, JSON.stringify(out, null, 2))
  console.log(
    `[review] ${out.reviewer}: targets ${result.targetCorrect}/${result.targetImages} (${Math.round(result.accuracy * 100)} %, need ${MIN_REVIEW_ACCURACY * 100} %), ` +
      `overall ${Math.round(result.overallAccuracy * 100)} %, alps confusions ${result.confusions.length}${result.missing.length ? `, missing ${result.missing.length}` : ''}`
  )
  for (const [region, r] of Object.entries(result.perRegion)) console.log(`  ${region.padEnd(22)} ${r.correct}/${r.total}`)
  console.log(`[review] ${result.passed ? 'PASSED' : 'FAILED'} -> ${outPath}`)
  return result.passed
}

function serve(port) {
  const types = { '.html': 'text/html; charset=utf-8', '.webp': 'image/webp' }
  const server = createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/result') {
      let body = ''
      req.on('data', (c) => (body += c))
      req.on('end', () => {
        const path = resolve(ROOT, 'review-result.json')
        writeFileSync(path, body)
        res.writeHead(200).end('ok')
        const passed = score(path)
        server.close()
        process.exitCode = passed ? 0 : 1
      })
      return
    }
    const rel = req.url === '/' ? 'review.html' : decodeURIComponent(req.url.slice(1))
    const file = resolve(PACK_DIR, rel)
    if (!file.startsWith(PACK_DIR) || !existsSync(file)) return res.writeHead(404).end()
    res.writeHead(200, { 'content-type': types[file.slice(file.lastIndexOf('.'))] ?? 'application/octet-stream' })
    res.end(readFileSync(file))
  })
  server.listen(port, '127.0.0.1', () => console.log(`[review] open http://127.0.0.1:${port}/ and submit; the result is scored on submit`))
}

function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.score) {
    process.exit(score(opts.score) ? 0 : 1)
  }
  if (!opts.skipCapture) capture(opts)
  buildPack(readShotReport())
  if (opts.serve) serve(opts.port)
}

main()
