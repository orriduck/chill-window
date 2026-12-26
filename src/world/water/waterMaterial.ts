import * as THREE from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, color, exp, float, fract, mix, modelWorldMatrix, positionLocal, positionWorld, pow, reflect, sin, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { tslFbm3, tslRidgedFbm2 } from '../../core/tslNoise'
import { WORLD_ANCHOR_PERIOD_M, worldXZ } from '../../core/worldAnchor'
import { yardGroundShare } from '../stations/yardGround'
import { QUAY_DROP_M, nearShoreShare, shoreFar, shoreNear } from './ShoreMap'
import { WAVE_CLIP, waveTexture } from './waves'

type Node = any

/** How one kind of water looks. All meshes share one material and carry their look in `userData.water`. */
export interface WaterLook {
  /** Colour of the light that comes back out of deep water. */
  body: number
  /** Loss of light for each metre of water. */
  murk: number
  /** Rms slope of the ripples in a light wind, and how much of it is long swell. */
  ripple: number
  swell: number
  /** Surf at the shore, and white water where a river is shallow. */
  surf: number
  riffle: number
}

export const WATER_LOOKS = {
  /** Alpine lakes: teal and clear at the edge. */
  lake: { body: 0x2a6870, murk: 0.42, ripple: 0.085, swell: 0.12, surf: 0.1, riffle: 0 },
  /** The Inn and its valley: pale, grey-green with rock flour. */
  river: { body: 0x7d9c90, murk: 1.7, ripple: 0.1, swell: 0.1, surf: 0, riffle: 1 },
  /** Lowland rivers and brooks of the Northeast: brown-green. */
  creek: { body: 0x46513a, murk: 1.1, ripple: 0.065, swell: 0.05, surf: 0, riffle: 0.35 },
  /** Long Island Sound, Casco Bay, harbours. */
  sea: { body: 0x2f5058, murk: 0.75, ripple: 0.13, swell: 0.34, surf: 1, riffle: 0 },
  /** Rivers and harbours between walls. */
  city: { body: 0x3c6058, murk: 1.2, ripple: 0.08, swell: 0.08, surf: 0, riffle: 0 },
  /** Canals and bogs. */
  still: { body: 0x35402e, murk: 1.6, ripple: 0.03, swell: 0, surf: 0, riffle: 0 }
} as const satisfies Record<string, WaterLook>
export type WaterKind = keyof typeof WATER_LOOKS

/** The state of sky and weather, written once for each frame. */
export const WATER_ENV = {
  uSunDir: uniform(new THREE.Vector3(0.48, 0.44, 0.62).normalize()),
  uSkyHorizon: uniform(new THREE.Color('#c2dcf0')),
  uSkyZenith: uniform(new THREE.Color('#1f59a4')),
  uSunColor: uniform(new THREE.Color('#fff2cf')),
  uDaylight: uniform(0.88),
  /** 0 calm, 1 strong wind or rain. */
  uWind: uniform(0.4),
  uOvercast: uniform(0.08),
  uFrozen: uniform(0),
  uAurora: uniform(0),
  uBank: uniform(new THREE.Color('#2b3a22')),
  uClock: uniform(0),
  uBridgeCentre: uniform(new THREE.Vector3()),
  uBridgeAlong: uniform(new THREE.Vector3(0, 0, 1)),
  uBridge: uniform(0),
  /** Scroll of each wave layer in tiles, kept under 1 so that the shader keeps its precision on a long ride. */
  uScroll: uniform(new THREE.Vector4())
}

/** Whole tiles over the period of the world anchor, along and across the wind: a jump of the anchor then shows nothing. */
interface WaveLayer { a: number; b: number; speedMs: number }
export const WAVE_LAYERS: readonly WaveLayer[] = [
  { a: 610, b: 133, speedMs: 1.5 },
  { a: 1730, b: -905, speedMs: 0.62 },
  { a: 71, b: -46, speedMs: 4.4 }
]
const tilesOf = (l: WaveLayer) => Math.hypot(l.a, l.b)

export interface WaterWeather {
  elapsed: number
  sunDir: THREE.Vector3
  skyHorizon: THREE.Color
  skyZenith: THREE.Color
  sunColor: THREE.Color
  daylight: number
  wetness: number
  cloudCover: number
  mist: number
  frozen: number
  aurora: number
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0))

