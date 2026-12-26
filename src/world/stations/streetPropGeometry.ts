import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Realistic muted North American & global fleet body paint colours (no neon primaries). */
export const STREET_CAR_COLOURS: readonly number[] = [
  0xe6e7e4, // pearl white
  0x1d1f23, // obsidian black
  0x8d9297, // silver metallic
  0x52575e, // charcoal grey
  0x263954, // dark navy
  0x6d1f22, // muted burgundy
  0xbec2c6, // light silver
  0x2c4537, // deep forest green
  0x383a3f, // slate graphite
  0xafa89a, // warm champagne / taupe
  0x344a62, // steel blue
  0xd5d7d8  // cool white
]

export const TRUCK_CAB_COLOURS: readonly number[] = [
  0xe4e5e2, 0xd8dad8, 0x2f435c, 0x565c62, 0x722828, 0x2c3c34, 0xc9c6bc
]

export const ROOFTOP_HVAC_COLOURS: readonly number[] = [
  0xb9bec2, 0xa8aeb2, 0xc3c5c2, 0x999fa4, 0xb0b4b6
]

export const ROOFTOP_PENTHOUSE_COLOURS: readonly number[] = [
  0x9e9a92, 0x8d8880, 0xa89f92, 0x7e7c78, 0x927c6c, 0x87898c
]

export const ROOFTOP_WATER_TOWER_COLOURS: readonly number[] = [
  0xb69572, 0xa68362, 0x9b7c5e, 0xc0a07c, 0x8f7154
]

export type StreetPropKind = 'lamps' | 'cars' | 'suvs' | 'trucks' | 'bollards' | 'signals' | 'signalMasts'

export function streetPropColourHex(kind: StreetPropKind, index: number): number {
  if (kind === 'lamps') return 0x3c4044
  if (kind === 'bollards') return 0x50545a
  if (kind === 'signals' || kind === 'signalMasts') return 0xffffff
  const h = Math.abs(Math.sin(index * 12.9898 + 4.1414) * 43758.5453)
  if (kind === 'trucks') return TRUCK_CAB_COLOURS[Math.floor(h % TRUCK_CAB_COLOURS.length)]
  return STREET_CAR_COLOURS[Math.floor(h % STREET_CAR_COLOURS.length)]
}

/** Local frame of every prop: +z along the street, +x toward the street centre, y up from the kerb. */
function part(geo: THREE.BufferGeometry, x: number, y: number, z: number): THREE.BufferGeometry {
  geo.translate(x, y, z)
  return geo
}

/** Tag every vertex of a geometry with a constant RGB colour so parts share one instanced draw call. */
function tintGeo(geo: THREE.BufferGeometry, r: number, g: number, b: number): THREE.BufferGeometry {
  const src = geo.index ? geo.toNonIndexed() : geo
  if (src.hasAttribute('uv')) src.deleteAttribute('uv')
  const n = src.getAttribute('position').count
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    col[i * 3] = r
    col[i * 3 + 1] = g
    col[i * 3 + 2] = b
  }
  src.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return src
}

export interface StreetPropGeometries {
  lamp: THREE.BufferGeometry
  car: THREE.BufferGeometry
  suv: THREE.BufferGeometry
  truck: THREE.BufferGeometry
  bollard: THREE.BufferGeometry
  signal: THREE.BufferGeometry
  signalMast: THREE.BufferGeometry
}

export interface RooftopPropGeometries {
  hvac: THREE.BufferGeometry
  penthouse: THREE.BufferGeometry
  waterTower: THREE.BufferGeometry
}

