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
 * `metres` turns the size of a row into what a rider sees of it. `most` limits severity only where specified.
 * `review` explains a likely false positive; `places` asks for review when too few points support a row.
 * Neither review rule lowers the measured severity. `side`: nobody sees it from the seat.
 */
export const FAULTS = [
  { id: 'Thing in the train', kinds: ['thing-in-train'], stop: 'builder', by: 'legCrossings.ts, walls along the tracks', from: '#599 #601', always: 'P0' },
  { id: 'Land over a rail', kinds: ['land-over-rail'], stop: 'gate', by: 'inspector', from: '#596', always: 'P0' },
  { id: 'Support in a street', kinds: ['support-in-street'], stop: 'gate', by: 'inspector', from: '#663 #667', metres: (f) => f.size },
  { id: 'Wall in place of a pier, or a support past its deck', kinds: ['support-too-big'], stop: 'gate', by: 'inspector', from: '#663', metres: (f) => f.size, most: 'P1' },
  { id: 'Streets in one another, a deck without room', kinds: ['streets-collide'], stop: 'gate', by: 'inspector; the builder lays a street of a crossing once (giveWayToCrossings)', from: '#598 #663 #667', metres: (f) => f.size, places: 3 },
  { id: 'Carriageways on each other, or a step in the median', kinds: ['carriageways-overlap', 'median-step'], stop: 'gate', by: 'inspector', from: '#585 #663', metres: (f) => f.size },
  { id: 'Motorway like a roller coaster', kinds: ['highway-uneven'], stop: 'gate', by: 'inspector', from: '#640 #663 #667', metres: (f) => f.size * 0.0625, places: 2 },
  { id: 'Motorway or street that breaks off', kinds: ['street-gap'], stop: 'gate', by: 'inspector', from: '#595 #598 #663', metres: capped(40, 0.25) },
  { id: 'Street that ends at the line', kinds: ['street-ends-at-line', 'street-cut-by-line'], stop: 'gate', by: 'inspector', from: '#596', metres: capped(12, 0.25), review: 'Check whether the mapped street really ends at the line.' },
  { id: 'Street in the air', kinds: ['street-in-air'], stop: 'gate', by: 'inspector', from: '#637 #638', metres: (f) => f.size },
  { id: 'Bridge end in the air', kinds: ['bridge-end-in-air'], stop: 'gate', by: 'inspector', from: '#637', metres: (f) => f.size, review: 'Check for a turning ramp the inspector cannot see.' },
  { id: 'Street that tips over or climbs a cliff', kinds: ['street-too-steep'], stop: 'gate', by: 'inspector; the builder levels the places where streets meet (jointY), a cliff of the land stays', from: '#612 #640', metres: capped(10) },
  { id: 'Street in the water', kinds: ['street-in-water'], stop: 'gate', by: 'inspector', from: '#571 #612', metres: area(0.25) },
  { id: 'Land over a street', kinds: ['street-under-land'], stop: 'gate', by: 'inspector', from: '#638', metres: (f) => (f.deep < 0.2 ? 0 : area(0.25)(f)) },
  { id: 'Bridge of the line on solid land', kinds: ['bridge-as-bank'], stop: 'gate', by: 'inspector', from: '#595 #668', metres: capped(60, 0.05), most: 'P1', side: true },
  { id: 'Cliff in the land', kinds: ['land-step'], stop: 'gate', by: 'inspector', from: '#497 #631', metres: capped(30) },
  { id: 'Cliff where two stretches meet', kinds: ['land-seam'], stop: 'gate', by: 'inspector', from: '#497', metres: capped(30), review: 'Check visibility and the seam against a second source.' },
  { id: 'House in the air or in the water', kinds: ['house-in-air', 'house-in-water'], stop: 'gate', by: 'inspector', from: '#523 #614', metres: capped(10) },
  { id: 'House in a street', kinds: ['house-on-street'], stop: 'gate', by: 'inspector; legtowns.py moves it first', from: '#614 #642', metres: capped(3), most: 'P1' },
  { id: 'House in a slope', kinds: ['house-in-land'], stop: 'gate', by: 'inspector', from: '#596', metres: capped(3), review: 'Check the building foundation and local ground.' },
  { id: 'Wrong way on top, or a way that stops at a crossing', kinds: ['level-order', 'level-broken', 'level-not-drawn'], stop: 'gate', by: '`npm run scene -- layers`, runLeg.mjs --levels', from: '#916', metres: capped(8), most: 'P1' },
  { id: 'Bridge that lies on the way under it', kinds: ['level-flat'], stop: 'gate', by: '`npm run scene -- layers`, runLeg.mjs --levels', from: '#916', metres: capped(8), most: 'P1' },
  { id: 'Bridge at a wrong height', kinds: ['level-height'], stop: 'gate', by: '`npm run scene -- layers`, runLeg.mjs --levels', from: '#916', metres: capped(8), most: 'P1' },
  { id: 'Ground of a wrong type', kinds: ['ground-blank', 'ground-grass-on-road', 'ground-paving-on-green', 'ground-wrong'], stop: 'gate', by: '`npm run scene -- layers`, runLeg.mjs --levels', from: '#916', metres: area(0.1), most: 'P2' },
  { id: 'Settings of an older line', check: 'Pre-bake config', stop: 'gate', by: 'verifyPass1.mjs', from: '#632 #634', always: 'P1' },
  { id: 'Model without its material', check: 'Hero GLB materials', stop: 'gate', by: 'verifyPass1.mjs', from: '#639 #667 #669', always: 'P0' },
  { id: 'City turned round its station', check: 'Station bearings', stop: 'gate', by: 'verifyPass1.mjs', from: '#649', always: 'P0' },
  { id: 'Mountain in the city over a tunnel', check: 'Urban tunnel cover', stop: 'gate', by: 'verifyPass1.mjs', from: '#649', always: 'P0' },
  { id: 'Hole or spike in the height data', check: 'Terrain voids/grade', stop: 'gate', by: 'verifyPass1.mjs', from: '#631', always: 'P0' },
  { id: 'Missing landmark model', check: 'Windowed suspects', stop: 'gate', by: 'verifyPass1.mjs', from: '#667', always: 'P1' },
  { id: 'Line data in the first download', check: 'Lazy line imports', stop: 'gate', by: 'verifyPass1.mjs', from: '#605', always: 'P1' },
  { id: 'Rail at an invented height', check: 'Rail heights', stop: 'gate', by: 'check-heights.mjs', from: '#590', always: 'P0' },
  { id: 'Wall or fence through a road', check: 'Wall through a road', stop: 'gate', by: 'portland/checkWest.mjs', from: '#885', always: 'P0' },
  { id: 'Ramp or deck that ends in the grass', check: 'Ramp without a street', stop: 'gate', by: 'portland/checkWest.mjs', from: '#885', always: 'P0' },
  { id: 'Street that ends before the map does', check: 'Street ends too early', stop: 'gate', by: 'portland/checkWest.mjs', from: '#885', always: 'P0' },
  { id: 'Road that stops behind its tunnel mouth', check: 'Road stops in a tunnel', stop: 'gate', by: 'portland/checkWest.mjs', from: '#885', always: 'P0' },
  { id: 'Street in the cut of a motorway', check: 'Street or house in the cut', stop: 'gate', by: 'portland/checkWest.mjs', from: '#885', always: 'P0' },
  { id: 'Side, level or thing that the map data does not have', stop: 'text', by: 'round 5: a second source', from: '#574 #666 #668' },
  { id: 'House in a house', stop: 'text', by: 'by eye', from: '#667' },
  { id: 'Colour, material, light, paint, trees, masts and models', stop: 'text', by: 'by eye, at noon and at low sun', from: '#639 #668' }
]