export function setWaterWeather(w: WaterWeather): void {
  const e = WATER_ENV
  e.uSunDir.value.copy(w.sunDir)
  e.uSkyHorizon.value.copy(w.skyHorizon)
  e.uSkyZenith.value.copy(w.skyZenith)
  e.uSunColor.value.copy(w.sunColor)
  e.uDaylight.value = w.daylight
  e.uOvercast.value = clamp01(Math.max(w.cloudCover, w.wetness * 0.7, w.mist * 0.85))
  e.uWind.value = clamp01(0.3 + w.wetness * 0.55 + w.cloudCover * 0.2)
  e.uFrozen.value = clamp01(w.frozen)
  e.uAurora.value = w.aurora
  e.uClock.value = w.elapsed % 3600
  const at = WAVE_LAYERS.map((l) => ((w.elapsed * l.speedMs * tilesOf(l)) / WORLD_ANCHOR_PERIOD_M) % 1)
  e.uScroll.value.set(at[0], at[1], at[2], 0)
}

const FLOW_SECONDS = 3.2
const REFLECT_STEPS_M = [7, 18, 42, 95, 210, 470, 1100, 2600]
/** Trees and houses stand on the land that the water mirrors. */
const BANK_COVER_M = 9

/** Mean slope and lost slope of one layer at world place `p`, for water that a current carries. */
function waveLayer(l: WaveLayer, scroll: Node, p: Node, flow: Node | null): { slope: Node; height: Node; lost: Node } {
  const len = tilesOf(l), at = (q: Node) => vec2(q.x.mul(l.a).add(q.y.mul(l.b)), q.y.mul(l.a).sub(q.x.mul(l.b))).div(WORLD_ANCHOR_PERIOD_M).sub(vec2(scroll, 0))
  let t: Node
  if (flow) {
    // Two copies that each run a short way and fade out in turn: a current that bends never tears the ripples apart.
    const run = WATER_ENV.uClock.div(FLOW_SECONDS), one = fract(run), two = fract(run.add(0.5))
    const s1 = texture(waveTexture(), at(p.sub(flow.mul(one.sub(0.5).mul(FLOW_SECONDS))))), s2 = texture(waveTexture(), at(p.sub(flow.mul(two.sub(0.5).mul(FLOW_SECONDS)))).add(0.37))
    t = mix(s1, s2, abs(one.mul(2).sub(1))).toVar()
  } else t = texture(waveTexture(), at(p)).toVar()
  const s = t.rg.sub(0.5).mul(2 * WAVE_CLIP), a = l.a / len, b = l.b / len
  return {
    slope: vec2(s.x.mul(a).sub(s.y.mul(b)), s.x.mul(b).add(s.y.mul(a))),
    height: t.b.sub(0.5).mul(2 * WAVE_CLIP),
    lost: t.a.mul(WAVE_CLIP * WAVE_CLIP).sub(s.dot(s)).max(0)
  }
}

function skyToward(up: Node): Node {
  const e = WATER_ENV
  const clear = mix(e.uSkyHorizon, e.uSkyZenith, pow(up.clamp(0, 1), 0.58))
  return mix(clear, e.uSkyHorizon.mul(0.92), e.uOvercast.mul(0.45))
}

function ggx(ndoth: Node, a2: Node): Node {
  const d = ndoth.mul(ndoth).mul(a2.sub(1)).add(1)
  return a2.div(d.mul(d).mul(Math.PI).max(1e-5))
}

/** Sea ice with leads, ridges and drifts, fixed to the world. */
function iceColour(p: Node): Node {
  const warp = tslFbm3(p.mul(6 / 450).add(vec2(1.9, -3.4))).sub(0.5)
  const q = p.add(vec2(warp.mul(16), warp.mul(-12)))
  const plates = tslRidgedFbm2(q.mul(10 / 450)), mid = tslRidgedFbm2(q.mul(30 / 450).add(vec2(5.1, -2.3))), fine = tslRidgedFbm2(p.mul(81 / 450).add(vec2(-3.7, 6.2)))
  const lead = float(1).sub(smoothstep(0.06, 0.19, float(1).sub(plates)))
  const drift = smoothstep(0.42, 0.78, tslFbm3(vec2(p.x.mul(25 / 450).add(p.y.mul(8 / 450)), p.y.mul(43 / 450).sub(p.x.mul(11 / 450))))).mul(float(1).sub(lead.mul(0.92))).mul(0.72)
  const plate = mix(mix(color('#2a4864'), color('#84a9c7'), mid.mul(0.62)), color('#0c1f33'), lead.mul(0.82))
  const ridge = smoothstep(0.74, 0.93, mid.mul(0.68).add(fine.mul(0.32)))
  return mix(mix(plate, color('#d8e7f4'), drift), color('#eef5fc'), ridge.mul(0.78)).mul(mix(float(0.38), float(1.04), WATER_ENV.uDaylight))
}

