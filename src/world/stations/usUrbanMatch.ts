/**
 * Pure-math US urban architectural footprint matcher for `LegTowns` (open-line corridors)
 * and `StationKitGeometry` / `StationSurroundings` (station-adjacent Ring B during 2-min dwell).
 *
 * Strictly zero Three.js / GLB imports so the heavy Meshopt GLB bundle (`usUrbanKit.ts`)
 * remains 100% lazy-loaded on US legs and stations only.
 */

export type UsUrbanArchetypeId =
  | 'apt-prewar'
  | 'apt-modern'
  | 'office-curtainwall'
  | 'office-precast'
  | 'commercial-corner'
  | 'commercial-retail'
  | 'streetfront-mainst'
  | 'streetfront-brownstone'

export interface UsUrbanArchetypeSpec {
  id: UsUrbanArchetypeId
  category: 'apartment' | 'office' | 'commercial' | 'streetfront'
  /** Nominal Blender GLB X-extent (m). */
  nomW: number
  /** Nominal Blender GLB Z-extent (m). */
  nomD: number
  /** Nominal Blender GLB Y-height above sidewalk y = 0 (m). */
  nomH: number
  /** Optional upper vertical scale cap (e.g. prevent 1-story retail arches from stretching onto 3-story blocks). */
  maxVertScale?: number
  /** Depth of the embedded foundation plinth below y = 0 in the Blender GLB (m). */
  plinthDepthM: number
  /** Realistic linear-light wall tints for `US_Wall_Main` instanceColor variation. */
  wallPaletteHex: readonly number[]
}

const toLinearHex = (...hex: number[]): readonly number[] =>
  hex.map((h) =>
    [16, 8, 0].reduce(
      (out, bit) => out | (Math.round(255 * Math.pow(((h >> bit) & 255) / 255, 2.2)) << bit),
      0
    )
  )

const BRICK_WARM = toLinearHex(0x8e4236, 0x9c4d3c, 0x7a382e, 0xa35a43, 0x844438, 0x95523d)
const MODERN_CLAD = toLinearHex(0xc8c3b8, 0xb2b6ba, 0x9d988f, 0xd4cfc4, 0x8e959b, 0xa8927c)
const OFFICE_CURTAIN = toLinearHex(0x6d7882, 0x5c6873, 0x7b838a, 0x4f5a65, 0x868c91)
const OFFICE_PRECAST = toLinearHex(0xc4beb2, 0xb6b0a4, 0x9e9a92, 0xd0c9bc, 0xa89d90, 0x8c5646)
const COMM_BRICK = toLinearHex(0x94483a, 0x823e32, 0xa66248, 0xb89f82, 0x8d5244, 0x774036)
const RETAIL_MASONRY = toLinearHex(0xa8644c, 0xbba88e, 0x924a3c, 0xc4b9a6, 0x8c8a85, 0x9c6e54)
const MAINST_BRICK = toLinearHex(0x8c4034, 0x9f5240, 0x7a392f, 0xaa664a, 0x8a6452, 0xb89e82)
const BROWNSTONE = toLinearHex(0x7c5746, 0x8b624f, 0x6c4c3d, 0x94503e, 0x835e4c, 0x744638)

export const US_URBAN_SPECS: Record<UsUrbanArchetypeId, UsUrbanArchetypeSpec> = {
  'apt-prewar': {
    id: 'apt-prewar',
    category: 'apartment',
    nomW: 18.0,
    nomD: 12.0,
    nomH: 16.5,
    plinthDepthM: 3.5,
    wallPaletteHex: BRICK_WARM
  },
  'apt-modern': {
    id: 'apt-modern',
    category: 'apartment',
    nomW: 22.0,
    nomD: 13.5,
    nomH: 18.5,
    plinthDepthM: 3.5,
    wallPaletteHex: MODERN_CLAD
  },
  'office-curtainwall': {
    id: 'office-curtainwall',
    category: 'office',
    nomW: 24.0,
    nomD: 18.0,
    nomH: 32.0,
    plinthDepthM: 3.5,
    wallPaletteHex: OFFICE_CURTAIN
  },
  'office-precast': {
    id: 'office-precast',
    category: 'office',
    nomW: 22.0,
    nomD: 15.0,
    nomH: 20.0,
    plinthDepthM: 3.5,
    wallPaletteHex: OFFICE_PRECAST
  },
  'commercial-corner': {
    id: 'commercial-corner',
    category: 'commercial',
    nomW: 18.0,
    nomD: 14.0,
    nomH: 12.5,
    plinthDepthM: 3.5,
    wallPaletteHex: COMM_BRICK
  },
  'commercial-retail': {
    id: 'commercial-retail',
    category: 'commercial',
    nomW: 20.0,
    nomD: 13.0,
    nomH: 7.2,
    maxVertScale: 1.25,
    plinthDepthM: 3.5,
    wallPaletteHex: RETAIL_MASONRY
  },
  'streetfront-mainst': {
    id: 'streetfront-mainst',
    category: 'streetfront',
    nomW: 12.0,
    nomD: 11.0,
    nomH: 10.5,
    plinthDepthM: 3.5,
    wallPaletteHex: MAINST_BRICK
  },
  'streetfront-brownstone': {
    id: 'streetfront-brownstone',
    category: 'streetfront',
    nomW: 10.0,
    nomD: 12.0,
    nomH: 11.5,
    plinthDepthM: 3.5,
    wallPaletteHex: BROWNSTONE
  }
}

