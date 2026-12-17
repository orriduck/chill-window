// Frame share for the scorers' causes (landscape-acceptance and train-acceptance). An object-ID render
// (`captureClassMaskForTest`, colours in src/core/frameClasses.ts) names the class of every pixel; a cause's share is
// the part of the frame its classes fill, and its rank is share × gap. Fix the highest rank first.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const r3 = (v) => Math.round(v * 1000) / 1000

/** Class ids and their flat sRGB colours, read from the engine source so the two never drift. */
export function readFrameClasses(path = resolve('src/core/frameClasses.ts')) {
  const src = readFileSync(path, 'utf8')
  return [...src.matchAll(/\{ id: '([a-z-]+)', hex: '#([0-9a-f]{6})' \}/g)].map(([, id, hex]) => ({ id, rgb: [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) }))
}

/**
 * Share of each class in an RGBA pixel buffer. A pixel goes to the nearest class colour; a pixel further than
 * `maxDist` (per-channel mean) from every class is an edge blend and is left out of the total.
 */
export function classShares(img, classes, maxDist = 40) {
  const counts = new Map(classes.map((c) => [c.id, 0]))
  let total = 0
  const n = img.w * img.h
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    let best = null
    let bestD = Infinity
    for (const c of classes) {
      const d = (Math.abs(img.data[i] - c.rgb[0]) + Math.abs(img.data[i + 1] - c.rgb[1]) + Math.abs(img.data[i + 2] - c.rgb[2])) / 3
      if (d < bestD) {
        bestD = d
        best = c.id
      }
    }
    if (bestD > maxDist) continue
    counts.set(best, counts.get(best) + 1)
    total++
  }
  return Object.fromEntries([...counts].map(([id, c]) => [id, total ? r3(c / total) : 0]))
}

/** Mean share per class over several shots. */
export function meanShares(list) {
  const out = {}
  for (const s of list) for (const [id, v] of Object.entries(s)) out[id] = (out[id] ?? 0) + v / list.length
  return Object.fromEntries(Object.entries(out).map(([id, v]) => [id, r3(v)]))
}

/**
 * Share and mean sRGB colour of `img` per class of the object-ID render `mask` (same size), for palette work by class.
 * Edge blends (further than `maxDist` from every class colour) are left out.
 */
export function classColours(img, mask, classes, maxDist = 40) {
  const acc = new Map()
  let total = 0
  for (let i = 0; i < mask.data.length; i += 4) {
    let best = null
    let bestD = Infinity
    for (const c of classes) {
      const d = (Math.abs(mask.data[i] - c.rgb[0]) + Math.abs(mask.data[i + 1] - c.rgb[1]) + Math.abs(mask.data[i + 2] - c.rgb[2])) / 3
      if (d < bestD) {
        bestD = d
        best = c.id
      }
    }
    if (bestD > maxDist) continue
    const a = acc.get(best) ?? [0, 0, 0, 0]
    a[0] += img.data[i]
    a[1] += img.data[i + 1]
    a[2] += img.data[i + 2]
    a[3]++
    acc.set(best, a)
    total++
  }
  return Object.fromEntries(
    [...acc].sort((x, y) => y[1][3] - x[1][3]).map(([id, a]) => [id, { share: r3(a[3] / total), rgb: a.slice(0, 3).map((v) => Math.round(v / a[3])) }])
  )
}

export const OUTDOOR = ['far-terrain', 'near-ground', 'track', 'trees', 'buildings', 'roads', 'water', 'station']
export const CABIN = ['cabin-shell', 'seats', 'table-props', 'window-frame']
const WHOLE = 'frame'

/** Keyword → class per profile, first match per clause wins (judge notes and cap causes are plain English). */
const TRAIN_KEYWORDS = [
  [/glass|reflect|frit|pane|tint/i, ['glass']],
  [/gasket|sill|window (frame|surround)|surround|reveal|blind box/i, ['window-frame']],
  [/seat|fabric|cushion|headrest/i, ['seats']],
  [/table|kettle|mug|cup|book|journal|prop|magazine/i, ['table-props']],
  [/wall|ceiling|panel|rack|sign|pictogram|carpet|floor|cabin|lighting|light pool/i, ['cabin-shell']],
  [/bogie|roof|nose|power car|body|livery|underframe|door|coach|tube|car\b|wheel|pantograph/i, ['train-exterior']]
]
const LANDSCAPE_KEYWORDS = [
  [/road|junction|crossing|signal|tram|street|centreline/i, ['roads']],
  [/station building|platform|canopy/i, ['station']],
  [/facade|building|roof|window grid|block|house|tower|wall|box/i, ['buildings']],
  [/tree|vegetation|foliage|forest|diamond|willow/i, ['trees']],
  [/horizon|skyline|band|bearing|open sky|hill|mountain/i, ['far-terrain']],
  [/terrain|ground|field|grass|mud/i, ['near-ground']],
  [/water|river|lake|canal/i, ['water']]
]

