import * as THREE from 'three/webgpu'
import { Fn, abs, attribute, cameraPosition, color, cos, exp, float, fract, mix, modelWorldMatrix, positionLocal, positionWorld, pow, reflect, sin, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl'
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
  /** Mirror-reflection strength boost (high on calm lakes, natural on open sea). */
  reflectivity: number
  /** Whitecap foam on steep wind-chopped crests (ocean / coastal sea). */
  chop: number
  /** Directional current streak visibility & bank/pier eddy foam (rivers & streams). */
  flowVis: number
  /** Fine cross-breeze capillary ripple lanes & glassy calm patches (lakes & still water). */
  capillary: number
}

export const WATER_LOOKS = {
  /** Clear freshwater lakes (Great Lakes, Alpine lakes): glassy mirror Fresnel, fine capillary breeze lanes, cobalt-jade tint. */
  lake: {
    body: 0x165668,
    murk: 0.34,
    ripple: 0.044,
    swell: 0.05,
    surf: 0.16,
    riffle: 0,
    reflectivity: 1.72,
    chop: 0,
    flowVis: 0,
    capillary: 1.0
  },
  /** Major rivers (Hudson, Inn, Rhine): directional flow advection, elongated riffle threads, bank/pier eddy foam, mineral emerald-slate tint. */
  river: {
    body: 0x2f5a52,
    murk: 1.28,
    ripple: 0.072,
    swell: 0.03,
    surf: 0,
    riffle: 1.0,
    reflectivity: 0.92,
    chop: 0,
    flowVis: 1.0,
    capillary: 0
  },
  /** Lowland rivers, creeks and brooks (Fox River, New England streams): olive-emerald current streaks & bank riffles. */
  creek: {
    body: 0x2e4b3c,
    murk: 1.18,
    ripple: 0.062,
    swell: 0.02,
    surf: 0,
    riffle: 0.85,
    reflectivity: 0.88,
    chop: 0,
    flowVis: 0.9,
    capillary: 0
  },
  /** Open ocean, Long Island Sound, Casco Bay, Davis Strait & coastal harbours: tall rolling 3D swells, crisp multi-scale wind chop, whitecap crests, animated shoreline surf, deep cold slate-navy. */
  sea: {
    body: 0x072436,
    murk: 1.48,
    ripple: 0.165,
    swell: 1.0,
    surf: 1.0,
    riffle: 0,
    reflectivity: 1.06,
    chop: 1.0,
    flowVis: 0,
    capillary: 0
  },
  /** Urban rivers and harbours between stone quay walls. */
  city: {
    body: 0x284b48,
    murk: 1.15,
    ripple: 0.06,
    swell: 0.04,
    surf: 0,
    riffle: 0,
    reflectivity: 1.15,
    chop: 0,
    flowVis: 0.18,
    capillary: 0.35
  },
  /** Canals, ponds and marshes: mirror-still dark water. */
  still: {
    body: 0x263625,
    murk: 1.55,
    ripple: 0.024,
    swell: 0,
    surf: 0,
    riffle: 0,
    reflectivity: 1.45,
    chop: 0,
    flowVis: 0,
    capillary: 0.42
  }
} as const satisfies Record<string, WaterLook>
export type WaterKind = keyof typeof WATER_LOOKS

const GREAT_LAKES_LINES = new Set([
  'cleveland-erie',
  'erie-buffalo',
  'toledo-cleveland',
  'chicago-south-bend',
  'south-bend-toledo'
])

const RIVER_CORRIDOR_LINES = new Set([
  'syracuse-albany',
  'albany-poughkeepsie',
  'poughkeepsie-penn',
  'saint-georges-qc-quebec-city',
  'omaha-osceola',
  'osceola-galesburg',
  'lincoln-ne-omaha',
  'brunswick-waterville-me',
  'jackman-me-saint-georges-qc',
  'rochester-syracuse',
  'schefferville-kuujjuaq'
])

/** Resolves the water biome for a measured line's wide water sheet (`lakes`). */
export function measuredLineWaterKind(line: { id: string; alpine?: boolean } | null | undefined): WaterKind {
  if (!line) return 'sea'
  if (line.alpine || GREAT_LAKES_LINES.has(line.id)) return 'lake'
  if (RIVER_CORRIDOR_LINES.has(line.id)) return 'river'
  return 'sea'
}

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
  /** Fallback downstream flow vector (m/s, world XZ) for wide rivers whose meshes carry zero per-vertex aFlow. */
  uRiverFlow: uniform(new THREE.Vector2(0, 1.35)),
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

/**
 * Three-train 2nd-order Stokes ocean swell (sharper peaked crests, broader rounded troughs).
 * Evaluated with identical world-space phases in both vertex displacement and fragment shading
 * so 3D rolling swells, sunlit wave faces, subsurface crest glow, and wind-streaked whitecaps stay locked together.
 */
