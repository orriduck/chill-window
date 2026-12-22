import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { Raycaster, Vector3 } from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { getStationIndexById, getStationStopS } from '../world/GlobalRailNetwork'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { WorldSpline } from '../world/WorldSpline'
import { buildKitTrackGraph, type KitTrackGraph, RAIL_STACK_M } from '../world/stations/kitTrackGraph'
import { makePlacer, stationExclusion } from '../world/stations/StationSurroundings'
import { hasHeroStation } from '../world/stations/stationKits'

// @ts-expect-error offline ESM kit compiler
import { buildKit } from '../../tools/station-refs/lib/kit.mjs'
// @ts-expect-error offline ESM district compiler
import { buildDistrict } from '../../tools/station-refs/lib/districts.mjs'

const id = 'boston-south'
const s = getStationStopS(getStationIndexById(id))
const arch = JSON.parse(readFileSync('docs/landscape/stations/arch/boston-south.arch.json', 'utf8'))
const kit = JSON.parse(readFileSync('public/stations/boston-south.json', 'utf8'))

describe('Boston South terminal beside the playable through line', () => {
  it('rebuilds the same district without painting the elevated crossing on the ground', () => {
    const card = JSON.parse(readFileSync('docs/landscape/stations/osm/boston-south.json', 'utf8'))
    const mass = JSON.parse(gunzipSync(readFileSync('docs/landscape/stations/osm/boston-south.massing.json.gz')).toString())
    expect(JSON.stringify(buildDistrict(card, mass, buildKit)) === JSON.stringify(kit)).toBe(true)
    expect(kit.roads.some((r: number[]) => r[3] === -1976 && r[4] === 143 && r.at(-1) === -601)).toBe(false)
    // The independent surface lane under the south approach must survive.
    expect(kit.roads.some((r: number[]) => r[3] === -2847 && r[4] === 160 && r.at(-1) === 293)).toBe(true)
  })

  it('pins only tracks 10–13 and meets the outside of the curved ladder', () => {
    const spline = new WorldSpline(s)
    const placer = makePlacer(spline, new UnifiedWorldSurface(spline), s, spline.sampleLocal(s).worldPos.clone())
    const ex = stationExclusion(id, s)
    const graph = {} as KitTrackGraph
    Array.from(buildKitTrackGraph(kit.rails, placer, ex, 2000, graph))
    expect(graph.stats).toMatchObject({ ballastOverlaps: 0, maxTurnoutErrM: 0, ends: { turnout: 2, cut: 0, 'dead-end': 4 } })
    const pins = (Object.values(arch.buffers) as number[][]).filter(([, x]) => x < -36)
    expect(pins).toHaveLength(4)
    for (const [z, x] of pins) {
      expect(graph.buffers.some(b => {
        const [a, l] = placer.track(b.x, b.z)
        return Math.hypot(a - z, l - x) < .15
      })).toBe(true)
    }
    for (const { pts, ends } of graph.runs) {
      for (const p of pts) expect(p.gl).toBeLessThanOrEqual(ex.outerYardAt!(p.ga) + .001)
      ends.forEach((end, i) => {
        if (end !== 'turnout') return
        const p = pts[i ? pts.length - 1 : 0]
        expect(p.gl).toBeCloseTo(ex.outerYardAt!(p.ga), 3)
        expect(p.y + RAIL_STACK_M).toBeCloseTo(0, 3)
      })
    }
  })

  it('separates parking, bus and rail levels and keeps the mapped terminal conflict open', async () => {
    expect(hasHeroStation(id)).toBe(true)
    const bytes = Uint8Array.from(readFileSync('public/stations/boston-south.hero.glb'))
    const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer, '')
    scene.updateMatrixWorld(true)
    const hit = (z: number, x: number, y: number, dy = -1) =>
      new Raycaster(new Vector3(x, y, z), new Vector3(0, dy, 0)).intersectObject(scene)[0]?.point.y
    expect(hit(-243.4, 19.7, 0, 1)).toBeGreaterThan(7.5)
    expect(hit(-166, 0, 0, 1)).toBeCloseTo(8.81, 1)
    expect(hit(-166, 0, 20)).toBeCloseTo(10.05, 1)
    expect(hit(65, 0, 15)).toBeCloseTo(10.36, 1)
    expect(hit(65, 0, 25)).toBeCloseTo(18.24, 1)
    expect(hit(-66.41, 29.02, 25)).toBeCloseTo(16.17, 1)
    expect(hit(-250, -80, 40)).toBeCloseTo(17.75, 1)
    expect(hit(150, 20, 40)).toBeCloseTo(29.45, 1)
    for (const x of [0, -4.2]) {
      for (const z of [arch.buffers['8767217418'][0], 170, 225]) expect(hit(z, x, 6)).toBeUndefined()
    }
  })
})