/** Classes a cause is about. Roads, performance and stability are fixed by dimension; the rest by keyword. */
export function causeClasses(cause, dimension, profile = 'landscape') {
  if (dimension === 'roads') return ['roads']
  if (dimension === 'performance' || dimension === 'stability') return [WHOLE]
  for (const [re, ids] of profile === 'train' ? TRAIN_KEYWORDS : LANDSCAPE_KEYWORDS) if (re.test(cause)) return ids
  if (/palette|colour/i.test(cause)) return profile === 'train' ? CABIN : OUTDOOR
  return [WHOLE]
}

/** Share of the frame the classes fill (`frame` = the whole frame). */
export function shareOf(ids, shares) {
  if (!shares) return null
  if (ids.includes(WHOLE)) return 1
  return r3(ids.reduce((a, id) => a + (shares[id] ?? 0), 0))
}

/** Train shots taken from outside: whatever their notes name (windows, doors) is the train exterior. */
const EXTERIOR_SHOT = /^(ext-|bogie|roof|passing)/

/**
 * One cause per class the judges' notes name, for judged dimensions below target that have no measured cause.
 * Gap: the largest gap among those dimensions. Mentions: how many note clauses name the class.
 */
export function judgedCauses(notes, dims, target, profile = 'landscape') {
  const open = dims.filter((d) => d.judged !== null && d.judged !== undefined && d.score !== null && d.score < target && !d.caps.some((c) => c.level < target))
  if (!open.length || !notes?.length) return []
  const lost = Math.max(...open.map((d) => target - d.score))
  const groups = new Map()
  for (const note of notes) {
    const [who, ...rest] = note.split(': ')
    const text = rest.join(': ')
    const exterior = profile === 'train' && EXTERIOR_SHOT.test(who.split(' ').pop())
    for (const clause of text.split(/[;,.]\s+|\sand\s|\bbut\b/).map((s) => s.trim()).filter((s) => s.length > 8)) {
      const ids = exterior ? ['train-exterior'] : causeClasses(clause, 'judged', profile)
      if (ids.includes(WHOLE)) continue
      const key = ids.join('+')
      const g = groups.get(key) ?? { ids, clauses: [] }
      g.clauses.push(`${who.split(' ').pop()}: ${clause}`)
      groups.set(key, g)
    }
  }
  return [...groups.values()].map((g) => ({
    dimension: open.map((d) => d.id).join('/'),
    level: target - lost,
    lost,
    size: g.clauses.length,
    classes: g.ids,
    cause: `judges name ${g.ids.join(' + ')} in ${g.clauses.length} note clauses, e.g. "${g.clauses[0]}"`,
    judged: true
  }))
}

/**
 * Add `classes`, `seatShare`, `routeShare` and `rank` (route share × points lost) to each cause and sort by rank.
 * `frameShare` = { seat: {class: share}, route: {class: share} }.
 */
export function rankByFrameShare(causes, frameShare, profile = 'landscape') {
  return causes
    .map((c) => {
      const classes = c.classes ?? causeClasses(c.cause, c.dimension, profile)
      const seatShare = shareOf(classes, frameShare?.seat)
      const routeShare = shareOf(classes, frameShare?.route)
      return { ...c, classes, seatShare, routeShare, rank: routeShare === null ? null : r3(routeShare * c.lost) }
    })
    .sort((a, b) => (b.rank ?? -1) - (a.rank ?? -1) || b.lost - a.lost || b.size - a.size)
}

/** The committed route frame-share file (`npm run score:frame-share`), or null. */
export function readRouteFrameShare(path = resolve('docs/landscape/frame-share/route.json')) {
  try {
    const f = JSON.parse(readFileSync(path, 'utf8'))
    return { seat: f.seat.shares, route: f.route.shares, version: f.version }
  } catch {
    return null
  }
}