export interface UsUrbanSlot {
  archetype: UsUrbanArchetypeId
  /** Position local to the parent tile/station anchor. */
  x: number
  y: number
  z: number
  /** Yaw around +Y (radians) aligning local +X with the matched footprint axis. */
  rotY: number
  /** Non-uniform scale strictly clamped inside the resolved OSM footprint. */
  sx: number
  sy: number
  sz: number
  /** Linear RGB hex tint for `US_Wall_Main` instanceColor. */
  wallHex: number
}

export interface UsUrbanFootprintInput {
  /** Deterministic building index/seed. */
  seed: number
  /** Tile/anchor-local center X and Z. */
  x: number
  z: number
  /** Unit long-axis vector (ux, uz) in XZ. */
  ux: number
  uz: number
  /** Full length along (ux, uz) and width perpendicular to (ux, uz), in metres. */
  lengthM: number
  widthM: number
  /** Total height above ground (m). */
  heightM: number
  /** Lowest terrain corner Y (local to anchor) and sidewalk/ground datum Y (local to anchor). */
  baseY: number
  groundY: number
  /** Optional packed OSM building flags from `towns.ts` (bits 2..4 = kind, 5..6 = material, 7 = wing). */
  flags?: number
}

/** Slight inward footprint margin so awnings, stoops, cornices, and fire escapes never protrude into streets. */
const FOOTPRINT_SAFETY_SCALE = 0.97
const MIN_HORIZ_SCALE = 0.48
const MAX_HORIZ_SCALE = 1.95
const MIN_VERT_SCALE = 0.50
const MAX_VERT_SCALE = 1.65
const MAX_STRETCH_RATIO = 1.90

