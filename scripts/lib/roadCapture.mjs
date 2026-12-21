// Top-down road capture for the roads dimension (.agents/skills/landscape-acceptance/SKILL.md). Real WebGPU renders:
// per tile a full render, a street-only render (setLandscapeIsolationForTest('stationRoads')), two sky-only renders
// and, near the stop, a zebra-only render. OSM is drawn into the same screen through the engine's projection of
// kit-local points. A reprojected cutout gets diagnostic overlays only until registration is verified.
import { makeFrameConverter, sameFrame } from '../../tools/station-refs/lib/geo.mjs'
import { waitFrames } from './browser.mjs'
import { MAJOR, expectedWidthM, kitJunctions, measureTile, roadLuminance, sampleWays, streetFacts, summariseZone, tramCoverage } from './roadMetrics.mjs'

export const ROAD_ZONES = [
  { id: 'inner', radiusM: 500, halfH: 240, stepM: 1, detail: true },
  { id: 'outer', radiusM: 2000, halfH: 820, stepM: 2, detail: false }
]
const FOV_DEG = 44
const ASPECT = 1440 / 900
const CELL_SHARE = 0.82
const OSM_COLOURS = { major: '#d9822b', tertiary: '#e0b84a', minor: '#f4f1ea', other: '#b9b4aa' }

const unpackBits = (b64, n) => {
  const bytes = Buffer.from(b64, 'base64')
  const out = new Uint8Array(n)
  for (let i = 0; i < n; i++) out[i] = (bytes[i >> 3] >> (i & 7)) & 1
  return out
}

function cells(radiusM, halfH) {
  const ch = 2 * halfH * CELL_SHARE
  const cw = ch * ASPECT
  const cols = Math.ceil((2 * radiusM) / cw)
  const rows = Math.ceil((2 * radiusM) / ch)
  const out = []
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const a = (r - (rows - 1) / 2) * ch
      const l = (c - (cols - 1) / 2) * cw
      out.push({ a0: a - ch / 2, a1: a + ch / 2, l0: l - cw / 2, l1: l + cw / 2, a, l })
    }
  return out
}

const inCell = (c, a, l, m = 0) => a >= c.a0 - m && a < c.a1 + m && l >= c.l0 - m && l < c.l1 + m

/** Cell rectangle clipped to the zone disc, as a polygon (Sutherland-Hodgman of a 96-gon). */
function regionPolygon(c, radiusM) {
  let poly = Array.from({ length: 96 }, (_, i) => [Math.cos((i / 96) * 2 * Math.PI) * radiusM, Math.sin((i / 96) * 2 * Math.PI) * radiusM])
  const clip = (keep, cut) => {
    const out = []
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]
      const q = poly[(i + 1) % poly.length]
      if (keep(p)) out.push(p)
      if (keep(p) !== keep(q)) out.push(cut(p, q))
    }
    poly = out
  }
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
  clip((p) => p[0] >= c.a0, (p, q) => lerp(p, q, (c.a0 - p[0]) / (q[0] - p[0])))
  clip((p) => p[0] <= c.a1, (p, q) => lerp(p, q, (c.a1 - p[0]) / (q[0] - p[0])))
  clip((p) => p[1] >= c.l0, (p, q) => lerp(p, q, (c.l0 - p[1]) / (q[1] - p[1])))
  clip((p) => p[1] <= c.l1, (p, q) => lerp(p, q, (c.l1 - p[1]) / (q[1] - p[1])))
  return poly
}

async function project(page, id, pts) {
  const flat = await page.evaluate(({ id, flat }) => window.__CHILL_WINDOW_ENGINE__.projectStationPointsForTest(id, flat), { id, flat: pts.flat() })
  if (!flat) throw new Error(`station kit ${id} is not ready: cannot project road points`)
  const out = []
  for (let i = 0; i < flat.length; i += 2) out.push(flat[i] === null ? null : [flat[i], flat[i + 1]])
  return out
}

function topShot(st, a, l, eyeM) {
  return { id: 'roads-top', camera: 'exterior', stationNumber: st.lapNumber, localHours: 13, weather: 'clear', wetness: 0, ext: { distanceM: 1, fov: FOV_DEG, targetAlongTrainM: a, ground: { leftM: l, eyeM, headingRelDeg: 0, pitchDeg: -89.9 } } }
}

