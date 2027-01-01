import type { Vector3 } from 'three/webgpu'
import { applyPortlandCrossings, portlandCrossingBreaksFence } from '../../crossings'
import { bostonBank, bostonGeo, bostonTunnel, SOUTH_RAIL_Y, SOUTH_S } from '../BostonDeparture'
import { split, west, type Leg } from './track'
import { coastLand, northLand, portlandGeometry as rail } from './geometry'
import { sideCutTop } from './sideCuts'
import common from './common.json'
import coastFeatures from './coastFeatures.json'
import northFeatures from './northFeatures.json'
import coast from './coast.json'
import { cityMapped, cityPaved, cityPavedShare } from './cityGround'
import plan from './plan.json'
import sites from './sites.json'
import strips from './strips.json'
import { WEST_LAND_M, westColumns, westLand, westLandShare } from './westLand'

function stationPad(offset: number): number {
  const f = Math.min(1, (430 - Math.abs(offset)) / 155)
  return f * f * (3 - 2 * f)
}

// Terrain sampling is hot, so the crossings and bridges of a line stand in cells of the line.
const CELL_M = 32
interface Work { at: number; width?: number; span?: number; way?: number }
function worksOf(list: readonly Work[], start: number) {
  const cells = new Map<number, Work[]>()
  for (const work of list) {
    if (!work.width && !work.span) continue
    const reach = (work.span ?? 0) / 2 + CELL_M
    for (let i = Math.floor((work.at - reach) / CELL_M); i <= Math.floor((work.at + reach) / CELL_M); i++) cells.set(i, [...(cells.get(i) ?? []), work])
  }
  const most = (d: number, share: (work: Work, off: number) => number) => {
    let out = 0
    for (const work of cells.get(Math.floor((start - d) / CELL_M)) ?? []) out = Math.max(out, share(work, Math.abs(start - d - work.at)))
    return Math.min(1, out)
  }
  return {
    /** Both ends of each bridge, as distances `d`. */
    spans: list.filter((work) => work.span).map(({ at, span }) => [start - at - span! / 2, start - at + span! / 2] as const),
    /** 1 on a level crossing, 0 from 24 m beside it. */
    crossing: (d: number) => most(d, (work, off) => work.width ? (24 - off) / 10 : 0),
    /** Let the station pad meet the surveyed riverbank over the last 30 m before an abutment. */
    bank: (d: number, lateralM: number) => most(d, (work, off) => {
      if (!work.span) return 0
      // At the short Saco underpass keep the lower street and its approaches
      // intact. Only the outer bank needs the longer transition there.
      const share = work.way === 303437606 ? Math.min(1, Math.max(0, (Math.abs(lateralM) - 28) / 20)) : 1
      return share * Math.min(1, (work.span / 2 + 30 - off) / 30)
    }),
    /** The rail opening itself still ends at the abutments. */
    bridge: (d: number) => most(d, (work, off) => work.span ? (work.span / 2 - off) / 1.5 : 0),
    /** Smooth outer embankment shoulder at the deep Salmon Falls River gorge abutment (way 222811777). */
    gorgeBank: (d: number) => most(d, (work, off) => work.way === 222811777 ? (work.span! / 2 + 24 - off) / 24 : 0)
  }
}
const works = { coast: worksOf(coastFeatures, rail.junction), north: worksOf(northFeatures, rail.toe), west: worksOf([], 0) }
const last = rail.toe - rail.arm.at(-1)!.s
const first = rail.out.at(-1)!.s
const AZIMUTH = 20.321733 * Math.PI / 180, DEGREE_M = 111195
/** The map points on the corrected line. */
const scale = (coords: number[][], controls: typeof west, origin: number, leg: Leg) =>
  coords.map(([, lat, lon], i) => {
    const { s, p } = controls[i], { x, z } = (controls === rail.coastRows ? rail.coastPosition(rail.junction - s) : rail.position(leg, leg === 'north' ? rail.toe - s : s)).sub(p)
    return {
      lat: lat + (x * Math.sin(AZIMUTH) + z * Math.cos(AZIMUTH)) / DEGREE_M,
      lon: lon + (z * Math.sin(AZIMUTH) - x * Math.cos(AZIMUTH)) / DEGREE_M / Math.cos(lat * Math.PI / 180),
      journey: origin + s,
    }
  })
