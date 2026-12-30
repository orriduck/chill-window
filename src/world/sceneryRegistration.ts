import {stationSourceMapping,type StationSourceMapping} from './stations/kitSourceMapping'

/** Two horizontal rail frames sharing the station's fixed geographic anchor.
 * The railway is sampled, never moved. Source map objects are re-expressed in
 * its along/right coordinates so they retain their original world positions.
 */
export interface SceneryRegistration {
  /** Same local deformation as the station kit, available before its async load. */
  stationSourceFrame?: {
    guide: readonly (readonly [number,number,number])[]
    firstM: number
    stepM: number
    /** Float32 [along,left,leftNormalAlong,leftNormalLeft], sampled on the untouched player rail. */
    data: string
  }
  firstM: number
  stepM: number
  count: number
  /** Float32 [along,left,rightAlong,rightLeft] in the source station frame. */
  source: string
  /** Float32 [along,left,rightAlong,rightLeft,railY] for the existing game rail. */
  game: string
  keepRadiusM: number
  blendRadiusM: number
}

const frames = new WeakMap<SceneryRegistration, { source: Float32Array; game: Float32Array }>()
function unpack(r: SceneryRegistration) {
  let known = frames.get(r)
  if (!known) {
    const decode = (s: string) => new Float32Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer)
    known = { source: decode(r.source), game: decode(r.game) }; frames.set(r, known)
    if (known.source.length !== r.count * 4 || known.game.length !== r.count * 5) throw new Error('Incomplete scenery registration frames')
  }
  return known
}

function sourceAt(r: SceneryRegistration, data: Float32Array, s: number): number[] {
  const u = Math.max(0, Math.min(r.count - 1, (s - r.firstM) / r.stepM)), i = Math.min(r.count - 2, Math.floor(u)), t = u - i
  return [0, 1, 2, 3].map(k => data[i * 4 + k] + (data[(i + 1) * 4 + k] - data[i * 4 + k]) * t)
}

function gameAt(r: SceneryRegistration, data: Float32Array, s: number): number[] {
  const u = Math.max(0, Math.min(r.count - 1, (s - r.firstM) / r.stepM)), i = Math.min(r.count - 2, Math.floor(u)), t = u - i, p = i * 5, q = p + 5
  const h00 = 2 * t ** 3 - 3 * t ** 2 + 1, h10 = t ** 3 - 2 * t ** 2 + t, h01 = -2 * t ** 3 + 3 * t ** 2, h11 = t ** 3 - t ** 2
  const d00 = 6 * t ** 2 - 6 * t, d10 = 3 * t ** 2 - 4 * t + 1, d01 = -d00, d11 = 3 * t ** 2 - 2 * t
  const ta = -data[p + 3], tl = data[p + 2], ua = -data[q + 3], ul = data[q + 2]
  const a = h00 * data[p] + h10 * r.stepM * ta + h01 * data[q] + h11 * r.stepM * ua
  const l = h00 * data[p + 1] + h10 * r.stepM * tl + h01 * data[q + 1] + h11 * r.stepM * ul
  const da = d00 * data[p] + d10 * r.stepM * ta + d01 * data[q] + d11 * r.stepM * ua
  const dl = d00 * data[p + 1] + d10 * r.stepM * tl + d01 * data[q + 1] + d11 * r.stepM * ul, length = Math.hypot(da, dl) || 1
  return [a, l, dl / length, -da / length, data[p + 4] + (data[q + 4] - data[p + 4]) * t]
}


const stationFields=new WeakMap<SceneryRegistration,StationSourceMapping>()
function stationField(r:SceneryRegistration):StationSourceMapping|undefined {
  const f=r.stationSourceFrame
  if(!f) return undefined
  const known=stationFields.get(r)
  if(known) return known
  const values=new Float32Array(Uint8Array.from(atob(f.data),c=>c.charCodeAt(0)).buffer),count=values.length/4
  if(count<2||count%1||f.stepM<=0) throw new Error('Incomplete station source frame')
  const line=(along:number)=>{
    const u=Math.max(0,Math.min(count-1,(along-f.firstM)/f.stepM)),i=Math.min(count-2,Math.floor(u)),t=u-i,p=i*4,q=p+4
    const h=[2*t*t*t-3*t*t+1,t*t*t-2*t*t+t,-2*t*t*t+3*t*t,t*t*t-t*t]
    const d=[6*t*t-6*t,3*t*t-4*t+1,-6*t*t+6*t,3*t*t-2*t]
    const interpolate=(k:number)=>{
      const a=k===0?values[p+3]:-values[p+2],b=k===0?values[q+3]:-values[q+2]
      return [h[0]*values[p+k]+h[1]*f.stepM*a+h[2]*values[q+k]+h[3]*f.stepM*b,d[0]*values[p+k]+d[1]*f.stepM*a+d[2]*values[q+k]+d[3]*f.stepM*b]
    }
    const a=interpolate(0),l=interpolate(1),length=Math.hypot(a[1],l[1])||1
    return {x:a[0],z:-l[0],lx:-l[1]/length,lz:-a[1]/length}
  }
  const result=stationSourceMapping(f.guide,line)
  stationFields.set(r,result)
  return result
}

