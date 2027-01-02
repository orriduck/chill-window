import { appendAll } from '../../core/stackSafe'
import { TRACK_CROWN_BELOW_RAIL_M, computeTunnelInnerMassif, evaluateTrack2LateralOffset } from '../WorldSpline'
import { GLOBAL_LOOP_LENGTH_M, getStationIndexById, getStationStopS } from '../GlobalRailNetwork'
import type { StationPackLoader } from './StationPackLoader'
import type { YardGrass } from './yardGrass'
import { toSourceStationPoint, sourceStationReach } from './kitSourceCoordinates'
import { terrainSourceWater, type TerrainSourceWater, type TerrainWaterKind } from './terrainSourceWater'
import { terminusFoldForStop } from '../terminus'
import { departureCover, departureProfile, departureProfileHeight, hasMeasuredSide, isMeasuredStop } from '../railProfile'
import type { HouseFootprints } from './houseFootprints'
import { levelAt, makeLevelGround, underLevels, type LevelGround, type LevelsMeta } from './levelGround'
import { applyTrackside, cutRiver, cutTracks, riverAt, tracksideFromJson, tracksideShare, viaductTracks, type Trackside, type TracksideJson } from './trackside'

/**
 * Stations that have a surroundings kit (`public/stations/<id>.json`, built by `npm run refs:stations -- kit`, served from
 * its station pack). Adding a station: add its id here, run the kit command, then follow .agents/skills/area-design/SKILL.md.
 */
export const STATION_KIT_IDS: readonly string[] = [
  'zurich-hb',
  'innsbruck-hbf',
  'salzburg-hbf',
  'linz-hbf',
  'sargans',
  'sofia-central',
  'gyor',
  'wien-hbf',
  'nis',
  'belgrade-centar',
  'plovdiv',
  'budapest-keleti',
  'szeged',
  'edirne',
  'istanbul-marmaray',
  'izmit',
  'eskisehir',
  'ankara-yht',
  'yozgat',
  'sivas',
  'erzincan',
  'erzurum',
  'kars',
  'akhalkalaki',
  'tbilisi-central',
  'ganja',
  'kurdamir',
  'baku-central',
  'aktau-port',
  'beyneu',
  'shalkar',
  'york',
  'basel-sbb',
  'new-haven-union',
  'providence',
  'poughkeepsie',
  'albany-rensselaer',
  'syracuse',
  'rochester',
  'buffalo-depew',
  'erie',
  'cleveland',
  'toledo',
  'south-bend',
  'chicago-union',
  'galesburg',
  'osceola',
  'omaha',
  'lincoln-ne',
  'hastings-ne',
  'waterville-me',
  'mccook',
  'jackman-me',
  'fort-morgan',
  'saint-georges-qc',
  'port-cartier',
  'quebec-city',
  'la-malbaie',
  'tadoussac',
  'baie-comeau',
  'sept-iles',
  'oreway',
  'emeril-junction',
  'menihek',
  'schefferville',
  'kuujjuaq',
  'qikiqtarjuaq',
  'sisimiut',
  'kangerlussuaq',
  'maniitsoq',
  'nuuk-greenland',
  'paamiut',
  'qaqortoq',
  'prins-christian-sund',
  'skjoldungen-halt',
  'tasiilaq',
  'reykjavik',
  'hofn',
  'torshavn',
  'lerwick',
  'thurso',
  'denver-union'
]

// Districts retain the playable yard and its platform furniture. Some also
// carry the station envelope in the baked scene, without a separate hero GLB.
export const STATION_DISTRICT_IDS: readonly string[] = [
  'kangirsuk',
  'quaqtaq-portal',
  'kimmirut',
  'iqaluit',
  'pangnirtung',
  'paris-gare-de-lyon', 'boston-south', 'new-york-penn', 'shanghai-hongqiao', 'beijing-south', 'suzhou-north'
]

/**
 * Compiled kits that load only with `?kits=<id>,...` in the page URL.
 * Built by `npm run refs:stations -- kit --only <id>`; see docs/landscape/areas/TOOLS.md.
 */
export const STATION_KIT_PREVIEW_IDS: readonly string[] = []

function previewKitIds(): string[] {
  if (typeof window === 'undefined' || !window.location) return []
  const asked = new URLSearchParams(window.location.search).get('kits')?.split(',') ?? []
  return asked.map((id) => id.trim()).filter((id) => STATION_KIT_PREVIEW_IDS.includes(id))
}

let activeIds: string[] | null = null
let bakePreviewKitId: string | null = null

export function setBakePreviewKitId(id: string | null): void {
  bakePreviewKitId = id
  activeIds = null
  stops = null
}

export function activeStationKitIds(): readonly string[] {
  if (!activeIds) {
    const extra = previewKitIds()
    if (bakePreviewKitId && STATION_KIT_PREVIEW_IDS.includes(bakePreviewKitId) && !extra.includes(bakePreviewKitId)) {
      extra.push(bakePreviewKitId)
    }
    activeIds = [...STATION_KIT_IDS, ...STATION_DISTRICT_IDS, ...extra.filter((id) => !STATION_KIT_IDS.includes(id))]
  }
  return activeIds
}

/** Rings A and B own settlements and ground cover. Trees may return sooner on mapped woodland. */
export const STATION_KIT_CITY_RADIUS_M = 2_000
/** Inside this radius tree infill is placed against the complete pre-trim kit geometry. */
export const STATION_KIT_TREE_CORE_M = 1_200
/** Trees thin out over this band outside the city radius instead of stopping at a hard circle. */
export const STATION_KIT_CITY_FADE_M = 300
/** The kit is fetched and built inside this route distance of the stop, and freed beyond the release distance. */
export const STATION_KIT_LOAD_M = 30_000
export const STATION_KIT_RELEASE_M = 32_000
/** On a measured open line (`legScape`), a station kit only owns the ±10 km realTrack zone and must unload before the open spline can curve back across its rigid 10 km map. */
export const MEASURED_KIT_LOAD_M = 13_500
export const MEASURED_KIT_RELEASE_M = 15_000

/** True when a station kit at `stopS` should be mounted at `trainS` (tightened to ±13.5/15 km on measured open lines). */
export function stationKitInActiveRange(id: string, stopS: number, trainS: number, rangeM: number): boolean {
  const along = alongFromStop(trainS, stopS)
  // The rigid Tadoussac and Baie-Comeau maps cross the new route past the
  // village. Hand scenery to the measured line at its 1.5 km road boundary
  // before the harbour mask can cut a hole in the high ground.
  if ((id === 'tadoussac' || id === 'baie-comeau') && along > 0) {
    const reach = rangeM >= STATION_KIT_RELEASE_M ? 1_500 : 1_200
    return along <= Math.min(rangeM, reach)
  }
  const limit = hasMeasuredSide(id, along)
    ? (rangeM >= STATION_KIT_RELEASE_M ? MEASURED_KIT_RELEASE_M : MEASURED_KIT_LOAD_M)
    : rangeM
  return Math.abs(along) <= limit
}

export interface StationKitStop {
  id: string
  stopS: number
}

let stops: StationKitStop[] | null = null

export function stationKitStops(): readonly StationKitStop[] {
  stops ??= activeStationKitIds().map((id) => ({ id, stopS: getStationStopS(getStationIndexById(id)) }))
  return stops
}

export function hasStationKit(id: string): boolean {
  return activeStationKitIds().includes(id)
}

/** Stations shipping a sculpted Pack v2 `hero-station.glb` (authoritative source is `StationPackLoader.entry(id)?.files.hero`). */
export const HERO_STATION_IDS: readonly string[] = ['zurich-hb', 'boston-south', 'new-haven-union', 'providence', 'poughkeepsie', 'albany-rensselaer', 'syracuse', 'rochester', 'buffalo-depew', 'erie', 'cleveland', 'toledo']

export function kitDrawsStationHouse(id: string): boolean {
  return hasStationKit(id) && !STATION_DISTRICT_IDS.includes(id)
}

// Keep the yard exclusion even when the former roadside house and avenue
// are replaced with a hall over the tracks or an underground concourse.
export function usesStreetStation(id: string): boolean {
  return !kitDrawsStationHouse(id) && id !== 'boston-south' && id !== 'new-york-penn' && id !== 'shanghai-hongqiao' && id !== 'suzhou-north'
}

