// The lane edges, flared junctions and duplicate water faces are only final after quantization.
// Coordinates here are in the same frame as the baked street furniture, before instancing.
const CELL = 16
const MARGIN = 0.85

function distance(x, z, [a, b], [c, d]) {
  const u = c - a, v = d - b
  const t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)))
  return Math.hypot(x - a - t * u, z - b - t * v)
}

export const ZEPHYR_CLEAR_STATIONS = new Set([
  'chicago-union',
  'galesburg',
  'osceola',
  'omaha',
  'lincoln-ne',
  'hastings-ne',
  'mccook',
  'fort-morgan',
  'denver-union'
])

export const NEC_CLEAR_STATIONS = new Set(['new-york-penn', 'new-haven-union', 'poughkeepsie', 'albany-rensselaer', 'boston-south'])
export const MEQC_CLEAR_STATIONS = new Set(['waterville-me', 'jackman-me', 'saint-georges-qc', 'quebec-city', 'la-malbaie'])
export const ALPINE_CLEAR_STATIONS = new Set(['zurich-hb', 'sargans', 'innsbruck-hbf', 'salzburg-hbf'])
export const LAKE_SHORE_CLEAR_STATIONS = new Set(['syracuse', 'cleveland', 'toledo', 'south-bend'])
export const streetClearanceStations = new Set(['providence', ...ZEPHYR_CLEAR_STATIONS, ...NEC_CLEAR_STATIONS, ...MEQC_CLEAR_STATIONS, ...ALPINE_CLEAR_STATIONS, ...LAKE_SHORE_CLEAR_STATIONS])

/**
 * Omaha's kit.roads includes two parallel oneway cls=4 underpass slabs (a=246.5..300.5 m,
 * l=-70.8..158.2 m) crossing all four parallel yard tracks with no bridge decks or retaining
 * walls, creating a dark cutout under the train and stranded horizontal strips between tracks.
 */
export function dropOmahaYardCrossSlabs(roads) {
  return roads.filter((row) => {
    if (row.length < 7 || row.length % 2 !== 1) return true
    const cls = row[0], flags = row[1]
    if (cls !== 4 || !(flags & 2)) return true
    let minA = Infinity, maxA = -Infinity, minL = Infinity, maxL = -Infinity
    for (let i = 3; i < row.length; i += 2) {
      const a = row[i] / 10, l = row[i + 1] / 10
      if (a < minA) minA = a; if (a > maxA) maxA = a
      if (l < minL) minL = l; if (l > maxL) maxL = l
    }
    return !(minA >= 240 && maxA <= 305 && minL < -50 && maxL > 100)
  })
}

