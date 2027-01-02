import * as THREE from 'three/webgpu'
import { expect, it } from 'vitest'
import { finishSteps } from '../../core/slicedWork'
import { GLOBAL_STATIONS, getStationStopS } from '../../world/GlobalRailNetwork'
import { Trackside, type TracksideContext } from '../../world/trackside'
import { WorldSpline } from '../../world/WorldSpline'

/** What the renderer draws: instances at once, geometry as it was at the last upload. */
function picture(trackside: Trackside): () => Map<string, number[]> {
  const uploaded = new Map<THREE.BufferAttribute, { version: number; array: number[] }>()
  const read = (a: THREE.BufferAttribute): number[] => {
    if (uploaded.get(a)?.version !== a.version) uploaded.set(a, { version: a.version, array: Array.from(a.array) })
    return uploaded.get(a)!.array
  }
  return () => {
    const out = new Map<string, number[]>()
    for (const group of trackside.groups) group.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.visible) return
      if (o instanceof THREE.InstancedMesh) out.set(o.name, [o.count, ...o.instanceMatrix.array.slice(0, o.count * 16), ...(o.instanceColor?.array.slice(0, o.count * 3) ?? [])])
      else out.set(o.name, [o.geometry.drawRange.count, ...read(o.geometry.getAttribute('position') as THREE.BufferAttribute).slice(0, o.geometry.drawRange.count * 2)])
    })
    return out
  }
}

it('keeps the trackside in view until the next piece is complete, and then shows the same as a build in one go', () => {
  const spline = new WorldSpline()
  const ctx: TracksideContext = { sampleLocal: (s) => spline.sampleLocal(s), track2LateralM: () => 4.2, skip: () => false }
  for (const id of ['sargans', 'hastings-ne', 'new-haven-union']) {
    const s = getStationStopS(GLOBAL_STATIONS.findIndex((st) => st.id === id) + 1) + (id === 'new-haven-union' ? -20_000 : 20_000)
    const ahead = new Trackside(), once = new Trackside(), seen = picture(ahead), full = picture(once)
    ahead.rebuild(s - 960, s + 2_400, ctx, s)
    const before = seen()
    const steps = ahead.rebuildSteps(s - 900, s + 2_460, ctx, s + 60)
    for (let k = 0; k < 400; k++) steps.next()
    expect(seen(), id).toEqual(before)
    const show = finishSteps(steps)
    expect(seen(), id).toEqual(before)
    show()
    once.rebuild(s - 900, s + 2_460, ctx, s + 60)
    expect(seen(), id).toEqual(full())
    expect(seen(), id).not.toEqual(before)
    ahead.dispose()
    once.dispose()
  }
})
