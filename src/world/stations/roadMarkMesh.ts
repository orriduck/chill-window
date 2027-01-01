import { ROAD_MARK_CODE, ROAD_ZEBRA_CODE, orientTri, pushVert, rgb, SURF_PLAIN, upTri, type Acc } from './StationKitGeometry'
import type { RoadMark } from './roadMarks'

const CELL_M = 6, OVER_M = 0.016, BOX_M = 0.14
/** Another street over or under this one is no ground for the mark. */
const SAME_DECK_M = 1.2, SAME_STREET_M = 0.3
const MARKS_PER_CLOCK_CHECK = 12
/** The crossing material paints solid at this place: see `stopBar` in StationKitMaterials. */
const SOLID: [number, number] = [0.5, 4.4]
const KERB = rgb(0xb4b0a6)

/** Lays the marks on the streets that `acc` holds already, piece by piece on the highest surface there. */
export function* layRoadMarks(acc: Acc, marks: readonly RoadMark[], anchor: { x: number; y: number; z: number }, deckY: (mark: RoadMark) => number | null): Generator<void, void, void> {
  const cells = new Map<number, number[]>(), key = (x: number, z: number) => Math.floor(x / CELL_M) * 100_003 + Math.floor(z / CELL_M)
  for (const { pieces } of marks) for (const piece of pieces) for (const p of piece) cells.set(key(p.x - anchor.x, p.z - anchor.z), [])
  for (let t = 0; t < acc.idx.length; t += 3) {
    if (t % 30_000 === 0) yield
    const ids = [acc.idx[t], acc.idx[t + 1], acc.idx[t + 2]], code = Math.round(acc.tint[4 * ids[0] + 3] * 255)
    if (code < ROAD_MARK_CODE || code > ROAD_MARK_CODE + 10 || acc.nrm[3 * ids[0] + 1] < 0.5) continue
    const xs = ids.map((i) => Math.floor(acc.pos[3 * i] / CELL_M)), zs = ids.map((i) => Math.floor(acc.pos[3 * i + 2] / CELL_M))
    for (let x = Math.min(...xs); x <= Math.max(...xs); x++) for (let z = Math.min(...zs); z <= Math.max(...zs); z++) cells.get(x * 100_003 + z)?.push(t)
  }
  const { pos, idx } = acc, flat = idx.slice()
  const heightAt = (x: number, z: number, deck: number | null, reach: number): number | null => {
    let y: number | null = null
    for (const t of cells.get(key(x, z)) ?? []) {
      const a = 3 * flat[t], b = 3 * flat[t + 1], c = 3 * flat[t + 2], ax = pos[a], az = pos[a + 2], ux = pos[b] - ax, uz = pos[b + 2] - az, vx = pos[c] - ax, vz = pos[c + 2] - az, n = ux * vz - uz * vx
      if (Math.abs(n) < 1e-6) continue
      const u = ((x - ax) * vz - (z - az) * vx) / n, v = (ux * (z - az) - uz * (x - ax)) / n
      if (u < -0.002 || v < -0.002 || u + v > 1.002) continue
      const h = pos[a + 1] + (pos[b + 1] - pos[a + 1]) * u + (pos[c + 1] - pos[a + 1]) * v
      if ((deck === null || Math.abs(h - deck) < reach) && (y === null || h > y)) y = h
    }
    return y
  }
  for (const [n, mark] of marks.entries()) {
    if (n % MARKS_PER_CLOCK_CHECK === 0) yield
    const deck = deckY(mark), level = deck === null ? null : deck - anchor.y
    for (const [k, piece] of mark.pieces.entries()) {
      const at = piece.map((p) => ({ x: p.x - anchor.x, z: p.z - anchor.z })), x = at.reduce((s, p) => s + p.x, 0) / at.length, z = at.reduce((s, p) => s + p.z, 0) / at.length
      const mid = heightAt(x, z, level, SAME_DECK_M)
      if (mid === null) continue
      // A corner past the kerb comes in to it.
      const ys = at.map((p) => {
        for (let f = 0; f < 1; f += 0.2) {
          const qx = p.x + (x - p.x) * f, qz = p.z + (z - p.z) * f, y = heightAt(qx, qz, mid, SAME_STREET_M)
          if (y !== null) { p.x = qx; p.z = qz; return y }
        }
        return mid
      })
      // A ridge of the street between the corners lifts the whole piece over it.
      const bump = Math.min(0.08, Math.max(0, mid - ys.reduce((s, y) => s + y, 0) / ys.length)) + OVER_M
      if (mark.kind === 'island') { box(acc, at, ys, bump); continue }
      const tint: [number, number, number] = mark.strip ? [Math.min(1, mark.strip.widthM), mark.strip.tint, 0] : mark.span ? [mark.halfM! / 16, 0, 0] : [0.5, 0, 1]
      const v = at.map((p, i) => pushVert(acc, p.x, ys[i] + bump, p.z, 0, 1, 0, tint, ROAD_ZEBRA_CODE, ...(mark.span?.[k][i] ?? SOLID)))
      for (let i = 2; i < v.length; i++) upTri(acc, v[0], v[i - 1], v[i])
    }
  }
}

function box(acc: Acc, at: readonly { x: number; z: number }[], ys: readonly number[], bump: number): void {
  const top = at.map((p, i) => pushVert(acc, p.x, ys[i] + bump + BOX_M, p.z, 0, 1, 0, KERB, SURF_PLAIN)), cx = at.reduce((s, p) => s + p.x, 0) / at.length, cz = at.reduce((s, p) => s + p.z, 0) / at.length
  for (let i = 2; i < top.length; i++) upTri(acc, top[0], top[i - 1], top[i])
  at.forEach((a, i) => {
    const j = (i + 1) % at.length, b = at[j], n = Math.hypot(b.x - a.x, b.z - a.z) || 1
    let ox = (b.z - a.z) / n, oz = -(b.x - a.x) / n
    if (ox * (a.x - cx) + oz * (a.z - cz) < 0) { ox = -ox; oz = -oz }
    const [p, q, u, w] = ([[a, ys[i] + BOX_M + bump], [b, ys[j] + BOX_M + bump], [b, ys[j] - 0.1], [a, ys[i] - 0.1]] as const).map(([c, y]) => pushVert(acc, c.x, y, c.z, ox, 0, oz, KERB, SURF_PLAIN))
    orientTri(acc, p, q, u, [ox, 0, oz])
    orientTri(acc, p, u, w, [ox, 0, oz])
  })
}
