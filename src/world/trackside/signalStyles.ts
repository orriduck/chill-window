import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Lineside signal families, one per national rulebook (see docs/research/trackside-by-country.md).
 * Local frame: x = lateral (+x away from the track), y = up from rail head, z = travel direction of the
 * trains the signal governs; lamps face -z, toward the approaching train.
 */
export type SignalFamily = 'ch' | 'de' | 'fr' | 'cn' | 'osjd' | 'jp' | 'us' | 'uk'
export type SignalAspect = 'clear' | 'caution' | 'stop'
export type SignalRole = 'distant' | 'home' | 'starter' | 'block'

export const SIGNAL_FAMILIES: readonly SignalFamily[] = ['ch', 'de', 'fr', 'cn', 'osjd', 'jp', 'us', 'uk']

export function signalFamilyForCountry(country: string): SignalFamily {
  if (country === 'USA' || country === 'Canada') return 'us'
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

export const LAMP_COLORS: Record<SignalAspect, THREE.Color> = {
  clear: new THREE.Color(0.12, 1.0, 0.42).multiplyScalar(2.4),
  caution: new THREE.Color(1.0, 0.62, 0.08).multiplyScalar(2.4),
  stop: new THREE.Color(1.0, 0.08, 0.05).multiplyScalar(2.4)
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
  /** Lamp slot shown per aspect; a slot index into `slots`. */
  aspectSlot: Record<SignalAspect, number>
  slots: LampSlot[]
}

const C_MAST_GREY = new THREE.Color('#7d8084')
const C_CONCRETE = new THREE.Color('#a29f98')
const C_BLACK = new THREE.Color('#121314')
const C_WHITE = new THREE.Color('#e9e7e1')
const C_RED = new THREE.Color('#b8241c')
const C_LENS = new THREE.Color('#1c1d1f')
const C_GALV = new THREE.Color('#9aa0a3')

function painted(geom: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry {
  const g = geom.index ? geom.toNonIndexed() : geom
  const n = g.getAttribute('position').count
  const arr = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r
    arr[i * 3 + 1] = c.g
    arr[i * 3 + 2] = c.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  if (g.getAttribute('uv')) g.deleteAttribute('uv')
  return g
}

function box(w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.Color): THREE.BufferGeometry {
  return painted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c)
}

function cyl(rTop: number, rBot: number, h: number, x: number, y: number, z: number, c: THREE.Color, seg = 10): THREE.BufferGeometry {
  return painted(new THREE.CylinderGeometry(rTop, rBot, h, seg).translate(x, y + h * 0.5, z), c)
}

/** Disc facing -z (toward the approaching train). */
function disc(r: number, depth: number, x: number, y: number, z: number, c: THREE.Color, seg = 16): THREE.BufferGeometry {
  return painted(new THREE.CylinderGeometry(r, r, depth, seg).rotateX(Math.PI / 2).translate(x, y, z), c)
}

/** Sun hood over a lamp: a half tube projecting toward the train. */
function hood(r: number, x: number, y: number, z: number, c: THREE.Color): THREE.BufferGeometry {
  return painted(new THREE.CylinderGeometry(r, r, 0.16, 10, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(x, y, z - 0.08), c)
}

function ladder(x: number, z: number, h: number): THREE.BufferGeometry[] {
  const parts = [box(0.03, h, 0.03, x - 0.17, h * 0.5, z, C_GALV), box(0.03, h, 0.03, x + 0.17, h * 0.5, z, C_GALV)]
  for (let y = 0.4; y < h; y += 0.35) parts.push(box(0.34, 0.025, 0.025, x, y, z, C_GALV))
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
  const lensAndHoods = (r: number, hooded: boolean) => {
    for (const s of slots) {
      parts.push(disc(r * 1.05, 0.02, s.x, s.y, s.z + 0.012, C_LENS))
      if (hooded) parts.push(hood(r * 1.35, s.x, s.y, s.z, C_BLACK))
    }
  }

  switch (family) {
    case 'ch': {
      // SBB type N: black screen with a white rim on a grey steel mast; signal number plate below.
      parts.push(cyl(0.085, 0.1, 5.3, 0, 0, 0, C_MAST_GREY))
      parts.push(box(0.74, 1.38, 0.06, 0, 4.75, 0.02, C_WHITE))
      parts.push(box(0.66, 1.3, 0.1, 0, 4.75, 0.0, C_BLACK))
      parts.push(box(0.36, 0.22, 0.04, 0, 3.75, -0.05, C_WHITE))
      slots = [{ x: -0.16, y: 5.15, z: -0.06 }, { x: 0.16, y: 5.15, z: -0.06 }, { x: 0, y: 4.75, z: -0.06 }, { x: 0, y: 4.35, z: -0.06 }]
      aspectSlot = { clear: 2, caution: 0, stop: 1 }
      lensAndHoods(0.085, true)
      parts.push(...ladder(0.0, 0.22, 4.1))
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
      lensAndHoods(0.08, true)
      parts.push(...ladder(0.0, 0.22, 4.0))
      break
    }
    case 'fr': {
      // SNCF cible: tall black panel with a white rim, five lamp positions, white ID plate (plaque) on the mast.
      parts.push(cyl(0.09, 0.11, 4.6, 0, 0, 0, C_MAST_GREY))
      parts.push(box(0.56, 2.0, 0.06, 0, 4.3, 0.02, C_WHITE))
      parts.push(box(0.5, 1.94, 0.1, 0, 4.3, 0.0, C_BLACK))
      parts.push(box(0.32, 0.4, 0.03, 0, 2.7, -0.11, C_WHITE))
      slots = lampColumn(0, 5.05, 0.36, 5, -0.06)
      aspectSlot = { clear: 3, caution: 1, stop: 2 }
      lensAndHoods(0.08, true)
      parts.push(...ladder(0.0, 0.22, 3.4))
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
      lensAndHoods(0.085, true)
      parts.push(...ladder(0.0, 0.26, 4.2))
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
      lensAndHoods(0.08, true)
      parts.push(...ladder(0.0, 0.26, 4.0))
      break
    }
    case 'jp': {
      // JR colour-light: round-cornered black backplate, four lamps (Y G R Y), white-black mast band.
      parts.push(cyl(0.09, 0.12, 5.4, 0, 0, 0, C_CONCRETE))
      parts.push(box(0.5, 1.6, 0.08, 0, 4.55, 0.0, C_BLACK))
      parts.push(disc(0.25, 0.08, 0, 5.35, 0.0, C_BLACK))
      parts.push(disc(0.25, 0.08, 0, 3.75, 0.0, C_BLACK))
      for (let i = 0; i < 4; i++) parts.push(cyl(0.123, 0.123, 0.18, 0, 2.2 + i * 0.36, 0, i % 2 === 0 ? C_WHITE : C_BLACK))
      slots = lampColumn(0, 5.2, 0.36, 4, -0.06)
      aspectSlot = { clear: 1, caution: 0, stop: 2 }
      lensAndHoods(0.085, true)
      break
    }
    case 'us': {
      // North American searchlight: round black target with one lens, ladder and platform on the mast.
      parts.push(cyl(0.1, 0.12, 5.0, 0, 0, 0, C_GALV))
      parts.push(disc(0.46, 0.05, 0, 4.95, 0.0, C_BLACK, 24))
      parts.push(painted(new THREE.CylinderGeometry(0.17, 0.17, 0.34, 12).rotateX(Math.PI / 2).translate(0, 4.95, 0.2), C_BLACK))
      parts.push(box(0.9, 0.05, 0.6, 0, 4.25, 0.1, C_GALV))
      parts.push(box(0.36, 0.2, 0.03, 0, 3.1, -0.12, C_WHITE))
      slots = [{ x: 0, y: 4.95, z: -0.03 }]
      lampRadius = 0.11
      aspectSlot = { clear: 0, caution: 0, stop: 0 }
      lensAndHoods(0.11, true)
      parts.push(...ladder(0.0, 0.25, 4.2))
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
      lensAndHoods(0.075, true)
      parts.push(...ladder(0.0, 0.22, 3.4))
      break
    }
  }

  const geometry = mergeGeometries(parts, false)
  for (const p of parts) p.dispose()
  geometry.computeBoundingSphere()
  return { family, geometry, lampRadius, aspectSlot, slots }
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