function oceanSwellField(p: Node, clock: Node, windScale: Node): { height: Node; slope: Node; crest: Node; ridge: Node } {
  // Four non-orthogonal wave trains with gentle spatial phase wobble so crests break into organic
  // coastal swells rather than a periodic 2D checkerboard lattice of round peaks.
  const warp: Node = sin(p.x.mul(0.017).sub(p.y.mul(0.023)).add(clock.mul(0.18))).mul(1.15).toVar()
  const th1: Node = p.x.mul(0.118).add(p.y.mul(0.074)).add(warp.mul(0.55)).sub(clock.mul(1.42)).toVar()
  const th2: Node = p.x.mul(0.056).sub(p.y.mul(0.172)).sub(warp.mul(0.45)).sub(clock.mul(1.88)).toVar()
  const th3: Node = p.x.mul(-0.245).add(p.y.mul(0.195)).add(warp.mul(0.35)).sub(clock.mul(2.45)).toVar()
  const th4: Node = p.x.mul(0.285).add(p.y.mul(0.135)).sub(clock.mul(2.75)).toVar()

  const a1: Node = float(0.28).mul(windScale).toVar()
  const a2: Node = float(0.16).mul(windScale).toVar()
  const a3: Node = float(0.085).mul(windScale).toVar()
  const a4: Node = float(0.055).mul(windScale).toVar()

  // 2nd-order Stokes elevation: sin(th) + 0.22 * sin(2*th) sculpts natural ocean swells & broad troughs.
  const h1: Node = sin(th1).add(sin(th1.mul(2)).mul(0.22)).mul(a1).toVar()
  const h2: Node = sin(th2).add(sin(th2.mul(2)).mul(0.20)).mul(a2).toVar()
  const h3: Node = sin(th3).add(sin(th3.mul(2)).mul(0.16)).mul(a3).toVar()
  const h4: Node = sin(th4).mul(a4).toVar()
  const height: Node = h1.add(h2).add(h3).add(h4).toVar()

  // Analytical derivatives d(height)/dx, d(height)/dz for matching lighting & wave-face glints.
  const d1: Node = cos(th1).add(cos(th1.mul(2)).mul(0.44)).mul(a1).toVar()
  const d2: Node = cos(th2).add(cos(th2.mul(2)).mul(0.40)).mul(a2).toVar()
  const d3: Node = cos(th3).add(cos(th3.mul(2)).mul(0.32)).mul(a3).toVar()
  const d4: Node = cos(th4).mul(a4).toVar()
  const sx: Node = d1.mul(0.118).add(d2.mul(0.056)).add(d3.mul(-0.245)).add(d4.mul(0.285)).toVar()
  const sz: Node = d1.mul(0.074).add(d2.mul(-0.172)).add(d3.mul(0.195)).add(d4.mul(0.135)).toVar()

  // Normalized crestness and irregular swell alignment (avoid sharp lattice hotspots).
  const crest: Node = height.div(windScale.mul(0.54).max(0.1)).toVar()
  const ridge: Node = smoothstep(0.55, 0.96, sin(th1).mul(0.6).add(sin(th3).mul(0.25)).add(sin(th4).mul(0.15))).toVar()
  return { height, slope: vec2(sx, sz), crest, ridge }
}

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

/** Only mapped sheets can have a cut instead of a bed. A real shoal must get shallower toward land. */
export function shoreDepth(measured: Node, inward: Node, laid: Node): Node {
  return measured.max(inward.mul(2.6).mul(laid)).max(0)
}

