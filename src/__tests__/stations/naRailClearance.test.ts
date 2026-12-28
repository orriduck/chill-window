import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
// @ts-expect-error build tool without types
import { loadStationRoadGraph } from '../../../tools/station-packs/bakeGlb.mjs'
import terminalTrackPoints from '../../world/boston/terminalTracks.json'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import { buildRoads, newAcc } from '../../world/stations/StationKitGeometry'
import { makePlacer, stationExclusion } from '../../world/stations/StationSurroundings'
import { type KitTrackGraph } from '../../world/stations/kitTrackGraph'
import { besideTrackRows, clearOfTracks, decodeStationKitTerrain, setBesideTracks, setStationKitTerrain } from '../../world/stations/stationKits'
import { buildYardCatenary, newYardWires } from '../../world/stations/yardCatenary'
import type { TrackPathPoint } from '../../world/trackSection'

function finish<T>(gen: Generator<void, T, void>): T {
  let r = gen.next()
  while (!r.done) r = gen.next()
  return r.value
}

describe('NA rail clearance regressions (Item 191)', () => {
  beforeAll(async () => {
    await loadScapes()
  })

  it('SE-BOS-003: Boston South terminalTracks are registered in besideTracks and clear whistle posts', () => {
    const id = 'boston-south'
    const kit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
    const rig = createAuditRig()
    const stopS = getStationStopS(getStationIndexById(id))
    settleAuditRig(rig, stopS)
    const placer = makePlacer(rig.spline, rig.surface, stopS, rig.spline.sampleLocal(stopS).worldPos.clone())
    const ex = stationExclusion(id, stopS)
    const emptyGraph: KitTrackGraph = { runs: [], buffers: [], stats: null as unknown as KitTrackGraph['stats'] }
    const terminalTracks = terminalTrackPoints as unknown as TrackPathPoint[][]
    const extraBesideRuns = terminalTracks.map((path) =>
      path.map(([x, , z]) => ({ x: placer.fx * z + placer.lx * x, z: placer.fz * z + placer.lz * x }))
    )

    const beside = new Map<number, number[]>()
    finish(buildYardCatenary(emptyGraph, placer, ex, newAcc(), newYardWires(), new Set(), beside, extraBesideRuns))
    expect(beside.size).toBeGreaterThan(20)
    expect(kit.rails?.length ?? 0).toBe(0)

    const markerS = stopS - 338
    setBesideTracks(id, beside)
    try {
      const k = Math.floor(markerS / besideTrackRows.stepM)
      const near = [...(beside.get(k) ?? []), ...(beside.get(k + 1) ?? [])]
      expect(near.length).toBeGreaterThan(0)
      const placed = clearOfTracks(markerS, -3.1)
      expect(placed).not.toBeNull()
      for (const t of near) expect(Math.abs(t - placed!)).toBeGreaterThanOrEqual(1.94)
    } finally {
      setBesideTracks(id, null)
    }
  })

  it('SE-BOS-004: Boston South track 3 rails sit above Shared_bed (-0.20 m) at z=-155..-150', async () => {
    await MeshoptDecoder.ready
    const io = new NodeIO()
      .registerExtensions([KHRMeshQuantization, EXTMeshoptCompression])
      .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
    const doc = await io.read('src/world/boston/boston-terminal.glb')
    let count = 0
    let minY = Infinity
    for (const n of doc.getRoot().listNodes()) {
      if (n.getName() !== 'Mullions') continue
      const t = n.getTranslation()
      const s = n.getScale()
      for (const p of n.getMesh()!.listPrimitives()) {
        const pos = p.getAttribute('POSITION')!
        for (let i = 0; i < pos.getCount(); i++) {
          const [lx, ly, lz] = pos.getElement(i, [0, 0, 0])
          const x = lx * s[0] + t[0]
          const y = ly * s[1] + t[1]
          const z = lz * s[2] + t[2]
          if (z >= -157 && z <= -150 && x >= 3.5 && x <= 5.5 && y < 0.2) {
            minY = Math.min(minY, y)
            count++
          }
        }
      }
    }
    expect(count).toBeGreaterThan(0)
    expect(minY).toBeGreaterThan(-0.19)
  })

  it('TW-CHI-003: Chicago Union excludes generic hub sidings from its hero headhouse plinth', () => {
    const id = 'chicago-union'
    const stopS = getStationStopS(getStationIndexById(id))
    const ex = stationExclusion(id, stopS)
    const plinthSidings = ex.rails.filter((r) => r.left < -10 && r.along0 < 61 && r.along1 > -61)
    expect(plinthSidings).toEqual([])
    expect(ex.turnouts ?? []).toEqual([])
  })

  describe('baked road clearance checks', () => {
    afterAll(() => {
      setStationKitTerrain('denver-union', null)
      setStationKitTerrain('quebec-city', null)
    })

    it('TW-DEN-001: Denver Union places no bridge pier overlapping the mapped siding at (-13.83, 463.61)', () => {
      const id = 'denver-union'
      const kit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
      setStationKitTerrain(id, decodeStationKitTerrain(JSON.parse(readFileSync(`public/stations/${id}.terrain.json`, 'utf8'))))
      const rig = createAuditRig()
      const stopS = getStationStopS(getStationIndexById(id))
      settleAuditRig(rig, stopS)
      const placer = makePlacer(rig.spline, rig.surface, stopS, rig.spline.sampleLocal(stopS).worldPos.clone())
      const ex = stationExclusion(id, stopS)
      const rg = loadStationRoadGraph(id)
      const acc = newAcc()
      finish(buildRoads(kit, placer, ex, acc, 2000, { roadGraph: rg }))

      let piercingTris = 0
      for (let i = 0; i < acc.idx.length; i += 3) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity
        for (let k = 0; k < 3; k++) {
          const v = acc.idx[i + k] * 3
          const x = acc.pos[v], y = acc.pos[v + 1], z = acc.pos[v + 2]
          if (x < minX) minX = x; if (x > maxX) maxX = x
          if (y < minY) minY = y; if (y > maxY) maxY = y
          if (z < minZ) minZ = z; if (z > maxZ) maxZ = z
        }
        // Siding sleeper envelope around (-13.62, -0.18, 463.61)
        if (maxX >= -14.92 && minX <= -12.32 && maxZ >= 463.2 && minZ <= 464.05 && minY < 0.1 && maxY > -0.25) {
          piercingTris++
        }
      }
      expect(piercingTris).toBe(0)
    })

    it('SE-QC-001: Quebec City places no road/bridge fascia intersecting the siding sleepers at (-21.72, -0.17, -252.2..-249.2)', () => {
      const id = 'quebec-city'
      const kit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
      setStationKitTerrain(id, decodeStationKitTerrain(JSON.parse(readFileSync(`public/stations/${id}.terrain.json`, 'utf8'))))
      const rig = createAuditRig()
      const stopS = getStationStopS(getStationIndexById(id))
      settleAuditRig(rig, stopS)
      const placer = makePlacer(rig.spline, rig.surface, stopS, rig.spline.sampleLocal(stopS).worldPos.clone())
      const ex = stationExclusion(id, stopS)
      const rg = loadStationRoadGraph(id)
      const acc = newAcc()
      finish(buildRoads(kit, placer, ex, acc, 2000, { roadGraph: rg }))

      let piercingTris = 0
      for (let i = 0; i < acc.idx.length; i += 3) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity
        for (let k = 0; k < 3; k++) {
          const v = acc.idx[i + k] * 3
          const x = acc.pos[v], y = acc.pos[v + 1], z = acc.pos[v + 2]
          if (x < minX) minX = x; if (x > maxX) maxX = x
          if (y < minY) minY = y; if (y > maxY) maxY = y
          if (z < minZ) minZ = z; if (z > maxZ) maxZ = z
        }
        // Siding sleeper envelope around x=-21.72 ± 1.30, y=[-0.23, -0.11], z=[-252.33, -249.0]
        if (maxX >= -23.02 && minX <= -20.42 && maxZ >= -252.33 && minZ <= -249.0 && minY < -0.11 && maxY > -0.23) {
          piercingTris++
        }
      }
      expect(piercingTris).toBe(0)
    })
  })
})
