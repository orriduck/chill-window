// Runtime terrain grid for a kit station: real ground heights in the track-local frame, written to
// public/stations/<id>.terrain.json and applied by the scene beyond the flat city radius.
// Format (v1): { v, id, cellM, n, h } where h is base64 little-endian Int16 decimetres relative to the ground at
// the stop, row-major with i along (rows) and j left (columns), cell (i, j) centred at
// along = (i - (n - 1) / 2) * cellM, left = (j - (n - 1) / 2) * cellM.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeFrame } from './geo.mjs'
import { TERRAIN_SOURCE, loadGround } from './terrain.mjs'

export const TERRAIN_GRID_CELL_M = 150
export const TERRAIN_GRID_RADIUS_M = 9_000

export async function writeTerrainGrid(id, osmDir, outDir) {
  const osm = JSON.parse(readFileSync(join(osmDir, `${id}.json`), 'utf8'))
  const [lat0, lon0] = osm.frame.origin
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
  let lo = Infinity
  let hi = -Infinity
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const rel = at((i - (n - 1) / 2) * TERRAIN_GRID_CELL_M, (j - (n - 1) / 2) * TERRAIN_GRID_CELL_M) - base
      h[i * n + j] = Math.max(-32768, Math.min(32767, Math.round(rel * 10)))
      lo = Math.min(lo, rel)
      hi = Math.max(hi, rel)
    }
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
  return { id, n, cellM: TERRAIN_GRID_CELL_M, minM: Math.round(lo), maxM: Math.round(hi) }
}
