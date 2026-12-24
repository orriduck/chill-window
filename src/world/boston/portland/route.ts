import type { Vector3 } from 'three/webgpu'
import { bostonBank, bostonGeo, bostonTunnel, SOUTH_S } from '../BostonDeparture'
import { split, west, type Leg } from './track'
import { portlandGeometry as rail } from './geometry'
import common from './common.json'
import features from './coastFeatures.json'
import coast from './coast.json'
import plan from './plan.json'
import sites from './sites.json'
import strips from './strips.json'
import elevation from './elevation.json'

// Index the small windows in which the road crosses the ballast. Terrain
// sampling is hot, so do not search the entire list at each terrain vertex.
const crossings = new Map<number, number[]>()
for (const { at, width } of features) {
  if (!width) continue
  const cell = Math.floor(at / 32)
  for (let i = cell - 1; i <= cell + 1; i++) crossings.set(i, [...(crossings.get(i) ?? []), at])
}
function crossingWeight(d: number) {
  const offset = rail.junction - d, near = crossings.get(Math.floor(offset / 32))
  if (!near) return 0
  let distance = Infinity
  for (const s of near) distance = Math.min(distance, Math.abs(offset - s))
  return Math.min(1, Math.max(0, (24 - distance) / 10))
}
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
export const westMap = [...scale(common.west.points, west, 0, 'worcester').slice(0, -1), ...scale(plan.west, rail.out, 0, 'worcester')]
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
export function portlandMapLines() {
  return [westMap, northMap].map(line =>
    line.filter((_, i) => i === line.length - 1 || i % 8 === 0).map(({ lat, lon }) => ({ lat, lon })))
}

export const portlandStationSites = sites.filter(site => site.pack)

