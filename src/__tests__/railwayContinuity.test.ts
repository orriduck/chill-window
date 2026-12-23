import { describe, expect, it } from 'vitest'
import {
  CATENARY_FAR_MAX_AHEAD_M,
  CATENARY_FAR_MIN_AHEAD_M,
  CATENARY_MAST_PITCH_M,
  CATENARY_NEAR_AHEAD_M,
  FENCE_FADE_OUT_END_M,
  FENCE_MESH_FADE_START_M,
  FENCE_RIBBON_SOLID_M,
  GUARDRAIL_AHEAD_M,
  GUARDRAIL_POST_FADE_END_M,
  GUARDRAIL_POST_FADE_START_M,
  RailwayContinuitySystem,
  WIRE_FADE_END_M,
  WIRE_FADE_START_M,
  WIRE_GEOM_AHEAD_M,
  WIRE_MIN_SCREEN_PX,
  classifyCatenaryMastTier,
  evaluateFenceContinuity,
  evaluateGuardrailContinuity,
  evaluateWireContinuity
} from '../world/trackside/RailwayContinuity'
import { WorldSpline, evaluateTrack2LateralOffset } from '../world/WorldSpline'
import { UnifiedWorldSurface } from '../world/UnifiedWorldSurface'

describe('Near-ground railway continuity contracts', () => {
  it('maintains a gap-free catenary mast queue >= 500 m ahead with seamless near-to-far handoff', () => {
    expect(CATENARY_FAR_MIN_AHEAD_M).toBeGreaterThanOrEqual(500)
    expect(CATENARY_FAR_MAX_AHEAD_M).toBeGreaterThanOrEqual(800)
    expect(CATENARY_NEAR_AHEAD_M).toBeGreaterThanOrEqual(240)

    let nearCount = 0
    let farCount = 0
    for (let ds = -240; ds <= 840; ds += CATENARY_MAST_PITCH_M) {
      const tier = classifyCatenaryMastTier(ds)
      expect(tier, `unexpected gap at ds=${ds}m`).not.toBe('none')
      if (Math.abs(ds) <= CATENARY_NEAR_AHEAD_M) {
        expect(tier).toBe('near')
        nearCount++
      } else {
        expect(tier).toBe('far')
        farCount++
      }
    }
    expect(nearCount).toBeGreaterThanOrEqual(16)
    expect(farCount).toBeGreaterThanOrEqual(18)
  })

  it('enforces >= 1 px screen-space wire floor and strictly monotonic 250-350 m distance alpha fade with no hard cutoff', () => {
    expect(WIRE_MIN_SCREEN_PX).toBeGreaterThanOrEqual(1.0)
    expect(WIRE_FADE_END_M).toBeGreaterThanOrEqual(250)
    expect(WIRE_FADE_END_M).toBeLessThanOrEqual(350)
    // Geometry must outlive fade-out end so wires never snap off mid-air
    expect(WIRE_GEOM_AHEAD_M).toBeGreaterThan(WIRE_FADE_END_M)

    for (const pxScale of [0.00055, 0.00075, 0.0011]) {
      let prev = evaluateWireContinuity(1, pxScale)
      for (let d = 2; d <= WIRE_GEOM_AHEAD_M; d += 1) {
        const cur = evaluateWireContinuity(d, pxScale)
        expect(cur.screenPx, `sub-pixel wire at d=${d}m`).toBeGreaterThanOrEqual(1.0)
        expect(cur.distanceFade).toBeLessThanOrEqual(prev.distanceFade + 1e-9)
        expect(cur.alpha).toBeLessThanOrEqual(prev.alpha + 1e-9)
        expect(Math.abs(cur.alpha - prev.alpha), `abrupt wire alpha jump at d=${d}m`).toBeLessThan(0.05)
        prev = cur
      }

      expect(evaluateWireContinuity(WIRE_FADE_START_M, pxScale).distanceFade).toBe(1)
      expect(evaluateWireContinuity(250, pxScale).alpha).toBeGreaterThan(0.08)
      expect(evaluateWireContinuity(WIRE_FADE_END_M, pxScale).alpha).toBe(0)
      expect(evaluateWireContinuity(WIRE_GEOM_AHEAD_M, pxScale).alpha).toBe(0)
    }
  })

  it('transitions chain-link fence at 40 m+ into a non-cutout translucent grey continuous ribbon', () => {
    expect(FENCE_RIBBON_SOLID_M).toBe(40)
    expect(FENCE_MESH_FADE_START_M).toBeLessThan(FENCE_RIBBON_SOLID_M)

    let prev = evaluateFenceContinuity(0)
    expect(prev.diamondWeight).toBe(1)
    expect(prev.ribbonWeight).toBe(0)
    expect(prev.usesAlphaTestCutout).toBe(false)

    for (let d = 1; d <= FENCE_FADE_OUT_END_M; d += 1) {
      const cur = evaluateFenceContinuity(d)
      expect(cur.usesAlphaTestCutout).toBe(false)
      expect(cur.diamondWeight).toBeLessThanOrEqual(prev.diamondWeight + 1e-9)
      expect(cur.ribbonWeight).toBeGreaterThanOrEqual(prev.ribbonWeight - 1e-9)
      prev = cur
    }

    for (const d of [40, 65, 120, 220]) {
      const e = evaluateFenceContinuity(d)
      expect(e.diamondWeight).toBe(0)
      expect(e.ribbonWeight).toBe(1)
      expect(e.ribbonOpacity).toBeGreaterThan(0.2)
      expect(e.ribbonOpacity).toBeLessThan(0.6)
      expect(e.usesAlphaTestCutout).toBe(false)
    }
    expect(evaluateFenceContinuity(FENCE_FADE_OUT_END_M).ribbonOpacity).toBe(0)
  })

  it('keeps bridge and embankment longitudinal handrails unbroken while dissolving dense vertical posts ahead', () => {
    expect(GUARDRAIL_AHEAD_M).toBeGreaterThanOrEqual(500)
    expect(GUARDRAIL_POST_FADE_START_M).toBeLessThan(GUARDRAIL_POST_FADE_END_M)

    let prevPost = 1
    for (let d = 0; d <= GUARDRAIL_AHEAD_M; d += 4) {
      const g = evaluateGuardrailContinuity(d)
      expect(g.handrailContinuous).toBe(true)
      expect(g.handrailOpacity).toBe(1)
      expect(g.postDetailWeight).toBeLessThanOrEqual(prevPost + 1e-9)
      prevPost = g.postDetailWeight
    }
    expect(evaluateGuardrailContinuity(15).postDetailWeight).toBe(1)
    expect(evaluateGuardrailContinuity(GUARDRAIL_POST_FADE_END_M).postDetailWeight).toBe(0)
    expect(evaluateGuardrailContinuity(400).handrailContinuous).toBe(true)
  })

  it('builds non-cutout open-line fence ribbons on Danube embankment and continuous handrails on Alps viaduct', () => {
    const spline = new WorldSpline()
    const surface = new UnifiedWorldSurface(spline)
    const sys = new RailwayContinuitySystem()
    const ctx = {
      sampleLocal: (s: number) => spline.sampleLocal(s),
      track2LateralM: evaluateTrack2LateralOffset,
      sampleGroundY: (smp: ReturnType<WorldSpline['sampleLocal']>, lat: number) =>
        surface.evaluateCorridorPoint(smp, lat).height
    }

    // Danube open-line embankment: far mast queue, overhead wire ribbons & continuous non-cutout fence ribbon
    sys.rebuild(570000, ctx)
    const danubeDiag = sys.getDiagnosticsForTest()
    expect(danubeDiag.farMastCount).toBeGreaterThanOrEqual(18)
    expect(danubeDiag.wireDrawCount).toBeGreaterThan(0)
    expect(danubeDiag.fenceDrawCount).toBeGreaterThan(0)
    expect(danubeDiag.fenceUsesAlphaTest).toBe(false)

    // Swiss Alps stone-arch viaduct: unbroken longitudinal bridge handrail
    sys.rebuild(141020, ctx)
    const alpsDiag = sys.getDiagnosticsForTest()
    expect(alpsDiag.farMastCount).toBeGreaterThanOrEqual(18)
    expect(alpsDiag.wireDrawCount).toBeGreaterThan(0)
    expect(alpsDiag.handrailDrawCount).toBeGreaterThan(0)
    expect(alpsDiag.postsDrawCount).toBeGreaterThan(0)

    sys.dispose()
  })
})

