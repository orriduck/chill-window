// The shared stop uses the mapped main-line node beside the Oreway locality.
// Derive from that exact node without an interpolated station snap.
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { readElements, stationPbf } from './lib/extract.mjs'
import { readManifest } from './lib/manifest.mjs'
import { derive } from './lib/derive.mjs'
import { loadGround } from './lib/terrain.mjs'

const st = readManifest().stations.find(s => s.id === 'oreway')
const previous = JSON.parse(readFileSync('docs/landscape/stations/osm/oreway.json'))
const resolved = { lat: st.lat, lon: st.lon, method: 'mapped-main-line-node',
  osmId: 'node/1869232493', offsetFromTableM: 0,
  axis: { bearingDeg: 320.6, source: 'QNSL main track way 868466977, northbound' } }
const elements = await readElements(stationPbf(st.id))
const terrain = await loadGround(st.lat, st.lon, 10300)
const raw = { center: { lat: st.lat, lon: st.lon }, elements,
  osmBase: previous.osmDataTimestamp, fetchedAt: previous.fetched, endpoint: previous.endpoint }
const { data, png, massing } = derive(st, resolved, { raw, full: true }, terrain.ground)
writeFileSync('docs/landscape/stations/osm/oreway.json', JSON.stringify(data) + '\n')
writeFileSync('docs/landscape/stations/osm/oreway.massing.json.gz', gzipSync(JSON.stringify(massing), { level: 9 }))
writeFileSync('docs/landscape/stations/maps/oreway.png', png)
console.log(data.frame)