export const westMap = [...scale(common.west.points, west, 0, 'west').slice(0, -1), ...scale(plan.west, rail.out, 0, 'west')]
export const northMap = scale(plan.north, rail.arm, 2 * rail.stop - rail.toe, 'north')
export const coastMap = scale(coast.points, rail.coastRows, 2 * rail.stop - rail.junction, 'north')
function interpolate(points: typeof westMap, j: number) {
  let a = 0,
    b = points.length - 1
  while (b - a > 1) {
    const k = (a + b) >> 1
    if (points[k].journey <= j) a = k
    else b = k
  }
  const A = points[a],
    B = points[b],
    u = (j - A.journey) / (B.journey - A.journey)
  return { lat: A.lat + (B.lat - A.lat) * u, lon: A.lon + (B.lon - A.lon) * u }
}
export const portlandStationSites = sites.filter(site => site.pack)

/** The stretches beside a stop, in metres along the line, where a part stands in the ditch or the fence. Sides without a fence are absent. */
export type StationStrip = Record<'ditch' | 'fence', Partial<Record<'-1' | '1', number[][]>>>
const stationStrips = strips as unknown as Record<string, StationStrip>
/** Up to here the kit of Boston South draws the walls beside the line (tools/station-refs/levels/boston-south.json). */
const CITY_WALLS_M = 2020
/** Beside this strip of the two tracks the real ground starts. On the bed it would lie over the rails. */
const BED_LEFT_M = 5, BED_RIGHT_M = 9, BED_FADE_M = 7
/** Least room between the rail and the ground under a bridge: the model often holds the road at the level of the deck. */
const UNDER_BRIDGE_M = 5
const DITCH_M = 0.75
/** Behind the switch the real ground takes over from the level yard in this distance. */
const YARD_FADE_M = 150
/** The ground at the foot of the ballast, below the rail. It leaves the whole shoulder of both tracks in view. */
const BALLAST_FOOT_M = 0.58
/** Track side, foot of the ballast, ditch bed and field side, on columns of the terrain mesh. */
const DITCHES = [[0, -4, -7.5, -11.5], [4, 7.5, 11.5, 18]]

/** Brings the start of both legs, 7.2 km before Boston South, to a positive distance. */
const LEAD_M = 8_000
/** Within this distance of the switch both legs are in the world. */
export const FORK_REACH_M = 12_000

/** January and July means of 1991–2020 (NOAA), brought to sea level: Boston Logan, Worcester and Portland Jetport. */
const NORMALS = [[42.3606, -71.0097, -1.18, 23.42], [42.2706, -71.8731, -2.12, 23.58], [43.6497, -70.3002, -4.31, 21.39]]

/** The plane through the three stations gives the climate of every place on the line. */
function newEnglandNormals(lat: number, lon: number) {
  const [[y0, x0, ...a], [y1, x1, ...b], [y2, x2, ...c]] = NORMALS
  const area = (y1 - y0) * (x2 - x0) - (y2 - y0) * (x1 - x0)
  const v = ((lat - y0) * (x2 - x0) - (y2 - y0) * (lon - x0)) / area, w = ((y1 - y0) * (lon - x0) - (lat - y0) * (x1 - x0)) / area
  const [janMeanC, julMeanC] = [0, 1].map(k => a[k] + (b[k] - a[k]) * v + (c[k] - a[k]) * w)
  return { janMeanC, julMeanC, normalsElevM: 0 }
}

export class PortlandRoute {
  // The streamer has two arm slots at a switch. They can be reused at
  // Portland, long after the arms at Allston have gone out of range.
  // The through arm uses the first slot, the PTC spur the second.
  get atPortlandFork() { return this.distance < rail.junction + 2 * FORK_REACH_M }
  get coast() { return this.atPortlandFork && this.leg === 'west' }
  private get alignment(): Leg { return this.atPortlandFork ? 'north' : this.leg }
  public leg: Leg = 'west'
  public distance = 0
  /** The arm that owns the line before the switch. It is north on both sides of the point where the fork changes. */
  get sharedLeg(): Leg { return this.atPortlandFork ? 'north' : 'west' }
  get forkS() { return SOUTH_S - (this.atPortlandFork ? rail.junction : rail.toe) }

  nearFork(): boolean { return Math.abs(SOUTH_S - this.distance - this.forkS) < FORK_REACH_M }

  /** Runs `fn` with the line of one leg. */
  onLeg<T>(leg: Leg, fn: () => T): T {
    const active = this.leg
    this.leg = leg
    try { return fn() } finally { this.leg = active }
  }

