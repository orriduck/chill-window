import * as THREE from 'three/webgpu'
import {
  DOUBLE_TRACK_SPACING_M,
  ISLAND_PLATFORM_TRACK2_LAT_M,
  type StationTier
} from '../world/GlobalRailNetwork'
import { TRACK_BED_Y } from '../world/trackSection'
import type { StationDescriptor } from '../world/BiomeRegistry'
import { buildYardTrackGeometry, rigidYardLine, throughContinuationEndZ, yardTrackGraphFor, type YardLineMap } from './yardTrackGeometry'
import type { YardTrackGraph } from './yardTrackGraph'
import { yardOverheadPlan, type YardCeilings } from './yardOverhead'

export const YARD_PLATFORM_TOP_Y = 0.96
export const YARD_RAIL_HALF_GAUGE = 1.435 * 0.5

export interface ExtraPlatformSpec {
  centerX: number
  width: number
  length: number
  centerZ: number
  isIsland: boolean
}

/** Platform span [centerZ, length] cut so it ends `lipM` past terminus buffers at `endZ` (unchanged when it already does). */
export function clipPlatformSpan(centerZ: number, length: number, endZ: number | undefined, lipM = 3): { centerZ: number; length: number } {
  if (endZ === undefined) return { centerZ, length }
  const z0 = centerZ - length * 0.5
  const z1 = Math.min(centerZ + length * 0.5, endZ + lipM)
  return { centerZ: (z0 + z1) * 0.5, length: z1 - z0 }
}

export interface CanopyBaySlot {
  colX: number
  z: number
  yaw: number
}

export interface StationYardLayout {
  tier: StationTier
  platformSide: 1 | -1
  /** All parallel track centerlines in station `localX` (Track 1 = 0, Track 2 = -4.20 or -8.76, Tracks 3..N = sidings). */
  trackLocalXs: number[]
  /** Extra siding track centerlines rendered by StationBuilder (`Tracks 3..N`). */
  extraTrackLocalXs: number[]
  /** Extra platforms beyond Platform 1 (`Platform 2`, `Platform 3`). */
  extraPlatforms: ExtraPlatformSpec[]
  totalTrackCount: number
  totalPlatformCount: number
  /** Station terminal building `localX` behind the outermost building-side platform. */
  houseLocalX: number
  /** LocalX of parked neighbor train siding (Track 3 on Tier 3 hubs, null on regional/halt). */
  parkedTrainTrackLocalX: number | null
  hasGrandTrainShed: boolean
  shedSpanMinX: number
  shedSpanMaxX: number
  yardMinX: number
  yardMaxX: number
  canopyBaySlots: CanopyBaySlot[]
  /** Dead-end station: every track ends at buffer stops at this local z (see `src/world/terminus.ts`). */
  terminusEndZ?: number
}

/**
 * Deterministic multi-tier real-world station yard layout generator (`halt` / `regional` / `hub`):
 * - `halt` (Tier 1, 少台少线): strictly 2 mainline tracks, 1 compact rural side platform, 0 extra sidings, 0 grand shed.
 * - `regional` (Tier 2, 中规模): 4 parallel tracks, 2 covered platforms, wide regional portal gantries.
 * - `hub` (Tier 3, 多台多线): 6 parallel tracks, 3 platforms, grand vaulted/truss/concourse train shed,
 *   520 m yard fan-out sidings, and a parked neighbor SBB trainset on Track 3!
 */
export function computeStationYardLayout(
  tier: StationTier,
  platformSide: 1 | -1
): StationYardLayout {
  const track2LocalX = platformSide === -1 ? -ISLAND_PLATFORM_TRACK2_LAT_M : -DOUBLE_TRACK_SPACING_M
  const flipYaw = platformSide > 0 ? Math.PI : 0

  if (tier === 'halt') {
    // Tier 1 Rural Halt: strictly 2 mainline tracks (0 extra sidings!), compact 6-bay timber shelter canopy!
    const innerEdgeX = platformSide * 1.68
    const canopyColX = innerEdgeX + platformSide * 2.95
    const canopyBaySlots: CanopyBaySlot[] = []
    for (let z = -28; z <= 12; z += 8) {
      canopyBaySlots.push({ colX: canopyColX, z, yaw: flipYaw })
    }
    return {
      tier,
      platformSide,
      trackLocalXs: [0, track2LocalX],
      extraTrackLocalXs: [],
      extraPlatforms: [],
      totalTrackCount: 2,
      totalPlatformCount: 1,
      houseLocalX: platformSide * 11.4,
      parkedTrainTrackLocalX: null,
      hasGrandTrainShed: false,
      shedSpanMinX: 0,
      shedSpanMaxX: 0,
      yardMinX: Math.min(track2LocalX - 3.0, -7.2),
      yardMaxX: platformSide > 0 ? 8.2 : 3.0,
      canopyBaySlots
    }
  }

  if (tier === 'regional') {
    // Tier 2 Regional Town Terminal: 4 tracks, 2 covered platforms!
    if (platformSide === -1) {
      // Even regional (Bergen, Bering, Samarkand): Track 1 (0), Island Platform 1 (-1.68..-7.08),
      // Track 2 (-8.76), Track 3 (-12.96), Track 4 (-17.16), Side Platform 2 (-18.84..-24.04), Terminal (-29.4)
      const p1ColX = -1.68 - 2.95 // -4.63
      const p2ColX = -21.44
      const canopyBaySlots: CanopyBaySlot[] = []
      // Continuous 8m-pitch covered platform canopies across both regional platforms (zero roof gaps!)
      for (let z = -132; z <= 20; z += 8) {
        canopyBaySlots.push({ colX: p1ColX, z, yaw: 0 })
      }
      for (let z = -92; z <= 12; z += 8) {
        canopyBaySlots.push({ colX: p2ColX, z, yaw: 0 })
      }
      return {
        tier,
        platformSide,
        trackLocalXs: [0, -8.76, -12.96, -17.16],
        extraTrackLocalXs: [-12.96, -17.16],
        extraPlatforms: [
          { centerX: -21.44, width: 5.2, length: 245, centerZ: -110, isIsland: false }
        ],
        totalTrackCount: 4,
        totalPlatformCount: 2,
        houseLocalX: -29.4,
        parkedTrainTrackLocalX: null,
        hasGrandTrainShed: false,
        shedSpanMinX: 0,
        shedSpanMaxX: 0,
        yardMinX: -24.5,
        yardMaxX: 3.2,
        canopyBaySlots
      }
    } else {
      // Odd regional fallback
      const p1ColX = 1.68 + 2.95
      const p2ColX = -8.58
      const canopyBaySlots: CanopyBaySlot[] = []
      for (let z = -156; z <= 28; z += 12) {
        canopyBaySlots.push({ colX: p1ColX, z, yaw: Math.PI })
      }
      for (let z = -124; z <= 20; z += 12) {
        canopyBaySlots.push({ colX: p2ColX, z, yaw: 0 })
      }
      return {
        tier,
        platformSide,
        trackLocalXs: [0, -4.2, -12.96, -17.16],
        extraTrackLocalXs: [-12.96, -17.16],
        extraPlatforms: [
          { centerX: -8.58, width: 5.4, length: 255, centerZ: -114, isIsland: true }
        ],
        totalTrackCount: 4,
        totalPlatformCount: 2,
        houseLocalX: 12.2,
        parkedTrainTrackLocalX: null,
        hasGrandTrainShed: false,
        shedSpanMinX: 0,
        shedSpanMaxX: 0,
        yardMinX: -19.8,
        yardMaxX: 7.6,
        canopyBaySlots
      }
    }
  }

  // Tier 3 Major Metropolitan Hub (多台多线): 6 parallel tracks, 3 platforms, grand train shed & parked neighbor train!
  if (platformSide === 1) {
    // Odd Hub (Zurich, Edinburgh, Lanzhou, Istanbul):
    // Platform 1 (+1.68..+7.08), Track 1 (0), Track 2 (-4.20), Island Platform 2 (-5.88..-11.28),
    // Track 3 (-12.96, parked train!), Track 4 (-17.16), Island Platform 3 (-18.84..-24.04),
    // Track 5 (-25.72), Track 6 (-29.92)
    const canopyBaySlots: CanopyBaySlot[] = []
    // Open platform extensions beyond the grand train shed (z < -152) -> saves ~45k tris while looking authentic!
    for (let z = -256; z <= -160; z += 12) {
      canopyBaySlots.push({ colX: 1.68 + 2.95, z, yaw: Math.PI })
      canopyBaySlots.push({ colX: -8.58, z, yaw: 0 })
    }
    for (let z = -220; z <= 12; z += 16) {
      canopyBaySlots.push({ colX: -21.44, z, yaw: 0 })
    }
    return {
      tier,
      platformSide,
      trackLocalXs: [0, -4.2, -12.96, -17.16, -25.72, -29.92],
      extraTrackLocalXs: [-12.96, -17.16, -25.72, -29.92],
      extraPlatforms: [
        { centerX: -8.58, width: 5.4, length: 280, centerZ: -118, isIsland: true },
        { centerX: -21.44, width: 5.2, length: 248, centerZ: -114, isIsland: true }
      ],
      totalTrackCount: 6,
      totalPlatformCount: 3,
      houseLocalX: 12.6,
      parkedTrainTrackLocalX: -12.96,
      hasGrandTrainShed: true,
      shedSpanMinX: -19.2,
      shedSpanMaxX: 7.4,
      yardMinX: -32.8,
      yardMaxX: 7.8,
      canopyBaySlots
    }
  } else {
    // Even Hub (New York, Sapporo, Vienna):
    // Track 1 (0), Island Platform 1 (-1.68..-7.08), Track 2 (-8.76), Track 3 (-12.96, parked train!),
    // Island Platform 2 (-14.64..-20.04), Track 4 (-21.72), Track 5 (-25.92),
    // Side Platform 3 (-27.60..-32.80), Hero Terminal (-38.2)
    const canopyBaySlots: CanopyBaySlot[] = []
    for (let z = -256; z <= -160; z += 12) {
      canopyBaySlots.push({ colX: -1.68 - 2.95, z, yaw: 0 })
      canopyBaySlots.push({ colX: -17.34, z, yaw: 0 })
    }
    for (let z = -220; z <= 12; z += 16) {
      canopyBaySlots.push({ colX: -30.2, z, yaw: 0 })
    }
    return {
      tier,
      platformSide,
      trackLocalXs: [0, -8.76, -12.96, -21.72, -25.92, -34.68],
      extraTrackLocalXs: [-12.96, -21.72, -25.92, -34.68],
      extraPlatforms: [
        { centerX: -17.34, width: 5.4, length: 274, centerZ: -118, isIsland: true },
        { centerX: -30.2, width: 5.2, length: 244, centerZ: -114, isIsland: false }
      ],
      totalTrackCount: 6,
      totalPlatformCount: 3,
      houseLocalX: -38.2,
      parkedTrainTrackLocalX: -12.96,
      hasGrandTrainShed: true,
      shedSpanMinX: -27.4,
      shedSpanMaxX: 2.8,
      yardMinX: -37.2,
      yardMaxX: 3.4,
      canopyBaySlots
    }
  }
}