/** Boost the reflected/transmitted ratio on still water without clipping adjacent ripple angles to one colour. */
export function waterReflectance(base: Node, gain: Node): Node {
  return base.mul(gain).div(base.mul(gain.sub(1).max(0)).add(1))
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

type WaterUniformKey =
  | 'uBody'
  | 'uMurk'
  | 'uRipple'
  | 'uSwell'
  | 'uSurf'
  | 'uRiffle'
  | 'uReflectivity'
  | 'uChop'
  | 'uFlowVis'
  | 'uCapillary'
  | 'uQuay'
  | 'uLaid'
  | 'uNoCut'
  | 'uReveal'

function perWater(fallback: WaterLook): Record<WaterUniformKey, Node> {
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
    uReflectivity: bind(uniform(1), (u, l) => { u.value = l.reflectivity }),
    uChop: bind(uniform(0), (u, l) => { u.value = l.chop }),
    uFlowVis: bind(uniform(0), (u, l) => { u.value = l.flowVis }),
    uCapillary: bind(uniform(0), (u, l) => { u.value = l.capillary }),
    uQuay: bind(uniform(0), (u, _, o) => { u.value = o?.userData.quay ? 1 : 0 }),
    uLaid: bind(uniform(0), (u, _, o) => { u.value = o?.userData.laid ? 1 : 0 }),
    uNoCut: bind(uniform(0), (u, _, o) => { u.value = o?.userData.noLandCut ? 1 : 0 }),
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
  // Depth belongs to the surface even where the colour transmits the bed.
  mat.userData.writeDepthNormal = true
  mat.userData.shared = true
  // A city sheet lies 2 cm over the ground.
  mat.polygonOffset = true
  mat.polygonOffsetFactor = -2
  mat.polygonOffsetUnits = -4
  const e = WATER_ENV, u = perWater(WATER_LOOKS.lake)

  // Vertex displacement: quay drop for city cuts + shoreline-safe 3D Stokes swells for open ocean/sea.
  // Wrapped in a single TSL Fn() with flat .toVar() statements to keep Node.build() stack depth <= 35 on iOS JSC.
  const waterDisplace = Fn(() => {
    const vWorld = (modelWorldMatrix.mul(vec4(positionLocal, 1)) as Node).xyz.toVar()
    const vXZ = vWorld.xz.toVar()
    const inNear = nearShoreShare(vXZ).toVar()
    const quayDrop = u.uQuay.mul(inNear).mul(QUAY_DROP_M).toVar()

    // Ocean swells only on open sea meshes (not irregular station-kit quay/laid polygons) and safely tapered to 0 at shorelines.
    // Polar open sea stays dynamic and wind-swelled at -30°C (only inland lakes/rivers freeze into flat solid ice sheets).
    const isSeaV = smoothstep(0.35, 0.9, u.uSwell).toVar()
    const lakeFreezeV = e.uFrozen.mul(float(1).sub(isSeaV)).toVar()
    const seaWeight = isSeaV.mul(float(1).sub(u.uQuay.max(u.uLaid))).mul(float(1).sub(lakeFreezeV)).toVar()
    const vDist = cameraPosition.sub(vWorld).length().toVar()
    const distFade = smoothstep(760, 140, vDist).toVar()
    const vBed = shoreNear(vXZ).bed.toVar()
    const vCover = shoreNear(vXZ, float(2.2)).cover.toVar()
    const vDepth = vWorld.y.sub(vBed).max(0).toVar()
    const shoreSafe = mix(float(1), smoothstep(0.55, 2.8, vDepth).mul(smoothstep(0.75, 0.99, vCover)), inNear).toVar()
    const windScale = e.uWind.mul(0.55).add(0.75).toVar()
    const pV = worldXZ().toVar()
    const swellV = oceanSwellField(pV, e.uClock, windScale)
    const heave = swellV.height.mul(seaWeight).mul(shoreSafe).mul(distFade).toVar()
    return positionLocal.add(vec3(float(0), heave.sub(quayDrop), float(0)))
  })

  // Compute water colour + opacity inside a single TSL Fn() stack so every intermediate `.toVar()` / `.assign()`
  // lowers into flat sequential statements rather than a deep recursive expression tree (keeps Three.js Node.build()
  // stack depth O(1) and avoids exponential Node.traverse() blowup across REFLECT_STEPS_M on iOS JSC).
  const waterShade = Fn(() => {
    const p = worldXZ().toVar(), here = positionWorld, rawFlow = attribute('aFlow', 'vec2') as Node
    const toEye = cameraPosition.sub(here), dist = toEye.length().toVar(), view = toEye.div(dist.max(0.001)).toVar()

    // Use per-vertex downstream river flow when present, falling back to valley tangent flow on wide river sheets (e.g. Hudson).
    const hasVertFlow = rawFlow.dot(rawFlow).greaterThan(0.0004)
    const flow = hasVertFlow.select(rawFlow, e.uRiverFlow.mul(u.uFlowVis)).toVar()
    const speed = flow.length().toVar()
    const flowDir = flow.div(speed.max(0.001)).toVar()
    const flowPerp = vec2(flowDir.y.negate(), flowDir.x).toVar()

    // Depth & shoreline mask (evaluated early so ocean swells & river bank eddies know shoreline proximity).
    const xz = here.xz.toVar(), isNear = nearShoreShare(xz).toVar()
    const bedRaw = shoreNear(xz)
    const measuredRaw = here.y.sub(bedRaw.bed).toVar()
    const inward = shoreNear(xz, float(2.6)).cover.sub(0.5).mul(2).clamp(0, 1).toVar()
    const nearDepthRaw = shoreDepth(measuredRaw, inward, u.uLaid).toVar()
    const depthRaw = mix(float(3), nearDepthRaw, isNear.mul(float(1).sub(u.uQuay))).toVar()
    const swellShoreMask = mix(float(1), smoothstep(0.35, 2.4, depthRaw), isNear).toVar()

    // Base wave texture layers (advected along river flow when flowing)
    const [scrollA, scrollB, scrollC] = [e.uScroll.x, e.uScroll.y, e.uScroll.z]
    const a = waveLayer(WAVE_LAYERS[0], scrollA, p, flow), b = waveLayer(WAVE_LAYERS[1], scrollB, p, flow), c = waveLayer(WAVE_LAYERS[2], scrollC, p, null)

    // Biome 1 (Lake): Calm glassy cat's-paw lanes + crisp fine cross-breeze capillary ripples (no extra textures).
    const gustRaw = smoothstep(0.24, 0.74, tslFbm3(p.mul(16 / 450).add(vec2(e.uClock.mul(0.018), 0)))).toVar()
    const lakeCalm = mix(float(0.14), float(1.22), smoothstep(0.36, 0.76, gustRaw)).toVar()
    const gust = mix(mix(float(0.55), float(1.3), gustRaw), lakeCalm, u.uCapillary).toVar()
    const capUv1 = vec2(p.x.mul(0.42).add(p.y.mul(0.26)), p.y.mul(0.42).sub(p.x.mul(0.26))).add(vec2(e.uClock.mul(0.08), e.uClock.mul(-0.04))).toVar()
    const capUv2 = vec2(p.x.mul(-0.29).add(p.y.mul(0.45)), p.y.mul(-0.29).sub(p.x.mul(0.45))).add(vec2(e.uClock.mul(-0.06), e.uClock.mul(0.07))).toVar()
    const capS1 = texture(waveTexture(), capUv1.div(9.5)).rg.sub(0.5).mul(2).toVar()
    const capS2 = texture(waveTexture(), capUv2.div(12.5)).rg.sub(0.5).mul(2).toVar()
    const capSlope = capS1.add(capS2).mul(0.036).mul(u.uCapillary).mul(lakeCalm).mul(smoothstep(280, 22, dist)).toVar()

    // Separate solid-frozen inland water (lakes/rivers) from dynamic sub-zero polar sea (Davis Strait / North Atlantic).
    const isSea = smoothstep(0.35, 0.9, u.uSwell).toVar()
    const lakeFreeze = e.uFrozen.mul(float(1).sub(isSea)).toVar()
    const polarSea = e.uFrozen.mul(isSea).toVar()

    // Biome 2 (Sea): Rolling 2nd-order Stokes swells + crisp multi-scale wind-rippled wavelets (never soft plastic blobs!).
    const windScale = e.uWind.mul(0.55).add(0.75).toVar()
    const seaSwell = oceanSwellField(p, e.uClock, windScale)
    const seaNormalGain = u.uSwell.mul(swellShoreMask).mul(float(1).sub(lakeFreeze)).toVar()
    const swellSlope = seaSwell.slope.mul(seaNormalGain).mul(1.48).toVar()
    // High-frequency crisp wind-chop micro-normals for close/mid-range open sea (reuses waveTexture, zero extra textures).
    const seaChopUv1 = vec2(p.x.mul(0.34).add(p.y.mul(0.21)).sub(e.uClock.mul(0.24)), p.y.mul(0.34).sub(p.x.mul(0.21)).add(e.uClock.mul(0.11))).toVar()
    const seaChopUv2 = vec2(p.x.mul(-0.52).add(p.y.mul(0.39)).add(e.uClock.mul(0.19)), p.y.mul(-0.52).sub(p.x.mul(0.39)).sub(e.uClock.mul(0.27))).toVar()
    const seaChopS1 = texture(waveTexture(), seaChopUv1.div(5.6)).rg.sub(0.5).mul(2).toVar()
    const seaChopS2 = texture(waveTexture(), seaChopUv2.div(3.4)).rg.sub(0.5).mul(2).toVar()
    const seaChopFade = smoothstep(320, 16, dist).mul(isSea).mul(float(1).sub(lakeFreeze)).mul(e.uWind.mul(0.55).add(0.55)).toVar()
    const seaChopSlope = seaChopS1.mul(0.082).add(seaChopS2.mul(0.058)).mul(seaChopFade).toVar()

    // Biome 3 (River): Anisotropic elongated current threads advected downstream along flowDir.
    // Reuses waveTexture() stretched ~4.8x along the flow so rivers show continuous sleek current filaments, not polka dots.
    const alongF = p.dot(flowDir).sub(e.uClock.mul(speed.mul(1.3).max(0.85))).toVar()
    const acrossF = p.dot(flowPerp).toVar()
    const flowTexUv1 = vec2(alongF.mul(0.014), acrossF.mul(0.072)).toVar()
    const flowTexUv2 = vec2(alongF.mul(0.024).add(0.31), acrossF.mul(0.115).sub(0.19)).toVar()
    const flowS1 = texture(waveTexture(), flowTexUv1).toVar()
    const flowS2 = texture(waveTexture(), flowTexUv2).toVar()
    const riverThread = flowS1.b.sub(0.5).mul(1.3).add(flowS2.b.sub(0.5).mul(0.9)).toVar()
    const riverFlowGain = u.uFlowVis.mul(smoothstep(0.15, 0.7, speed)).mul(float(1).sub(lakeFreeze)).toVar()
    const rAcrossSlope = flowS1.g.sub(0.5).mul(2).add(flowS2.g.sub(0.5).mul(1.45)).mul(0.088).toVar()
    const rAlongSlope = flowS1.r.sub(0.5).mul(2).mul(0.028).toVar()
    const riverSlope = flowPerp.mul(rAcrossSlope).add(flowDir.mul(rAlongSlope)).mul(riverFlowGain).toVar()

    // Polar open-sea brash-ice & shorefast ice ribbons (crisp wind-aligned fractured slush/pancake edges, zero blurry cloud-blobs).
    const brashUv = vec2(p.x.mul(0.0085).add(p.y.mul(0.0038)), p.y.mul(0.024).sub(p.x.mul(0.011))).toVar()
    const brashBand = tslFbm3(brashUv).toVar()
    const brashGrain = tslRidgedFbm2(p.mul(0.075).add(vec2(brashBand.mul(1.8), brashBand.mul(-1.3)))).toVar()
    const brashFine = tslRidgedFbm2(p.mul(0.24).add(vec2(3.1, -2.7))).toVar()
    const brashSignal = brashBand.mul(0.54).add(brashGrain.mul(0.32)).add(brashFine.mul(0.14)).toVar()
    const brashStreaks = smoothstep(0.67, 0.80, brashSignal).mul(smoothstep(1800, 120, dist)).toVar()
    const shoreIceShelf = float(1).sub(smoothstep(0.52, 0.94, shoreNear(xz, float(3.2)).cover)).mul(isNear).mul(smoothstep(0.36, 0.62, brashGrain.mul(0.65).add(brashFine.mul(0.35)))).toVar()
    const seaIceMask = brashStreaks.mul(0.72).max(shoreIceShelf.mul(0.92)).mul(polarSea).clamp(0, 0.92).toVar()

    // Combine slopes & micro-roughness (keeping lakes sleek/mirror-clean, seas crisp & wind-sculpted, rivers flow-aligned)
    const rms = u.uRipple.mul(e.uWind.mul(1.45).add(0.45)).mul(gust).add(speed.mul(0.012)).mul(float(1).sub(lakeFreeze.mul(0.94))).mul(float(1).sub(seaIceMask.mul(0.78))).toVar()
    // The longer wave survives minification beyond the capillary ripples on a lake.
    const [wa, wb, wc] = [float(0.72), float(0.62), u.uSwell.mul(0.5).max(u.uCapillary.mul(0.42))]
    const baseSlope = a.slope.mul(wa).add(b.slope.mul(wb)).add(c.slope.mul(wc)).mul(rms).mul(mix(float(1), float(0.62), riverFlowGain)).toVar()
    const slope = baseSlope.add(swellSlope.add(seaChopSlope).mul(float(1).sub(seaIceMask.mul(0.84)))).add(capSlope).add(riverSlope).toVar()
    const lostBase = a.lost.mul(wa.mul(wa)).add(b.lost.mul(wb.mul(wb))).add(c.lost.mul(wc.mul(wc))).mul(rms).mul(rms).toVar()
    // Lakes have much lower unresolved sub-pixel roughness so sky & bank reflections stay crisp and glassy.
    const lost = lostBase.mul(mix(float(1), float(0.38), u.uCapillary)).toVar()
    const sigma = lost.sqrt().toVar()
    const raw = vec3(slope.x.negate(), 1, slope.y.negate()).normalize().toVar()
    // Never let a ripple turn its back to the eye.
    const n = raw.add(view.mul(float(0.03).sub(raw.dot(view)).max(0))).normalize().toVar()
    const nv = n.dot(view).clamp(0.001, 1).toVar()
    // Mean Fresnel of a rough sea (Bruneton, Neyret and Holzschuch 2010), boosted cleanly for mirror-calm lakes.
    const fresnelBase = float(0.02).add(pow(float(1).sub(nv), exp(sigma.mul(-2.69)).mul(5)).mul(0.98).div(pow(sigma, 1.5).mul(22.7).add(1))).toVar()
    const fresnel = waterReflectance(fresnelBase, u.uReflectivity).toVar()

    // Refracted depth for bed visibility & beer-lambert absorption
    const bedHere = shoreNear(xz.add(slope.mul(0.55)))
    const measured = here.y.sub(bedHere.bed).toVar()
    const nearDepth = shoreDepth(measured, inward, u.uLaid).toVar()
    const depth = mix(float(3), nearDepth, isNear.mul(float(1).sub(u.uQuay))).toVar()
    const grain = tslFbm3(p.mul(300 / 450)).sub(0.5).toVar()
    const edge = mix(float(1), smoothstep(0.015, 0.11, depth.add(grain.mul(0.09))), isNear).mul(float(1).sub(yardGroundShare().mul(u.uQuay).mul(float(1).sub(isNear)))).toVar()
    const path = depth.div(float(1).sub(float(1).sub(view.y.mul(view.y)).mul(0.5625)).sqrt().max(0.6)).toVar()
    // Mapped tidal sheets cross terrain tiles cut away at the waterline.
    // Their bed is discontinuous, so use the water body for all transmitted
    // light instead of blending with either bare terrain or an empty cut.
    const tidalSheet = u.uLaid.mul(float(1).sub(u.uNoCut)).mul(smoothstep(0.35, 0.9, u.uSwell)).toVar()
    const murkEff = u.uMurk.mul(mix(float(1), float(2.05), polarSea)).toVar()
    const through = exp(path.mul(murkEff).negate()).mul(float(1).sub(tidalSheet)).toVar()

    // Light & biome-specific water body scattering
    const day = e.uDaylight, sunUp = smoothstep(0.02, 0.22, e.uSunDir.y).mul(float(1).sub(e.uOvercast.mul(0.84))).mul(mix(float(0.06), float(1), day)).toVar()
    const skylight = mix(e.uSkyHorizon, e.uSkyZenith, 0.35).mul(mix(float(0.18), float(0.62), day)).toVar()
    const light = skylight.add(e.uSunColor.mul(sunUp).mul(e.uSunDir.y.clamp(0, 1).mul(0.62))).toVar()
    const forward = smoothstep(-0.35, 0.65, view.negate().dot(e.uSunDir)).toVar()
    // Subtle backlit pelagic depth sheen on irregular swells (zero bright cyan polka-dot hotspots).
    const swellBreak = a.height.mul(0.45).add(b.height.mul(0.35)).toVar()
    const crestLift = smoothstep(0.55, 1.55, seaSwell.crest.add(swellBreak)).mul(seaNormalGain).toVar()
    const troughDark = mix(float(1), mix(float(0.82), float(1.09), smoothstep(-0.95, 0.95, seaSwell.crest.add(swellBreak.mul(0.4)))), seaNormalGain.mul(0.85)).toVar()
    const sssCol = mix(vec3(0.014, 0.068, 0.078), vec3(0.016, 0.086, 0.115), polarSea).toVar()
    const sss = sssCol.mul(crestLift).mul(smoothstep(0.05, 0.78, forward)).mul(sunUp).mul(0.28).toVar()
    // River longitudinal current ribbons (subtle mineral emerald/olive sheen variation along flowDir)
    const riverRibbon = mix(float(0.84), float(1.22), smoothstep(-0.55, 0.65, riverThread)).toVar()
    const polarDepthTint = mix(vec3(1, 1, 1), vec3(0.62, 0.78, 0.98), polarSea).toVar()
    const body = u.uBody.mul(polarDepthTint).mul(light).mul(troughDark).mul(mix(float(1), riverRibbon, riverFlowGain.mul(0.82))).add(sss).toVar()

    // Reflections: banks from the shore map, then sky, clouds, horizon glow, and sun disc.
    const r0 = reflect(view.negate(), n).toVar(), r = vec3(r0.x, abs(r0.y).add(sigma.mul(0.55)).max(0.01), r0.z).normalize().toVar()
    const hidden = float(0).toVar(), bankFar = float(0).toVar()
    for (const d of REFLECT_STEPS_M) {
      const q = xz.add(r.xz.mul(d)).toVar()
      const farLand = shoreFar(q, float(1))
      const nearLand = d < 480 ? shoreNear(q, float(Math.min(3, Math.log2(d / 12 + 1)))) : null
      const nearW = nearLand ? nearShoreShare(q) : float(0)
      const landBed = nearLand ? mix(farLand.bed, nearLand.bed, nearW).toVar() : farLand.bed.toVar()
      const landCover = nearLand ? mix(farLand.cover, nearLand.cover, nearW).toVar() : farLand.cover.toVar()
      // Open water (cover -> 1) never acts as a solid terrain bank blocking sky reflections,
      // preventing coarse outer-ring terrain boundaries beneath water from creating sharp splits.
      const isDryBank = float(1).sub(smoothstep(0.35, 0.85, landCover)).toVar()
      const top = landBed.add(smoothstep(0.6, 5, landBed.sub(here.y)).mul(BANK_COVER_M)).toVar(), soft = float(d).mul(sigma.mul(0.35).add(0.032)).add(0.45).toVar()
      const hit = smoothstep(soft.negate(), soft, top.sub(here.y.add(r.y.mul(d)))).mul(isDryBank).toVar()
      bankFar.assign(mix(bankFar, float(1 - Math.exp(-d / 2200)), hit.mul(float(1).sub(hidden))))
      hidden.assign(hidden.max(hit))
    }
    const bank = mix((e.uBank as Node).mul(light).mul(0.92), e.uSkyHorizon.mul(mix(float(0.32), float(0.82), day)), bankFar).toVar()
    const sky = skyToward(r.y).toVar()
    const toSun = r.dot(e.uSunDir).clamp(0, 1).toVar()
    // Cleaner sun-disc & horizon aureole reflection on lakes and golden-hour ocean
    const sunHalo = pow(toSun, 8).mul(0.18).add(pow(toSun, 55).mul(mix(float(0.32), float(0.7), u.uCapillary))).toVar()
    const sunDisc = pow(toSun, 340).mul(mix(float(0.28), float(1.05), u.uCapillary)).toVar()
    sky.assign(sky.add(e.uSunColor.mul(sunHalo.add(sunDisc)).mul(sunUp)))
    const wisp = smoothstep(0.44, 0.78, tslFbm3(vec2(r.x.mul(0.32), r.z.mul(0.62)).div(r.y.add(0.34)).add(vec2(e.uClock.mul(0.008), 0)))).mul(smoothstep(0.03, 0.36, r.y)).mul(day).toVar()
    sky.assign(mix(sky, mix(e.uSkyHorizon, e.uSunColor, 0.48), wisp.mul(mix(float(0.16), float(0.38), u.uCapillary))))
    // Realistic broken aurora ribbon reflection matching elevated sky curtains (sparkling wave-facet shimmer, never flat neon flood!)
    const aurWaveR = sin(r.x.mul(3.1).add(r.z.mul(2.3)).add(e.uClock.mul(0.18))).mul(0.06).toVar()
    const aurDy = r.y.sub(float(0.21).add(aurWaveR)).toVar()
    const aurArc = smoothstep(float(-0.025), float(0.035), aurDy).mul(exp(aurDy.max(0).mul(-9.5))).toVar()
    const aurBreak = smoothstep(float(-0.15), float(0.75), sin(r.x.mul(2.1).add(r.z.mul(1.7)).add(0.4))).toVar()
    const aurRay = sin(r.x.mul(19).add(r.z.mul(15)).add(e.uClock.mul(0.35))).mul(0.35).add(0.65).toVar()
    const aurCol = mix(color('#2cd4a2'), color('#6e62e8'), smoothstep(0.0, 0.17, aurDy)).toVar()
    sky.assign(sky.add(aurCol.mul(aurArc).mul(aurBreak).mul(aurRay).mul(e.uAurora).mul(0.32)))
    // The first reflection probe is 7 m away and can miss a low bank entirely. The same
    // 24 m footprint used by surf estimates how much sky is screened near the waterline.
    const cover = shoreNear(xz, float(4)).cover.toVar()
    const shelter = float(1).sub(smoothstep(0.35, 0.98, cover)).mul(isNear).mul(float(1).sub(u.uQuay.max(u.uChop))).toVar()
    const mirror = mix(sky, bank as Node, hidden.mul(0.94).max(shelter.mul(0.72))).toVar()

    // Sun, moon, and Arctic twilight/aurora facet specular glints across crisp wave normals.
    // Physical Schlick Fresnel + steep-view damping prevents muddy brown-orange GGX tails on deep open sea
    // and soft-knee rolloff prevents harsh white glare spikes along coastal shorelines.
    const minRough = mix(float(0.0014), float(0.0007), u.uCapillary).toVar()
    const rough = lost.mul(1.65).add(mix(minRough, float(0.0065), e.uOvercast)).min(0.16).toVar()
    const half = e.uSunDir.add(view).normalize().toVar()
    const vh = view.dot(half).clamp(0, 1).toVar()
    const specFresnel = float(0.04).add(pow(float(1).sub(vh), 5).mul(0.96)).toVar()
    const steepDamp = mix(float(0.24), float(1.0), pow(float(1).sub(nv), 1.4)).toVar()
    const specTint = mix(e.uSunColor, vec3(0.96, 0.98, 1.0), isSea.mul(0.55)).toVar()
    const specGain = mix(float(0.022), float(0.032), u.uCapillary.max(u.uChop.mul(0.55))).toVar()
    const rawSunSpec = specTint.mul(ggx(n.dot(half).clamp(0, 1), rough)).mul(sunUp).mul(specGain).mul(specFresnel.max(0.14)).mul(steepDamp).mul(float(1).sub(hidden.mul(0.8))).toVar()
    const sunSpec = rawSunSpec.div(rawSunSpec.mul(0.65).add(1.0)).min(1.45).toVar()
    const moonHalf = vec3(-0.402, 0.746, -0.517).add(view).normalize().toVar()
    const moonSpec = color('#b6d6fa').mul(ggx(n.dot(moonHalf).clamp(0, 1), rough.add(0.0025))).mul(float(1).sub(day)).mul(float(1).sub(e.uOvercast.mul(0.7))).mul(0.011).min(1.1).toVar()
    // Subtle directional twilight/aurora shimmer path on cold wave crests
    const aurHalf = vec3(e.uSunDir.x.negate(), float(0.34), e.uSunDir.z.negate()).normalize().add(view).normalize().toVar()
    const aurSpec = mix(color('#9ec8ee'), color('#4be6b8'), e.uAurora.clamp(0, 1)).mul(ggx(n.dot(aurHalf).clamp(0, 1), rough.add(0.006))).mul(float(1).sub(day)).mul(isSea).mul(0.008).min(0.65).toVar()

    // Foam: (1) ocean shoreline surf + wind-streaked ridge whitecaps, (2) lake gentle shoreline lap, (3) river bank/pier current-edge foam.
    const lace = smoothstep(0.22, 1.45, b.height.add(a.height.mul(0.7)).add(grain.mul(2.1))).toVar()
    const along = tslFbm3(p.mul(54 / 450)).toVar(), beat = fract(e.uClock.mul(0.125).add(along.mul(1.7))).toVar()
    const runs = (from: number, to: number, wide: number, phase: Node) => {
      const at = mix(float(from), float(to), phase)
      return smoothstep(wide, 0, abs(depth.sub(at))).mul(smoothstep(0, 0.16, phase)).mul(smoothstep(1, 0.62, phase))
    }
    const lap = smoothstep(0.24, 0.03, depth).mul(sin(e.uClock.mul(0.75).add(along.mul(9))).mul(0.22).add(0.64)).toVar()
    const surfMask = smoothstep(0.995, 0.92, cover).toVar()
    const surf = runs(1.25, 0.06, 0.18, beat).max(runs(1.25, 0.06, 0.13, fract(beat.add(0.5))).mul(0.75)).mul(smoothstep(0.3, 0.58, along)).mul(lace.mul(0.75).add(0.35)).add(lap.mul(lace.mul(0.6).add(0.45))).mul(surfMask).toVar()

    // Subtle wind-streaked ocean whitecap wisps (strongly anisotropic wind lanes + irregular wave chop, zero polka-dot blobs).
    const windStreakUv1 = vec2(p.x.mul(0.018).add(p.y.mul(0.011)).sub(e.uClock.mul(0.045)), p.y.mul(0.095).sub(p.x.mul(0.145))).toVar()
    const windStreakUv2 = vec2(p.x.mul(0.036).add(p.y.mul(0.022)).sub(e.uClock.mul(0.085)).add(0.41), p.y.mul(0.165).sub(p.x.mul(0.245)).sub(0.27)).toVar()
    const windStreak1 = smoothstep(0.52, 0.88, texture(waveTexture(), windStreakUv1).b).toVar()
    const windStreak2 = smoothstep(0.48, 0.86, texture(waveTexture(), windStreakUv2).b).toVar()
    const foamFilaments = windStreak1.mul(windStreak2.mul(0.75).add(0.25)).mul(lace.mul(0.65).add(0.35)).toVar()
    const peakMask = smoothstep(0.72, 1.48, seaSwell.crest.mul(0.65).add(a.height.mul(0.55)).add(b.height.mul(0.42))).mul(seaSwell.ridge.mul(0.35).add(0.65)).toVar()
    const whitecap = peakMask.mul(foamFilaments).mul(u.uChop).mul(swellShoreMask).mul(e.uWind.mul(0.65).add(0.42)).mul(smoothstep(560, 75, dist)).mul(0.44).toVar()

    // River current-edge foam strictly along shallow banks, rocky shallows, and bridge-pier wakes (zero mid-channel polka dots!).
    const shade = bridgeShade().toVar()
    const streakFilament = smoothstep(0.36, 0.84, riverThread).toVar()
    const shallowBank = smoothstep(0.62, 0.05, depth).mul(isNear).toVar()
    const bankFoam = shallowBank.mul(streakFilament.mul(0.7).add(0.3)).mul(0.55).toVar()
    const pierWake = float(1).sub(shade).mul(2.1).clamp(0, 1).mul(streakFilament).mul(0.48).toVar()
    const shallowRapid = smoothstep(0.55, 0.08, depth).mul(isNear).mul(smoothstep(0.42, 0.82, flowS2.b)).mul(smoothstep(0.85, 1.6, speed)).mul(0.45).toVar()
    const riverFoam = bankFoam.add(pierWake).add(shallowRapid).mul(u.uRiffle).mul(riverFlowGain).toVar()

    const shoreFoam = surf.mul(u.uSurf).mul(e.uWind.mul(0.8).add(0.6)).mul(isNear).toVar()
    const foam = shoreFoam.add(whitecap).add(riverFoam).mul(float(1).sub(lakeFreeze)).mul(float(1).sub(seaIceMask.mul(0.75))).mul(smoothstep(540, 90, dist)).clamp(0, 0.84).toVar()

    // Quay-wall ambient occlusion darkening right against vertical canal/harbour walls so city water feels grounded
    const quayEdgeAo = mix(float(1), float(0.62).add(inward.mul(0.38)), u.uQuay.mul(isNear)).toVar()
    body.assign(body.mul(shade).mul(quayEdgeAo))
    const ice = iceColour(p).toVar()
    const veil = float(1).sub(through).toVar(), pass = float(1).sub(fresnel).toVar()
    const water = mirror.mul(fresnel).mul(mix(float(1), quayEdgeAo.mul(0.35).add(0.65), u.uQuay)).add(body.mul(pass).mul(veil)).add(sunSpec.mul(1.1).add(moonSpec).add(aurSpec).mul(shade)).toVar()
    // Where the land stood over the water it is cut away, and nothing lies below.
    const opaque = float(1).sub(pass.mul(through)).max(u.uQuay).max(mix(u.uLaid, bedHere.laid.greaterThan(0.45).and(measured.lessThan(0.05)).select(float(1), float(0)), isNear)).toVar()
    const white = light.mul(0.96).mul(shade).toVar()
    const openSeaCol = mix(water.div(opaque.max(0.02)), white, foam).toVar()
    // Crisp matte polar brash-ice / slush ribbons & shorefast ice edges with subtle glacial cyan rim
    const brashLight = light.add(mix(vec3(0.06, 0.09, 0.14), vec3(0.10, 0.18, 0.20), e.uAurora.clamp(0, 1)).mul(float(1).sub(day))).toVar()
    const brashSnow = mix(color('#6b9bb5'), color('#d6e5f2'), smoothstep(0.42, 0.82, brashFine.mul(0.55).add(brashGrain.mul(0.45)))).mul(brashLight).mul(shade).toVar()
    const colour = mix(openSeaCol, brashSnow, seaIceMask).toVar()
    const frozen = mix(ice, mirror, fresnel.mul(0.55)).add(sunSpec.mul(0.35)).toVar()
    const finalRgb: Node = mix(colour, frozen, lakeFreeze)
    const finalAlpha: Node = mix(opaque.max(foam).max(seaIceMask), float(1), lakeFreeze).mul(edge.max(tidalSheet)).mul(u.uReveal).clamp(0, 1)
    return vec4(finalRgb, finalAlpha)
  })
  const waterOut = waterShade()
  mat.positionNode = waterDisplace()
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

/**
 * Concentrated open-water grid for `FjordWaterPlane`: ~5–12 m vertex spacing near the train/shoreline
 * so 3D ocean swells roll smoothly without floating-point stretch, tapering out to full `halfExtentM` draw distance.
 */
export function openWaterGeometry(halfExtentM = 5400, segments = 88): THREE.BufferGeometry {
  const n = segments + 1
  const coords = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const u = (i / segments) * 2 - 1
    const a = Math.abs(u)
    coords[i] = Math.sign(u) * halfExtentM * (0.045 * a + 0.105 * a * a + 0.85 * Math.pow(a, 3.6))
  }
  const position = new Float32Array(n * n * 3)
  let p = 0
  for (let iz = 0; iz < n; iz++) {
    const z = coords[iz]
    for (let ix = 0; ix < n; ix++) {
      position[p++] = coords[ix]
      position[p++] = 0
      position[p++] = z
    }
  }
  const index = new Uint32Array(segments * segments * 6)
  let k = 0
  for (let iz = 0; iz < segments; iz++) {
    for (let ix = 0; ix < segments; ix++) {
      const a = iz * n + ix
      const b = a + 1
      const c = a + n
      const d = c + 1
      index[k++] = a
      index[k++] = c
      index[k++] = b
      index[k++] = b
      index[k++] = c
      index[k++] = d
    }
  }
  return waterGeometry(position, index)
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
