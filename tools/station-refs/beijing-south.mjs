// Derive only the reviewed street block. Feed an unfiltered complete_ways OPL cut on stdin.
// osmium extract -s complete_ways -b 116.35,39.847,116.402,39.884 beijing.osm.pbf -o cut.osm.pbf
// osmium cat cut.osm.pbf -f opl | node tools/station-refs/beijing-south.mjs > approach.json
// Review against docs/landscape/stations/studies/beijing-south-approach.json before replacing it.
import { readFileSync } from 'node:fs'
import { readStreetOpl } from './lib/streetEvidence.mjs'

const card = JSON.parse(readFileSync('docs/landscape/stations/osm/beijing-south.json', 'utf8'))
const { nodes, ways } = readStreetOpl(readFileSync(0, 'utf8'), card.frame)
const roadNodes = new Map()
function take(id, kind) {
  const way = ways.get('w' + id)
  if (!way) throw new Error('Missing Beijing South way ' + id)
  const { tags, refs, version } = way
  const closed = refs[0] === refs.at(-1)
  const valid = {
    road: tags.highway === 'service' && !tags.width && !tags.lanes && [undefined, 'yes'].includes(tags.oneway),
    lot: closed && tags.amenity === 'parking' && !tags.parking && !tags.location,
    front: closed && tags.building === 'yes' && tags['building:levels'] === '4'
  }
  if (!valid[kind] || tags.bridge || tags.tunnel || tags.layer || tags.covered)
    throw new Error('Review changed Beijing South way ' + id)
  const pts = refs.map(ref => {
    const point = nodes.get(ref).xy.map(v => Math.round(v * 10) / 10)
    if (kind === 'road') {
      const key = point.join(',')
      if (roadNodes.has(key) && roadNodes.get(key) !== ref) throw new Error('Distinct nodes round to ' + key)
      roadNodes.set(key, ref)
    }
    return point
  })
  if (kind !== 'road') pts.pop()
  const attrs = kind === 'road' ? { cls: tags.highway, oneway: tags.oneway === 'yes' }
    : kind === 'lot' ? {} : { levels: Number(tags['building:levels']) }
  return { id, version, ...attrs, pts }
}

const { origin, travelBearingDeg } = card.frame
const input = {
  attribution: '© OpenStreetMap contributors, ODbL 1.0',
  origin, travelBearingDeg,
  roads: [150538023, 150538034, 150538027, 155603216, 155603217, 173319127, 173319133].map(id => take(id, 'road')),
  fronts: [520617056, 520617060, 520617064].map(id => take(id, 'front')),
  lots: [1017524851, 1017524852].map(id => take(id, 'lot'))
}
console.log(JSON.stringify(input, null, 2).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1, $2]'))