export interface YardArchitectMaterials {
  /** Buffer-stop beam paint (falls back to iron). */
  signalRedMat?: THREE.MeshStandardNodeMaterial
  stoneMat: THREE.MeshStandardNodeMaterial
  safetyYellowMat: THREE.MeshStandardNodeMaterial
  timberDarkMat: THREE.MeshStandardNodeMaterial
  yardSleeperMat: THREE.Material
  yardTrackBedMat: THREE.Material
  yardBallastMat: THREE.Material
  yardRailMat: THREE.Material
  cedarSlatMat: THREE.MeshStandardNodeMaterial
  limestoneMat: THREE.MeshStandardNodeMaterial
  concreteArchMat: THREE.MeshStandardNodeMaterial
  brushedSteelMat: THREE.MeshStandardNodeMaterial
  timberDeckMat: THREE.MeshStandardNodeMaterial
  roofSnowMat: THREE.MeshStandardNodeMaterial
  glassCanopyMat: THREE.MeshStandardNodeMaterial
  ironMat: THREE.MeshStandardNodeMaterial
  lampBulbMat: THREE.MeshStandardNodeMaterial
  villageWindowMat: THREE.MeshStandardNodeMaterial
  roadMat: THREE.MeshStandardNodeMaterial
  clockMat: THREE.MeshStandardNodeMaterial
  swissRedMat: THREE.MeshStandardNodeMaterial
  urbanRegionalMat: THREE.MeshStandardNodeMaterial
  brickFacadeMat: THREE.MeshStandardNodeMaterial
  cnCanopyWhiteMat: THREE.MeshStandardNodeMaterial
  parisSteelMat: THREE.MeshStandardNodeMaterial
}

/** The yard pad stays 5 cm under the main-line ballast crown (-0.15 m), so the two never share a plane. */
export const YARD_PAD_TOP_Y = TRACK_BED_Y - 0.03

/**
 * Build extra parallel siding tracks (Tracks 3..6), crushed-granite yard ballast bed,
 * approach throat turnouts, and wide multi-track steel truss catenary portal gantries
 * (inspired by `01b-zurich-hb-tracks.jpg`) merged cleanly into `staticRoot`!
 */
/** Zürich HB tracks 11 and 12 (orthophoto): the hub layout has no tracks left of Platform 1. */
export const ZURICH_SURVEYED_TRACKS: YardTrackGraph = {
  sidings: [
    { x: 7.55, z0: -308, z1: 30.5 },
    { x: 11.75, z0: -292, z1: 30.5 }
  ],
  turnouts: [{ parent: 1, child: 0, zParent: -352, zChild: -308 }]
}

export const HERO_PLATFORM_CLEAR_Z_MIN = -158
export const HERO_PLATFORM_CLEAR_Z_MAX = 172
export const PLATFORM_SIDE_GANTRY_CLEAR_X = 9.9
export const NEG_SIDE_PLATFORM_GANTRY_CLEAR_X = -24.8
export const MAX_SIDING_WIRE_PORTAL_SPAN_M = 80

export interface SidingWireSpan {
  z0: number
  z1: number
}

/**
 * Trims a siding contact wire to consecutive portal-gantry spans strictly inside `[sidingZ0, sidingZ1]`
 * so no wire runs unsupported across open platforms (e.g. `[-175..+61 m]` on Sargans / South Bend).
 */
export function computeSupportedSidingWireSpans(
  sidingZ0: number,
  sidingZ1: number,
  gantryZs: readonly number[],
  maxSpanM = MAX_SIDING_WIRE_PORTAL_SPAN_M
): SidingWireSpan[] {
  const sorted = [...gantryZs].sort((a, b) => a - b)
  const spans: SidingWireSpan[] = []
  for (let i = 0; i + 1 < sorted.length; i++) {
    const a = sorted[i]
    const b = sorted[i + 1]
    if (b - a > maxSpanM) continue
    if (a < sidingZ0 || b > sidingZ1) continue
    const prev = spans[spans.length - 1]
    if (prev && Math.abs(prev.z1 - a) < 1e-6) {
      prev.z1 = b
    } else {
      spans.push({ z0: a, z1: b })
    }
  }
  return spans
}

