// Read-only mount helper for `public/models/world/greenland_station_kit.glb` (PR #954/#967).
// Never mutates the shared GLB or its embedded textures; clones only `CoastalEnamel` per town.
import * as THREE from 'three/webgpu'

export interface GreenlandStationConfig {
  readonly id: string
  readonly name: string
  /** Hall-centre WGS84 coordinates. Train front on Track 1 lies +94 m along `bearingDeg`. */
  readonly hallLat: number
  readonly hallLon: number
  /** True heading (deg) in increasing network distance (Nuuk -> Paamiut -> Qaqortoq). */
  readonly bearingDeg: number
  /** Rail-head datum elevation (m MSL), +10.0 m above `padElevationM`. */
  readonly railElevationM: number
  /** Graded forecourt / nominal ground pad elevation (m MSL). */
  readonly padElevationM: number
  /** Single town enamel hue (sRGB) from `docs/landscape/greenland-elevated-station.md`. */
  readonly enamelHex: number
  /** Side of track facing town streets (`-1` = right / -X, `+1` = left / +X). */
  readonly forecourtSide: 1 | -1
  /** Number of 24 m modular twin-pier viaduct spans placed beyond each platform end. */
  readonly spanCountPerSide: number
  /** Mapped OSM street receiving the forecourt driveway exit. */
  readonly accessStreet: string
  readonly accessOsmWay: number
}

export const GREENLAND_KIT_MODEL_KEY = 'greenland-station-kit' as const
export const GREENLAND_DECK_ABOVE_PAD_M = 10.0
export const GREENLAND_SPAN_PITCH_M = 24.0
export const GREENLAND_SPAN_FIRST_CENTER_M = 120.0

/**
 * Locked Paamiut anchor surveyed against Geofabrik Greenland OSM (2027-01-02) and
 * Copernicus GLO-90 MSL elevations (dry granite shelf east of town beside Qipoqqaq Aqq.).
 * Train front (+94 m at 145.0°): 61.9934685°N, -49.6503634°E.
 */
export const PAAMIUT_GREENLAND_CONFIG: GreenlandStationConfig = {
  id: 'paamiut',
  name: 'Paamiut',
  hallLat: 61.994161,
  hallLon: -49.651396,
  bearingDeg: 145.0,
  railElevationM: 32.0,
  padElevationM: 22.0,
  enamelHex: 0x50816b, // Paamiut · moss
  forecourtSide: -1,
  spanCountPerSide: 4,
  accessStreet: 'Qipoqqaq Aqq.',
  accessOsmWay: 182082469
}

export const GREENLAND_STATION_CONFIGS: Readonly<Record<string, GreenlandStationConfig>> = {
  paamiut: PAAMIUT_GREENLAND_CONFIG
}

/**
 * Authentic Nordic clapboard palette (sRGB hex) for Greenland towns (`nuuk-greenland`, `paamiut`, `tasiilaq`):
 * fjord red, ochre, cobalt, sea teal, off-white, moss, and oxide red.
 */
export const GREENLAND_CLAPBOARD_HEX = [
  0xb9382d, // fjord red
  0xe89d1c, // ochre
  0x245eaa, // cobalt
  0x287f99, // sea teal
  0xe5e2da, // off-white
  0x50816b, // moss
  0x9c3b2e, // oxide red
  0xd99e2b, // warm yellow
  0x3b6fa0, // harbour blue
  0xddd9cf  // chalk white
] as const

/**
 * Track-local `[along, left]` metres connecting the rotated Paamiut `PolarForecourt`
 * driveway exit (`[-26.32, -35.9]`) cleanly into the mapped bend of `Qipoqqaq Aqq.`
 * (`OSM way/182082469`, vertex at `[34.87, -63.61]`, 61.993576°N, -49.652011°E).
 */
export function buildPaamiutAccessRoadLocal(): [number, number][] {
  return [
    [-26.32, -35.9],
    [-21.0, -43.5],
    [-6.0, -51.8],
    [12.0, -57.4],
    [26.5, -61.2],
    [34.87, -63.61]
  ]
}

/**
 * Assemble independent `PolarStation`, `PolarForecourt`, and twin-pier `PolarSpan` roots
 * from a loaded (read-only) `greenland_station_kit.glb` scene, cloning ONLY `CoastalEnamel`.
 */
export function mountGreenlandStation(
  kitScene: THREE.Object3D,
  config: GreenlandStationConfig
): THREE.Group {
  const stationSrc = kitScene.getObjectByName('PolarStation')
  const lotSrc = kitScene.getObjectByName('PolarForecourt')
  const spanSrc = kitScene.getObjectByName('PolarSpan')
  if (!stationSrc || !lotSrc || !spanSrc) {
    throw new Error(`greenland_station_kit.glb missing PolarStation/PolarForecourt/PolarSpan for ${config.id}`)
  }

  const root = new THREE.Group()
  root.name = `GreenlandStation:${config.id}`

  const clonedEnamel = new Map<THREE.Material, THREE.Material>()
  const tintCoastalEnamel = (obj: THREE.Object3D): void => {
    obj.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return
      const mat = child.material
      if (mat instanceof THREE.MeshStandardMaterial && mat.name === 'CoastalEnamel') {
        let next = clonedEnamel.get(mat)
        if (!next) {
          const c = mat.clone()
          c.color.setHex(config.enamelHex)
          next = c
          clonedEnamel.set(mat, c)
        }
        child.material = next
      }
    })
  }

  const station = stationSrc.clone(true)
  tintCoastalEnamel(station)
  root.add(station)

  // `PolarForecourt` sits on +X with drive opening to +X; rotate 180° around Y when town lies on -X (side = -1).
  const lot = lotSrc.clone(true)
  tintCoastalEnamel(lot)
  if (config.forecourtSide === -1) {
    lot.rotation.y = Math.PI
  }
  root.add(lot)

  for (const dir of [-1, 1] as const) {
    for (let k = 0; k < config.spanCountPerSide; k++) {
      const span = spanSrc.clone(true)
      tintCoastalEnamel(span)
      span.position.z = dir * (GREENLAND_SPAN_FIRST_CENTER_M + k * GREENLAND_SPAN_PITCH_M)
      root.add(span)
    }
  }

  return root
}
