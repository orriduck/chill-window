/**
 * Blind A/B pack for a region pilot (docs/landscape/jiangnan/VERIFY.md section 8).
 *
 *   node scripts/blind-ab.mjs plan    --out plan.json                 # 12 region shots + 4 extra window views (head plan)
 *   node scripts/blind-ab.mjs capture --plan plan.json --out DIR      # run in each checkout; serves its dist/
 *   node scripts/blind-ab.mjs build   --base DIR --head DIR [--seed N]
 *   node scripts/blind-ab.mjs score   <answers.json>
 *
 * The page (.verify/<region>/blind-ab/index.html) inlines every image as WebP and never holds the key;
 * the key is written to .verify/<region>/blind-ab-key/answer-key.json.
 */

import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'

const REGION = 'jiangnan'
const HUB = 'shanghai-hongqiao'
const EXTRA_VIEWS = [
  { id: 'view-hub-3k', beforeHubM: 3000, side: 'window-left' },
  { id: 'view-hub-7k', beforeHubM: 7000, side: 'window-right' },
  { id: 'view-hub-12k', beforeHubM: 12000, side: 'window-left' },
  { id: 'view-viaduct', beforeHubM: 117200, side: 'window-left' }
]
const NOW_MS = Date.UTC(2026, 5, 21, 12, 0, 0)
const PIN_FRAMES = 30
const SETTLE_FRAMES = 90
const WEBP_WIDTH = 960
const PASS_SHARE = 0.8

function args(argv) {
  const out = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true
    else out._.push(argv[i])
  }
  return out
}

const packDir = () => resolve(`.verify/${REGION}/blind-ab`)
const keyPath = () => resolve(`.verify/${REGION}/blind-ab-key/answer-key.json`)

async function plan(opts) {
  const { loadSourceModules } = await import('./lib/ssr.mjs')
  const { server, modules } = await loadSourceModules(['/src/world/regions/RegionShots.ts', '/src/world/GlobalRailNetwork.ts'])
  try {
    const [shots, net] = modules
    const regionShots = shots.buildRegionShotPlan(REGION)
    const hubS = net.getStationStopS(net.getStationIndexById(HUB))
    const extra = EXTRA_VIEWS.map((v) => ({ ...regionShots.find((s) => s.id === v.side), id: v.id, label: `${HUB} - ${v.beforeHubM} m`, routeS: hubS - v.beforeHubM }))
    const views = [...regionShots, ...extra].map((s) => ({ ...s, material: shots.MATERIAL_SHOT_IDS.includes(s.id) }))
    writeFileSync(resolve(opts.out), JSON.stringify({ region: REGION, seed: shots.SHOT_SEED, views }, null, 2))
    console.log(`[blind-ab] plan: ${views.length} views -> ${opts.out}`)
  } finally {
    await server.close()
  }
}

async function capture(opts) {
  const { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } = await import('./lib/browser.mjs')
  const p = JSON.parse(readFileSync(resolve(opts.plan), 'utf8'))
  const out = resolve(opts.out)
  mkdirSync(out, { recursive: true })
  const preview = await startPreview(Number(opts.port) || 4193)
  const { browser, context } = await launchWebGpuBrowser({ width: 1440, height: 900, dpr: 1.5, extraArgs: ['--mute-audio'] })
  try {
    const page = await context.newPage()
    await page.goto(preview.url, { waitUntil: 'networkidle' })
    await waitForEngine(page)
    for (const v of p.views) {
      const apply = () =>
        page.evaluate(
          ({ v, seed, nowMs }) => {
            const e = window.__CHILL_WINDOW_ENGINE__
            e.setConsistForwardForTest?.(true)
            e.setTerrainSeedForTest(seed)
            e.setActiveDrawer('none')
            if (v.camera === 'platform' && v.stationNumber) e.jumpToStationDwell(v.stationNumber)
            else e.setRouteDistanceForTest(v.routeS)
            e.setClimateForTest({ localSolarTime: v.localHours, weather: v.weather, wetness: v.wetness, snowCover: 0, freezeClock: true, nowMs })
            e.setCarriage('lounge', true)
            e.setSeatIndex(v.seatIndex, true)
            e.setCameraMode(v.camera, true)
            if (v.camera === 'window') e.setWindowLookForTest(v.yawDeg, v.pitchDeg)
          },
          { v, seed: p.seed, nowMs: NOW_MS }
        )
      await apply()
      await waitFrames(page, SETTLE_FRAMES)
      await apply()
      const png = await page.evaluate(
        ({ v, frames }) =>
          new Promise((res) => {
            const e = window.__CHILL_WINDOW_ENGINE__
            let i = 0
            const step = () => {
              if (v.camera !== 'platform') {
                e.setRouteDistanceForTest(v.routeS)
                if (v.camera === 'window') e.setWindowLookForTest(v.yawDeg, v.pitchDeg)
              }
              if (++i >= frames) res(e.captureFrame())
              else requestAnimationFrame(step)
            }
            requestAnimationFrame(step)
          }),
        { v, frames: PIN_FRAMES }
      )
      if (!png) throw new Error(`${v.id}: captureFrame returned nothing`)
      writeFileSync(resolve(out, `${v.id}.png`), Buffer.from(png.split(',')[1], 'base64'))
      console.log(`[blind-ab] captured ${v.id}`)
    }
  } finally {
    await browser.close()
    preview.stop()
  }
}

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function webpDataUrl(png) {
  const tmp = resolve(tmpdir(), `blind-ab-${process.pid}.webp`)
  execFileSync('cwebp', ['-quiet', '-q', '72', '-resize', String(WEBP_WIDTH), '0', png, '-o', tmp])
  const url = `data:image/webp;base64,${readFileSync(tmp).toString('base64')}`
  rmSync(tmp, { force: true })
  return url
}

