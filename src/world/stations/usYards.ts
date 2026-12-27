import dims from './usHouseModels/dimensions.json'
import { matchUsUrbanSlot, obbsOverlap2D, type FootprintObb2D as Box } from './usUrbanMatch'
import type { TownRoad } from './legRoads'

export type Model = keyof typeof dims
export type Sample = (x: number, z: number) => number | null
export interface Slot extends Box {
  id: Model
  y: number
  sy: number
  rise?: number
  seed: number
  /** Stored in the same linear colour space as the town look. */
  wall: number
  roof: number
}
interface Obstacle extends Box {
  street?: boolean
  yardPart?: boolean
}
export interface Home extends Box {
  seed: number
  height: number
  flags: number
  yard: boolean
  plains: boolean
  wall: number
  brick: number
  roof: number
  wing: boolean
}

function cells(b: Box, margin: number, visit: (key: string) => void) {
  const r = Math.hypot(b.hu, b.hv) + margin
  for (let x = Math.floor((b.x - r) / 32); x <= (b.x + r) / 32; x++) {
    for (let z = Math.floor((b.z - r) / 32); z <= (b.z + r) / 32; z++) visit(x + ',' + z)
  }
}

/** The same SAT test as the urban models, including the whole overhang of every prop. */
export class Obstacles {
  private grid = new Map<string, Obstacle[]>()
  add(b: Obstacle) {
    cells(b, 0, (key) => {
      const bucket = this.grid.get(key)
      if (bucket) bucket.push(b)
      else this.grid.set(key, [b])
    })
  }

  near(b: Box, margin = 0) {
    const out = new Set<Obstacle>()
    cells(b, margin, (key) => {
      for (const other of this.grid.get(key) ?? []) if (other !== b) out.add(other)
    })
    return out
  }

  blocked(b: Box, margin = 0, ignore?: Box) {
    for (const other of this.near(b, margin)) {
      if (other !== ignore && obbsOverlap2D(b, other, margin)) return true
    }
    return false
  }

  /** Leave a clear strip at least as wide as the opaque panel is tall. Test mapped walls
   * already registered on both sides of tile boundaries, even before their models load. */
  screensWall(b: Box) {
    const setback = Math.ceil(dims.privacy[2])
    for (const other of this.near(b, setback)) {
      if (other.street === undefined && !other.yardPart && obbsOverlap2D(b, other, setback)) return true
    }
    return false
  }

  roads(roads: TownRoad[], world: (past: number, side: number) => { x: number; z: number }) {
    for (const r of roads) {
      const street = !r.bridge && !r.junction && [4, 6, 7, 8, 9, 11].includes(r.cls)
      for (let i = 1; i < r.points.length; i++) {
        const p = r.points[i - 1],
          q = r.points[i]
        if (Math.min(p[1], q[1]) > 330 || Math.max(p[1], q[1]) < -330) continue
        const a = world(...p),
          b = world(...q),
          dx = b.x - a.x,
          dz = b.z - a.z,
          len = Math.hypot(dx, dz)
        if (len < 0.01) continue
        this.add({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, ux: dx / len, uz: dz / len, hu: len / 2 + 0.12, hv: r.halfM, street })
      }
    }
  }
}

function offset(b: Box, u: number, v: number) {
  return { x: b.x + b.ux * u - b.uz * v, z: b.z + b.uz * u + b.ux * v }
}

function rotated(b: Box): Box {
  return { x: b.x, z: b.z, ux: -b.uz, uz: b.ux, hu: b.hv, hv: b.hu }
}

/** Intersection of the outward ray with the near kerb. Keep the whole path on the lot side. */
function kerb(b: Box, road: Box, u: number, half: number) {
  const p = offset(b, u, 0),
    x = p.x - road.x,
    z = p.z - road.z
  const dot = b.ux * road.ux + b.uz * road.uz
  if (Math.abs(dot) < 0.76) return null
  const cross = b.ux * road.uz - b.uz * road.ux
  const t = (x * road.uz - z * road.ux - Math.sign(dot) * (road.hv + half * Math.abs(cross))) / dot
  if (t < b.hv + 1.2 || t > b.hv + 35) return null
  return Math.abs(x * road.ux + z * road.uz + t * cross) + half <= road.hu ? t : null
}