const simpleStations = new Set<string>()

/** A station whose pack did not load gets the simple platform and house. The Boston terminal carries the rails, so it has no simple form. */
export function setSimpleStation(id: string, simple: boolean): void {
  if (simple && id !== 'boston-south') simpleStations.add(id)
  else simpleStations.delete(id)
}

/** True when a station streams a Blender-sculpted `hero-station.glb` via Pack v2 (replaces procedural house/shed/platforms/canopies). */
export function hasHeroStation(id: string): boolean {
  if (simpleStations.has(id)) return false
  const packs = stationPacksIfReady()
  if (packs) return Boolean(packs.entry(id)?.files.hero)
  return HERO_STATION_IDS.includes(id)
}

/** Signed route distance from the kit stop nearest to `s` (handles the loop wrap). */
export function alongFromStop(s: number, stopS: number): number {
  const d = s - stopS
  return d - Math.round(d / GLOBAL_LOOP_LENGTH_M) * GLOBAL_LOOP_LENGTH_M
}

/** Every kit stop within `rangeM` of route distance `s`, sorted nearest-first. */
export function stationKitsInRange(s: number, rangeM: number): { id: string; stopS: number; along: number }[] {
  const out: { id: string; stopS: number; along: number }[] = []
  for (const k of stationKitStops()) {
    const along = alongFromStop(s, k.stopS)
    if (Math.abs(along) <= rangeM) out.push({ id: k.id, stopS: s - along, along })
  }
  out.sort((a, b) => Math.abs(a.along) - Math.abs(b.along))
  return out
}

/** The kit stop nearest to route distance `s`, with the signed distance from it, or `null` when none is within `rangeM`. */
export function nearestStationKit(s: number, rangeM: number): { id: string; stopS: number; along: number } | null {
  const list = stationKitStops()
  if (lastNearest?.list === list) {
    const along = alongFromStop(s, lastNearest.stop.stopS)
    if (Math.abs(along) < lastNearest.ownM) return Math.abs(along) <= rangeM ? { id: lastNearest.stop.id, stopS: s - along, along } : null
  }
  let stop: StationKitStop | null = null
  let best = Infinity
  for (const k of list) {
    const along = alongFromStop(s, k.stopS)
    if (Math.abs(along) < Math.abs(best)) {
      best = along
      stop = k
    }
  }
  if (!stop) return null
  const nearest = stop
  let gapM = Infinity
  for (const k of list) if (k !== nearest) gapM = Math.min(gapM, Math.abs(alongFromStop(k.stopS, nearest.stopS)))
  lastNearest = { list, stop: nearest, ownM: gapM / 2 }
  return Math.abs(best) <= rangeM ? { id: nearest.id, stopS: s - best, along: best } : null
}

/** The last answer of `nearestStationKit`: it holds within half the way to the next kit stop. */
let lastNearest: { list: readonly StationKitStop[]; stop: StationKitStop; ownM: number } | null = null

/** World position of a stop; `fx/fz` (direction of travel) and `lx/lz` (left) are the horizontal axes of the kit frame. */
export interface StopPose {
  x: number
  y: number
  z: number
  fx?: number
  fz?: number
  lx?: number
  lz?: number
}

export type StopWorldPos = (stopS: number) => StopPose

const stopPosCaches = new WeakMap<StopWorldPos, Map<number, StopPose>>()

function stopPosition(stopS: number, stopPos: StopWorldPos): StopPose {
  let cache = stopPosCaches.get(stopPos)
  if (!cache) stopPosCaches.set(stopPos, (cache = new Map()))
  let p = cache.get(stopS)
  if (!p) {
    p = { ...stopPos(stopS) }
    cache.set(stopS, p)
  }
  return p
}

/** Nunavik & Hudson Strait stations with measured coastal/tundra DEMs that need compact platform-only flattening instead of a 2.8 km flat slab. */
export const POLAR_NUNAVIK_STATIONS: ReadonlySet<string> = new Set(['kuujjuaq', 'kangirsuk', 'quaqtaq-portal', 'kimmirut'])

/** Real ground heights around a kit stop (`terrain.bin` of its station pack), decimetres relative to the stop. */
export interface StationKitTerrain {
  cellM: number
  n: number
  h: Int16Array
  /** Beside the line the ground keeps its real height against the real track, not against the stop. */
  trackDatum?: boolean
  /** Surveyed ground right beside the departure line. */
  trackside?: Trackside
  /** Surveyed land of a road interchange, in the frame of the kit. */
  levels?: LevelGround
  sourceWater?: TerrainSourceWater
}

/** The real terrain replaces the procedural one out to the full radius, then blends back by the outer one. */
export const STATION_KIT_TERRAIN_FULL_M = 10_000
const TERRAIN_FADE_M = 1_500
/** The game line follows the real one up to here. Beyond it runs free, so without measured land of its own the disk gives way along the line too. */
const REAL_LINE_FROM_M = 8_600
const REAL_LINE_END_M = 9_900
export const STATION_KIT_TERRAIN_OUTER_M = STATION_KIT_TERRAIN_FULL_M + TERRAIN_FADE_M

/** Use only the inscribed disk. Legacy 121 × 150 m grids still fade from 7.5 to 9 km. */
export function stationTerrainRadius(t: StationKitTerrain): number {
  return Math.min(STATION_KIT_TERRAIN_OUTER_M, (t.n - 1) * t.cellM * 0.5)
}

/** Older 9 km grids only affect the original approach window. */
export function stationTerrainProjectionRange(radius: number): number {
  return radius <= 9_000 ? 13_500 : STATION_KIT_LOAD_M
}

const TERRAIN_LAT_INNER_M = 60
const TERRAIN_LAT_OUTER_M = 240
/** Beside the line the real ground keeps its height against the real track, out to here; farther out it keeps its height against the stop. */
const TRACK_DATUM_INNER_M = 400
const TRACK_DATUM_OUTER_M = 1_400
/** Where the departure line has its surveyed height, the correction of the arrival line must end before it reaches that line. */
const SURVEYED_DATUM_INNER_M = 40
const SURVEYED_DATUM_OUTER_M = 200
const SURVEYED_FLAT_INNER_M = 900
const SURVEYED_FLAT_OUTER_M = 1_400
/** At a measured stop the rail and the ground have one datum: only the platforms need level ground. */
const MEASURED_FLAT_INNER_M = 120
const MEASURED_FLAT_OUTER_M = 260
/** The game line leaves the real one by more than this in the mountains: there the stop stays the datum. */
const TRACK_DATUM_FULL_M = 15
const TRACK_DATUM_MAX_M = 30

const kitTerrains = new Map<string, StationKitTerrain>()
const sourceWaterInputs = new WeakMap<StationKitTerrain,{polygons:readonly (readonly (readonly number[])[])[];radius:number;guard:number}>()
let terrainVersion = 0
const terrainLoadedAt = new Map<string, number>()
const TERRAIN_LOG_MAX = 24
const terrainLoadLog: { version: number; id: string }[] = []

export function setStationKitTerrain(id: string, terrain: StationKitTerrain | null, forceVersion = false): void {
  const prev = kitTerrains.get(id) ?? null
  if (terrain) {
    if (prev === terrain && !forceVersion) return
    kitTerrains.set(id, terrain)
  } else {
    if (!prev) return
    kitTerrains.delete(id)
  }
  terrainVersion++
  if (terrain) {
    terrainLoadedAt.set(id, terrainVersion)
    terrainLoadLog.push({ version: terrainVersion, id })
    if (terrainLoadLog.length > TERRAIN_LOG_MAX) terrainLoadLog.shift()
  } else {
    terrainLoadedAt.delete(id)
  }
}

/**
 * Station ids whose terrain grids were loaded (non-null) since `sinceVersion`, or `null` if the log wrapped.
 * Evictions of distant behind-train packs are excluded so they never trigger mid-window tile wipes.
 */
