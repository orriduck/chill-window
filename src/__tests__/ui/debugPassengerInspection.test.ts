import { describe, expect, it } from 'vitest'
import { Camera, Group, Mesh, PointLight, Scene } from 'three/webgpu'
import { withoutCabin } from '../../debug/cabinVisibility'
import { formatRailDistance } from '../../ui/DebugJourneyReadout'
import { useTrainStore } from '../../store/trainStore'

describe('passenger inspection', () => {
  it('hides cabin geometry from the eye while lights and shadows remain, then restores it even on render failure', () => {
    const scene = new Scene(), train = new Group(), camera = new Camera()
    const cabin = new Mesh(), light = new PointLight()
    train.add(cabin, light)
    scene.add(train)
    light.intensity = 2.5
    const masks = [camera.layers.mask, cabin.layers.mask, light.layers.mask, light.shadow.camera.layers.mask]
    expect(() => withoutCabin(train, scene, camera, () => {
      expect(cabin.layers.test(camera.layers)).toBe(false)
      expect(cabin.layers.test(light.shadow.camera.layers)).toBe(true)
      expect(light.layers.test(camera.layers)).toBe(true)
      expect(light.intensity).toBe(2.5)
      expect(light.parent).toBe(train)
      throw new Error('render failure')
    })).toThrow('render failure')
    expect([camera.layers.mask, cabin.layers.mask, light.layers.mask, light.shadow.camera.layers.mask]).toEqual(masks)
  })

  it('returns the cabin when developer mode ends and never carries the hidden state into the next session', () => {
    useTrainStore.setState({ debugMode: true, debugCabinHidden: true })
    useTrainStore.getState().toggleDebugMode()
    expect(useTrainStore.getState().debugCabinHidden).toBe(false)
    useTrainStore.getState().setDebugMode(true)
    expect(useTrainStore.getState().debugCabinHidden).toBe(false)
    useTrainStore.getState().setDebugMode(false)
  })

  it('keeps metre precision across the kilometre boundary and at a stop', () => {
    expect([0, 999, 1000, 12345].map(formatRailDistance)).toEqual(['0 m', '999 m', '1.000 km', '12.345 km'])
  })
})