export interface YardGantryLayout {
  gantryMinX: number
  gantryMaxX: number
  gantryZs: number[]
}

/**
 * Computes catenary portal gantry X leg bounds and Z stations so portal posts never overlap the
 * Track 1 platform deck or safety white line (`x = +1.68..+2.50 m`), the even-side Side Platform 2
 * outer edge / safety white line (`x = -18.84..-24.04 m`), or stand inside hero platforms.
 */
export function computeYardGantryLayout(
  layout: StationYardLayout,
  options?: { isHero?: boolean; endZ?: number }
): YardGantryLayout {
  const isHub = layout.tier === 'hub'
  const rawMinX = Math.min(...layout.trackLocalXs) - 2.6
  const rawMaxX = Math.max(...layout.trackLocalXs) + 2.6
  // Hero stations (and odd-side stations) place Platform 1 on +X spanning ~1.68..7.80 m with tactile
  // white line at ~2.22..2.50 m. Even-side regional stations (e.g. Providence) place Side Platform 2
  // on -X spanning ~-18.84..-24.04 m with white line at ~-19.64..-19.38 m. Never drop a gantry post
  // at fixed +2.60 m or -19.76 m on top of those platforms/stripes.
  const gantryMinX =
    !isHub && (options?.isHero || layout.platformSide === -1)
      ? Math.min(rawMinX, NEG_SIDE_PLATFORM_GANTRY_CLEAR_X)
      : rawMinX
  const gantryMaxX = options?.isHero || layout.platformSide === 1 ? Math.max(rawMaxX, PLATFORM_SIDE_GANTRY_CLEAR_X) : rawMaxX
  const baseZs = isHub
    ? [-320, -255, -190, 48, 108, 162]
    : options?.isHero
      ? [-240, -175, 178, 232]
      : [-240, -175, 48, 108]
  const gantryZs = baseZs.filter(
    (gz) =>
      (options?.endZ === undefined || gz < options.endZ - 6) &&
      (!options?.isHero || gz < HERO_PLATFORM_CLEAR_Z_MIN || gz > HERO_PLATFORM_CLEAR_Z_MAX)
  )
  return { gantryMinX, gantryMaxX, gantryZs }
}

export function buildStationYardTracksAndGantries(
  staticRoot: THREE.Group,
  layout: StationYardLayout,
  mats: YardArchitectMaterials,
  line?: YardLineMap,
  options?: { skipBufferStops?: boolean; isHero?: boolean; throughContinuationStartZ?: number; extraTracks?: YardTrackGraph; overheadFaces?: YardCeilings; /** No overhead line: no gantries and no wires. */ electric?: boolean }
): void {
  const endZ = layout.terminusEndZ
  if (endZ !== undefined && !options?.skipBufferStops) buildBufferStops(staticRoot, layout.trackLocalXs, endZ, mats)
  const throughStartZ = endZ === undefined ? options?.throughContinuationStartZ : undefined
  if (layout.extraTrackLocalXs.length === 0 && throughStartZ === undefined) return

  const isHub = layout.tier === 'hub'
  const yardZMin = isHub ? -355 : -275
  const yardZMax = Math.min(isHub ? 175 : 95, endZ ?? Infinity)
  const yardLen = yardZMax - yardZMin
  const yardMidZ = (yardZMin + yardZMax) * 0.5

  // 1. Continuous crushed-granite yard ballast pad spanning ALL parallel station tracks
  if (layout.extraTrackLocalXs.length > 0) {
    const padMinX = Math.min(...layout.trackLocalXs) - 2.6
    const padMaxX = Math.max(...layout.trackLocalXs) + 2.6
    const padW = padMaxX - padMinX
    const padMesh = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.24, yardLen), mats.yardBallastMat)
    padMesh.position.set((padMinX + padMaxX) * 0.5, YARD_PAD_TOP_Y - 0.12, yardMidZ)
    padMesh.receiveShadow = true
    staticRoot.add(padMesh)
  }

  // 2. Sidings and their turnout ladders: rails, bed and sleepers along the real line (see yardTrackGraph.ts).
  // For `'through-reverse'` stations (e.g. Sargans), also continue Track 1 & Track 2 past the spline fold so
  // through tracks visibly carry on past the stop with zero buffer wall.
  const map = line ?? rigidYardLine(layout)
  const graph = yardTrackGraphFor(layout)
  if (options?.extraTracks) {
    const at = graph.sidings.length
    graph.sidings.push(...options.extraTracks.sidings)
    graph.turnouts.push(...options.extraTracks.turnouts.map((t) => ({ ...t, parent: t.parent + at, child: t.child + at })))
  }
  const throughContinuation =
    throughStartZ !== undefined ? { z0: throughStartZ - 2, z1: throughContinuationEndZ(layout, graph) } : undefined
  buildYardTrackGeometry(staticRoot, graph, map, mats, throughContinuation)

  if (layout.extraTrackLocalXs.length === 0 || options?.electric === false) return

  // 3. Wide European Steel Lattice Catenary Portal Gantries spanning ALL tracks (`01b-zurich-hb-tracks.jpg`!)
  const { gantryMinX, gantryMaxX, gantryZs } = computeYardGantryLayout(layout, { isHero: options?.isHero, endZ })
  const wireGeom = new THREE.BoxGeometry(0.035, 0.035, 1)
  for (const sd of graph.sidings) {
    for (const span of computeSupportedSidingWireSpans(sd.z0, sd.z1, gantryZs)) {
      const len = span.z1 - span.z0
      if (len <= 0) continue
      const wire = new THREE.Mesh(wireGeom, mats.ironMat)
      wire.scale.z = len
      wire.position.set(sd.x, 5.65, (span.z0 + span.z1) * 0.5)
      staticRoot.add(wire)
    }
  }
  const gantrySpan = gantryMaxX - gantryMinX
  const gantryMidX = (gantryMinX + gantryMaxX) * 0.5

  const colGeom = new THREE.BoxGeometry(0.32, 7.8, 0.32)
  const chordGeom = new THREE.BoxGeometry(gantrySpan + 0.5, 0.16, 0.22)
  const strutGeom = new THREE.BoxGeometry(0.08, 0.82, 0.10)
  const dropperGeom = new THREE.BoxGeometry(0.07, 0.86, 0.07)

  for (const gz of gantryZs) {
    const clear = options?.overheadFaces && yardOverheadPlan(options.overheadFaces, gz, layout.trackLocalXs, gantryMinX, gantryMaxX)
    if (clear) {
      for (const { x, anchorX, ceiling } of clear.hangers) {
        const top = ceiling - 0.05, bottom = x === anchorX ? 5.65 : 5.9, length = top - bottom
        const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.07, length, 0.07), mats.ironMat)
        hanger.position.set(anchorX, (top + bottom) / 2, gz)
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 0.3), mats.brushedSteelMat)
        bracket.position.set(anchorX, ceiling - 0.04, gz)
        if (x !== anchorX) {
          const arm = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x - anchorX) + 0.07, 0.12, 0.12), mats.brushedSteelMat)
          arm.position.set((x + anchorX) / 2, 5.9, gz)
          const dropper = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.25, 0.07), mats.ironMat)
          dropper.position.set(x, 5.775, gz)
          staticRoot.add(arm, dropper)
        }
        const insulator = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), mats.ironMat)
        insulator.position.set(x, Math.min(top - 0.12, bottom + 0.15), gz)
        staticRoot.add(hanger, bracket, insulator)
      }
      for (const portal of clear.portals) {
        for (const x of [portal.minX, portal.maxX]) {
          const col = new THREE.Mesh(colGeom, mats.ironMat); col.position.set(x, 3.75, gz); staticRoot.add(col)
        }
        const beamMin = Math.min(portal.minX, ...portal.tracks) - 0.25, beamMax = Math.max(portal.maxX, ...portal.tracks) + 0.25
        const width = beamMax - beamMin, mid = (beamMin + beamMax) / 2
        for (const y of [6.52, 7.30]) {
          const beam = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, 0.22), mats.brushedSteelMat); beam.position.set(mid, y, gz); staticRoot.add(beam)
        }
        for (let x = beamMin + 1.6; x <= beamMax - 1.2; x += 3.2) {
          const strut = new THREE.Mesh(strutGeom, mats.brushedSteelMat); strut.position.set(x, 6.91, gz); staticRoot.add(strut)
        }
        for (const x of portal.tracks) {
          const dropper = new THREE.Mesh(dropperGeom, mats.ironMat); dropper.position.set(x, 6.08, gz); staticRoot.add(dropper)
        }
      }
      continue
    }
    for (const cx of [gantryMinX, gantryMaxX]) {
      const col = new THREE.Mesh(colGeom, mats.ironMat)
      col.position.set(cx, 3.75, gz)
      staticRoot.add(col)
    }
    const botChord = new THREE.Mesh(chordGeom, mats.brushedSteelMat)
    botChord.position.set(gantryMidX, 6.52, gz)
    const topChord = new THREE.Mesh(chordGeom, mats.brushedSteelMat)
    topChord.position.set(gantryMidX, 7.30, gz)
    staticRoot.add(botChord, topChord)

    // Lattice verticals across the truss bridge
    const stepX = 3.2
    for (let lx = gantryMinX + 1.6; lx <= gantryMaxX - 1.2; lx += stepX) {
      const strut = new THREE.Mesh(strutGeom, mats.brushedSteelMat)
      strut.position.set(lx, 6.91, gz)
      staticRoot.add(strut)
    }
    // Contact-wire droppers above every track centerline
    for (const tx of layout.trackLocalXs) {
      const dr = new THREE.Mesh(dropperGeom, mats.ironMat)
      dr.position.set(tx, 6.08, gz)
      staticRoot.add(dr)
    }
  }
}