export function createStreetPropGeometries(): StreetPropGeometries {
  const lamp = mergeGeometries([
    part(new THREE.BoxGeometry(0.14, 6.6, 0.14), 0, 3.3, 0),
    part(new THREE.BoxGeometry(1.5, 0.08, 0.08), 0.72, 6.55, 0),
    part(new THREE.BoxGeometry(0.55, 0.14, 0.28), 1.35, 6.48, 0)
  ])!
  const car = createCarGeometry()
  const suv = createSuvGeometry()
  const truck = createBoxTruckGeometry()
  const bollard = part(new THREE.BoxGeometry(0.18, 0.95, 0.18), 0, 0.47, 0)
  // Signal housing uses dark slate vertex colour; red/amber/green lens pads carry pure marker hues for TSL phase cycling.
  const housing = (w: number, h: number, d: number, x: number, y: number, z: number) =>
    tintGeo(part(new THREE.BoxGeometry(w, h, d), x, y, z), 0.16, 0.17, 0.18)
  const lensTriplet = (x: number, y: number, z: number) => [
    tintGeo(part(new THREE.BoxGeometry(0.22, 0.22, 0.06), x, y + 0.28, z), 0.98, 0.12, 0.08),
    tintGeo(part(new THREE.BoxGeometry(0.22, 0.22, 0.06), x, y, z), 0.98, 0.76, 0.08),
    tintGeo(part(new THREE.BoxGeometry(0.22, 0.22, 0.06), x, y - 0.28, z), 0.10, 0.92, 0.34)
  ]
  const signal = mergeGeometries([
    housing(0.12, 3.75, 0.12, 0, 1.525, 0),
    housing(0.26, 0.30, 0.26, 0, -0.05, 0),
    housing(0.36, 0.98, 0.26, 0, 3.05, 0.14),
    housing(0.28, 0.30, 0.18, 0, 1.3, 0.12),
    ...lensTriplet(0, 3.05, 0.28)
  ])!
  // Mast-arm signals stand on the right kerb facing oncoming traffic (+z -> -T), so the arm extends along -x over the roadway.
  const signalMast = mergeGeometries([
    housing(0.24, 6.15, 0.24, 0, 2.725, 0),
    housing(0.42, 0.36, 0.42, 0, -0.05, 0),
    housing(4.6, 0.18, 0.18, -2.3, 5.55, 0),
    housing(0.30, 0.34, 0.20, 0, 1.4, 0.16),
    housing(0.42, 1.06, 0.30, -2.6, 5.15, 0.06),
    housing(0.42, 1.06, 0.30, -4.3, 5.15, 0.06),
    ...lensTriplet(-2.6, 5.15, 0.22),
    ...lensTriplet(-4.3, 5.15, 0.22)
  ])!
  for (const g of [lamp, car, suv, truck, bollard, signal, signalMast]) {
    if (g.hasAttribute('uv')) g.deleteAttribute('uv')
    g.computeBoundingSphere()
  }
  return { lamp, car, suv, truck, bollard, signal, signalMast }
}

/**
 * Semantic vertex colour markers decoded by the vehicle material in StationSurroundings:
 * - BODY: (1, 1, 1) multiplied by instanceColor (automotive clearcoat paint)
 * - CARGO: (0.88, 0.89, 0.90) light commercial box-truck body (only lightly tinted)
 * - GLASS: (0.09, 0.12, 0.17) dark blue-tinted reflective greenhouse
 * - TRIM: (0.14, 0.14, 0.15) bumpers, grille, wheel-well housings, roof rails
 * - TYRE: (0.055, 0.055, 0.06) matte rubber tyres
 * - ALLOY: (0.58, 0.60, 0.63) metallic wheel hubcaps
 * - TAILLIGHT: (1.0, 0.06, 0.03) rear crimson taillight bars (emissive at dusk/night)
 * - HEADLIGHT: (1.0, 0.94, 0.68) front warm headlights (emissive on subset at dusk/night)
 */
type Rgb = readonly [number, number, number]
const BODY: Rgb = [1, 1, 1]
const CARGO: Rgb = [0.88, 0.89, 0.90]
const GLASS: Rgb = [0.09, 0.12, 0.17]
const TRIM: Rgb = [0.14, 0.14, 0.15]
const TYRE: Rgb = [0.055, 0.055, 0.06]
const ALLOY: Rgb = [0.58, 0.60, 0.63]
const TAILLIGHT: Rgb = [1.0, 0.06, 0.03]
const HEADLIGHT: Rgb = [1.0, 0.94, 0.68]

