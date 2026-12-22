// Keep the city frame identical for the baked streets, buildings and terrain.
// Called only on freshly parsed offline data. Never modify the source cards.
import { makeFrame } from './geo.mjs'
import { southStation } from './southStation.mjs'
import { Raster } from './raster.mjs'

const colours = {
  'paris-gare-de-lyon': ['ded2b9', 'c7b69c', 'eee5d4', 'bbb6aa'],
  'boston-south': ['a56851', 'bf8062', 'ac9b89', '9caab2'],
  'new-york-penn': ['ac9986', 'b4967d', 'bdb8ae', '83969e'],
  'shanghai-hongqiao': ['dbdcd8', 'a4b3ba', 'bcc2c4', 'cabbaa'],
  'suzhou-north': ['c8ced0', 'c0c3bf', 'a5b6ba', '9aabad'],
  'beijing-south': ['c5b39e', 'ddd4c4', 'b5856f', 'b7bdc0']
}

export const districtIds = Object.keys(colours)

export function alignDistrict(card, mass) {
  const id = card.id
  // Boston's route-table point is in Chinatown. Use the midpoint and tangent of
  // way 27112672 beneath the South Station concourse for every layer, including DEM.
  // At Lyon use the centre of the straight part of platform way 116046787.
  const way = { 'boston-south': 'way/27112672', 'paris-gare-de-lyon': 'way/116046787' }[id]
  if (way) {
    const line = card.rails.find((r) => r.id === way).local
    const [a0, l0] = line.at(-1),
      [a1, l1] = line[0]
    const a = (a1 + a0) / 2,
      l = (l1 + l0) / 2
    const frame = makeFrame(...card.frame.origin, card.frame.travelBearingDeg)
    const theta = Math.atan2(l1 - l0, a1 - a0)
    const b = (frame.travelBearingDeg * Math.PI) / 180
    card.frame.origin = frame.fromEN(a * Math.sin(b) - l * Math.cos(b), a * Math.cos(b) + l * Math.sin(b))
    card.frame.travelBearingDeg -= (theta * 180) / Math.PI
    const shift = ([x, y]) => [
      (x - a) * Math.cos(theta) + (y - l) * Math.sin(theta),
      (y - l) * Math.cos(theta) - (x - a) * Math.sin(theta)
    ]
    if (!mass) return // terrain only
    if (id === 'boston-south') southStation(card, shift)
    for (const p of [...card.buildings, ...card.green, ...card.water])
      p.local = Array.isArray(p.local[0]?.[0]) ? p.local.map((ring) => ring.map(shift)) : p.local.map(shift)
    for (const r of card.roads) r.local = r.local.map(shift)
    card.trees = card.trees.map(shift)
    for (const row of mass.rows)
      for (let i = 2; i < row.length; i += 2) {
        const [x, y] = shift([row[i], row[i + 1]])
        row[i] = Math.round(x)
        row[i + 1] = Math.round(y)
      }
    for (const p of [...(card.rings.D.tall ?? []), ...(card.rings.D.landmarks ?? []), ...(card.rings.farLandmarks ?? [])])
      p.c = shift(p.c)
    // Aggregated tiles and angular visibility sampled from the old origin cannot be translated as footprints.
    delete card.rings.farTiles
    // Directional terrain bins are in compass bearings. Keep the recorded
    // horizon only as a distant approximation from the original observation.
    card.rings.skyline.far = []
    card.rings.skyline.outer = []
  }
}

// Sparse approaches keep regional vegetation. Rasterize the real roads
// and water before the pack strips the source polygons. The outer kilometre
// is padding for stationKitTreeKeep's fade. Rows run along, columns left.
function approachCover(kit) {
  const grid = new Raster(600, 3000, [])
  const points = row => {
    const pts = []
    for (let i = 0; i < row.length; i += 2) pts.push([row[i + 1] / 10, -row[i] / 10])
    return pts
  }
  for (const water of kit.water) {
    const rings = water.map(points)
    grid.fillRings(rings, 1)
    for (const ring of rings) grid.strokeLine([...ring, ring[0]], 3, 1)
  }
  for (const [, , halfDm, ...row] of kit.roads) {
    // Reserve an extra cell on each side for rounding and tree crowns.
    grid.strokeLine(points(row), 2 * (halfDm / 10 / grid.mpp + 1), 2)
  }
  grid.maskOutsideCircle(2000, 0)
  let rle = ''
  for (let i = 0; i < grid.px.length;) {
    const start = i++
    while (grid.px[i] === grid.px[start]) i++
    rle += '.wx'[grid.px[start]] + (i - start)
  }
  return { n: grid.size, cellM: grid.mpp, rle }
}