export function streetClearance(scene, roadCode, id) {
  const cells = new Map()
  for (const node of scene.listChildren()) {
    const water = node.getName().endsWith('_water')
    const isRoad = node.getName().includes('_roads_')
    if (!water && !isRoad) continue
    const prim = node.getMesh().listPrimitives()[0]
    const indices = prim.getIndices(), idx = indices.getArray(), pos = prim.getAttribute('POSITION').getArray()
    const tint = prim.getAttribute('_TINT').getArray(), scale = node.getScale(), origin = node.getTranslation()
    const at = i => [0, 2, 1].map(k => pos[3 * i + k] * scale[k] + origin[k])
    const seen = new Set(), unique = []
    let roadFiltered = false
    for (let i = 0; i < idx.length; i += 3) {
      const cls = tint[4 * idx[i] + 3] - roadCode
      const tri = [at(idx[i]), at(idx[i + 1]), at(idx[i + 2])]
      if (id === 'omaha' && isRoad && node.getName().endsWith('_roads_near')) {
        // Remove the two orphaned Abbott/10th St cross-yard cls=4 slabs (z=240..350, x=-160..120)
        // and their depressed retaining-wall skirts (code=3, y<-1.5) spanning the four parallel yard tracks.
        const inBox = tri.every(p => p[1] >= 240 && p[1] <= 350 && p[0] >= -160 && p[0] <= 120)
        const isOrphanSlab = inBox && (cls === 4 || (tint[4 * idx[i] + 3] === 3 && tri.some(p => p[2] < -1.5)))
        if (isOrphanSlab) { roadFiltered = true; continue }
        unique.push(idx[i], idx[i + 1], idx[i + 2])
      }
      if (!water && (cls < 0 || cls > 6)) continue
      if (water) {
        const key = tri.map(p => p.join(',')).sort().join('|')
        if (seen.has(key)) continue
        seen.add(key)
        unique.push(idx[i], idx[i + 1], idx[i + 2])
      }
      const xs = tri.map(p => p[0]), zs = tri.map(p => p[1])
      for (let a = Math.floor((Math.min(...xs) - MARGIN) / CELL); a <= (Math.max(...xs) + MARGIN) / CELL; a++) {
        for (let b = Math.floor((Math.min(...zs) - MARGIN) / CELL); b <= (Math.max(...zs) + MARGIN) / CELL; b++) {
          const key = a + ',' + b
          if (!cells.has(key)) cells.set(key, [])
          cells.get(key).push({ tri, water })
        }
      }
    }
    if (water || roadFiltered) {
      indices.setArray(new idx.constructor(unique))
      node.setExtras({ ...node.getExtras(), triangles: unique.length / 3 })
    }
  }
  function blocked(x, z, y, margin = MARGIN, pavementOnly = false) {
    for (const { tri, water } of cells.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) ?? []) {
      if (pavementOnly && (water || tri.every(p => p[2] < y - 0.45))) continue
      // Keep furniture on a bridge above the river and below an unrelated higher deck.
      if (water && y !== undefined && tri.every(p => p[2] + 1 < y)) continue
      if (!water && y !== undefined && tri.every(p => p[2] > y + 1)) continue
      let lo = Infinity, hi = -Infinity
      for (let j = 0; j < 3; j++) {
        const [a, b] = tri[j], [c, d] = tri[(j + 1) % 3]
        const side = (c - a) * (z - b) - (d - b) * (x - a)
        lo = Math.min(lo, side)
        hi = Math.max(hi, side)
        if (!water && margin > 0 && distance(x, z, tri[j], tri[(j + 1) % 3]) < margin) return true
      }
      if ((lo >= 0 || hi <= 0) && hi > lo) return true
    }
    return false
  }
  return blocked
}

export function blockedTrees(points, placer, blocked) {
  const excluded = []
  for (let i = 0; i < points.length; i += 2) {
    const a = points[i] / 10, l = points[i + 1] / 10
    if (blocked(placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l)) excluded.push(i / 2)
  }
  return excluded
}

export function clearProvidenceStreets(scene, kit, placer, props, roadCode) {
  return clearStationStreets(scene, kit, placer, props, roadCode, { propMargin: MARGIN })
}

export function clearStationStreets(scene, kit, placer, props, roadCode, { propMargin = 0, lampMargin = propMargin, id = '' } = {}) {
  const blocked = streetClearance(scene, roadCode, id)
  const excludedTreeIndices = blockedTrees(kit.trees, placer, blocked)
  // Parked vehicles follow the source centreline. A narrow approach can
  // lose its last strip when the game cuts the street around the tracks.
  // Check the tyre contact points on the final quantized asphalt.
  if (id === 'la-malbaie' || id === 'quebec-city') {
    const kept = []
    for (let i = 0; i < props.cars.length; i += 4) {
      const [x, y, z, yaw] = props.cars.slice(i, i + 4)
      const dx = Math.sin(yaw), dz = Math.cos(yaw)
      if ([-2, 2].every(along => [-0.82, 0.82].every(across =>
        blocked(x + along * dx + across * dz, z + along * dz - across * dx, y, 0, true)
      ))) kept.push(x, y, z, yaw)
    }
    props.cars = kept
  }
  for (const kind of ['lamps', 'signals', 'signalMasts']) {
    const all = props[kind], clear = []
    const margin = kind === 'lamps' ? lampMargin : propMargin
    for (let i = 0; i < all.length; i += 4) {
      if (!blocked(all[i], all[i + 2], all[i + 1], margin)) clear.push(...all.slice(i, i + 4))
    }
    props[kind] = clear
  }
  return excludedTreeIndices
}
