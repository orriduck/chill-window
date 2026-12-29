import * as THREE from 'three/webgpu'
import { beforeAll, expect, it } from 'vitest'
import { legLineAt, loadScapes } from '../../world/legScape'
import { riversOfLine } from '../../world/rivers'
import { UnifiedWorldSurface } from '../../world/UnifiedWorldSurface'
import { ShoreDressing } from '../../world/water/ShoreDressing'
import { WorldSpline } from '../../world/WorldSpline'

beforeAll(loadScapes)

function totalVisibleCount(group: THREE.Group, pattern: RegExp): number {
  let total = 0
  group.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh && pattern.test(obj.name) && obj.visible) {
      total += obj.count
    }
  })
  return total
}

it('keeps Skunk River riverY free of stale-cache cliffs when queried before ensureCacheAround or across swapCache', () => {
  const s = 33391288.3
  const spline = new WorldSpline()
  spline.rebaseToS(s)
  spline.recenterOriginImmediate(s)
  const surface = new UnifiedWorldSurface(spline)
  const leg = legLineAt(s, 1)!
  const river = riversOfLine(leg.line, leg.toGame).find((r) =>
    r.bridges.some((b) => Math.abs(b.past - leg.past) < 300)
  )!
  const baseS = s - leg.past
  const railY = spline.sampleLocal(s).worldPos.y

  // First query without pre-warming ensureCacheAround (simulates jump / pre-cache call)
  const coldYs: number[] = []
  for (let i = 0; i < river.points.length; i++) {
    if (Math.abs(river.points[i][0] - leg.past) < 250) {
      coldYs.push(surface.riverY(river, i, baseS))
    }
  }
  const coldMin = Math.min(...coldYs)
  const coldMax = Math.max(...coldYs)
  expect(coldMax - coldMin).toBeLessThan(20)
  expect(coldMin).toBeGreaterThan(railY - 40)
  expect(coldMax).toBeLessThan(railY + 5)

  // Rebuild/swap cache and verify riverY stays consistent (no stale poisoned entries)
  const saved = surface.swapCache(null)
  const warmYs: number[] = []
  for (let i = 0; i < river.points.length; i++) {
    if (Math.abs(river.points[i][0] - leg.past) < 250) {
      warmYs.push(surface.riverY(river, i, baseS))
    }
  }
  surface.swapCache(saved)
  expect(Math.max(...warmYs) - Math.min(...warmYs)).toBeLessThan(20)
  expect(Math.min(...warmYs)).toBeGreaterThan(railY - 40)
}, 30_000)

it('clears stale ShoreDressing bushes, reeds, and stones when jumping across rivers or frames', () => {
  const erieS = 34806760.792685
  const senecaS = erieS - (83167.8 - 81857)
  const spline = new WorldSpline()
  spline.rebaseToS(senecaS)
  spline.recenterOriginImmediate(senecaS)
  const surface = new UnifiedWorldSurface(spline)
  const shore = new ShoreDressing(spline, surface, [
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.BoxGeometry(1, 1, 1)
  ])

  try {
    // Build ShoreDressing around Seneca River (past=81857), which has mapped river banks
    const frameA = `${spline.getAnchorS()}:${spline.getRebaseVersion()}`
    for (let i = 0; i < 200; i++) shore.update(senecaS, frameA, spline.originOffset)

    // Jump to Erie Canal Montezuma (past=83168), which has no mapped river entry in rivers.ts
    // First test eviction within the same frame (single-tick jump, waiting=true while rebuilding)
    shore.update(erieS, frameA, spline.originOffset)
    expect(totalVisibleCount(shore.group, /^Shore(Bushes|Reeds|Stones)/)).toBe(0)

    // Let all pieces finish building at Erie Canal — still zero stale instances
    for (let i = 0; i < 200; i++) shore.update(erieS, frameA, spline.originOffset)
    expect(totalVisibleCount(shore.group, /^Shore(Bushes|Reeds|Stones)/)).toBe(0)

    // Now test frame/origin change invalidation from a populated river (Skunk River -> rebase frame)
    const skunkS = 33391288.3
    spline.rebaseToS(skunkS)
    spline.recenterOriginImmediate(skunkS)
    const frameB = `${spline.getAnchorS()}:${spline.getRebaseVersion()}:b`
    for (let i = 0; i < 200; i++) shore.update(skunkS, frameB, spline.originOffset)
    expect(totalVisibleCount(shore.group, /^Shore(Bushes|Reeds|Stones)/)).toBeGreaterThan(0)

    // Frame change immediately clears stale instances before rebuild completes
    const frameC = `${spline.getAnchorS()}:${spline.getRebaseVersion()}:c`
    shore.update(erieS, frameC, spline.originOffset)
    expect(totalVisibleCount(shore.group, /^Shore(Bushes|Reeds|Stones)/)).toBe(0)
  } finally {
    shore.dispose()
  }
}, 30_000)
