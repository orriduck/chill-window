/**
 * Targeted fixes for the three open NEC stations (`new-haven-union`, `poughkeepsie`,
 * `albany-rensselaer`) grounded in Esri World Imagery orthophotos and live WebGPU
 * north-up / oblique inspections.
 *
 * Scoped strictly to these three station IDs so unrelated station packs and
 * `boston-district.glb` geometry remain unchanged.
 */

export const NEC_FIX_STATIONS = new Set([
  'new-haven-union',
  'poughkeepsie',
  'albany-rensselaer',
])

function clampRingLeft(row, startIdx, minL, maxL) {
  let changed = false
  for (let i = startIdx + 1; i < row.length; i += 2) {
    const dm = row[i]
    const clamped = Math.max(minL * 10, Math.min(maxL * 10, dm))
    if (clamped !== dm) {
      row[i] = Math.round(clamped)
      changed = true
    }
  }
  return changed
}

function shiftRingLeft(row, startIdx, deltaM) {
  const deltaDm = Math.round(deltaM * 10)
  for (let i = startIdx + 1; i < row.length; i += 2) {
    row[i] += deltaDm
  }
}

/**
 * Matches a `kit.a` building row by approximate local centroid `(aM, lM)` and minimum height.
 * Using centroid + height guards against index shifts if upstream OSM exports reorder rows.
 */
function findBuildingA(kit, targetA, targetL, tolM = 20, minHM = 8) {
  for (let i = 0; i < (kit.a?.length ?? 0); i++) {
    const row = kit.a[i]
    if (!row || row.length < 11 || row[0] / 10 < minHM) continue
    let sa = 0, sl = 0
    const n = (row.length - 5) / 2
    for (let j = 5; j < row.length; j += 2) {
      sa += row[j] / 10
      sl += row[j + 1] / 10
    }
    if (Math.hypot(sa / n - targetA, sl / n - targetL) <= tolM) return i
  }
  return -1
}

function waterBbox(waterEntry) {
  const ring = waterEntry?.[0]
  if (!ring || ring.length < 6) return null
  let a0 = Infinity, a1 = -Infinity, l0 = Infinity, l1 = -Infinity
  for (let i = 0; i < ring.length; i += 2) {
    const a = ring[i] / 10, l = ring[i + 1] / 10
    if (a < a0) a0 = a; if (a > a1) a1 = a
    if (l < l0) l0 = l; if (l > l1) l1 = l
  }
  return { a0, a1, l0, l1 }
}

/**
 * Applies verified footprint, water, and clearance fixes to `kit` (mutates a shallow clone
 * safely for the three target NEC stations only).
 */
export function applyNecKitFixes(id, kit) {
  if (!NEC_FIX_STATIONS.has(id)) return kit
  const a = Array.isArray(kit.a) ? kit.a.map((row) => row.slice()) : kit.a
  let water = Array.isArray(kit.water) ? kit.water : []

  if (id === 'new-haven-union') {
    // 1. Restore Union Station Garage (way/39263977, 4,597 m², h=11.6 m).
    //    Its east bump-outs reach l=7.0 m, clipping ex.boxes[0] (left1=13.6 m) and causing
    //    buildRingA to drop the entire building. Zero real rail polylines cross a=70..165, l=0..25.
    const garIdx = findBuildingA(kit, 120.2, 34.5, 25, 9)
    if (garIdx >= 0) clampRingLeft(a[garIdx], 5, 14.5, Infinity)

    // 2. Shift yard building way/222718997 ([-88.3..-38.1, -88.6..-73.6]) 12 m east (-l)
    //    so rail[30] (l=-77.7..-83.9) runs cleanly beside its west facade instead of through it.
    const yardIdx = findBuildingA(kit, -63, -81, 15, 7)
    if (yardIdx >= 0) shiftRingLeft(a[yardIdx], 5, -12.0)
  }

  if (id === 'poughkeepsie') {
    // 1. Restore Poughkeepsie Station Parking garage (way/31023636, 5,206 m², h=9.0 m).
    //    Its east corner reaches l=-23.7 m, clipping ex.boxes[0] (left0=-25.8 m) by only 2.1 m,
    //    causing buildRingA to delete the entire garage and leave a bare grey ground smear.
    const garIdx = findBuildingA(kit, -55, -53, 25, 8)
    if (garIdx >= 0) clampRingLeft(a[garIdx], 5, -Infinity, -26.5)

    // 2. Drop culverted Fallkill Creek wedge (way/1020793845, a:[-251..-183], l:[-182..-27])
    //    which renders as a sharp white-rimmed blue triangle next to the north lot/road.
    //    Esri World Imagery (4/9/2025) confirms this area is paved parking/parkland.
    water = water.filter((w) => {
      const bb = waterBbox(w)
      if (!bb) return true
      const isFallkillWedge = bb.a0 > -280 && bb.a1 < -150 && bb.l0 > -220 && bb.l1 < 0 && (bb.a1 - bb.a0) < 120
      return !isFallkillWedge
    })
  }

  if (id === 'albany-rensselaer') {
    // 1. Restore Amtrak Parking garage (way/86977266, 9,426 m², h=9.6 m).
    //    heroBounds[0] (headhouse leftMax=45.6 m) overlaps the garage's west edge (l=30.3 m),
    //    causing buildRingA's skipCanopiesInBox check to delete the entire 9,426 m² garage.
    //    Clamping west edge to l >= 46.2 m keeps a clean 0.6 m seam behind the hero headhouse.
    const garIdx = findBuildingA(kit, 3.8, 51.7, 30, 8.5)
    if (garIdx >= 0) clampRingLeft(a[garIdx], 5, 46.2, Infinity)

    // 2. Drop culverted Mill Creek polygon (relation/2405780, a:[72..730], l:[-457..1123])
    //    which cuts underneath the commercial building courtyard and leaks blue-white slivers
    //    beside the rail tracks; Esri World Imagery (3/24/2024) shows it completely underground
    //    across the commercial/parking district. Hudson River (water[39]) is untouched.
    water = water.filter((w) => {
      const bb = waterBbox(w)
      if (!bb) return true
      const isMillCreek = bb.a0 > 50 && bb.a1 < 800 && bb.l0 > -500 && bb.l1 < 1200
      return !isMillCreek
    })
  }

  return { ...kit, a, water }
}

