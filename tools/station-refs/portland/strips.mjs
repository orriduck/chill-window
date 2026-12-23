/**
 * Writes src/world/boston/portland/strips.json: where the parts of a stop stand in the ditch and fence beside the line.
 * Run it after bake.mjs or a change to stationPlan.ts: node tools/station-refs/portland/strips.mjs
 * `lineFence` in specs.json lists the sides (-1 left, 1 right of increasing distance) where the photo shows a fence.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadSourceModules } from '../../../scripts/lib/ssr.mjs'

const specs = JSON.parse(readFileSync(join(import.meta.dirname, 'specs.json')))
const dir = 'src/world/boston/portland'
const { server, modules: [{ measureStrips }] } = await loadSourceModules([`/${dir}/stationStrips.ts`])
const read = pack => JSON.parse(readFileSync(`${dir}/stationPlans/${pack}.json`))
const out = measureStrips(read, pack => specs[pack]?.lineFence ?? [])
writeFileSync(`${dir}/strips.json`, `{\n${Object.entries(out).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n')}\n}\n`)
await server.close()