export function registerSceneryPoint(r: SceneryRegistration | undefined, past: number, right: number): { past: number; right: number; turn: number; dy: number } {
  if (!r || past < r.firstM || past > r.firstM + r.stepM * (r.count - 1)) return { past, right, turn: 0, dy: 0 }
  const data = unpack(r), source = sourceAt(r, data.source, past), game = gameAt(r, data.game, past)
  const a = source[0] + source[2] * right, l = source[1] + source[3] * right, radius = Math.hypot(a, l)
  if (radius >= r.blendRadiusM) return { past, right, turn: 0, dy: 0 }
  const t = Math.max(0, Math.min(1, (radius - r.keepRadiusM) / (r.blendRadiusM - r.keepRadiusM))), w = 1 - t * t * (3 - 2 * t)
  const field=stationField(r),mapped=field?.fromSourceAL(a,l)??{along:a,left:l}
  const derivative=field?.fromSourceAL(a+source[2]*.05,l+source[3]*.05)
  const rightA=derivative?(derivative.along-mapped.along)/.05:source[2],rightL=derivative?(derivative.left-mapped.left)/.05:source[3]
  const targetA = game[0] + game[2] * right + (mapped.along - game[0] - game[2] * right) * w
  const targetL = game[1] + game[3] * right + (mapped.left - game[1] - game[3] * right) * w
  const start = Math.max(0, Math.floor((past - r.firstM - 900) / r.stepM)), end = Math.min(r.count - 1, Math.ceil((past - r.firstM + 900) / r.stepM))
  let best = Infinity, placed = past
  const search = (from: number, to: number) => {
    for (let i = from; i < to; i++) {
      const p = i * 5, q = p + 5, da = data.game[q] - data.game[p], dl = data.game[q + 1] - data.game[p + 1]
      const u = Math.max(0, Math.min(1, ((targetA - data.game[p]) * da + (targetL - data.game[p + 1]) * dl) / (da * da + dl * dl || 1)))
      const d = (targetA - data.game[p] - da * u) ** 2 + (targetL - data.game[p + 1] - dl * u) ** 2
      if (d < best) { best = d; placed = r.firstM + (i + u) * r.stepM }
    }
  }
  search(start, end)
  if (placed <= r.firstM + (start + 1) * r.stepM || placed >= r.firstM + (end - 1) * r.stepM) search(0, r.count - 1)
  const residual = (s: number) => { const p = gameAt(r, data.game, s); return (targetA - p[0]) * -p[3] + (targetL - p[1]) * p[2] }
  for (let i = 0; i < 8; i++) {
    const f = residual(placed)
    if (Math.abs(f) < 1e-7) break
    const derivative = (residual(placed + 0.05) - residual(placed - 0.05)) / 0.1
    if (Math.abs(derivative) < 0.1) break
    placed = Math.max(r.firstM, Math.min(r.firstM + r.stepM * (r.count - 1), placed - Math.max(-50, Math.min(50, f / derivative))))
  }
  const p = gameAt(r, data.game, placed), rrA = rightA * w + game[2] * (1 - w), rrL = rightL * w + game[3] * (1 - w)
  return { past: placed, right: (targetA - p[0]) * p[2] + (targetL - p[1]) * p[3], turn: Math.atan2(p[2] * rrL - p[3] * rrA, p[2] * rrA + p[3] * rrL), dy: game[4] - p[4] }
}

/** Metadata already decoded into game chainage uses the same source frame.
 * toGame remains the existing monotone survey-distance conversion. */
export function sceneryFromGame(r: SceneryRegistration | undefined, toGame: (m: number) => number, past: number, right: number): { past: number; right: number; turn: number; dy: number } {
  if (!r || past < toGame(r.firstM) || past > toGame(r.firstM + r.stepM * (r.count - 1))) return { past, right, turn: 0, dy: 0 }
  let lo = r.firstM, hi = r.firstM + r.stepM * (r.count - 1)
  for (let i = 0; i < 38; i++) { const mid = (lo + hi) / 2; if (toGame(mid) < past) lo = mid; else hi = mid }
  const p = registerSceneryPoint(r, (lo + hi) / 2, right)
  return { ...p, past: toGame(p.past) }
}