describe('Bridge deck handrail residency', () => {
  const sample = (center: number) => {
    const spline = new WorldSpline(0)
    spline.rebaseToS(center)
    const sys = new RailwayContinuitySystem()
    const ctx = {
      track2LateralM: evaluateTrack2LateralOffset,
      sampleLocal: (s: number) => spline.sampleLocal(s),
      sampleGroundY: (p: ReturnType<WorldSpline['sampleLocal']>) => p.pos.y
    }
    const rail = sys.group.getObjectByName('TracksideGuardrailHandrail') as import('three/webgpu').Mesh
    const posts = sys.group.getObjectByName('TracksideGuardrailPosts') as import('three/webgpu').Mesh
    const rebuild = (s: number) => {
      sys.rebuild(s, ctx)
      expect(rail.geometry.drawRange.count).toBe(6 * posts.geometry.drawRange.count)
      expect(rail.geometry.drawRange.count).toBeLessThanOrEqual(rail.geometry.index!.count)
      const p = posts.geometry.getAttribute('position')
      const uv = posts.geometry.getAttribute('uv')
      return Array.from({ length: posts.geometry.drawRange.count / 6 }, (_, i) =>
        [p.getX(i * 4), p.getY(i * 4), p.getZ(i * 4), uv.getX(i * 4)])
    }
    return { sys, rebuild, rail }
  }

  it('holds both Swiss bridge edges through the reversed lounge and far orbit', () => {
    const { sys, rebuild, rail } = sample(141000)
    try {
      const full = rebuild(140700)
      expect(full).toHaveLength(420)
      expect((rail.material as import('three/webgpu').MeshStandardNodeMaterial).maskNode).toBeNull()
      for (const s of [140940, 141000, 141060, 141000, 140700]) expect(rebuild(s)).toEqual(full)
    } finally { sys.dispose() }
  })

  it('preserves world positions and post phase when the pooled strip changes kilometre', () => {
    const { sys, rebuild } = sample(141480)
    try {
      const before = rebuild(141420)
      expect(before.length).toBeGreaterThan(0)
      expect(rebuild(141480)).toEqual(before)
    } finally { sys.dispose() }
  })

  it('skips distant ground and never joins the remote deck to a separate embankment', () => {
    const center = 142080
    const spline = new WorldSpline(center)
    const sys = new RailwayContinuitySystem()
    const ground: number[] = []
    try {
      sys.rebuild(center, {
        sampleLocal: (s: number) => spline.sampleLocal(s),
        track2LateralM: evaluateTrack2LateralOffset,
        // Exclude the independently streamed chain-link fence from the handrail probe.
        insideCity: () => true,
        sampleGroundY: p => { ground.push(p.s); return p.pos.y - 2 }
      })
      // One real shoulder query per side at the deck end. Never sample the intervening gap.
      expect(ground.filter(s => s < center - 260)).toEqual([141556, 141556])
      expect(Math.max(...ground)).toBeLessThanOrEqual(center + 620)
      const posts = sys.group.getObjectByName('TracksideGuardrailPosts') as import('three/webgpu').Mesh
      const uv = posts.geometry.getAttribute('uv') as import('three/webgpu').BufferAttribute
      const count = posts.geometry.drawRange.count / 6
      expect(count).toBeGreaterThan(440)
      const spans = Array.from({ length: count }, (_, i) => uv.getX(4 * i + 1) - uv.getX(4 * i))
      expect(new Set(spans)).toEqual(new Set([4]))
      expect(uv.updateRanges).toEqual([{ start: 0, count: count * 4 * 2 }])
    } finally { sys.dispose() }
  })
})

