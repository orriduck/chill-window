import { expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { WorldSpline } from '../world/WorldSpline'
import { CHUNK_LENGTH_M, WorldStreamer } from '../world/WorldStreamer'

it('keeps the Hefei South block in view past the train cutoff until the trailing seat clears it', () => {
  const blockS = 12_405_630
  const trainS = blockS + 221
  const spline = new WorldSpline(trainS)
  const world = new WorldStreamer(spline, null)
  // The 284 m camera move would regenerate two vegetation rings unrelated to settlement visibility.
  world.groundCover.rebuildAround = () => {}
  world.groundCover.update = () => {}
  const camera = new THREE.PerspectiveCamera()
  const sky = {
    sunDir: new THREE.Vector3(0, 1, 0),
    skyHorizon: new THREE.Color(),
    skyZenith: new THREE.Color(),
    sunColor: new THREE.Color(),
    daylightFactor: 1,
    focusPos: spline.sampleLocal(trainS).pos,
    camera
  }
  try {
    camera.position.copy(spline.sampleLocal(trainS - 284).pos)
    world.rebuildAround(trainS, camera)
    const chunk = world.group.getObjectByName(`WorldChunk_${Math.floor(blockS / CHUNK_LENGTH_M)}`)
    const block = chunk?.getObjectByName('SettlementApproach_town_cn-hsr-canopy')
    expect(block?.visible).toBe(true)

    const shift = spline.recenterOriginImmediate(trainS + 400)
    world.applyOriginShift(shift)
    camera.position.sub(shift)
    sky.focusPos.sub(shift)
    world.update(trainS, 1, sky)
    expect(block?.visible).toBe(true)

    camera.position.copy(sky.focusPos)
    world.update(trainS, 2, sky)
    expect(block?.visible).toBe(false)
  } finally {
    world.dispose()
  }
})
