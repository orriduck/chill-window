import { copyFileSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildPacks, loadNetworkFacts } from '../../station-packs/bake.mjs'
import { bakeStationGlb } from '../../station-packs/bakeGlb.mjs'

const folder = mkdtempSync(join(tmpdir(), 'south-nec-'))
const facts = await loadNetworkFacts(process.cwd(), { withBakeModules: true })
try {
  for (const file of readdirSync('public/stations').filter(f => f.startsWith('boston-south.'))) {
    copyFileSync(join('public/stations',file), join(folder,file))
  }
  await buildPacks({
    stationsDir: folder, stations: facts.stations, tracks: facts.tracks, force: true,
    async bakeScene(options) {
      const result = await bakeStationGlb({ ...options, mods: facts.mods })
      writeFileSync('src/world/boston/boston-district.glb', result.glb)
      return result
    }
  })
} finally {
  await facts.close()
  rmSync(folder, { recursive: true })
}