/**
 * Removes true back-to-back duplicate crossing markers (same direction within 15°,
 * same kind code, within 8.5 m) while preserving legitimate opposite-side crossings
 * across intersections (~180° apart).
 */
export function dedupeSameDirCrossings(crossings, maxDistM = 8.5, maxAngleDeg = 15) {
  if (!Array.isArray(crossings) || crossings.length < 2) return crossings
  const kept = []
  for (const c of crossings) {
    const dup = kept.some((k) => {
      if (k[4] !== c[4]) return false
      const d = Math.hypot((k[0] - c[0]) / 10, (k[1] - c[1]) / 10)
      if (d > maxDistM) return false
      let da = Math.abs(k[2] - c[2]) % 360
      if (da > 180) da = 360 - da
      return da < maxAngleDeg
    })
    if (!dup) kept.push(c)
  }
  return kept
}

/**
 * Applies targeted road-graph fixes for the three NEC stations:
 * - Deduplicates same-direction duplicate crossing markers (eliminates 8 pairs in NHV).
 */
export function applyNecRoadGraphFixes(id, graph) {
  if (!graph || !NEC_FIX_STATIONS.has(id)) return graph
  const crossings = dedupeSameDirCrossings(graph.crossings)
  return { ...graph, crossings }
}

/**
 * Extra pier-exclusion boxes for NEC rail overpasses where active yard/station tracks lie
 * just outside the generic `ex.boxes[0]` corridor box.
 * Albany-Rensselaer Herrick St (a≈-78) crosses five tracks at l = -33.3, -24.3, -15.2, -9.0, +0.2.
 */
export function necExtraPierClearBoxes(id) {
  if (id === 'albany-rensselaer') {
    return [{ along0: -115, along1: -65, left0: -38, left1: 10 }]
  }
  return null
}

/**
 * Filters synthesized verge trees that encroach within `marginM` of any `kit.parking` polygon
 * bounding/outline footprint (keeps canopies out of painted commuter lot stalls).
 */
export function filterTreesOutOfParking(trees, kit, geomMod, marginM = 4.5) {
  if (!trees?.length || !kit?.parking?.length) return trees
  const polys = kit.parking.map((flat) => {
    const ring = []
    let a0 = Infinity, a1 = -Infinity, l0 = Infinity, l1 = -Infinity
    for (let i = 0; i + 1 < flat.length; i += 2) {
      const a = flat[i] / 10, l = flat[i + 1] / 10
      ring.push([a, l])
      if (a < a0) a0 = a; if (a > a1) a1 = a
      if (l < l0) l0 = l; if (l > l1) l1 = l
    }
    return { ring, a0: a0 - marginM, a1: a1 + marginM, l0: l0 - marginM, l1: l1 + marginM }
  })
  const nearEdge = (ring, a, l) => {
    for (let i = 0; i < ring.length; i++) {
      const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % ring.length]
      const dx = x1 - x0, dy = y1 - y0
      const t = Math.max(0, Math.min(1, ((a - x0) * dx + (l - y0) * dy) / (dx * dx + dy * dy || 1)))
      if (Math.hypot(a - x0 - dx * t, l - y0 - dy * t) < marginM) return true
    }
    return false
  }
  const out = []
  for (let i = 0; i + 1 < trees.length; i += 2) {
    const a = trees[i] / 10, l = trees[i + 1] / 10
    let hit = false
    for (const p of polys) {
      if (a < p.a0 || a > p.a1 || l < p.l0 || l > p.l1) continue
      if (geomMod.ringContains(p.ring, a, l) || nearEdge(p.ring, a, l)) {
        hit = true
        break
      }
    }
    if (!hit) out.push(trees[i], trees[i + 1])
  }
  return out
}
