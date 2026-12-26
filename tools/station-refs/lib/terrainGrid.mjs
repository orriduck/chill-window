// Runtime terrain grid for a kit station: real ground heights in the track-local frame, written to
// public/stations/<id>.terrain.json and applied by the scene beyond the flat city radius.
// Format (v1): { v, id, cellM, n, h } where h is base64 little-endian Int16 decimetres relative to the ground at
// the stop, row-major with i along (rows) and j left (columns), cell (i, j) centred at
// along = (i - (n - 1) / 2) * cellM, left = (j - (n - 1) / 2) * cellM.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeFrame } from './geo.mjs'
import { alignDistrict } from './districts.mjs'
import { TERRAIN_SOURCE, loadGround } from './terrain.mjs'

export const TERRAIN_GRID_CELL_M = 150
export const TERRAIN_GRID_RADIUS_M = 9_000
export const DEFAULT_VOID_THRESHOLD_M = 60

/**
 * Deterministic, conservative single-pixel negative void/pit filter for an `n × n` Int16 decimetre DEM grid.
 * Flags only interior cells (with all 8 neighbors present) that drop strictly more than `thresholdM` below
 * EVERY one of their 8 neighbors, replacing each flagged cell with the 8-neighbor median computed from an
 * immutable snapshot. Real peaks, escarpments, narrow river canyons, and grid-edge slopes are never modified.
 */
export function filterDemVoids(h, n, { thresholdM = DEFAULT_VOID_THRESHOLD_M } = {}) {
  if (!(h instanceof Int16Array) || h.length !== n * n) {
    throw new Error(`Expected Int16Array of length ${n * n}`)
  }
  const thresholdDm = Math.round(thresholdM * 10)
  const src = new Int16Array(h)
  const nb = new Int32Array(8)
  const fixed = []
  for (let i = 1; i < n - 1; i++) {
    const row = i * n
    for (let j = 1; j < n - 1; j++) {
      const idx = row + j
      const val = src[idx]
      let p = 0
      let minNb = 32767
      for (let di = -1; di <= 1; di++) {
        const nr = (i + di) * n
        for (let dj = -1; dj <= 1; dj++) {
          if (di === 0 && dj === 0) continue
          const nv = src[nr + j + dj]
          nb[p++] = nv
          if (nv < minNb) minNb = nv
        }
      }
      if (minNb - val <= thresholdDm) continue
      nb.sort()
      const medianDm = Math.round((nb[3] + nb[4]) / 2)
      h[idx] = medianDm
      fixed.push({ i, j, oldDm: val, newDm: medianDm, minNeighborDm: minNb, medianDm })
    }
  }
  return { count: fixed.length, fixed }
}

export async function writeTerrainGrid(id, osmDir, outDir) {
  const osm = JSON.parse(readFileSync(join(osmDir, `${id}.json`), 'utf8'))
  alignDistrict(osm)
  const [lat0, lon0] = osm.frame.origin
  // Ordinary kit refreshes must not silently replace a source-specific disk with Terrarium.
  const source = { 'zurich-hb': 'swissalti3d', 'innsbruck-hbf': 'tirol', 'paris-gare-de-lyon': 'ign-mnt', 'new-york-penn': '3dep', 'poughkeepsie': '3dep', 'albany-rensselaer': '3dep', 'syracuse': '3dep', 'rochester': '3dep', 'buffalo-depew': '3dep', 'erie': '3dep', 'cleveland': '3dep', 'toledo': '3dep', 'boston-south': 'massgis', 'suzhou-north': 'gedtm30', 'shanghai-hongqiao': 'gedtm30', 'beijing-south': 'gedtm30' }[id]
  if (source) {
    const grid = JSON.parse(readFileSync(join(outDir, id + '.terrain.json'), 'utf8'))
    const args = id === 'boston-south' ? ' bake' : source === 'gedtm30' ? ` --station ${id}` : ''
    const rebuild = `Run uv run tools/station-refs/${source}/bake.py${args}`
    if ((id === 'shanghai-hongqiao' || id === 'beijing-south') && (grid.id !== id || grid.n !== 155 || grid.cellM !== 150 ||
        !grid.source?.includes('GEDTM30 v1.2') || !grid.waterSource?.startsWith('JRC Global Surface Water v1.4'))) {
      throw new Error(`${id} terrain or water source changed. ${rebuild}`)
    }
    if (id === 'boston-south' && (grid.n !== 309 || grid.cellM !== 75 || !grid.harbour?.indices?.length || !grid.source?.startsWith('MassGIS '))) {
      throw new Error('Boston terrain or harbour missing. Run uv run tools/station-refs/massgis/bake.py bake')
    }
    if (grid.origin?.[0] !== lat0 || grid.origin?.[1] !== lon0 || grid.travelBearingDeg !== osm.frame.travelBearingDeg) {
      throw new Error(`${id} DEM frame changed. ${rebuild}`)
    }
    return { id, n: grid.n, cellM: grid.cellM, source: grid.source }
  }
  const frame = makeFrame(lat0, lon0, osm.frame.travelBearingDeg)
  const { ground, error } = await loadGround(lat0, lon0, TERRAIN_GRID_RADIUS_M * 1.5)
  if (!ground) return { id, error }
  const n = Math.round((TERRAIN_GRID_RADIUS_M * 2) / TERRAIN_GRID_CELL_M) + 1
  const b = (osm.frame.travelBearingDeg * Math.PI) / 180
  const fe = Math.sin(b)
  const fn = Math.cos(b)
  const at = (along, left) => {
    const e = along * fe - left * fn
    const no = along * fn + left * fe
    return ground(...frame.fromEN(e, no))
  }
  const base = at(0, 0)
  const h = new Int16Array(n * n)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const rel = at((i - (n - 1) / 2) * TERRAIN_GRID_CELL_M, (j - (n - 1) / 2) * TERRAIN_GRID_CELL_M) - base
      h[i * n + j] = Math.max(-32768, Math.min(32767, Math.round(rel * 10)))
    }
  }
  const voids = filterDemVoids(h, n)
  let lo = Infinity
  let hi = -Infinity
  for (let idx = 0; idx < h.length; idx++) {
    const rel = h[idx] / 10
    if (rel < lo) lo = rel
    if (rel > hi) hi = rel
  }
  const out = {
    v: 1,
    id,
    source: TERRAIN_SOURCE.name,
    attribution: TERRAIN_SOURCE.attribution,
    baseM: Math.round(base * 10) / 10,
    cellM: TERRAIN_GRID_CELL_M,
    n,
    h: Buffer.from(h.buffer).toString('base64')
  }
  writeFileSync(join(outDir, `${id}.terrain.json`), JSON.stringify(out))
  return { id, n, cellM: TERRAIN_GRID_CELL_M, minM: Math.round(lo), maxM: Math.round(hi), voidsFixed: voids.count }
}