/** Friction buffer stops ending every track of a dead-end station: steel frame and a red-and-white beam. */
export function buildBufferStops(staticRoot: THREE.Group, trackXs: readonly number[], z: number, mats: YardArchitectMaterials): void {
  const postGeom = new THREE.BoxGeometry(0.26, 1.05, 0.26)
  const strutGeom = new THREE.BoxGeometry(0.18, 0.18, 2.2)
  const beamGeom = new THREE.BoxGeometry(2.7, 0.38, 0.32)
  const stripeGeom = new THREE.BoxGeometry(0.42, 0.39, 0.33)
  for (const tx of trackXs) {
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeom, mats.ironMat)
      post.position.set(tx + side * YARD_RAIL_HALF_GAUGE, 0.52, z)
      const strut = new THREE.Mesh(strutGeom, mats.ironMat)
      strut.position.set(tx + side * YARD_RAIL_HALF_GAUGE, 0.45, z + 1.0)
      strut.rotation.x = -0.42
      staticRoot.add(post, strut)
    }
    const beam = new THREE.Mesh(beamGeom, mats.signalRedMat ?? mats.ironMat)
    beam.position.set(tx, 1.05, z - 0.05)
    staticRoot.add(beam)
    for (const sx of [-0.85, 0, 0.85]) {
      const stripe = new THREE.Mesh(stripeGeom, mats.stoneMat)
      stripe.position.set(tx + sx, 1.05, z - 0.05)
      staticRoot.add(stripe)
    }
  }
}

/**
 * Build extra island / side platforms (Platform 2 & Platform 3) with stone/concrete coping,
 * weathered platform deck, bright tactile safety strips, end ramps, and platform lamp posts!
 */
export function buildExtraPlatforms(
  staticRoot: THREE.Group,
  layout: StationYardLayout,
  mats: YardArchitectMaterials,
  desc: StationDescriptor
): void {
  const isModernConcrete =
    desc.stationStyle === 'cn-hsr-canopy' ||
    desc.stationStyle === 'jp-concourse' ||
    desc.stationStyle === 'na-brick-hub'
  const isEdinburgh = desc.stationStyle === 'victorian-iron' || desc.stationId === 'edinburgh-waverley'
  const bodyMat = isModernConcrete ? mats.concreteArchMat : mats.stoneMat
  const deckMat = isModernConcrete ? mats.concreteArchMat : mats.timberDeckMat
  const edgeMat = isEdinburgh ? mats.limestoneMat : mats.safetyYellowMat

  for (const plat of layout.extraPlatforms) {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(plat.width, YARD_PLATFORM_TOP_Y + 0.9, plat.length),
      bodyMat
    )
    body.position.set(plat.centerX, (YARD_PLATFORM_TOP_Y - 0.9) * 0.5, plat.centerZ)
    body.receiveShadow = true
    staticRoot.add(body)

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(plat.width - 0.64, 0.045, plat.length - 1.0),
      deckMat
    )
    deck.position.set(plat.centerX, YARD_PLATFORM_TOP_Y + 0.015, plat.centerZ)
    deck.receiveShadow = true
    staticRoot.add(deck)

    // Safety strips on both faces for island platforms, or track-facing edge for side platforms
    const edgeSides = plat.isIsland ? [-1, 1] : [1]
    for (const es of edgeSides) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.036, plat.length - 0.8),
        edgeMat
      )
      strip.position.set(
        plat.centerX + es * (plat.width * 0.5 - 0.28),
        YARD_PLATFORM_TOP_Y + 0.022,
        plat.centerZ
      )
      staticRoot.add(strip)
    }

    // Sloped end ramps
    for (const endSign of layout.terminusEndZ === undefined ? [-1, 1] : [-1]) {
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(plat.width, 0.25, 5.0), bodyMat)
      ramp.position.set(
        plat.centerX,
        YARD_PLATFORM_TOP_Y * 0.45,
        plat.centerZ + endSign * (plat.length * 0.5 + 2.2)
      )
      ramp.rotation.x = endSign * 0.2
      staticRoot.add(ramp)
    }

    // Platform lamps (twin-globe dark Victorian posts at Edinburgh, sleek architectural posts elsewhere)
    const zMin = plat.centerZ - plat.length * 0.45
    const zMax = plat.centerZ + plat.length * 0.45
    for (let lz = zMin; lz <= zMax; lz += 22) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.10, 4.4, 8), mats.ironMat)
      post.position.set(plat.centerX, YARD_PLATFORM_TOP_Y + 2.2, lz)
      staticRoot.add(post)
      if (isEdinburgh) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.08), mats.ironMat)
        cross.position.set(plat.centerX, YARD_PLATFORM_TOP_Y + 4.35, lz)
        staticRoot.add(cross)
        for (const gx of [-0.36, 0.36]) {
          const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), mats.lampBulbMat)
          globe.position.set(plat.centerX + gx, YARD_PLATFORM_TOP_Y + 4.46, lz)
          staticRoot.add(globe)
        }
      } else {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.28), mats.lampBulbMat)
        lamp.position.set(plat.centerX, YARD_PLATFORM_TOP_Y + 4.42, lz)
        staticRoot.add(lamp)
      }
    }
  }
}

/**
 * Build real-photo-inspired Grand Train Sheds (`Gleishalle`, Edinburgh Valley Truss,
 * Sapporo Modern Concrete Concourse, NYC Art-Deco Train Hall) for Tier 3 Metropolitan Hubs!
 */