export function stationKitTerrainLoadedIds(sinceVersion: number): readonly string[] | null {
  if (sinceVersion >= terrainVersion) return []
  if (terrainLoadLog.length === 0) return []
  if (terrainLoadLog.length >= TERRAIN_LOG_MAX && sinceVersion < terrainLoadLog[0].version - 1) return null
  const out: string[] = []
  for (let i = 0; i < terrainLoadLog.length; i++) {
    const entry = terrainLoadLog[i]
    if (entry.version > sinceVersion && !out.includes(entry.id)) out.push(entry.id)
  }
  return out
}

export function hasStationKitTerrain(id: string): boolean {
  return kitTerrains.has(id)
}

export function stationKitTerrain(id: string): StationKitTerrain | null {
  return kitTerrains.get(id) ?? null
}

/** Several packs may finish between frames. Keep each resident grid's load version. */
export function stationKitTerrainVersion(id?: string): number {
  return id === undefined ? terrainVersion : terrainLoadedAt.get(id) ?? 0
}

export function decodeStationKitTerrain(json: { cellM: number; n: number; h: string; trackDatum?: boolean; trackside?: TracksideJson & { h: string }; levels?: LevelsMeta & { h: string } }): StationKitTerrain {
  const bin = atob(json.h)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return { cellM: json.cellM, n: json.n, h: new Int16Array(bytes.buffer), ...(json.trackDatum ? { trackDatum: true } : {}), ...(json.trackside ? { trackside: tracksideFromJson(json.trackside) } : {}), ...(json.levels ? { levels: makeLevelGround(json.levels, Int8Array.from(atob(json.levels.h), (c) => c.charCodeAt(0))) } : {}) }
}

export { levelAt, makeLevelGround } from './levelGround'
export { hasTrackside, makeTrackside, riverAt } from './trackside'

let packLoader: Promise<StationPackLoader> | null = null
let packLoaderReady: StationPackLoader | null = null

/** The station pack loader (its own lazy chunk). The first call fetches public/packs/index.json. */
export function stationPacks(): Promise<StationPackLoader> {
  packLoader ??= import('./StationPackLoader')
    .then(async (m) => {
      const loader = new m.StationPackLoader()
      await loader.init()
      packLoaderReady = loader
      return loader
    })
    .catch((err: unknown) => {
      packLoader = null
      throw err
    })
  return packLoader
}

/** The pack loader once its index is in, else null (per-frame callers skip until then). */
export function stationPacksIfReady(): StationPackLoader | null {
  return packLoaderReady
}

/** Kit JSON text of a station from its pack (prefetched or fetched now). */
export function stationKitText(id: string): Promise<string> {
  return stationPacks().then((p) => p.kitText(id))
}

/** Baked meshopt + GPU-instanced glTF binary (`scene.glb`) of a station from its pack, or null when absent. */
export function stationKitScene(id: string): Promise<ArrayBuffer | null> {
  return stationPacks().then((p) => p.kitScene(id))
}

/** Sculpted Tier 1 hero station glTF binary (`hero-station.glb`) of a station from its pack, or null when absent. */
export function stationKitHero(id: string): Promise<ArrayBuffer | null> {
  return stationPacks().then((p) => p.kitHero(id))
}

/** Dedicated station-area landmark glTF binary (`landmarks.glb`) of a station from its pack, or null when absent. */
export function stationKitLandmarks(id: string): Promise<ArrayBuffer | null> {
  return stationPacks().then((p) => p.kitLandmarks(id))
}

export function stationKitCorridor(id: string): Promise<ArrayBuffer | null> {
  return stationPacks().then((p) => p.kitCorridor(id))
}

/** Ensures a station's streamed `track.bin` and `terrain.bin` are loaded and registered before its kit builds. */
export async function prepareStationKitPrereqs(id: string): Promise<void> {
  let packs: StationPackLoader
  try {
    packs = await stationPacks()
  } catch {
    return
  }
  await packs.ensurePrereqs(id)
}

/**
 * Loads `index.json` and streams `track.bin` + `terrain.bin` ONLY for stations in the active window around `focusS`
 * (instead of downloading every station's track and terrain at boot).
 */
export async function ensureStationPacksAt(focusS: number): Promise<void> {
  let packs: StationPackLoader
  try {
    packs = await stationPacks()
  } catch {
    return
  }
  await packs.ensureWindow(focusS)
}

/** Ground height in metres relative to the stop at track-local (along, left), bilinear between cells. */
export function sampleStationKitTerrain(t: StationKitTerrain, along: number, left: number): number {
  const source = toSourceStationPoint(t, along, left)
  along = source.along; left = source.left
  const c = (t.n - 1) / 2
  const fi = Math.min(t.n - 1.001, Math.max(0, along / t.cellM + c))
  const fj = Math.min(t.n - 1.001, Math.max(0, left / t.cellM + c))
  const i = Math.floor(fi)
  const j = Math.floor(fj)
  const a = fi - i
  const b = fj - j
  const h = t.h
  const r0 = i * t.n + j
  const r1 = r0 + t.n
  return ((h[r0] * (1 - b) + h[r0 + 1] * b) * (1 - a) + (h[r1] * (1 - b) + h[r1 + 1] * b) * a) / 10
}

/** Preserve terrain identity for outer source-coordinate WeakMaps. Register once before sampling. */
export function setStationKitTerrainSourceWater(id: string, polygonsDm: readonly (readonly (readonly number[])[])[], coverageRadiusM: number, edgeGuardM = 1, invalidate = true): boolean {
  const t = kitTerrains.get(id)
  if (!t) return false
  const previous = sourceWaterInputs.get(t)
  if(previous?.polygons===polygonsDm && previous.radius===coverageRadiusM && previous.guard===edgeGuardM)return true
  t.sourceWater = terrainSourceWater(polygonsDm,coverageRadiusM,edgeGuardM)
  sourceWaterInputs.set(t,{polygons:polygonsDm,radius:coverageRadiusM,guard:edgeGuardM})
  if(invalidate)setStationKitTerrain(id,t,true)
  return true
}

/** Same existing station frame as applyStationKitFlatten. Any new placement inverse wraps this entry outside. */
export function stationKitTerrainShore(s: number, stopPos: StopWorldPos): TerrainSourceWater | null {
  const k = nearestStationKit(s, STATION_KIT_LOAD_M), t = k && kitTerrains.get(k.id)
  if (!k || !t?.sourceWater || Math.abs(k.along) >= REAL_LINE_FROM_M) return null
  const p = stopPosition(k.stopS, stopPos)
  if (p.fx === undefined) return null
  const radius = stationTerrainRadius(t) - TERRAIN_FADE_M
  const at = (wx: number, wz: number): [number, number] => {
    const dx = wx - p.x, dz = wz - p.z
    const original=toSourceStationPoint(t,dx * p.fx! + dz * (p.fz ?? 0),dx * (p.lx ?? 0) + dz * (p.lz ?? 0)); return [original.along,original.left]
  }
  return {
    hasBoundary: t.sourceWater.hasBoundary,
    kind(wx, wz) { return Math.hypot(wx-p.x,wz-p.z) >= radius ? 'unknown' : t.sourceWater!.kind(...at(wx,wz)) },
    nearBoundary(wx,wz,reachM) { return Math.hypot(wx-p.x,wz-p.z)+reachM < radius && t.sourceWater!.nearBoundary(...at(wx,wz),sourceStationReach(t,(wx-p.x)*p.fx!+(wz-p.z)*(p.fz??0),(wx-p.x)*(p.lx??0)+(wz-p.z)*(p.lz??0),reachM)) }
  }
}

export function stationKitTerrainWaterKind(s: number, wx: number, wz: number, stopPos: StopWorldPos): TerrainWaterKind {
  return stationKitTerrainShore(s,stopPos)?.kind(wx,wz) ?? 'unknown'
}

export function hasStationKitTerrainSourceWater():boolean {
  for(const terrain of kitTerrains.values()) if(terrain.sourceWater && terrain.sourceWater.hasBoundary !== false) return true
  return false
}

/** The land of a kit city is flat at the stop's track height out to this radius, then blends back by the outer one. */
export const STATION_KIT_FLAT_INNER_M = 2_100
export const STATION_KIT_FLAT_OUTER_M = 2_800

