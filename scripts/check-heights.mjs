#!/usr/bin/env node
/**
 * Does the rail of every open leg lie at its real height? Takes some seconds.
 *
 *   npm run check:heights             # the game against tools/station-refs/openLegGround.json
 *   npm run check:heights -- --fetch  # first reads that ground again (AWS Terrain Tiles), after a line moved or opened
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { loadSourceModules } from './lib/ssr.mjs'
import { GROUND_FILE, HEIGHT_MODULES, gameHeights, judgeHeights } from './lib/legHeights.mjs'

const { server, modules } = await loadSourceModules(HEIGHT_MODULES)
await modules[8].loadScapes()
const legs = gameHeights(modules)
await server.close()

if (process.argv.includes('--fetch')) {
  const { loadGround } = await import('../tools/station-refs/lib/terrain.mjs')
  const out = {}, jobs = legs.flatMap(({ id, rows }) => {
    out[id] = []
    return rows.map(({ lat, lon }, i) => async () => {
      const { ground, error } = await loadGround(lat, lon, 200)
      if (!ground) throw new Error(`${id}: ${error}`)
      out[id][i] = [Number(lat.toFixed(5)), Number(lon.toFixed(5)), Math.round(ground(lat, lon) * 10) / 10]
    })
  })
  await Promise.all(Array.from({ length: 8 }, async () => { while (jobs.length) await jobs.shift()() }))
  writeFileSync(GROUND_FILE, `{\n${Object.entries(out).map(([id, rows]) => `${JSON.stringify(id)}:${JSON.stringify(rows)}`).join(',\n')}\n}\n`)
}

const report = judgeHeights(legs, JSON.parse(readFileSync(GROUND_FILE, 'utf8'))), m = (v) => v.toFixed(1)
console.table(report.map((r) => ({ leg: r.id, places: r.places, 'rail rises (m)': m(r.railRiseM), 'ground rises (m)': m(r.groundRiseM), 'middle error (m)': m(r.middleM), 'worst (m)': m(r.worstM), result: r.fault ?? 'ok' })))
if (report.some((r) => r.fault)) process.exit(1)