/** Packed town data has road segments but no entrance nodes. Estimate the front independently of rail side. */
export function frontage(b: Box, grid: Obstacles) {
  let face = b,
    street: Box | undefined,
    closest = Infinity
  const nearby = grid.near(b, 40)
  for (let i = 0; i < 4; i++, b = rotated(b)) {
    for (const road of nearby) {
      if (!road.street) continue
      const t = kerb(b, road, 0, 0.55)
      if (t === null || t - b.hv >= closest) continue
      const len = t - b.hv - 0.04
      const strip = { ...b, ...offset(b, 0, b.hv + len / 2 + 0.01), hu: 0.54, hv: len / 2 }
      if (grid.blocked(strip)) continue
      face = b
      street = road
      closest = t - b.hv
    }
  }
  return { face, street }
}

const EAST: Model[] = ['cape', 'colonial', 'craftsman', 'ranch', 'duplex', 'suburban', 'split', 'foursquare']
const PLAINS: Model[] = ['farmhouse', 'foursquare', 'ranch', 'split', 'craftsman', 'manufactured', 'suburban', 'duplex']
const random = (i: number) => {
  const n = Math.sin(i * 54.271 + 0.17) * 37181
  return n - Math.floor(n)
}

function match(h: Home, b: Box): Model | undefined {
  const kind = (h.flags >> 2) & 7
  const choices: Model[] =
    kind === 5
      ? ['shed', 'garage', ...(h.plains ? ['barn' as const] : []), 'metal']
      : kind === 4
        ? ['metal']
        : (h.flags & 3) === 3
          ? ['foursquare']
          : h.plains
            ? PLAINS
            : EAST
  let winner: Model | undefined,
    cost = Infinity
  for (const id of choices) {
    const [w, d, height] = dims[id]
    const sx = (1.94 * b.hu) / w,
      sz = (1.94 * b.hv) / d,
      sy = h.height / height
    if (Math.min(sx, sz) < 0.57 || Math.max(sx, sz) > 1.65 || sy < 0.62 || sy > 1.4 || Math.max(sx / sz, sz / sx) > 1.74) continue
    const score =
      Math.abs(Math.log(sx)) +
      Math.abs(Math.log(sz)) +
      1.8 * Math.abs(Math.log(sy)) +
      random(h.seed + choices.indexOf(id) * 31) * 0.58
    if (score < cost) {
      winner = id
      cost = score
    }
  }
  return winner
}

/** Include centre, all corners, edge midpoints, intermediate spans and both actual post centres. */
export function grade(b: Box, sample: Sample, posts = false) {
  let low = Infinity,
    high = -Infinity
  function visit(u: number, v: number) {
    const p = offset(b, u, v),
      y = sample(p.x, p.z)
    if (y == null || !Number.isFinite(y)) return false
    low = Math.min(low, y)
    high = Math.max(high, y)
    return true
  }
  const nu = Math.max(1, Math.ceil(b.hu / 3)),
    nv = Math.max(1, Math.ceil(b.hv / 3))
  for (let i = -nu; i <= nu; i++)
    for (let j = -nv; j <= nv; j++) {
      if (!visit((i * b.hu) / nu, (j * b.hv) / nv)) return null
    }
  if (posts && (!visit((-b.hu * 2.4) / 2.54, 0) || !visit((b.hu * 2.4) / 2.54, 0))) return null
  return { low, high }
}

