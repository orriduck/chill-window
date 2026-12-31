import { TRACK_SLEEPER_TOP_Y, type TrackNode } from '../world/trackSection'
import type { TrackNetwork } from '../world/trackNetwork'
import { frogDistance, type SwitchGear, type TrackFrame, type TurnoutSite } from './turnoutHardware'

const LOOK_M = 60
const STEP_M = 3
/** A track that stays nearer than this to the other one goes on in it and does not branch off. */
const PARTED_M = 1.6
const AT_NODE_M = 0.35
const SAME_SWITCH_M = 6
/** Point machine: its distance from the track centre, and the room it needs to the centre of the next track. */
const MACHINE_M = 1.87
const MACHINE_CLEAR_M = 1.75
const bladeLength = (frogM: number): number => Math.min(8.5, Math.max(4.5, frogM * 0.36))

const between = (nodes: readonly TrackNode[], along: number): TrackNode => {
  let lo = 0, hi = nodes.length - 1
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (nodes[m].along <= along) lo = m; else hi = m }
  const p = nodes[lo], q = nodes[hi], t = Math.max(-1, Math.min(2, (along - p.along) / (q.along - p.along || 1))), m = (a: number, b: number) => a + (b - a) * t
  const px = m(p.px, q.px), pz = m(p.pz, q.pz), l = Math.hypot(px, pz) || 1
  return { ...p, x: m(p.x, q.x), y: m(p.y, q.y), z: m(p.z, q.z), px: px / l, pz: pz / l, along }
}

const inside = (nodes: readonly TrackNode[], along: number): boolean => along > nodes[0].along + 1 && along < nodes[nodes.length - 1].along - 1

/** Where the frog of a switch lies: metres along the track it leaves (`on`) and along the track that leaves (`track`). */
export interface SwitchPlace { on: number; onAlong: number; track: number; trackAlong: number }

/** The switches of a network: every end of a track that lies on a higher one and leaves it. `keep` limits the ends, `gear` tells how a switch on track `on` is worked. */
export function networkSwitches(net: TrackNetwork, keep: (track: number, n: TrackNode) => boolean = () => true, gear?: (on: number) => SwitchGear): (TurnoutSite & SwitchPlace)[] {
  const sites: (TurnoutSite & SwitchPlace)[] = []
  net.tracks.forEach(({ nodes, fixed }, track) => {
    if (fixed) return
    const total = nodes[nodes.length - 1].along - nodes[0].along
    for (const end of [0, 1]) {
      const n = end ? nodes[nodes.length - 1] : nodes[0]
      if (!keep(track, n)) continue
      const inward = (d: number): TrackNode => between(nodes, end ? n.along - d : n.along + d)
      const on = net.group(track, inward(0.05)).all.filter((h) => h.track !== track && Math.abs(h.a) < AT_NODE_M && (net.above(h.track, track) || inside(net.tracks[h.track].nodes, h.along)))
      for (const o of on) {
        const rows: [number, number][] = [[0, 0]]
        const parent = net.tracks[o.track].nodes
        let dir = 0, side = 0
        for (let d = STEP_M; d <= Math.min(LOOK_M, total); d += STEP_M) {
          const h = net.hits(track, inward(d)).find((x) => x.track === o.track)
          if (!h) break
          dir ||= Math.sign(h.along - o.along)
          const p = between(parent, h.along), at = inward(d), off = (at.x - p.x) * p.px + (at.z - p.z) * p.pz
          rows.push([Math.abs(h.along - o.along), Math.abs(off)])
          side = Math.sign(off) || side
        }
        const last = rows[rows.length - 1]
        if (!dir || last[1] < PARTED_M) continue
        const offsetAt = (s: number): number => {
          let k = 1
          while (k < rows.length - 1 && rows[k][0] < s) k++
          const [s0, d0] = rows[k - 1], [s1, d1] = rows[k]
          return Math.max(0, d0 + ((d1 - d0) * (s - s0)) / (s1 - s0 || 1))
        }
        const frameAt = (s: number): TrackFrame => {
          const p = between(parent, o.along + dir * s)
          return { x: p.x, y: p.y, z: p.z, fx: -p.pz * dir, fz: p.px * dir, lx: p.px * dir, lz: p.pz * dir }
        }
        const f = frameAt(0), branchSign = side * dir > 0 ? 1 : -1, frogDistM = frogDistance(offsetAt, last[0])
        if (frogDistM === null) continue
        if (sites.some((s) => s.on === o.track && s.branchSign === branchSign && Math.hypot(s.toeX - f.x, s.toeZ - f.z) < SAME_SWITCH_M)) continue
        const beside = [-2, 0.7, 3.5].flatMap((m) => net.hits(o.track, between(parent, o.along + dir * m))).filter((h) => h.track !== track), clear = (s: number) => !beside.some((h) => Math.abs(h.a * dir - s * MACHINE_M) < MACHINE_CLEAR_M)
        const machineSide = clear(branchSign) ? branchSign : clear(-branchSign) ? -branchSign as 1 | -1 : 0
        sites.push({ machineSide, gear: gear?.(o.track), on: o.track, onAlong: o.along + dir * frogDistM, track, trackAlong: n.along + (end ? -frogDistM : frogDistM), toeX: f.x, toeY: f.y, toeZ: f.z, bedY: f.y + TRACK_SLEEPER_TOP_Y, fx: f.fx, fz: f.fz, lx: f.lx, lz: f.lz, branchSign, frogDistM, bladeLenM: bladeLength(frogDistM), offsetAt, frameAt })
      }
    }
  })
  return sites
}
