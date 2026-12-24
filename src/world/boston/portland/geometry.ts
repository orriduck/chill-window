import plan from './plan.json'
import coast from './coast.json'
import profile from './coastGround.json'
import { Vector3 } from 'three/webgpu'
import sites from './sites.json'
import { smoothPlan } from '../../railPlan'
import { type Leg, commonTrack, split, west, westReach } from './track'
function assert(ok: boolean) {
  if (!ok) throw Error('Invalid west route')
}
assert.equal = (a: unknown, b: unknown) => assert(a === b)
type Row = [number, number, number]

/** The corrected line stays this near to the map, and nearer beside a platform. */
const REACH_M = 1.9, PLATFORM_REACH_M = 0.6, PLATFORM_M = 150
const LEAD_M = [40, 35, 30, 25, 20, 15, 10, 5]
const reach = (leg: Leg, distance: (s: number) => number) => {
  const stops = sites.filter(site => site.pack && site.leg === leg)
  return (s: number) => stops.reduce((least, { d }) =>
    Math.min(least, PLATFORM_REACH_M + Math.max(0, Math.abs(distance(s) - d) - PLATFORM_M) / 100), REACH_M)
}

function build() {
  const data = plan as unknown as {
    west: Row[]
    north: Row[]
    source: string
    fork: number
    stop: number
    ptc: number
  }
  assert.equal(data.source, '4ae3de5ad696d690a03fe42180d8ae904cb7439c1cf7d5d60c118f36977707a3')
  const join = west.at(-1)!
  assert.equal(join.id, data.west[0][0])
  const rad = Math.PI / 180,
    az = rad * 20.321733
  // Accumulate local EN steps, preserving map edge lengths. Not a global projection or measured Y.
  function controls(rows: Row[], s: number, start: Vector3) {
    const p = start.clone()
    return rows.map(([id, lat, lon], i) => {
      if (i) {
        const [, y, x] = rows[i - 1]
        const n = 111195 * (lat - y),
          e = 111195 * (lon - x) * Math.cos(((lat + y) * rad) / 2)
        s += Math.hypot(n, e)
        p.x += n * Math.sin(az) - e * Math.cos(az)
        p.z += n * Math.cos(az) + e * Math.sin(az)
      }
      return { id, s, p: p.clone() }
    })
  }
  const out = controls(data.west, join.s, join.p)
  const main = smoothPlan([...west, ...out.slice(1)], LEAD_M.map(m => ({ s: split - m, p: commonTrack(split - m) })), reach('worcester', s => s))
  const toe = out.find((a) => a.id === data.fork)!.s
  assert.equal(data.north[0][0], data.fork)
  assert.equal(out.at(-1)!.id, data.stop)
  const stop = out.at(-1)!.s - westReach
  const arm = controls(data.north, 0, main(toe))
  const branch = smoothPlan(arm, LEAD_M.map(m => ({ s: -m, p: main(toe + m) })), reach('north', s => toe - s))
  const mark = (id: number) => toe - arm.find((a) => a.id === id)!.s
  const site = mark(data.ptc)
  const position = (leg: Leg, d: number) => {
    if (leg === 'north' && d < toe) return branch(toe - d)
    return d <= split ? commonTrack(d) : main(d)
  }
  // The two arms of the Mountain Branch meet south of the platform. A
  // southbound move clears both switches before the other cab takes over.
  const junction = mark(coast.points[0][0])
  const change = junction + 55
  const coastRows = controls(coast.points as Row[], 0, position('north', junction))
  const coastLine = smoothPlan(coastRows, LEAD_M.map(m => ({ s: -m, p: position('north', junction + m) })), () => 0.6)
  const shoreMark = (id: number) => junction - coastRows.find(r => r.id === id)!.s
  const freeport = shoreMark(2446574840)
  const brunswick = shoreMark(2702928772)
  const coastEnd = junction - coastRows.at(-1)!.s
  const section = (d: number) => Math.max(0, Math.min(profile.rail.length - 1.00001, (junction - d) / profile.step))
  const blend = (a: number, b: number, u: number) => a + u * (b - a)
  const altitude = (d: number) => {
    const f = section(d), i = Math.floor(f)
    return blend(profile.rail[i], profile.rail[i + 1], f - i) / 10
  }
  const coastPosition = (d: number) => {
    if (d >= junction) return position('north', d)
    const p = coastLine(junction - d)
    p.y += (altitude(d) - altitude(junction)) * Math.min(1, (junction - d) / 120)
    return p
  }
  const ground = (d: number, left: number) => {
    const f = section(d), i = Math.floor(f), x = profile.offsets
    let j = 1
    while (j < x.length - 1 && x[j] < left) j++
    const sample = (r: number[]) => blend(r[j-1], r[j], (left - x[j-1]) / (x[j] - x[j-1]))
    return blend(sample(profile.ground[i]), sample(profile.ground[i + 1]), f - i) / 10 - altitude(d)
  }
  assert(Math.abs(2 * stop - site - 311051.717) < 0.002)
  return {
    out,
    junction, change, coastRows, coastPosition, altitude, ground, freeport, brunswick, coastEnd, shoreMark,
    arm,
    position,
    stop,
    toe,
    // The reference coach stops at the middle of the 122 m platform.
    end: site + 60,
    site,
    mark,
    join: join.s,
    union: out.find((a) => a.id === 13140195639)!.s,
  }
}
export const portlandGeometry = build()

/** Both the approach slabs and the vegetation cut use this road axis. */
export function crossingPoint(angle: number) {
  const u = Math.cos(angle), v = Math.sin(angle)
  return (l: number, w: number): [number, number] => [l * u + w * v, l * v - w * u]
}
