import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { box, cyl, disc, painted, tube } from './paintedParts'

/**
 * Lineside signal families, one per national rulebook (see docs/research/trackside-by-country.md).
 * Local frame: x = lateral (+x away from the track), y = up from rail head, z = travel direction of the
 * trains the signal governs; lamps face -z, toward the approaching train.
 */
export type SignalFamily = 'ch' | 'de' | 'fr' | 'cn' | 'osjd' | 'jp' | 'us' | 'ca' | 'uk'
export type SignalAspect = 'clear' | 'caution' | 'stop'
/**
 * Live aspect state including country-authentic compound approach indications:
 * - `clear`: green proceed
 * - `approach`: green+amber (CH/DE/CN/OSJD/JP), double-amber (FR/UK), or approach amber (US)
 * - `caution`: single amber expect-stop / braking zone
 * - `stop`: red occupied block / dwelling starter / dead-end terminus buffer protection
 */
export type LiveSignalAspect = 'clear' | 'approach' | 'caution' | 'stop'
export type SignalRole = 'distant' | 'home' | 'starter' | 'block'

export const SIGNAL_FAMILIES: readonly SignalFamily[] = ['ch', 'de', 'fr', 'cn', 'osjd', 'jp', 'us', 'ca', 'uk']

export function signalFamilyForCountry(country: string): SignalFamily {
  if (country === 'USA') return 'us'
  if (country === 'Canada') return 'ca'
  if (country === 'China') return 'cn'
  if (country === 'Russia' || country === 'Kazakhstan' || country === 'Azerbaijan' || country === 'Georgia') return 'osjd'
  if (country === 'Japan') return 'jp'
  if (country.endsWith('UK')) return 'uk'
  if (country === 'France') return 'fr'
  if (country === 'Switzerland') return 'ch'
  return 'de'
}

/** Families whose rulebook places a separate distant (pre-) signal before the home signal. */
export function familyHasDistantSignal(family: SignalFamily): boolean {
  return family === 'ch' || family === 'de' || family === 'fr' || family === 'cn' || family === 'osjd'
}

/**
 * Base railway signal lamp chromaticities (linear RGB; luminance gain & dusk/night Fresnel core
 * are applied via TSL uniforms in `TracksideSignals.ts` for crisp day contrast and warm dusk/night glow).
 */
export const LAMP_COLORS: Record<SignalAspect, THREE.Color> = {
  clear: new THREE.Color('#34d399'),
  caution: new THREE.Color('#f59e0b'),
  stop: new THREE.Color('#ef4444')
}

export interface LampLitSpec {
  readonly slot: number
  readonly color: SignalAspect
}

interface LampSlot {
  x: number
  y: number
  z: number
}

export interface SignalStyle {
  family: SignalFamily
  geometry: THREE.BufferGeometry
  lampRadius: number
  /** Primary lamp slot per 3-aspect code; a slot index into `slots`. */
  aspectSlot: Record<SignalAspect, number>
  /** Full 1- or 2-lamp indication per live aspect according to the national rulebook. */
  aspectLamps: Record<LiveSignalAspect, readonly LampLitSpec[]>
  slots: LampSlot[]
}

const C_MAST_GREY = new THREE.Color('#7d8084')
const C_CONCRETE = new THREE.Color('#a29f98')
const C_BLACK = new THREE.Color('#121314')
const C_WHITE = new THREE.Color('#e9e7e1')
const C_RED = new THREE.Color('#b8241c')
const C_LENS = new THREE.Color('#1c1d1f')
const C_GALV = new THREE.Color('#9aa0a3')
const C_ALUMINIUM = new THREE.Color('#b4b9bb')
const C_CASE = new THREE.Color('#a3a8a8')
const C_CABINET_DOOR = new THREE.Color('#b0b4b3')

