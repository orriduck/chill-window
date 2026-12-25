// V1 layout check (docs/landscape/stations/VERIFY.md section 4): scene placements, turned back into the stop's
// straight track-local frame, against the OSM footprints of rings A and B and the ring C tiles.

function area(pts) {
  let a = 0
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[(i + 1) % pts.length]
    a += x0 * y1 - x1 * y0
  }
  return Math.abs(a) / 2
}

function centroid(pts) {
  let a = 0, cx = 0, cy = 0
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[(i + 1) % pts.length]
    const c = x0 * y1 - x1 * y0
    a += c
    cx += (x0 + x1) * c
    cy += (y0 + y1) * c
  }
  if (Math.abs(a) < 1e-9) return pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0])
  return [cx / (3 * a), cy / (3 * a)]
}

function inside(pts, x, y) {
  let c = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]
    const [xj, yj] = pts[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

/** Raster IoU of two polygon sets on a grid sized to the smaller footprint. */
function iou(as, bs) {
  const all = [...as, ...bs].flat()
  const x0 = Math.min(...all.map((p) => p[0])), x1 = Math.max(...all.map((p) => p[0]))
  const y0 = Math.min(...all.map((p) => p[1])), y1 = Math.max(...all.map((p) => p[1]))
  const step = Math.max(0.25, Math.sqrt(((x1 - x0) * (y1 - y0)) / 40000))
  let inter = 0, uni = 0
  for (let x = x0 + step / 2; x < x1; x += step) {
    for (let y = y0 + step / 2; y < y1; y += step) {
      const a = as.some((p) => inside(p, x, y))
      const b = bs.some((p) => inside(p, x, y))
      if (a && b) inter++
      if (a || b) uni++
    }
  }
  return uni ? inter / uni : 0
}

const pct = (arr, q) => {
  if (!arr.length) return null
  const s = [...arr].sort((a, b) => a - b)
  return Math.round(s[Math.min(s.length - 1, Math.floor(s.length * q))] * 100) / 100
}
const r2 = (v) => (v === null || v === undefined ? null : Math.round(v * 100) / 100)

function openRing(r) {
  return r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r.slice(0, -1) : r
}

const ringOf = (row, from) => {
  const ref = []
  for (let i = from; i + 1 < row.length; i += 2) ref.push([row[i], row[i + 1]])
  return ref
}

/** The buildings behind the placement indexes: the rows that `buildKit` (tools/station-refs/lib/kit.mjs) keeps, in its order. Ring B goes on with the houses along the line. */
export function layoutSources(osm, massing, corridor) {
  const a = osm.buildings.filter((b) => b.b !== 'roof' && b.b !== 'no' && (b.local?.[0]?.length ?? 0) >= 4)
  const b = (massing?.rows ?? []).filter((row) => row.length >= 8).map((row) => ({ h: row[0], ref: ringOf(row, 2) }))
  const e = (corridor?.buildings ?? []).filter((row) => row.length >= 7).map((row) => ({ h: row[0], ref: ringOf(row, 1) }))
  return { a, b, e }
}

/** Centroid and height error of placed houses against their source rows, and the drawn share of the footprint area. */
function compareMassing(placed, rows) {
  const cen = [], hrel = []
  let drawn = 0
  for (const { p, row } of placed) {
    const [sx, sy] = centroid(p.local), [rx, ry] = centroid(row.ref)
    cen.push(Math.hypot(sx - rx, sy - ry))
    hrel.push(Math.abs(p.heightM - row.h) / Math.max(1, row.h))
    drawn += area(p.local)
  }
  const mapped = rows.reduce((sum, row) => sum + area(row.ref), 0)
  return {
    osmBuildings: rows.length,
    drawn: placed.length,
    centroidErrorP90M: pct(cen, 0.9),
    centroidErrorMaxM: r2(Math.max(0, ...cen)),
    heightErrorP90Pct: r2((pct(hrel, 0.9) ?? 0) * 100),
    areaRatio: mapped ? r2(drawn / mapped) : null
  }
}

export function compareLayout(osm, massing, exported, corridor = null) {
  const failures = [], sources = layoutSources(osm, massing, corridor)
  const byRing = { A: [], B: [], C: [], D: [] }
  const station = []
  for (const p of exported.placements) {
    if (p.ring === 'A' && p.index < 0) station.push(p)
    else byRing[p.ring].push(p)
  }

  // Ring A: per building IoU, centroid and height error.
  const aIou = [], aCen = [], aH = []
  for (const p of byRing.A) {
    const b = sources.a[p.index]
    const ref = openRing(b.local[0])
    const [sx, sy] = centroid(p.local)
    const [rx, ry] = centroid(ref)
    aCen.push(Math.hypot(sx - rx, sy - ry))
    aIou.push(iou([p.local], [ref]))
    const h = b.h ?? b.hEst
    aH.push(Math.abs(p.heightM - h))
  }
  const ringA = {
    osmBuildings: osm.buildings.length,
    drawn: byRing.A.length,
    medianIoU: pct(aIou, 0.5),
    centroidErrorP90M: pct(aCen, 0.9),
    centroidErrorMaxM: r2(Math.max(0, ...aCen)),
    heightErrorMaxM: r2(Math.max(0, ...aH))
  }
  if (ringA.medianIoU !== null && ringA.medianIoU < 0.7) failures.push(`ring A median IoU ${ringA.medianIoU} < 0.7`)
  if (ringA.centroidErrorP90M !== null && ringA.centroidErrorP90M > 6) failures.push(`ring A centroid error p90 ${ringA.centroidErrorP90M} m > 6 m`)

  // Station building: IoU of the drawn parts against the OSM footprint (the game line runs through it).
  let stationRow = null
  // A station with a model of its own has no kit building here.
  if (osm.station?.building?.local?.[0] && !exported.hasHero) {
    const ref = openRing(osm.station.building.local[0])
    const drawnArea = station.reduce((s, p) => s + area(p.local), 0)
    stationRow = { parts: station.length, iou: station.length ? r2(iou(station.map((p) => p.local), [ref])) : 0, drawnAreaM2: Math.round(drawnArea), osmAreaM2: Math.round(area(ref)) }
    if (stationRow.iou < 0.85) failures.push(`station building IoU ${stationRow.iou} < 0.85 (corridor cut and art pending)`)
  }

  // Ring B: centroid error p90, height, total footprint area ratio. The houses along the line get the same measure.
  const near = sources.b.length
  const ringB = compareMassing(byRing.B.filter((p) => p.index < near).map((p) => ({ p, row: sources.b[p.index] })), sources.b)
  const lineHouses = compareMassing(byRing.B.filter((p) => p.index >= near).map((p) => ({ p, row: sources.e[p.index - near] })), sources.e)
  if (ringB.centroidErrorP90M !== null && ringB.centroidErrorP90M > 12) failures.push(`ring B centroid error p90 ${ringB.centroidErrorP90M} m > 12 m`)
  if (ringB.areaRatio !== null && (ringB.areaRatio < 0.85 || ringB.areaRatio > 1.15)) failures.push(`ring B footprint area ratio ${ringB.areaRatio} outside 0.85–1.15`)

  if (lineHouses.centroidErrorP90M !== null && lineHouses.centroidErrorP90M > 12) failures.push(`houses along the line: centroid error p90 ${lineHouses.centroidErrorP90M} m > 12 m`)

  // Ring C: per seen tile, drawn footprint vs the tile footprint.
  const tiles = osm.rings?.farTiles
  const tileErr = []
  if (tiles) {
    const drawn = new Map()
    for (const p of byRing.C) {
      const [cx, cy] = centroid(p.local)
      const key = `${Math.floor(cx / tiles.tileM)},${Math.floor(cy / tiles.tileM)}`
      drawn.set(key, (drawn.get(key) ?? 0) + area(p.local))
    }
    for (const [i, j, , foot, , , , seen] of tiles.rows) {
      if (!seen) continue
      const got = drawn.get(`${i},${j}`) ?? 0
      tileErr.push(Math.abs(got - foot) / Math.max(1, foot))
    }
  }
  const ringC = { seenTiles: tileErr.length, drawnBlocks: byRing.C.length, footprintErrorMedianPct: r2((pct(tileErr, 0.5) ?? 0) * 100), footprintErrorP90Pct: r2((pct(tileErr, 0.9) ?? 0) * 100) }

  // Ring D: bearing and distance of each drawn box from the stop.
  const dErr = []
  for (const p of byRing.D) {
    const [cx, cy] = centroid(p.local)
    const all = [...(osm.rings?.D?.tall ?? []), ...(osm.rings?.D?.landmarks ?? []), ...(osm.rings?.farLandmarks ?? [])].filter((x) => x.c)
    const ref = all.reduce((best, x) => (Math.hypot(x.c[0] - cx, x.c[1] - cy) < Math.hypot(best.c[0] - cx, best.c[1] - cy) ? x : best), all[0])
    if (!ref) continue
    const bs = Math.atan2(cy, cx), br = Math.atan2(ref.c[1], ref.c[0])
    let d = Math.abs(bs - br) * (180 / Math.PI)
    if (d > 180) d = 360 - d
    dErr.push(d)
  }
  const ringD = { drawn: byRing.D.length, bearingErrorMaxDeg: r2(Math.max(0, ...dErr)), bearingErrorP90Deg: pct(dErr, 0.9) }
  if (ringD.bearingErrorP90Deg !== null && ringD.bearingErrorP90Deg > 1) failures.push(`ring D bearing error p90 ${ringD.bearingErrorP90Deg}° > 1°`)

  return { summary: { ringA, station: stationRow, ringB, lineHouses, ringC, ringD }, failures }
}
