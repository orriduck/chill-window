import { GAUGE_HALF_M, STEEL_GAP, STEEL_PLATE, type TrackNode, type TrackSink } from './trackSection'

/** Where two lengths of rail meet. `bolted`: two bars and six bolts; `insulated`: the same with a plastic end post, at the end of a track circuit; `weld`: the collar of a site weld. */
export type JointKind = 'bolted' | 'insulated' | 'weld'
export interface RailJoint { along: number; /** Which rail, -1 or 1. */ rail: -1 | 1; kind: JointKind }

/** Bolted rail of old North American side tracks: 39 ft long, the joints of one rail beside the middle of the other. */
export const BOLTED_RAIL_M = 11.89
/** Long rails are welded on site into one: 120 m in the Alps, 1,440 ft in North America. */
const LONG_RAIL_M = { concrete: 120, timber: 439 }
const BAR_HALF_M = 0.46
const BAR_OUT_M = 0.034
const BAR_TOP_Y = -0.05
const BAR_FOOT_Y = -0.146
const BOLTS_M = [-0.36, -0.22, -0.08, 0.08, 0.22, 0.36]

export type JointLayout = 'jointed' | 'welded'

/** Joints of a piece of track from `from` to `to`, at fixed places along it. */
export function trackJoints(layout: JointLayout, kind: 'timber' | 'concrete', from: number, to: number): RailJoint[] {
  const pitch = layout === 'jointed' ? BOLTED_RAIL_M : LONG_RAIL_M[kind], out: RailJoint[] = []
  for (const rail of [-1, 1] as const) {
    const shift = layout === 'jointed' && rail > 0 ? pitch / 2 : 0.3
    for (let k = Math.ceil((from - shift) / pitch); k * pitch + shift < to; k++) out.push({ along: k * pitch + shift, rail, kind: layout === 'jointed' ? 'bolted' : 'weld' })
  }
  return out
}

type V3 = [number, number, number]

export function emitRailJoint(n: TrackNode, { rail, kind }: RailJoint, sink: TrackSink): void {
  const c = rail * GAUGE_HALF_M, cant = n.cant ?? 0
  const at = (a: number, y: number, s: number): V3 => [n.x + n.px * (c + a) - n.pz * s, n.y + y + (c + a) * cant, n.z + n.pz * (c + a) + n.px * s]
  const face = (v: [V3, V3, V3, V3], across: number, up: number, along: number, code: number) => {
    const m: V3 = [n.px * across - n.pz * along, up, n.pz * across + n.px * along]
    sink.quad('railSide', v, [m, m, m, m], [[code, 0], [code, 0], [code, 0], [code, 0]])
  }
  const bar = (side: number, s0: number, s1: number, a0: number, a1: number, y0: number, y1: number) => {
    const u = side * a0, v = side * a1
    face([at(v, y0, s0), at(v, y0, s1), at(v, y1, s1), at(v, y1, s0)], side, 0, 0, STEEL_PLATE)
    face([at(u, y1, s0), at(v, y1, s0), at(v, y1, s1), at(u, y1, s1)], 0, 1, 0, STEEL_PLATE)
    face([at(u, y0, s0), at(v, y0, s0), at(v, y1, s0), at(u, y1, s0)], 0, 0, -1, STEEL_PLATE)
    face([at(u, y0, s1), at(v, y0, s1), at(v, y1, s1), at(u, y1, s1)], 0, 0, 1, STEEL_PLATE)
  }
  for (const side of [-1, 1]) {
    if (kind === 'weld') { bar(side, -0.03, 0.03, 0.009, 0.024, BAR_FOOT_Y, -0.043); bar(side, -0.03, 0.03, 0.02, 0.082, -0.17, -0.144); continue }
    bar(side, -BAR_HALF_M, BAR_HALF_M, 0.009, BAR_OUT_M, BAR_FOOT_Y, BAR_TOP_Y)
    for (const s of BOLTS_M) bar(side, s - 0.016, s + 0.016, BAR_OUT_M, BAR_OUT_M + 0.024, -0.114, -0.082)
  }
  if (kind === 'weld') return
  const half = kind === 'insulated' ? 0.006 : 0.004
  face([at(-0.036, 0.0015, -half), at(0.036, 0.0015, -half), at(0.036, 0.0015, half), at(-0.036, 0.0015, half)], 0, 1, 0, STEEL_GAP)
  for (const side of [-1, 1]) face([at(side * 0.0372, -0.042, -half), at(side * 0.0372, -0.042, half), at(side * 0.0372, 0, half), at(side * 0.0372, 0, -half)], side, 0, 0, STEEL_GAP)
}
