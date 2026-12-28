import { readFileSync } from 'node:fs'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { describe, expect, it } from 'vitest'
import { ROADS as AP_ROADS } from '../../generated/lines/albany-poughkeepsie/roads'
import { CROSSINGS as AP_CROSSINGS } from '../../generated/lines/albany-poughkeepsie/crossings'
import { LANDMARKS as ROC_SYR_LANDMARKS } from '../../generated/lines/rochester-syracuse/landmarks'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { loadScapes } from '../../world/legScape'
import { decodeCrossings } from '../../world/crossings'
import { createAuditRig, settleAuditRig } from '../../world/regions/RegionWorldAudit'
import { curveLandmarkAlongSpline } from '../../world/stations/LegTowns'
import { decodeRoads, prepareRoadTileLayout } from '../../world/stations/legRoads'
import { makePlacer, stationExclusion } from '../../world/stations/StationSurroundings'
import { buildRails, newAcc } from '../../world/stations/StationKitGeometry'
import { type KitTrackGraph } from '../../world/stations/kitTrackGraph'
import { decodeStationKitTerrain, setStationKitTerrain } from '../../world/stations/stationKits'
import { buildYardCatenary, newYardWires } from '../../world/stations/yardCatenary'

function finish<T>(gen: Generator<void, T, void>): T {
  let r = gen.next()
  while (!r.done) r = gen.next()
  return r.value
}

async function loadGlb(path: string): Promise<THREE.Group> {
  const buf = readFileSync(path)
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
  const loader = new GLTFLoader()
  loader.setMeshoptDecoder(MeshoptDecoder)
  const gltf = await loader.parseAsync(ab, '')
  return gltf.scene
}