/** Kit city ground sits this far below the rails, level with the top of the ballast. */
export const STATION_KIT_GROUND_BELOW_RAIL_M = 0.4
const FLAT_BED_INNER_M = 8
const FLAT_BED_OUTER_M = 16
/** Level ground drops to the foot of the ballast this far from the middle of the track pair, so the next track's bed stands clear of it. */
const BALLAST_FOOT_INNER_M = 4.4
const BALLAST_FOOT_OUTER_M = 6.4
const BALLAST_FOOT_RISE_M = 0.3
const TRACK_PAIR_MIDDLE_M = 2.1

/** Nearest point of the game line, and how far it lies in the open there (0 on a viaduct or in a tunnel). */
export interface LineFoot {
  x: number
  z: number
  open: number
  tunnel?: number
}

const ease = (t: number): number => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

/** Surveyed stations whose streets and tunnel rims were fitted to the ground beside the track before the ballast stood on its own foot. */
const LEVEL_APRON_KIT_IDS: readonly string[] = ['boston-south']
const LEVEL_APRON_BELOW_RAIL_M = 0.22

/** Ground at the track, below the rail top: the shared ballast foot, or the old level ground at a surveyed station. */
export function trackCrownBelowRail(s: number): number {
  const kit = nearestStationKit(s, STATION_KIT_LOAD_M)
  return kit && LEVEL_APRON_KIT_IDS.includes(kit.id) ? LEVEL_APRON_BELOW_RAIL_M : TRACK_CROWN_BELOW_RAIL_M
}

function dropToBallastFoot(level: number, ground: number, lateralM: number, weight: number): number {
  if (level <= ground || level > ground + BALLAST_FOOT_RISE_M) return level
  const f = Math.min(1, Math.max(0, (Math.abs(lateralM - TRACK_PAIR_MIDDLE_M) - BALLAST_FOOT_INNER_M) / (BALLAST_FOOT_OUTER_M - BALLAST_FOOT_INNER_M)))
  return level + (ground - level) * weight * f
}

/** Height of the surveyed land that a kit draws itself at (wx, wz), null elsewhere: the terrain runs below it there. */
export function stationKitLandAt(s: number, wx: number, wz: number, stopPos: StopWorldPos): number | null {
  const k = nearestStationKit(s, STATION_KIT_LOAD_M), levels = k && kitTerrains.get(k.id)?.levels
  if (!k || !levels) return null
  const p = stopPosition(k.stopS, stopPos), dx = wx - p.x, dz = wz - p.z
  const y = levelAt(levels, dx * (p.fx ?? 0) + dz * (p.fz ?? 0), dx * (p.lx ?? 0) + dz * (p.lz ?? 0))
  return y === null ? null : p.y + y
}

/**
 * Real station cities stand on level ground: within the flat radius of a kit stop, terrain more than FLAT_BED_OUTER_M
 * from the line is pulled to the local track height, so streets and squares meet the line without cuttings or
 * embankments. The rail bed itself keeps its grading. `y` is the final terrain height at (wx, wz).
 */
/**
 * Real depressed trench profile for Denver Union's 20th Street underpass (`road 2529` & `road 3458`),
 * where OSM confirms 20th St is `layer=0` beneath 8 `bridge=yes, layer=1` railway tracks.
 * Returns the vertical drop in metres below station ground (<= 0), or `null` outside the trench footprint.
 */
export const DENVER_20TH_UNDERPASS_A_MIN = 433.8
export const DENVER_20TH_UNDERPASS_A_MAX = 458.2
export const DENVER_20TH_UNDERPASS_CENTER_L = -22.5
export const DENVER_20TH_UNDERPASS_TROUGH_HALF_L = 13.5
export const DENVER_20TH_UNDERPASS_RAMP_END_L = 86
export const DENVER_20TH_UNDERPASS_DROP_M = 5.65

export function denver20thUnderpassDrop(along: number, left: number): number | null {
  if (along < DENVER_20TH_UNDERPASS_A_MIN || along > DENVER_20TH_UNDERPASS_A_MAX) return null
  const absL = Math.abs(left - DENVER_20TH_UNDERPASS_CENTER_L)
  if (absL > DENVER_20TH_UNDERPASS_RAMP_END_L) return null
  const t = absL <= DENVER_20TH_UNDERPASS_TROUGH_HALF_L
    ? 1
    : (DENVER_20TH_UNDERPASS_RAMP_END_L - absL) / (DENVER_20TH_UNDERPASS_RAMP_END_L - DENVER_20TH_UNDERPASS_TROUGH_HALF_L)
  return -DENVER_20TH_UNDERPASS_DROP_M * t
}

/**
 * Coarse-terrain depression margin matching `UNDER_REACH_M` in `levelGround.ts` (terrain mesh rows
 * can be up to 32 m apart). Keeps terrain triangles strictly below the depressed 20th St floor and
 * ramps; `emitDenver20thUnderpassStructure()` caps the lowered flanks at ground level.
 */
export const DENVER_20TH_TERRAIN_MARGIN_A_M = 34
export const DENVER_20TH_TERRAIN_MARGIN_L_M = 16
export const DENVER_20TH_TERRAIN_TAPER_A_M = 16

export function denver20thTerrainDrop(along: number, left: number): number | null {
  if (along < DENVER_20TH_UNDERPASS_A_MIN - DENVER_20TH_TERRAIN_MARGIN_A_M - DENVER_20TH_TERRAIN_TAPER_A_M ||
      along > DENVER_20TH_UNDERPASS_A_MAX + DENVER_20TH_TERRAIN_MARGIN_A_M + DENVER_20TH_TERRAIN_TAPER_A_M) return null
  const absL = Math.abs(left - DENVER_20TH_UNDERPASS_CENTER_L)
  const outerL = DENVER_20TH_UNDERPASS_RAMP_END_L + DENVER_20TH_TERRAIN_MARGIN_L_M
  if (absL > outerL) return null
  const pastA = Math.max(
    0,
    DENVER_20TH_UNDERPASS_A_MIN - DENVER_20TH_TERRAIN_MARGIN_A_M - along,
    along - (DENVER_20TH_UNDERPASS_A_MAX + DENVER_20TH_TERRAIN_MARGIN_A_M)
  )
  const aWeight = 1 - pastA / DENVER_20TH_TERRAIN_TAPER_A_M
  const t = absL <= DENVER_20TH_UNDERPASS_TROUGH_HALF_L + 4
    ? 1
    : Math.max(0, (DENVER_20TH_UNDERPASS_RAMP_END_L - absL) / (DENVER_20TH_UNDERPASS_RAMP_END_L - (DENVER_20TH_UNDERPASS_TROUGH_HALF_L + 4)))
  const lPadWeight = absL <= DENVER_20TH_UNDERPASS_RAMP_END_L
    ? 1
    : (outerL - absL) / DENVER_20TH_TERRAIN_MARGIN_L_M
  return (-DENVER_20TH_UNDERPASS_DROP_M * t - 0.65 * lPadWeight) * aWeight
}

/** Compact station-pad flattening radii for steep coastal Baffin stops so fjord/bay shores and mountain walls keep real topography. */
const COASTAL_POLAR_FLAT_RADII: Readonly<Record<string, readonly [number, number]>> = {
  iqaluit: [130, 310],
  pangnirtung: [70, 155],
  qikiqtarjuaq: [95, 210]
}

