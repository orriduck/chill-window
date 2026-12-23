import plan from './plan.json'
import { Vector3 } from 'three/webgpu'
import { type Leg, commonTrack, west, westReach, spline } from './track'
function assert(ok: boolean) {
  if (!ok) throw Error('Invalid west route')
}
assert.equal = (a: unknown, b: unknown) => assert(a === b)
type Row = [number, number, number]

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
  const main = spline(
    out,
    commonTrack(join.s)
      .sub(commonTrack(join.s - 0.01))
      .divideScalar(0.01),
  )
  const toe = out.find((a) => a.id === data.fork)!.s
  assert.equal(data.north[0][0], data.fork)
  assert.equal(out.at(-1)!.id, data.stop)
  const stop = out.at(-1)!.s - westReach
  const arm = controls(data.north, 0, main(toe))
  const branch = spline(
    arm,
    main(toe)
      .sub(main(toe + 0.01))
      .divideScalar(0.01),
  )
  const mark = (id: number) => toe - arm.find((a) => a.id === id)!.s
  const site = mark(data.ptc)
  const position = (leg: Leg, d: number) => {
    if (leg === 'north' && d < toe) return branch(toe - d)
    return d <= join.s ? commonTrack(d) : main(d)
  }
  for (const a of out) assert(position('worcester', a.s).distanceTo(a.p) < 1e-6)
  for (const a of arm) assert(position('north', toe - a.s).distanceTo(a.p) < 1e-6)
  assert(Math.abs(2 * stop - site - 311051.717) < 0.002)
  return {
    out,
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