it('keeps the rear fence and its weave fixed across a chunk and texture origin change', () => {
  const spline = new WorldSpline(570000)
  const sys = new RailwayContinuitySystem()
  const fence = sys.group.getObjectByName('TracksideChainLinkFence') as import('three/webgpu').Mesh
  const point = (center: number, target: number) => {
    sys.rebuild(center, {
      sampleLocal: s => spline.sampleLocal(s),
      track2LateralM: evaluateTrack2LateralOffset,
      sampleGroundY: p => p.pos.y - 0.4
    })
    const p = spline.sampleLocal(target)
    const x = p.pos.x - p.flatRight.x * 4.65
    const z = p.pos.z - p.flatRight.z * 4.65
    const pos = fence.geometry.getAttribute('position')
    const uv = fence.geometry.getAttribute('uv')
    for (let i = 0; i < fence.geometry.drawRange.count / 6 * 4; i += 4) {
      if (Math.hypot(pos.getX(i) - x, pos.getZ(i) - z) < 0.001) return uv.getX(i)
    }
    throw Error('missing rear fence ' + target)
  }
  try {
    const center = Math.ceil((Math.round(570000 / 1040) * 1040 + 724) / 60) * 60
    const target = center - 344
    const delta = point(center - 60, target) - point(center, target)
    expect(delta).toBe(1040)
    expect(delta / 3.2).toBeCloseTo(Math.round(delta / 3.2))
    expect(delta * 5.8).toBeCloseTo(Math.round(delta * 5.8))
  } finally { sys.dispose() }
})