function hash01(n: number): number {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

export interface FootprintObb2D {
  x: number
  z: number
  ux: number
  uz: number
  hu: number
  hv: number
}

/**
 * Exact 2D Separating Axis Theorem (SAT) overlap test between two oriented building footprints,
 * with an optional positive `marginM` buffer so sculpted cornices, awnings, and stoops never clip
 * into neighboring procedural or OSM buildings.
 */
export function obbsOverlap2D(a: FootprintObb2D, b: FootprintObb2D, marginM = 0): boolean {
  const dx = b.x - a.x
  const dz = b.z - a.z
  const ahu = a.hu + marginM
  const ahv = a.hv + marginM
  const bhu = b.hu
  const bhv = b.hv
  const rA = Math.hypot(ahu, ahv)
  const rB = Math.hypot(bhu, bhv)
  if (dx * dx + dz * dz >= (rA + rB) * (rA + rB)) return false

  const axes: [number, number][] = [
    [a.ux, a.uz],
    [-a.uz, a.ux],
    [b.ux, b.uz],
    [-b.uz, b.ux]
  ]
  for (const [ax, az] of axes) {
    const dist = Math.abs(dx * ax + dz * az)
    const projA = ahu * Math.abs(a.ux * ax + a.uz * az) + ahv * Math.abs(-a.uz * ax + a.ux * az)
    const projB = bhu * Math.abs(b.ux * ax + b.uz * az) + bhv * Math.abs(-b.uz * ax + b.ux * az)
    if (dist >= projA + projB) return false
  }
  return true
}

function tryFit(spec: UsUrbanArchetypeSpec, input: UsUrbanFootprintInput): UsUrbanSlot | null {
  const { lengthM, widthM, heightM, baseY, groundY, ux, uz, seed } = input
  const sy = heightM / spec.nomH
  if (sy < MIN_VERT_SCALE || sy > (spec.maxVertScale ?? MAX_VERT_SCALE)) return null

  // Choose the orientation (0° or 90°) that best matches the archetype's W:D aspect ratio.
  const sx0 = (lengthM * FOOTPRINT_SAFETY_SCALE) / spec.nomW
  const sz0 = (widthM * FOOTPRINT_SAFETY_SCALE) / spec.nomD
  const ratio0 = Math.max(sx0 / sz0, sz0 / sx0)

  const sx90 = (widthM * FOOTPRINT_SAFETY_SCALE) / spec.nomW
  const sz90 = (lengthM * FOOTPRINT_SAFETY_SCALE) / spec.nomD
  const ratio90 = Math.max(sx90 / sz90, sz90 / sx90)

  const rot90 = ratio90 < ratio0
  const sx = rot90 ? sx90 : sx0
  const sz = rot90 ? sz90 : sz0
  const ratio = rot90 ? ratio90 : ratio0

  if (
    sx < MIN_HORIZ_SCALE || sx > MAX_HORIZ_SCALE ||
    sz < MIN_HORIZ_SCALE || sz > MAX_HORIZ_SCALE ||
    ratio > MAX_STRETCH_RATIO
  ) {
    return null
  }

  // Grounding invariant: keep the -3.5 m * sy foundation plinth strictly buried below the lowest slope corner.
  const maxSafeY = baseY + spec.plinthDepthM * sy * 0.80
  const y = Math.min(groundY, maxSafeY)

  // Local +X maps to (ax, az) under Three.js Y-rotation: [cos(rotY), 0, -sin(rotY)] = (ax, 0, az).
  const ax = rot90 ? -uz : ux
  const az = rot90 ? ux : uz
  const rotY = Math.atan2(-az, ax)

  const pal = spec.wallPaletteHex
  const wallHex = pal[Math.floor(hash01(seed * 3.17 + 1.3) * pal.length) % pal.length]
  return { archetype: spec.id, x: input.x, y, z: input.z, rotY, sx, sy, sz, wallHex }
}

/**
 * Deterministically matches a real US OSM urban/town footprint against the 8 sculpted Blender
 * architectural archetypes (apartments, offices, commercial district, street-front/Main St).
 * Returns `null` when the footprint is a small suburban house, industrial shed, wing, or aspect-ratio
 * outlier so the existing procedural mesh renders it seamlessly without distortion or gaps.
 */
export function matchUsUrbanSlot(input: UsUrbanFootprintInput): UsUrbanSlot | null {
  const { lengthM, widthM, heightM, flags, seed } = input
  if (lengthM < 5.5 || widthM < 5.5 || heightM < 5.2) return null
  if (flags !== undefined && (flags & 128)) return null // Skip building wings to preserve multi-part footprints

  const kindTag = flags !== undefined ? (flags >> 2) & 7 : 0
  const matTag = flags !== undefined ? (flags >> 5) & 3 : 0
  // Preserve industrial warehouses (kind 4 / metal mat 3) and rural utility barns/sheds (kind 5) for Batch 2/3.
  if (kindTag === 4 || kindTag === 5 || matTag === 3) return null

  const area = lengthM * widthM
  const r = hash01(seed * 7.31 + 0.5)
  const candidates: UsUrbanArchetypeId[] = []

  // 1. Offices: tall towers (>= 20 m) or mid-rise commercial/office blocks (14..22 m, >= 140 m²).
  if (heightM >= 20.0) {
    candidates.push('office-curtainwall', 'office-precast', 'apt-modern')
  } else if (heightM >= 14.0 && area >= 140) {
    if (kindTag === 2) {
      candidates.push(r < 0.52 ? 'apt-modern' : 'apt-prewar', 'office-precast')
    } else if (r < 0.42) {
      candidates.push('office-precast', 'office-curtainwall', 'apt-modern')
    } else if (r < 0.72) {
      candidates.push('apt-modern', 'apt-prewar', 'office-precast')
    } else {
      candidates.push('apt-prewar', 'office-precast', 'apt-modern')
    }
  } else if (kindTag === 2 || (heightM >= 11.5 && area >= 145)) {
    // 2. Apartments: pre-war brick walk-ups & modern podium mid-rises.
    candidates.push(
      r < 0.56 ? 'apt-prewar' : 'apt-modern',
      r < 0.56 ? 'apt-modern' : 'apt-prewar',
      'commercial-corner',
      'streetfront-mainst'
    )
  } else if (kindTag === 3 || (heightM >= 5.2 && heightM < 13.5 && area >= 135)) {
    // 3. Commercial district buildings: 3-story corner mixed-use & 1-2 story retail/market blocks.
    if (heightM >= 8.5) {
      candidates.push(
        r < 0.62 ? 'commercial-corner' : 'apt-prewar',
        r < 0.62 ? 'apt-prewar' : 'commercial-corner',
        'apt-modern',
        'streetfront-mainst',
        'commercial-retail'
      )
    } else {
      candidates.push(r < 0.74 ? 'commercial-retail' : 'commercial-corner', 'streetfront-mainst')
    }
  } else if (heightM >= 6.4 && heightM <= 14.5 && area >= 48 && area <= 220) {
    // 4. Street-front / Main St row storefronts & brownstone townhomes (keeps small <6.4 m houses suburban clapboard).
    if (kindTag === 1) {
      candidates.push(r < 0.68 ? 'streetfront-brownstone' : 'streetfront-mainst', 'streetfront-mainst')
    } else {
      candidates.push(r < 0.55 ? 'streetfront-mainst' : 'streetfront-brownstone', 'commercial-corner')
    }
  }

  for (const id of candidates) {
    const slot = tryFit(US_URBAN_SPECS[id], input)
    if (slot) return slot
  }
  return null
}
