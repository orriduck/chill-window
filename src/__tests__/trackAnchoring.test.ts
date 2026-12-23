import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { getStationStopS, GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { setLineJoins, LineJoins } from '../world/lineJoins'
import { LineLayer, LineTracks } from '../world/lineTracks'
import { secondTrackAt } from '../world/secondTrack'
import { terminusFoldForStop, terminusFoldNear } from '../world/terminus'
import { auditTrackNetwork } from '../world/trackAudit'
import { WorldSpline, evaluateTrack2LateralOffset } from '../world/WorldSpline'
import { PassingTrainSystem } from '../train/PassingTrainSystem'

const source = (spline: WorldSpline) => ({ spline, outside: () => false, secondElsewhere: () => false })
const mat = new THREE.MeshBasicMaterial()

function lines(s: number) {
  const spline = new WorldSpline(s)
  spline.recenterOriginImmediate(s)
  const tracks = new LineTracks(source(spline), { bed: mat, rail: mat, timber: mat, concrete: mat })
  tracks.moveTo(s, false)
  tracks.finish()
  tracks.group.updateMatrixWorld(true)
  return { tracks, spline }
}

/** Height of the highest face of a mesh under a point. */
function top(tracks: LineTracks, name: string, p: THREE.Vector3): number {
  const mesh = tracks.group.getObjectByName(name) as THREE.Mesh, hit = new THREE.Raycaster(p.clone().setY(p.y + 1), new THREE.Vector3(0, -1, 0))
  mesh.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity)
  return hit.intersectObject(mesh)[0]?.point.y ?? NaN
}

describe('the running lines', () => {
  it.each([378290, 351340])('bank about each track centre at %i m and stay in place through a recenter', (s) => {
    const { tracks, spline } = lines(s), spacing = evaluateTrack2LateralOffset(s)
    for (let pass = 0; pass < 2; pass++) {
      tracks.group.updateMatrixWorld(true)
      const a = spline.sampleLocal(s)
      expect(Math.abs(a.right.y)).toBeGreaterThan(0.04)
      for (const lat of [0, spacing]) for (const side of [-0.7175, 0.7175]) {
        const head = a.pos.clone().addScaledVector(a.flatRight, lat).addScaledVector(a.right, side)
        expect(top(tracks, 'LineTrackRails', head)).toBeCloseTo(head.y, 2)
      }
      const bogie = Object.create(PassingTrainSystem.prototype).sampleTrack2Bogie(spline, s, new THREE.Vector3())
      expect(bogie.distanceTo(a.pos.clone().addScaledVector(a.flatRight, spacing))).toBeLessThan(0.0001)
      const seat = spline.sampleLocal(Math.round(s / 0.6) * 0.6), m = new THREE.Matrix4(), p = new THREE.Vector3(), hits = [0, 0]
      for (const name of ['LineTrackSleepers', 'LineTrackSleepersConcrete']) {
        const mesh = tracks.group.getObjectByName(name) as THREE.InstancedMesh
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, m)
          p.setFromMatrixPosition(m).add(tracks.group.position)
          ;[0, spacing].forEach((lat, j) => { if (p.distanceTo(seat.pos.clone().addScaledVector(seat.flatRight, lat).setY(seat.pos.y - 0.17)) < 0.02) hits[j]++ })
        }
      }
      expect(hits).toEqual([1, 1])
      spline.recenterOriginImmediate(s + 417)
      tracks.place()
    }
  })

  it('show the bed with its sleeper pattern on a bridge', () => {
    const { tracks, spline } = lines(141020), a = spline.sampleLocal(141021)
    expect(a.viaductFactor).toBeGreaterThan(0.42)
    for (const lat of [0, 4.2]) expect(top(tracks, 'LineTrackBallast', a.pos.clone().addScaledVector(a.flatRight, lat))).toBeCloseTo(a.pos.y - 0.2, 2)
  })

  it('are laid anew when the route is laid out anew, and when another track joins', () => {
    const { tracks, spline } = lines(378290), below = (s: number) => { const a = spline.sampleLocal(s); return top(tracks, 'LineTrackBallast', a.pos.clone().addScaledVector(a.flatRight, -1.7)) - a.pos.y }
    spline.rebaseToS(9_000_000)
    spline.recenterOriginImmediate(9_000_000)
    tracks.moveTo(9_000_000, false)
    tracks.finish()
    tracks.group.updateMatrixWorld(true)
    const shoulder = below(9_000_000), joins = new LineJoins()
    for (let s = 8_999_960; s < 9_000_040; s++) joins.add(s, false, true)
    setLineJoins('test', joins)
    tracks.finish()
    expect(below(9_000_000)).toBeCloseTo(shoulder - 0.08, 2)
    setLineJoins('test', null)
    tracks.finish()
    expect(below(9_000_000)).toBeCloseTo(shoulder, 3)
  })

  it('cover the whole line, once each, around every reversal', () => {
    for (const st of GLOBAL_STATIONS.filter((x) => x.reversal)) {
      const f = terminusFoldForStop(st.stationNumber, getStationStopS(st.stationNumber))!, layer = new LineLayer(source(new WorldSpline(f.foldS)))
      for (let s = f.foldS - 3_000; s < f.throatS + 3_000; s += 470) {
        const strands = layer.tiles(s - 960, s + 2_460, s, false).flatMap((t) => t.strands)
        for (let m = s - 950; m < s + 2_450; m += 7) {
          if (m > f.foldS - 1 && m < f.throatS) continue
          expect(strands.filter((k) => m >= k.from && m < k.to).length, `${st.id} ${m - f.foldS}`).toBe(1)
        }
      }
    }
  }, 60_000)

  it('leave the second track out where the other branch lies there at another height', () => {
    const f = terminusFoldNear(0)!, spline = new WorldSpline(f.foldS)
    expect(secondTrackAt(spline, 2 * f.foldS - f.throatS - 400)).toBeNull()
    expect(secondTrackAt(spline, f.throatS + 400)).toBeNull()
    expect(secondTrackAt(spline, f.foldS - 200)).toBeCloseTo(4.2, 5)
    expect(secondTrackAt(spline, 2 * f.foldS - f.throatS - 1_500)).toBeCloseTo(4.2, 5)
  })

  it('have no crossed sleepers, steps or beds over a rail in the whole game', () => {
    const faults: string[] = []
    let holes = 0
    for (const st of GLOBAL_STATIONS) {
      const stop = getStationStopS(st.stationNumber), spline = new WorldSpline(stop), layer = new LineLayer(source(spline)), f = terminusFoldForStop(st.stationNumber, stop)
      const tiles = f ? layer.tiles(stop - 900, stop + 2_400, stop, false) : [-520, -300, 60, 220, 20_000].flatMap((d) => layer.tiles(stop + d, stop + d + 1, stop, false))
      for (const tile of tiles) {
        const r = auditTrackNetwork(layer.network(tile).net)
        holes += r.holes.length
        if (r.crossedSleepers.length || r.bedOverRail.length || r.steps.some(([, , h]) => h > 0.12)) faults.push(`${st.id} ${tile.key}`)
      }
    }
    expect(faults).toEqual([])
    expect(holes).toBeLessThan(40)
  }, 120_000)
})