function build(opts) {
  const p = JSON.parse(readFileSync(resolve(opts.plan || '.verify/jiangnan/blind-ab-plan.json'), 'utf8'))
  const rand = mulberry32(Number(opts.seed) || 20261215)
  const order = [...p.views]
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  const key = { region: p.region, seed: Number(opts.seed) || 20261215, pairs: {} }
  const cards = order.map((v, i) => {
    const pair = `pair-${String(i + 1).padStart(2, '0')}`
    const headLeft = rand() < 0.5
    key.pairs[pair] = { view: v.id, left: headLeft ? 'head' : 'base', right: headLeft ? 'base' : 'head', material: v.material }
    const left = webpDataUrl(resolve(headLeft ? opts.head : opts.base, `${v.id}.png`))
    const right = webpDataUrl(resolve(headLeft ? opts.base : opts.head, `${v.id}.png`))
    const q = (name, text) =>
      `<fieldset><legend>${text}</legend><label><input type="radio" name="${pair}.${name}" value="left"> Left</label><label><input type="radio" name="${pair}.${name}" value="right"> Right</label></fieldset>`
    return `<section id="${pair}"><h2>Pair ${i + 1}</h2><div class="pair"><img alt="left" src="${left}"><img alt="right" src="${right}"></div>${q('region', 'Which one looks more like Jiangnan?')}${v.material ? q('real', 'Which one looks more real?') : ''}</section>`
  })
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Blind A/B review</title><style>
body{font:15px/1.4 system-ui,sans-serif;margin:24px;background:#111;color:#eee}section{margin:0 0 40px}.pair{display:flex;gap:8px}.pair img{width:50%;height:auto}
fieldset{border:0;margin:8px 0;padding:0}legend{font-weight:600}label{margin-right:24px}button{font:inherit;padding:8px 16px}</style></head><body>
<h1>Blind A/B review</h1><p>Each pair shows the same view from two builds, in random order. Answer each question, then press Save.</p>
${cards.join('\n')}
<button id="save">Save answers</button><script>
document.getElementById('save').onclick=()=>{const answers={};for(const i of document.querySelectorAll('input:checked')){const[p,q]=i.name.split('.');(answers[p]??={})[q]=i.value}
const blob=new Blob([JSON.stringify({reviewer:'chen',answers},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='ab-answers.json';a.click()}
</script></body></html>`
  mkdirSync(packDir(), { recursive: true })
  mkdirSync(resolve(keyPath(), '..'), { recursive: true })
  writeFileSync(resolve(packDir(), 'index.html'), html)
  writeFileSync(keyPath(), JSON.stringify(key, null, 2))
  const template = { reviewer: 'ai', answers: Object.fromEntries(Object.entries(key.pairs).map(([k, v]) => [k, v.material ? { region: 'left|right', real: 'left|right' } : { region: 'left|right' }])) }
  writeFileSync(resolve(packDir(), 'answers-template.json'), JSON.stringify(template, null, 2))
  console.log(`[blind-ab] ${order.length} pairs -> ${resolve(packDir(), 'index.html')} (key: ${keyPath()})`)
}

function score(file) {
  const key = JSON.parse(readFileSync(keyPath(), 'utf8'))
  const { reviewer, answers } = JSON.parse(readFileSync(resolve(file), 'utf8'))
  let regionHead = 0
  let regionTotal = 0
  let realHead = 0
  let realTotal = 0
  const rows = []
  for (const [pair, k] of Object.entries(key.pairs)) {
    const a = answers[pair] ?? {}
    const pick = (side) => (side === 'left' || side === 'right' ? k[side] : null)
    const region = pick(a.region)
    const real = k.material ? pick(a.real) : null
    if (region) regionTotal++
    if (region === 'head') regionHead++
    if (real) realTotal++
    if (real === 'head') realHead++
    rows.push({ pair, view: k.view, region, real })
  }
  const share = regionTotal ? regionHead / Object.keys(key.pairs).length : 0
  const result = { reviewer, regionHead, regionAnswered: regionTotal, pairs: Object.keys(key.pairs).length, realHead, realAnswered: realTotal, headShare: Math.round(share * 1000) / 10, passed: share >= PASS_SHARE, rows }
  writeFileSync(resolve(file).replace(/\.json$/, '.score.json'), JSON.stringify(result, null, 2))
  console.log(`[blind-ab] ${reviewer}: head chosen as more Jiangnan on ${regionHead}/${result.pairs} (${result.headShare} %), more real on ${realHead}/${realTotal} material pairs -> ${result.passed ? 'PASSED' : 'NOT PASSED'}`)
}

const a = args(process.argv.slice(2))
const cmd = a._[0]
if (cmd === 'plan') await plan({ out: a.out || '.verify/jiangnan/blind-ab-plan.json' })
else if (cmd === 'capture') await capture(a)
else if (cmd === 'build') build(a)
else if (cmd === 'score') score(a._[1])
else {
  console.error('usage: blind-ab.mjs plan|capture|build|score')
  process.exit(1)
}
