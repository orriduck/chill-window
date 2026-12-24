// Cuts the ground away over side tracks that lie in it: writes `trackside.cuts` of public/stations/<id>.terrain.json.
//   node tools/station-packs/trackCuts.mjs zurich-hb innsbruck-hbf
// The measured ground is a grid of 10 m. A track in a small cutting then lies in the ground, or climbs over it at 10 % or more.
// Run it again after a change of the rails, the ground or the grades of `kitTrackGraph.ts`, then bake.
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'vite'

/** Only tracks that the player can see from the train. */
const BESIDE_M = 200
const GRADE = 0.1
/** A cut lowers the tracks beside it a little, and they may need one too. */
const ROUNDS = 4
const MAX_CUT_M = 2.6
/** The ground lies this far over the base of the ballast at a clean bed. */
const FLOOR_M = 0.1
const SUNK_M = 0.34
/** A stretch is cut when the ground lies this far over the base somewhere in it: the ballast is then under the grass. */
const BURIED_M = 0.42

const server = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false, watch: null }, appType: 'custom', optimizeDeps: { noDiscovery: true } })
const load = (p) => server.ssrLoadModule(p)
const [net, audit, surr, kits, geom] = [await load('/src/world/GlobalRailNetwork.ts'), await load('/src/world/regions/RegionWorldAudit.ts'), await load('/src/world/stations/StationSurroundings.ts'), await load('/src/world/stations/stationKits.ts'), await load('/src/world/stations/StationKitGeometry.ts')]
// The traced lines themselves: the packs hold the old ones until the next bake.
const realTrack = await load('/src/world/realTrack.ts'), undelta = (t) => { let v = 0; return t.split(',').map((d) => (v += Number(d))) }
for (const [id, l] of Object.entries((await load('/src/generated/realTrackLines.ts')).REAL_TRACK_LINE_DELTAS)) realTrack.setRealTrackLine(id, { terminus: l.terminus, inbound: undelta(l.inbound), outbound: undelta(l.outbound) })
await (await load('/src/world/legScape.ts')).loadScapes()
for (const id of process.argv.slice(2)) {
  const path = `public/stations/${id}.terrain.json`, terrain = JSON.parse(readFileSync(path, 'utf8')), kit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
  delete terrain.trackside.cuts
  for (let round = 0; round < ROUNDS; round++) {
    kits.setStationKitTerrain(id, kits.decodeStationKitTerrain(terrain))
    const rig = audit.createAuditRig(), stop = net.getStationStopS(net.getStationIndexById(id))
    audit.settleAuditRig(rig, stop)
    const placer = surr.makePlacer(rig.spline, rig.surface, stop, rig.spline.sampleLocal(stop).worldPos.clone()), graph = { runs: [], buffers: [], stats: null }
    for (const _ of geom.buildRails(kit, placer, surr.stationExclusion(id, stop), geom.newAcc(), kit.railM ?? 2000, undefined, graph)) void _
    const cuts = []
    for (const { pts } of graph.runs) {
      const y = pts.map((p) => p.y), dist = (k) => Math.max(1, pts[k].along - pts[k - 1].along)
      for (let k = 1; k < y.length; k++) y[k] = Math.min(y[k], y[k - 1] + dist(k) * GRADE)
      for (let k = y.length - 1; k > 0; k--) y[k - 1] = Math.min(y[k - 1], y[k] + dist(k) * GRADE)
      let open = [], sunk = false
      const close = () => { if (sunk) cuts.push(open); [open, sunk] = [[], false] }
      pts.forEach((p, k) => {
        const v = placer.surveyed?.(p.x, p.z), deep = placer.ground(p.x, p.z).high - y[k]
        if (deep < SUNK_M || p.rise || deep > MAX_CUT_M || Math.abs(p.gl) > BESIDE_M || (v?.cover && Math.abs(v.left) < 9 && v.over > 4)) return close()
        if (placer.ground(p.x, p.z).high - p.y > BURIED_M) sunk = true
        open.push([Math.round((p.x * placer.fx + p.z * placer.fz) * 10), Math.round((p.x * placer.lx + p.z * placer.lz) * 10), Math.round((y[k] + FLOOR_M) * 100)])
      })
      close()
    }
    const lines = cuts.map((c) => c.length > 1 ? c : [c[0], [c[0][0] + 5, c[0][1], c[0][2]]])
    if (!lines.length) break
    terrain.trackside.cuts = [...(terrain.trackside.cuts ?? []), ...lines]
  }
  const all = terrain.trackside.cuts ?? []
  writeFileSync(path, JSON.stringify(terrain))
  console.log(id, all.length, 'cuts', all.reduce((n, c) => n + c.length, 0), 'points', JSON.stringify(all).length, 'bytes')
}
await server.close()