export function applyStationKitFlatten(y: number, s: number, lateralM: number, trackElev: number, wx: number, wz: number, stopPos: StopWorldPos, foot?: LineFoot): number {
  // A point 9.5 km from Zurich HB can project to route km 19.7 after the turn.
  // Search the streamed window, then clip against the actual station disk.
  const k = nearestStationKit(s, STATION_KIT_LOAD_M)
  if (!k) return y
  const terrain = kitTerrains.get(k.id)
  const outer = terrain ? stationTerrainRadius(terrain) : 0
  if (Math.abs(k.along) > stationTerrainProjectionRange(outer)) return y
  const p = stopPosition(k.stopS, stopPos)
  const dx = wx - p.x
  const dz = wz - p.z
  const r = Math.hypot(dx, dz)
  const ground = trackElev - STATION_KIT_GROUND_BELOW_RAIL_M
  const toFoot = (level: number, weight: number) => (LEVEL_APRON_KIT_IDS.includes(k.id) ? level : dropToBallastFoot(level, ground, lateralM, weight))
  let datum = 0
  const measured = isMeasuredStop(k.id) && terrain?.trackside !== undefined
  const polarNunavik = POLAR_NUNAVIK_STATIONS.has(k.id)
  const fadesOnLine = isMeasuredStop(k.id) || hasMeasuredSide(k.id, k.along)
  const line = fadesOnLine ? 1 - ease((Math.abs(k.along) - REAL_LINE_FROM_M) / (REAL_LINE_END_M - REAL_LINE_FROM_M)) : 1
  if (line <= 0) return besideLine(y, s, k, terrain, lateralM, trackElev, p.y, foot)
  const polarFlat = COASTAL_POLAR_FLAT_RADII[k.id]
  const [flatIn, flatOut] = polarFlat ?? (measured
    ? [MEASURED_FLAT_INNER_M, MEASURED_FLAT_OUTER_M]
    : polarNunavik
      ? (k.id === 'quaqtaq-portal' ? [115, 215] : [135, 290])
      : terrain?.trackside && terrain.trackDatum
        ? [SURVEYED_FLAT_INNER_M, SURVEYED_FLAT_OUTER_M]
        : [STATION_KIT_FLAT_INNER_M, STATION_KIT_FLAT_OUTER_M])
  const polarPadFlat = polarNunavik && r < flatOut ? 1 - ease((r - flatIn) / (flatOut - flatIn)) : 0
  if (terrain && p.fx !== undefined && r < outer) {
    const at = (x: number, z: number) => sampleStationKitTerrain(terrain, x * p.fx! + z * (p.fz ?? 0), x * (p.lx ?? 0) + z * (p.lz ?? 0))
    const rel = at(dx, dz)
    const atStop = p.y - STATION_KIT_GROUND_BELOW_RAIL_M
    const radial = (1 - ease((r - (outer - TERRAIN_FADE_M)) / TERRAIN_FADE_M)) * line
    const lat = Math.abs(lateralM)
    let w = ease((lat - TERRAIN_LAT_INNER_M) / (TERRAIN_LAT_OUTER_M - TERRAIN_LAT_INNER_M))
    let target = atStop + rel
    if (measured) {
      w = ease((lat - FLAT_BED_INNER_M) / (FLAT_BED_OUTER_M - FLAT_BED_INNER_M))
      datum = 1
    } else if (polarNunavik) {
      // Preserve real coastal bluffs & rock headlands outside the graded station terrace:
      // 1) Use a natural ~1:1 rock-cut batter slope [9 m -> 38 m] along open approaches so deep cuts
      //    don't form sheer 8 m vertical canyon walls.
      // 2) Close the ridge roof cleanly immediately behind the portal headwall (tunnel >= 0.45) so
      //    the dark rock tunnel cylinder never protrudes above the hill on the Quaqtaq or Kimmirut bores.
      // 3) Across Kimmirut's Glasgow Inlet bridge span (-1540..-340 m), depress the channel cleanly
      //    below sea level across all lateral offsets instead of raising an earth causeway in the water.
      const cutBatter = ease((lat - 9) / 29)
      const innerMassif = foot?.tunnel && foot.tunnel >= 0.45 ? computeTunnelInnerMassif(s) : 0
      const portalCap = foot?.tunnel && foot.tunnel >= 0.45 ? ease((foot.tunnel - 0.45) / 0.16) : 0
      if (portalCap > 0) {
        const crownLat = 1 - ease((lat - 11) / 14)
        const portalCrown = trackElev + 8.75
        // On the crossing row right behind the headwall (innerMassif = 0), hold the terrain
        // cleanly at +8.75 m (above the +8.5 m black rock bore yet behind the +9.5 m stone headwall
        // so the deleted Ring 0 portal quad never opens a sky window above the arch), then rise
        // smoothly to the full GLO-30 mountain crest over the intact innerMassif rows.
        const cappedHill = target > portalCrown ? portalCrown + (target - portalCrown) * innerMassif : portalCrown
        target = target + (cappedHill - target) * crownLat
      }
      w = Math.max(cutBatter * (1 - polarPadFlat), portalCap)
    } else if (foot && terrain.trackDatum) {
      const lineRel = at(foot.x - p.x, foot.z - p.z)
      datum = foot.open * (1 - ease((Math.abs(atStop + lineRel - ground) - TRACK_DATUM_FULL_M) / (TRACK_DATUM_MAX_M - TRACK_DATUM_FULL_M)))
      const [inner, outerM] = terrain.trackside && terrain.trackDatum ? [SURVEYED_DATUM_INNER_M, SURVEYED_DATUM_OUTER_M] : [TRACK_DATUM_INNER_M, TRACK_DATUM_OUTER_M]
      const surveyed = surveyedShare(k, terrain, s)
      const near = datum * (1 - surveyed) * (1 - ease((lat - inner) / (outerM - inner)))
      target += (ground + rel - lineRel - target) * near
      w += (ease((lat - FLAT_BED_INNER_M) / (FLAT_BED_OUTER_M - FLAT_BED_INNER_M)) - w) * Math.max(datum, surveyed)
    }
    datum *= radial
    y += (target - y) * w * radial
  }
  if (r < flatOut) {
    const t = Math.min(1, Math.max(0, (r - flatIn) / (flatOut - flatIn)))
    const radial = 1 - t * t * t * (t * (t * 6 - 15) + 10)
    // A line that falls into its tunnel here does not take the station ground down with it.
    const own = terrain ? surveyedShare(k, terrain, s) : 0
    const level = ground + (p.y - STATION_KIT_GROUND_BELOW_RAIL_M - ground) * own
    const latBlend = polarNunavik
      ? ease((Math.abs(lateralM) - 5.5) / 4.0)
      : ease((Math.abs(lateralM) - FLAT_BED_INNER_M) / (FLAT_BED_OUTER_M - FLAT_BED_INNER_M))
    const w = radial * latBlend
    y = toFoot(y + (level - y) * w, Math.max(radial, datum))
  } else y = toFoot(y, datum)
  y = besideLine(y, s, k, terrain, lateralM, trackElev, p.y, foot)
  if (terrain?.levels && p.fx !== undefined) y = p.y + underLevels(terrain.levels, y - p.y, dx * p.fx + dz * (p.fz ?? 0), dx * (p.lx ?? 0) + dz * (p.lz ?? 0), lateralM)
  if (k.id === 'denver-union' && p.fx !== undefined) {
    const along20 = dx * p.fx + dz * (p.fz ?? 0), left20 = dx * (p.lx ?? 0) + dz * (p.lz ?? 0)
    const drop = denver20thTerrainDrop(along20, left20)
    if (drop !== null) y = Math.min(y, (p.y - STATION_KIT_GROUND_BELOW_RAIL_M) + drop)
  }
  if (!terrain?.trackside || p.fx === undefined || r >= outer) return y
  const along = dx * p.fx + dz * (p.fz ?? 0), left = dx * (p.lx ?? 0) + dz * (p.lz ?? 0)
  if (terrain.trackside.cuts) y = p.y + cutTracks(terrain.trackside, y - p.y, along, left)
  const river = terrain.trackside.rivers && riverAt(terrain.trackside, along, left)
  return river ? cutRiver(y, river, p.y - STATION_KIT_GROUND_BELOW_RAIL_M) : y
}

/** Along a line with surveyed heights the measured ground stands as it is, over its bores too: no shift to the rail, no hill. */
function surveyedShare(k: NonNullable<ReturnType<typeof nearestStationKit>>, terrain: StationKitTerrain, s: number): number {
  const fold = terrain.trackside ? foldOf(k.id, k.stopS) : null
  return fold !== null && s > fold && departureProfile(k.id) ? tracksideShare(terrain.trackside!, s - fold, 0) : 0
}

