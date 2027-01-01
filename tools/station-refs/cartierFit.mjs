// The ore spur ends inside the station zone. Keep the surveyed track to
// its last point and follow its tangent into the unopened continuation.
import { readFileSync, writeFileSync } from 'node:fs'
import { pursue } from './lib/track.mjs'
import { openSettle } from './lib/settle.mjs'

const path = 'docs/landscape/stations/osm/port-cartier.line.json'
const card = JSON.parse(readFileSync(path))
const line = card.outbound.line.slice(0, 100)
const [a, l] = line.at(-1), [a0, l0] = line.at(-2)
if (a !== 2037.3 || l !== 1226.7) throw new Error('Check the end of the mapped ore spur')
const heading = Math.atan2(l - l0, a - a0)
for (let d = 25; d <= 7800; d += 25) line.push([a + d * Math.cos(heading), l + d * Math.sin(heading)])
const { kappa, maxErrM, p90ErrM } = pursue(line, [0, 0], 0, 100, null, 10000, 48)
card.outbound = { line: line.map(p => p.map(v => +v.toFixed(1))), maxErrM: +maxErrM.toFixed(1), p90ErrM: +p90ErrM.toFixed(1), kappa: kappa.map(k => Math.round(k * 1e6)) }
const { settle, close } = await openSettle()
try {
  const incoming = card.inbound.kappa
  const fit = settle(card, { inbound: card.inbound.line, outbound: line }, 0.00525)
  card.inbound.kappa = incoming
  card.settled.outbound = fit.outbound
  writeFileSync(path, JSON.stringify(card) + '\n')
} finally {
  await close()
}
