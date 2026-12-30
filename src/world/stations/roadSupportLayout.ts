import type { Acc } from './StationKitGeometry'

export type BearingPoint = [number, number, number]
export interface RoadSupport {
  x: number; z: number; ux: number; uz: number; half: number
  foot: number; head: number; depth: number
  /** Actual soffit polygons clipped to this entire column footprint. */
  bearing?: BearingPoint[][]
}
export interface RoadSupportPlan { candidates: RoadSupport[]; refineCandidates?:()=>Iterable<RoadSupport>; colour: [number, number, number] }
type P = BearingPoint

function clip(poly: readonly P[], distance: (p: P) => number): P[] {
  const out: P[] = []
  for (let k = 0; k < poly.length; k++) {
    const p = poly[k], q = poly[(k + 1) % poly.length], a = distance(p), b = distance(q)
    if (a >= -1e-10) out.push(p)
    if ((a >= 0) !== (b >= 0)) {
      const t = a / (a - b)
      out.push(p.map((v, j) => v + (q[j] - v) * t) as P)
    }
  }
  return out
}

function area(poly: readonly P[]): number {
  return Math.abs(poly.reduce((sum, p, i) => {
    const q = poly[(i + 1) % poly.length]
    return sum + p[0] * q[2] - q[0] * p[2]
  }, 0)) * .5
}

/** Subtract one convex coverage polygon, retaining every uncovered piece. */
function subtract(poly: P[], cover: readonly P[]): P[][] {
  const sign = Math.sign(cover.reduce((s, p, i) => {
    const q = cover[(i + 1) % cover.length]
    return s + p[0] * q[2] - q[0] * p[2]
  }, 0))
  const outside: P[][] = []
  let inside = poly
  for (let i = 0; i < cover.length && inside.length; i++) {
    const p = cover[i], q = cover[(i + 1) % cover.length]
    const distance = (v: P) => sign * ((q[0] - p[0]) * (v[2] - p[2]) - (q[2] - p[2]) * (v[0] - p[0]))
    const part = clip(inside, p => -distance(p))
    if (area(part) > 1e-9) outside.push(part)
    inside = clip(inside, distance)
  }
  return outside
}

/** Bearings use final asphalt for traffic clearance and final downward faces
 * for contact. No theoretical deck thickness substitutes for a real soffit. */
export function roadSupportLayout(acc: Acc, plans: readonly RoadSupportPlan[], asphaltCode: number, railBlocked: (x: number, z: number) => boolean): { support: RoadSupport; colour: [number, number, number] }[] {
  const faces: { points: P[]; soffit: boolean }[] = [], grid = new Map<string, number[]>(), cell = 20
  for (let i = 0; i < acc.idx.length; i += 3) {
    const ids = acc.idx.slice(i, i + 3), code = acc.tint[ids[0] * 4 + 3] * 255, ny = acc.nrm[ids[0] * 3 + 1]
    const soffit = ny < -.8, asphalt = ny > .8 && code >= asphaltCode - .01 && code <= asphaltCode + 10.01
    if (!soffit && !asphalt) continue
    const points = ids.map(id => acc.pos.slice(id * 3, id * 3 + 3) as P)
    if (area(points) < 1e-9) continue
    const id = faces.length
    faces.push({ points, soffit })
    for (let x = Math.floor(Math.min(...points.map(p => p[0])) / cell); x <= Math.floor(Math.max(...points.map(p => p[0])) / cell); x++) {
      for (let z = Math.floor(Math.min(...points.map(p => p[2])) / cell); z <= Math.floor(Math.max(...points.map(p => p[2])) / cell); z++) {
        const key = `${x},${z}`, rows = grid.get(key) ?? []
        rows.push(id); grid.set(key, rows)
      }
    }
  }
  const chosen: RoadSupport[] = []
  return plans.map((plan, index) => {
    let support: RoadSupport | undefined
    const candidates=function*(){yield* plan.candidates;if(plan.refineCandidates) yield* plan.refineCandidates()}
    for (const c of candidates()) {
      const side = [-c.uz, c.ux]
      const rectangle = (h: number): P[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [c.x + h * (u * c.ux + v * side[0]), 0, c.z + h * (u * c.uz + v * side[1])])
      const margin = rectangle(c.half + .15), footprint = rectangle(c.half)
      if (margin.some(([x, , z]) => railBlocked(x, z)) || railBlocked(c.x, c.z)) continue
      if (chosen.some(p => Math.hypot(p.x - c.x, p.z - c.z) < p.half + c.half + .2)) continue
      const nearby = new Set<number>()
      for (let x = Math.floor(Math.min(...margin.map(p => p[0])) / cell); x <= Math.floor(Math.max(...margin.map(p => p[0])) / cell); x++) {
        for (let z = Math.floor(Math.min(...margin.map(p => p[2])) / cell); z <= Math.floor(Math.max(...margin.map(p => p[2])) / cell); z++) grid.get(`${x},${z}`)?.forEach(i => nearby.add(i))
      }
      const within = (poly: P[], half: number) => {
        for (const [axis, sign] of [[0, 1], [0, -1], [1, 1], [1, -1]]) {
          const direction = axis === 0 ? [c.ux, c.uz] : side
          poly = clip(poly, p => half - sign * ((p[0] - c.x) * direction[0] + (p[2] - c.z) * direction[1]))
        }
        return poly
      }
      const bearing: P[][] = [], bottoms: P[][] = []
      let uncovered = [footprint]
      for (const i of nearby) {
        if (!faces[i].soffit) continue
        const poly = within(faces[i].points, c.half)
        if (area(poly) < 1e-9 || poly.some(p => Math.abs(p[1] - c.head) > 1)) continue
        bottoms.push(poly)
      }
      bottoms.sort((a,b)=>a.reduce((s,p)=>s+p[1],0)/a.length-b.reduce((s,p)=>s+p[1],0)/b.length)
      for (const poly of bottoms) {
        for (const part of uncovered) {
          let covered = poly
          const sign = Math.sign(part.reduce((s,p,i)=>{const q=part[(i+1)%part.length];return s+p[0]*q[2]-q[0]*p[2]},0))
          for (let k=0;k<part.length && covered.length;k++) {
            const p=part[k],q=part[(k+1)%part.length]
            covered=clip(covered,v=>sign*((q[0]-p[0])*(v[2]-p[2])-(q[2]-p[2])*(v[0]-p[0])))
          }
          if(area(covered)>1e-9) bearing.push(covered)
        }
        uncovered = uncovered.flatMap(part => subtract(part, poly))
      }
      if (!bearing.length || uncovered.reduce((s, p) => s + area(p), 0) > 1e-7) continue
      const head = Math.min(...bearing.flatMap(p => p.map(v => v[1])))
      const highest = Math.max(...bearing.flatMap(p => p.map(v => v[1])))
      let blocked = false
      for (const i of nearby) {
        if (faces[i].soffit) continue
        const poly = within(faces[i].points, c.half + .15)
        if (area(poly) < 1e-9) continue
        if (Math.max(...poly.map(p => p[1])) >= c.foot - .1 && Math.min(...poly.map(p => p[1])) <= highest + .15) { blocked = true; break }
      }
      if (blocked) continue
      support = { ...c, head, bearing }
      break
    }
    if (!support) throw new Error(`No supported pier position outside road and rail clearances for bearing ${index} at ${JSON.stringify(plan.candidates[0])}`)
    chosen.push(support)
    return { support, colour: plan.colour }
  })
}