/** Faces of a convex side profile [z, y] extruded across x in [-w/2, w/2], outward winding, RGB colour per face kind. */
function prismRgb(
  profile: [number, number][],
  w: number,
  side: Rgb,
  caps: Rgb,
  faceAt: (i: number) => Rgb | null
): THREE.BufferGeometry {
  const pos: number[] = []
  const col: number[] = []
  const cz = profile.reduce((a, p) => a + p[0], 0) / profile.length
  const cy = profile.reduce((a, p) => a + p[1], 0) / profile.length
  const tri = (a: number[], b: number[], c: number[], rgb: Rgb) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const mx = (a[0] + b[0] + c[0]) / 3, my = (a[1] + b[1] + c[1]) / 3 - cy, mz = (a[2] + b[2] + c[2]) / 3 - cz
    const out = nx * mx + ny * my + nz * mz >= 0
    for (const v of out ? [a, b, c] : [a, c, b]) pos.push(...v)
    for (let k = 0; k < 3; k++) col.push(rgb[0], rgb[1], rgb[2])
  }
  const h = w / 2
  for (const x of [-h, h]) {
    for (let i = 1; i + 1 < profile.length; i++) {
      tri([x, profile[0][1], profile[0][0]], [x, profile[i][1], profile[i][0]], [x, profile[i + 1][1], profile[i + 1][0]], caps)
    }
  }
  for (let i = 0; i < profile.length; i++) {
    const [z0, y0] = profile[i]
    const [z1, y1] = profile[(i + 1) % profile.length]
    const rgb = faceAt(i) ?? side
    tri([-h, y0, z0], [h, y0, z0], [h, y1, z1], rgb)
    tri([-h, y0, z0], [h, y1, z1], [-h, y1, z1], rgb)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

function boxRgb(w: number, h: number, d: number, x: number, y: number, z: number, rgb: Rgb): THREE.BufferGeometry {
  return tintGeo(part(new THREE.BoxGeometry(w, h, d), x, y, z), rgb[0], rgb[1], rgb[2])
}

/** Four individual octagonal wheels with outer silver alloy hubs and recessed dark wheel-well arches. */
function wheelSet(trackHalfX: number, frontZ: number, rearZ: number, radius: number, width: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = []
  const wellW = width + 0.08
  const wellH = radius * 1.12
  const wellD = radius * 2.25
  for (const z of [frontZ, rearZ]) {
    for (const sx of [-1, 1]) {
      const wheel = new THREE.CylinderGeometry(radius, radius, width, 8)
      wheel.rotateZ(Math.PI / 2)
      parts.push(tintGeo(part(wheel, sx * trackHalfX, radius, z), TYRE[0], TYRE[1], TYRE[2]))

      const hub = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.025, 8)
      hub.rotateZ(Math.PI / 2)
      parts.push(tintGeo(part(hub, sx * trackHalfX, radius, z), ALLOY[0], ALLOY[1], ALLOY[2]))

      // Dark recessed wheel-well arch pocket tucked behind the wheel
      parts.push(boxRgb(wellW, wellH, wellD, sx * (trackHalfX - 0.05), radius * 1.18, z, TRIM))
    }
  }
  return parts
}

/**
 * Low-poly 3-box sedan, 4.56 m long (+z forward), 1.82 m wide, 1.44 m tall:
 * sculpted hood & trunk decklid, tapered greenhouse with body-coloured roof & pillar caps,
 * 4 individual wheels with alloy hubs & wheel-well recesses, front grille/headlights, rear taillights.
 */
function createCarGeometry(): THREE.BufferGeometry {
  // Lower body shell (profile edges: 0 bottom, 1 front fascia, 2 hood, 3 beltline, 4 trunk deck, 5 rear fascia)
  const body = prismRgb(
    [[-2.24, 0.28], [2.24, 0.28], [2.28, 0.64], [1.96, 0.80], [1.06, 0.90], [-1.52, 0.92], [-2.18, 0.86], [-2.26, 0.60]],
    1.80,
    BODY,
    BODY,
    (i) => (i === 0 ? TRIM : null)
  )
  // Tapered glass greenhouse (edge 0 base, 1 windshield, 2 roof, 3 rear glass)
  const cabin = prismRgb(
    [[1.02, 0.89], [0.36, 1.41], [-0.94, 1.41], [-1.58, 0.91]],
    1.48,
    GLASS,
    GLASS,
    (i) => (i === 2 ? BODY : null)
  )
  // Thin body-coloured roof cap overhanging glass slightly for crisp silhouette readability
  const roofCap = prismRgb(
    [[0.40, 1.38], [0.32, 1.44], [-0.92, 1.44], [-1.00, 1.38]],
    1.52,
    BODY,
    BODY,
    () => BODY
  )
  const parts: THREE.BufferGeometry[] = [
    body,
    cabin,
    roofCap,
    // Dark lower rocker / front & rear bumper trim
    boxRgb(1.78, 0.14, 4.58, 0, 0.26, 0, TRIM),
    // Front radiator grille
    boxRgb(0.92, 0.20, 0.05, 0, 0.56, 2.28, TRIM),
    // Front warm headlights
    boxRgb(0.34, 0.11, 0.05, -0.64, 0.66, 2.28, HEADLIGHT),
    boxRgb(0.34, 0.11, 0.05, 0.64, 0.66, 2.28, HEADLIGHT),
    // Rear crimson taillights (read cleanly at dusk)
    boxRgb(0.38, 0.12, 0.05, -0.63, 0.74, -2.26, TAILLIGHT),
    boxRgb(0.38, 0.12, 0.05, 0.63, 0.74, -2.26, TAILLIGHT),
    // Subtle dark rear license recess
    boxRgb(0.42, 0.12, 0.03, 0, 0.60, -2.26, TRIM),
    ...wheelSet(0.81, 1.38, -1.36, 0.31, 0.22)
  ]
  const merged = mergeGeometries(parts, false)!
  for (const p of parts) p.dispose()
  return merged
}

