// Estimated boreal fringe in the station frame. Keep the camp, service lane,
// both track shoulders and the two utility pads open. Water is culled at placement.
import { readFileSync, writeFileSync } from 'node:fs'

const path = new URL('../../public/stations/oreway.json', import.meta.url)
const kit = JSON.parse(readFileSync(path, 'utf8'))
let seed = 1869232493
const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2 ** 32
const trees = []
for (let row = -336; row < 420; row += 7) {
  for (let col = -178; col < 138; col += 7) {
    const a = row + random() * 5, l = col + random() * 5
    if (l < 0 && a < -101 && a > -308) continue
    const edge = l > 0 ? 17 + 6 * Math.cos(a / 22) : a < 50 ? 33 + 5 * Math.sin(a / 15) : 22 + 5 * Math.sin(a / 21)
    // Keep a view from the lounge past the tank and from chase along the train.
    if (Math.abs(l) < edge || (a > -128 && a < -36 && l > 0 && l < 32)) continue
    const density = 0.69 + 0.24 * Math.sin(a / 16 + l / 17) + 0.17 * Math.cos(l / 12 - a / 26)
    if (random() < density) trees.push(Math.round(10 * a), Math.round(10 * l))
  }
}
kit.trees = trees
writeFileSync(path, JSON.stringify(kit).replaceAll('©', '\\u00a9') + '\n')