  get journeyDistance(): number {
    return this.alignment === 'north' ? 2 * rail.stop - this.distance : this.distance
  }

  position(s: number, out: Vector3): Vector3 {
    const d = SOUTH_S - s
    if (this.coast && d < rail.junction) {
      if (d >= rail.coastEnd) return out.copy(rail.coastPosition(d))
      const edge = rail.coastPosition(rail.coastEnd)
      return out.copy(edge).addScaledVector(rail.coastPosition(rail.coastEnd + 1).sub(edge), d - rail.coastEnd)
    }
    const end = d > first ? first : this.alignment === 'north' && d < last ? last : null
    // Only terrain stencils extend beyond mapped running rail.
    if (end === null) return out.copy(rail.position(this.alignment, d))
    const h = end === first ? -1 : 1
    const point = rail.position(this.alignment, end)
    return out.copy(point).addScaledVector(rail.position(this.alignment, end + h).sub(point), (d - end) / h)
  }

  bank(s: number): number { return this.alignment === 'north' ? 0 : bostonBank(s) }

  /** `cover` and `hall` are metres along the line. The map gives the cover, and the hall holds its platform. */
  private inside(s: number, part: 'cover' | 'hall', spare = 0): number {
    let most = 0
    for (const site of portlandStationSites) {
      const range = site[part]
      if (!range || site.leg !== this.alignment) continue
      const along = site.d - (SOUTH_S - s)
      most = Math.max(most, Math.min(1, Math.min(along - range[0], range[1] - along) / (spare || 1e-3) + (spare ? 1 : 0)))
    }
    return most
  }

  /** The stop draws the walls and the roof here. */
  hall(s: number): boolean { return this.inside(s, 'hall') > 0 }

  /** From here on the land lies on the roof of the hall and of the cover. */
  coverLand(s: number): boolean { return this.westArm(SOUTH_S - s) && SOUTH_S - s > WEST_LAND_M + 3 }

  /** Metres beside the rail that the Pike tunnel takes where the land steps up onto its roof, at the kit of Boston South and at its west mouth. */
  roadBore(s: number): readonly [number, number] { return SOUTH_S - s < 2_400 ? [-36.4, -13.1] : [-33.2, -6] }

  tunnel(s: number): number {
    if (this.inside(s, 'cover') > 0) return 1
    return this.alignment === 'north' || SOUTH_S - s > split ? 0 : bostonTunnel(s)
  }

  geo(position: { x: number; z: number }) {
    if (this.coast && this.distance < rail.junction) return interpolate(coastMap, this.journeyDistance)
    if (this.alignment === 'north' && this.distance < rail.toe) return interpolate(northMap, this.journeyDistance)
    return this.distance <= split ? bostonGeo(position) : interpolate(westMap, this.distance)
  }

  /** Real place and climate of the train. */
  place(position: { x: number; z: number }) {
    const { lat, lon } = this.geo(position)
    const land = this.land(this.distance)
    return { lat, lon, elevationM: land ? land.altitude(this.from(this.distance)) : northLand.altitude(0), normals: newEnglandNormals(lat, lon) }
  }

  overhead(s: number): boolean { return this.alignment === 'west' && SOUTH_S - s <= split }

  railExtent(s: number): number {
    return Math.max(SOUTH_S - first, Math.min(s, this.alignment === 'north' ? SOUTH_S - (this.coast ? rail.coastEnd : last) : SOUTH_S + 34 - 466))
  }

  private siteAt(s: number) {
    return portlandStationSites.find(candidate =>
      candidate.groundFit && Boolean(candidate.coast) === this.onCoast(SOUTH_S - s) && candidate.leg === this.alignment && Math.abs(SOUTH_S - s - candidate.d) < 430)
  }

  /** Share of the ditch that a stop leaves free on one side of the line. */
  private ditchShare(s: number, side: -1 | 1): number {
    const site = this.siteAt(s), blocked = site && stationStrips[site.pack!]?.ditch[side]
    if (!blocked) return 1
    const along = site.d - (SOUTH_S - s)
    return blocked.reduce((free, [from, to]) => Math.min(free, Math.max(0, from - 6 - along, along - to - 6) / 6), 1)
  }

  crossingBreaksFence(s: number): boolean {
    const d = SOUTH_S - s
    if (this.works(d).crossing(d) > 0) return true
    if (this.onCoast(d) || (this.alignment === 'north' && d < rail.toe)) {
      return portlandCrossingBreaksFence(this.onCoast(d) ? 'coast' : 'north', s - SOUTH_S + LEAD_M)
    }
    return false
  }

