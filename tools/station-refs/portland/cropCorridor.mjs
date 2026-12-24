// Takes the streets and the I-90 parts inside the surveyed levels of Boston South out of the Portland line's own models,
// and the houses that stand on one of the two lines out of the kit:
//   node tools/station-refs/portland/cropCorridor.mjs
// The kit draws that stretch once, for every line. Run it after roadlevels.py when the surveyed area grows.
import { readFileSync, writeFileSync } from 'node:fs'
import { loadNetworkFacts } from '../../station-packs/bake.mjs'
import { CLEARANCE_REACH_M, housesClearOf, southLines } from '../../station-packs/bakeGlb.mjs'

const PLANS = 'src/world/boston/portland/stationPlans/', AZIMUTH = 20.321733 * Math.PI / 180
const facts = await loadNetworkFacts(process.cwd(), { withBakeModules: true })
try {
  const { portlandGeometry } = await facts.load('/src/world/boston/portland/geometry.ts')
  const { decodeStationKitTerrain } = await facts.load('/src/world/stations/stationKits.ts')
  const { levelAt } = await facts.load('/src/world/stations/levelGround.ts')
  const { levels } = decodeStationKitTerrain(JSON.parse(readFileSync('public/stations/boston-south.terrain.json', 'utf8')))
  const cos = Math.cos(AZIMUTH), sin = Math.sin(AZIMUTH)
  const within = (d) => {
    const at = portlandGeometry.position('worcester', d)
    return (x, z) => levelAt(levels, at.z + z * cos - x * sin, at.x + x * cos + z * sin) !== null
  }
  const near = (file) => JSON.parse(readFileSync('src/world/boston/portland/' + file, 'utf8')).filter(site => site.pack && site.leg === 'worcester' && site.d > 0 && site.d < 2_500)
  for (const { pack, d } of near('westCorridor.json')) {
    const plan = JSON.parse(readFileSync(PLANS + pack + '.json', 'utf8')), inside = within(d), count = plan.beams.length
    plan.beams = plan.beams.filter(([, x, z, u, v]) => !inside((x + u) / 2_000, (z + v) / 2_000))
    console.log(pack, 'parts', count, '->', plan.beams.length)
    if (plan.beams.length !== count) writeFileSync(PLANS + pack + '.json', JSON.stringify(plan) + '\n')
  }
  for (const { pack, d } of near('sites.json')) {
    const plan = JSON.parse(readFileSync(PLANS + pack + '.json', 'utf8')), inside = within(d)
    /** The parts of a row of points outside the area. A long segment is cut every 4 m. */
    const outside = (p, h) => {
      const runs = []
      let run = null
      for (let i = 0; i + 1 < p.length; i += 2) {
        const n = i ? Math.max(1, Math.ceil(Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]) / 4)) : 1
        for (let k = 1; k <= n; k++) {
          const t = i ? k / n : 1, mix = (a, b) => +(a + (b - a) * t).toFixed(1), x = i ? mix(p[i - 2], p[i]) : p[0], z = i ? mix(p[i - 1], p[i + 1]) : p[1]
          if (inside(x, z)) { run = null; continue }
          if (!run) runs.push(run = { p: [], h: [] })
          else if (k < n && k > 1) { run.p.length -= 2; run.h.length-- }
          run.p.push(x, z)
          run.h.push(h ? (i ? mix(h[i / 2 - 1], h[i / 2]) : h[0]) : 0)
        }
      }
      return runs.filter(r => r.p.length > 2)
    }
    const touched = p => { for (let i = 0; i + 1 < p.length; i += 2) if (inside(p[i], p[i + 1])) return true; return false }
    const before = [plan.roads.length, plan.paths.length, plan.fences.length]
    plan.roads = plan.roads.flatMap(r => !touched(r.p) ? [r] : outside(r.p, r.h).map(({ p, h }) => ({ ...r, p, ...(r.h ? { h } : {}) })))
    plan.paths = plan.paths.flatMap(p => !touched(p) ? [p] : outside(p).map(r => r.p))
    plan.fences = plan.fences.flatMap(p => !touched(p) ? [p] : outside(p).map(r => r.p))
    plan.parking = plan.parking.filter(p => !touched(p))
    plan.water = plan.water.filter(p => !touched(p))
    console.log(pack, 'roads, paths, fences', before.join(', '), '->', [plan.roads.length, plan.paths.length, plan.fences.length].join(', '))
    writeFileSync(PLANS + pack + '.json', JSON.stringify(plan) + '\n')
  }
  const file = 'public/stations/boston-south.json', text = readFileSync(file, 'utf8'), kit = JSON.parse(text), count = kit.b.length
  kit.b = housesClearOf(kit.b, Object.values(southLines(facts.mods, facts.stations['boston-south'].routeKm * 1_000, CLEARANCE_REACH_M)))
  console.log('houses', count, '->', kit.b.length)
  if (kit.b.length !== count) writeFileSync(file, JSON.stringify(kit) + (text.endsWith('\n') ? '\n' : ''))
} finally {
  await facts.close()
}
