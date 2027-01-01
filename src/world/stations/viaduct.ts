import { EDGE_CONCRETE_CODE, EDGE_RIB_CODE, EDGE_STONE_CODE, orientTri, pushVert, rgb, SURF_PLAIN, type Acc, type KitExclusion, type KitPlacer } from './StationKitGeometry'
import { NOISE_RED } from './railEdges'
import { tracksideHeight, viaductTracks, type Trackside, type ViaductJson } from './trackside'

/** Masonry viaduct of the line (`viaduct` of the terrain file): closed arches, open ones over streets, long ones over a river. */
export type BayKind = 'arch' | 'street' | 'river' | 'solid'
export interface Bay { from: number; to: number; kind: BayKind }

/** Pitch of the closed arches: arch 79 of Innsbruck stands about 735 m after the first one. */
const ARCH_M = 9.3
const STREET_M = 11
const RIVER_SPAN_M = 32
const SOLID_MAX_M = 4
const END_WALL_M = 8

export function viaductBays(v: Omit<ViaductJson, 'left' | 'right'>): Bay[] {
  const open: Bay[] = v.streets.map((s) => {
    const [from, to] = v.streetOpenings?.[s] ?? [s - STREET_M / 2, s + STREET_M / 2]
    return { from, to, kind: 'street' }
  })
  for (const [from, to] of v.archOpenings ?? []) open.push({ from, to, kind: 'street' })
  if (v.river) {
    const [a, b] = v.river, n = Math.max(1, Math.round((b - a) / RIVER_SPAN_M))
    for (let k = 0; k < n; k++) open.push({ from: a + ((b - a) * k) / n, to: a + ((b - a) * (k + 1)) / n, kind: 'river' })
  }
  open.sort((p, q) => p.from - q.from)
  const bays: Bay[] = [{ from: v.fromM - END_WALL_M, to: v.fromM, kind: 'solid' }]
  const fill = (from: number, to: number) => {
    if (to - from < 0.2) return
    const n = to - from < SOLID_MAX_M ? 0 : Math.max(1, Math.round((to - from) / ARCH_M))
    if (!n) bays.push({ from, to, kind: 'solid' })
    for (let k = 0; k < n; k++) bays.push({ from: from + ((to - from) * k) / n, to: from + ((to - from) * (k + 1)) / n, kind: 'arch' })
  }
  let at = v.fromM
  for (const bay of open) {
    if (bay.to <= at || bay.from >= v.toM) continue
    const from = Math.max(at, bay.from), to = Math.min(v.toM, bay.to)
    fill(at, from)
    bays.push({ from, to, kind: bay.kind })
    at = to
  }
  fill(at, v.toM)
  bays.push({ from: v.toM, to: v.toM + END_WALL_M, kind: 'solid' })
  return bays
}

/** The line stands on the deck: under it the streets, the paving and the ground go on. */
export function openUnderViaduct(ex: KitExclusion, t: Trackside): KitExclusion {
  const v = t.viaduct
  if (!v) return ex
  const outside = <T extends { along0: number; along1: number }>(list: T[]) =>
    list.flatMap((b) => (b.along1 <= v.fromM || b.along0 >= v.toM ? [b] : [{ ...b, along1: v.fromM }, { ...b, along0: v.toM }].filter((p) => p.along1 > p.along0)))
  return { ...ex, ballast: outside(ex.ballast), rails: outside(ex.rails) }
}

export function viaductDeck(t: Trackside, placer: KitPlacer): (along: number, left: number) => number | undefined {
  return (along, left) => {
    const tracks = viaductTracks(t, along)
    return tracks && left < tracks[0] + 1.5 && left > -tracks[1] - 1.5 ? placer.departure!(along).y : undefined
  }
}

const WALL_OUT_M = 3.3
const PARAPET_OUT_M = 4.5
const WALL_TOP_M = -0.85
const DECK_TOP_M = -0.62
const PARAPET_TOP_M = 0.75
const CROWN_COVER_M = 0.75
const RECESS_M = 0.8
const RING_M = 0.5
const STEPS: Record<BayKind, number> = { arch: 8, street: 10, river: 12, solid: 0 }
const PIER_HALF_M: Record<BayKind, number> = { arch: 0.95, street: 0.7, river: 1.6, solid: 0 }

const STONE = rgb(0x8f8474), RING = rgb(0xaaa08e), VAULT = rgb(0x5d564c), METAL = rgb(0x6d7478), NOISE = rgb(NOISE_RED), DECK = rgb(0x5f5a52), DOOR = rgb(0x3d3a37), GLASS = rgb(0x2a3136)
const INFILL = [0xb9b2a3, 0xa8a49a, 0x6f726f, 0x8a6a48, 0xc4bdae, 0x55605a, 0x94867a].map(rgb)

const hash = (n: number) => { const v = Math.sin(n * 91.7) * 43758.5453; return v - Math.floor(v) }

type P = [number, number, number]