/** Masks, luminance and (optionally) the scene-vs-OSM picture of one tile, computed in the page from PNG renders. */
async function tileMasks(page, input) {
  return page.evaluate(async (inp) => {
    const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src })
    const imgs = {}
    for (const k of ['full', 'roads', 'sky', 'sky2', 'zebra']) if (inp[k]) imgs[k] = await load(inp[k])
    const w = imgs.full.width
    const h = imgs.full.height
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const read = (img) => { ctx.clearRect(0, 0, w, h); ctx.drawImage(img, 0, 0); return ctx.getImageData(0, 0, w, h).data }
    const full = read(imgs.full)
    const sky = read(imgs.sky)
    const sky2 = read(imgs.sky2)
    const n = w * h
    const diff = (a, b, i) => (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3
    const layerMask = (img) => {
      const d = read(img)
      const m = new Uint8Array(n)
      for (let p = 0, i = 0; p < n; p++, i += 4) if (diff(sky, sky2, i) < 2 && diff(d, sky, i) > 4 && diff(d, sky2, i) > 4) m[p] = 1
      const out = new Uint8Array(n)
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        let c = 0
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) c += m[(y + dy) * w + x + dx]
        if (c >= 5) out[y * w + x] = 1
      }
      return out
    }
    const raster = (draw) => {
      ctx.clearRect(0, 0, w, h)
      draw(ctx)
      const d = ctx.getImageData(0, 0, w, h).data
      const m = new Uint8Array(n)
      for (let p = 0; p < n; p++) if (d[p * 4 + 3] > 127) m[p] = 1
      return m
    }
    const pathOf = (c, pts) => { c.beginPath(); for (let i = 0; i + 1 < pts.length; i += 2) (i ? c.lineTo : c.moveTo).call(c, pts[i], pts[i + 1]) }
    const road = layerMask(imgs.roads)
    const zebra = imgs.zebra ? layerMask(imgs.zebra) : null
    const osm = raster((c) => {
      c.strokeStyle = '#000'
      c.lineCap = 'round'
      c.lineJoin = 'round'
      for (const l of inp.lines) { c.lineWidth = Math.max(1, l.wPx); pathOf(c, l.pts); c.stroke() }
    })
    const region = raster((c) => { c.fillStyle = '#000'; pathOf(c, inp.region); c.closePath(); c.fill() })
    const pack = (m) => {
      const b = new Uint8Array(Math.ceil(n / 8))
      for (let i = 0; i < n; i++) if (m[i]) b[i >> 3] |= 1 << (i & 7)
      let s = ''
      for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000))
      return btoa(s)
    }
    let lum = null
    if (inp.wantLum) {
      const l = new Uint8Array(n)
      for (let p = 0, i = 0; p < n; p++, i += 4) l[p] = Math.round(0.2126 * full[i] + 0.7152 * full[i + 1] + 0.0722 * full[i + 2])
      let s = ''
      for (let i = 0; i < l.length; i += 0x8000) s += String.fromCharCode.apply(null, l.subarray(i, i + 0x8000))
      lum = btoa(s)
    }
    let picture = null
    if (inp.picture) {
      const pw = 720
      const ph = Math.round((pw * h) / w)
      const out = document.createElement('canvas')
      out.width = pw * 3
      out.height = ph
      const o = out.getContext('2d')
      o.drawImage(imgs.full, 0, 0, pw, ph)
      const map = document.createElement('canvas')
      map.width = w
      map.height = h
      const m = map.getContext('2d')
      m.fillStyle = '#3d4a3a'
      m.fillRect(0, 0, w, h)
      m.lineCap = 'round'
      m.lineJoin = 'round'
      for (const l of inp.lines) { m.strokeStyle = inp.colours[l.group]; m.lineWidth = Math.max(1, l.wPx); pathOf(m, l.pts); m.stroke() }
      m.strokeStyle = '#a05cc8'
      m.lineWidth = Math.max(2, inp.ppm * 1.5)
      for (const t of inp.tram) { pathOf(m, t); m.stroke() }
      m.fillStyle = '#ffffff'
      for (let i = 0; i + 1 < inp.crossings.length; i += 2) m.fillRect(inp.crossings[i] - 3 * inp.ppm, inp.crossings[i + 1] - 3 * inp.ppm, 6 * inp.ppm, 6 * inp.ppm)
      m.fillStyle = '#e53935'
      for (let i = 0; i + 1 < inp.signals.length; i += 2) { m.beginPath(); m.arc(inp.signals[i], inp.signals[i + 1], Math.max(4, 4 * inp.ppm), 0, 2 * Math.PI); m.fill() }
      o.drawImage(map, pw, 0, pw, ph)
      const ov = ctx.createImageData(w, h)
      for (let p = 0; p < n; p++) {
        const a = road[p]
        const b = osm[p]
        const c = a && b ? [70, 190, 90] : b ? [220, 60, 50] : a ? [60, 120, 230] : [24, 24, 26]
        ov.data.set([c[0], c[1], c[2], region[p] ? 255 : 120], p * 4)
      }
      ctx.putImageData(ov, 0, 0)
      o.drawImage(canvas, pw * 2, 0, pw, ph)
      o.font = '15px system-ui, sans-serif'
      inp.labels.forEach((t, i) => { const tw = o.measureText(t).width; o.fillStyle = 'rgba(0,0,0,0.65)'; o.fillRect(i * pw + 6, 6, tw + 10, 22); o.fillStyle = '#fff'; o.fillText(t, i * pw + 11, 22) })
      picture = out.toDataURL('image/webp', 0.8)
    }
    return { w, h, road: pack(road), zebra: zebra ? pack(zebra) : null, osm: pack(osm), region: pack(region), lum, picture }
  }, input)
}