export function planLot(h: Home, original: Box, grid: Obstacles, sample: Sample) {
  const kind = (h.flags >> 2) & 7,
    area = h.hu * h.hv * 4
  if (
    ![0, 1, 4, 5].includes(kind) ||
    h.height > 11.5 ||
    h.height < 2.6 ||
    h.hu > 14 ||
    h.hv < 1.5 ||
    (kind < 4 && ((h.flags & 3) === 1 || area > (kind === 0 ? 255 : 360)))
  )
    return null
  const land = grade(original, sample)
  if (!land) return null
  // Without a mapped use or roof, keep an existing multi-storey corner shop.
  // Let the normal urban path apply its full neighbour and ground checks.
  if (!h.flags && !h.wing && area >= 135) {
    const prior = matchUsUrbanSlot({
      ...original,
      seed: h.seed,
      lengthM: h.hu * 2,
      widthM: h.hv * 2,
      heightM: h.height,
      baseY: land.low,
      groundY: land.high
    })
    if (prior?.archetype === 'commercial-corner') return null
  }
  const { face: b, street } = frontage(original, grid)
  const slots: Slot[] = []
  const { seed, roof } = h
  const blocked = grid.blocked(original, 0.75)
  const id = h.wing || blocked ? undefined : match(h, b)
  const wall = id === 'barn' ? 0x64120c : id === 'colonial' || id === 'split' || ((h.flags >> 5) & 3) === 1 ? h.brick : h.wall
  const put = (id: Model, box: Box, y: number, sy = 1) => {
    slots.push({ ...box, id, y, sy, seed, wall, roof })
  }
  if (!id) {
    // Open-line irregular outlines are packed as a parent and its oriented wings.
    // Keep the existing shell. Test the projecting frame against every other wing.
    if (kind >= 4 || h.height < 4.5 || land.high - land.low > 0.45) return null
    let side = b
    for (let j = 0; j < 4; j++, side = rotated(side)) {
      const count = Math.floor((side.hu * 2) / 2.8)
      for (let i = 0; i < count; i++) {
        const u = ((2 * i + 1 - count) * side.hu) / count
        const door = !(h.flags & 128) && street && !j && i === Math.floor(count / 2) && side.hu >= 2
        const part = door ? 'door' : 'window',
          [w, d] = dims[part]
        // Leave 25 mm between the glass backing and the procedural wall to avoid coplanar flicker.
        const box = { ...side, ...offset(side, u, side.hv + d / 2 + (door ? 0 : 0.025)), hu: w / 2, hv: d / 2 }
        if (grid.blocked(box, 0.02, original)) continue
        const base = grade(box, sample)
        if (!base || base.high - base.low > 0.45) continue
        put(part, box, door ? base.high : base.high + 0.86)
        // Keep the upper row below even the steepest procedural eave.
        if (h.height * 0.66 >= 5.32 && !door) put('window', box, base.high + 3.52)
        grid.add({ ...box, yardPart: true })
      }
    }
    return slots.length ? { slots, replace: false } : null
  }
  const [w, depth, nominal, footing, doorX] = dims[id],
    sy = h.height / nominal
  if (land.high - land.low > footing * sy * 0.8) return null
  const house = { ...b, hu: b.hu * 0.97, hv: b.hv * 0.97 }
  put(id, house, land.high, sy)
  const result = { slots, replace: true }
  if (!h.yard || kind >= 4) return result

  const boxAt = (u: number, v: number, width: number, depth: number, turn = false): Box => ({
    ...(turn ? rotated(b) : b),
    ...offset(b, u, v),
    hu: width / 2,
    hv: depth / 2
  })
  const place = (part: Model, box: Box, slope: number, posts = false) => {
    if (grid.blocked(box, 0.005) || (part === 'privacy' && grid.screensWall(box))) return false
    const ground = grade(box, sample, posts)
    if (!ground || ground.high - ground.low > slope) return false
    put(part, box, ground.high, part === 'shed' ? 0.71 : 1)
    grid.add({ ...box, yardPart: true })
    return true
  }
  const u = (doorX * 2 * house.hu) / w
  const doors = id === 'duplex' ? [-1, 1].map((s) => (s * 3.75 * 2 * house.hu) / w) : [u]
  // The slab follows the run from the step to the kerb. Reject a twist or a dip
  // the 35 cm buried edge cannot cover instead of hanging a slab above it.
  const connect = (x: number, start: number, width: number) => {
    if (!street) return
    const end = kerb(b, street, x, width / 2 + 0.01)
    if (end == null || end < start + 0.6) return
    const len = end - start - 0.015
    const path = boxAt(x, start + len / 2, width, len)
    if (grid.blocked(path, 0.005)) return
    // Split only when needed. Check the entire route before emitting the first slab.
    const count = Math.ceil(len / 2.5),
      step = len / count
    const heights: number[] = []
    for (let i = 0; i <= count; i++) {
      const section = boxAt(x, start + i * step, width, 0.002)
      const g = grade(section, sample)
      if (!g || g.high - g.low > 0.13 || (!i && Math.abs(g.high - land.high) > 0.35)) return
      if (i && Math.abs(g.high - heights[i - 1]) > step * 0.14) return
      heights.push(g.high)
    }
    for (let i = 0; i < count; i++) {
      const slab = boxAt(x, start + (i + 0.5) * step, width, step)
      const g = grade(slab, sample)
      if (!g || Math.max(heights[i], heights[i + 1]) - g.low > 0.31 || g.high - Math.max(heights[i], heights[i + 1]) > 0.04)
        return
    }
    for (let i = 0; i < count; i++) {
      const slab = boxAt(x, start + (i + 0.5) * step, width, step)
      put('walk', slab, (heights[i] + heights[i + 1]) / 2)
      slots[slots.length - 1].rise = heights[i + 1] - heights[i]
    }
    grid.add({ ...path, yardPart: true })
    return end
  }
  const links: number[] = []
  for (const x of doors) {
    const stepStart = house.hv - (0.12 * 2 * house.hv) / depth - 0.015
    const steps = boxAt(x, stepStart + 0.48, 1.64, 0.96)
    const base = grade(steps, sample)
    if (!base || grid.blocked(steps, 0.01, original) || land.high - base.low > 0.6 * sy || base.high > land.high + 0.05) continue
    put('steps', steps, land.high, sy)
    grid.add({ ...steps, yardPart: true })
    const end = connect(x, stepStart + 0.97, 1.1)
    if (end === undefined) continue
    links.push(x)
    place('mailbox', boxAt(x + 1, end - 0.7, 0.31, 0.5), 0.24)
  }
  // The two-storey house has a recessed garage bay, 8 m right of its porch.
  if (id === 'suburban') connect(u + (8 * 2 * house.hu) / w, b.hv + 0.01, 3.1)
  const r = random(seed)
  if (r < 0.6) place('bins', boxAt(-b.hu - 1, b.hv - 1, 1.38, 0.66), 0.085)
  if (r > 0.35) place('deck', boxAt(0, -b.hv - 1.25, 4, 2.39), 0.26)
  const outbuilding = r < 0.24 ? 'garage' : 'shed'
  const [ow, od] = dims[outbuilding]
  if (r < 0.6) place(outbuilding, boxAt(b.hu + ow / 2 + 0.9, -b.hv - od / 2 - 0.5, ow, od), 0.6)
  const fence = (part: Model, start: number, end: number, off: number, side = false) => {
    const pieces = Math.round((end - start) / 2.5)
    for (let i = 0; i < pieces; i++) {
      const len = (end - start) / pieces,
        mid = start + (i + 0.5) * len
      const box = boxAt(side ? off : mid, side ? mid : off, len - 0.025, dims[part][1], side)
      place(part, box, part === 'hedge' ? 0.35 : 0.19, part !== 'hedge')
    }
  }
  const back = -b.hv - 5,
    span = b.hu + 2.35
  const style = r < 0.32 ? 'privacy' : r < 0.64 ? 'chain' : h.plains ? 'wire' : 'hedge'
  fence(style, -span, span, back)
  for (const side of [-span, span]) fence(style, back + 0.65, b.hv, side, true)
  // Never close the frontage of a house without a continuous walk. Leave the gate open.
  if (links.length === doors.length && id !== 'suburban') {
    const front = r < 0.68 ? 'picket' : 'hedge'
    fence(front, -span, links[0] - 1.05, b.hv + 2.6)
    fence(front, links[links.length - 1] + 1.05, span, b.hv + 2.6)
  }
  return result
}
