import { Vector3 } from 'three/webgpu'
import { SOUTH_S, bostonPosition } from '../BostonDeparture'
import { BOSTON_SURVEY_CAR_COUNT, TERMINUS_CAR_PITCH_M as CARRIAGE_PITCH_M } from '../../terminus'
import osm from './common.json'

export type Leg = 'worcester' | 'north'
export const pitch = CARRIAGE_PITCH_M,
  count = BOSTON_SURVEY_CAR_COUNT
export const nose = 9.84,
  westReach = (count - 2) * pitch + nose,
  eastReach = pitch + nose
export const split = 1228.343 - 34
const common = (d: number) => bostonPosition(SOUTH_S - d, new Vector3())
const rad = Math.PI / 180,
  az = 20.321733 * rad,
  lat0 = 42.3502374973
const seam = common(split)
function project([, lat, lon]: number[]) {
  const n = (lat - lat0) * rad * 6371008.8,
    e = (lon + 71.0559364384) * rad * 6371008.8 * Math.cos(lat0 * rad)
  // The same temporary Y as #488 after its survey ends, never a height observation.
  return new Vector3(n * Math.sin(az) - e * Math.cos(az), seam.y, n * Math.cos(az) + e * Math.sin(az))
}
function chain(rows: number[][], start: number, origin = project(rows[0])) {
  let s = start
  return rows.map((row, i) => {
    if (i) {
      const [, y, x] = row,
        [, lat, lon] = rows[i - 1]
      s += 111195 * Math.hypot(y - lat, (x - lon) * Math.cos(((lat + y) * rad) / 2))
    }
    return { id: row[0], s, p: i ? project(row) : origin }
  })
}
export const west = chain(osm.west.points, split, seam)
export const mark = (id: number) => west.find((k) => k.id === id)!.s
/** The surveyed approach of Boston South, which both departures share. */
export const commonTrack = common
