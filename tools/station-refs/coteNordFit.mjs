// Complete the short port branch in the station frame. Keep the two OSM
// polylines to their last mapped vertices, then join the proposed alignment
// inland and continue the last freight tangent beyond the closed end.
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { gunzipSync } from 'node:zlib'
import { openSettle } from './lib/settle.mjs'
import { pursue } from './lib/track.mjs'

const path = 'docs/landscape/stations/osm/baie-comeau.line.json'
const card = JSON.parse(readFileSync(path))
const { samples } = JSON.parse(gunzipSync(readFileSync(process.argv[2])))
// SOPOR stops 5,693 m from the port and the short freight spur ends
// 1,525 m beyond it. Retain only their original 25 m samples on a rerun.
const incoming = card.inbound.line.slice(0, 228), outgoing = card.outbound.line.slice(0, 61)
if (incoming.length !== 228 || outgoing.length !== 61) throw new Error('Check the mapped SOPOR endpoints')
const [, , , x, y] = samples.at(-1)
const [a, b] = incoming.at(-1)
const join = samples.findLastIndex(p => p[0] <= 177559)
const angle = Math.atan2(b, a) - Math.atan2(samples[join][4] - y, samples[join][3] - x)
const cos = Math.cos(angle), sin = Math.sin(angle)
for (let i = join - 2; samples[i][0] >= 173100; i -= 2) {
  const dx = samples[i][3] - x, dy = samples[i][4] - y
  incoming.push([dx * cos - dy * sin, dx * sin + dy * cos])
}
const [u, v] = outgoing.at(-1), [u0, v0] = outgoing.at(-2)
const bearing = Math.atan2(v - v0, u - u0)
for (let d = 25; d <= 8700; d += 25) outgoing.push([u + d * Math.cos(bearing), v + d * Math.sin(bearing)])

const { settle, close } = await openSettle()
try {
  for (const [side, line, heading, straight] of [['inbound', incoming, Math.PI, 202], ['outbound', outgoing, 0, 40]]) {
    const { kappa, maxErrM, p90ErrM } = pursue(line, [0, 0], heading, straight, null, 10000, 48, 0.000055)
    card[side] = { line: line.map(p => p.map(v => +v.toFixed(1))), maxErrM: +maxErrM.toFixed(1), p90ErrM: +p90ErrM.toFixed(1), kappa: kappa.map(k => Math.round(k * 1e6)) }
    const first = Math.floor(straight / 8)
    const fitted = JSON.parse(execFileSync('uv', ['run', 'tools/station-refs/charlevoixFit.py'], {
      input: JSON.stringify({ ...card[side], heading, straightBins: first }), encoding: 'utf8'
    }))
    card[side].kappa = [...Array(first).fill(0), ...fitted]
  }
  card.settled = settle(card, { inbound: incoming, outbound: outgoing }, 0.00494)
  writeFileSync(path, JSON.stringify(card) + '\n')
} finally {
  await close()
}
