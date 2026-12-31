import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { GLOBAL_STATIONS, getStationStopS } from '../../world/GlobalRailNetwork'
import { hasOverheadLine } from '../../world/electrification'
import { UtilityPoles, type UtilityPoleContext } from '../../world/trackside/UtilityPoles'
import { WorldSpline } from '../../world/WorldSpline'

const at = (id: string, m: number) => getStationStopS(GLOBAL_STATIONS.findIndex((st) => st.id === id) + 1) + m

describe('wires beside and over the line', () => {
  it('has an overhead line only where the real railway has one', () => {
    expect(hasOverheadLine(at('sargans', 20_000))).toBe(true)
    expect(hasOverheadLine(at('providence', -9_000))).toBe(true)
    for (const id of ['hastings-ne', 'lincoln-ne', 'jackman-me']) expect(hasOverheadLine(at(id, 20_000)), id).toBe(false)
  })

  it('sets a pole line clear of both tracks on the plains, and none under an overhead line', () => {
    const spline = new WorldSpline(), poles = new UtilityPoles(new THREE.Material())
    const ctx: UtilityPoleContext = { sampleLocal: (s) => spline.sampleLocal(s), track2LateralM: () => 4.2, skip: () => false, hasOverhead: hasOverheadLine }
    const mesh = poles.group.getObjectByName('TracksideUtilityPoles') as THREE.InstancedMesh
    const s = at('hastings-ne', 20_000), foot = new THREE.Vector3(), m = new THREE.Matrix4()
    poles.rebuild(s, ctx)
    expect(mesh.count).toBeGreaterThan(20)
    for (let k = 0; k < mesh.count; k++) {
      mesh.getMatrixAt(k, m)
      foot.setFromMatrixPosition(m)
      for (let d = -700; d <= 1_600; d += 5) {
        const p = spline.sampleLocal(s + d)
        for (const lat of [0, 4.2]) expect(Math.hypot(p.pos.x + p.flatRight.x * lat - foot.x, p.pos.z + p.flatRight.z * lat - foot.z)).toBeGreaterThan(6)
      }
    }
    poles.rebuild(at('sargans', 20_000), ctx)
    expect(mesh.count).toBe(0)
  })
})
