/**
 * The one list of what goes wrong on a line, how bad it is, and what stops it. `node tools/station-refs/runLeg.mjs --faults` prints it as a table.
 * A new fault that a person finds gets a row here first, then a rule in the builder or a check. Text alone (`text`) is the last choice.
 */
export const LEVELS = {
  P0: 'It stops the ride or fills the picture: something in the train or over a rail, a hole in the land, or a broken thing as large as a fist at arm\'s length. Never merge.',
  P1: 'A rider sees that it is wrong, from the seat or from the camera outside, without a search. Fix it before the line opens.',
  P2: 'Small, far away, or behind a hill. A later pass may fix it.'
}

/** From here on a rider sees a fault as this large, in degrees. A fist at arm's length is 10 degrees, the full moon half a degree. */
const P0_DEG = 10
const P1_DEG = 1.5
/** The seat is this far from the nearest thing beside the line, and the camera outside this far over it. */
const SEAT_M = 8
const OUTSIDE_M = 30

const capped = (most, share = 1) => (f) => Math.min(most, f.size) * share
const area = (share) => (f) => Math.sqrt(f.size) * share

/**
 * Each fault class: the kinds of the inspector or the check that finds it, who stops it, and the PRs where it came up.
 * `stop`: `builder` cannot draw it any more, `gate` finds it, `text` is only written down.
 * `metres` turns the size of a row into what a rider sees of it. `most` is the worst level that the rule may give: a weak rule gives no P0.
 */
export const FAULTS = [
  { id: 'Thing in the train', kinds: ['thing-in-train'], stop: 'builder', by: 'legCrossings.ts, walls along the tracks', from: '#599 #601', always: 'P0' },
  { id: 'Land over a rail', kinds: ['land-over-rail'], stop: 'gate', by: 'inspector', from: '#596', always: 'P0' },
  { id: 'Support in a street, or a wall in place of a pier', kinds: ['support-in-street', 'support-too-big'], stop: 'gate', by: 'inspector', from: '#663 #667', metres: (f) => f.size },
  { id: 'Streets in one another, a deck without room', kinds: ['streets-collide'], stop: 'gate', by: 'inspector', from: '#598 #663 #667', metres: (f) => f.size },
  { id: 'Carriageways on each other, or a step in the median', kinds: ['carriageways-overlap', 'median-step'], stop: 'gate', by: 'inspector', from: '#585 #663', metres: (f) => f.size },
  { id: 'Motorway like a roller coaster', kinds: ['highway-uneven'], stop: 'gate', by: 'inspector', from: '#640 #663 #667', metres: (f) => f.size * 0.125 },
  { id: 'Motorway or street that breaks off', kinds: ['street-gap', 'street-cut-by-line'], stop: 'gate', by: 'inspector', from: '#595 #598 #663', metres: capped(40, 0.25) },
  { id: 'Street that ends at the line', kinds: ['street-ends-at-line'], stop: 'gate', by: 'inspector; most of them are real', from: '#596', metres: capped(12, 0.25), most: 'P2' },
  { id: 'Street in the air, or a bridge end in the air', kinds: ['street-in-air', 'bridge-end-in-air'], stop: 'gate', by: 'inspector', from: '#637 #638', metres: (f) => f.size },
  { id: 'Street that tips over or climbs a cliff', kinds: ['street-too-steep'], stop: 'gate', by: 'inspector', from: '#612 #640', metres: capped(10) },
  { id: 'Street under the land or in the water', kinds: ['street-under-land', 'street-in-water'], stop: 'gate', by: 'inspector', from: '#571 #612 #638', metres: area(0.25) },
  { id: 'Bridge of the line on solid land', kinds: ['bridge-as-bank'], stop: 'gate', by: 'inspector', from: '#595 #668', metres: capped(60, 0.1), most: 'P1' },
  { id: 'Cliff in the land', kinds: ['land-step', 'land-seam'], stop: 'gate', by: 'inspector', from: '#497 #631', metres: capped(30) },
  { id: 'House in the air or in the water', kinds: ['house-in-air', 'house-in-water'], stop: 'gate', by: 'inspector', from: '#523 #614', metres: capped(10) },
  { id: 'House in a street', kinds: ['house-on-street'], stop: 'gate', by: 'inspector; legtowns.py moves it first', from: '#614 #642', metres: capped(3), most: 'P1' },
  { id: 'House in a slope', kinds: ['house-in-land'], stop: 'gate', by: 'inspector', from: '#596', metres: capped(3), most: 'P1' },
  { id: 'Settings of an older line', check: 'Pre-bake config', stop: 'gate', by: 'verifyPass1.mjs', from: '#632 #634', always: 'P1' },
  { id: 'Model without its material', check: 'Hero GLB materials', stop: 'gate', by: 'verifyPass1.mjs', from: '#639 #667 #669', always: 'P0' },
  { id: 'City turned round its station', check: 'Station bearings', stop: 'gate', by: 'verifyPass1.mjs', from: '#649', always: 'P0' },
  { id: 'Mountain in the city over a tunnel', check: 'Urban tunnel cover', stop: 'gate', by: 'verifyPass1.mjs', from: '#649', always: 'P0' },
  { id: 'Hole or spike in the height data', check: 'Terrain voids/grade', stop: 'gate', by: 'verifyPass1.mjs', from: '#631', always: 'P0' },
  { id: 'Missing landmark model', check: 'Windowed suspects', stop: 'gate', by: 'verifyPass1.mjs', from: '#667', always: 'P1' },
  { id: 'Line data in the first download', check: 'Lazy line imports', stop: 'gate', by: 'verifyPass1.mjs', from: '#605', always: 'P1' },
  { id: 'Rail at an invented height', check: 'Rail heights', stop: 'gate', by: 'check-heights.mjs', from: '#590', always: 'P0' },
  { id: 'Side, level or thing that the map data does not have', stop: 'text', by: 'round 5: a second source', from: '#574 #666 #668' },
  { id: 'House in a house', stop: 'text', by: 'by eye', from: '#667' },
  { id: 'Colour, material, light, paint, trees, masts and models', stop: 'text', by: 'by eye, at noon and at low sun', from: '#639 #668' }
]

const BY_KIND = new Map(FAULTS.flatMap((c) => (c.kinds ?? []).map((k) => [k, c])))
const BY_CHECK = new Map(FAULTS.filter((c) => c.check).map((c) => [c.check, c]))

export const levelOfCheck = (check) => BY_CHECK.get(check)?.always ?? 'P1'

/** The level of a row of the inspector, and how large a rider sees it. A row without `seen` was measured where nobody looked. */
export function gradeRow(row) {
  const c = BY_KIND.get(row.kind)
  if (!c) throw new Error(`No fault class for ${row.kind}: add it to tools/station-refs/lib/faults.mjs`)
  if (c.always) return { ...row, level: c.always, deg: null }
  const degrees = (m, far) => (Math.atan(m / Math.hypot(row.right, far)) * 180) / Math.PI
  const deg = !row.seen ? 0 : degrees(c.metres(row), row.seen === 'seat' ? SEAT_M : OUTSIDE_M)
  const level = deg >= P0_DEG ? 'P0' : deg >= P1_DEG ? 'P1' : 'P2'
  return { ...row, deg: Number(deg.toFixed(1)), level: c.most && c.most > level ? c.most : level }
}
