import type { CrossingData } from './crossings'
import type { RoadData } from './stations/legRoads'
import type { RoadMarkData } from './stations/roadMarks'
import type { RoadPhotoData } from './stations/roadPhoto'
import type { TownLookName } from './stations/townLooks'
import type { GroundWindow } from './stations/trackside'

/** Survey data of one open line, from `from` to `to` (tools/station-refs/lines/<id>.json). Distances count from the stop or the fold of `from`. */
export interface MeasuredLine {
  id: string
  from: string
  to: string
  /** Side with the open view, seen from the train: -1 left, 1 right, 0 none. */
  openSide: -1 | 1 | 0
  /** Distance past the fold minus surveyed distance. */
  leadM: number
  /** Real length from stop to stop. The game leg takes it, to whole `LEG_GRID_M`. A leg without it keeps the formula of `buildGlobalNetwork`. */
  legM?: number
  /** Extra height over the general line at `from` so a line that drops to sea level stays above the game's Y = 0 water plane. */
  startLiftM?: number
  profile?: {
    sharedM: number
    partM: number
    releaseM?: readonly [number, number]
    lowM: number
    cm: readonly number[]
    tunnels: readonly (readonly [number, number])[]
    bridges: readonly (readonly [number, number])[]
  }
  /** Fills `profile` (world/legScape.ts, loadScapes) to keep large profiles out of the initial JS bundle. */
  loadProfile?: () => Promise<NonNullable<MeasuredLine['profile']>>
  /** Surveyed horizontal curvature along the line (e.g. `providence-boston/bends.ts`). */
  bends?: {
    stepM: number
    values: readonly number[]
  }
  /** Fills `bends` (world/legScape.ts, loadScapes) to keep curvature arrays out of the initial JS bundle. */
  loadBends?: () => Promise<NonNullable<MeasuredLine['bends']>>
  /** Set when the survey reaches the stop at `to`: the rail then keeps its real height into that station. */
  arrive?: {
    /** Surveyed distance of the stop. */
    surveyM: number
    /** Here the survey is stretched to the length of the game leg. With `legM` that is less than `LEG_GRID_M`. */
    fitM: readonly [number, number]
    /** After the stop the rail returns to the general line over this distance. */
    easeOutM: number
    /** Ground beside the line, in metres along from the stop. */
    trackside?: { fromM: number; toM: number }
  }
  /** Rows of [metres past the fold, metres from the travelled track to the second one on its right]. 0 where the line has one track. */
  secondTrack?: readonly (readonly [number, number])[]
  /** Between these distances the second track goes its own way in a tunnel: the drawn one runs out of sight under the bed. */
  secondTrackUnder?: readonly [number, number]
  /** Ground beside the line behind `from`. */
  trackside?: { fromM: number; toM: number }
  /** Where the station's outer terrain disk misses the surveyed line. [from, to, minRight, maxRight, blend] in metres. */
  preferLine?: readonly (readonly [number, number, number, number, number])[]
  scape?: {
    startM: number
    stepM: number
    unitM: number
    offsets: readonly number[]
    heights: string
    cover: string
    /** [from, to, level over the rail at the stop]: where the water plane shows a lake. It would flood lower land outside. */
    lakes: readonly (readonly [number, number, number])[]
  }
  /** Metres from the first station to the end of the land that `loadScape` brings. */
  scapeToM?: number
  /** Fills `scape` (world/legScape.ts, loadScapes). */
  loadScape?: () => Promise<NonNullable<MeasuredLine['scape']>>
  /** Streets, paths and streams that cross the line (tools/station-refs/legcrossings.py). */
  crossings?: CrossingData
  /** Fills `crossings` (world/legScape.ts, loadScapes). */
  loadCrossings?: () => Promise<CrossingData>
  /** Measured ground beside the open line, in metres over the rail, out to the last offset (tools/station-refs/trackside.py, open). */
  ground?: { startM: number; stepM: number; offsets: readonly number[]; unitsM: readonly number[]; curve: number; h: string; heightUnitM?: number; windows?: readonly GroundWindow[] }
  /** Fills `ground` (world/legScape.ts, loadScapes). */
  loadGround?: () => Promise<NonNullable<MeasuredLine['ground']>>
  /** Rivers beside the line: [half width, along, right of the line, along, right, ...] in metres, downstream. */
  rivers?: readonly (readonly number[])[]
  /** Fills `rivers` (world/legScape.ts, loadScapes). */
  loadRivers?: () => Promise<NonNullable<MeasuredLine['rivers']>>
  /** True in the Alps: clear lakes with stones, and pale fast rivers from glaciers over cobble. */
  alpine?: true
  towns?: () => Promise<TownData>
  /** Look of the houses from this distance on. */
  looks?: readonly (readonly [fromM: number, look: TownLookName])[]
  /** Streets between the houses (tools/station-refs/legroads.py). */
  roads?: () => Promise<RoadData>
  /** What the map says about the paint of those streets (tools/station-refs/roadMarks.mjs). */
  roadMarks?: () => Promise<RoadMarkData>
  /** Those streets and their paint in the aerial photo (tools/station-refs/photoMarks.mjs). */
  roadPhoto?: () => Promise<RoadPhotoData>
  /** False where cab views show no fence between the line and the fields. */
  fieldFence?: false
  /** Bridges with a model of their own, over a gorge that the measured land is too coarse to hold. */
  greatBridges?: readonly GreatBridge[]
  /** Smooth valley cuts under viaduct landmarks where coarse-stepped scape averages over a narrow valley (e.g. Canton Viaduct). */
  valleys?: readonly { midM: number; halfSpanM: number; depthM: number; sideM?: number }[]
  /** Dedicated per-leg landmark GLBs (leg-scoped assets downloaded one leg ahead). */
  landmarks?: () => Promise<readonly LegLandmark[]>
  /** True where the mapped forests stand on the steep sides of a mountain valley. The sides next to the line are laid back for them. */
  steepForest?: true
}

