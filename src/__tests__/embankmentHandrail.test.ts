import { expect, it } from 'vitest'
import type { Mesh } from 'three/webgpu'
import { WorldSpline, evaluateTrack2LateralOffset } from '../world/WorldSpline'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'
import { RailwayContinuitySystem } from '../world/trackside/RailwayContinuity'

function passage(center: number, target: number, sign: number) {
  const spline = new WorldSpline()
  const surface = new UnifiedWorldSurface(spline)
  spline.rebaseToS(center)
  const sys = new RailwayContinuitySystem()
  const ctx = {
    sampleLocal: (s: number) => spline.sampleLocal(s),
    track2LateralM: evaluateTrack2LateralOffset,
    sampleGroundY: (p: ReturnType<WorldSpline['sampleLocal']>, lat: number) =>
      surface.evaluateCorridorPoint(p, lat).height
  }
  const p = ctx.sampleLocal(target)
  expect(p.viaductFactor).toBeLessThanOrEqual(0.25)
  expect(ctx.sampleLocal(target + 4).viaductFactor).toBeGreaterThan(0.25)
  const lat = sign < 0 ? -4.55 : ctx.track2LateralM(target) + 4.55
  expect(p.pos.y - ctx.sampleGroundY(p, lat)).toBeGreaterThan(1.35)
  const foot = p.pos.clone().addScaledVector(p.flatRight, lat)
  const posts = sys.group.getObjectByName('TracksideGuardrailPosts') as Mesh
  const read = (s: number) => {
    sys.rebuild(s, ctx)
    const a = posts.geometry.getAttribute('position')
    const uv = posts.geometry.getAttribute('uv')
    for (let i = 0; i < posts.geometry.drawRange.count / 6; i++) {
      const j = i * 4
      if (Math.hypot(a.getX(j) - foot.x, a.getZ(j) - foot.z) < 0.001) {
        return [a.getX(j), a.getY(j), a.getZ(j), uv.getX(j), uv.getX(j + 1)]
      }
    }
    return undefined
  }
  try {
    const before = read(center - 60)
    expect(before).toBeDefined()
    expect(read(center)).toEqual(before)
    expect(read(center - 60)).toEqual(before)
    ctx.sampleGroundY = p => p.pos.y - 0.22
    expect(read(center)).toBeUndefined()
  } finally { sys.dispose() }
}

it('retains the last eligible shoulder interval behind the reversed lounge near Hefei', () => {
  passage(12437820, 12437540, 1)
})

it('keeps the Shanghai approach posts fixed across the train kilometre rollover', () => {
  passage(12951300, 12951072, 1)
})

it('keeps the opposite shoulder stable with the other end leading near Lanzhou', () => {
  passage(55487280, 55487280, -1)
})

it.each([
  [141660, 424, 398, 230, 260],
  [142440, 38, 8, 572, 572],
  [160200, 0, 0, 572, 572],
  [570000, 0, 0, 572, 572]
])('keeps the original deck and fence limits in both directions at %i m', (center, r0, r1, f0, f1) => {
  const spline = new WorldSpline()
  const surface = new UnifiedWorldSurface(spline)
  spline.rebaseToS(center)
  const sys = new RailwayContinuitySystem()
  const count = (name: string) => (sys.group.getObjectByName(name) as Mesh).geometry.drawRange.count / 6
  const read = (s: number) => {
    sys.rebuild(s, {
      sampleLocal: p => spline.sampleLocal(p),
      track2LateralM: evaluateTrack2LateralOffset,
      sampleGroundY: (p, lat) => surface.evaluateCorridorPoint(p, lat).height
    })
    return [count('TracksideGuardrailPosts'), count('TracksideChainLinkFence')]
  }
  try {
    expect(read(center - 60)).toEqual([r0, f0])
    expect(read(center)).toEqual([r1, f1])
    expect(read(center - 60)).toEqual([r0, f0])
  } finally { sys.dispose() }
})
