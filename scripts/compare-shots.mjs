/**
 * Compare two shot folders written by verify-regions (`<dir>/<region>/<shot>.png`), for example a base
 * run and a head run (docs/landscape/jiangnan/VERIFY.md E1/E2). Prints a diff table, writes a JSON
 * report and one before | after WebP contact sheet per region.
 *
 *   node scripts/compare-shots.mjs --before .verify/base --after .verify/head --out .verify/compare
 *   node scripts/compare-shots.mjs ... --max-diff 5     # fail when any shot differs more (control packs)
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser } from './lib/browser.mjs'
import { dataUrl, dataUrlBytes, diffImages } from './lib/imageDiff.mjs'

const DIFF_WIDTH = 320
const TILE_WIDTH = 480

function parseArgs(argv) {
  const opts = { before: '', after: '', out: resolve('.verify/compare'), maxDiff: Infinity }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--before') opts.before = resolve(argv[++i])
    else if (a === '--after') opts.after = resolve(argv[++i])
    else if (a === '--out') opts.out = resolve(argv[++i])
    else if (a === '--max-diff') opts.maxDiff = Number(argv[++i])
  }
  if (!opts.before || !opts.after) throw new Error('usage: compare-shots --before <dir> --after <dir> [--out <dir>] [--max-diff <n>]')
  return opts
}

function pairs(before, after) {
  const out = []
  for (const region of readdirSync(after, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
    for (const f of readdirSync(resolve(after, region)).filter((f) => f.endsWith('.png')).sort()) {
      const b = resolve(before, region, f)
      if (existsSync(b)) out.push({ region, shot: f.replace(/\.png$/, ''), before: b, after: resolve(after, region, f) })
    }
  }
  return out
}

async function contactSheet(page, rows) {
  return page.evaluate(
    async ({ rows, tile }) => {
      const load = (src) =>
        new Promise((res, rej) => {
          const img = new Image()
          img.onload = () => res(img)
          img.onerror = rej
          img.src = src
        })
      const imgs = await Promise.all(rows.map(async (r) => [await load(r.a), await load(r.b), r.label]))
      const h = Math.round((tile * imgs[0][0].height) / imgs[0][0].width)
      const c = document.createElement('canvas')
      c.width = tile * 2
      c.height = (h + 18) * imgs.length
      const ctx = c.getContext('2d')
      ctx.fillStyle = '#111'
      ctx.fillRect(0, 0, c.width, c.height)
      ctx.font = '12px system-ui'
      imgs.forEach(([a, b, label], i) => {
        const y = i * (h + 18)
        ctx.fillStyle = '#eee'
        ctx.fillText(label, 6, y + 13)
        ctx.drawImage(a, 0, y + 18, tile, h)
        ctx.drawImage(b, tile, y + 18, tile, h)
      })
      return c.toDataURL('image/webp', 0.7)
    },
    { rows, tile: TILE_WIDTH }
  )
}

async function run() {
  const opts = parseArgs(process.argv.slice(2))
  mkdirSync(opts.out, { recursive: true })
  const list = pairs(opts.before, opts.after)
  if (list.length === 0) throw new Error('no matching shots in both folders')
  const { browser, context } = await launchWebGpuBrowser({ width: 800, height: 600, dpr: 1 })
  const page = await context.newPage()
  await page.goto('about:blank')
  const rows = []
  try {
    for (const p of list) {
      const a = dataUrl('image/png', readFileSync(p.before))
      const b = dataUrl('image/png', readFileSync(p.after))
      const diff = await diffImages(page, a, b, { width: DIFF_WIDTH })
      const preview = (png) => (existsSync(png.replace(/\.png$/, '.webp')) ? dataUrl('image/webp', readFileSync(png.replace(/\.png$/, '.webp'))) : null)
      rows.push({ region: p.region, shot: p.shot, ...diff, a: preview(p.before) ?? a, b: preview(p.after) ?? b })
      console.log(`[compare] ${p.region}/${p.shot.padEnd(16)} mean ${String(diff.meanAbsDiff).padStart(6)}  changed ${String(diff.changedPixelsPct).padStart(6)} %`)
    }
    for (const region of [...new Set(rows.map((r) => r.region))]) {
      const rs = rows.filter((r) => r.region === region)
      const sheet = await contactSheet(
        page,
        rs.map((r) => ({ a: r.a, b: r.b, label: `${region}/${r.shot}  before | after  mean diff ${r.meanAbsDiff}` }))
      )
      writeFileSync(resolve(opts.out, `${region}.webp`), dataUrlBytes(sheet))
    }
  } finally {
    await browser.close()
  }
  const report = rows.map(({ a, b, ...r }) => r)
  writeFileSync(resolve(opts.out, 'compare.json'), JSON.stringify(report, null, 2))
  const over = report.filter((r) => r.meanAbsDiff > opts.maxDiff)
  if (over.length) {
    console.error(`[compare] ${over.length} shot(s) above --max-diff ${opts.maxDiff}: ${over.map((r) => `${r.region}/${r.shot}`).join(', ')}`)
    process.exit(1)
  }
  console.log(`[compare] ${report.length} shots -> ${opts.out}`)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