const BY_KIND = new Map(FAULTS.flatMap((c) => (c.kinds ?? []).map((k) => [k, c])))
const BY_CHECK = new Map(FAULTS.filter((c) => c.check).map((c) => [c.check, c]))

export const levelOfCheck = (check) => BY_CHECK.get(check)?.always ?? 'P1'

/** The level of a row of the inspector, and how large a rider sees it. */
export function gradeRow(row) {
  const c = BY_KIND.get(row.kind)
  if (!c) throw new Error(`No fault class for ${row.kind}: add it to tools/station-refs/lib/faults.mjs`)
  if (c.always) return { ...row, level: c.always, deg: null, status: 'detected' }
  const degrees = (m, far) => (Math.atan(m / Math.hypot(row.right, far)) * 180) / Math.PI
  const deg = !row.seen ? 0 : degrees(c.metres(row), row.seen === 'seat' && !c.side ? SEAT_M : OUTSIDE_M)
  const level = deg >= P0_DEG ? 'P0' : deg >= P1_DEG ? 'P1' : 'P2'
  const reviewReason = c.review ?? (c.places > row.count ? `Only ${row.count} sample(s); review this place before signoff.` : null)
  return { ...row, deg: Number(deg.toFixed(1)), level: c.most && c.most > level ? c.most : level, status: reviewReason ? 'needs-review' : 'detected', reviewReason }
}

