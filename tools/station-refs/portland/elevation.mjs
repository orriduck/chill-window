// Ground height along the real line, every 3 km, from the USGS Elevation Point Query Service (3DEP, public domain).
// node tools/station-refs/portland/elevation.mjs  -> src/world/boston/portland/elevation.json
import { writeFileSync } from 'node:fs'
import { createServer } from 'vite'

const STEP_M = 3000, SPREAD_M = 600, AT_ONCE = 8
const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
const { westMap, northMap } = await vite.ssrLoadModule('/src/world/boston/portland/route.ts')
await vite.close()

function at(line, journey) {
  const k = Math.max(1, line.findIndex((p, i) => i > 0 && p.journey >= journey)), a = line[k - 1], b = line[k]
  const u = (journey - a.journey) / (b.journey - a.journey)
  return [a.lat + (b.lat - a.lat) * u, a.lon + (b.lon - a.lon) * u]
}
async function height([lat, lon]) {
  const url = `https://epqs.nationalmap.gov/v1/json?x=${lon.toFixed(5)}&y=${lat.toFixed(5)}&units=Meters&wkid=4326&includeDate=false`
  for (let left = 4; ; left--) {
    try {
      const value = Number((await (await fetch(url, { signal: AbortSignal.timeout(20_000) })).json()).value)
      if (value > -50 && value < 2000) return value
      throw new Error(`no height at ${lat}, ${lon}`)
    } catch (error) { if (!left) throw error }
  }
}

const jobs = [], out = {}
for (const [name, line] of [['west', westMap], ['north', northMap]]) {
  const from = line[0].journey, to = line.at(-1).journey, n = Math.ceil((to - from) / STEP_M)
  out[name] = Array.from({ length: n + 1 }, (_, i) => {
    const journey = from + ((to - from) * i) / n, row = [Math.round(journey), 0]
    jobs.push(async () => {
      // The middle one of three points, so that a bridge or a cutting does not count.
      const near = [-SPREAD_M, 0, SPREAD_M].map((d) => at(line, Math.min(to, Math.max(from, journey + d))))
      row[1] = Math.round((await Promise.all(near.map(height))).sort((a, b) => a - b)[1])
    })
    return row
  })
}
await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (jobs.length) await jobs.shift()() }))
writeFileSync('src/world/boston/portland/elevation.json', JSON.stringify(out) + '\n')
console.log(JSON.stringify(out))
