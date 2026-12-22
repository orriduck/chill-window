// Only the new departure uses this additional GLB. Keep all v2 packs intact.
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
  copyFileSync('src/world/boston/boston-terminal.glb', join(folder, 'boston-south.hero.glb'))
  await buildPacks({
    stationsDir: folder, stations: facts.stations, tracks: facts.tracks, force: true,
    async bakeScene(options) {
      // The local model owns Frontage Road and the two approaches. Never
      // remove the neighbouring ramp rows or mutate the through-route kit.
      const match = new Set(['-6861,1075,-2841,422', '-7283,1293,-6861,1075', '-2841,422,-1967,469'])
      const roads = options.kit.roads.filter(row =>
        !match.delete([row[3], row[4], ...row.slice(-2)].join(',')))
      if (match.size) throw new Error('Review Frontage Road joins after the district refresh')
      const kit = { ...options.kit, roads }
      const result = await bakeStationGlb({ ...options, kit, mods: facts.mods, bostonDeparture: true })
      writeFileSync('src/world/boston/boston-district.glb', result.glb)
      return result
    }
  })
} finally {
  await facts.close()
  rmSync(folder, { recursive: true })
}