export function buildGrandTrainShed(
  staticRoot: THREE.Group,
  desc: StationDescriptor,
  layout: StationYardLayout,
  mats: YardArchitectMaterials
): void {
  if (!layout.hasGrandTrainShed) return

  const zMin = -152
  const zMax = 28
  const shedLen = zMax - zMin
  const shedMidZ = (zMin + zMax) * 0.5
  const minX = layout.shedSpanMinX
  const maxX = layout.shedSpanMaxX
  const spanW = maxX - minX
  const midX = (minX + maxX) * 0.5

  if (desc.stationStyle === 'cn-hsr-canopy') {
    // CHINA RAILWAY HSR HUB (`07-shanghai-hongqiao.jpg`: Shanghai Hongqiao, Beijing South, Lanzhou West, Harbin West):
    // Wide, bright white/silver modern arched steel-truss & skylight-strip HSR canopy, sleek high-ceiling
    // ribbed acoustic soffits, bright recessed LED light strips & slender paired silver columns!
    const fullMinX = Math.min(minX, layout.yardMinX + 1.0)
    const fullMaxX = Math.max(maxX, layout.yardMaxX - 0.2)
    const fullW = fullMaxX - fullMinX
    const fullMidX = (fullMinX + fullMaxX) * 0.5
    const eaveY = 7.4
    const archRise = 3.8
    const halfSpan = fullW * 0.5
    const segs = 10

    // Soaring bright silver-white shallow-arched steel space-frame trusses every 14 m
    for (let gz = zMin; gz <= zMax; gz += 14) {
      for (let s = 0; s < segs; s++) {
        const a0 = Math.PI - (s / segs) * Math.PI
        const a1 = Math.PI - ((s + 1) / segs) * Math.PI
        const x0 = fullMidX + Math.cos(a0) * halfSpan
        const y0 = eaveY + Math.sin(a0) * archRise
        const x1 = fullMidX + Math.cos(a1) * halfSpan
        const y1 = eaveY + Math.sin(a1) * archRise
        const segLen = Math.hypot(x1 - x0, y1 - y0)
        const angle = Math.atan2(y1 - y0, x1 - x0)

        const topChord = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.14, 0.26, 0.34), mats.cnCanopyWhiteMat)
        topChord.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5 + 0.32, gz)
        topChord.rotation.z = angle
        const botChord = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.12, 0.22, 0.26), mats.brushedSteelMat)
        botChord.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5 - 0.36, gz)
        botChord.rotation.z = angle
        staticRoot.add(topChord, botChord)
      }

      // Slender architectural silver-white V-columns along Platform 1 & extra platforms (offset cleanly off camera lane!)
      const p1ColX = layout.platformSide * (1.68 + 3.45)
      const colXs = [p1ColX, ...layout.extraPlatforms.map((p) => p.centerX)]
      for (const cx of colXs) {
        const normX = Math.max(-0.96, Math.min(0.96, (cx - fullMidX) / Math.max(1, halfSpan)))
        const roofY = eaveY + Math.sqrt(Math.max(0, 1 - normX * normX)) * archRise - 0.32
        const colH = roofY - YARD_PLATFORM_TOP_Y
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, colH, 10), mats.cnCanopyWhiteMat)
        col.position.set(cx, YARD_PLATFORM_TOP_Y + colH * 0.5, gz)
        const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.65, 0.76), mats.concreteArchMat)
        basePlinth.position.set(cx, YARD_PLATFORM_TOP_Y + 0.32, gz)
        staticRoot.add(col, basePlinth)
      }
    }

    // Bright alternating white aluminum cladding & wide daylight skylight strips along the arched roof
    for (let s = 0; s < segs; s++) {
      const a0 = Math.PI - (s / segs) * Math.PI
      const a1 = Math.PI - ((s + 1) / segs) * Math.PI
      const x0 = fullMidX + Math.cos(a0) * halfSpan
      const y0 = eaveY + Math.sin(a0) * archRise
      const x1 = fullMidX + Math.cos(a1) * halfSpan
      const y1 = eaveY + Math.sin(a1) * archRise
      const segLen = Math.hypot(x1 - x0, y1 - y0)
      const angle = Math.atan2(y1 - y0, x1 - x0)

      const isSkylight = s === 2 || s === 4 || s === 5 || s === 7
      const roofPanel = new THREE.Mesh(
        new THREE.BoxGeometry(segLen + 0.10, 0.10, shedLen),
        isSkylight ? mats.glassCanopyMat : mats.cnCanopyWhiteMat
      )
      roofPanel.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5 + 0.48, shedMidZ)
      roofPanel.rotation.z = angle
      staticRoot.add(roofPanel)
    }

    // Bright continuous longitudinal HSR LED light ribbons suspended over every platform
    const p1LightX = layout.platformSide * (1.68 + 2.70)
    const platXs = [p1LightX, ...layout.extraPlatforms.map((p) => p.centerX)]
    for (const px of platXs) {
      const lightRibbon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, shedLen - 10), mats.lampBulbMat)
      lightRibbon.position.set(px, eaveY - 0.15, shedMidZ)
      const fasciaBeam = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, shedLen - 8), mats.cnCanopyWhiteMat)
      fasciaBeam.position.set(px, eaveY + 0.02, shedMidZ)
      staticRoot.add(lightRibbon, fasciaBeam)
    }
    return
  }

  if (desc.stationStyle === 'jp-concourse') {
    // SAPPORO STATION (`04-sapporo-station-platforms.jpg`):
    // Elevated square light-grey concrete column grid, dark ribbed concourse roof deck,
    // crisp linear fluorescent ceiling light strips & yellow column safety bands!
    const deckY = 6.25
    const deckSpanMin = Math.min(minX, layout.yardMinX + 1.5)
    const deckSpanMax = Math.max(maxX, layout.yardMaxX - 0.5)
    const deckW = deckSpanMax - deckSpanMin
    const deckMidX = (deckSpanMin + deckSpanMax) * 0.5

    // Dark overhead structural concourse ceiling deck
    const ceilingDeck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.42, shedLen), mats.ironMat)
    ceilingDeck.position.set(deckMidX, deckY + 0.28, shedMidZ)
    staticRoot.add(ceilingDeck)

    // Upper light architectural concrete deck parapet/frieze visible from exterior
    const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(deckW + 0.6, 1.15, shedLen + 0.6), mats.concreteArchMat)
    upperDeck.position.set(deckMidX, deckY + 1.02, shedMidZ)
    staticRoot.add(upperDeck)

    // Transverse structural steel roof girders every 12 m
    for (let gz = zMin + 4; gz <= zMax - 4; gz += 12) {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.48, 0.34), mats.ironMat)
      girder.position.set(deckMidX, deckY - 0.08, gz)
      staticRoot.add(girder)
    }

    // Square light-grey concrete columns marching down ALL 3 platforms (`04-sapporo-station-platforms.jpg`!)
    const p1CenterX = layout.platformSide * (1.68 + 2.7)
    const platformColXs = [p1CenterX, ...layout.extraPlatforms.map((p) => p.centerX)]
    for (const px of platformColXs) {
      // Bright linear LED ceiling light trough along platform centerline
      const lightStrip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, shedLen - 8), mats.lampBulbMat)
      lightStrip.position.set(px, deckY - 0.16, shedMidZ)
      staticRoot.add(lightStrip)

      for (let cz = zMin + 8; cz <= zMax - 8; cz += 14) {
        // Keep central Platform 1 camera/window lane clean around z = +10..+24 by offsetting column slightly off center
        const colX = px === p1CenterX ? px + layout.platformSide * 0.32 : px
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.68, deckY - YARD_PLATFORM_TOP_Y, 0.68), mats.concreteArchMat)
        col.position.set(colX, YARD_PLATFORM_TOP_Y + (deckY - YARD_PLATFORM_TOP_Y) * 0.5, cz)
        staticRoot.add(col)

        // Subtle dark lower kick-plinth + yellow safety band matching Sapporo pillars
        const kick = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.58, 0.72), mats.stoneMat)
        kick.position.set(colX, YARD_PLATFORM_TOP_Y + 0.29, cz)
        const safetyBand = new THREE.Mesh(new THREE.BoxGeometry(0.73, 0.12, 0.73), mats.safetyYellowMat)
        safetyBand.position.set(colX, YARD_PLATFORM_TOP_Y + 1.55, cz)
        staticRoot.add(kick, safetyBand)
      }
    }
    return
  }

  if (desc.stationStyle === 'na-brick-hub') {
    // NORTH AMERICAN BRICK & STEEL-CANOPY HUB (`09-seattle-king-street.jpg` & `10-boston-south-station.jpg`):
    // Warm brick/masonry concourse facade header wall + optional King Street/South Station brick clocktower,
    // bold brick-red/burgundy steel H-columns supporting corrugated dark-steel platform canopies & linear fluorescent troughs!
    const canopyY = 5.35
    const p1CenterX = layout.platformSide * (1.68 + 2.7)
    const platXs = [p1CenterX, ...layout.extraPlatforms.map((p) => p.centerX)]

    for (const px of platXs) {
      const isP1 = px === p1CenterX
      const colX = isP1 ? px + layout.platformSide * 0.52 : px
      // Corrugated steel/concrete platform umbrella canopy roof over each platform
      const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.26, shedLen), mats.brushedSteelMat)
      canopyRoof.position.set(px, canopyY + 0.16, shedMidZ)
      const fasciaTrim = new THREE.Mesh(new THREE.BoxGeometry(5.65, 0.32, shedLen), mats.ironMat)
      fasciaTrim.position.set(px, canopyY + 0.34, shedMidZ)
      const lightTrough = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, shedLen - 10), mats.lampBulbMat)
      lightTrough.position.set(px - (isP1 ? layout.platformSide * 0.55 : 0), canopyY - 0.02, shedMidZ)
      staticRoot.add(canopyRoof, fasciaTrim, lightTrough)

      // Signature burgundy/brick-red steel H-columns with flared haunch brackets (`10-boston-south-station.jpg`!)
      for (let cz = zMin + 6; cz <= zMax - 6; cz += 12) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.36, canopyY - YARD_PLATFORM_TOP_Y, 0.36), mats.brickFacadeMat)
        col.position.set(colX, YARD_PLATFORM_TOP_Y + (canopyY - YARD_PLATFORM_TOP_Y) * 0.5, cz)
        const capCollar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), mats.limestoneMat)
        capCollar.position.set(colX, canopyY - 0.65, cz)
        const crossArm = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.28, 0.26), mats.brushedSteelMat)
        crossArm.position.set(px, canopyY - 0.14, cz)
        staticRoot.add(col, capCollar, crossArm)
      }
    }

    // The Penn deck contains the platforms. An outdoor clock tower would pierce it.
    if (desc.stationId === 'new-york-penn') return

    // Monumental warm-brick concourse header wall & classic North American brick clocktower (`09-seattle-king-street.jpg`!)
    const hSign = Math.sign(layout.houseLocalX) || layout.platformSide
    const headerX = layout.houseLocalX - hSign * 2.2
    const brickConcourse = new THREE.Mesh(new THREE.BoxGeometry(4.6, 10.2, 68.0), mats.brickFacadeMat)
    brickConcourse.position.set(headerX, 5.1, -18.0)
    brickConcourse.receiveShadow = true
    const stoneCornice = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.72, 68.6), mats.limestoneMat)
    stoneCornice.position.set(headerX, 10.35, -18.0)
    staticRoot.add(brickConcourse, stoneCornice)

    // Illuminated arched concourse windows along the brick headhouse facade
    for (let wz = -44; wz <= 8; wz += 10.4) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(4.82, 3.2, 3.6), mats.villageWindowMat)
      win.position.set(headerX, 5.2, wz)
      staticRoot.add(win)
    }

    // Iconic tall brick clocktower framing the platform skyline (`09-seattle-king-street.jpg`!)
    const towerX = headerX + hSign * 2.4
    const towerZ = -6.0
    const towerShaft = new THREE.Mesh(new THREE.BoxGeometry(5.6, 26.0, 5.6), mats.brickFacadeMat)
    towerShaft.position.set(towerX, 13.0, towerZ)
    const towerTrim = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.65, 6.1), mats.limestoneMat)
    towerTrim.position.set(towerX, 22.8, towerZ)
    const towerSpire = new THREE.Mesh(new THREE.ConeGeometry(4.3, 8.2, 4), mats.ironMat)
    towerSpire.rotation.y = Math.PI * 0.25
    towerSpire.position.set(towerX, 30.0, towerZ)
    staticRoot.add(towerShaft, towerTrim, towerSpire)

    // Clock dials facing both platform side and track axis
    const faceOffset = 2.86
    const faceToTrack = new THREE.Mesh(new THREE.CircleGeometry(1.45, 20), mats.clockMat)
    faceToTrack.position.set(towerX - hSign * faceOffset, 21.0, towerZ)
    faceToTrack.rotation.y = hSign > 0 ? -Math.PI * 0.5 : Math.PI * 0.5
    const faceFront = new THREE.Mesh(new THREE.CircleGeometry(1.45, 20), mats.clockMat)
    faceFront.position.set(towerX, 21.0, towerZ + faceOffset)
    staticRoot.add(faceToTrack, faceFront)
    return
  }

  if (desc.stationStyle === 'victorian-iron') {
    // EDINBURGH WAVERLEY (`02-edinburgh-waverley-platforms.jpg`):
    // Wide dark Victorian iron-and-glass ridge-and-furrow valley train shed spanning ALL 6 tracks
    // + towering dark Scottish sandstone valley retaining walls (side-symmetric for ANY platformSide!)
    const fullMinX = layout.yardMinX + 0.8
    const fullMaxX = layout.yardMaxX - 0.2
    const fullW = fullMaxX - fullMinX
    const fullMidX = (fullMinX + fullMaxX) * 0.5
    const trussY = 8.4

    const p1EdgeX = layout.platformSide > 0 ? fullMaxX - 0.4 : fullMinX + 0.4
    const colXs = [p1EdgeX, ...layout.extraPlatforms.map((p) => p.centerX), layout.platformSide > 0 ? fullMinX + 0.4 : fullMaxX - 0.4]

    // Transverse Victorian iron truss beams every 14 m
    for (let gz = zMin; gz <= zMax; gz += 14) {
      const botBeam = new THREE.Mesh(new THREE.BoxGeometry(fullW, 0.28, 0.24), mats.ironMat)
      botBeam.position.set(fullMidX, trussY, gz)
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(fullW, 0.24, 0.22), mats.ironMat)
      topBeam.position.set(fullMidX, trussY + 1.35, gz)
      staticRoot.add(botBeam, topBeam)

      // Lattice struts inside truss
      for (let lx = fullMinX + 2.5; lx <= fullMaxX - 2.0; lx += 4.2) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.35, 0.12), mats.ironMat)
        st.position.set(lx, trussY + 0.68, gz)
        staticRoot.add(st)
      }

      // Slender cast-iron support columns on Platform 1 outer edge & Island Platforms 2 & 3
      for (const cx of colXs) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, trussY - YARD_PLATFORM_TOP_Y + 0.9, 8), mats.ironMat)
        col.position.set(cx, (trussY + 0.3) * 0.5, gz)
        staticRoot.add(col)
      }
    }

    // Triple longitudinal pitched glass-and-iron skylight monitors
    const bayCount = 3
    const bayW = fullW / bayCount
    for (let bi = 0; bi < bayCount; bi++) {
      const bx = fullMinX + (bi + 0.5) * bayW
      const slopeW = bayW * 0.54
      for (const sSign of [-1, 1]) {
        const glassPane = new THREE.Mesh(new THREE.BoxGeometry(slopeW, 0.08, shedLen), mats.glassCanopyMat)
        glassPane.position.set(bx + sSign * (bayW * 0.24), trussY + 2.05, shedMidZ)
        glassPane.rotation.z = -sSign * 0.24
        staticRoot.add(glassPane)
      }
      const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, shedLen), mats.ironMat)
      ridgeBeam.position.set(bx, trussY + 2.68, shedMidZ)
      staticRoot.add(ridgeBeam)
    }

    // Iconic Scottish sandstone valley retaining walls framing BOTH sides of Waverley Valley!
    for (const wallX of [layout.yardMaxX + 12.5, layout.yardMinX - 4.2]) {
      const retWall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 13.5, shedLen + 70), mats.stoneMat)
      retWall.position.set(wallX, 5.8, shedMidZ - 10)
      retWall.receiveShadow = true
      const coping = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.65, shedLen + 72), mats.limestoneMat)
      coping.position.set(wallX, 12.7, shedMidZ - 10)
      staticRoot.add(retWall, coping)
    }
    return
  }

  // ZÜRICH HB / WIEN / BUDAPEST `swiss-gleishalle`, PARIS GARE DE LYON `paris-vault`, & REGIONAL HUBS (`granite-terminal`):
  // Soaring vaulted steel-and-glass parabolic barrel arch train shed spanning Platforms 1..2 & Tracks 1..4!
  const isParis = desc.stationStyle === 'paris-vault'
  const springY = isParis ? 6.4 : 5.6
  const archRise = isParis ? 8.4 : 7.0
  const halfSpan = spanW * 0.5
  const archSegs = 12
  const ribMat = isParis ? mats.parisSteelMat : mats.ironMat
  const pierMat = isParis ? mats.limestoneMat : mats.stoneMat

  // Outer stone/limestone flank colonnade piers along the vault springlines (keeping Platform 1 completely open!)
  const ribZs: number[] = []
  for (let gz = zMin; gz <= zMax; gz += 12) {
    ribZs.push(gz)
  }

  for (const gz of ribZs) {
    for (const edgeX of [minX, maxX]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.68, springY + 0.6, 0.72), pierMat)
      pier.position.set(edgeX, springY * 0.5, gz)
      staticRoot.add(pier)
    }

    // Segmented parabolic steel arch rib (Paris Gare de Lyon uses deeper double-chord lattice iron arches!)
    for (let s = 0; s < archSegs; s++) {
      const a0 = Math.PI - (s / archSegs) * Math.PI
      const a1 = Math.PI - ((s + 1) / archSegs) * Math.PI
      const x0 = midX + Math.cos(a0) * halfSpan
      const y0 = springY + Math.sin(a0) * archRise
      const x1 = midX + Math.cos(a1) * halfSpan
      const y1 = springY + Math.sin(a1) * archRise
      const segLen = Math.hypot(x1 - x0, y1 - y0)
      const angle = Math.atan2(y1 - y0, x1 - x0)

      const ribSeg = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.14, isParis ? 0.42 : 0.34, 0.28), ribMat)
      ribSeg.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, gz)
      ribSeg.rotation.z = angle
      staticRoot.add(ribSeg)

      if (isParis && s >= 1 && s <= archSegs - 2) {
        const innerChord = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.10, 0.20, 0.22), ribMat)
        innerChord.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5 - 0.72, gz)
        innerChord.rotation.z = angle
        staticRoot.add(innerChord)
      }
    }

    // Slender horizontal iron tension tie-rod
    const tieRod = new THREE.Mesh(new THREE.BoxGeometry(spanW - 0.8, 0.08, 0.08), ribMat)
    tieRod.position.set(midX, springY + 1.25, gz)
    staticRoot.add(tieRod)
  }

  // Longitudinal steel purlins + vaulted curved glass skylight roof strips + opaque zinc/slate outer flanks!
  for (let s = 0; s < archSegs; s++) {
    const a0 = Math.PI - (s / archSegs) * Math.PI
    const a1 = Math.PI - ((s + 1) / archSegs) * Math.PI
    const x0 = midX + Math.cos(a0) * halfSpan
    const y0 = springY + Math.sin(a0) * archRise
    const x1 = midX + Math.cos(a1) * halfSpan
    const y1 = springY + Math.sin(a1) * archRise
    const segLen = Math.hypot(x1 - x0, y1 - y0)
    const angle = Math.atan2(y1 - y0, x1 - x0)

    const isSkylight = isParis ? s >= 2 && s <= archSegs - 3 : s >= 3 && s <= archSegs - 4
    const roofPanel = new THREE.Mesh(
      new THREE.BoxGeometry(segLen + 0.12, 0.09, shedLen),
      isSkylight ? mats.glassCanopyMat : isParis ? mats.parisSteelMat : mats.roofSnowMat
    )
    roofPanel.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5 + 0.18, shedMidZ)
    roofPanel.rotation.z = angle
    staticRoot.add(roofPanel)

    // Longitudinal iron purlin at each vault joint
    const purlin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, shedLen), ribMat)
    purlin.position.set(x0, y0, shedMidZ)
    staticRoot.add(purlin)
  }

  // Iconic grand arched glazed end-gable fanlight screens at zMax (+28) and zMin (-152) + hanging clocks!
  for (const endZ of [zMax, zMin]) {
    const transom = new THREE.Mesh(new THREE.BoxGeometry(spanW, 0.34, 0.30), ribMat)
    transom.position.set(midX, springY + 0.1, endZ)
    staticRoot.add(transom)
    for (let m = 1; m < 8; m++) {
      const frac = m / 8
      const mx = minX + frac * spanW
      const normX = (mx - midX) / halfSpan
      const archY = springY + Math.sqrt(Math.max(0, 1 - normX * normX)) * archRise
      const h = archY - springY
      if (h > 0.6) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, 0.16), ribMat)
        mullion.position.set(mx, springY + h * 0.5, endZ)
        staticRoot.add(mullion)
      }
    }
  }

  // Iconic illuminated hanging station clock right under the front arch (z = +20, clear of track!)
  // At Paris Gare de Lyon (`08-paris-gare-de-lyon.jpg`), mount an ornate larger hall clock + warm amber Hall 1 accent!
  const clockX = layout.platformSide * 4.35
  const clockR = isParis ? 0.88 : 0.68
  const clockY = isParis ? 6.45 : 6.0
  const clockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.6, 6), ribMat)
  clockPole.position.set(clockX, clockY + 1.8, 20.0)
  const clockCase = new THREE.Mesh(new THREE.CylinderGeometry(clockR, clockR, 0.24, 18), ribMat)
  clockCase.rotation.x = Math.PI * 0.5
  clockCase.position.set(clockX, clockY, 20.0)
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(clockR * 0.88, 18), mats.clockMat)
  clockFace.position.set(clockX, clockY, 20.13)
  const clockFaceBack = new THREE.Mesh(new THREE.CircleGeometry(clockR * 0.88, 18), mats.clockMat)
  clockFaceBack.rotation.y = Math.PI
  clockFaceBack.position.set(clockX, clockY, 19.87)
  staticRoot.add(clockPole, clockCase, clockFace, clockFaceBack)
}

