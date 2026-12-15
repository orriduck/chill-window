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

export function compareLayout(osm, massing, exported) {
  const failures = []
  const byRing = { A: [], B: [], C: [], D: [] }
  const station = []
  for (const p of exported.placements) {
    if (p.ring === 'A' && p.index < 0) station.push(p)
    else byRing[p.ring].push(p)
  }

  // Ring A: per building IoU, centroid and height error.
  const aIou = [], aCen = [], aH = []
  for (const p of byRing.A) {
    const b = osm.buildings[p.index]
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
  if (osm.station?.building?.local?.[0]) {
    const ref = openRing(osm.station.building.local[0])
    const drawnArea = station.reduce((s, p) => s + area(p.local), 0)
    stationRow = { parts: station.length, iou: station.length ? r2(iou(station.map((p) => p.local), [ref])) : 0, drawnAreaM2: Math.round(drawnArea), osmAreaM2: Math.round(area(ref)) }
    if (stationRow.iou < 0.85) failures.push(`station building IoU ${stationRow.iou} < 0.85 (corridor cut and art pending)`)
  }

  // Ring B: centroid error p90, height, total footprint area ratio.
  const bCen = [], bHrel = []
  let bArea = 0
  for (const p of byRing.B) {
    const row = massing.rows[p.index]
    const ref = []
    for (let i = 2; i + 1 < row.length; i += 2) ref.push([row[i], row[i + 1]])
    const [sx, sy] = centroid(p.local)
    const [rx, ry] = centroid(ref)
    bCen.push(Math.hypot(sx - rx, sy - ry))
    bHrel.push(Math.abs(p.heightM - row[0]) / Math.max(1, row[0]))
    bArea += area(p.local)
  }
  let osmBArea = 0
  for (const row of massing?.rows ?? []) {
    const ref = []
    for (let i = 2; i + 1 < row.length; i += 2) ref.push([row[i], row[i + 1]])
    osmBArea += area(ref)
  }
  const ringB = {
    osmBuildings: massing?.rows?.length ?? 0,
    drawn: byRing.B.length,
    centroidErrorP90M: pct(bCen, 0.9),
    centroidErrorMaxM: r2(Math.max(0, ...bCen)),
    heightErrorP90Pct: r2((pct(bHrel, 0.9) ?? 0) * 100),
    areaRatio: osmBArea ? r2(bArea / osmBArea) : null
  }
  if (ringB.centroidErrorP90M !== null && ringB.centroidErrorP90M > 12) failures.push(`ring B centroid error p90 ${ringB.centroidErrorP90M} m > 12 m`)
  if (ringB.areaRatio !== null && (ringB.areaRatio < 0.85 || ringB.areaRatio > 1.15)) failures.push(`ring B footprint area ratio ${ringB.areaRatio} outside 0.85–1.15`)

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

  return { summary: { ringA, station: stationRow, ringB, ringC, ringD }, failures }
}
