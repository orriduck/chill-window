// Writes the centre lines of the 13 platform tracks and window-side throat of Boston South, as [x, rail height, z, cant] in the frame of the station model.
// The cant is the rise per metre to the side that trackGeometry.ts calls positive.
import { readFileSync, writeFileSync } from 'node:fs'

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)))
const fold = read('../../../docs/landscape/stations/arch/boston-south.fold.json')
const running = read('track4.json').filter((_, i, all) => i % 3 === 0 || i === all.length - 1).map(([z, x, h, , , up]) => [x, h, z, -up])
const same = (a, b) => a[0] === b[0] && a[1] === b[1]
const ends = Object.values(fold.buffers)

export const terminalTracks = fold.tracks.map((ids, i) => {
  if (i === 3) return running
  const path = [...fold.ways[ids[0]].points]
  if (!ends.some((end) => same(end, path[0]))) path.reverse()
  for (const id of ids.slice(1)) {
    const way = [...fold.ways[id].points]
    if (same(way.at(-1), path.at(-1))) way.reverse()
    path.push(...way.slice(1))
  }
  return path.map(([z, x]) => [x, 0, z])
}).concat(read('throat.json').map((path) => path.map(([z, x, y]) => [x, y, z]))).map((path) => path.map((p) => p.map((v, k) => Number(v.toFixed(k === 3 ? 4 : 2)))))

if (process.argv[1] === new URL(import.meta.url).pathname)
  writeFileSync(new URL('../../../src/world/boston/terminalTracks.json', import.meta.url), `[\n${terminalTracks.map((t) => JSON.stringify(t)).join(',\n')}\n]\n`)