/** Cowl over a lamp: a tube that is open below and longer at its top than at its sides. */
function hood(r: number, x: number, y: number, z: number, c: THREE.Color): THREE.BufferGeometry {
  const depth = r * 2.9, arc = Math.PI * 1.36
  const shell = (radius: number, inside: boolean) => {
    const g = new THREE.CylinderGeometry(radius, radius, depth, 14, 1, true, -arc / 2, arc).rotateX(-Math.PI / 2).translate(0, 0, -depth / 2)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) if (p.getZ(i) < -depth / 2) p.setZ(i, -depth * (0.55 + 0.45 * Math.max(0, p.getY(i) / radius)))
    if (inside) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const k = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, k) } }
    g.computeVertexNormals()
    return painted(g.translate(x, y, z), c)
  }
  const parts = [shell(r, false), shell(r * 0.97, true)], out = mergeGeometries(parts, false)
  for (const part of parts) part.dispose()
  return out
}

function ladder(x: number, z: number, h: number): THREE.BufferGeometry[] {
  const parts = [box(0.03, h, 0.03, x - 0.17, h * 0.5, z, C_GALV), box(0.03, h, 0.03, x + 0.17, h * 0.5, z, C_GALV)]
  for (let y = 0.4; y < h; y += 0.3) parts.push(tube([x - 0.17, y, z], [x + 0.17, y, z], 0.011, C_GALV, 5))
  for (let y = 0.9; y < h; y += 1.4) for (const side of [-0.17, 0.17]) parts.push(box(0.02, 0.02, z, x + side, y, z / 2, C_GALV))
  return parts
}

/** Grating behind the head for the lamp fitter, with a guard rail. */
function platform(y: number): THREE.BufferGeometry[] {
  const parts = [box(0.86, 0.04, 0.55, 0, y, 0.42, C_GALV)]
  for (const x of [-0.42, 0.42]) {
    for (const z of [0.18, 0.68]) parts.push(tube([x, y, z], [x, y + 1, z], 0.016, C_GALV, 5))
    for (const h of [0.5, 1]) parts.push(tube([x, y + h, 0.18], [x, y + h, 0.68], 0.014, C_GALV, 5))
    parts.push(tube([x * 0.9, y - 0.02, 0.66], [0, y - 0.55, 0.08], 0.016, C_GALV, 5))
  }
  return parts
}

const FOOT_IN_GROUND_M = 0.4
const CASE_Z = 1.25

/** Footing, base plate, and the relay case that stands behind the signal, along the track. */
function mastFoundationAndRelayBox(headY: number): THREE.BufferGeometry[] {
  const parts = [
    box(0.5, 0.18 + FOOT_IN_GROUND_M, 0.5, 0, (0.18 - FOOT_IN_GROUND_M) / 2, 0, C_CONCRETE),
    box(0.32, 0.03, 0.32, 0, 0.195, 0, C_GALV),
    box(0.2, 0.3, 0.14, 0, 0.95, 0.16, C_GALV),
    box(0.26, 0.07, 0.14, 0, headY, 0.09, C_MAST_GREY),
    box(0.54, 0.12 + FOOT_IN_GROUND_M, 0.94, 0.08, (0.12 - FOOT_IN_GROUND_M) / 2, CASE_Z, C_CONCRETE),
    box(0.44, 1.12, 0.84, 0.08, 0.68, CASE_Z, C_CASE),
    box(0.54, 0.05, 0.94, 0.08, 1.265, CASE_Z, C_GALV),
    tube([0, 0.82, 0.16], [0, 0.05, 0.3], 0.022, C_MAST_GREY, 6)
  ]
  for (const x of [-0.148, 0.308]) for (const z of [-0.2, 0.2]) {
    parts.push(box(0.012, 0.98, 0.38, x, 0.68, CASE_Z + z, C_CABINET_DOOR), box(0.03, 0.12, 0.025, x, 0.7, CASE_Z + z * 0.25, C_BLACK))
  }
  for (const [x, z] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) parts.push(cyl(0.016, 0.016, 0.06, x, 0.2, z, C_MAST_GREY, 6))
  return parts
}

