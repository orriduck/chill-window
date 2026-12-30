import type { KitPlacer } from './StationKitGeometry'
import { solveConnectedStreetSurfaces, type StreetSurfaceRow, type StreetSurfaceConnection } from './connectedStreetSurfaces'
import {crossingRailSurface,type RoadRailCrossing} from './roadLevelCrossings'
import { ShapeUtils, Vector2 } from 'three/webgpu'
import { junctionBoundaryPoint, junctionRingHeights, junctionTriangles } from './roadJunctionSurface'

/** Raster surface observations, registered to the game's rail without moving the railway. */
export interface RoadSurfaceSurvey {
  /** Along, left and source bare-earth elevation, in metres. */
  railDatum: readonly (readonly [number, number, number])[]
  /** Estimated rail top above the observed corridor ground; not a measured steel rail height. */
  railAboveGroundM: number
  /** A fixed station frame keeps all surveyed road levels in one vertical
   * datum; terrain beneath a rail bridge cannot warp that datum spatially. */
  rigidDatum?: readonly (readonly [number, number, number])[]
  /** Serialized edge index and observed along, left, surface elevation samples. */
  edges: readonly { edge: number; points: readonly (readonly [number, number, number])[] }[]
  /** True source connections, including degree-two bridge/approach nodes. */
  endKeys?: readonly (readonly (string | null)[])[]
  /** Original common nodes, before junction setback trims the visible arms. */
  endPoints?: readonly (readonly P2[])[]
  /** Exact compiler ownership; nearby or overlapping polygons are not nodes. */
  endJunctions?: readonly (readonly [number,number])[]
  /** Only strips proved to belong to an actual polygon union. */
  absorbedEdges?: readonly number[]
  /** Setback cuts and union boundaries retain source precision. A decimetre
   * rounding is too large for sub-metre connector strips and narrow corners. */
  cutPoints?: readonly (readonly P2[])[]
  /** Actual transformed left/right edges of each original setback cut. */
  cutSections?: readonly (readonly (readonly [P2,P2] | null)[])[]
  roadSections?: readonly (readonly {along:number;left:P2;right:P2;half:number}[] | null)[]
  levelCrossings?: readonly {node:number;point:P2;railRow:number;railWay:number;edges:readonly number[]}[]
  widthProfiles?: readonly {edge:number;points:readonly P2[];startHalf:number;endHalf:number}[]
  polygons?: readonly (readonly P2[])[]
  /** Same-layer shallow forks whose full-width merge has one common surface. */
  mergePairs?: readonly (readonly [number, number, number, number])[]
}

type P2 = readonly [number, number]
type P3 = readonly [number, number, number]

function nearestHeight(points: readonly P3[], a: number, l: number): number {
  let best = Infinity, height = points[0][2]
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1], q = points[i], da = q[0] - p[0], dl = q[1] - p[1]
    const t = Math.max(0, Math.min(1, ((a - p[0]) * da + (l - p[1]) * dl) / (da * da + dl * dl || 1)))
    const d = (a - p[0] - da * t) ** 2 + (l - p[1] - dl * t) ** 2
    if (d < best) { best = d; height = p[2] + (q[2] - p[2]) * t }
  }
  return height
}

function atDistance(points: readonly P2[], s: number): P2 {
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1], q = points[i], length = Math.hypot(q[0] - p[0], q[1] - p[1])
    if (s <= length || i === points.length - 1) {
      const t = Math.max(0, Math.min(1, s / (length || 1)))
      return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
    }
    s -= length
  }
  return points[0]
}

