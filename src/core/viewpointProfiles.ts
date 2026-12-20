import type { CameraMode } from '../store/trainStore'

/**
 * Explicit viewpoint quality & visibility profiles across the three major camera domains:
 * - `window`: seated first-person cabin interior looking out through the carriage windows.
 * - `exterior`: full 16-car consist & panoramic far-landscape exterior camera.
 * - `platform`: trackside / station-platform ground-level viewpoint overlooking the consist.
 *
 * HARD INVARIANT — Single Source of Truth for World Placement Metadata:
 * Viewpoint profiles ONLY control visibility flags, LOD/shadow hints, and fade transitions.
 * They NEVER alter world position, rotation, scale, footprint, or deterministic seed of any
 * building, road, tree, station, or prop.
 */
export type ViewpointProfileId = 'window' | 'exterior' | 'platform'

export interface ViewpointFadeTimings {
  /** Fade-out duration (ms) from 0 -> peak opacity before the atomic camera & profile swap. */
  readonly fadeOutMs: number
  /** Peak-opacity hold (ms) allowing 1 rendered frame in the new viewpoint before fading in. */
  readonly holdMs: number
  /** Fade-in duration (ms) from peak opacity -> 0 revealing the settled viewpoint. */
  readonly fadeInMs: number
  /** Total cross-viewpoint fade duration (ms). Stays within 180–250 ms. */
  readonly totalMs: number
}

export interface ViewpointVisibilityFlags {
  /** Detailed interior furniture, seats, beds, tables, booths, counters on active coach. */
  readonly showCabinInterior: boolean
  /** Mounted diegetic cabin props (tea service, journal, lantern, gramophone, fern, blanket). */
  readonly showCabinProps: boolean
  /** Window shades, roller blinds & berth privacy curtains inside active coach. */
  readonly showCabinCurtains: boolean
  /** Interior SBB passenger information ceiling display. */
  readonly showCabinPidDisplay: boolean
  /**
   * Drive non-zero intensity on the permanent interior light rig.
   * Note: Lights always remain mounted & visible=true to avoid WebGPU LightsNode recompiles.
   */
  readonly enableInteriorLightIntensity: boolean
  /** Under-chassis air-suspension bogie frames (hidden beneath solid cabin floor in `window`). */
  readonly showExteriorBogies: boolean
  /** Upper-roof exterior pantographs & roof pods (unseen from inside the cabin). */
  readonly showExteriorRoofEquipment: boolean
  /** Spinning under-car bogie wheelsets (hidden under solid floor in `window`). */
  readonly showExteriorWheelsets: boolean
  /** Mirrored Car 16 rear power car (unseen from Car 02–07 window seat). */
  readonly showRearLocomotive: boolean
  /** Full 16-car consist out to the tail car (vs nearby curved-track coaches in `window`). */
  readonly showFullConsist: boolean
  /** Maximum distance (m) from camera to keep exterior instanced coaches drawn. */
  readonly maxCoachDistanceM: number
  /** Near trackside blade-grass & micro ground detail when camera is near track level. */
  readonly showNearGroundDetail: boolean
  /** Far concentric terrain rings, horizon bands, and distant city skylines. */
  readonly showFarLandscape: boolean
}

export interface ViewpointLodHints {
  /** Minimum camera near-clip plane (m) for this viewpoint. */
  readonly cameraNearMinM: number
  /** Maximum camera near-clip plane (m) for this viewpoint. */
  readonly cameraNearMaxM: number
  /** Base 3-cascade CSM split distances (m) before far-zoom extension. */
  readonly shadowSplitsM: readonly [number, number, number]
  /** Maximum CSM reach (m) when zoomed out in this viewpoint. */
  readonly shadowMaxFarM: number
  /** Frames between CSM cascade updates `[near, mid, far]`. */
  readonly shadowUpdateEvery: readonly [number, number, number]
  /** Structure shadow caster reach behind trainS (m). */
  readonly structureShadowBackM: number
  /** Structure shadow caster reach ahead of trainS (m). */
  readonly structureShadowAheadM: number
  /** Analytical far-grounding factor beyond Cascade 2. */
  readonly farGroundingStrength: number
  /**
   * Optional read-only foliage LOD scale hint (`1.0` = neutral near focus; `>1` relaxes near tier
   * from high aerial exterior views). NEVER changes tree position, rotation, scale, or seed.
   */
  readonly foliageLodScale: number
  /** Camera distance (m) beyond which near-field blade grass is hidden for exterior budget. */
  readonly farDetailCullDistanceM: number
}

export interface ViewpointProfile {
  readonly id: ViewpointProfileId
  readonly label: string
  readonly visibility: Readonly<ViewpointVisibilityFlags>
  readonly lod: Readonly<ViewpointLodHints>
  readonly fade: Readonly<ViewpointFadeTimings>
}