/** The stretches beside a stop, in metres along the line, where a part stands in the ditch or the fence. Sides without a fence are absent. */
export type StationStrip = Record<'ditch' | 'fence', Partial<Record<'-1' | '1', number[][]>>>
const stationStrips = strips as unknown as Record<string, StationStrip>
/** Up to here the kit of Boston South draws the walls beside the line (tools/station-refs/levels/boston-south.json). */
const CITY_WALLS_M = 2020
const DITCH_M = 0.75
/** The ground at the foot of the ballast, below the rail. It leaves the whole shoulder of both tracks in view. */
const BALLAST_FOOT_M = 0.58
/** Track side, foot of the ballast, ditch bed and field side, on columns of the terrain mesh. */
const DITCHES = [[0, -4, -7.5, -11.5], [4, 7.5, 11.5, 18]]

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
  // Portland, long after the Worcester arms have gone out of range.
  // The through arm uses the first slot, the PTC spur the second.
  get atPortlandFork() { return this.distance < rail.junction + 2 * FORK_REACH_M }
  get coast() { return this.atPortlandFork && this.leg === 'worcester' }
  private get alignment(): Leg { return this.atPortlandFork ? 'north' : this.leg }
  public leg: Leg = 'worcester'
  public distance = 0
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
    const { lat, lon } = this.geo(position), north = this.alignment === 'north' && this.distance < rail.toe
    if (this.coast && this.distance < rail.junction)
      return { lat, lon, elevationM: rail.altitude(this.distance), normals: newEnglandNormals(lat, lon) }
    const rows = elevation[north ? 'north' : 'west'], j = north ? this.journeyDistance : this.distance
    let k = 1
    while (k < rows.length - 1 && rows[k][0] < j) k++
    const [[a, low], [b, high]] = [rows[k - 1], rows[k]], u = Math.min(1, Math.max(0, (j - a) / (b - a)))
    return { lat, lon, elevationM: low + (high - low) * u, normals: newEnglandNormals(lat, lon) }
  }

  overhead(s: number): boolean { return this.alignment === 'worcester' && SOUTH_S - s <= split }

  railExtent(s: number): number {
    return Math.max(SOUTH_S - first, Math.min(s, this.alignment === 'north' ? SOUTH_S - (this.coast ? rail.coastEnd : last) : SOUTH_S + 34 - 466))
  }

  private siteAt(s: number) {
    return portlandStationSites.find(candidate =>
      candidate.groundFit && Boolean(candidate.coast) === this.coast && candidate.leg === this.alignment && Math.abs(SOUTH_S - s - candidate.d) < 430)
  }

  /** Share of the ditch that a stop leaves free on one side of the line. */
  private ditchShare(s: number, side: -1 | 1): number {
    const site = this.siteAt(s), blocked = site && stationStrips[site.pack!]?.ditch[side]
    if (!blocked) return 1
    const along = site.d - (SOUTH_S - s)
    return blocked.reduce((free, [from, to]) => Math.min(free, Math.max(0, from - 6 - along, along - to - 6) / 6), 1)
  }

  stationFence(s: number, side: -1 | 1): boolean {
    if (this.coast && crossingWeight(SOUTH_S - s)) return false
    if (this.alignment === 'worcester' && SOUTH_S - s < CITY_WALLS_M) return false
    const site = this.siteAt(s), blocked = site && stationStrips[site.pack!]?.fence[side]
    if (!blocked) return false
    const along = site.d - (SOUTH_S - s)
    return !blocked.some(([from, to]) => along > from - 2 && along < to + 2)
  }

  stationFactor(s: number): number {
    const site = this.siteAt(s)
    const crossing = this.coast ? crossingWeight(SOUTH_S - s) : 0
    if (!site) return crossing
    const f = Math.min(1, (430 - Math.abs(SOUTH_S - s - site.d)) / 155)
    return Math.max(crossing, f * f * (3 - 2 * f))
  }

  stationSurface(s: number, lateralM: number, trackElev: number, original: number): number {
    // The Pike and the adjoining yard occupy a common cut, not countryside with trackside ditches.
    // Measured lateral envelope, in the same station frame as the fixed assets.
    const d = SOUTH_S - s
    if (this.alignment === 'worcester' && d >= 1250 && d < 8380 && (d <= 1870 || d >= 2840)) {
      // The viaduct swings inland at Grand Junction. Leave the Charles bank
      // beyond Soldiers Field Road on its measured grade.
      const yard = Math.max(0, Math.min(1, (d - 5700) / 95, (7010 - d) / 350))
      const width = lateralM > 0 ? (d < 1870 ? 30 : 19) : 54 + 64 * yard
      const mix = Math.min(1, (8380 - d) / 50, Math.max(0, (width + 20 - Math.abs(lateralM)) / 20))
      if (mix > 0) original += (trackElev - .22 - original) * mix
      if (mix === 1) return original
    }
    if (this.coast && d < rail.junction && Math.abs(lateralM) < 250) {
      const weight = Math.min(1, (rail.junction - d) / 150, (250 - Math.abs(lateralM)) / 80)
      original += (trackElev - 0.22 + rail.ground(d, -lateralM) - original) * weight
    }
    const crossing = this.coast ? crossingWeight(d) : 0
    const stop = crossing && !this.siteAt(s) ? 0 : this.stationFactor(s)
    const blend = Math.max(stop, this.inside(s, 'cover', 90)) * Math.min(1, Math.max(0, (148 - Math.abs(lateralM)) / 25))
    const road = crossing * Math.min(1, Math.max(0, (32 - Math.abs(lateralM)) / 10))
    const ground = original + (trackElev - 0.22 - original) * Math.max(blend, road)
    const [track, foot, bed, field] = DITCHES[lateralM < 0 ? 0 : 1], between = (a: number, b: number) => (lateralM - a) / (b - a)
    // An embankment sheds its water without a ditch.
    const level = Math.min(1, Math.max(0, ground - trackElev + 2))
    if (between(track, field) <= 0 || between(track, field) >= 1 || level === 0 || this.tunnel(s) > 0) return ground
    const shoulder = Math.max(0, ground - trackElev + BALLAST_FOOT_M)
    const drop = between(track, foot) < 1 ? shoulder * between(track, foot)
      : between(foot, bed) < 1 ? shoulder + (DITCH_M - shoulder) * between(foot, bed) : DITCH_M * between(field, bed)
    return ground - drop * level * (1 - crossing) * this.ditchShare(s, lateralM < 0 ? -1 : 1)
  }
}