/** A dedicated per-leg landmark GLB mounted by `LegTowns` in place of generic `towns.ts` boxes. */
export interface LegLandmark {
  id: string
  /** Surveyed metres along the measured line from `from`. */
  pastM: number
  /** Right of the line (+ = right/west on southbound Hudson Line, - = left/east). */
  lateralM: number
  /** Ground landmark beyond a terminal, measured along the last inbound tangent. */
  beyondM?: number
  /** Additional yaw around +Y in degrees relative to track tangent (+Z forward, +X flatLeft). */
  yawDeg: number
  /** Whether y=0 of the GLB sits on the leg water plane ('water'), sampled terrain ('ground'), or railhead ('rail'). */
  anchor: 'water' | 'ground' | 'rail'
  /** Half-extent along the line (m) suppressing generic towns.ts boxes and trees under this landmark. */
  excludeAlongHalfM: number
  /** Optional half-extent (m) of the hero bridge deck itself (when shorter than `excludeAlongHalfM` which includes bank abutments). */
  bridgeDeckHalfM?: number
  /** Half-extent laterally (m) suppressing generic towns.ts boxes and trees under this landmark. */
  excludeSideHalfM: number
  /** When true on a rail-anchored bridge/viaduct, bends mesh vertices smoothly along WorldSpline(past + z). */
  followTrack?: true
  /** When true, suppress generic procedural road-bridge piers inside this landmark's footprint (e.g. suspension bridge span). */
  excludePiers?: boolean
  /** Vite ?url asset path for the Meshopt-compressed GLB (leg-scoped). */
  url: string
  /** Optional per-leg KTX2 PBR texture bindings keyed by Blender material name (lazy-loaded per leg, never in boot). */
  textures?: Readonly<Record<string, {
    albedo?: string
    normal?: string
    roughness?: string
    repeat?: readonly [number, number]
  }>>
}

/** A tied arch of `spanM` with its middle at `midM` of the line, rising `riseM` over the deck, `depthM` over the gorge. */
export interface GreatBridge {
  midM: number
  spanM: number
  riseM: number
  /** Stone approach before and after the steel span, in the direction of the line. */
  beforeM: number
  afterM: number
  depthM: number
}

/** Rail height on both sides of a stop whose legs have no survey (tools/station-refs/stops/<id>.json). Distances are metres along from the stop. */
export interface MeasuredStop {
  id: string
  /** Distance of the first height; there is one every 100 m. */
  fromM: number
  /** Rail height over the stop. */
  cm: readonly number[]
  /** How far the stop stands over the general line, so that the lower end of the valley stays above the general water plane. */
  overM: number
  /** Before the first height and after the last one the rail returns to the general line over these distances. */
  easeM: readonly [number, number]
  openSide: -1 | 1 | 0
  /** Ground beside the line. */
  trackside?: { fromM: number; toM: number }
}

export interface TownData {
  registration?: import('./sceneryRegistration').SceneryRegistration
  firstM: number
  alongM: number
  sideM: number
  sizeM: number
  heightM: number
  count: number
  /** Optional 1-byte-per-house OSM tag metadata (bits 0..1 roof, 2..4 building kind, 5..6 material). */
  flags?: string
  data: string
}