describe('Rochester and Albany-Poughkeepsie structural fixes', () => {
  it('OWN-ROC-001: Rochester +162 m yardCatenary mast footings clear widened surveyed Track 2', async () => {
    await loadScapes()
    const id = 'rochester'
    const kit = JSON.parse(readFileSync(`public/stations/${id}.json`, 'utf8'))
    setStationKitTerrain(id, decodeStationKitTerrain(JSON.parse(readFileSync(`public/stations/${id}.terrain.json`, 'utf8'))))
    try {
      const rig = createAuditRig()
      const stop = getStationStopS(getStationIndexById(id))
      settleAuditRig(rig, stop)
      const anchor = rig.spline.sampleLocal(stop).worldPos.clone()
      const placer = makePlacer(rig.spline, rig.surface, stop, anchor)
      const ex = stationExclusion(id, stop)
      const graph = { runs: [], buffers: [], stats: null } as unknown as KitTrackGraph
      finish(buildRails(kit, placer, ex, newAcc(), 2000, undefined, graph))
      const steel = newAcc()
      finish(buildYardCatenary(graph, placer, ex, steel, newYardWires(), new Set()))

      // Check every vertex of yardCatenary footings (color ~ [0.52, 0.51, 0.49]) near +162 m.
      const row = placer.rows!(15, 60).find((r) => r.s - stop === 162)
      expect(row).toBeDefined()
      expect(row!.secondTrackM).toBeGreaterThan(6.0)
      const t2x = row!.x + row!.lx * -row!.secondTrackM!
      const t2z = row!.z + row!.lz * -row!.secondTrackM!
      for (let i = 0; i < steel.pos.length; i += 3) {
        const vx = steel.pos[i]
        const vz = steel.pos[i + 2]
        if (Math.hypot(vx - row!.x, vz - row!.z) > 15) continue
        const alongDist = Math.abs((vx - row!.x) * row!.lz - (vz - row!.z) * row!.lx)
        if (alongDist > 1.2) continue
        // Check footing and mast column geometry (below overhead contact wire / registration dropper at +5.83 m).
        const vy = steel.pos[i + 1]
        if (vy > row!.railY + 4.5) continue
        expect(Math.hypot(vx - t2x, vz - t2z)).toBeGreaterThan(1.5)
        expect(Math.hypot(vx - row!.x, vz - row!.z)).toBeGreaterThan(1.5)
      }
    } finally {
      setStationKitTerrain(id, null)
    }
  })

  it('OWN-ROC-002: seneca-river-bridge has followTrack and seats SRB_Deck under curved rails at both ends', async () => {
    await loadScapes()
    const lm = ROC_SYR_LANDMARKS.find((l) => l.id === 'seneca-river-bridge')!
    expect(lm).toBeDefined()
    expect(lm.followTrack).toBe(true)

    const rig = createAuditRig()
    const rocStop = getStationStopS(getStationIndexById('rochester'))
    const centerS = rocStop + 82088.99
    settleAuditRig(rig, centerS)
    const anchor = rig.spline.sampleLocal(centerS).worldPos.clone()

    const glb = await loadGlb('src/generated/lines/rochester-syracuse/landmarks/seneca-river-bridge.glb')
    curveLandmarkAlongSpline(glb, rig.spline, centerS, anchor)
    glb.updateMatrixWorld(true)

    let deckMesh: THREE.Mesh | null = null
    glb.traverse((o) => {
      if (o instanceof THREE.Mesh && o.name.includes('SRB_Deck')) deckMesh = o
    })
    expect(deckMesh).not.toBeNull()

    const raycaster = new THREE.Raycaster()
    for (const past of [81840, 82080, 82340]) {
      const smp = rig.spline.sampleLocal(rocStop + past)
      for (const lat of [0, -4.2]) {
        const origin = new THREE.Vector3(
          smp.worldPos.x + smp.flatLeft.x * lat - anchor.x,
          smp.worldPos.y - anchor.y + 5,
          smp.worldPos.z + smp.flatLeft.z * lat - anchor.z
        )
        raycaster.set(origin, new THREE.Vector3(0, -1, 0))
        const hits = raycaster.intersectObject(deckMesh!, false)
        expect(hits.length, `past=${past} lat=${lat} should hit SRB_Deck`).toBeGreaterThan(0)
        const deckTopY = hits[0].point.y + anchor.y
        const gapBelowRail = smp.worldPos.y - deckTopY
        expect(gapBelowRail, `past=${past} lat=${lat} deck clearance`).toBeGreaterThan(0.8)
        expect(gapBelowRail, `past=${past} lat=${lat} deck clearance`).toBeLessThan(1.4)
      }
    }
  })

  it('Albany-Poughkeepsie 28.592 km: crossingJoints includes parallel cls=6 road height and isCrossingMouth opens the retaining wall', async () => {
    await loadScapes()
    const rig = createAuditRig()
    const stop = getStationStopS(getStationIndexById('albany-rensselaer'))
    settleAuditRig(rig, stop + 28592)

    const ap = decodeRoads(AP_ROADS)
    const cx = decodeCrossings(AP_CROSSINGS)
    const c = cx.find((x) => x.points.some((p) => Math.abs(p.past - 28592) < 5))!
    expect(c).toBeDefined()
    const nearRoads = ap.roads.filter((r) => r.to >= 28500 && r.from <= 28700)
    const world = (past: number, right: number) => {
      const smp = rig.spline.sampleLocal(stop + past)
      return { x: smp.worldPos.x - smp.flatLeft.x * right, z: smp.worldPos.z - smp.flatLeft.z * right }
    }
    const ground = (x: number, z: number) => rig.surface.evaluateWorldSurface(x, z).height
    const railY = (past: number) => rig.spline.sampleLocal(stop + past).worldPos.y

    const layout = prepareRoadTileLayout(nearRoads, world, ground, [c], railY, -20)
    const joints = layout.crossingJoints(c)
    const leftJoint = joints.find((j) => j.run === 0)
    expect(leftJoint).toBeDefined()
    // Should be at or above bare ground at [28593, -15.5] (~1.983 m), reflecting the uphill cls=6 road shoulder.
    const endW = world(c.points[0].past, c.points[0].lat)
    expect(leftJoint!.y).toBeGreaterThanOrEqual(ground(endW.x, endW.z) - 0.05)

    // Outward normal pointing toward the track/crossing from the parallel road edge should open the wall.
    const nextW = world(c.points[1].past, c.points[1].lat)
    const len = Math.hypot(nextW.x - endW.x, nextW.z - endW.z)
    const dx = (nextW.x - endW.x) / len
    const dz = (nextW.z - endW.z) / len
    const wallX = endW.x + dx * 2.75
    const wallZ = endW.z + dz * 2.75
    expect(layout.isCrossingMouth?.(wallX, wallZ, dx, dz)).toBe(true)
    // Opposite (hillside) retaining wall stays closed.
    expect(layout.isCrossingMouth?.(endW.x - dx * 2.75, endW.z - dz * 2.75, -dx, -dz)).toBe(false)
    // Farther along the parallel road, retaining wall stays closed.
    const farX = wallX - dz * 12
    const farZ = wallZ + dx * 12
    expect(layout.isCrossingMouth?.(farX, farZ, dx, dz)).toBe(false)
  })
})