  stationFence(s: number, side: -1 | 1): boolean {
    if (this.crossingBreaksFence(s) || this.bridge(s)) return false
    if (this.alignment === 'west' && SOUTH_S - s < CITY_WALLS_M) return false
    const site = this.siteAt(s), blocked = site && stationStrips[site.pack!]?.fence[side]
    if (!blocked) return false
    const along = site.d - (SOUTH_S - s)
    return !blocked.some(([from, to]) => along > from - 2 && along < to + 2)
  }

  /** A bridge of the line with its own railings. */
  bridge(s: number): boolean { return this.works(SOUTH_S - s).bridge(SOUTH_S - s) > 0 }

  /** Bridges of at least `lengthM` that touch a part of the route. */
  longBridges(from: number, to: number, lengthM: number): { from: number; to: number }[] {
    return this.works(SOUTH_S - (from + to) / 2).spans.filter(([a, b]) => b - a >= lengthM && SOUTH_S - b < to && SOUTH_S - a > from).map(([a, b]) => ({ from: SOUTH_S - b, to: SOUTH_S - a }))
  }

  nearLevelCrossing(s: number): boolean {
    return this.works(SOUTH_S - s).crossing(SOUTH_S - s) > 0
  }

  /** A level crossing between `s` and `metres` further on. */
  levelCrossingWithin(s: number, metres: number): boolean {
    for (let m = 0; Math.abs(m) < Math.abs(metres); m += Math.sign(metres) * CELL_M / 2) if (this.nearLevelCrossing(s + m)) return true
    return this.nearLevelCrossing(s + metres)
  }

  stationFactor(s: number): number {
    const site = this.siteAt(s)
    return Math.max(this.works(SOUTH_S - s).crossing(SOUTH_S - s), site ? stationPad(SOUTH_S - s - site.d) : 0)
  }

  /** The measured land beside the line. */
  private land(d: number) {
    return this.onCoast(d) ? coastLand : this.alignment === 'north' && d < rail.toe ? northLand : null
  }
  /** Metres after the start of that survey. */
  private from(d: number): number { return (this.onCoast(d) ? rail.junction : rail.toe) - d }
  private works(d: number) { return works[this.onCoast(d) ? 'coast' : this.alignment] }
  /** Both legs at Portland share the line up to the junction. */
  private onCoast(d: number): boolean { return this.coast && d < rail.junction }

  /** Both legs leave the switch through the same yard, on the ground of Boston. */
  inYard(d: number): boolean { return this.alignment === 'west' || (d > rail.toe - YARD_FADE_M && !this.atPortlandFork) }

  /** The line that both legs share before the switch, and the west arm behind it. */
  private westArm(d: number): boolean { return !this.atPortlandFork && (this.alignment === 'west' || d >= rail.toe) }

  /** Clear height of the cover between Back Bay and its west mouth, where the streets lie close over the rail. */
  coverCeiling(s: number): number | undefined { return this.westArm(SOUTH_S - s) && SOUTH_S - s > 2_090 ? 5.6 : undefined }

  /** Dartmouth Street lies this low over the rails at the end of Back Bay station. */
  streetOver(s: number): number | undefined { return this.westArm(SOUTH_S - s) && SOUTH_S - s > 1_990 && SOUTH_S - s <= 2_090 ? 5.4 : undefined }

  /** Whether a place of the survey is paved city ground. */
  paved(x: number, z: number): boolean { return !this.atPortlandFork && cityPaved(x, z) }

  /** Share of the trees of the region that stand here. A park in the city is a lawn with single trees. */
  treeShare(x: number, z: number): number { return this.atPortlandFork || !cityMapped(x, z) ? 1 : cityPaved(x, z) ? 0.1 : 0.25 }

  /** Share of paved ground, 0 to 1, for the look of the land. */
  pavedShare(x: number, z: number): number { return this.atPortlandFork ? 0 : cityPavedShare(x, z) }

  /** Offsets of the land's vertices in one row: they follow the walls of the open cut. */
  columns(s: number): readonly number[] | undefined {
    const d = SOUTH_S - s
    return this.westArm(d) ? westColumns(d) : undefined
  }

  /** How far the rail lies above its height at Boston South. The land of the region rises with it. */
  lift(trackElev: number): number { return trackElev - SOUTH_RAIL_Y }

