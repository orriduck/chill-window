// Add one mapped station/leg without rebaking unrelated Natural Earth inputs.
// Usage: node tools/world-map/insert-leg.mjs sept-iles-oreway
// The following unopened leg becomes an explicit provisional chord; its own
// survey must replace it before opening the next station.
import { readFileSync, writeFileSync } from 'node:fs'
import { loadSourceModules } from '../../scripts/lib/ssr.mjs'

const id = process.argv[2]
const cfg = JSON.parse(readFileSync(`tools/station-refs/lines/${id}.json`))
const ridden = JSON.parse(readFileSync('tools/station-refs/rideWays.json'))[id]
if (!ridden?.length) throw new Error(`Missing mapped ride for ${id}`)
const { server, modules: [net] } = await loadSourceModules(['/src/world/GlobalRailNetwork.ts'])
try {
 const path = 'src/generated/legLines.ts', text = readFileSync(path, 'utf8')
 const rows = [...text.matchAll(/^  '([^']*)',?$/gm)].map(m => m[1])
 const i = net.GLOBAL_STATIONS.findIndex(s => s.id === cfg.from)
 if (net.GLOBAL_STATIONS[i + 1]?.id !== cfg.to) throw new Error('Expected adjacent stations')
 if (rows.length === net.GLOBAL_STATIONS.length - 1) rows.splice(i, 0, '')
 if (rows.length !== net.GLOBAL_STATIONS.length) throw new Error('More than one station was inserted; rebuild the map')
 const encode = points => { let x = 0, y = 0; return points.flatMap(([lon, lat]) => {
  const a = Math.round(lon * 1000), b = Math.round(lat * 1000), step = [a - x, b - y]; x = a; y = b; return step
 }).join(' ') }
 rows[i] = encode(ridden.map(([lat, lon]) => [lon, lat]))
 const [a, b] = net.GLOBAL_STATIONS.slice(i + 1, i + 3)
 const vector = s => { const lat = s.latDeg * Math.PI / 180, lon = s.lonDeg * Math.PI / 180; return [Math.cos(lat)*Math.cos(lon), Math.cos(lat)*Math.sin(lon), Math.sin(lat)] }
 const u = vector(a), v = vector(b), omega = Math.acos(u.reduce((sum, n, k) => sum + n*v[k], 0))
 rows[i + 1] = encode(Array.from({ length: 17 }, (_, k) => {
  const t = k/16, q = u.map((n, j) => (n*Math.sin((1-t)*omega) + v[j]*Math.sin(t*omega))/Math.sin(omega))
  return [Math.atan2(q[1],q[0])*180/Math.PI, Math.atan2(q[2],Math.hypot(q[0],q[1]))*180/Math.PI]
 }))
 const labelsPath = 'src/generated/mapNames.ts'
 let labels = readFileSync(labelsPath, 'utf8')
 for (const name of ['LEG_COUNTRIES', 'LEG_TOWNS']) {
  const pattern = new RegExp('(export const ' + name + '[^=]*= \\[\\n)([\\s\\S]*?)(\\n\\])')
  labels = labels.replace(pattern, (_, head, body, tail) => {
   const entries = body.split('\n')
   if (entries.length === net.GLOBAL_STATIONS.length - 1) {
    const [lat, lon] = ridden[Math.floor(ridden.length / 2)]
    const country = net.GLOBAL_STATIONS[i].country
    entries.splice(i, 0, name === 'LEG_COUNTRIES' ? "  [['" + country + "', " + lon + ", " + lat + "]]," : '  [],')
   }
   if (entries.length !== net.GLOBAL_STATIONS.length) throw new Error('Map label count differs from station count')
   return head + entries.join('\n') + tail
  })
 }
 writeFileSync(labelsPath, labels)
 writeFileSync(path, text.slice(0, text.indexOf('export const LEG_LINES:')) +
  `export const LEG_LINES: readonly string[] = [\n${rows.map(s => `  '${s}'`).join(',\n')}\n]\n`)
 console.log(`${id}: ${ridden.length} mapped points, ${rows.length} legs`)
} finally { await server.close() }