function perWater(fallback: WaterLook): Record<'uBody' | 'uMurk' | 'uRipple' | 'uSwell' | 'uSurf' | 'uRiffle' | 'uQuay' | 'uLaid' | 'uReveal', Node> {
  const of = (object?: THREE.Object3D) => (object?.userData.water as WaterLook | undefined) ?? fallback
  const bind = <T>(u: T, set: (self: T, look: WaterLook, object?: THREE.Object3D) => void): T => {
    ;(u as any).onObjectUpdate(({ object }: { object?: THREE.Object3D }, self: T) => set(self, of(object), object))
    return u
  }
  return {
    uBody: bind(uniform(new THREE.Color()), (u, l) => { u.value.setHex(l.body) }),
    uMurk: bind(uniform(1), (u, l) => { u.value = l.murk }),
    uRipple: bind(uniform(0.1), (u, l) => { u.value = l.ripple }),
    uSwell: bind(uniform(0), (u, l) => { u.value = l.swell }),
    uSurf: bind(uniform(0), (u, l) => { u.value = l.surf }),
    uRiffle: bind(uniform(0), (u, l) => { u.value = l.riffle }),
    uQuay: bind(uniform(0), (u, _, o) => { u.value = o?.userData.quay ? 1 : 0 }),
    uLaid: bind(uniform(0), (u, _, o) => { u.value = o?.userData.laid ? 1 : 0 }),
    uReveal: bind(uniform(1), (u, _, o) => { u.value = (o?.userData.kitReveal as number | undefined) ?? 1 })
  }
}

let shared: THREE.MeshBasicNodeMaterial | null = null

/**
 * The one material of all water. Depth, shore and mirrored banks come from the shore map, so it needs no second pass and
 * works with every sample count. It blends over the real bed, which the land shader draws wet and dark.
 */