export function buildDistrict(card, mass, buildKit) {
  const id = card.id
  if (!mass) throw new Error('Missing district massing for ' + id)
  alignDistrict(card, mass)
  // Keep the playable route and its platform anchors. No metro,
  // roof, underground station or untraced parallel rail is extruded as a building.
  const hall = ['beijing-south', 'shanghai-hongqiao'].includes(id)
    ? card.buildings.find((p) => p.b === 'train_station').local[0]
    : null
  const suzhou = id === 'suzhou-north' ? card.station.building : null
  const island = suzhou && card.station.platforms.find(p => p.id === 'way/476958170')
  card.station = {}
  // Hongqiao's western platform tracks and their approach ways only.
  // Preserve uncut ways for the kit track graph, never replace the running spline.
  let departure
  if (id === 'shanghai-hongqiao') {
    const west = new Set([
      352028981, 352028984, 352028985, 352028988, 352028990, 352028994, 352028997, 352028998,
      352028999, 352029005, 352029014, 352029015, 352029017, 352029018, 352029019, 352029025,
      352029026, 364715553, 387828111, 1093497428, 1093497456
    ])
    card.rails = card.rails.filter(r => west.has(Number(r.id.split('/')[1])))
    // Assemble one raised crossing. Remove only these same three bridge rows
    // from the generic road bake so no second carriageway crosses the platforms.
    const parts = [[-112.7, 144.4], [-154, -216.5], [-649.2, -214.3]].map(([a, l]) =>
      card.roads.find(r => r.cls === 'trunk' && r.bridge === 'viaduct' && r.local[0][0] === a && r.local[0][1] === l)
    )
    if (parts.some(p => !p)) throw new Error('Check the Hongqiao departure crossing against the station card')
    const [westRamp, span, eastRamp] = parts.map(p => p.local.toReversed())
    departure = [...westRamp, ...span.slice(1), ...eastRamp.slice(1)]
    card.roads = card.roads.filter(r => !parts.includes(r))
  } else if (suzhou) {
    // Only the opposite island fits outside the unchanged four-track game yard.
    card.rails = card.rails.filter(r => ['way/387798331', 'way/508376810'].includes(r.id))
  } else card.rails = [] // Boston's 13 tracks are all in the surveyed terminal.
  card.buildings = card.buildings.filter(
    (p) => !['train_station', 'roof', 'no', 'construction'].includes(p.b) && p.local?.[0]?.length >= 4
  )
  for (const p of card.buildings) {
    const metres = typeof p.h === 'string' && p.h.endsWith("'") ? parseFloat(p.h) * 0.3048 : p.hEst
    p.h = metres
  }
  // Keep a full first row, then favour the tall shapes visible above it.
  mass.rows = mass.rows.filter(([h, , x, y]) => Math.hypot(x, y) < 850 || h >= 25 || Math.abs(y) < 210)
  const kit = buildKit(card, mass)
  kit.pal = colours[id].flatMap((c) => [parseInt(c, 16), 250])
  kit.districtWays = Object.fromEntries(
    card.buildings
      .map((p, i) => [p.id, i])
      .filter(([key]) =>
        ['way/115948339', 'way/29614632', 'way/265258287', 'way/523612452', 'way/392964430', 'way/520617018'].includes(key)
      )
  )
  if (suzhou) {
    if (suzhou.id !== 'way/476958172') throw new Error('Review Suzhou North terminal outline')
    kit.lc ??= approachCover(kit)
    kit.suzhouOutline = { hall: suzhou.local[0], island: island.local[0] }
  }
  if (hall) kit.districtHall = hall
  if (departure) kit.districtDeparture = departure
  // These two plinths carry separate upper volumes in districtDetails.mjs.
  // The recorded total height remains the top of the assembled silhouette.
  for (const [way, index] of Object.entries(kit.districtWays)) {
    const row = kit.a[index]
    if (way === 'way/115948339') {
      row[0] = 435
      row[2] = 0xd3c2a4
    }
    if (way === 'way/265258287') {
      row[0] = 628
      row[2] = 0xb6a58b
    }
    if (way === 'way/29614632') {
      row[2] = 0x768e98
      row[3] = 6
    }
    if (way === 'way/392964430') {
      row[2] = 0x8b9fa8
      row[3] = 6
    }
    if (way === 'way/523612452') {
      row[0] = 400
      row[2] = 0xbeada1
    }
  }
  return id === 'new-york-penn' ? splitPennLevels(kit) : kit
}

// Manhattan West, in the Penn card's (along, left) frame. Only the street
// level owns these footprints. Otherwise the live B mesh grows through A.
function splitPennLevels(kit) {
  const upper = { buildings: [], trees: [] }
  const inBlock = (a, l) => a >= -600 && a <= -435 && l >= -67 && l <= 80
  for (const ring of ['a', 'b', 'bf']) {
    const near = ring === 'a'
    kit[ring] = kit[ring].filter(row => {
      const pts = row.slice(near ? 5 : 1).map(x => near ? x : x * 10)
      if (!pts.every((a, i) => i % 2 || inBlock(a / 10, pts[i + 1] / 10))) return true
      if (near) upper.buildings.push(row)
      if (ring === 'b') upper.buildings.push([row[0], 0, -1, 0, 2, ...pts])
      return false
    })
  }
  // Preserve the map coordinates of the plaza trees as paired decimetres.
  const trees = []
  for (let i = 0; i < kit.trees.length; i += 2) {
    const a = kit.trees[i], l = kit.trees[i + 1]
    if (inBlock(a / 10, l / 10)) upper.trees.push([a, l])
    else trees.push(a, l)
  }
  kit.trees = trees
  upper.ninth = kit.roads.find(r => r[3] === -4293 && r[4] === 844 && r[5] === -4312 && r[6] === -727)
  if (!upper.ninth || upper.buildings.length !== 7) throw new Error('Review Manhattan West against the refreshed Penn card')
  kit.roads = kit.roads.filter(r => r !== upper.ninth)
  kit.districtDeck = upper
  return kit
}