function lampColumn(x: number, y0: number, pitch: number, n: number, zFace: number): LampSlot[] {
  const out: LampSlot[] = []
  for (let i = 0; i < n; i++) out.push({ x, y: y0 - i * pitch, z: zFace })
  return out
}

function build(family: SignalFamily): SignalStyle {
  const parts: THREE.BufferGeometry[] = []
  let slots: LampSlot[]
  let lampRadius = 0.075
  let aspectSlot: Record<SignalAspect, number>
  let aspectLamps: Record<LiveSignalAspect, readonly LampLitSpec[]>
  const lensAndHoods = (r: number, hooded: boolean) => {
    for (const s of slots) {
      parts.push(disc(r * 1.08, 0.02, s.x, s.y, s.z + 0.012, C_LENS))
      if (hooded) parts.push(hood(r * 1.38, s.x, s.y, s.z, C_BLACK))
    }
  }

  switch (family) {
    case 'ch': {
      // SBB type N: black screen with a white rim on a grey steel mast; signal number plate below.
      parts.push(cyl(0.085, 0.1, 4.1, 0, 0, 0, C_MAST_GREY))
      parts.push(box(0.74, 1.38, 0.06, 0, 4.75, 0.02, C_WHITE))
      parts.push(box(0.66, 1.3, 0.1, 0, 4.75, 0.0, C_BLACK))
      parts.push(box(0.36, 0.22, 0.04, 0, 3.75, -0.05, C_WHITE))
      parts.push(box(0.3, 0.06, 0.02, 0, 3.75, -0.075, C_BLACK))
      slots = [{ x: -0.16, y: 5.15, z: -0.06 }, { x: 0.16, y: 5.15, z: -0.06 }, { x: 0, y: 4.75, z: -0.06 }, { x: 0, y: 4.35, z: -0.06 }]
      aspectSlot = { clear: 2, caution: 0, stop: 1 }
      aspectLamps = {
        clear: [{ slot: 2, color: 'clear' }],
        approach: [{ slot: 2, color: 'clear' }, { slot: 0, color: 'caution' }],
        caution: [{ slot: 0, color: 'caution' }],
        stop: [{ slot: 1, color: 'stop' }]
      }
      lensAndHoods(0.085, true)
      parts.push(...ladder(0.0, 0.22, 4.1), ...platform(3.9), ...mastFoundationAndRelayBox(4.75))
      break
    }
    case 'de': {
      // DB Ks / ÖBB light signal: black screen, white border, mast plate white-red-white (main signal).
      parts.push(cyl(0.08, 0.1, 5.1, 0, 0, 0, C_MAST_GREY))
      parts.push(box(0.6, 1.16, 0.06, 0, 4.55, 0.02, C_WHITE))
      parts.push(box(0.54, 1.1, 0.1, 0, 4.55, 0.0, C_BLACK))
      for (let i = 0; i < 5; i++) parts.push(box(0.2, 0.12, 0.03, 0, 2.6 + i * 0.12, -0.11, i % 2 === 0 ? C_WHITE : C_RED))
      slots = [{ x: -0.12, y: 4.9, z: -0.06 }, { x: 0.12, y: 4.6, z: -0.06 }, { x: -0.12, y: 4.3, z: -0.06 }]
      aspectSlot = { clear: 0, caution: 1, stop: 2 }
      aspectLamps = {
        clear: [{ slot: 0, color: 'clear' }],
        approach: [{ slot: 0, color: 'clear' }, { slot: 1, color: 'caution' }],
        caution: [{ slot: 1, color: 'caution' }],
        stop: [{ slot: 2, color: 'stop' }]
      }
      lensAndHoods(0.08, true)
      parts.push(...ladder(0.0, 0.22, 4.0), ...platform(3.8), ...mastFoundationAndRelayBox(4.55))
      break
    }
    case 'fr': {
      // SNCF cible: tall black panel with a white rim, five lamp positions, white ID plate (plaque) on the mast.
      parts.push(cyl(0.09, 0.11, 3.4, 0, 0, 0, C_MAST_GREY))
      parts.push(box(0.56, 2.0, 0.06, 0, 4.3, 0.02, C_WHITE))
      parts.push(box(0.5, 1.94, 0.1, 0, 4.3, 0.0, C_BLACK))
      parts.push(box(0.32, 0.4, 0.03, 0, 2.7, -0.11, C_WHITE))
      slots = lampColumn(0, 5.05, 0.36, 5, -0.06)
      aspectSlot = { clear: 3, caution: 1, stop: 2 }
      aspectLamps = {
        clear: [{ slot: 3, color: 'clear' }],
        approach: [{ slot: 1, color: 'caution' }, { slot: 4, color: 'caution' }],
        caution: [{ slot: 1, color: 'caution' }],
        stop: [{ slot: 2, color: 'stop' }]
      }
      lensAndHoods(0.08, true)
      parts.push(...ladder(0.0, 0.22, 3.4), ...mastFoundationAndRelayBox(4.3))
      break
    }
    case 'cn': {
      // China Railway colour-light: tapered concrete mast, black round-topped head, three vertical lamps.
      parts.push(cyl(0.1, 0.16, 5.6, 0, 0, 0, C_CONCRETE))
      parts.push(box(0.42, 1.0, 0.18, 0, 4.85, 0.0, C_BLACK))
      parts.push(painted(new THREE.CylinderGeometry(0.21, 0.21, 0.18, 14, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2).translate(0, 5.35, 0), C_BLACK))
      parts.push(box(0.9, 0.06, 0.5, 0, 4.25, 0.15, C_GALV))
      slots = lampColumn(0, 5.25, 0.36, 3, -0.1)
      aspectSlot = { clear: 2, caution: 0, stop: 1 }
      aspectLamps = {
        clear: [{ slot: 2, color: 'clear' }],
        approach: [{ slot: 2, color: 'clear' }, { slot: 0, color: 'caution' }],
        caution: [{ slot: 0, color: 'caution' }],
        stop: [{ slot: 1, color: 'stop' }]
      }
      lensAndHoods(0.085, true)
      parts.push(...ladder(0.0, 0.26, 4.2), ...mastFoundationAndRelayBox(4.85))
      break
    }
    case 'osjd': {
      // RZD / KTZ colour-light: striped concrete mast, black round-topped head with a white rim.
      parts.push(cyl(0.1, 0.15, 5.4, 0, 0, 0, C_CONCRETE))
      for (let i = 0; i < 4; i++) parts.push(cyl(0.122, 0.124, 0.22, 0, 1.6 + i * 0.44, 0, C_BLACK))
      parts.push(box(0.5, 1.12, 0.1, 0, 4.7, 0.03, C_WHITE))
      parts.push(box(0.44, 1.06, 0.16, 0, 4.7, 0.0, C_BLACK))
      slots = lampColumn(0, 5.05, 0.34, 3, -0.09)
      aspectSlot = { clear: 0, caution: 1, stop: 2 }
      aspectLamps = {
        clear: [{ slot: 0, color: 'clear' }],
        approach: [{ slot: 0, color: 'clear' }, { slot: 1, color: 'caution' }],
        caution: [{ slot: 1, color: 'caution' }],
        stop: [{ slot: 2, color: 'stop' }]
      }
      lensAndHoods(0.08, true)
      parts.push(...ladder(0.0, 0.26, 4.0), ...mastFoundationAndRelayBox(4.7))
      break
    }
    case 'jp': {
      // JR colour-light: round-cornered black backplate, four lamps (Y G R Y), white-black mast band.
      parts.push(cyl(0.09, 0.12, 3.75, 0, 0, 0, C_CONCRETE))
      parts.push(box(0.5, 1.6, 0.08, 0, 4.55, 0.0, C_BLACK))
      parts.push(disc(0.25, 0.08, 0, 5.35, 0.0, C_BLACK))
      parts.push(disc(0.25, 0.08, 0, 3.75, 0.0, C_BLACK))
      for (let i = 0; i < 4; i++) parts.push(cyl(0.123, 0.123, 0.18, 0, 2.2 + i * 0.36, 0, i % 2 === 0 ? C_WHITE : C_BLACK))
      slots = lampColumn(0, 5.2, 0.36, 4, -0.06)
      aspectSlot = { clear: 1, caution: 0, stop: 2 }
      aspectLamps = {
        clear: [{ slot: 1, color: 'clear' }],
        approach: [{ slot: 1, color: 'clear' }, { slot: 0, color: 'caution' }],
        caution: [{ slot: 0, color: 'caution' }],
        stop: [{ slot: 2, color: 'stop' }]
      }
      lensAndHoods(0.085, true)
      parts.push(...mastFoundationAndRelayBox(4.55))
      break
    }
    case 'us':
    case 'ca': {
      // North American colour-light signal: aluminium mast, black backplate with round ends, green over yellow over red.
      parts.push(cyl(0.085, 0.1, 5.5, 0, 0.18, 0, C_ALUMINIUM), cyl(0.03, 0.09, 0.12, 0, 5.68, 0, C_ALUMINIUM))
      const mid = 4.85, pitch = 0.36, half = 0.33
      parts.push(box(2 * half, 2 * pitch, 0.03, 0, mid, -0.14, C_BLACK))
      for (const end of [-1, 1]) parts.push(disc(half, 0.03, 0, mid + end * pitch, -0.14, C_BLACK, 24))
      parts.push(box(0.36, 3 * pitch, 0.2, 0, mid, -0.03, C_BLACK))
      parts.push(...platform(3.75), box(0.5, 0.26, 0.02, 0, 3.1, -0.12, C_WHITE), box(0.36, 0.09, 0.02, 0, 3.1, -0.125, C_BLACK))
      slots = lampColumn(0, mid + pitch, pitch, 3, -0.17)
      lampRadius = 0.1
      aspectSlot = { clear: 0, caution: 1, stop: 2 }
      aspectLamps = {
        clear: [{ slot: 0, color: 'clear' }],
        approach: [{ slot: 1, color: 'caution' }],
        caution: [{ slot: 1, color: 'caution' }],
        stop: [{ slot: 2, color: 'stop' }]
      }
      lensAndHoods(0.1, true)
      parts.push(...ladder(0, 0.3, 4.7), ...mastFoundationAndRelayBox(mid))
      break
    }
    case 'uk': {
      // Network Rail four-aspect LED head on a white-rimmed black backplate; signal ID plate below.
      parts.push(cyl(0.08, 0.1, 4.5, 0, 0, 0, C_MAST_GREY))
      parts.push(box(0.62, 1.5, 0.04, 0, 4.0, 0.06, C_WHITE))
      parts.push(box(0.56, 1.44, 0.05, 0, 4.0, 0.04, C_BLACK))
      parts.push(box(0.34, 1.26, 0.2, 0, 4.0, -0.06, C_BLACK))
      parts.push(box(0.3, 0.16, 0.03, 0, 3.0, -0.11, C_WHITE))
      slots = lampColumn(0, 4.5, 0.32, 4, -0.17)
      aspectSlot = { clear: 1, caution: 2, stop: 3 }
      aspectLamps = {
        clear: [{ slot: 1, color: 'clear' }],
        approach: [{ slot: 0, color: 'caution' }, { slot: 2, color: 'caution' }],
        caution: [{ slot: 2, color: 'caution' }],
        stop: [{ slot: 3, color: 'stop' }]
      }
      lensAndHoods(0.075, true)
      parts.push(...ladder(0.0, 0.22, 3.4), ...mastFoundationAndRelayBox(4.0))
      break
    }
  }

  const geometry = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  geometry.computeBoundingSphere()
  return { family, geometry, lampRadius, aspectSlot, aspectLamps, slots }
}

const cache = new Map<SignalFamily, SignalStyle>()

export function getSignalStyle(family: SignalFamily): SignalStyle {
  let s = cache.get(family)
  if (!s) {
    s = build(family)
    cache.set(family, s)
  }
  return s
}
