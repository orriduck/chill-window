/**
 * Uncapped GPU cost of the `?fx=` render flags at a station's fixed shots (real WebGPU).
 *
 *   node scripts/bench-fx.mjs --station zurich-hb --configs base,gtao,hex,aerial --runs 3
 *
 * Each run visits every config in turn (interleaved, so thermal drift hits all configs alike), drops the
 * 45 fps cap, and times 180 rAF frames per shot in a browser without vsync. Writes
 * .verify/fx/bench/<label>.json and one PNG per config and shot.
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { launchWebGpuBrowser, startPreview, waitForEngine, waitFrames } from './lib/browser.mjs'
import { applyShot, buildShots, pinFrames, planStation, readOsm, waitStationReady } from './verify-stations.mjs'

function parseArgs(argv) {
  const o = { station: 'zurich-hb', configs: ['base', 'gtao', 'hex', 'aerial'], runs: 3, frames: 180, port: 4291, label: 'bench', shots: ['platform', 'arrive', 'depart', 'skyline', 'horizon-0'] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--station') o.station = argv[++i]
    else if (a === '--configs') o.configs = argv[++i].split(',')
    else if (a === '--runs') o.runs = Number(argv[++i])
    else if (a === '--frames') o.frames = Number(argv[++i])
    else if (a === '--label') o.label = argv[++i]
    else if (a === '--shots') o.shots = argv[++i].split(',')
  }
  return o
}

function stats(d) {
  const s = [...d].sort((a, b) => a - b)
  const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))]
  const r = (v) => Math.round(v * 100) / 100
  return { avgMs: r(d.reduce((a, b) => a + b, 0) / d.length), p50Ms: r(q(0.5)), p95Ms: r(q(0.95)), maxMs: r(s[s.length - 1]) }
}

async function timeFrames(page, n) {
  return page.evaluate(
    (n) =>
      new Promise((res) => {
        const out = []
        let last = performance.now()
        const step = (t) => {
          out.push(t - last)
          last = t
          if (out.length < n) requestAnimationFrame(step)
          else res(out.slice(1))
        }
        requestAnimationFrame(step)
      }),
    n
  )
}

async function main() {
  const o = parseArgs(process.argv.slice(2))
  const st = await planStation(o.station)
  const { osm } = readOsm(o.station)
  const shots = buildShots(st, osm).filter((s) => o.shots.includes(s.id))
  const outDir = resolve('.verify/fx/bench', o.label)
  mkdirSync(outDir, { recursive: true })
  const results = []
  let portOffset = 0
  for (let run = 1; run <= o.runs; run++) {
    for (const cfg of o.configs) {
      process.env.CHILL_FX = cfg === 'base' ? '' : cfg
      const preview = await startPreview(o.port + portOffset++)
      const { browser, context } = await launchWebGpuBrowser({ width: 1440, height: 900, dpr: 1.5, unthrottled: true })
      try {
        const page = await context.newPage()
        await page.goto(preview.url, { waitUntil: 'networkidle' })
        await waitForEngine(page)
        await waitFrames(page, 60)
        for (const shot of shots) {
          await applyShot(page, shot, null)
          await waitFrames(page, 60)
          await waitStationReady(page, st.id, 60_000)
          await pinFrames(page, shot, 20)
          await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setFrameCapForTest(null))
          await waitFrames(page, 30)
          const deltas = await timeFrames(page, o.frames)
          await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.setFrameCapForTest(45))
          const diag = await page.evaluate(() => {
            const d = window.__CHILL_WINDOW_ENGINE__.getVisualDiagnostics()
            return { drawCalls: d.drawCalls, triangles: d.triangles, backend: d.backend }
          })
          const row = { run, cfg, shot: shot.id, ...stats(deltas), ...diag }
          results.push(row)
          console.log(`[bench-fx] run ${run} ${cfg.padEnd(7)} ${shot.id.padEnd(10)} avg ${row.avgMs} p95 ${row.p95Ms} max ${row.maxMs} ms | draws ${row.drawCalls} tris ${row.triangles} | ${row.backend}`)
          if (run === 1) {
            await applyShot(page, shot, null)
            await pinFrames(page, shot, 10)
            const png = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.captureFrame())
            if (png) writeFileSync(resolve(outDir, `${cfg}-${shot.id}.png`), Buffer.from(png.split(',')[1], 'base64'))
          }
        }
      } finally {
        await browser.close()
        preview.stop()
      }
    }
  }
  const summary = {}
  for (const r of results) {
    const k = `${r.cfg}|${r.shot}`
    ;(summary[k] ??= []).push(r)
  }
  const table = Object.entries(summary).map(([k, rows]) => {
    const [cfg, shot] = k.split('|')
    const avg = rows.map((r) => r.avgMs)
    const p95 = rows.map((r) => r.p95Ms)
    const r2 = (v) => Math.round(v * 100) / 100
    return { cfg, shot, runs: rows.length, avgMs: r2(avg.reduce((a, b) => a + b, 0) / avg.length), avgSpread: r2(Math.max(...avg) - Math.min(...avg)), p95Ms: r2(p95.reduce((a, b) => a + b, 0) / p95.length), p95Spread: r2(Math.max(...p95) - Math.min(...p95)), drawCalls: rows[0].drawCalls, triangles: rows[0].triangles }
  })
  writeFileSync(resolve(outDir, 'bench.json'), JSON.stringify({ station: o.station, frames: o.frames, results, table }, null, 2))
  console.table(table)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