/** Width and height of a PNG data URL (IHDR), so NDC maps onto the render's own pixels. */
function pngSize(url) {
  const b = Buffer.from(url.slice(url.indexOf(',') + 1, url.indexOf(',') + 45), 'base64')
  return [b.readUInt32BE(16), b.readUInt32BE(20)]
}

/** The kit fades in with a screen dither; masks are only valid once it is fully revealed. */
async function waitRevealed(page, id, timeoutMs = 90_000) {
  const t0 = Date.now()
  while (Date.now() - t0 < timeoutMs) {
    const r = await page.evaluate((id) => window.__CHILL_WINDOW_ENGINE__.getStationSurroundingsDiagnostics()?.stations?.find((s) => s.id === id)?.reveal ?? 0, id)
    if (r >= 0.999) return true
    await waitFrames(page, 30)
  }
  throw new Error(`station kit ${id} never finished fading in (reveal < 1): road masks would be dithered`)
}

const groupOf = (cls) => (MAJOR.has(cls) ? 'major' : cls.startsWith('tertiary') ? 'tertiary' : ['residential', 'unclassified', 'living_street'].includes(cls) ? 'minor' : 'other')

/** Keep the street schema in dm, without rounding the transformed coordinates a second time. */
export function streetsInFrame(streets, target) {
  if (sameFrame(streets.frame, target)) return streets
  const convert = makeFrameConverter(streets.frame, target)
  const point = ([a, l, ...tags]) => {
    const [x, y] = convert(a / 10, l / 10)
    return [x * 10, y * 10, ...tags]
  }
  const line = (row, offset) => {
    const out = row.slice(0, offset)
    for (let i = offset; i < row.length; i += 2) out.push(...point([row[i], row[i + 1]]))
    return out
  }
  const result = {
    ...streets,
    frame: target,
    cutFrame: streets.cutFrame ?? streets.frame,
    ways: streets.ways.map((row) => line(row, 8)),
    tram: streets.tram.map((row) => line(row, 0))
  }
  for (const key of ['junctions', 'joins', 'ends', 'signals', 'crossings', 'stops']) {
    if (streets[key]) result[key] = streets[key].map(point)
  }
  return result
}

/**
 * Capture and measure the roads evidence. `h` = { frameAt, settle, pose, isolate, writeImage } from score-landscape.mjs.
 * Returns ev.roads: one summary per zone plus the furniture counts (signals, crossings, tram, stops).
 */
