import plan from './plan.json'
import coast from './coast.json'
import coastSurvey from './coastGround.json'
import northSurvey from './northGround.json'
import { Vector3 } from 'three/webgpu'
import sites from './sites.json'
import { smoothPlan } from '../../railPlan'
import { type Leg, commonTrack, split, west, westReach } from './track'
function assert(ok: boolean) {
  if (!ok) throw Error('Invalid west route')
}
assert.equal = (a: unknown, b: unknown) => assert(a === b)
type Row = [number, number, number]

interface Survey { step: number; every: number; offsets: number[]; rail: number[]; ground: number[][]; wideStep?: number; wideOffsets?: number[]; wide?: number[][] }

/** Rail and ground of one line in metres above the sea (tools/station-refs/portland/ground.py), `from` metres after its start. */
function surveyed(data: Survey) {
  const { step, every, offsets, wideStep = 0, wideOffsets = [], wide = [] } = data
  const mix = (a: number, b: number, u: number) => a + u * (b - a)
  const at = (from: number, size: number, count: number) => {
    const f = Math.max(0, Math.min(count - 1.00001, from / size)), i = Math.floor(f)
    return [i, f - i]
  }
  const across = (rows: number[][], x: number[], left: number, [i, u]: number[]) => {
    let j = 1
    while (j < x.length - 1 && x[j] < left) j++
    const v = Math.min(1, Math.max(0, (left - x[j - 1]) / (x[j] - x[j - 1])))
    return mix(mix(rows[i][j - 1], rows[i][j], v), mix(rows[i + 1][j - 1], rows[i + 1][j], v), u) / 10
  }
  const reach = offsets.at(-1)!
  const near = (from: number, left: number) => across(data.ground, offsets, left, at(from, step * every, data.ground.length))
  return {
    /** Half width of the measured ground. */
    reach: wideOffsets.at(-1) ?? reach,
    altitude(from: number) {
      const [i, u] = at(from, step, data.rail.length)
      return mix(data.rail[i], data.rail[i + 1], u) / 10
    },
    ground(from: number, left: number) {
      const off = Math.abs(left)
      if (off <= reach || !wide.length) return near(from, left)
      const next = wideOffsets.find(x => x > reach)!, row = at(from, wideStep, wide.length)
      if (off >= next) return across(wide, wideOffsets, left, row)
      const side = Math.sign(left)
      return mix(near(from, side * reach), across(wide, wideOffsets, side * next, row), (off - reach) / (next - reach))
    }
  }
}
export const northLand = surveyed(northSurvey), coastLand = surveyed(coastSurvey)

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
    fork: number
    stop: number
    ptc: number
  }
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
  const main = smoothPlan([...west, ...out.slice(1)], LEAD_M.map(m => ({ s: split - m, p: commonTrack(split - m) })), reach('west', s => s))
  const toe = out.find((a) => a.id === data.fork)!.s
  assert.equal(data.north[0][0], data.fork)
  // The front of the train stands at the mark. The track goes on into the yard.
  const stop = out.find(a => a.id === data.stop)!.s - westReach
  const arm = controls(data.north, 0, main(toe))
  const branch = smoothPlan(arm, LEAD_M.map(m => ({ s: -m, p: main(toe + m) })), reach('north', s => toe - s))
  const mark = (id: number) => toe - arm.find((a) => a.id === id)!.s
  const site = mark(data.ptc)
  const position = (leg: Leg, d: number) => {
    if (leg === 'north' && d < toe) {
      const p = branch(toe - d)
      p.y += northLand.altitude(toe - d) - northLand.altitude(0)
      return p
    }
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
  const altitude = (d: number) => coastLand.altitude(junction - d)
  const coastPosition = (d: number) => {
    if (d >= junction) return position('north', d)
    const p = coastLine(junction - d)
    p.y += (altitude(d) - altitude(junction)) * Math.min(1, (junction - d) / 120)
    return p
  }
  return {
    out,
    junction, change, coastRows, coastPosition, altitude, freeport, brunswick, coastEnd, shoreMark,
    arm,
    position,
    stop,
    toe,
    // The reference coach stops at the middle of the 122 m platform.
    end: site + 60,
    site,
    mark,
    join: join.s,
  }
}
export const portlandGeometry = build()

/** Both the approach slabs and the vegetation cut use this road axis. */
export function crossingPoint(angle: number) {
  const u = Math.cos(angle), v = Math.sin(angle)
  return (l: number, w: number): [number, number] => [l * u + w * v, l * v - w * u]
}