function besideLine(y: number, s: number, k: NonNullable<ReturnType<typeof nearestStationKit>>, terrain: StationKitTerrain | undefined, lateralM: number, trackElev: number, stopY: number, foot?: LineFoot): number {
  if (!terrain?.trackside || Math.abs(lateralM) > 90) return y
  const fold = foldOf(k.id, k.stopS)
  if (fold === null) return applyTrackside(terrain.trackside, y, k.along, lateralM, trackElev, trackElev, 0)
  const past = s - fold
  const profile = departureProfile(k.id)
  return profile && past > 0 ? applyTrackside(terrain.trackside, y, past, lateralM, trackElev, stopY + departureProfileHeight(profile, past), foot ? departureCover(profile, past) : 0, evaluateTrack2LateralOffset(s)) : y
}

/** Whether the line stands on the masonry viaduct of a kit, which has its own parapets. */
export function onStationKitViaduct(s: number): boolean {
  const k = nearestStationKit(s, STATION_KIT_LOAD_M), side = k && kitTerrains.get(k.id)?.trackside
  if (!side?.viaduct) return false
  const fold = foldOf(k!.id, k!.stopS)
  return viaductTracks(side, fold === null ? k!.along : s - fold) !== null
}

let lastFold: { stopS: number; foldS: number | null } | null = null

/** The fold of a reversing station, null at a through station. */
function foldOf(id: string, stopS: number): number | null {
  if (lastFold?.stopS !== stopS) lastFold = { stopS, foldS: terminusFoldForStop(getStationIndexById(id), stopS)?.foldS ?? null }
  return lastFold.foldS
}

/**
 * True where a kit station's real city replaces procedural trees and settlements: within the city radius of the
 * stop in a straight line (the kit lays the real map rigidly on the stop). `s` is the route distance of the
 * point (only used to find the stop), `wx`/`wz` its world position. `jitter` in [0, 1) thins the edge band so
 * the forest edge is ragged; pass 0 for the hard inner circle.
 */
export function insideStationKitCity(s: number, wx: number, wz: number, stopPos: StopWorldPos, jitter = 0): boolean {
  const k = nearestStationKit(s, STATION_KIT_CORRIDOR_RANGE_M)
  if (!k) return false
  if (insideStationKitYard(wx, wz)) return true
  const p = stopPosition(k.stopS, stopPos)
  const r = Math.hypot(wx - p.x, wz - p.z)
  // Suzhou North has only four mapped buildings in rings A/B and no street
  // trees. Keep the regional approaches beyond its 850 m first row.
  const radius = k.id === 'suzhou-north' ? 850 : STATION_KIT_CITY_RADIUS_M
  if (r <= radius) return true
  if (r < radius + STATION_KIT_CITY_FADE_M && jitter > (r - radius) / STATION_KIT_CITY_FADE_M) return true
  return stationKitCorridorCover(wx, wz) >= STATION_KIT_CITY_TILE_COVER
}

/** Route range around a kit stop in which its corridor tiles (2-10 km along the real line) can apply. */
export const STATION_KIT_CORRIDOR_RANGE_M = 12_000
/** A corridor tile with this much building footprint is city: paved ground, no procedural trees or grass. */
export const STATION_KIT_CITY_TILE_COVER = 0.2

/** Built-up cover of the loaded kit city beyond the city radius: 250 m tiles in the stop's straight frame. */
export interface StationKitBuiltUp {
  originX: number
  originZ: number
  fx: number
  fz: number
  lx: number
  lz: number
  tileM: number
  cover: Map<number, number>
  /** Parks and woods inside the city, as rings in the same frame (metres). */
  green: { ring: [number, number][]; a0: number; a1: number; l0: number; l1: number }[]
  /** Footprint cover (0..1) of the corridor tiles, where the kit draws the real buildings along the line. */
  corridor?: Map<number, number>
  /** True between the surveyed tracks of a railway yard. */
  yardAt?: (along: number, left: number) => boolean
  /** Blade grass between and beside the surveyed tracks. */
  grass?: YardGrass
  /** Buildings of the kit in the same frame (metres). */
  houses?: HouseFootprints
  /** OSM land cover 0-10 km in the same frame: `n` x `n` cells of `cellM`, row = along, column = left. */
  landCover?: { cellM: number; n: number; codes: Uint8Array }
}

/** Land-cover classes of a kit (outer.mjs landCoverGrid), in code order. */
export const LAND_COVER_CLASSES = '.fspobwx' // x reserves mapped pavement in sparse districts.
/** Open fields retain occasional trees. Built cells include gardens, so thin by actual footprint separately. */
export const LAND_COVER_TREE_KEEP = [1, 1, 0.45, 0.65, 0.1, 0.46, 0, 0]
/** The grid's last kilometre blends back to the region forest, so there is no square edge at 10 km. */
export const LAND_COVER_EDGE_FADE_M = 1_000

export function decodeLandCover(lc: { cellM: number; n: number; rle: string }): { cellM: number; n: number; codes: Uint8Array } {
  const codes = new Uint8Array(lc.n * lc.n)
  let at = 0
  for (const m of lc.rle.matchAll(/([.a-z])(\d+)/g)) {
    const code = Math.max(0, LAND_COVER_CLASSES.indexOf(m[1]))
    const end = Math.min(codes.length, at + Number(m[2]))
    codes.fill(code, at, end)
    at = end
  }
  return { cellM: lc.cellM, n: lc.n, codes }
}

/**
 * Share of the region forest to keep at world (wx, wz) from all loaded kits' OSM land cover: 1 outside every kit grid
 * and on unmapped cells, fading back to 1 over each grid's last kilometre.
 */
export function stationKitTreeKeep(wx: number, wz: number, city = false): number {
  // The city radius also protects streets and settlements. Only relax it for
  // confirmed forest outside the area already planted from the full kit.
  let allowed = !city || stationKitGreenAt(wx, wz)
  let out = 1
  for (const b of builtUps.values()) {
    const g = b.landCover
    if (!g) continue
    const dx = wx - b.originX
    const dz = wz - b.originZ
    const half = (g.n * g.cellM) / 2
    const a = dx * b.fx + dz * b.fz + half
    const l = dx * b.lx + dz * b.lz + half
    const i = Math.floor(a / g.cellM)
    const j = Math.floor(l / g.cellM)
    if (i < 0 || j < 0 || i >= g.n || j >= g.n) continue
    const code = g.codes[i * g.n + j]
    const keep = LAND_COVER_TREE_KEEP[code] ?? 1
    if (keep === 0) return 0
    if (!allowed) {
      const radiusSq = dx * dx + dz * dz
      if (code === 1 && radiusSq > STATION_KIT_TREE_CORE_M ** 2) allowed = true
      // The settlement mask also includes 250 m corridor tiles. Beyond the
      // kit streets, their footprint coverage thins gardens continuously.
      if (radiusSq > STATION_KIT_CITY_RADIUS_M ** 2 && code === 5) allowed = true
    }
    const edge = Math.min(a, l, 2 * half - a, 2 * half - l)
    const t = Math.min(1, edge / LAND_COVER_EDGE_FADE_M)
    out = Math.min(out, 1 + (keep - 1) * t)
  }
  return allowed ? out : 0
}

/** The ground beside the line is built in pieces of this length. */
export const TRACKSIDE_STEP_M = 16
export const TRACKSIDE_HALF_M = 104
export const RAIL_BED_HALF_M = 2.2

type KitWaterTest = { originX: number; originY: number; originZ: number; contains: readonly ((x: number, z: number) => boolean)[]; banks: readonly (readonly number[])[] }
const kitWaters = new Map<string, KitWaterTest>()

/** The mapped water of a loaded kit (world/water/kitWater.ts), in metres around the stop. */
export function setStationKitWater(key: string, water: KitWaterTest | null): void {
  if (water ? kitWaters.set(key, water) : kitWaters.delete(key)) recordBuiltUpChange(key)
}

// A curved line can put the drawn river outside its along/side buffer. Keep its
// actual triangles separate from kit banks, which encourage extra shoreline trees.
const legTreeWater = new Set<HouseFootprints>()

export function setLegTreeWater(midS: number, water: HouseFootprints, active: boolean): void {
  if (active) legTreeWater.add(water)
  else if (!legTreeWater.delete(water)) return
  recordBuiltUpChange(midS)
}

