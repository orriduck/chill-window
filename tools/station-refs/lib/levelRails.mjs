// Drawn rail of every line of a station in the frame of a kit, for tools/station-refs/roadlevels.py.
//   node tools/station-refs/lib/levelRails.mjs <station id> <out.json> [reach m]
import { writeFileSync } from 'node:fs'
import { loadNetworkFacts } from '../../station-packs/bake.mjs'
import { southLines } from '../../station-packs/bakeGlb.mjs'

const [id, out, reach = '2000'] = process.argv.slice(2)
const facts = await loadNetworkFacts(process.cwd(), { withBakeModules: true })
try {
  const { net, splineMod } = facts.mods, stopS = net.getStationStopS(net.getStationIndexById(id))
  let lines
  if (id === 'boston-south') lines = Object.values(southLines(facts.mods, stopS, Number(reach), 5))
  else {
    const spline = new splineMod.WorldSpline(stopS), stop = spline.sampleLocal(stopS)
    lines = [[]]
    for (let d = -Number(reach); d <= 0; d += 5) {
      const p = spline.sampleLocal(stopS + d).worldPos.clone().sub(stop.worldPos)
      lines[0].push({ covered: spline.sampleLocal(stopS + d).tunnelFactor > 0.5, x: p.dot(stop.flatLeft), y: p.y, z: p.dot(stop.tangent) })
    }
  }
  writeFileSync(out, JSON.stringify(lines.map(rows => rows.map(p => [p.z, p.x, p.y, Number(p.covered ?? 0)].map(v => +v.toFixed(3))))))
} finally {
  await facts.close()
}