/**
 * Historic rough-dressed Norwegian granite/ashlar stone Bergen Station terminal modeled directly
 * from `03-bergen-stasjon.jpg`: twin steep slate hipped corner pavilions, monumental central stone
 * gable with iconic semicircular arched glazed clock window & arched ground-floor portals!
 */
export function buildBergenGraniteTerminal(
  staticRoot: THREE.Group,
  localX: number,
  groundY: number,
  mats: YardArchitectMaterials
): void {
  const bldg = new THREE.Group()
  const facingSign = localX > 0 ? -1 : 1
  bldg.position.set(localX + (localX > 0 ? 3.2 : 0), groundY, -8.0)
  // Face toward the parallel tracks (`+X` when on `-X` side, `-X` when on `+X` side)!
  if (facingSign < 0) {
    bldg.rotation.y = Math.PI
  }

  // 1. Main rough-dressed dark Norwegian granite body (36 m long along tracks × 11.5 m deep × 8.8 m tall)
  const mainWall = new THREE.Mesh(new THREE.BoxGeometry(11.0, 8.8, 36.0), mats.stoneMat)
  mainWall.position.set(0, 4.4, 0)
  mainWall.receiveShadow = true
  bldg.add(mainWall)

  // Steep Nordic slate pitched main roof
  const roofSlopeW = 7.4
  for (const rSign of [-1, 1]) {
    const slope = new THREE.Mesh(new THREE.BoxGeometry(roofSlopeW, 0.36, 36.8), mats.roofSnowMat)
    slope.position.set(rSign * 2.95, 11.2, 0)
    slope.rotation.z = -rSign * 0.72
    bldg.add(slope)
  }

  // 2. Twin projecting granite corner pavilions with steep pyramidal slate hipped roofs (`03-bergen-stasjon.jpg`!)
  for (const endZ of [-14.2, 14.2]) {
    const pav = new THREE.Mesh(new THREE.BoxGeometry(13.2, 10.2, 10.6), mats.stoneMat)
    pav.position.set(0.7, 5.1, endZ)
    bldg.add(pav)
    const hipRoof = new THREE.Mesh(new THREE.ConeGeometry(8.6, 6.8, 4), mats.roofSnowMat)
    hipRoof.rotation.y = Math.PI * 0.25
    hipRoof.position.set(0.7, 13.5, endZ)
    bldg.add(hipRoof)
  }

  // 3. Monumental central projecting granite gable with iconic semicircular arched glazed window & clock!
  const gableBase = new THREE.Mesh(new THREE.BoxGeometry(12.6, 10.6, 11.4), mats.stoneMat)
  gableBase.position.set(0.6, 5.3, 0)
  bldg.add(gableBase)

  const gablePeak = new THREE.Mesh(new THREE.ConeGeometry(6.8, 4.8, 4), mats.stoneMat)
  gablePeak.rotation.y = Math.PI * 0.25
  gablePeak.scale.set(0.45, 1.0, 1.18)
  gablePeak.position.set(5.4, 12.6, 0)
  bldg.add(gablePeak)

  // Iconic giant semicircular arched glazed window facing +X toward the platforms
  const archFrame = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 3.85, 0.45, 18, 1, false, 0, Math.PI), mats.ironMat)
  archFrame.rotation.z = Math.PI * 0.5
  archFrame.position.set(6.85, 6.2, 0)
  bldg.add(archFrame)

  const archGlass = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.55, 0.36, 18, 1, false, 0, Math.PI), mats.villageWindowMat)
  archGlass.rotation.z = Math.PI * 0.5
  archGlass.position.set(6.92, 6.2, 0)
  bldg.add(archGlass)

  // Illuminated white station clock centered inside the glazed Bergen arch!
  const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.28, 18), mats.ironMat)
  clockRim.rotation.z = Math.PI * 0.5
  clockRim.position.set(7.14, 7.65, 0)
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.78, 18), mats.clockMat)
  clockFace.rotation.y = Math.PI * 0.5
  clockFace.position.set(7.29, 7.65, 0)
  bldg.add(clockRim, clockFace)

  // Rhythmic rows of warm glowing stone-framed windows along the granite wings
  for (const wz of [-15.8, -12.6, -8.2, 8.2, 12.6, 15.8]) {
    for (const wy of [2.6, 6.4]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.85, 1.25), mats.villageWindowMat)
      win.position.set(7.28, wy, wz)
      bldg.add(win)
    }
  }

  staticRoot.add(bldg)
}