export function insideLegWater(wx: number, wz: number): boolean {
  for (const water of legTreeWater) if (water.near(wx, wz, 0.01)) return true
  return false
}

/** Metres into the drawn river of a line: negative on its bank, `-Infinity` away from it. */
export function legWaterDepth(wx: number, wz: number): number {
  let best = -Infinity
  for (const water of legTreeWater) best = Math.max(best, water.depth(wx, wz))
  return best
}

/** Rows of x, y, z and the way to the land in x and z on the water line of the natural banks, in the world. */
export function* stationKitBanks(): Generator<readonly [number, number, number, number, number]> {
  for (const w of kitWaters.values()) for (const b of w.banks) for (let i = 0; i < b.length; i += 5) yield [b[i] + w.originX, b[i + 1] + w.originY, b[i + 2] + w.originZ, b[i + 3], b[i + 4]]
}

/** Land beside mapped water. */
export function besideStationKitWater(wx: number, wz: number, reachM: number): boolean {
  return kitWaters.size > 0 && !insideStationKitWater(wx, wz) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, z]) => insideStationKitWater(wx + x * reachM, wz + z * reachM))
}

export function insideStationKitWater(wx: number, wz: number): boolean {
  for (const w of kitWaters.values()) if (w.contains.some((test) => test(wx - w.originX, wz - w.originZ))) return true
  return false
}

/** Railway yard or water of a loaded kit: no trees, shrubs, rocks or line fences stand there. */
export function insideStationKitYard(wx: number, wz: number): boolean {
  if (insideStationKitWater(wx, wz)) return true
  for (const b of builtUps.values()) {
    const dx = wx - b.originX, dz = wz - b.originZ
    if (b.yardAt?.(dx * b.fx + dz * b.fz, dx * b.lx + dz * b.lz)) return true
  }
  return false
}

/** Whether a loaded kit draws a building within `marginM` of world (wx, wz). */
export function nearStationKitHouse(wx: number, wz: number, marginM: number): boolean {
  for (const b of builtUps.values()) {
    const dx = wx - b.originX, dz = wz - b.originZ
    if (b.houses?.near(dx * b.fx + dz * b.fz, dx * b.lx + dz * b.lz, marginM)) return true
  }
  return false
}

let grassVersion = 0

export function setStationKitGrass(key: string, grass: YardGrass | undefined): void {
  const kit = builtUps.get(key)
  if (!kit || !grass) return
  kit.grass = grass
  grassVersion++
}

/** Changes whenever the kit cities or their grass change. */
export function stationKitGrassVersion(): number {
  return builtUpVersion + grassVersion
}

/** Grass that a loaded kit city keeps at world (wx, wz) beside its tracks. */
export function stationKitGrassNear(wx: number, wz: number): boolean {
  for (const b of builtUps.values()) {
    const dx = wx - b.originX, dz = wz - b.originZ
    if (b.grass?.near(dx * b.fx + dz * b.fz, dx * b.lx + dz * b.lz)) return true
  }
  return false
}

export function stationKitGrassAt(wx: number, wz: number, noise: number): number {
  let share = 0
  for (const b of builtUps.values()) {
    if (!b.grass) continue
    const dx = wx - b.originX, dz = wz - b.originZ
    share = Math.max(share, b.grass.at(dx * b.fx + dz * b.fz, dx * b.lx + dz * b.lz, noise))
  }
  return share
}

const DEFAULT_KIT_KEY = '__default__'
const builtUps = new Map<string, StationKitBuiltUp>()
let builtUpVersion = 0
const BUILT_UP_LOG_MAX = 24
const builtUpChangeLog: { version: number; stopS: number }[] = []

function recordBuiltUpChange(key: string | number): void {
  builtUpVersion++
  const at = typeof key === 'string' ? key.lastIndexOf('@') : -1
  const parsed = typeof key === 'number' ? key : at >= 0 ? Number(key.slice(at + 1)) : Number.NaN
  builtUpChangeLog.push({ version: builtUpVersion, stopS: Number.isFinite(parsed) ? parsed : Number.NaN })
  if (builtUpChangeLog.length > BUILT_UP_LOG_MAX) builtUpChangeLog.shift()
}

/**
 * Returns the route distances (`stopS`) of station kits whose built-up or street-tree masks changed
 * since `sinceVersion`, or `null` if a global reset or older version requires checking all kits.
 */
export function stationKitBuiltUpChangedStops(sinceVersion: number): readonly number[] | null {
  if (sinceVersion >= builtUpVersion) return []
  if (builtUpChangeLog.length === 0 || sinceVersion < builtUpChangeLog[0].version - 1) return null
  const out: number[] = []
  for (let i = 0; i < builtUpChangeLog.length; i++) {
    const entry = builtUpChangeLog[i]
    if (entry.version <= sinceVersion) continue
    if (!Number.isFinite(entry.stopS)) return null
    if (!out.includes(entry.stopS)) out.push(entry.stopS)
  }
  return out
}

export const builtUpTileKey = (i: number, j: number) => (i + 512) * 1024 + (j + 512)

export function setStationKitBuiltUpFor(key: string, next: StationKitBuiltUp | null): void {
  const prev = builtUps.get(key) ?? null
  if (next === prev) return
  if (next) builtUps.set(key, next)
  else builtUps.delete(key)
  recordBuiltUpChange(key)
}

export function setStationKitBuiltUp(next: StationKitBuiltUp | null): void {
  if (next === null) {
    if (builtUps.size === 0) return
    builtUps.clear()
    recordBuiltUpChange(DEFAULT_KIT_KEY)
    return
  }
  setStationKitBuiltUpFor(DEFAULT_KIT_KEY, next)
}

const yardGantries = new Map<string, ReadonlySet<number>>()
let yardGantryVersion = 0

/** Route metres of the double-track portals that the wide yard gantries of a loaded kit replace. */
export function setYardGantries(key: string, portals: ReadonlySet<number> | null): void {
  if (portals?.size) yardGantries.set(key, portals)
  else if (!yardGantries.delete(key)) return
  yardGantryVersion++
}

export function underYardGantry(portalS: number): boolean {
  for (const set of yardGantries.values()) if (set.has(Math.round(portalS))) return true
  return false
}

export function yardGantriesVersion(): number {
  return yardGantryVersion
}

const BESIDE_STEP_M = 10
const BESIDE_CLEAR_M = 1.95
const BESIDE_REACH_M = 9
const besideTracks = new Map<string, ReadonlyMap<number, readonly number[]>>()

export const besideTrackRows = { stepM: BESIDE_STEP_M, reachM: BESIDE_REACH_M }

/** Mapped tracks beside the game line: their offsets to its right, by route distance over `besideTrackRows.stepM`. */
export function setBesideTracks(key: string, rows: ReadonlyMap<number, readonly number[]> | null): void {
  if (rows?.size) besideTracks.set(key, rows)
  else if (!besideTracks.delete(key)) return
  yardGantryVersion++
}

/** The place nearest to `lateralM` (right of the line), away from the line, where a post does not stand in a mapped track. Null: none near. */
export function clearOfTracks(s: number, lateralM: number, clearM = BESIDE_CLEAR_M): number | null {
  const k = Math.floor(s / BESIDE_STEP_M), near: number[] = []
  for (const rows of besideTracks.values()) for (const q of [k, k + 1]) {
    const list = rows.get(q)
    if (list) appendAll(near, list)
  }
  const step = lateralM < 0 ? -0.25 : 0.25
  for (let lat = lateralM; Math.abs(lat) <= Math.max(BESIDE_REACH_M, Math.abs(lateralM)); lat += step) if (near.every((t) => Math.abs(t - lat) >= clearM)) return lat
  return null
}

/** Whether both legs of a standard double-track catenary portal (-2.85 m, +7.05 m right of Track 1) clear mapped yard tracks and a widened Track 2. */
export function mastLegsClear(s: number, track2Lat?: number): boolean {
  if (track2Lat !== undefined && track2Lat > 0 && Math.abs(track2Lat - 7.05) < BESIDE_CLEAR_M) return false
  return clearOfTracks(s, -2.85) === -2.85 && clearOfTracks(s, 7.05) === 7.05
}

