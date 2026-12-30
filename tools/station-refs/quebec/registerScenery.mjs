/** Run under the shared bake lock. The argument is the retained original
 * rail-reference.json from the authorized Québec source extract. */
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { loadNetworkFacts } from '../../station-packs/bake.mjs'

const root = fileURLToPath(new URL('../../../', import.meta.url)), reference = resolve(process.argv[2])
const temp = mkdtempSync(join(tmpdir(), 'quebec-scenery-')), sourcePath = join(temp, 'source.json')
const station = join(root, 'docs/landscape/stations/osm/quebec-city.line.json')
execFileSync('uv', ['run', join(root, 'tools/station-refs/quebec/scenerySourceFrames.py'), reference, station, sourcePath], { stdio: 'inherit' })
const facts = await loadNetworkFacts(root)
try {
  const [{ loadScapes }, { setRealTrackLine }, { WorldSpline }, { surveyedLines, gamePast }] = await Promise.all([
    facts.load('/src/world/legScape.ts'), facts.load('/src/world/realTrack.ts'), facts.load('/src/world/WorldSpline.ts'), facts.load('/src/world/surveyedRail.ts')
  ])
  await loadScapes()
  const track = JSON.parse(readFileSync(station, 'utf8'))
  setRealTrackLine('quebec-city', { terminus: track.terminus, inbound: track.inbound.kappa, outbound: track.outbound.kappa })
  const stop = facts.stations['quebec-city'].routeKm * 1000, spline = new WorldSpline(stop), st = spline.sampleLocal(stop)
  const origin = st.worldPos.clone(), left = st.flatLeft.clone(), forward = st.tangent.clone().setY(0).normalize()
  const line = surveyedLines().find(l => l.line.id === 'saint-georges-qc-quebec-city')
  const rows = JSON.parse(readFileSync(sourcePath, 'utf8')), source = new Float32Array(rows.length * 4), game = new Float32Array(rows.length * 5)
  rows.forEach((r, i) => {
    source.set([...r.center, ...r.right], i * 4)
    const n = spline.sampleLocal(line.startS + gamePast(line, r.survey)), delta = n.worldPos.clone().sub(origin)
    game.set([delta.dot(forward), delta.dot(left), -n.flatLeft.dot(forward), -n.flatLeft.dot(left), n.worldPos.y - origin.y], i * 5)
  })
  const {reversalFoldAlong}=await facts.load('/src/world/terminus.ts')
  const kit=JSON.parse(readFileSync(join(root,'public/stations/quebec-city.json'),'utf8')),guide=kit.railGuide
  const firstM=Math.floor(Math.min(...guide.map(p=>p[2]))/2)*2,stepM=2,count=Math.ceil(-firstM/stepM)+1,native=new Float32Array(count*4),fold=reversalFoldAlong(stop)
  for(let i=0;i<count;i++) {
    const along=firstM+i*stepM,n=spline.sampleLocal(stop+along),delta=n.worldPos.clone().sub(origin)
    native.set(Number.isFinite(fold)&&along>fold?[along,0,0,1]:[delta.dot(forward),delta.dot(left),n.flatLeft.dot(forward),n.flatLeft.dot(left)],i*4)
  }
  const stationSourceFrame={guide,firstM,stepM,data:Buffer.from(native.buffer).toString('base64')}
  const sha = createHash('sha256').update(readFileSync(reference)).digest('hex')
  const data = { stationSourceFrame, firstM: rows[0].survey, stepM: 5, count: rows.length, keepRadiusM: 8500, blendRadiusM: 9200, source: Buffer.from(source.buffer).toString('base64'), game: Buffer.from(game.buffer).toString('base64') }
  const text = `// Québec source objects share the station kit's fixed geographic anchor.\n// Rail trace SHA256 ${sha}; © OpenStreetMap contributors, ODbL-1.0.\n// Regenerate under the bake lock: node tools/station-refs/quebec/registerScenery.mjs <rail-reference.json>\nimport type { SceneryRegistration } from '../../../world/sceneryRegistration'\nexport const SCENERY_REGISTRATION: SceneryRegistration = ${JSON.stringify(data)}\n`
  writeFileSync(join(root, 'src/generated/lines/saint-georges-qc-quebec-city/registration.ts'), text)
  console.log(`Registered ${rows.length} source/native frames; player rail unchanged`)
} finally { await facts.close(); rmSync(temp, { recursive: true, force: true }) }