export async function captureRoads(page, st, streets, target, kit, h) {
  const reference = streetsInFrame(streets, target)
  const facts = streetFacts(reference, 2000)
  const ways = facts.ways
  const expW = ways.map(expectedWidthM)
  const props = await page.evaluate(() => window.__CHILL_WINDOW_ENGINE__.getStationStreetPropsForTest())
  const out = { zones: {}, osm: { ways: ways.length, junctions: facts.junctions.length, signalNodes: facts.signalNodes.length, signalisedJunctions: facts.signalised.length, paintedCrossings: facts.crossings.length, tramKm: facts.tramKm, busStops: facts.busStops, tramStops: facts.tramStops }, sceneProps: props }
  // A transformed cutout can omit part of the target disc. Keep the overlays for registration checks.
  if (reference.cutFrame || !Number.isFinite(reference.radiusM) || reference.radiusM < 2000) {
    out.missing = 'IoU N/A until full 2 km coverage and pixel registration are verified'
  }
  for (const zone of ROAD_ZONES) {
    const eyeM = zone.halfH / Math.tan((FOV_DEG / 2) * (Math.PI / 180))
    const samples = sampleWays(ways, zone.radiusM, zone.stepM)
    const junctions = facts.junctions.filter(([x, y]) => Math.hypot(x, y) <= zone.radiusM)
    const jWays = junctions.map(([x, y, count]) => (count === 1 && zone.detail ? ways.map((w, wi) => (w.pts.some((p) => Math.hypot(p[0] - x, p[1] - y) < 1) ? wi : -1)).filter((wi) => wi >= 0) : []))
    const crossings = zone.detail ? facts.crossings.filter(([x, y]) => Math.hypot(x, y) <= zone.radiusM) : []
    const parts = []
    const grid = cells(zone.radiusM, zone.halfH)
    const centre = grid.reduce((b, c) => (Math.hypot(c.a, c.l) < Math.hypot(b.a, b.l) ? c : b), grid[0])
    for (const c of out.missing ? [centre] : grid) {
      let camA = c.a
      let camL = c.l
      for (let k = 0; k < 3; k++) {
        if (!parts.length && !k && zone === ROAD_ZONES[0]) {
          await h.settle(page, topShot(st, camA, camL, eyeM), st)
          await waitRevealed(page, st.id)
        }
        else await h.pose(page, topShot(st, camA, camL, eyeM))
        const [p0, pa, pl] = await project(page, st.id, [[c.a, c.l], [c.a + 10, c.l], [c.a, c.l + 10]])
        if (!p0 || !pa || !pl) break
        const j = [[(pa[0] - p0[0]) / 10, (pl[0] - p0[0]) / 10], [(pa[1] - p0[1]) / 10, (pl[1] - p0[1]) / 10]]
        const det = j[0][0] * j[1][1] - j[0][1] * j[1][0]
        const da = (j[1][1] * p0[0] - j[0][1] * p0[1]) / det
        const dl = (-j[1][0] * p0[0] + j[0][0] * p0[1]) / det
        camA += da
        camL += dl
        if (Math.hypot(da, dl) < 2) break
      }
      const shot = topShot(st, camA, camL, eyeM)
      const full = await h.frameAt(page, shot, st)
      const P = (await project(page, st.id, [[c.a, c.l], [c.a + 10, c.l], [c.a, c.l + 10]]))
      await h.isolate(page, 'stationRoads')
      const roads = await h.frameAt(page, shot, st)
      let zebra = null
      if (zone.detail) {
        await h.isolate(page, 'stationZebras')
        zebra = await h.frameAt(page, shot, st)
      }
      await h.isolate(page, 'blank')
      const sky = await h.frameAt(page, shot, st)
      const sky2 = await h.frameAt(page, shot, st)
      await h.isolate(page, null)

      const lineWays = ways.map((w, wi) => wi).filter((wi) => !ways[wi].tunnel && ways[wi].pts.some(([a, l]) => inCell(c, a, l, 80)))
      const cellSamples = samples.filter((s) => inCell(c, s.a, s.l, 4))
      const tram = facts.tram.filter((pts) => pts.some(([a, l]) => inCell(c, a, l, 40)))
      const signals = facts.signalNodes.filter(([a, l]) => inCell(c, a, l))
      const regionPts = regionPolygon(c, zone.radiusM)
      const pts = [...lineWays.flatMap((wi) => ways[wi].pts), ...cellSamples.map((s) => [s.a, s.l]), ...junctions, ...crossings, ...tram.flat(), ...signals, ...regionPts].map((p) => [p[0], p[1]])
      const proj = await project(page, st.id, pts)
      let k = 0
      const take = (m) => proj.slice(k, (k += m))
      const [W, Hh] = pngSize(full)
      const px = (p) => (p ? [((p[0] + 1) / 2) * W, ((1 - p[1]) / 2) * Hh] : [NaN, NaN])
      const [c0, ca, cl] = P.map(px)
      const ppm = (Math.hypot(ca[0] - c0[0], ca[1] - c0[1]) + Math.hypot(cl[0] - c0[0], cl[1] - c0[1])) / 20
      const nA = [(ca[0] - c0[0]) / 10 / ppm, (ca[1] - c0[1]) / 10 / ppm]
      const nL = [(cl[0] - c0[0]) / 10 / ppm, (cl[1] - c0[1]) / 10 / ppm]
      const lines = lineWays.map((wi) => ({ pts: take(ways[wi].pts.length).map(px).flat(), wPx: expW[wi] * ppm, group: groupOf(ways[wi].cls) }))
      const sPx = take(cellSamples.length).map(px)
      const jPx = take(junctions.length).map(px)
      const xPx = take(crossings.length).map(px)
      const tramPx = tram.map((t) => take(t.length).map(px).flat())
      const sigPx = take(signals.length).map(px)
      const regPx = take(regionPts.length).map(px)
      const masks = await tileMasks(page, {
        full, roads, sky, sky2, zebra, lines, region: regPx.flat(), tram: tramPx, signals: sigPx.flat(), crossings: xPx.filter((p, i) => inCell(c, crossings[i][0], crossings[i][1])).flat(),
        wantLum: zone.detail, picture: c === centre, colours: OSM_COLOURS, ppm,
        labels: ['render (top-down)', 'OSM (width by class; red signals, white crossings, purple tram)', 'overlay: green both, red OSM only, blue scene only']
      })
      if (masks.picture) await h.writeImage(`roads-topdown-${zone.id}.webp`, masks.picture)
      if (masks.picture && zone.detail) await h.writeImage('roads-air.webp', full, true)
      if (out.missing) continue
      const n = masks.w * masks.h
      const road = unpackBits(masks.road, n)
      const lum = masks.lum ? new Uint8Array(Buffer.from(masks.lum, 'base64')) : null
      const tile = {
        w: masks.w, h: masks.h, ppm, road,
        zebra: masks.zebra ? unpackBits(masks.zebra, n) : null,
        osm: unpackBits(masks.osm, n),
        region: unpackBits(masks.region, n),
        lum,
        lumRef: lum ? roadLuminance(lum, road) : null,
        widths: true,
        samples: cellSamples.map((s, i) => {
          const nx = -s.tl * nA[0] + s.ta * nL[0]
          const ny = -s.tl * nA[1] + s.ta * nL[1]
          const len = Math.hypot(nx, ny) || 1
          return { x: sPx[i][0], y: sPx[i][1], nx: nx / len, ny: ny / len, way: s.way, s: s.s, a: s.a, l: s.l, inCell: inCell(c, s.a, s.l) }
        }),
        junctions: junctions.map((j, i) => ({ id: i, x: jPx[i][0], y: jPx[i][1], ways: jWays[i], inCell: inCell(c, j[0], j[1]) })),
        crossings: crossings.map((x, i) => ({ id: i, x: xPx[i][0], y: xPx[i][1], inCell: inCell(c, x[0], x[1]) }))
      }
      parts.push(measureTile(tile))
      console.log(`[score] roads ${zone.id} tile ${parts.length}/${grid.length}: ${Math.round(ppm * 100) / 100} px/m`)
    }
    if (out.missing) {
      out.zones[zone.id] = { radiusM: zone.radiusM, iou: null }
      console.log(`[score] roads ${zone.id}: ${out.missing}`)
      continue
    }
    const kj = kitJunctions(kit.roads, zone.radiusM)
    out.zones[zone.id] = summariseZone(parts, { ways, stepM: zone.stepM, radiusM: zone.radiusM, osmJunctions: junctions, kitJunctions: kj, crossings: zone.detail })
    console.log(`[score] roads ${zone.id}: IoU ${out.zones[zone.id].iou} recall ${out.zones[zone.id].recall} gaps ${out.zones[zone.id].gaps}`)
  }
  if (out.missing) return out
  const signalKinds = Object.entries(props).filter(([k]) => /signal|traffic/i.test(k))
  out.furniture = {
    signals: { osmNodes: facts.signalNodes.length, osmJunctions: facts.signalised.length, scene: signalKinds.reduce((a, [, v]) => a + v, 0) },
    crossings: out.zones.inner?.crossings ?? null,
    tram: { osmKm: facts.tramKm, coverage: facts.tram.length ? tramCoverage(facts.tram, kit.tram ?? [], 2000) : null, sceneStops: 0, osmStops: facts.tramStops },
    busStops: { osm: facts.busStops }
  }
  out.furniture.signals.recall = out.furniture.signals.osmJunctions ? Math.round(Math.min(1, out.furniture.signals.scene / out.furniture.signals.osmJunctions) * 100) / 100 : null
  return out
}