export const VIEWPOINT_FADE_TIMINGS: Readonly<ViewpointFadeTimings> = Object.freeze({
  fadeOutMs: 105,
  holdMs: 18,
  fadeInMs: 115,
  totalMs: 238
})

export const VIEWPOINT_REDUCED_MOTION_FADE_TIMINGS: Readonly<ViewpointFadeTimings> = Object.freeze({
  fadeOutMs: 0,
  holdMs: 0,
  fadeInMs: 0,
  totalMs: 0
})

export const VIEWPOINT_PROFILES: Readonly<Record<ViewpointProfileId, ViewpointProfile>> = Object.freeze({
  window: Object.freeze({
    id: 'window',
    label: 'Window',
    visibility: Object.freeze({
      showCabinInterior: true,
      showCabinProps: true,
      showCabinCurtains: true,
      showCabinPidDisplay: true,
      enableInteriorLightIntensity: true,
      showExteriorBogies: false,
      showExteriorRoofEquipment: false,
      showExteriorWheelsets: false,
      showRearLocomotive: false,
      showFullConsist: false,
      maxCoachDistanceM: 115,
      showNearGroundDetail: true,
      showFarLandscape: true
    }),
    lod: Object.freeze({
      cameraNearMinM: 0.09,
      cameraNearMaxM: 0.12,
      shadowSplitsM: [35, 120, 300] as const,
      shadowMaxFarM: 300,
      shadowUpdateEvery: [1, 4, 8] as const,
      structureShadowBackM: 150,
      structureShadowAheadM: 150,
      farGroundingStrength: 0.08,
      foliageLodScale: 1.0,
      farDetailCullDistanceM: Number.POSITIVE_INFINITY
    }),
    fade: VIEWPOINT_FADE_TIMINGS
  }),
  exterior: Object.freeze({
    id: 'exterior',
    label: 'Exterior',
    visibility: Object.freeze({
      showCabinInterior: false,
      showCabinProps: false,
      showCabinCurtains: false,
      showCabinPidDisplay: false,
      enableInteriorLightIntensity: false,
      showExteriorBogies: true,
      showExteriorRoofEquipment: true,
      showExteriorWheelsets: true,
      showRearLocomotive: true,
      showFullConsist: true,
      maxCoachDistanceM: Number.POSITIVE_INFINITY,
      showNearGroundDetail: false,
      showFarLandscape: true
    }),
    lod: Object.freeze({
      cameraNearMinM: 0.12,
      cameraNearMaxM: 2.8,
      shadowSplitsM: [35, 120, 300] as const,
      shadowMaxFarM: 420,
      shadowUpdateEvery: [1, 1, 2] as const,
      structureShadowBackM: 325,
      structureShadowAheadM: 185,
      farGroundingStrength: 0.14,
      foliageLodScale: 1.15,
      farDetailCullDistanceM: 150
    }),
    fade: VIEWPOINT_FADE_TIMINGS
  }),
  platform: Object.freeze({
    id: 'platform',
    label: 'Platform',
    visibility: Object.freeze({
      showCabinInterior: false,
      showCabinProps: false,
      showCabinCurtains: false,
      showCabinPidDisplay: false,
      enableInteriorLightIntensity: false,
      showExteriorBogies: true,
      showExteriorRoofEquipment: true,
      showExteriorWheelsets: true,
      showRearLocomotive: true,
      showFullConsist: true,
      maxCoachDistanceM: Number.POSITIVE_INFINITY,
      showNearGroundDetail: true,
      showFarLandscape: true
    }),
    lod: Object.freeze({
      cameraNearMinM: 0.1,
      cameraNearMaxM: 0.35,
      shadowSplitsM: [35, 110, 260] as const,
      shadowMaxFarM: 280,
      shadowUpdateEvery: [1, 2, 4] as const,
      structureShadowBackM: 240,
      structureShadowAheadM: 200,
      farGroundingStrength: 0.12,
      foliageLodScale: 1.0,
      farDetailCullDistanceM: Number.POSITIVE_INFINITY
    }),
    fade: VIEWPOINT_FADE_TIMINGS
  })
})

export const ALL_VIEWPOINT_PROFILE_IDS: readonly ViewpointProfileId[] = Object.freeze([
  'window',
  'exterior',
  'platform'
])

export function getViewpointProfile(id: ViewpointProfileId): ViewpointProfile {
  return VIEWPOINT_PROFILES[id]
}

export function resolveViewpointProfileId(
  cameraMode: CameraMode,
  options?: { isPlatformView?: boolean }
): ViewpointProfileId {
  if (options?.isPlatformView) return 'platform'
  return cameraMode === 'exterior' ? 'exterior' : 'window'
}

