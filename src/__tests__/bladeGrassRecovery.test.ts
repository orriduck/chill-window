import { describe, expect, it, vi } from 'vitest'
import { Box3, Group, Mesh, MeshBasicNodeMaterial, PerspectiveCamera, Texture, Vector3 } from 'three/webgpu'
import { GrassTileGroups } from '../world/grassTileGroups'
import { vec3 } from 'three/tsl'
import { BladeGrassField } from '../world/BladeGrassField'

function fieldFixture() {
  const camera = new PerspectiveCamera()
  const originOffset = new Vector3()
  const field = Reflect.construct(BladeGrassField, [{ camera, spline: { originOffset } }]) as BladeGrassField
  const shared = vec3(0)
  function buffer() {
    const group = new Group()
    const materials = [shared, shared, vec3(1)].map(node => {
      const mat = new MeshBasicNodeMaterial()
      mat.positionNode = node
      mat.userData.setGrassMap = vi.fn()
      group.add(new Mesh(undefined, mat))
      return mat
    })
    const terrainData = {
      bounds: new Box3(new Vector3(-288, 0, -288), new Vector3(288, 20, 288)),
      heightTexture: { texture: new Texture() }, minHeight: 0, maxHeight: 20
    }
    const grass = {
      terrainData, terrainCenter: new Vector3(), cameraTile: { x: 0, z: 0 },
      repositionTiles: vi.fn(), setEnabled: vi.fn(), setGrassParams: vi.fn(), update: vi.fn()
    }
    return { group, blocks: new GrassTileGroups(16, 31), materials, grass, proxy: new Mesh(), mask: new Texture(), centerX: 0, centerZ: 0, originX: 0, originZ: 0 }
  }
  const a = buffer(), b = buffer()
  b.group.visible = false
  Object.assign(field, { buffers: [a, b] })
  field['bindAdmissions']()
  return { field, camera, originOffset, a, b }
}

describe('late blade grass refresh', () => {
  it('keeps the vendor program shared per source graph, with private uniforms per buffer', () => {
    const { a, b } = fieldFixture()
    const [one, two, other] = a.materials
    expect(one.positionNode).toBe(two.positionNode)
    expect(one.customProgramCacheKey()).toBe(two.customProgramCacheKey())
    expect(one.positionNode).not.toBe(other.positionNode)
    expect(one.positionNode).not.toBe(b.materials[0].positionNode)
  })

  it('preserves world roots during a forced shift and starts growth only after standby is ready', () => {
    const { field, camera, originOffset, a, b } = fieldFixture()
    const delta = new Vector3(400.5, 0, -12.5)
    originOffset.copy(delta)
    Object.assign(b, { originX: delta.x, originZ: delta.z, centerX: -delta.x, centerZ: -delta.z })
    const job = { target: b, shiftDelta: delta, phase: 'refresh', originX: delta.x, originZ: delta.z }
    Object.assign(field, { job })
    field.applyOriginShift(delta)
    camera.position.sub(delta)
    expect(a.group.visible).toBe(true)
    expect(b.group.visible).toBe(false)
    expect(a.grass.repositionTiles).toHaveBeenCalledWith(0, 0)
    expect(a.proxy.position.clone().add(delta).toArray()).toEqual([0, 0, 0])
    expect(a.grass.terrainData.bounds.min.clone().add(delta).toArray()).toEqual([-288, 0, -288])
    expect(job.shiftDelta).toBeNull()
    const tick = (dt: number) => field.update(1, dt, new Vector3(0, 0, -1), { dry: 0, dormant: 0, marsh: 0, steppe: 0, snowCover: 0, season: null })
    const age = () => field['buffers'][1].admission!.elapsed.value
    tick(1 / 45)
    expect(age()).toBe(1)
    job.phase = 'ready'
    tick(1 / 45)
    expect(a.group.visible).toBe(false)
    expect(b.group.visible).toBe(true)
    expect(age()).toBe(0)
    tick(0)
    expect(age()).toBe(0)
    tick(0.05)
    expect(age()).toBeCloseTo(2.5 / 45)
    for (let i = 0; i < 21; i++) tick(1 / 45)
    expect(age()).toBe(1)
  })

  it('keeps an on-time swap at full scale and falls back for disjoint jumps', () => {
    const { field, camera, originOffset, a, b } = fieldFixture()
    const delta = new Vector3(400, 0, 0)
    Object.assign(field, { job: { target: b, shiftDelta: delta, phase: 'ready' } })
    field.applyOriginShift(delta)
    expect(a.group.visible).toBe(false)
    expect(b.group.visible).toBe(true)
    expect(field['buffers'][1].admission!.elapsed.value).toBe(1)
    originOffset.copy(delta)
    camera.position.x = 1000
    const cold = vi.spyOn(field, 'invalidate').mockImplementation(() => {})
    field.applyOriginShift(delta)
    expect(cold).toHaveBeenCalledOnce()
  })
})
