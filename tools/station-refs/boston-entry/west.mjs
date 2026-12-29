/** Bake the Framingham line's Boston urban corridor from a Massachusetts OSM extract.
 * node_modules/.bin/vite-node tools/station-refs/boston-entry/west.mjs path/to/full.pbf
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { portlandGeometry } from '../../../src/world/boston/portland/geometry'
import { optimizeHeroGlb } from '../../asset-studio/build-station-hero.mjs'

const temp = mkdtempSync(join(tmpdir(), 'mass-pike-'))
const out = 'src/world/boston/portland'
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' })
try {
  const pbf = join(temp, 'west.osm.pbf')
  run('osmium', ['extract', '-b', '-71.157,42.338,-71.052,42.365', '-s', 'complete_ways', process.argv[2], '-o', pbf])
  run('osmium', ['tags-filter', pbf, 'w/highway', 'w/man_made=bridge', 'w/railway=rail', 'w/barrier=fence,retaining_wall', 'w/building', '-o', join(temp, 'ways.pbf')])
  run('osmium', ['export', join(temp, 'ways.pbf'), '-f', 'geojsonseq', '-a', 'type,id', '-o', join(temp, 'west.geojsonl')])
  const path = Array.from({ length: 8401 }, (_, i) => {
    const { x, z } = portlandGeometry.position('west', i)
    return [z, x]
  })
  writeFileSync(join(temp, 'west.json'), JSON.stringify(path))
  const northPath = Array.from({ length: 5801 }, (_, i) => {
    const { x, z } = portlandGeometry.position('north', i)
    return [z, x]
  })
  writeFileSync(join(temp, 'north.json'), JSON.stringify(northPath))
  run('uv', ['run', '--with', 'shapely', '--with', 'numpy', 'python', 'tools/station-refs/boston-entry/west.py', temp])
  run(process.env.BLENDER_BIN || 'blender', ['--background', '--factory-startup', '--python-exit-code', '1', '--python', 'tools/asset-studio/blender/stations/_boston_west.py', '--', temp])
  const tiles = JSON.parse(readFileSync(join(temp, 'tiles.json')))
  for (const { pack } of tiles) {
    if (pack === 'r2-allston-viaduct') await optimizeHeroGlb(join(temp, pack + '.glb'), join(out, 'stationModels', pack + '.hero.glb'), { flatFaces: true })
    else copyFileSync(join(temp, pack + '.json'), join(out, 'stationPlans', pack + '.json'))
  }
  copyFileSync(join(temp, 'westGround.json'), join(out, 'westGround.json'))
  writeFileSync(join(out, 'westCorridor.json'), JSON.stringify(tiles) + '\n')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
