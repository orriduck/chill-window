/** Source station metres, before any outer placement transform. This is mapped water, not a measured ground class. */
export type TerrainWaterKind = 'dry' | 'bed' | 'unknown'
export interface TerrainSourceWater {
  /** False only for an empty/malformed/out-of-coverage inventory, never for mapped dry land. */
  readonly hasBoundary?: boolean
  kind(alongM: number, leftM: number): TerrainWaterKind
  nearBoundary(alongM: number, leftM: number, reachM: number): boolean
}
export interface TerrainHeightGrid { n: number; cellM: number; h: Int16Array }

/** The legacy decimetre grid interpolation, kept independent of water classification. */
export function sampleTerrainHeightGrid(t: TerrainHeightGrid, along: number, left: number): number {
  const c = (t.n - 1) / 2
  const fi = Math.min(t.n - 1.001, Math.max(0, along / t.cellM + c))
  const fj = Math.min(t.n - 1.001, Math.max(0, left / t.cellM + c))
  const i = Math.floor(fi), j = Math.floor(fj), a = fi - i, b = fj - j
  const h = t.h, r0 = i * t.n + j, r1 = r0 + t.n
  return ((h[r0] * (1 - b) + h[r0 + 1] * b) * (1 - a) + (h[r1] * (1 - b) + h[r1 + 1] * b) * a) / 10
}

/**
 * Use only a complete source water inventory within its declared disk. Empty/malformed input is unknown.
 * `edgeGuardM` is a model exclusion band, NOT a claim of source positional accuracy.
 * Rows match kit.water: polygon rings, outer minus holes, alternating along/left DECIMETRES.
 */
export function terrainSourceWater(
  polygonsDm: readonly (readonly (readonly number[])[])[],
  coverageRadiusM: number,
  edgeGuardM = 1
): TerrainSourceWater {
  const unknown: TerrainSourceWater = { hasBoundary: false, kind: () => 'unknown', nearBoundary: () => false }
  if (!Number.isFinite(coverageRadiusM) || coverageRadiusM <= 0 || !Number.isFinite(edgeGuardM) || edgeGuardM < 0 || !polygonsDm.length) return unknown
  const polygons: { rings: [number,number][][]; a0:number; a1:number; l0:number; l1:number }[] = []
  for (const poly of polygonsDm) {
    if (!poly.length) return unknown
    const rings = []
    for (const row of poly) {
      if (row.length < 6 || row.length % 2 || !row.every(Number.isFinite)) return unknown
      const ring: [number, number][] = []
      for (let k = 0; k < row.length; k += 2) ring.push([row[k] / 10, row[k + 1] / 10])
      let twiceArea = 0
      for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) twiceArea += ring[j][0] * ring[k][1] - ring[k][0] * ring[j][1]
      if (Math.abs(twiceArea) < 1e-6) return unknown
      rings.push(ring)
    }
    let a0 = Infinity, a1 = -Infinity, l0 = Infinity, l1 = -Infinity
    for (const ring of rings) for (const [a,l] of ring) { a0 = Math.min(a0,a); a1 = Math.max(a1,a); l0 = Math.min(l0,l); l1 = Math.max(l1,l) }
    polygons.push({ rings, a0, a1, l0, l1 })
  }
  const inRing = (ring: readonly [number, number][], a: number, l: number) => {
    let inside = false
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ai, li] = ring[i], [aj, lj] = ring[j]
      if ((li > l) !== (lj > l) && a < (aj - ai) * (l - li) / (lj - li) + ai) inside = !inside
    }
    return inside
  }
  const nearEdge = (ring: readonly [number, number][], a: number, l: number, reachM = edgeGuardM) => {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const p = ring[j], q = ring[i], da = q[0] - p[0], dl = q[1] - p[1]
      const u = Math.max(0, Math.min(1, ((a - p[0]) * da + (l - p[1]) * dl) / (da * da + dl * dl || 1)))
      if ((a - p[0] - u * da) ** 2 + (l - p[1] - u * dl) ** 2 <= reachM ** 2) return true
    }
    return false
  }
  return {
    hasBoundary: true,
    nearBoundary(a, l, reachM) {
      if (!Number.isFinite(a) || !Number.isFinite(l) || !Number.isFinite(reachM) || reachM < 0 || Math.hypot(a, l) + reachM >= coverageRadiusM - edgeGuardM) return false
      return polygons.some(p => a >= p.a0 - reachM && a <= p.a1 + reachM && l >= p.l0 - reachM && l <= p.l1 + reachM && p.rings.some(r => nearEdge(r, a, l, reachM)))
    },
    kind(a, l) {
      if (!Number.isFinite(a) || !Number.isFinite(l) || Math.hypot(a, l) >= coverageRadiusM - edgeGuardM) return 'unknown'
      let wet = false
      for (const p of polygons) {
        if (a < p.a0 - edgeGuardM || a > p.a1 + edgeGuardM || l < p.l0 - edgeGuardM || l > p.l1 + edgeGuardM) continue
        if (p.rings.some(r => nearEdge(r, a, l))) return 'unknown'
        if (inRing(p.rings[0], a, l) && !p.rings.slice(1).some(r => inRing(r, a, l))) wet = true
      }
      return wet ? 'bed' : 'dry'
    }
  }
}
