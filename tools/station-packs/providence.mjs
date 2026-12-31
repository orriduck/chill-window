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

export function clearProvidenceStreets(scene, kit, placer, props, roadCode) {
  return clearStationStreets(scene, kit, placer, props, roadCode, { propMargin: MARGIN })
}

export function clearStationStreets(scene, kit, placer, props, roadCode, { propMargin = 0 } = {}) {
  const cells = new Map()
  for (const node of scene.listChildren()) {
    const water = node.getName().endsWith('_water')
    if (!water && !node.getName().includes('_roads_')) continue
    const prim = node.getMesh().listPrimitives()[0]
    const indices = prim.getIndices(), idx = indices.getArray(), pos = prim.getAttribute('POSITION').getArray()
    const tint = prim.getAttribute('_TINT').getArray(), scale = node.getScale(), origin = node.getTranslation()
    const at = i => [0, 2, 1].map(k => pos[3 * i + k] * scale[k] + origin[k])
    const seen = new Set(), unique = []
    for (let i = 0; i < idx.length; i += 3) {
      const cls = tint[4 * idx[i] + 3] - roadCode
      if (!water && (cls < 0 || cls > 6)) continue
      const tri = [at(idx[i]), at(idx[i + 1]), at(idx[i + 2])]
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
    if (water) {
      indices.setArray(new idx.constructor(unique))
      node.setExtras({ ...node.getExtras(), triangles: unique.length / 3 })
    }
  }
  function blocked(x, z, y, margin = MARGIN) {
    for (const { tri, water } of cells.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) ?? []) {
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
  const excludedTreeIndices = []
  for (let i = 0; i < kit.trees.length; i += 2) {
    const a = kit.trees[i] / 10, l = kit.trees[i + 1] / 10
    if (blocked(placer.fx * a + placer.lx * l, placer.fz * a + placer.lz * l, undefined, MARGIN)) excludedTreeIndices.push(i / 2)
  }
  for (const kind of ['lamps', 'signals', 'signalMasts']) {
    const all = props[kind], clear = []
    for (let i = 0; i < all.length; i += 4) {
      if (!blocked(all[i], all[i + 2], all[i + 1], propMargin)) clear.push(...all.slice(i, i + 4))
    }
    props[kind] = clear
  }
  return excludedTreeIndices
}