const GROUND_KINDS = { blank: 'ground-blank', 'grass on road': 'ground-grass-on-road', 'paving on green land': 'ground-paving-on-green' }
/** The rows of a `layers.json` (`npm run scene -- layers`): each wrong level and each wrong piece of ground. */
export function layerRows({ levels, pieces }) {
  const row = (r) => ({ km: r.km, right: Math.round(-r.left), lat: r.lat, lon: r.lon, seen: 'outside', count: 1 })
  return [
    ...levels.filter((r) => r.state === 'wrong').map((r) => ({ ...row(r), kind: `level-${r.fault.replace(' ', '-')}`, size: Number(Math.abs((r.realM ?? 6) - (r.gameM ?? 0)).toFixed(1)), what: `${r.upper} over ${r.lower}: ${r.why}` })),
    ...pieces.map((r) => ({ ...row(r), kind: GROUND_KINDS[r.fault] ?? 'ground-wrong', size: Math.round(r.areaM2), what: `${Math.round(r.areaM2)} m2: ${r.fault}` }))
  ].map(gradeRow)
}

/** Match each place once, then compare severity AND the original size (before angular caps). */
export function compareFaults(rows, old) {
  const candidates = []
  rows.forEach((r, i) => old.forEach((o, j) => {
    if (r.kind === o.kind && Math.abs(r.km - o.km) < 0.06 && Math.abs(r.right - o.right) < 60) {
      candidates.push({ i, j, distance: Math.hypot((r.km - o.km) * 1000, r.right - o.right) })
    }
  }))
  candidates.sort((a, b) => a.distance - b.distance || a.i - b.i || a.j - b.j)
  const matchedRows = new Set(), matchedOld = new Set(), worsened = []
  for (const { i, j } of candidates) {
    if (matchedRows.has(i) || matchedOld.has(j)) continue
    matchedRows.add(i)
    matchedOld.add(j)
    const before = old[j], after = rows[i], reasons = []
    if (after.level < before.level) reasons.push('severity')
    if (Math.abs(after.size) > Math.abs(before.size)) reasons.push('size')
    if (reasons.length) worsened.push({ before, after, reasons })
  }
  const added = rows.filter((_, i) => !matchedRows.has(i))
  // Keep fresh as the regression set, including changed places, for existing consumers.
  return { added, fresh: [...added, ...worsened.map((w) => w.after)], gone: old.filter((_, j) => !matchedOld.has(j)), worsened }
}

/** A baseline never waives current P0/P1, including unresolved review rows. */
export function blocksFinder({ failed = [], rows = [], diff = null } = {}) {
  return [...failed, ...rows].some((f) => f.level !== 'P2') || (diff?.worsened.length ?? 0) > 0
}
