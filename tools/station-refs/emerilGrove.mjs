// Rebuild the boreal fringe after the station kit. Positions are illustrative.
// Keep the junction fan, sidings and gravel service lane open in the source frame.
import { readFileSync, writeFileSync } from 'node:fs'

const path = new URL('../../public/stations/emeril-junction.json', import.meta.url)
const kit = JSON.parse(readFileSync(path, 'utf8'))
const segments = kit.rails.flatMap(row => {
  const spans = []
  for (let i = 2; i < row.length; i += 2) {
    const x = row[i-2] / 10, y = row[i-1] / 10, u = row[i] / 10 - x, v = row[i+1] / 10 - y
    spans.push([x, y, u, v])
  }
  return spans
})
let seed = 3728572187
const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2 ** 32
kit.trees = []
for (let row = -370; row < 570; row += 7) {
  for (let col = -160; col < 180; col += 7) {
    const a = row + 5 * random(), l = col + 5 * random()
    if (Math.abs(l) < 20 + 5 * Math.sin(a / 27) || random() > .62 + .25 * Math.cos(a / 22 + l / 19)) continue
    if (l > 0 && a > -135 && a < 26 && l < 32) continue
    if (l < 0 && l > -38 && a > -125 && a < 48) continue
    if (l < -20 && l > -122 && a > -87 && a < 40 && Math.abs(a + 52 - .75 * (-l - 47)) < 26) continue
    if (l < -95 && a > -25 && a < 190 && Math.abs(l + 96 + a * .37) < 22) continue
    if (segments.some(([x, y, u, v]) => {
      const t = Math.max(0, Math.min(1, ((a-x)*u + (l-y)*v) / (u*u + v*v || 1)))
      return Math.hypot(a-x-t*u, l-y-t*v) < 11
    })) continue
    const edge = Math.max(Math.abs(l - 10) / 165, Math.abs(a - 100) / 465)
    if (edge > .7 && Math.abs(Math.sin(a * 3 + l)) < (edge - .7) * 3) continue
    kit.trees.push(Math.round(10 * a), Math.round(10 * l))
  }
}
writeFileSync(path, JSON.stringify(kit) + '\n')
