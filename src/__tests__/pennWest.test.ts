import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS, GLOBAL_LOOP_LENGTH_M } from '../world/GlobalRailNetwork'
import { WorldSpline } from '../world/WorldSpline'
import { pennWestGallery } from '../world/stations/PennWestGallery'
import { makePlacer } from '../world/stations/StationSurroundings'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import * as geom from '../world/stations/StationKitGeometry'
// @ts-expect-error offline pack modules have no TypeScript declarations
import { buildDistrict } from '../../tools/station-refs/lib/districts.mjs'
// @ts-expect-error offline reference generator
import { buildKit } from '../../tools/station-refs/lib/kit.mjs'
// @ts-expect-error offline pack modules have no TypeScript declarations
import { addPlatformBays } from '../../tools/station-packs/districtPlatforms.mjs'

const kit = JSON.parse(readFileSync('public/stations/new-york-penn.json', 'utf8'))
const acc = geom.newAcc()
addPlatformBays(kit, ([a, l]: number[]) => [l, a], geom, acc, () => [1, 1, 1], () => 0)

describe('Penn west approach', () => {
  it('moves the Manhattan West footprints, tree pairs and Ninth Avenue to one upper level', () => {
    const source = 'docs/landscape/stations/osm/new-york-penn'
    const card = JSON.parse(readFileSync(source + '.json', 'utf8'))
    const mass = JSON.parse(gunzipSync(readFileSync(source + '.massing.json.gz')).toString())
    let raw!: typeof kit
    const generated = buildDistrict(card, mass, (osm: unknown, rows: unknown) => {
      const data = buildKit(osm, rows)
      raw = { ...data }
      return data
    })
    expect(JSON.stringify(generated)).toBe(JSON.stringify(kit))
    const { buildings, trees, ninth } = kit.districtDeck
    expect(buildings.slice(0, 2)).toEqual([raw.a[587], raw.a[591]])
    expect(buildings.slice(2).map((r: number[]) => r[0])).toEqual([578, 110, 856, 80, 128])
    expect([raw.a.length - kit.a.length, raw.b.length - kit.b.length, raw.bf.length - kit.bf.length]).toEqual([2, 5, 3])
    expect(kit.a[kit.districtWays['way/265258287']]).toEqual(raw.a[195])
    expect(trees).toHaveLength(63)
    expect(kit.trees.length + 2 * trees.length).toBe(raw.trees.length)
    expect(ninth).toEqual(raw.roads[596])
    expect(kit.roads).not.toContainEqual(ninth)
    expect(kit.rails).toEqual(raw.rails)
    expect(acc.pos.every(Number.isFinite)).toBe(true)
    expect(acc.nrm.every(Number.isFinite)).toBe(true)
    expect(acc.pos.reduce((h, p, i) => i % 3 === 1 ? Math.max(h, p) : h, 0)).toBe(316)
  })

  it.each([0, 1])('keeps cover over both tracks and the gallery past the left mast on lap %i', lap => {
    const stop = getStationStopS(getStationIndexById(kit.id)) + lap * GLOBAL_LOOP_LENGTH_M
    const spline = new WorldSpline(stop)
    const origin = spline.sampleLocal(stop).worldPos.clone()
    const placer = makePlacer(spline, new UnifiedWorldSurface(spline), stop, origin)
    const job = pennWestGallery(placer)
    let result = job.next()
    while (!result.done) result = job.next()
    const pos = result.value.pos
    let nearest = Infinity
    for (let i = 0; i < pos.length; i += 3) {
      const [, left] = placer.track(pos[i], pos[i + 2])
      nearest = Math.min(nearest, left)
    }
    expect(nearest).toBeGreaterThan(3.4) // mast footing ends at 3.08 m

    // Project every triangle to a conservatively enclosing box. Check the
    // full width of each flat soffit, including the join at Ninth.
    const slabs: number[][] = []
    const obstacles: number[][] = []
    for (let i = 0; i < acc.idx.length; i += 3) {
      const vertices = acc.idx.slice(i, i + 3)
      const [x, y, z] = [0, 1, 2].map(k => vertices.map(v => acc.pos[v * 3 + k]))
      if (Math.min(...z) > -420 || Math.max(...z) < -600) continue
      const bounds = [Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z), Math.min(...y)]
      if (bounds[4] < 8) obstacles.push(bounds)
      if (acc.nrm[vertices[0] * 3 + 1] < -0.99 && bounds[0] <= -44 && bounds[1] >= 44) slabs.push(bounds)
    }
    for (let s = -600; s <= -420; s++) {
      const p = placer.line(s)
      const x = p.x * placer.lx + p.z * placer.lz
      const z = p.x * placer.fx + p.z * placer.fz
      const spans = slabs.filter(([l, r, a, b]) => l <= x - 8 && r >= x + 4 && a <= z && z <= b)
      expect(spans.length).toBeGreaterThan(0)
      expect(Math.min(...spans.map(b => b[4])) - (p.y ?? 0)).toBeGreaterThan(7.35)
      expect(obstacles.some(([l, r, a, b]) => l < x + 4 && r > x - 8 && a < z + 1 && b > z - 1)).toBe(false)
    }
  })
})