/**
 * Low-poly SUV / crossover, 4.72 m long (+z forward), 1.92 m wide, 1.72 m tall:
 * upright nose, full-length 2-box greenhouse to D-pillar, roof rails, larger wheels, taillights.
 */
function createSuvGeometry(): THREE.BufferGeometry {
  const body = prismRgb(
    [[-2.32, 0.34], [2.32, 0.34], [2.36, 0.78], [2.10, 0.98], [1.06, 1.04], [-2.22, 1.04], [-2.34, 0.72]],
    1.90,
    BODY,
    BODY,
    (i) => (i === 0 ? TRIM : null)
  )
  const cabin = prismRgb(
    [[1.02, 1.03], [0.46, 1.66], [-1.86, 1.65], [-2.18, 1.03]],
    1.62,
    GLASS,
    GLASS,
    (i) => (i === 2 ? BODY : null)
  )
  const roofCap = prismRgb(
    [[0.48, 1.63], [0.40, 1.70], [-1.84, 1.69], [-1.92, 1.63]],
    1.66,
    BODY,
    BODY,
    () => BODY
  )
  const parts: THREE.BufferGeometry[] = [
    body,
    cabin,
    roofCap,
    // Dark lower cladding & bumpers
    boxRgb(1.90, 0.16, 4.74, 0, 0.31, 0, TRIM),
    // Front grille
    boxRgb(1.04, 0.26, 0.05, 0, 0.72, 2.36, TRIM),
    // Roof rails
    boxRgb(0.06, 0.06, 2.05, -0.68, 1.73, -0.68, TRIM),
    boxRgb(0.06, 0.06, 2.05, 0.68, 1.73, -0.68, TRIM),
    // Headlights & taillights
    boxRgb(0.34, 0.13, 0.05, -0.70, 0.80, 2.36, HEADLIGHT),
    boxRgb(0.34, 0.13, 0.05, 0.70, 0.80, 2.36, HEADLIGHT),
    boxRgb(0.34, 0.20, 0.05, -0.70, 0.92, -2.33, TAILLIGHT),
    boxRgb(0.34, 0.20, 0.05, 0.70, 0.92, -2.33, TAILLIGHT),
    ...wheelSet(0.85, 1.44, -1.42, 0.36, 0.25)
  ]
  const merged = mergeGeometries(parts, false)!
  for (const p of parts) p.dispose()
  return merged
}

/**
 * Low-poly urban delivery / box truck, 6.08 m long (+z forward), 2.24 m wide, 2.86 m tall:
 * forward cab with raked windshield + dark grille, tall off-white aluminium cargo box, chassis rail, 4 heavy wheels.
 */