it('keeps the same fence by the reversed Hefei lounge across four rebuilds without joining a crossing', () => {
  const spline = new WorldSpline()
  const surface = new UnifiedWorldSurface(spline)
  spline.rebaseToS(12405825)
  const sys = new RailwayContinuitySystem()
  const fence = sys.group.getObjectByName('TracksideChainLinkFence') as import('three/webgpu').Mesh
  const read = (center: number, target: number, omit?: number) => {
    sys.rebuild(center, {
      sampleLocal: s => spline.sampleLocal(s),
      track2LateralM: evaluateTrack2LateralOffset,
      sampleGroundY: (p, lat) => surface.evaluateCorridorPoint(p, lat).height,
      nearLevelCrossing: s => s === omit
    })
    const p = spline.sampleLocal(target)
    const point = p.pos.clone().addScaledVector(p.flatRight, evaluateTrack2LateralOffset(target) + 4.65)
    const a = fence.geometry.getAttribute('position')
    const uv = fence.geometry.getAttribute('uv')
    for (let i = 0; i < fence.geometry.drawRange.count / 6 * 4; i += 4) {
      if (Math.hypot(a.getX(i) - point.x, a.getZ(i) - point.z) < 0.001) {
        return [a.getX(i), a.getY(i), a.getZ(i), uv.getX(i) % 1040, uv.getX(i + 1) - uv.getX(i)]
      }
    }
    return undefined
  }
  try {
    for (const center of [12405840, 12405900, 12405960, 12406020]) {
      const target = center - 276
      const before = read(center - 60, target)
      expect(before?.[4]).toBe(4)
      expect(read(center, target)).toEqual(before)
    }
    expect(read(12406020, 12405744, 12405748)).toBeUndefined()
  } finally { sys.dispose() }
})