/** Spatial test returning true when world (wx, wz) lies within `clearM` of any mapped station-kit track segment. */
export type StationKitTrackHit = (wx: number, wz: number, clearM: number) => boolean
const kitTrackHits = new Map<string, StationKitTrackHit>()
let kitTrackHitsVersion = 0

export function setStationKitTracksFor(key: string, hit: StationKitTrackHit | null): void {
  if (hit) kitTrackHits.set(key, hit)
  else if (!kitTrackHits.delete(key)) return
  kitTrackHitsVersion++
}

export function stationKitTracksVersion(): number {
  return kitTrackHitsVersion
}

export function nearStationKitTrack(wx: number, wz: number, clearM = 2.1): boolean {
  for (const hit of kitTrackHits.values()) if (hit(wx, wz, clearM)) return true
  return false
}

/** Spatial test returning true when an overhead station-kit bridge deck soffit crosses above world (wx, y, wz). */
export type StationKitOverpassHit = (wx: number, wz: number, railY: number) => boolean
const kitOverpassHits = new Map<string, StationKitOverpassHit>()
let kitOverpassHitsVersion = 0

export function setStationKitOverpassesFor(key: string, hit: StationKitOverpassHit | null): void {
  if (hit) kitOverpassHits.set(key, hit)
  else if (!kitOverpassHits.delete(key)) return
  kitOverpassHitsVersion++
}

export function stationKitOverpassesVersion(): number {
  return kitOverpassHitsVersion
}

export function underStationKitOverpass(wx: number, wz: number, railY: number): boolean {
  for (const hit of kitOverpassHits.values()) if (hit(wx, wz, railY)) return true
  return false
}

const kitTreesMap = new Map<string, Float64Array>()
let mergedKitTrees: Float64Array | null = null
let mergedKitTreesDirty = false

/** Registers or removes OSM street and park trees for one loaded kit (four numbers each: wx, wz, s, crown scale). */
export function setStationKitTreesFor(key: string, next: Float64Array | null): void {
  const prev = kitTreesMap.get(key) ?? null
  if (next === prev) return
  if (next && next.length > 0) kitTreesMap.set(key, next)
  else kitTreesMap.delete(key)
  mergedKitTreesDirty = true
  recordBuiltUpChange(key)
}

const legTreesMap = new Map<string, Float64Array>()
/** The same for the mapped trees of a city beside an open line. They stand on both arms of a branch. */
export function setLegTreesFor(key: string, next: Float64Array | null): void {
  if (next?.length) legTreesMap.set(key, next)
  else legTreesMap.delete(key)
}
export const legTrees = (): Iterable<Float64Array> => legTreesMap.values()

export function stationKitTrees(): Float64Array | null {
  if (mergedKitTreesDirty) {
    mergedKitTreesDirty = false
    if (kitTreesMap.size === 0) {
      mergedKitTrees = null
    } else if (kitTreesMap.size === 1) {
      mergedKitTrees = kitTreesMap.values().next().value!
    } else {
      let total = 0
      for (const a of kitTreesMap.values()) total += a.length
      const out = new Float64Array(total)
      let off = 0
      for (const a of kitTreesMap.values()) {
        out.set(a, off)
        off += a.length
      }
      mergedKitTrees = out
    }
  }
  return mergedKitTrees
}

/** Closed 360-degree city ring painted from the loaded kit (StationPanorama.ts), seen from the stop. */
export interface StationKitPanorama {
  stopS: number
  albedo: HTMLCanvasElement | OffscreenCanvas
  emissive: HTMLCanvasElement | OffscreenCanvas
  /** Elevation (deg) of the top image row and the image row on the horizon. */
  maxElevDeg: number
  groundV: number
  /** Highest drawn elevation per column (deg). */
  profile: Float32Array
  /** Real ground elevation (m ASL) of the stop, used to align the ring snow line with 3D terrain. */
  stopElevM?: number
  /** Effective distance (m) of the terrain ridge crest per column (length PANORAMA_WIDTH). */
  ridgeDistM?: Float32Array
}

const kitPanoramas = new Map<string, StationKitPanorama>()
type PanoramaEvictListener = (evicted: StationKitPanorama) => void
const panoramaEvictListeners = new Set<PanoramaEvictListener>()

/** Subscribes to station panorama evictions so GPU textures can be disposed immediately on kit release. */
export function onStationKitPanoramaEvicted(listener: PanoramaEvictListener): () => void {
  panoramaEvictListeners.add(listener)
  return () => {
    panoramaEvictListeners.delete(listener)
  }
}

function releaseEvictedPanorama(evicted: StationKitPanorama): void {
  for (const listener of panoramaEvictListeners) listener(evicted)
  if (evicted.albedo && evicted.albedo.width > 0) {
    evicted.albedo.width = 0
    evicted.albedo.height = 0
  }
  if (evicted.emissive && evicted.emissive.width > 0) {
    evicted.emissive.width = 0
    evicted.emissive.height = 0
  }
}

export function setStationKitPanoramaFor(key: string, next: StationKitPanorama | null): void {
  const prev = kitPanoramas.get(key) ?? null
  if (prev === next) return
  if (next) kitPanoramas.set(key, next)
  else kitPanoramas.delete(key)
  if (prev) releaseEvictedPanorama(prev)
}

let stationKitCurtainActive = false

/** Signals whether the opaque entry or station-jump curtain is currently covering the viewport. */
export function setStationKitCurtainActive(active: boolean): void {
  stationKitCurtainActive = active
}

export function isStationKitCurtainActive(): boolean {
  return stationKitCurtainActive
}

/** Returns the loaded city panorama nearest to `trainS` (or the sole loaded one when `trainS` is omitted). */
export function stationKitPanorama(trainS?: number): StationKitPanorama | null {
  if (kitPanoramas.size === 0) return null
  if (kitPanoramas.size === 1 || typeof trainS !== 'number' || !Number.isFinite(trainS)) {
    return kitPanoramas.values().next().value ?? null
  }
  let best: StationKitPanorama | null = null
  let bestD = Infinity
  for (const p of kitPanoramas.values()) {
    const d = Math.abs(alongFromStop(trainS, p.stopS))
    if (d < bestD) {
      bestD = d
      best = p
    }
  }
  return best
}

export function stationKitBuiltUpVersion(): number {
  return builtUpVersion
}

/** Footprint cover (0..1) of the kit city tile under world (wx, wz); 0 outside every loaded kit. */
export function stationKitBuiltUpCover(wx: number, wz: number): number {
  let best = 0
  for (const b of builtUps.values()) {
    const v = b.cover.get(builtUpTileKey(...tileAt(b, wx, wz))) ?? 0
    if (v > best) best = v
  }
  return best
}

function tileAt(b: StationKitBuiltUp, wx: number, wz: number): [number, number] {
  const dx = wx - b.originX
  const dz = wz - b.originZ
  return [Math.floor((dx * b.fx + dz * b.fz) / b.tileM), Math.floor((dx * b.lx + dz * b.lz) / b.tileM)]
}

/** Footprint cover (0..1) of the corridor tile under world (wx, wz); 0 outside every loaded kit's corridor. */
export function stationKitCorridorCover(wx: number, wz: number): number {
  let best = 0
  for (const b of builtUps.values()) {
    const v = b.corridor?.get(builtUpTileKey(...tileAt(b, wx, wz))) ?? 0
    if (v > best) best = v
  }
  return best
}

/** True where any loaded kit city has a park, wood or cemetery: trees may stand there inside the city. */
export function stationKitGreenAt(wx: number, wz: number): boolean {
  for (const b of builtUps.values()) {
    if (b.green.length === 0) continue
    const dx = wx - b.originX
    const dz = wz - b.originZ
    const a = dx * b.fx + dz * b.fz
    const l = dx * b.lx + dz * b.lz
    for (const g of b.green) {
      if (a < g.a0 || a > g.a1 || l < g.l0 || l > g.l1) continue
      let inside = false
      const r = g.ring
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        if (r[i][1] > l !== r[j][1] > l && a < ((r[j][0] - r[i][0]) * (l - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside
      }
      if (inside) return true
    }
  }
  return false
}
