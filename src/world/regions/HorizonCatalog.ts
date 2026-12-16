import type { RegionId } from './RegionSpec'

/**
 * Far horizon bands (issue #224): offline 2048x512 panoramas drawn as one ring or arc 2–5 km out in
 * place of 3D far content. A regional band rings every view inside its region; a city skyline arc fades
 * in near its hub. Files: `public/textures/horizons/<id>_albedo.webp` (RGBA, transparent sky, matte,
 * no baked sun or haze) and, for skylines, `<id>_emissive.webp` (RGB night lights on black, pixel-aligned).
 * Loaded with the region through `RegionAssetStreamer`; lit, hazed and lit up at night in the shader.
 */

export const HORIZON_TEXTURE_ROOT = '/textures/horizons/'
export const HORIZON_IMAGE_WIDTH = 2048
export const HORIZON_IMAGE_HEIGHT = 512

export const HORIZON_BAND_IDS = ['horizon-jiangnan-plain', 'skyline-shanghai', 'skyline-zurich'] as const
export type HorizonBandId = (typeof HORIZON_BAND_IDS)[number]

interface BandBase {
  id: HorizonBandId
  region: RegionId
  emissive: boolean
  /** Image row (0 top, 1 bottom) that sits on the terrain horizon; rows below it hide behind the ground. */
  groundV: number
  /** Most haze the silhouette takes on a clear day (the ground line always takes the full scene fog). */
  hazeCap: number
}

export interface RegionalBandSpec extends BandBase {
  kind: 'regional'
  /** Degrees of the ring one image width covers; the ring repeats the image mirrored, so there is no seam. */
  tileDeg: number
}

export interface SkylineBandSpec extends BandBase {
  kind: 'skyline'
  hubStationId: string
  /**
   * City centre, set from a view point on the track `viewAlongM` from the hub stop (negative = before it):
   * metres ahead along that point's heading and to its right (negative = left). Curves between the view
   * point and the hub do not move it.
   */
  viewAlongM: number
  anchorForwardM: number
  anchorLateralM: number
  /** Ground width the full image spans at the anchor; sets the arc's angular size from the camera. */
  widthM: number
  minArcDeg: number
  maxArcDeg: number
  /**
   * Real height (m) the full image spans at the city. When set, the arc keeps true vertical scale from the camera
   * distance and the image's own aspect for its width, instead of `widthM` and the arc clamp.
   */
  heightM?: number
}

export type HorizonBandSpec = RegionalBandSpec | SkylineBandSpec

/** Route distance from the hub where a skyline starts to fade in, and where it reaches full weight. */
export const SKYLINE_FADE_START_M = 30_000
export const SKYLINE_FULL_M = 15_000

export const HORIZON_BANDS: readonly HorizonBandSpec[] = [
  { id: 'horizon-jiangnan-plain', kind: 'regional', region: 'jiangnan', emissive: false, groundV: 0.665, hazeCap: 0.5, tileDeg: 100 },
  {
    id: 'skyline-shanghai',
    kind: 'skyline',
    region: 'jiangnan',
    emissive: true,
    groundV: 0.955,
    hazeCap: 0.45,
    hubStationId: 'shanghai-hongqiao',
    viewAlongM: -1500,
    anchorForwardM: 1550,
    anchorLateralM: -2685,
    widthM: 2600,
    minArcDeg: 26,
    maxArcDeg: 60
  },
  {
    id: 'skyline-zurich',
    kind: 'skyline',
    region: 'alps',
    emissive: true,
    groundV: 0.97,
    hazeCap: 0.45,
    hubStationId: 'zurich-hb',
    viewAlongM: 0,
    anchorForwardM: 600,
    anchorLateralM: 2200,
    widthM: 6000,
    minArcDeg: 40,
    maxArcDeg: 100,
    heightM: 150
  }
]

export function horizonBandsOf(region: RegionId): HorizonBandSpec[] {
  return HORIZON_BANDS.filter((b) => b.region === region)
}

export function horizonBandPaths(band: HorizonBandSpec): { albedo: string; emissive: string | null } {
  return {
    albedo: `${HORIZON_TEXTURE_ROOT}${band.id}_albedo.webp`,
    emissive: band.emissive ? `${HORIZON_TEXTURE_ROOT}${band.id}_emissive.webp` : null
  }
}

/** Route-distance weight of a skyline: 0 beyond 30 km of its hub, 1 within 15 km. */
export function skylineWeightAt(routeDistToHubM: number): number {
  const d = Math.abs(routeDistToHubM)
  if (d >= SKYLINE_FADE_START_M) return 0
  if (d <= SKYLINE_FULL_M) return 1
  const t = (SKYLINE_FADE_START_M - d) / (SKYLINE_FADE_START_M - SKYLINE_FULL_M)
  return t * t * (3 - 2 * t)
}