export function registeredRoadSurfaces(
  survey: RoadSurfaceSurvey | undefined,
  placer: KitPlacer,
  edgePoints: readonly (readonly P2[])[],
  ends: readonly (readonly [number, number])[],
  junctions: readonly (readonly P2[])[],
  constraints?: { halfWidths: readonly number[]; bridges: readonly boolean[]; levelCrossings?:readonly RoadRailCrossing[]; railFloor(a: number, l: number, pa: number, pl: number, half: number): number | null; fallbackHeight?(edge: number, a: number, l: number): number }
): { edges: Map<number, (s: number, length: number) => number>; knots:Map<number,readonly number[]>; junctions: Map<number, number>; bridges: Set<number>; joined: Map<number, [boolean, boolean]> } {
  const edges = new Map<number, (s: number, length: number) => number>(), knots=new Map<number,readonly number[]>(), heights = new Map<number, number>()
  const bridges = new Set<number>(), joined = new Map<number, [boolean, boolean]>()
  if (!survey?.railDatum.length) return { edges, knots, junctions: heights, bridges, joined }
  const offsets: P3[] = (survey.rigidDatum ?? survey.railDatum).map(([a, l, source]) => {
    const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
    const [ga] = placer.track(x, z)
    const rail = placer.railY?.(x, z, ga) ?? placer.line(ga).y ?? 0
    return [a, l, rail - source - survey.railAboveGroundM]
  })
  const fixedOffset = survey.rigidDatum ? offsets.reduce((sum,p)=>sum+p[2],0)/offsets.length : null
  const crossingAnchors=new Map<StreetSurfaceRow,number>()
  const crossingJunctions=new Map<number,RoadRailCrossing>()
  const observed = new Map<number, { points: P3[]; samples: StreetSurfaceRow[]; inferred: boolean; floors:number[] }>()
  const endKey = (edge: number, k: number) => survey.endKeys?.[edge]?.[k] ?? (ends[edge]?.[k] >= 0 ? `station-road-${ends[edge][k]}` : null)
  const profiles = survey.edges.map(r => ({ ...r, registered: false }))
  // The supported surface must reach its connecting streets. These inferred
  // approaches retain their game ground as a lower bound; they are not raster
  // observations and must never be written back as measured source heights.
  if (constraints?.fallbackHeight) {
    const present = new Set(profiles.map(r => r.edge)), distance = new Map<string, number>()
    for (const edge of present) for (const k of [0, 1]) { const key = endKey(edge, k); if (key) distance.set(key, 0) }
    const connectedNodes=new Set(distance.keys())
    let changed = true
    while (changed) {
      changed = false
      for (let edge = 0; edge < edgePoints.length; edge++) {
        if (present.has(edge)) continue
        const original = survey.endPoints?.[edge]
        const path = original?.length === 2 ? [original[0], ...edgePoints[edge], original[1]] : edgePoints[edge]
        if (path.length < 2 || Math.min(...path.map(p => Math.hypot(...p))) > 2200) continue
        const j0 = endKey(edge, 0), j1 = endKey(edge, 1), d0 = j0 ? distance.get(j0) ?? Infinity : Infinity, d1 = j1 ? distance.get(j1) ?? Infinity : Infinity
        const continues=(j0&&connectedNodes.has(j0))||(j1&&connectedNodes.has(j1))
        if (!constraints.bridges[edge] && Math.min(d0, d1) > 180 && !continues && !constraints.levelCrossings?.some(c=>c.edges.includes(edge))) continue
        const points: P3[] = [], length = path.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0)
        for (let i = 1; i < path.length; i++) {
          const p = path[i - 1], q = path[i], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 5))
          for (let k = i === 1 ? 0 : 1; k <= n; k++) {
            const a = p[0] + (q[0] - p[0]) * k / n, l = p[1] + (q[1] - p[1]) * k / n
            points.push([a, l, constraints.fallbackHeight(edge, a, l)])
          }
        }
        profiles.push({ edge, points, registered: true }); present.add(edge); changed = true
        if(j0) connectedNodes.add(j0)
        if(j1) connectedNodes.add(j1)
        if (j0) distance.set(j0, Math.min(d0, d1 + length))
        if (j1) distance.set(j1, Math.min(d1, d0 + length))
      }
    }
  }
  for (const row of profiles) {
    if (row.points.length < 2 || !edgePoints[row.edge]?.length) continue
    const sourcePoints: P3[] = row.points.map(([a, l, y]) => [a, l, y + (row.registered ? 0 : fixedOffset ?? nearestHeight(offsets, a, l))])
    const inserted:{at:number;point:P3}[]=sourcePoints.map((point,at)=>({point,at}))
    for(const tip of [edgePoints[row.edge][0],edgePoints[row.edge].at(-1)!]) {
      let distance=Infinity,at=0
      for(let i=1;i<sourcePoints.length;i++) {
        const p=sourcePoints[i-1],q=sourcePoints[i],da=q[0]-p[0],dl=q[1]-p[1],t=Math.max(0,Math.min(1,((tip[0]-p[0])*da+(tip[1]-p[1])*dl)/(da*da+dl*dl||1))),d=Math.hypot(tip[0]-p[0]-da*t,tip[1]-p[1]-dl*t)
        if(d<distance) {distance=d;at=i-1+t}
      }
      if(distance<.2&&at>1e-5&&at<sourcePoints.length-1-1e-5&&!inserted.some(p=>Math.hypot(p.point[0]-tip[0],p.point[1]-tip[1])<1e-5)) inserted.push({at,point:[tip[0],tip[1],nearestHeight(sourcePoints,...tip)]})
    }
    const crossingPoints=(constraints?.levelCrossings??[]).filter(c=>c.edges.includes(row.edge))
    const crossingTargets=crossingPoints.flatMap(c=>{
      let distance=Infinity,da=1,dl=0,chain=0,where=0
      for(let i=1;i<sourcePoints.length;i++) {
        const p=sourcePoints[i-1],q=sourcePoints[i],dx=q[0]-p[0],dz=q[1]-p[1],n=Math.hypot(dx,dz)||1,t=Math.max(0,Math.min(1,((c.point[0]-p[0])*dx+(c.point[1]-p[1])*dz)/(n*n))),d=Math.hypot(c.point[0]-p[0]-dx*t,c.point[1]-p[1]-dz*t)
        if(d<distance) {distance=d;da=dx/n;dl=dz/n;where=chain+t*n}
        chain+=n
      }
      const rail=c.nodes.reduce((p,q)=>Math.hypot(p.x-c.x,p.z-c.z)<Math.hypot(q.x-c.x,q.z-c.z)?p:q)
      const across=Math.abs((placer.fx*da+placer.lx*dl)*rail.px+(placer.fz*da+placer.lz*dl)*rail.pz)
      let sideReach=(constraints?.halfWidths[row.edge]??0)*Math.sqrt(Math.max(0,1-across*across))
      const sections=survey.roadSections?.[row.edge]
      if(sections?.length) {
        // A nearby junction rotates the final cut and blends that
        // section into the arm. The norm of the actual transformed half
        // section bounds every such orientation; a single normal projection
        // at the centre crossing can miss a corner of the emitted panel.
        const near=sections.filter(s=>Math.hypot((s.left[0]+s.right[0])/2-c.point[0],(s.left[1]+s.right[1])/2-c.point[1])<20)
        sideReach=Math.max(sideReach,...near.map(s=>Math.hypot(s.left[0]-s.right[0],s.left[1]-s.right[1])/2))
      }
      // Oblique crossings reach the far road edge before their centre does.
      // Carry the rail plane across that complete transformed cross-section.
      const reach=(1.1+sideReach)/Math.max(.1,across)
      // Every source sample inside the panel has the same rail-plane owner.
      // Keeping only three anchors lets the grade solver dip back toward an
      // old ground sample between them, producing a saw-tooth at the rails.
      const shifts=[-reach,0,reach]
      for (const [k, shift] of [[0, -where], [1, chain - where]] as const) {
        const ji = survey.endJunctions?.[row.edge]?.[k] ?? -1
        if (ji < 0 || !junctions[ji]?.length) continue
        if (junctions[ji].some(([a, l]) => {
          const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
          return Math.hypot(x - c.x, z - c.z) < 20 && crossingRailSurface(c, x, z).distance < 1.5
        })) { shifts.push(shift); crossingJunctions.set(ji, c) }
      }
      let sourceAlong=0
      for(let i=0;i<sourcePoints.length;i++) {
        if(i) sourceAlong+=Math.hypot(sourcePoints[i][0]-sourcePoints[i-1][0],sourcePoints[i][1]-sourcePoints[i-1][1])
        const shift=sourceAlong-where
        if(Math.abs(shift)<reach) shifts.push(shift)
      }
      return shifts.map(shift=>{
        // Follow the complete original road path, including its real node
        // at the junction. A tangent ray can overshoot a short curved arm.
        let remaining=Math.max(0,Math.min(chain,where+shift)),point:[number,number]=[...c.point]
        if(shift!==0) for(let i=1;i<sourcePoints.length;i++) {
          const p=sourcePoints[i-1],q=sourcePoints[i],length=Math.hypot(q[0]-p[0],q[1]-p[1])
          if(remaining<=length||i===sourcePoints.length-1) {const t=Math.max(0,Math.min(1,remaining/(length||1)));point=[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];break}
          remaining-=length
        }
        const x=placer.fx*point[0]+placer.lx*point[1],z=placer.fz*point[0]+placer.lz*point[1]
        return {...c,point,y:crossingRailSurface(c,x,z).y}
      })
    })
    for(const c of crossingTargets) {
      let best=Infinity,at=0
      for(let i=1;i<sourcePoints.length;i++) {
        const p=sourcePoints[i-1],q=sourcePoints[i],da=q[0]-p[0],dl=q[1]-p[1],t=Math.max(0,Math.min(1,((c.point[0]-p[0])*da+(c.point[1]-p[1])*dl)/(da*da+dl*dl||1))),d=Math.hypot(c.point[0]-p[0]-da*t,c.point[1]-p[1]-dl*t)
        if(d<best) {best=d;at=i-1+t}
      }
      if(best>.3) throw new Error(`Level crossing ${c.node} misses its source road profile by ${best} m`)
      const old=inserted.find(p=>Math.hypot(p.point[0]-c.point[0],p.point[1]-c.point[1])<1e-5)
      if(old) old.point=[...c.point,c.y-.02]
      else inserted.push({at,point:[...c.point,c.y-.02]})
    }
    const points=inserted.sort((a,b)=>a.at-b.at).map(p=>p.point)
    let along = 0
    const floors:number[]=[]
    const samples = points.map(([a, l, sourceY], i): StreetSurfaceRow => {
      if (i) along += Math.hypot(a - points[i - 1][0], l - points[i - 1][1])
      const p = points[Math.max(0, i - 1)], q = points[Math.min(points.length - 1, i + 1)], length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
      const pa = -(q[1] - p[1]) / length, pl = (q[0] - p[0]) / length
      const half = constraints?.halfWidths[row.edge] ?? 0
      const floor = constraints?.railFloor(a, l, pa, pl, half)
      const x = placer.fx * a + placer.lx * l, z = placer.fz * a + placer.lz * l
      const bridge = constraints?.bridges[row.edge] ?? false
      if (bridge) bridges.add(row.edge)
      const y = bridge && floor != null ? Math.max(sourceY, floor) : sourceY
      floors.push(bridge&&floor!=null?floor:-Infinity)
      return { x, z, lx: placer.fx * pa + placer.lx * pl, lz: placer.fz * pa + placer.lz * pl, halfL: half, halfR: half, left: y, right: y, crown: 0, deck: y, along, elevated: true, groundY: -Infinity }
    })
    for(const c of crossingTargets) {
      const i=points.findIndex(p=>Math.hypot(p[0]-c.point[0],p[1]-c.point[1])<1e-5)
      if(i>=0) crossingAnchors.set(samples[i],c.y-.02)
    }
    // Only arms of the same graph junction share an endpoint height. Separate
    // levels at the same XZ keep their own junction IDs and remain separate.
    for (const [k, i] of [[0, 0], [1, samples.length - 1]]) {
      const key = endKey(row.edge, k)
      if (key) samples[i].joint = key
    }
    observed.set(row.edge, { points, samples, inferred: row.registered, floors })
  }
  // When a junction polygon overlaps a level crossing, hold every entering
  // arm's setback cut level with the rail plane so the intersection apron
  // never ramps down across the rails before reaching the outgoing street.
  for (const [ji, c] of crossingJunctions) {
    for (const [edge, entry] of observed) {
      const endJ = survey.endJunctions?.[edge]
      if (!endJ) continue
      for (const k of [0, 1]) {
        if (endJ[k] !== ji) continue
        const tip = edgePoints[edge]?.[k ? edgePoints[edge].length - 1 : 0]
        if (!tip) continue
        const tx = placer.fx * tip[0] + placer.lx * tip[1], tz = placer.fz * tip[0] + placer.lz * tip[1]
        const closest = entry.samples.reduce((a, b) => Math.hypot(a.x - tx, a.z - tz) < Math.hypot(b.x - tx, b.z - tz) ? a : b)
        if (Math.hypot(closest.x - tx, closest.z - tz) > 0.25) continue
        const target = crossingRailSurface(c, closest.x, closest.z).y - 0.02
        closest.left = closest.right = closest.deck = target
        crossingAnchors.set(closest, target)
      }
    }
  }
  for(const [edgeA,endA,edgeB,endB] of survey.mergePairs??[]) for(const [edge,end,other] of [[edgeA,endA,edgeB],[edgeB,endB,edgeA]]) {
    const row=observed.get(edge),control=observed.get(other),tip=edgePoints[edge]?.[end?edgePoints[edge].length-1:0]
    if(!row?.inferred||!control||control.inferred||!tip) continue
    const x=placer.fx*tip[0]+placer.lx*tip[1],z=placer.fz*tip[0]+placer.lz*tip[1]
    const at=row.samples.reduce((p,q)=>Math.hypot(p.x-x,p.z-z)<Math.hypot(q.x-x,q.z-z)?p:q).along
    row.samples.forEach((p,i)=>{
      if(end?p.along<at:p.along>at) return
      const [a,l]=row.points[i],y=nearestHeight(control.points,a,l)
      p.left=p.right=p.deck=Math.max(p.left,y)
    })
  }
  // A terrain fallback is not a road observation. In particular, the raster
  // over an open cut can be its rim or roof. Bound inferred approaches by the
  // surveyed road through the same source joints before solving the grade;
  // otherwise a false high fallback raises the entire measured cutting.
  const bounds = [...observed.values()].map(row => ({
    row,
    samples: row.samples.map(p => {const y=crossingAnchors.get(p),bound=y===undefined?(row.inferred?-1e9:-p.left):-y;return {...p,left:bound,right:bound,deck:bound}})
  }))
  const boundaryArms=new Map<number,{sample:StreetSurfaceRow;x:number;z:number;lx:number;lz:number;half:number}[]>()
  for(const [edge,row] of observed) for(const k of [0,1]) {
    const ji=ends[edge]?.[k],p=edgePoints[edge],tip=p[k?p.length-1:0]
    if(ji===undefined||ji<0||ends[edge][0]===ends[edge][1]) continue
    const x=placer.fx*tip[0]+placer.lx*tip[1],z=placer.fz*tip[0]+placer.lz*tip[1]
    const sample=row.samples.reduce((a,b)=>Math.hypot(a.x-x,a.z-z)<Math.hypot(b.x-x,b.z-z)?a:b)
    if(Math.hypot(sample.x-x,sample.z-z)>.2) continue
    const q=p[k?p.length-2:1],length=Math.hypot(q[0]-tip[0],q[1]-tip[1])||1,pa=-(q[1]-tip[1])/length,pl=(q[0]-tip[0])/length
    const section=survey.cutSections?.[edge]?.[k]
    const arm={sample,x,z,lx:placer.fx*pa+placer.lx*pl,lz:placer.fz*pa+placer.lz*pl,half:constraints?.halfWidths[edge]??0}
    if(section) {
      const [[a,l],[b,r]]=section,left={x:placer.fx*a+placer.lx*l,z:placer.fz*a+placer.lz*l},right={x:placer.fx*b+placer.lx*r,z:placer.fz*b+placer.lz*r}
      arm.x=(left.x+right.x)/2;arm.z=(left.z+right.z)/2
      arm.half=Math.hypot(left.x-right.x,left.z-right.z)/2
      arm.lx=(left.x-right.x)/(2*arm.half);arm.lz=(left.z-right.z)/(2*arm.half)
    }
    const arms=boundaryArms.get(ji)??[];arms.push(arm);boundaryArms.set(ji,arms)
  }
  const connections:StreetSurfaceConnection[]=[]
  const junctionConnections=new Map<number,StreetSurfaceConnection[]>()
  const segmentDistance=(x:number,z:number,a:{x:number;z:number;lx:number;lz:number;half:number})=>{
    const t=Math.max(-a.half,Math.min(a.half,(x-a.x)*a.lx+(z-a.z)*a.lz))
    return Math.hypot(x-a.x-a.lx*t,z-a.z-a.lz*t)
  }
  for(const [ji,arms] of boundaryArms) for(let i=0;i<arms.length;i++) for(let j=i+1;j<arms.length;j++) {
    const a=arms[i],b=arms[j]
    const ax=a.x-a.lx*a.half,az=a.z-a.lz*a.half,bx=b.x-b.lx*b.half,bz=b.z-b.lz*b.half,dx=a.lx*a.half*2,dz=a.lz*a.half*2,ex=b.lx*b.half*2,ez=b.lz*b.half*2,det=dx*ez-dz*ex
    const t=((bx-ax)*ez-(bz-az)*ex)/(det||1),u=((bx-ax)*dz-(bz-az)*dx)/(det||1)
    const crosses=Math.abs(det)>1e-9&&t>=0&&t<=1&&u>=0&&u<=1
    const distance=crosses?0:Math.min(...[-1,1].flatMap(sign=>[segmentDistance(a.x+a.lx*a.half*sign,a.z+a.lz*a.half*sign,b),segmentDistance(b.x+b.lx*b.half*sign,b.z+b.lz*b.half*sign,a)]))
    const connection={a:a.sample,b:b.sample,distance,grade:.08}
    connections.push(connection)
    const at=junctionConnections.get(ji)??[];at.push(connection);junctionConnections.set(ji,at)
  }
  const boundSamples=new Map<StreetSurfaceRow,StreetSurfaceRow>()
  for(const b of bounds) b.row.samples.forEach((p,i)=>boundSamples.set(p,b.samples[i]))
  const boundConnections=connections.map(c=>({...c,a:boundSamples.get(c.a)!,b:boundSamples.get(c.b)!}))
  solveConnectedStreetSurfaces(bounds.map(r => ({ samples: r.samples, bridge: false, lift: 0, grade: .08 })), () => -Infinity, [],4,.85,boundConnections)
  for (const { row, samples } of bounds) if (row.inferred) row.samples.forEach((p,i) => {
    // A level-crossing anchor is pinned to the emitted steel rail, never
    // lowered beneath it by a neighbouring road's fallback ceiling.
    if (crossingAnchors.has(p)) return
    const ceiling = -samples[i].left
    if (ceiling < 1e8) p.left = p.right = p.deck = Math.max(row.floors[i],Math.min(p.left, ceiling))
  })
  solveConnectedStreetSurfaces([...observed.values()].map(r => ({ samples: r.samples, bridge: false, lift: 0, grade: 0.08 })), () => -Infinity, [],4,.85,connections)
  // The full surface matters too: an acute fillet or a narrow triangle can
  // be steeper than its arm-to-arm centre grade. Tighten that junction's
  // connections and propagate the required lift back along its real roads.
  // No vertex is clipped in height and no road is removed to meet the bound.
  const patches=[...boundaryArms].flatMap(([ji,arms])=>{
    if(arms.length<2||!junctions[ji]?.length) return []
    const boundaries=()=>arms.map(a=>({left:[a.x+a.lx*a.half,a.sample.left,a.z+a.lz*a.half] as const,right:[a.x-a.lx*a.half,a.sample.left,a.z-a.lz*a.half] as const}))
    const limits=boundaries(),poly=junctions[ji].map(([a,l])=>junctionBoundaryPoint(placer.fx*a+placer.lx*l,placer.fz*a+placer.lz*l,limits))
    const tris=junctionTriangles(poly,ShapeUtils.triangulateShape(poly.map(p=>new Vector2(...p)),[]))
    return [{ji,arms,poly,tris,boundaries}]
  })
  for(let iteration=0;iteration<32;iteration++) {
    let changed=false
    for(const patch of patches) {
      const ys=junctionRingHeights(patch.poly,patch.boundaries(),patch.arms[0].sample.left)
      let slope=0
      for(const [a,b,c] of patch.tris) {
        const dx=patch.poly[b][0]-patch.poly[a][0],dz=patch.poly[b][1]-patch.poly[a][1],ex=patch.poly[c][0]-patch.poly[a][0],ez=patch.poly[c][1]-patch.poly[a][1],det=dx*ez-ex*dz
        if(Math.abs(det)<1e-4) continue
        slope=Math.max(slope,Math.hypot(((ys[b]-ys[a])*ez-(ys[c]-ys[a])*dz)/det,(dx*(ys[c]-ys[a])-ex*(ys[b]-ys[a]))/det))
      }
      if(slope<=.08001) continue
      for(const link of junctionConnections.get(patch.ji)??[]) link.grade*=.08/slope*.98
      changed=true
    }
    if(!changed) break
    if(iteration===31) throw new Error('Surveyed junction grade did not converge')
    solveConnectedStreetSurfaces([...observed.values()].map(r=>({samples:r.samples,bridge:false,lift:0,grade:.08})),()=>-Infinity,[],4,.85,connections)
  }
  const arms = new Map<string, number>()
  for (const edge of observed.keys()) for (const k of [0, 1]) { const key = endKey(edge, k); if (key) arms.set(key, (arms.get(key) ?? 0) + 1) }
  for(const [sample,y] of crossingAnchors) if(Math.abs(sample.left-y)>.002) throw new Error(`Connected street grade cannot meet a real level crossing: ${sample.left-y} m`)
  for (const [edge, { points, samples }] of observed) {
    joined.set(edge, [0, 1].map(k => (arms.get(endKey(edge, k) ?? '') ?? 0) > 1) as [boolean, boolean])
    const final: P3[] = points.map(([a, l], i) => [a, l, samples[i].left])
    for (const [k, i] of [[0, 0], [1, samples.length - 1]]) {
      const j = ends[edge]?.[k]
      if (j != null && junctions[j]?.length) heights.set(j, samples[i].left)
    }
    const path=edgePoints[edge],length=path.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p[0]-path[i][0],p[1]-path[i][1]),0)
    const distances=final.map(point=>{
      let best=Infinity,along=0,at=0
      for(let i=1;i<path.length;i++) {
        const p=path[i-1],q=path[i],da=q[0]-p[0],dl=q[1]-p[1],n=Math.hypot(da,dl),t=Math.max(0,Math.min(1,((point[0]-p[0])*da+(point[1]-p[1])*dl)/(n*n||1))),d=Math.hypot(point[0]-p[0]-da*t,point[1]-p[1]-dl*t)
        if(d<best) {best=d;at=along+t*n}
        along+=n
      }
      return at
    })
    knots.set(edge,[...new Set(distances)].sort((a,b)=>a-b))
    const corrections=[0,1].map(k=>{
      const p=path[k?path.length-1:0],q=final[k?final.length-1:0]
      return endKey(edge,k)&&Math.hypot(p[0]-q[0],p[1]-q[1])<.2?q[2]-nearestHeight(final,...p):0
    })
    edges.set(edge, (s) => {
      let y=nearestHeight(final,...atDistance(path,s))
      for(const k of [0,1]) {
        const t=Math.min(1,Math.max(0,(k?length-s:s)/4)),blend=1-t*t*(3-2*t)
        y+=corrections[k]*blend
      }
      return y
    })
  }
  return { edges, knots, junctions: heights, bridges, joined }
}