export function waterMaterial(): THREE.MeshBasicNodeMaterial {
  if (shared) return shared
  const mat = (shared = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: true, fog: true }))
  mat.name = 'Water'
  mat.userData.shared = true
  // A city sheet lies 2 cm over the ground.
  mat.polygonOffset = true
  mat.polygonOffsetFactor = -2
  mat.polygonOffsetUnits = -4
  const e = WATER_ENV, u = perWater(WATER_LOOKS.lake)
  // Compute water colour + opacity inside a single TSL Fn() stack so every intermediate `.toVar()` / `.assign()`
  // lowers into flat sequential statements rather than a deep recursive expression tree (keeps Three.js Node.build()
  // stack depth O(1) and avoids exponential Node.traverse() blowup across REFLECT_STEPS_M on iOS JSC).
  const waterShade = Fn(() => {
    const p = worldXZ().toVar(), here = positionWorld, flow = attribute('aFlow', 'vec2') as Node
    const toEye = cameraPosition.sub(here), dist = toEye.length().toVar(), view = toEye.div(dist.max(0.001)).toVar()
    const speed = flow.length().toVar()

    // Ripples
    const [scrollA, scrollB, scrollC] = [e.uScroll.x, e.uScroll.y, e.uScroll.z]
    const a = waveLayer(WAVE_LAYERS[0], scrollA, p, flow), b = waveLayer(WAVE_LAYERS[1], scrollB, p, flow), c = waveLayer(WAVE_LAYERS[2], scrollC, p, null)
    // Gusts: patches of calm and of ruffled water.
    const gust = mix(float(0.55), float(1.3), smoothstep(0.3, 0.72, tslFbm3(p.mul(18 / 450).add(vec2(e.uClock.mul(0.02), 0))))).toVar()
    const rms = u.uRipple.mul(e.uWind.mul(1.5).add(0.45)).mul(gust).add(speed.mul(0.018)).mul(float(1).sub(e.uFrozen.mul(0.94))).toVar()
    const [wa, wb, wc] = [float(0.72), float(0.62), u.uSwell]
    const slope = a.slope.mul(wa).add(b.slope.mul(wb)).add(c.slope.mul(wc)).mul(rms).toVar()
    const lost = a.lost.mul(wa.mul(wa)).add(b.lost.mul(wb.mul(wb))).add(c.lost.mul(wc.mul(wc))).mul(rms).mul(rms).toVar()
    const sigma = lost.sqrt().toVar()
    const raw = vec3(slope.x.negate(), 1, slope.y.negate()).normalize().toVar()
    // Never let a ripple turn its back to the eye.
    const n = raw.add(view.mul(float(0.03).sub(raw.dot(view)).max(0))).normalize().toVar()
    const nv = n.dot(view).clamp(0.001, 1).toVar()
    // Mean Fresnel of a rough sea (Bruneton, Neyret and Holzschuch 2010).
    const fresnel = float(0.02).add(pow(float(1).sub(nv), exp(sigma.mul(-2.69)).mul(5)).mul(0.98).div(pow(sigma, 1.5).mul(22.7).add(1))).toVar()

    // Depth. A sheet without a bed gets one from its distance to the edge, and mapped water has no shoal where two rings of land meet.
    const xz = here.xz.toVar(), isNear = nearShoreShare(xz).toVar(), bedHere = shoreNear(xz.add(slope.mul(0.6)))
    const measured = here.y.sub(bedHere.bed).toVar()
    const inward = shoreNear(xz, float(2.6)).cover.sub(0.5).mul(2).clamp(0, 1).toVar()
    const sheet = float(1).sub(smoothstep(0.1, 0.5, measured)).max(u.uLaid).toVar()
    const nearDepth = measured.max(inward.mul(2.6).mul(sheet)).max(0).toVar()
    // City water stands in an open cut between walls: no bed lies under it.
    const depth = mix(float(3), nearDepth, isNear.mul(float(1).sub(u.uQuay))).toVar()
    const grain = tslFbm3(p.mul(300 / 450)).sub(0.5).toVar()
    const edge = mix(float(1), smoothstep(0.015, 0.11, depth.add(grain.mul(0.09))), isNear).mul(float(1).sub(yardGroundShare().mul(u.uQuay).mul(float(1).sub(isNear)))).toVar()
    const path = depth.div(float(1).sub(float(1).sub(view.y.mul(view.y)).mul(0.5625)).sqrt().max(0.6)).toVar()
    const through = exp(path.mul(u.uMurk).negate()).toVar()

    // Light
    const day = e.uDaylight, sunUp = smoothstep(0.02, 0.22, e.uSunDir.y).mul(float(1).sub(e.uOvercast.mul(0.84))).mul(mix(float(0.06), float(1), day)).toVar()
    const skylight = mix(e.uSkyHorizon, e.uSkyZenith, 0.35).mul(mix(float(0.18), float(0.62), day)).toVar()
    const light = skylight.add(e.uSunColor.mul(sunUp).mul(e.uSunDir.y.clamp(0, 1).mul(0.62))).toVar()
    const forward = smoothstep(-0.35, 0.6, view.negate().dot(e.uSunDir)).toVar()
    const crest = smoothstep(0.4, 2.2, a.height.mul(0.6).add(c.height.mul(0.8))).mul(u.uSwell).mul(forward).mul(sunUp).toVar()
    const body = u.uBody.mul(light).add(u.uBody.mul(vec3(0.5, 1.1, 0.95)).mul(crest)).toVar()

    // What the water mirrors: the banks from the shore map, then the sky.
    const r0 = reflect(view.negate(), n).toVar(), r = vec3(r0.x, abs(r0.y).add(sigma.mul(0.55)).max(0.012), r0.z).normalize().toVar()
    const hidden = float(0).toVar(), bankFar = float(0).toVar()
    for (const d of REFLECT_STEPS_M) {
      const q = xz.add(r.xz.mul(d)).toVar(), land = (d < 480 ? shoreNear(q, float(Math.min(3, Math.log2(d / 12 + 1)))) : shoreFar(q, float(1))) as { bed: Node; cover: Node }
      const top = land.bed.add(smoothstep(0.6, 5, land.bed.sub(here.y)).mul(BANK_COVER_M)).toVar(), soft = float(d).mul(sigma.mul(0.35).add(0.035)).add(0.5).toVar()
      const inMap = d < 480 ? nearShoreShare(q) : float(1)
      const hit = smoothstep(soft.negate(), soft, top.sub(here.y.add(r.y.mul(d)))).mul(inMap).toVar()
      bankFar.assign(mix(bankFar, float(1 - Math.exp(-d / 2200)), hit.mul(float(1).sub(hidden))))
      hidden.assign(hidden.max(hit))
    }
    const bank = mix((e.uBank as Node).mul(light).mul(0.9), e.uSkyHorizon.mul(mix(float(0.3), float(0.8), day)), bankFar).toVar()
    const sky = skyToward(r.y).toVar()
    const toSun = r.dot(e.uSunDir).clamp(0, 1).toVar()
    sky.assign(sky.add(e.uSunColor.mul(pow(toSun, 9).mul(0.16).add(pow(toSun, 60).mul(0.3))).mul(sunUp)))
    const wisp = smoothstep(0.52, 0.82, tslFbm3(vec2(r.x.mul(0.32), r.z.mul(0.62)).div(r.y.add(0.38)).add(vec2(e.uClock.mul(0.008), 0)))).mul(smoothstep(0.05, 0.34, r.y)).mul(day).toVar()
    sky.assign(mix(sky, mix(e.uSkyHorizon, e.uSunColor, 0.42), wisp.mul(0.14)))
    const arc = exp(r.y.sub(sin(r.x.mul(3.6).add(r.z.mul(2.4)).add(e.uClock.mul(0.28))).mul(0.08).add(0.16)).abs().mul(-7.5)).toVar()
    const curtain = arc.mul(sin(r.x.mul(16).add(r.z.mul(12)).add(e.uClock.mul(0.45))).mul(0.3).add(0.7)).toVar()
    sky.assign(sky.add(mix(color('#2ef5a8'), color('#9c5cf6'), smoothstep(0.12, 0.38, r.y)).mul(curtain).mul(e.uAurora)))
    const mirror = mix(sky, bank as Node, hidden.mul(0.94)).toVar()

    // Sun and moon on the ripples; the slope that is too fine to see widens the path.
    const rough = lost.mul(2).add(mix(float(0.0011), float(0.006), e.uOvercast)).min(0.2).toVar()
    const half = e.uSunDir.add(view).normalize().toVar()
    const sunSpec = e.uSunColor.mul(ggx(n.dot(half).clamp(0, 1), rough)).mul(sunUp).mul(0.021).mul(float(1).sub(hidden.mul(0.8))).min(2.6).toVar()
    const moonHalf = vec3(-0.402, 0.746, -0.517).add(view).normalize().toVar()
    const moonSpec = color('#a8ccf5').mul(ggx(n.dot(moonHalf).clamp(0, 1), rough.add(0.004))).mul(float(1).sub(day)).mul(float(1).sub(e.uOvercast.mul(0.75))).mul(0.006).min(1).toVar()

    // Foam: surf that runs up a sea shore, and white water over the shallows of a river.
    const lace = smoothstep(0.25, 1.5, b.height.add(a.height.mul(0.7)).add(grain.mul(2.2))).toVar()
    const along = tslFbm3(p.mul(54 / 450)).toVar(), beat = fract(e.uClock.mul(0.115).add(along.mul(1.7))).toVar()
    const runs = (from: number, to: number, wide: number, phase: Node) => {
      const at = mix(float(from), float(to), phase)
      return smoothstep(wide, 0, abs(depth.sub(at))).mul(smoothstep(0, 0.16, phase)).mul(smoothstep(1, 0.62, phase))
    }
    const lap = smoothstep(0.2, 0.03, depth).mul(sin(e.uClock.mul(0.72).add(along.mul(9))).mul(0.22).add(0.62)).toVar()
    const surf = runs(0.85, 0.06, 0.13, beat).max(runs(0.85, 0.06, 0.1, fract(beat.add(0.5))).mul(0.7)).mul(smoothstep(0.35, 0.6, along)).mul(lace.mul(0.75).add(0.35)).add(lap.mul(lace.mul(0.6).add(0.4))).mul(smoothstep(0.995, 0.93, shoreNear(xz, float(4)).cover)).toVar()
    const rapid = smoothstep(0.58, 0.8, tslFbm3(p.mul(36 / 450).add(vec2(3.1, 7.7))).add(smoothstep(0.9, 0.1, depth).mul(0.2))).mul(lace).mul(smoothstep(0.6, 1.8, speed)).toVar()
    const foam = surf.mul(u.uSurf).mul(e.uWind.mul(0.8).add(0.55)).add(rapid.mul(u.uRiffle).mul(0.7)).mul(isNear).mul(float(1).sub(e.uFrozen)).mul(smoothstep(420, 90, dist)).clamp(0, 0.92).toVar()

    const shade = bridgeShade().toVar()
    // Quay-wall ambient occlusion darkening right against vertical canal/harbour walls so city water feels grounded
    const quayEdgeAo = mix(float(1), float(0.62).add(inward.mul(0.38)), u.uQuay.mul(isNear)).toVar()
    body.assign(body.mul(shade).mul(quayEdgeAo))
    const ice = iceColour(p).toVar()
    const veil = float(1).sub(through).toVar(), pass = float(1).sub(fresnel).toVar()
    const water = mirror.mul(fresnel).mul(mix(float(1), quayEdgeAo.mul(0.35).add(0.65), u.uQuay)).add(body.mul(pass).mul(veil)).add(sunSpec.mul(1.18).add(moonSpec).mul(shade)).toVar()
    // Where the land stood over the water it is cut away, and nothing lies below.
    const opaque = float(1).sub(pass.mul(through)).max(u.uQuay).max(mix(u.uLaid, bedHere.laid.greaterThan(0.45).and(measured.lessThan(0.05)).select(float(1), float(0)), isNear)).toVar()
    const white = light.mul(1.05).mul(shade).toVar()
    const colour = mix(water.div(opaque.max(0.02)), white, foam).toVar()
    const frozen = mix(ice, mirror, fresnel.mul(0.55)).add(sunSpec.mul(0.35)).toVar()
    const finalRgb: Node = mix(colour, frozen, e.uFrozen)
    const finalAlpha: Node = mix(opaque.max(foam), float(1), e.uFrozen).mul(edge).mul(u.uReveal).clamp(0, 1)
    return vec4(finalRgb, finalAlpha)
  })
  const waterOut = waterShade()
  const vertexXZ = (modelWorldMatrix.mul(vec4(positionLocal, 1)) as Node).xz
  mat.positionNode = positionLocal.sub(vec3(float(0), u.uQuay.mul(nearShoreShare(vertexXZ)).mul(QUAY_DROP_M), float(0)))
  mat.colorNode = vec4(waterOut.rgb, 1)
  mat.opacityNode = waterOut.a
  return mat
}

