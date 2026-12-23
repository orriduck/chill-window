import type { Vector3 } from 'three/webgpu'
import { bostonBank, bostonGeo, bostonTunnel, SOUTH_S } from '../BostonDeparture'
import { split, west, type Leg } from './track'
import { portlandGeometry as rail } from './geometry'
import common from './common.json'
import plan from './plan.json'
import sites from './sites.json'

export const PORTLAND_CRUISE_MS = 10 * 0.44704
const last = rail.toe - rail.arm.at(-1)!.s
const first = rail.out.at(-1)!.s
const scale = (coords: number[][], controls: typeof west, origin: number, sign: number) =>
  coords.map(([, lat, lon], i) => ({ lat, lon, journey: origin + sign * controls[i].s }))
const westMap = [...scale(common.west.points, west, 0, 1).slice(0, -1), ...scale(plan.west, rail.out, 0, 1)]
const northMap = scale(plan.north, rail.arm, 2 * rail.stop - rail.toe, 1)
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

export class PortlandRoute {
  public leg: Leg = 'worcester'
  public distance = 0

  get journeyDistance(): number {
    return this.leg === 'north' ? 2 * rail.stop - this.distance : this.distance
  }

  position(s: number, out: Vector3): Vector3 {
    const d = SOUTH_S - s
    const end = d > first ? first : this.leg === 'north' && d < last ? last : null
    // Only terrain stencils extend beyond mapped running rail.
    if (end === null) return out.copy(rail.position(this.leg, d))
    const h = end === first ? -1 : 1
    const point = rail.position(this.leg, end)
    return out.copy(point).addScaledVector(rail.position(this.leg, end + h).sub(point), (d - end) / h)
  }

  bank(s: number): number { return this.leg === 'north' ? 0 : bostonBank(s) }

  tunnel(s: number): number {
    return this.leg === 'north' || SOUTH_S - s > split ? 0 : bostonTunnel(s)
  }

  geo(position: { x: number; z: number }) {
    if (this.leg === 'north' && this.distance < rail.toe) return interpolate(northMap, this.journeyDistance)
    return this.distance <= split ? bostonGeo(position) : interpolate(westMap, this.distance)
  }

  overhead(s: number): boolean { return this.leg === 'worcester' && SOUTH_S - s <= split }

  railExtent(s: number): number {
    return Math.max(SOUTH_S - first, Math.min(s, this.leg === 'north' ? SOUTH_S - last : SOUTH_S + 34 - 466))
  }

  stationFactor(s: number): number {
    const site = portlandStationSites.find(candidate =>
      candidate.groundFit && candidate.leg === this.leg && Math.abs(SOUTH_S - s - candidate.d) < 430)
    if (!site) return 0
    const f = Math.min(1, (430 - Math.abs(SOUTH_S - s - site.d)) / 155)
    return f * f * (3 - 2 * f)
  }

  stationSurface(s: number, lateralM: number, trackElev: number, original: number): number {
    const blend = this.stationFactor(s) * Math.min(1, Math.max(0, (148 - Math.abs(lateralM)) / 25))
    return original + (trackElev - 0.22 - original) * blend
  }
}