  stationSurface(s: number, lateralM: number, trackElev: number, original: number): number {
    // The Pike and the adjoining yard occupy a common cut, not countryside with trackside ditches.
    // Measured lateral envelope, in the same station frame as the fixed assets.
    const d = SOUTH_S - s, land = this.land(d), from = this.from(d)
    const measured = this.westArm(d) ? westLandShare(d, lateralM) : 0
    if (this.inYard(d) && d >= 1250 && d < 8380 && (d <= 1870 || d >= 2840)) {
      // The viaduct swings inland at Grand Junction. Leave the Charles bank
      // beyond Soldiers Field Road on its measured grade.
      const yard = Math.max(0, Math.min(1, (d - 5700) / 95, (7010 - d) / 350))
      const width = lateralM > 0 ? (d < 1870 ? 30 : 19) : 54 + 64 * yard
      const join = this.westArm(d) ? 1 : 1 - from / YARD_FADE_M
      const mix = Math.min(1, join, (8380 - d) / 50, Math.max(0, (width + 20 - Math.abs(lateralM)) / 20))
      if (mix > 0) original += (trackElev - .22 - original) * mix
      if (mix === 1 && !measured) return original
    }
    if (measured) return original + (trackElev + westLand(d, lateralM) - original) * measured
    // The survey of the west arm ends the north arm too: one bank runs through the switch.
    if (this.alignment === 'north' && !this.atPortlandFork && d < rail.toe && from < YARD_FADE_M) original += (trackElev + westLand(d, lateralM) - original) * westLandShare(d, lateralM)
    const works = this.works(d), crossing = works.crossing(d), bridge = works.bridge(d)
    if (land && Math.abs(lateralM) < land.reach) {
      const weight = Math.min(1, from / YARD_FADE_M, (land.reach - Math.abs(lateralM)) / (land.reach * 0.32))
      const bed = 1 - Math.min(1, Math.max(0, (lateralM < 0 ? -lateralM - BED_LEFT_M : lateralM - BED_RIGHT_M) / BED_FADE_M))
      const shoulderBridge = Math.max(bridge, works.gorgeBank(d))
      let over = land.ground(from, -lateralM) - land.altitude(from)
      over += (Math.min(over, -UNDER_BRIDGE_M) - over) * bridge * bed
      original += (trackElev - 0.22 + over * (1 - bed * (1 - shoulderBridge)) - original) * weight
    }
    const site = this.siteAt(s)
    const stop = site ? Math.max(crossing, stationPad(d - site.d)) : 0
    const bank = site?.pack === 'r2-dover' || site?.pack === 'r2-saco'
      ? Math.max(bridge, works.bank(d, lateralM)) : bridge
    const blend = Math.max(stop * (1 - bank), this.inside(s, 'cover', 90)) * Math.min(1, Math.max(0, (148 - Math.abs(lateralM)) / 25))
    const road = crossing * Math.min(1, Math.max(0, (32 - Math.abs(lateralM)) / 10))
    const ground = original + (trackElev - 0.22 - original) * Math.max(blend, road)
    const [track, foot, bed, field] = DITCHES[lateralM < 0 ? 0 : 1], between = (a: number, b: number) => (lateralM - a) / (b - a)
    // An embankment sheds its water without a ditch.
    const level = Math.min(1, Math.max(0, ground - trackElev + 2))
    let shaped = ground
    if (between(track, field) > 0 && between(track, field) < 1 && level > 0 && this.tunnel(s) <= 0) {
      const shoulder = Math.max(0, ground - trackElev + BALLAST_FOOT_M)
      const drop = between(track, foot) < 1 ? shoulder * between(track, foot)
        : between(foot, bed) < 1 ? shoulder + (DITCH_M - shoulder) * between(foot, bed) : DITCH_M * between(field, bed)
      shaped = ground - drop * level * (1 - crossing) * (1 - bridge) * this.ditchShare(s, lateralM < 0 ? -1 : 1)
    }
    if (this.onCoast(d) || (this.alignment === 'north' && d < rail.toe)) {
      const banked = applyPortlandCrossings(shaped, this.onCoast(d) ? 'coast' : 'north', s - SOUTH_S + LEAD_M, lateralM, trackElev)
      return this.onCoast(d) ? banked : Math.min(banked, trackElev + sideCutTop(d, lateralM))
    }
    return shaped
  }
}