function createBoxTruckGeometry(): THREE.BufferGeometry {
  const cab = prismRgb(
    [[1.36, 0.44], [3.00, 0.44], [3.04, 1.24], [2.72, 1.42], [1.36, 1.42]],
    2.04,
    BODY,
    BODY,
    (i) => (i === 0 ? TRIM : null)
  )
  const cabGlass = prismRgb(
    [[2.68, 1.41], [2.30, 2.18], [1.40, 2.18], [1.40, 1.41]],
    1.88,
    GLASS,
    GLASS,
    (i) => (i === 2 ? BODY : null)
  )
  const cabRoof = boxRgb(1.94, 0.08, 0.98, 0, 2.21, 1.86, BODY)
  const parts: THREE.BufferGeometry[] = [
    cab,
    cabGlass,
    cabRoof,
    // Tall cargo box (light commercial off-white)
    boxRgb(2.24, 2.14, 4.34, 0, 1.78, -0.87, CARGO),
    // Cargo box dark structural top & bottom rails + rear roll-up door seam
    boxRgb(2.28, 0.09, 4.38, 0, 2.85, -0.87, TRIM),
    boxRgb(2.28, 0.12, 4.38, 0, 0.70, -0.87, TRIM),
    boxRgb(1.94, 1.72, 0.04, 0, 1.72, -3.05, [0.76, 0.77, 0.79]),
    // Underbody chassis frame & rear bumper step
    boxRgb(1.70, 0.24, 5.70, 0, 0.48, -0.10, TRIM),
    boxRgb(2.16, 0.14, 0.16, 0, 0.46, -3.06, TRIM),
    // Front bumper & radiator grille
    boxRgb(2.08, 0.20, 0.12, 0, 0.54, 3.04, TRIM),
    boxRgb(1.20, 0.40, 0.06, 0, 0.98, 3.04, TRIM),
    // Front headlights & rear taillights + top rear clearance markers
    boxRgb(0.32, 0.16, 0.05, -0.78, 0.92, 3.04, HEADLIGHT),
    boxRgb(0.32, 0.16, 0.05, 0.78, 0.92, 3.04, HEADLIGHT),
    boxRgb(0.36, 0.14, 0.05, -0.86, 0.72, -3.06, TAILLIGHT),
    boxRgb(0.36, 0.14, 0.05, 0.86, 0.72, -3.06, TAILLIGHT),
    boxRgb(0.18, 0.08, 0.05, -0.96, 2.78, -3.06, TAILLIGHT),
    boxRgb(0.18, 0.08, 0.05, 0.96, 2.78, -3.06, TAILLIGHT),
    ...wheelSet(0.95, 2.04, -1.68, 0.43, 0.28)
  ]
  const merged = mergeGeometries(parts, false)!
  for (const p of parts) p.dispose()
  return merged
}

/**
 * Pure instanced 3D rooftop mechanical geometries (0 textures, grounded at y = 0 with a -0.14 m slab tuck):
 * - hvac: packaged rooftop chiller unit with mounting curbs, intake louvres, fan shroud & exhaust elbow
 * - penthouse: masonry/concrete stair & elevator bulkhead with metal coping cap & dark service door/louvre
 * - waterTower: classic North American cedar-stave cylindrical rooftop water tower on 4-leg trestle with iron hoops & conical cap
 */
