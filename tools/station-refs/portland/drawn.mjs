/** What the game draws already beside the lines out of Boston, from a folder of `npm run scene layers` (sideRails.mjs, cityLots.mjs). */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { kindOf } from '../../scene/layers.mjs'
import { openPlace, openScene } from '../../scene/place.mjs'

const LAT0 = 42.3502374973, LON0 = -71.0559364384, AZ = (20.321733 * Math.PI) / 180, M_PER_DEG = (6_371_008.8 * Math.PI) / 180
const COS0 = Math.cos((LAT0 * Math.PI) / 180), CELL_M = 1.5
/** The frame of the survey: x west and z along the line at Boston South. */
export const toSurvey = ([lon, lat]) => { const e = (lon - LON0) * M_PER_DEG * COS0, n = (lat - LAT0) * M_PER_DEG; return [n * Math.sin(AZ) - e * Math.cos(AZ), n * Math.cos(AZ) + e * Math.sin(AZ)] }
export const fromSurvey = ([x, z]) => { const e = -x * Math.cos(AZ) + z * Math.sin(AZ), n = x * Math.sin(AZ) + z * Math.cos(AZ); return { lon: LON0 + e / (M_PER_DEG * COS0), lat: LAT0 + n / M_PER_DEG } }

/** The first ten minutes on both legs: scene, first and last square. */
export const LEGS = { west: ['boston-south-allston', 0.3, 5.1], north: ['boston-south-portland-me', 6.1, 12.1] }
export const LEAD_M = 8_000, HALF_M = 300, SQUARE_KM = 0.6

/** The squares of a leg, each with its place and `drawn(point of the survey, kind, metres round it)`: null where the folder has no picture. */
export async function openSquares(leg, dir) {
  const [name, from, to] = LEGS[leg], scene = await openScene(name), squares = []
  for (let km = from; km <= to + 1e-9; km += SQUARE_KM) {
    const place = await openPlace(scene, Number(km.toFixed(3)), 0, HALF_M), path = join(dir, leg, `layers-${km.toFixed(3)}-surfaces.json.gz`), seen = existsSync(path) ? JSON.parse(gunzipSync(readFileSync(path))) : null, cells = new Map()
    if (seen) { const kinds = seen.surfaces.map(kindOf); for (let i = 0; i < seen.hits.length; i += 3) { const k = kinds[seen.hits[i + 2]], set = cells.get(k) ?? new Set(); cells.set(k, set.add(seen.hits[i])) } }
    const stacks = new Map()
    if (seen) { const kinds = seen.surfaces.map(kindOf); for (let i = 0; i < seen.hits.length; i += 3) stacks.set(seen.hits[i], [...stacks.get(seen.hits[i]) ?? [], [seen.hits[i + 1] / 100 - seen.railY, kinds[seen.hits[i + 2]]]]) }
    squares.push({ km, place, scene, d: LEAD_M - scene.leg.at(place.s).past,
      /** What the game draws at a place, one above the other: `[metres over the rail, kind]`. Null outside the square. */
      stack(q) {
        if (!seen) return null
        const half = (seen.side * CELL_M) / 2, [a, l] = place.plan.toPicture(place.toPlan(fromSurvey(q)))
        return Math.max(Math.abs(a), Math.abs(l)) >= half ? null : stacks.get(Math.floor((half - a) / CELL_M) * seen.side + Math.floor((half - l) / CELL_M)) ?? []
      },
      drawn(q, kind, aroundM = 0) {
      if (!seen) return null
      const half = (seen.side * CELL_M) / 2, [a, l] = place.plan.toPicture(place.toPlan(fromSurvey(q))), set = cells.get(kind)
      if (Math.max(Math.abs(a), Math.abs(l)) > half) return null
      const steps = aroundM ? [-1, 0, 1] : [0]
      return steps.some((i) => steps.some((j) => set?.has(Math.floor((half - a + j * aroundM) / CELL_M) * seen.side + Math.floor((half - l + i * aroundM) / CELL_M))))
    } })
  }
  return squares
}