export function resolveCameraModeForProfile(profileId: ViewpointProfileId): CameraMode {
  return profileId === 'window' ? 'window' : 'exterior'
}

/**
 * Returns true when transitioning between two distinct major viewpoints
 * (`WINDOW` <-> `EXTERIOR` <-> `PLATFORM`), which must perform a calm fade-out ->
 * atomic instant switch at peak opacity -> fade-in rather than gliding through walls.
 *
 * Returns false for intra-mode movements (seat switching, coach switching, 360° look
 * inside `WINDOW`, or orbiting inside `EXTERIOR`), which stay smooth without any fade veil.
 */
export function isCrossModeTransition(
  from: ViewpointProfileId,
  to: ViewpointProfileId
): boolean {
  return from !== to
}

/**
 * Returns true when staying within the same major viewpoint (seat switching, coach switching,
 * 360° freelook, or exterior yaw orbit).
 */
export function isIntraModeTransition(
  from: ViewpointProfileId,
  to: ViewpointProfileId
): boolean {
  return from === to
}

export function resolveEffectiveFadeTimings(
  profile: ViewpointProfile,
  prefersReducedMotion = false
): ViewpointFadeTimings {
  return prefersReducedMotion ? VIEWPOINT_REDUCED_MOTION_FADE_TIMINGS : profile.fade
}

export function detectPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

/**
 * Canonical world-placement metadata record used to assert the single-source-of-truth invariant
 * across `window`, `exterior`, and `platform` viewpoint profiles.
 */
export interface WorldPlacementMetadata {
  readonly id: string
  readonly kind: 'building' | 'road' | 'tree' | 'station' | 'prop'
  readonly position: readonly [number, number, number]
  readonly rotation: readonly [number, number, number]
  readonly scale: readonly [number, number, number]
  readonly footprint: readonly [number, number]
  readonly seed: number
}

export interface WorldPlacementDrift {
  readonly id: string
  readonly field: 'missing' | 'kind' | 'position' | 'rotation' | 'scale' | 'footprint' | 'seed'
  readonly detail: string
}

/**
 * Compare two world-placement snapshots taken under different viewpoint profiles and return any
 * drift in `position`, `rotation`, `scale`, `footprint`, or deterministic `seed`.
 */
export function diffWorldPlacementMetadata(
  baseline: readonly WorldPlacementMetadata[],
  candidate: readonly WorldPlacementMetadata[],
  epsilon = 1e-5
): WorldPlacementDrift[] {
  const drifts: WorldPlacementDrift[] = []
  const byId = new Map<string, WorldPlacementMetadata>()
  for (const item of candidate) byId.set(item.id, item)

  if (baseline.length !== candidate.length) {
    drifts.push({
      id: '__count__',
      field: 'missing',
      detail: `expected ${baseline.length} placements, got ${candidate.length}`
    })
  }

  for (const a of baseline) {
    const b = byId.get(a.id)
    if (!b) {
      drifts.push({ id: a.id, field: 'missing', detail: `missing placement ${a.id}` })
      continue
    }
    if (a.kind !== b.kind) {
      drifts.push({ id: a.id, field: 'kind', detail: `${a.kind} !== ${b.kind}` })
    }
    if (a.seed !== b.seed) {
      drifts.push({ id: a.id, field: 'seed', detail: `${a.seed} !== ${b.seed}` })
    }
    for (let i = 0; i < 3; i++) {
      if (Math.abs(a.position[i] - b.position[i]) > epsilon) {
        drifts.push({ id: a.id, field: 'position', detail: `axis ${i}: ${a.position[i]} !== ${b.position[i]}` })
        break
      }
    }
    for (let i = 0; i < 3; i++) {
      if (Math.abs(a.rotation[i] - b.rotation[i]) > epsilon) {
        drifts.push({ id: a.id, field: 'rotation', detail: `axis ${i}: ${a.rotation[i]} !== ${b.rotation[i]}` })
        break
      }
    }
    for (let i = 0; i < 3; i++) {
      if (Math.abs(a.scale[i] - b.scale[i]) > epsilon) {
        drifts.push({ id: a.id, field: 'scale', detail: `axis ${i}: ${a.scale[i]} !== ${b.scale[i]}` })
        break
      }
    }
    for (let i = 0; i < 2; i++) {
      if (Math.abs(a.footprint[i] - b.footprint[i]) > epsilon) {
        drifts.push({ id: a.id, field: 'footprint', detail: `axis ${i}: ${a.footprint[i]} !== ${b.footprint[i]}` })
        break
      }
    }
  }

  return drifts
}
