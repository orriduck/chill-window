// Scoped CPU bake: never invokes the all-station bake CLI.
import { resolve } from 'node:path'
import { buildPacks, loadNetworkFacts, sizeReport, writePacks } from '../station-packs/bake.mjs'
import { bakeStationGlb } from '../station-packs/bakeGlb.mjs'

const facts = await loadNetworkFacts(process.cwd(), { withBakeModules: true })
try {
  const result = await buildPacks({
    stationsDir: resolve('public/stations'),
    stations: facts.stations,
    tracks: facts.tracks,
    only: ['menihek'],
    bakeScene: opts => bakeStationGlb({ ...opts, mods: facts.mods })
  })
  const report = sizeReport(result.index, result.files)
  for (const row of report) {
    if (row.packRaw > 8 * 1024 * 1024 || row.packGzip > 3 * 1024 * 1024) throw new Error('Menihek pack exceeds the station budget')
  }
  writePacks(resolve(process.argv[2] ?? '.cache/menihek/pack'), result.files)
  console.table(report)
  console.log('Menihek baked clearance and side-track checks passed.')
} finally {
  await facts.close()
}