export function buildViaduct(placer: KitPlacer, t: Trackside, chunkOf: (along: number) => Acc, chunkM: number): void {
  const v = t.viaduct
  if (!v) return
  const frames = new Map<number, ReturnType<NonNullable<KitPlacer['departure']>>>()
  const frame = (u: number) => { let f = frames.get(u); if (!f) frames.set(u, (f = placer.departure!(u))); return f }
  const tracks = (u: number) => viaductTracks(t, Math.min(v.toM, Math.max(v.fromM, u)))!

  viaductBays(v).forEach((bay, index) => {
    const acc = chunkOf(bay.from), { from, to, kind } = bay, middle = (from + to) / 2
    /** Point `h` over the rail, `out` metres outside the outer track of side `s` (1 right, -1 left). */
    const point = (u: number, s: number, out: number, h: number): P => {
      const f = frame(u), lat = s * ((s > 0 ? tracks(u)[1] : tracks(u)[0]) + out)
      return [f.x - f.lx * lat, f.y + h, f.z - f.lz * lat]
    }
    const groundOf = (s: number) => {
      const lat = s * ((s > 0 ? tracks(middle)[1] : tracks(middle)[0]) + WALL_OUT_M + 1)
      const at = [from, middle, to].map((u) => tracksideHeight(t, Math.min(v.toM - 4, Math.max(v.fromM + 14, u)), lat))
      return Math.min(...at)
    }
    const grounds = { '-1': groundOf(-1), '1': groundOf(1) } as Record<string, number>
    const low = Math.min(grounds['-1'], grounds['1'])
    const f = frame(middle), g = frame(middle + 1)
    const run: P = [g.x - f.x, 0, g.z - f.z]
    const quad = (pts: [P, P, P, P], n: P, c: [number, number, number], code: number, spans: [number, number][]) => {
      const i = pts.map((p, k) => pushVert(acc, ...p, ...n, c, code, spans[k][0], spans[k][1]))
      orientTri(acc, i[0], i[1], i[2], n)
      orientTri(acc, i[0], i[2], i[3], n)
    }
    const su = (u: number) => (((u - t.startM) % chunkM) + chunkM) % chunkM
    const wrap = (u: number) => su(from) + (u - from)
    /** Upright face on side `s` between two distances. The heights are [low, high] at each end. */
    const face = (s: number, out: number, u0: number, u1: number, h0: [number, number], h1: [number, number], c: [number, number, number], code: number, back = false) => {
      const sign = back ? -s : s
      quad([point(u0, s, out, h0[0]), point(u1, s, out, h1[0]), point(u1, s, out, h1[1]), point(u0, s, out, h0[1])], [-f.lx * sign, 0, -f.lz * sign], c, code,
        [[wrap(u0), h0[0] - low], [wrap(u1), h1[0] - low], [wrap(u1), h1[1] - low], [wrap(u0), h0[1] - low]])
    }
    /** Band along the arch between the lines `p` and `q`, with shared corners. */
    const band = (p: P[], q: P[], n: P, c: [number, number, number], code: number, uv: (k: number, top: boolean) => [number, number]) => {
      const i = p.map((_, k) => [pushVert(acc, ...p[k], ...n, c, code, ...uv(k, false)), pushVert(acc, ...q[k], ...n, c, code, ...uv(k, true))])
      for (let k = 1; k < i.length; k++) {
        orientTri(acc, i[k - 1][0], i[k][0], i[k][1], n)
        orientTri(acc, i[k - 1][0], i[k][1], i[k - 1][1], n)
      }
    }
    /** Surface across the viaduct (vault, jamb, deck) between two lines. */
    const across = (a: [number, number], b: [number, number], outs: [number, number][], n: P, c: [number, number, number], code: number) => {
      const [[s0, o0], [s1, o1]] = outs, span = s0 === s1 ? Math.abs(o1 - o0) : tracks(middle)[0] + tracks(middle)[1] + o0 + o1
      quad([point(a[0], s0, o0, a[1]), point(b[0], s0, o0, b[1]), point(b[0], s1, o1, b[1]), point(a[0], s1, o1, a[1])], n, c, code, [[wrap(a[0]), 0], [wrap(b[0]), 0], [wrap(b[0]), span], [wrap(a[0]), span]])
    }

    across([from, DECK_TOP_M], [to, DECK_TOP_M], [[-1, PARAPET_OUT_M], [1, PARAPET_OUT_M]], [0, 1, 0], DECK, EDGE_CONCRETE_CODE)
    const pier = PIER_HALF_M[kind], a = from + pier, b = to - pier, w = b - a
    const crown = WALL_TOP_M - CROWN_COVER_M, open = kind === 'street' || kind === 'river'
    const rise = Math.min(w * (kind === 'river' ? 0.2 : 0.3), (crown - low) * 0.55)
    const radius = (w * w) / 8 / rise + rise / 2
    const arch = (u: number) => crown - radius + Math.sqrt(Math.max(0, radius * radius - (u - (a + b) / 2) ** 2))
    const steps = STEPS[kind], cuts = Array.from({ length: steps + 1 }, (_, k) => a + (w * k) / steps), curve = cuts.map(arch)
    const under = (s0: number, o0: number, s1: number, o1: number, wide: number) => band(cuts.map((u, k) => point(u, s0, o0, curve[k])), cuts.map((u, k) => point(u, s1, o1, curve[k])), [0, -1, 0], VAULT, EDGE_STONE_CODE, (k, top) => [wrap(cuts[k]), top ? wide : 0])

    for (const s of [-1, 1]) {
      const base = Math.min(grounds[s], low + 3) - 0.8
      face(s, PARAPET_OUT_M, from, to, [WALL_TOP_M - 0.1, PARAPET_TOP_M], [WALL_TOP_M - 0.1, PARAPET_TOP_M], METAL, EDGE_RIB_CODE)
      face(s, PARAPET_OUT_M - 0.12, from, to, [DECK_TOP_M, PARAPET_TOP_M], [DECK_TOP_M, PARAPET_TOP_M], NOISE, EDGE_RIB_CODE, true)
      across([from, PARAPET_TOP_M], [to, PARAPET_TOP_M], [[s, PARAPET_OUT_M - 0.12], [s, PARAPET_OUT_M]], [0, 1, 0], METAL, SURF_PLAIN)
      across([from, WALL_TOP_M - 0.1], [to, WALL_TOP_M - 0.1], [[s, WALL_OUT_M - 0.2], [s, PARAPET_OUT_M]], [0, -1, 0], VAULT, EDGE_CONCRETE_CODE)
      if (kind === 'solid') {
        face(s, WALL_OUT_M, from, to, [base, WALL_TOP_M], [base, WALL_TOP_M], STONE, EDGE_STONE_CODE)
        continue
      }
      // Bracket of the walkway over the pier.
      for (const [h, out] of [[-1.9, 0.18], [-1.35, 0.6]]) face(s, WALL_OUT_M + out, from - 0.16, from + 0.16, [h, WALL_TOP_M - 0.1], [h, WALL_TOP_M - 0.1], METAL, SURF_PLAIN)
      for (const [u0, u1] of [[from, a], [b, to]]) face(s, WALL_OUT_M, u0, u1, [base, WALL_TOP_M], [base, WALL_TOP_M], STONE, EDGE_STONE_CODE)
      const ring = kind === 'river' ? RING_M * 1.6 : RING_M, out0: P = [-f.lx * s, 0, -f.lz * s]
      const wall = (out: number, top: (k: number) => number, c: [number, number, number], code: number) =>
        band(cuts.map((u, k) => point(u, s, out, curve[k])), cuts.map((u, k) => point(u, s, out, top(k))), out0, c, code, (k, up) => [wrap(cuts[k]), (up ? top(k) : curve[k]) - low])
      wall(WALL_OUT_M, () => WALL_TOP_M, STONE, EDGE_STONE_CODE)
      wall(WALL_OUT_M + 0.05, (k) => Math.min(curve[k] + ring, WALL_TOP_M), RING, EDGE_CONCRETE_CODE)
      if (open) continue
      under(s, WALL_OUT_M - RECESS_M, s, WALL_OUT_M, RECESS_M)
      face(s, WALL_OUT_M - RECESS_M, a, b, [base, crown], [base, crown], INFILL[Math.floor(hash(index * 2 + s) * INFILL.length)], EDGE_CONCRETE_CODE)
      const foot = grounds[s], door = middle + (hash(index + s * 0.3) - 0.5) * w * 0.35, out = WALL_OUT_M - RECESS_M + 0.05
      face(s, out, door - 0.75, door + 0.75, [base, foot + 2.2], [base, foot + 2.2], DOOR, SURF_PLAIN)
      if (hash(index * 3 + s) > 0.3) face(s, out, middle - w * 0.24, middle + w * 0.24, [foot + 2.7, foot + 3.4], [foot + 2.7, foot + 3.4], GLASS, SURF_PLAIN)
      for (const [u, dir] of [[a, 1], [b, -1]]) quad([point(u, s, WALL_OUT_M - RECESS_M, base), point(u, s, WALL_OUT_M, base), point(u, s, WALL_OUT_M, arch(u)), point(u, s, WALL_OUT_M - RECESS_M, arch(u))],
        [run[0] * dir, 0, run[2] * dir], STONE, EDGE_STONE_CODE, [[0, 0], [RECESS_M, 0], [RECESS_M, arch(u) - low], [0, arch(u) - low]])
    }
    if (!open) return
    const wide = tracks(middle)[0] + tracks(middle)[1] + 2 * WALL_OUT_M
    under(-1, WALL_OUT_M, 1, WALL_OUT_M, wide)
    for (const [u, dir] of [[a, 1], [b, -1]]) quad([point(u, -1, WALL_OUT_M, low - 1), point(u, 1, WALL_OUT_M, low - 1), point(u, 1, WALL_OUT_M, arch(u)), point(u, -1, WALL_OUT_M, arch(u))],
      [run[0] * dir, 0, run[2] * dir], STONE, EDGE_STONE_CODE, [[0, 0], [wide, 0], [wide, arch(u) - low], [0, arch(u) - low]])
  })
}
