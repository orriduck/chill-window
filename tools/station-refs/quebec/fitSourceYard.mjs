/** Run under the shared bake lock with the retained original rail-reference.json.
 * Fits source cross-sections to the fixed player line; it never edits the line.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { loadNetworkFacts } from '../../station-packs/bake.mjs'
import { railUseOf, railMouthsOf, railDecksOf } from '../lib/kit.mjs'
const root = fileURLToPath(new URL('../../../', import.meta.url)), referencePath = process.argv[2]
if (!referencePath) throw Error('Supply the retained original rail-reference.json')
const read = p => JSON.parse(readFileSync(root + p, 'utf8'))
const trace = JSON.parse(readFileSync(referencePath, 'utf8'))
const facts = await loadNetworkFacts(root)
try {
  const [{ loadScapes }, { setRealTrackLine }, { SCENERY_REGISTRATION }, { registerSceneryPoint }, { surveyedLines, gamePast }] = await Promise.all([
    facts.load('/src/world/legScape.ts'), facts.load('/src/world/realTrack.ts'), facts.load('/src/generated/lines/saint-georges-qc-quebec-city/registration.ts'), facts.load('/src/world/sceneryRegistration.ts'), facts.load('/src/world/surveyedRail.ts')
  ])
  await loadScapes()
  const curvature = read('docs/landscape/stations/osm/quebec-city.line.json')
  setRealTrackLine('quebec-city', { terminus: curvature.terminus, inbound: curvature.inbound.kappa, outbound: curvature.outbound.kappa })
  // Decode a copied byte range: Node Buffers may share a larger backing slab.
  const bytes = Buffer.from(SCENERY_REGISTRATION.source, 'base64'), frames = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  const line = surveyedLines().find(l => l.line.id === 'saint-georges-qc-quebec-city')
  // Fit the correspondence to the original rigid registration. Applying the
  // already fitted station field here would feed its deformation back into
  // the guide when these source inputs are regenerated.
  const rigidRegistration={...SCENERY_REGISTRATION,stationSourceFrame:undefined}
  const guide = []
  for (let d = 0; d <= 8250; d += 5) {
    const s = 116159 - d, i = Math.round((s - SCENERY_REGISTRATION.firstM) / SCENERY_REGISTRATION.stepM)
    const match = registerSceneryPoint(rigidRegistration, s, 0), ga = gamePast(line, match.past) - line.lengthM
    guide.push([frames[4 * i], frames[4 * i + 1], ga])
  }
  const backwards = guide.flatMap((p, i) => i && p[2] >= guide[i - 1][2] ? [{ i, before: guide[i - 1], after: p }] : [])
  if (backwards.length) throw Error('Source/native yard correspondence reverses: ' + JSON.stringify(backwards.slice(0, 5)))
  const osm = read('docs/landscape/stations/rail-network/quebec-city.json')
  const rails = osm.rails.filter(r => r.local?.length >= 2 && ['rail', 'narrow_gauge'].includes(r.kind))
  const kit = read('public/stations/quebec-city.json')
  kit.rails = rails.map(r => r.local.flatMap(p => p.map(v => v * 10)))
  kit.railUse = railUseOf(osm); kit.railMouths = railMouthsOf(osm); kit.railDecks = railDecksOf(osm)
  kit.railGuide = guide
  kit.railMain = rails.flatMap((r, i) => osm.mainWays.includes(Number(r.id.slice(4))) ? [i] : [])
  const mainNodes = new Set(osm.mainNodes)
  kit.railJoins = rails.flatMap((r,i) => kit.railMain.includes(i) ? [] : [0,1].flatMap(end => mainNodes.has(r.nodes[end ? r.nodes.length-1 : 0]) ? [[i,end]] : []))
  kit.railM = 10500
  const controls = { source: '© OpenStreetMap contributors, ODbL-1.0', referenceSHA256: createHash('sha256').update(readFileSync(referencePath)).digest('hex'), timestamp: trace.sourceTimestamp, note: 'Source cross-sections mapped to the unchanged player railway. Heights are supplied by Track Tool, not measured by this mapping.', rows: rails.map((r, i) => ({ row: i, id: r.id, kind: r.kind, service: r.service, source: r.local })) }
  writeFileSync(root + 'docs/landscape/stations/road-registration/quebec-city-yard-source.json', JSON.stringify(controls, null, 2) + '\n')
  writeFileSync(root + 'public/stations/quebec-city.json', JSON.stringify(kit))
  console.log(JSON.stringify({ tracks: rails.length, guideRows: guide.length, first: guide[0], last: guide.at(-1), reversed: backwards.length }))
} finally { await facts.close() }