export function createRooftopPropGeometries(): RooftopPropGeometries {
  const hvacParts: THREE.BufferGeometry[] = [
    // Mounting steel curbs tucked into flat roof slab
    boxRgb(2.76, 0.28, 0.22, 0, 0.02, -0.76, [0.30, 0.31, 0.33]),
    boxRgb(2.76, 0.28, 0.22, 0, 0.02, 0.76, [0.30, 0.31, 0.33]),
    // Main galvanized steel chiller cabinet (takes instanceColor tint)
    boxRgb(2.80, 1.14, 1.84, 0, 0.72, 0, [0.95, 0.96, 0.97]),
    // Top overhanging weather cap rim
    boxRgb(2.90, 0.08, 1.94, 0, 1.32, 0, [0.72, 0.74, 0.76]),
    // Twin dark recessed condenser fan grilles on top
    boxRgb(0.86, 0.09, 0.86, -0.62, 1.35, 0, [0.22, 0.24, 0.26]),
    boxRgb(0.86, 0.09, 0.86, 0.62, 1.35, 0, [0.22, 0.24, 0.26]),
    // Side dark louvre panels
    boxRgb(1.85, 0.62, 0.05, 0, 0.74, 0.93, [0.28, 0.30, 0.32]),
    boxRgb(1.85, 0.62, 0.05, 0, 0.74, -0.93, [0.28, 0.30, 0.32]),
    // Attached supply duct plenum box on one end
    boxRgb(0.42, 0.78, 0.74, 1.56, 0.44, 0, [0.80, 0.82, 0.84])
  ]
  const hvac = mergeGeometries(hvacParts, false)!
  for (const p of hvacParts) p.dispose()

  const pentParts: THREE.BufferGeometry[] = [
    // Main stair/elevator bulkhead massing (tucked -0.15 m into roof)
    boxRgb(5.2, 3.30, 4.0, 0, 1.50, 0, [0.95, 0.94, 0.92]),
    // Overhanging metal parapet coping cap
    boxRgb(5.42, 0.22, 4.22, 0, 3.24, 0, [0.40, 0.41, 0.43]),
    // Dark recessed tar roof inset on penthouse top
    boxRgb(4.92, 0.08, 3.72, 0, 3.34, 0, [0.24, 0.25, 0.27]),
    // Service door + dark mechanical intake louvre
    boxRgb(0.96, 2.08, 0.08, -1.35, 1.08, 2.02, [0.24, 0.26, 0.28]),
    boxRgb(1.90, 0.96, 0.08, 1.05, 1.85, 2.02, [0.26, 0.28, 0.30]),
    boxRgb(1.90, 0.96, 0.08, 0.0, 1.85, -2.02, [0.26, 0.28, 0.30]),
    // Small roof exhaust fan housing on top of bulkhead
    boxRgb(0.95, 0.52, 0.95, 1.25, 3.60, -0.55, [0.68, 0.70, 0.72])
  ]
  const penthouse = mergeGeometries(pentParts, false)!
  for (const p of pentParts) p.dispose()

  const wtParts: THREE.BufferGeometry[] = []
  const steel: Rgb = [0.24, 0.24, 0.25]
  const cedar: Rgb = [0.96, 0.92, 0.86] // multiplied by cedar instanceColor
  const hoop: Rgb = [0.18, 0.18, 0.19]
  const capSlate: Rgb = [0.28, 0.29, 0.31]
  // 4 structural trestle legs + cross-girders + support platform
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      wtParts.push(boxRgb(0.22, 3.15, 0.22, sx * 1.15, 1.42, sz * 1.15, steel))
    }
  }
  wtParts.push(boxRgb(2.55, 0.18, 0.18, 0, 1.55, 1.15, steel))
  wtParts.push(boxRgb(2.55, 0.18, 0.18, 0, 1.55, -1.15, steel))
  wtParts.push(boxRgb(0.18, 0.18, 2.55, 1.15, 1.55, 0, steel))
  wtParts.push(boxRgb(0.18, 0.18, 2.55, -1.15, 1.55, 0, steel))
  // Support deck & central riser pipe
  wtParts.push(boxRgb(3.05, 0.24, 3.05, 0, 2.98, 0, steel))
  wtParts.push(tintGeo(part(new THREE.CylinderGeometry(0.22, 0.22, 3.05, 6), 0, 1.42, 0), steel[0], steel[1], steel[2]))
  // 10-sided cedar-stave barrel tank
  wtParts.push(tintGeo(part(new THREE.CylinderGeometry(1.58, 1.66, 3.25, 10), 0, 4.72, 0), cedar[0], cedar[1], cedar[2]))
  // 3 dark iron tension hoops around the stave barrel
  for (const hy of [3.55, 4.55, 5.55]) {
    const r = 1.69 - (hy - 3.1) * 0.025
    wtParts.push(tintGeo(part(new THREE.CylinderGeometry(r, r, 0.10, 10), 0, hy, 0), hoop[0], hoop[1], hoop[2]))
  }
  // Overhanging conical slate roof + vent finial
  wtParts.push(tintGeo(part(new THREE.ConeGeometry(1.94, 1.42, 10), 0, 7.02, 0), capSlate[0], capSlate[1], capSlate[2]))
  wtParts.push(tintGeo(part(new THREE.CylinderGeometry(0.06, 0.08, 0.55, 6), 0, 7.82, 0), steel[0], steel[1], steel[2]))

  const waterTower = mergeGeometries(wtParts, false)!
  for (const p of wtParts) p.dispose()

  for (const g of [hvac, penthouse, waterTower]) {
    if (g.hasAttribute('uv')) g.deleteAttribute('uv')
    g.computeBoundingSphere()
  }
  return { hvac, penthouse, waterTower }
}