/** The deck of a viaduct shades the water under it. */
function bridgeShade(): Node {
  const e = WATER_ENV, height = e.uBridgeCentre.y.sub(positionWorld.y).clamp(3, 28), up = e.uSunDir.y.max(0.24)
  const rel = positionWorld.xz.sub(e.uBridgeCentre.xz).add(e.uSunDir.xz.div(up).mul(height).clamp(-26, 26))
  const beside = abs(rel.x.mul(e.uBridgeAlong.z).sub(rel.y.mul(e.uBridgeAlong.x))), along = abs(rel.x.mul(e.uBridgeAlong.x).add(rel.y.mul(e.uBridgeAlong.z)))
  return float(1).sub(float(1).sub(smoothstep(3.4, 10.5, beside)).mul(float(1).sub(smoothstep(140, 280, along))).mul(e.uBridge).mul(mix(float(0.25), float(0.5), e.uDaylight)))
}

/** Every water surface of the game goes through here. `flow` holds the current in m/s for each vertex: [x, z, ...]. */
export function waterGeometry(position: ArrayLike<number>, index: ArrayLike<number>, flow?: ArrayLike<number>): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), count = position.length / 3
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(position), 3))
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('aFlow', new THREE.BufferAttribute(flow ? Float32Array.from(flow) : new Float32Array(count * 2), 2))
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(index), 1))
  return g
}

/** A level sheet inside a ring of x and z. */
export function pondGeometry(ring: readonly (readonly [x: number, z: number])[], y: number): THREE.BufferGeometry {
  const tris = THREE.ShapeUtils.triangulateShape(ring.map(([x, z]) => new THREE.Vector2(x, z)), [])
  const up = tris.map(([a, b, c]) => {
    const [p, q, r] = [ring[a], ring[b], ring[c]]
    return (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]) > 0 ? [a, b, c] : [a, c, b]
  })
  return waterGeometry(ring.flatMap(([x, z]) => [x, y, z]), up.flat())
}

/** Mapped water of a station. 'quay': it lies on the ground of a city and stands in a cut near the train. 'laid': the land has a bed for it. */
export function waterMesh(geometry: THREE.BufferGeometry, kind: WaterKind, name: string, bed?: 'quay' | 'laid'): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, waterMaterial())
  mesh.name = name
  mesh.userData.water = WATER_LOOKS[kind]
  if (bed) mesh.userData[bed] = true
  // Before the glass of the train and before mist, which lie over it.
  mesh.renderOrder = -5
  mesh.castShadow = mesh.receiveShadow = false
  return mesh
}