/**
 * Crisp backlit Japanese bilingual departure board (`04-sapporo-station-platforms.jpg`)
 * featuring backlit `1 | 2` track numbers, central clock dial, LED departures & yellow wayfinding sign!
 */
export function createSapporoDepartureBoardTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 384
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  // Deep charcoal-navy enclosure
  ctx.fillStyle = '#0e1622'
  ctx.fillRect(0, 0, 1024, 384)

  // Left track number box `1` & Right track number box `2`
  ctx.fillStyle = '#1b2c46'
  ctx.fillRect(16, 18, 128, 224)
  ctx.fillRect(880, 18, 128, 224)
  ctx.strokeStyle = '#6d8cb8'
  ctx.lineWidth = 4
  ctx.strokeRect(16, 18, 128, 224)
  ctx.strokeRect(880, 18, 128, 224)

  ctx.fillStyle = '#ffffff'
  ctx.font = '700 112px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('1', 80, 134)
  ctx.fillText('2', 944, 134)

  // Left & Right navy departure display panels
  ctx.fillStyle = '#132238'
  ctx.fillRect(156, 18, 300, 224)
  ctx.fillRect(568, 18, 300, 224)

  // Header strip
  ctx.fillStyle = '#1d365c'
  ctx.fillRect(156, 18, 300, 44)
  ctx.fillRect(568, 18, 300, 44)
  ctx.fillStyle = '#e8f1ff'
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText('← 1番線  Departure', 170, 40)
  ctx.fillText('Departure  2番線 →', 584, 40)

  // Crisp amber/emerald LED departure rows
  ctx.font = '600 24px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillStyle = '#79e27e'
  ctx.fillText('特急 EC 01', 170, 102)
  ctx.fillStyle = '#ffd068'
  ctx.fillText('10:22  Sapporo-Kita', 170, 146)
  ctx.fillStyle = '#ff8b5a'
  ctx.fillText('普通 16両  10:38 Otaru', 170, 198)

  ctx.fillStyle = '#79e27e'
  ctx.fillText('快速 Rapid', 584, 102)
  ctx.fillStyle = '#ffd068'
  ctx.fillText('10:19  New Chitose', 584, 146)
  ctx.fillStyle = '#ff8b5a'
  ctx.fillText('普通 6両   10:31 Teine', 584, 198)

  // Central backlit white clock face
  ctx.fillStyle = '#eef3fa'
  ctx.beginPath()
  ctx.arc(512, 128, 48, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#1b2738'
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(512, 128)
  ctx.lineTo(512, 92)
  ctx.moveTo(512, 128)
  ctx.lineTo(540, 138)
  ctx.stroke()

  // Iconic bright yellow Japanese station wayfinding bar below!
  ctx.fillStyle = '#f2c938'
  ctx.fillRect(156, 260, 712, 102)
  ctx.fillStyle = '#12161c'
  ctx.textAlign = 'center'
  ctx.font = '700 34px -apple-system, BlinkMacSystemFont, sans-serif'
  ctx.fillText('↓ 西改札口  West Gates    |    東改札口  East Gates →', 512, 314)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.flipY = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}
