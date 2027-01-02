import { resetCrossings } from './crossings'
import { MEASURED_LINES } from '../generated/lines'
import { GLOBAL_LOOP_LENGTH_M } from './GlobalRailNetwork'
import type { MeasuredLine } from './measuredLine'
import { resetRailProfiles } from './railProfile'
import { riverSpot, shoreNoise } from './rivers'
import { nearestStationKit } from './stations/stationKits'
import { applyTrackside, groundOfLine, groundOverBore, tracksideShare, type Trackside } from './stations/trackside'
import { gamePast, resetSurveyedLines, surveyPast, surveyedLines, type SurveyedLine } from './surveyedRail'
import { TERMINUS_BUFFER_AHEAD_M } from './terminus'
import { computeTunnelFactor, computeTunnelStyle, evaluateElevation, evaluateTrack2LateralOffset, isCityCover, setSurveyedViaductProvider } from './WorldSpline'
import type { LineSamples } from './legScape'
import { RIVER_BARE_M } from './legScape'

const GREENLAND_LINE_IDS = new Set([
  'sisimiut-kangerlussuaq',
  'kangerlussuaq-maniitsoq',
  'maniitsoq-nuuk-greenland',
  'nuuk-greenland-paamiut',
  'paamiut-qaqortoq',
  'qaqortoq-prins-christian-sund',
  'prins-christian-sund-skjoldungen',
  'skjoldungen-tasiilaq'
])

const GREENLAND_LEG_STARTS = new Set([
  'sisimiut',
  'kangerlussuaq',
  'maniitsoq',
  'nuuk-greenland',
  'paamiut',
  'qaqortoq',
  'prins-christian-sund',
  'skjoldungen-halt'
])

const GREENLAND_MAX_FILL_M = 12.0
const GREENLAND_STATION_VIADUCT_GUARD_M = 360

interface LegScape {
  l: SurveyedLine
  stopS: number
  baseS: number
  startM: number
  stepM: number
  unitM: number
  offsets: readonly number[]
  rows: number
  heights: Int16Array
  ground: Trackside | null
  cover: Uint8Array
  lakes: readonly (readonly [number, number, number])[]
  gorges: readonly { s: number; reachM: number; depthM: number; sideM: number }[]
}

const GORGE_SIDE_M = 300
const FADE_IN_M = 700
const OPEN_START_M = 20_000
const FADE_OUT_M = 4_000
const FAR_HOLD_M = 4_000
const FAR_FROM_M = 700
const FAR_FULL_M = 1_600
const BED_LEFT_M = 9
const BED_RIGHT_M = 13
const BED_FADE_M = 14
const GROUND_FROM_BED_M = 2
const BORE_ROOF_M = 8.6
const BORE_HALF_M = 7.5
const BORE_GRADE = 1.2
const BORE_FROM = 0.6
const LAKE_COVER = 32
const CRAG_FROM_SLOPE = 0.35
const CRAG_MAX_M = 46

const ease = (x: number) => {
  const c = Math.min(1, Math.max(0, x))
  return c * c * (3 - 2 * c)
}

const monoSlope = (a: number, b: number) => (a * b <= 0 ? 0 : (2 * a * b) / (a + b))

function bytes(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

/**
 * One-time load-time DEM de-spiking & slope-limiting for Greenland outer scape columns (`col >= 3`, >= 90 m).
 * Eliminates isolated single-row Terrarium spikes (e.g. +617 m between -25 m sea rows) and unresolvable
 * 70°+ outer cliffs that triangulate into shark-tooth origami peaks and zig-zag base skirts on Ring 2 (52 m).
 */
function smoothGreenlandScapeHeights(
  heights: Int16Array,
  rows: number,
  n: number,
  offsets: readonly number[],
  stepM: number,
  unitM: number
): void {
  const stride = 2 * n
  const work = new Float32Array(heights.length)
  for (let i = 0; i < heights.length; i++) work[i] = heights[i] * unitM
  const tmp = new Float32Array(work.length)

  tmp.set(work)
  for (let side = 0; side < 2; side++) {
    const base = side * n
    for (let r = 1; r < rows - 1; r++) {
      for (let c = 3; c < n; c++) {
        const idx = r * stride + base + c
        const cur = work[idx]
        const prevR = work[(r - 1) * stride + base + c]
        const nextR = work[(r + 1) * stride + base + c]
        const prevC = work[r * stride + base + (c - 1)]
        const nextC = c + 1 < n ? work[r * stride + base + (c + 1)] : cur
        const nbrMax = Math.max(prevR, nextR, prevC, nextC)
        const avg4 = (prevR + nextR + prevC + nextC) * 0.25
        if (cur > nbrMax + 75) tmp[idx] = nbrMax + 45
        else if (Math.abs(cur - avg4) > 105) tmp[idx] = avg4 + Math.sign(cur - avg4) * 55
      }
    }
  }
  work.set(tmp)

  for (let pass = 0; pass < 3; pass++) {
    tmp.set(work)
    for (let side = 0; side < 2; side++) {
      const base = side * n
      for (let r = 1; r < rows - 1; r++) {
        for (let c = 4; c < n; c++) {
          const idx = r * stride + base + c
          const rAvg = work[(r - 1) * stride + base + c] * 0.26 + work[idx] * 0.48 + work[(r + 1) * stride + base + c] * 0.26
          const cPrev = work[r * stride + base + (c - 1)]
          const cNext = c + 1 < n ? work[r * stride + base + (c + 1)] : work[idx]
          tmp[idx] = cPrev * 0.22 + rAvg * 0.56 + cNext * 0.22
        }
      }
    }
    for (let side = 0; side < 2; side++) {
      const base = side * n
      for (let r = 0; r < rows; r++) {
        for (let c = 4; c < n; c++) {
          const idx = r * stride + base + c
          const maxRise = (offsets[c] - offsets[c - 1]) * (c >= 7 ? 0.30 : 0.36)
          const leftVal = tmp[r * stride + base + (c - 1)]
          if (tmp[idx] - leftVal > maxRise) tmp[idx] = leftVal + maxRise
          else if (leftVal - tmp[idx] > maxRise) tmp[idx] = leftVal - maxRise
        }
        for (let c = n - 2; c >= 4; c--) {
          const idx = r * stride + base + c
          const maxRise = (offsets[c + 1] - offsets[c]) * (c >= 6 ? 0.30 : 0.36)
          const rightVal = tmp[r * stride + base + (c + 1)]
          if (tmp[idx] - rightVal > maxRise) tmp[idx] = rightVal + maxRise
          else if (rightVal - tmp[idx] > maxRise) tmp[idx] = rightVal - maxRise
        }
      }
      const maxRowRise = stepM * 0.34
      for (let c = 4; c < n; c++) {
        for (let r = 1; r < rows; r++) {
          const idx = r * stride + base + c
          const prev = tmp[(r - 1) * stride + base + c]
          if (tmp[idx] - prev > maxRowRise) tmp[idx] = prev + maxRowRise
        }
        for (let r = rows - 2; r >= 0; r--) {
          const idx = r * stride + base + c
          const next = tmp[(r + 1) * stride + base + c]
          if (tmp[idx] - next > maxRowRise) tmp[idx] = next + maxRowRise
        }
      }
    }
    work.set(tmp)
  }

  for (let i = 0; i < heights.length; i++) {
    heights[i] = Math.max(-32767, Math.min(32767, Math.round(work[i] / unitM)))
  }
}

let scapes: LegScape[] | null = null

function allScapes(): LegScape[] {
  return (scapes ??= surveyedLines().flatMap((l) => {
    const d = l.line.scape
    if (!d) return []
    const cover = bytes(d.cover)
    const rows = cover.length / (2 * d.offsets.length)
    const heights = new Int16Array(bytes(d.heights).buffer)
    if (GREENLAND_LINE_IDS.has(l.line.id)) {
      smoothGreenlandScapeHeights(heights, rows, d.offsets.length, d.offsets, d.stepM, d.unitM)
    }
    return [{
      l,
      stopS: l.stopS,
      baseS: l.stopS + (l.reversal ? TERMINUS_BUFFER_AHEAD_M : 0),
      startM: d.startM,
      stepM: d.stepM,
      unitM: d.unitM,
      offsets: d.offsets,
      rows,
      heights,
      ground: l.line.ground ? groundOfLine(l.line.ground) : null,
      cover,
      lakes: d.lakes,
      gorges: [
        ...(l.line.greatBridges ?? []).map((b) => ({
          s: l.stopS + (l.reversal ? TERMINUS_BUFFER_AHEAD_M : 0) + gamePast(l, b.midM),
          reachM: b.spanM / 2 + Math.max(b.beforeM, b.afterM),
          depthM: b.depthM,
          sideM: GORGE_SIDE_M
        })),
        ...(l.line.valleys ?? []).map((v) => ({
          s: l.stopS + (l.reversal ? TERMINUS_BUFFER_AHEAD_M : 0) + gamePast(l, v.midM),
          reachM: v.halfSpanM,
          depthM: v.depthM,
          sideM: v.sideM ?? GORGE_SIDE_M
        }))
      ]
    }]
  }))
}

let lineWindows: { from: number; to: number; left: number; right: number; blend: number }[] = []

function blendStationTerrain(station: number, line: number, s: number, lateralM: number): number {
  if (station === line) return line
  for (const w of lineWindows) {
    const inside = Math.min(s - w.from, w.to - s, lateralM - w.left, w.right - lateralM)
    if (inside > 0) return station + (line - station) * ease(inside / w.blend)
  }
  return station
}

const hit = { scape: null as LegScape | null, past: 0, share: 0, farShare: 0 }
const LOCATED = 4096
const located = {
  of: null as LegScape[] | null,
  s: new Float64Array(LOCATED),
  past: new Float64Array(LOCATED),
  share: new Float64Array(LOCATED),
  farShare: new Float64Array(LOCATED),
  scape: new Array<LegScape | null>(LOCATED)
}

function locate(s: number): typeof hit {
  const all = allScapes(), k = (Math.imul(Math.floor(s * 64) | 0, 0x9e3779b1) >>> 20) % LOCATED
  if (located.of !== all) {
    located.of = all
    located.s.fill(NaN)
  }
  if (located.s[k] === s) {
    hit.scape = located.scape[k]
    hit.past = located.past[k]
    hit.share = located.share[k]
    hit.farShare = located.farShare[k]
    return hit
  }
  search(s)
  located.s[k] = s
  located.scape[k] = hit.scape
  located.past[k] = hit.past
  located.share[k] = hit.share
  located.farShare[k] = hit.farShare
  return hit
}

function search(s: number): void {
  hit.scape = null
  hit.share = -1
  hit.farShare = 0
  for (const scape of allScapes()) {
    const past = surveyPast(scape.l, (((s - scape.baseS) % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M)
    const end = scape.startM + (scape.rows - 1) * scape.stepM
    if (past <= scape.startM || past >= end + FAR_HOLD_M + FADE_OUT_M) continue
    const start = ease((past - scape.startM) / (scape.startM > OPEN_START_M ? FADE_OUT_M : FADE_IN_M))
    const share = start * ease((end - past) / FADE_OUT_M)
    const farShare = start * ease((end + FAR_HOLD_M + FADE_OUT_M - past) / FADE_OUT_M)
    if (!hit.scape || share > hit.share || (share === hit.share && farShare > hit.farShare)) {
      hit.scape = scape
      hit.past = past
      hit.share = share
      hit.farShare = farShare
      if (share >= 1) break
    }
  }
  if (!hit.scape) hit.share = 0
}

function legScapeShare(s: number): number {
  const h = locate(s)
  return h.scape ? h.farShare : 0
}

const shareAt = (h: typeof hit, lat: number) => h.share + (h.farShare - h.share) * ease((lat - FAR_FROM_M) / (FAR_FULL_M - FAR_FROM_M))

function column(c: LegScape, lat: number): [number, number] {
  const n = c.offsets.length
  let k = 0
  while (k < n - 2 && lat > c.offsets[k + 1]) k++
  return [k, Math.min(1, Math.max(0, (lat - c.offsets[k]) / (c.offsets[k + 1] - c.offsets[k])))]
}

function heightAt(c: LegScape, past: number, lateralM: number): { h: number; slope: number } {
  const n = c.offsets.length, lat = Math.abs(lateralM), side = lateralM > 0 ? n : 0
  const [k, u] = column(c, lat)
  const r = Math.min(c.rows - 1, (past - c.startM) / c.stepM), i = Math.floor(r), t = r - i
  const at = (row: number, col: number) => c.heights[Math.min(c.rows - 1, Math.max(0, row)) * 2 * n + side + Math.min(n - 1, Math.max(0, col))] * c.unitM
  const along = (col: number) => {
    const p0 = at(i - 1, col), p1 = at(i, col), p2 = at(i + 1, col), p3 = at(i + 2, col)
    const m1 = monoSlope(p1 - p0, p2 - p1), m2 = monoSlope(p2 - p1, p3 - p2), t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * p1 + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * p2 + (t3 - t2) * m2
  }
  const a = along(k), b = along(k + 1)
  const dx = c.offsets[k + 1] - c.offsets[k]
  if (GREENLAND_LINE_IDS.has(c.l.line.id) && k >= 3 && k + 1 < n) {
    const prev = k > 0 ? along(k - 1) : a
    const next = k + 2 < n ? along(k + 2) : b
    const dPrev = k > 0 ? c.offsets[k] - c.offsets[k - 1] : dx
    const dNext = k + 2 < n ? c.offsets[k + 2] - c.offsets[k + 1] : dx
    const s1 = monoSlope((a - prev) / dPrev, (b - a) / dx) * dx
    const s2 = monoSlope((b - a) / dx, (next - b) / dNext) * dx
    const u2 = u * u, u3 = u2 * u
    const hCubic = (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * s1 + (3 * u2 - 2 * u3) * b + (u3 - u2) * s2
    const dhdu = (6 * u2 - 6 * u) * a + (3 * u2 - 4 * u + 1) * s1 + (6 * u - 6 * u2) * b + (3 * u2 - 2 * u) * s2
    return { h: hCubic, slope: Math.abs(dhdu) / dx }
  }
  return { h: a + (b - a) * u, slope: Math.abs(b - a) / dx }
}

function lakeCoverShare(c: LegScape, past: number, lateralM: number): number {
  const n = c.offsets.length, [k, u] = column(c, Math.abs(lateralM))
  const r = Math.min(c.rows - 1, Math.max(0, (past - c.startM) / c.stepM)), i = Math.floor(r), t = r - i
  const side = lateralM > 0 ? n : 0
  const r0 = Math.min(c.rows - 1, i) * 2 * n + side
  const r1 = Math.min(c.rows - 1, i + 1) * 2 * n + side
  let sum = 0
  if (c.cover[r0 + k] & LAKE_COVER) sum += (1 - t) * (1 - u)
  if (c.cover[r0 + k + 1] & LAKE_COVER) sum += (1 - t) * u
  if (c.cover[r1 + k] & LAKE_COVER) sum += t * (1 - u)
  if (c.cover[r1 + k + 1] & LAKE_COVER) sum += t * u
  return sum
}

function greenlandViaductFactor(s: number): number {
  const { scape, past } = locate(s)
  if (!scape || !GREENLAND_LINE_IDS.has(scape.l.line.id)) return 0
  if (past < GREENLAND_STATION_VIADUCT_GUARD_M || past > scape.l.lengthM - GREENLAND_STATION_VIADUCT_GUARD_M) return 0
  if (computeTunnelFactor(s) > 0.25) return 0

  let best = 0
  const bridges = scape.l.profile?.bridges
  if (bridges?.length) {
    const lead = scape.l.line.leadM
    for (const [a, b] of bridges) {
      if (past < a + lead - 22 || past > b + lead + 22) continue
      const w = Math.min(ease((past - (a + lead - 18)) / 36), ease(((b + lead + 18) - past) / 36))
      if (w > best) best = w
      if (best >= 1) return 1
    }
  }

  const nearOff = scape.offsets[0] ?? 16
  const hL = heightAt(scape, past, -nearOff).h
  const hR = heightAt(scape, past, nearOff).h
  const meanFillM = -(hL + hR) * 0.5
  const minSideFillM = -Math.max(hL, hR)
  if (meanFillM > GREENLAND_MAX_FILL_M - 0.5 && minSideFillM > 5.5) {
    const deepFill = ease((meanFillM - (GREENLAND_MAX_FILL_M - 0.5)) / 5.5) * ease((minSideFillM - 5.5) / 4.0)
    if (deepFill > best) best = deepFill
  }
  return best
}

const SPREAD_FROM_M = 380
const SPREAD_FULL_M = 900
const SPREAD_STRIDE = 16

function spreadLevel(line: LineSamples, dist: number, wx: number, wz: number): number | null {
  const soft = dist * 0.1 + 20
  let sum = 0, total = 0
  for (let i = 0; i < line.count; i += SPREAD_STRIDE) {
    const dx = wx - line.wxArr[i], dz = wz - line.wzArr[i], d = Math.hypot(dx, dz), over = (d - dist) / soft
    if (over > 3) continue
    const { scape, past } = locate(line.sArr[i])
    if (!scape) continue
    const side = dx * line.rxArr[i] + dz * line.rzArr[i] > 0 ? 1 : -1
    const w = Math.exp(-over * over) - Math.exp(-9)
    sum += (line.elevArr[i] + heightAt(scape, past, side * d).h) * w
    total += w
  }
  return total > 0 ? sum / total : null
}

function cutGorge(c: LegScape, y: number, s: number, lat: number, trackElev: number): number {
  for (const g of c.gorges) {
    const d = Math.abs(((((s - g.s) % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M * 1.5) % GLOBAL_LOOP_LENGTH_M) - GLOBAL_LOOP_LENGTH_M / 2) / g.reachM
    if (d >= 1) continue
    const floor = trackElev - 1.5 - g.depthM * (1 - d ** 1.5)
    return y > floor ? y + (floor - y) * (1 - ease((lat - g.sideM) / g.sideM)) : y
  }
  return y
}

function openWaterBridgeShare(scape: LegScape, past: number, trackElev: number, lake: { y: number; share: number } | null): number {
  if (!lake || lake.share <= 0) return 0
  const bridges = scape.l.profile?.bridges
  if (!bridges?.length) return 0
  const lead = scape.l.line.leadM
  let spanIn = 0
  for (const [a, b] of bridges) {
    if (past < a + lead || past > b + lead) continue
    const sIn = Math.min(ease((past - (a + lead)) / 12), ease(((b + lead) - past) / 12))
    if (sIn > spanIn) spanIn = sIn
  }
  if (spanIn <= 0) return 0
  const nearOff = scape.offsets[0] ?? 16
  const hL = trackElev + heightAt(scape, past, -nearOff).h
  const hR = trackElev + heightAt(scape, past, nearOff).h
  const submerge = ease((lake.y - Math.max(hL, hR) + 0.2) / 1.4)
  return spanIn * submerge * lake.share
}

function applyLegScape(y: number, s: number, lateralM: number, trackElev: number, wx: number, wz: number, tunnel: number, line?: LineSamples | null): number {
  const { scape } = locate(s)
  const land = landOfLeg(y, s, lateralM, trackElev, wx, wz, tunnel, line)
  return scape ? cutGorge(scape, land, s, Math.abs(lateralM), trackElev) : land
}

const CUT_SLOPE = 0.7

function layBack(h: number, outM: number): number {
  const most = Math.max(0, outM) * CUT_SLOPE, over = Math.abs(h) - most
  return over > 0 ? Math.sign(h) * (most + over * ease((outM - 50) / 90)) : h
}

function hillOverBore(ground: Trackside, y: number, past: number, lateralM: number, trackElev: number, tunnel: number, track2M: number, bed: number): number {
  const closed = ease((tunnel - BORE_FROM) / (1 - BORE_FROM)), out = Math.max(0, Math.abs(lateralM - track2M / 2) - track2M / 2 - BORE_HALF_M)
  const hill = trackElev + Math.max(groundOverBore(ground, past, lateralM), BORE_ROOF_M * closed - out * BORE_GRADE - (1 - closed) * BORE_ROOF_M)
  return y + (hill - y) * Math.max(closed, Math.min(1, Math.max(0, Math.abs(lateralM) - bed) / GROUND_FROM_BED_M))
}

const BLUFF_SHOULDER_M = 40

function bluffShare(scape: LegScape, past: number): number {
  const left = heightAt(scape, past, -55).h, right = heightAt(scape, past, 55).h
  return ease((Math.max(left, right) - BORE_ROOF_M) / BORE_ROOF_M) * ease((BORE_ROOF_M - Math.min(left, right)) / BORE_ROOF_M)
}

function landOfLeg(y: number, s: number, lateralM: number, trackElev: number, wx: number, wz: number, tunnel: number, line?: LineSamples | null): number {
  const { scape, past } = locate(s), lat = Math.abs(lateralM)
  if (!scape) return y
  const share = shareAt(hit, lat)
  if (share <= 0) return y
  const isGreenland = GREENLAND_LINE_IDS.has(scape.l.line.id)
  const bed = lateralM > 0 ? BED_RIGHT_M : BED_LEFT_M
  const lake = lakeAt(scape, past)
  const waterBridge = openWaterBridgeShare(scape, past, trackElev, lake)
  const glViaduct = isGreenland ? greenlandViaductFactor(s) : 0
  const nearOff = scape.offsets[0] ?? 16
  let subseaOpen = 0
  if (scape.l.line.id === 'quaqtaq-portal-kimmirut' && lake && lake.share > 0 && computeTunnelStyle(s) === 'subsea') {
    const hL = trackElev + heightAt(scape, past, -nearOff).h
    const hR = trackElev + heightAt(scape, past, nearOff).h
    subseaOpen = ease((lake.y - Math.max(hL, hR) + 0.2) / 1.4) * lake.share
  }
  let bedFadeM = BED_FADE_M
  let lipNoiseM = 0
  if (isGreenland && glViaduct < 0.99) {
    const sideFillM = Math.max(0, -heightAt(scape, past, lateralM >= 0 ? nearOff : -nearOff).h)
    bedFadeM = Math.max(18, Math.min(44, sideFillM * 2.05 + 10))
    lipNoiseM = (Math.sin(wx * 0.031 + wz * 0.027) * 1.1 + Math.cos(wx * 0.071 - wz * 0.059) * 0.5) * ease((lat - bed) / 6)
  }
  const bedOpen = Math.max(ease((lat - bed + lipNoiseM) / bedFadeM), waterBridge, glViaduct, subseaOpen)
  const bore = tunnel > 0 && scape.ground ? tracksideShare(scape.ground, past, lateralM) : 0
  const hood = tunnel * (1 - ease((lat - 60) / 160))
  const bluff = hood > 0 && bore < 1 ? bluffShare(scape, past) : 0
  const w = share * bedOpen * (1 - hood * (1 - bluff))
  if (w <= 0 && bore <= 0 && bluff <= 0) return y
  let own = heightAt(scape, past, lateralM)
  if ((waterBridge > 0 || glViaduct > 0 || subseaOpen > 0 || bluff > 0) && lat < nearOff) {
    const hL = heightAt(scape, past, -nearOff).h
    const hR = heightAt(scape, past, nearOff).h
    const t = (lateralM + nearOff) / (2 * nearOff)
    own = { h: hL + (hR - hL) * t, slope: 0 }
  }
  const slope = own.slope
  const spread = line && lat > SPREAD_FROM_M ? spreadLevel(line, lat, wx, wz) : null
  const bend = spread === null ? null : scape.l.line.bendSpread
  const mix = bend ? ease(Math.min(past - bend.fromM, bend.toM - past) / SPREAD_FULL_M) : 0
  const full = bend ? SPREAD_FULL_M + (bend.fullM - SPREAD_FULL_M) * mix : SPREAD_FULL_M
  const measured = spread === null ? own.h : own.h + (spread - trackElev - own.h) * ease((lat - SPREAD_FROM_M) / (full - SPREAD_FROM_M))
  const h = scape.l.line.steepForest ? layBack(measured, lat - bed) : measured
  const cragMax = scape.l.line.id === 'iqaluit-pangnirtung' || scape.l.line.id === 'pangnirtung-qikiqtarjuaq' ? 10 : CRAG_MAX_M
  const crag = Math.min(cragMax, Math.max(0, slope - CRAG_FROM_SLOPE) * 70) * ease((lat - 60) / 200)
  const rough = isGreenland
    ? (Math.sin(wx * 0.0046 + wz * 0.0035 + 0.8) * 0.64 + Math.cos(wx * 0.0088 - wz * 0.0074 - 0.5) * 0.36) *
        Math.min(6.5, Math.max(0, slope - CRAG_FROM_SLOPE) * 13) * ease((lat - 95) / 260)
    : crag > 0
      ? (1 - Math.abs(Math.sin(wx * 0.0091 + wz * 0.0067 + 0.8)) * 1.25 + (0.5 - Math.abs(Math.cos(wx * 0.0213 - wz * 0.0177))) * 0.6) * crag
      : 0
  const roll = h > 1 ? Math.sin(wx * 0.013 - wz * 0.011) * Math.cos(wx * 0.007 + wz * 0.0093) * Math.min(3, h * 0.05) : 0
  let open = y + (trackElev + h + rough + roll - y) * w
  if (bluff > 0) {
    const out = Math.max(0, lat - BLUFF_SHOULDER_M)
    const floor = BORE_ROOF_M - out * (scape.l.line.steepForest ? CUT_SLOPE : BORE_GRADE)
    const crown = Math.max(floor, h + rough + roll)
    const closed = open > trackElev + crown
      ? ease(tunnel / BORE_FROM)
      : ease((tunnel - BORE_FROM) / (1 - BORE_FROM))
    open += (trackElev + crown - open) * share * bluff * closed * (1 - ease(out / 50))
  }
  if (bore > 0) return open + (hillOverBore(scape.ground!, y, past, lateralM, trackElev, tunnel, evaluateTrack2LateralOffset(s), bed) - open) * bore
  let land = scape.ground ? open + (applyTrackside(scape.ground, open, past, lateralM, trackElev, trackElev, 0, evaluateTrack2LateralOffset(s)) - open) * Math.min(1, Math.max(0, lat - bed) / GROUND_FROM_BED_M) * (1 - Math.max(waterBridge, glViaduct)) : open
  if (isGreenland) {
    const seaY = lake ? lake.y : 0
    const seaShare = lake ? lake.share : 1
    const lakeCov = lakeCoverShare(scape, past, lateralM)
    const overSea = land - seaY
    const flatSeaShelf = ease((1.15 - overSea) / 1.35) * ease((0.12 - slope) / 0.10)
    const viaductFjordBed = glViaduct * ease((2.6 - overSea) / 2.6) * (1 - ease((lat - 280) / 200))
    const fjordSubmerge = Math.max(lakeCov, flatSeaShelf, viaductFjordBed) * seaShare * w
    if (fjordSubmerge > 0.001) {
      const seabedY = Math.min(land, seaY - 6.8)
      land += (seabedY - land) * fjordSubmerge
    }
    const dAfter = land - seaY
    if (dAfter > -2.5 && dAfter < 22.0 && lakeCov < 0.85 && lat > 42) {
      const band = ease((dAfter + 2.5) / 3.2) * (1 - ease((dAfter - 14.0) / 8.0))
      const coastWarp =
        Math.sin(wx * 0.0115 + wz * 0.0092 + 0.4) * 3.8 +
        Math.cos(wx * 0.0245 - wz * 0.0198 + 1.9) * 2.2 +
        Math.sin(wx * 0.048 + wz * 0.041 - 0.7) * 1.1
      const hummock = dAfter > 0.25
        ? Math.min(13.5, dAfter * 1.15) * (0.42 + 0.58 * Math.max(0, Math.sin(wx * 0.0095 - wz * 0.0082 + 0.7)))
        : 0
      land += (coastWarp + hummock) * band * seaShare * w
    }
    const dSkirt = land - seaY
    if (dSkirt > -1.0 && dSkirt < 34.0 && slope > 0.26 && lat > 260) {
      const skirtEase = Math.min(1, (slope - 0.26) / 0.38) * ease((lat - 260) / 240)
      const softened = seaY + dSkirt * (0.68 + 0.32 * ease(dSkirt / 34.0))
      land += (softened - land) * skirtEase * 0.45 * seaShare * w
    }
  }
  return lake ? land + (shoreProfile(land, lake.y, wx, wz) - land) * lake.share * w : land
}

const FREE_COVER_MAX_M = 800
const FREE_COVER_LAND_M = 6.5
const FREE_COVER_BANK_M = 22
const FREE_COVER_SHARE = 0.6
const freeCovers = new Map<number, boolean>()

function isFreeCover(s: number): boolean {
  const key = Math.floor(s / 10), known = freeCovers.get(key)
  if (known !== undefined) return known
  if (computeTunnelFactor(s) <= 0 || !locate(s).scape) return false
  let a = key, b = key
  while (computeTunnelFactor((a - 1) * 10) > 0 && (key - a) * 10 < FREE_COVER_MAX_M) a--
  while (computeTunnelFactor((b + 1) * 10) > 0 && (b - key) * 10 < FREE_COVER_MAX_M) b++
  let low = 0, highest = 0
  for (let k = a; k <= b; k++) {
    const { scape, past } = locate(k * 10), h = scape ? Math.max(...[-40, -25, 25, 40].map((l) => heightAt(scape, past, l).h)) : Infinity
    if (h < FREE_COVER_LAND_M) low++
    highest = Math.max(highest, h)
  }
  const free = !isCityCover(s) && (b - a) * 10 < FREE_COVER_MAX_M && highest < FREE_COVER_BANK_M && low >= (b - a + 1) * FREE_COVER_SHARE
  for (let k = a; k <= b; k++) freeCovers.set(k, free)
  return free
}

const TOWN_COVER_M = 1_200

function isEarthCover(s: number): boolean {
  return isFreeCover(s) && !nearestStationKit(s, TOWN_COVER_M)
}

const SHORE_FADE_M = 400

function lakeAt(c: LegScape, past: number): { y: number; share: number } | null {
  const lake = c.lakes.find(([a, b]) => past > a && past < b)
  if (!lake) return null
  return { y: evaluateElevation(c.stopS) + lake[2], share: ease(Math.min(past - lake[0], lake[1] - past) / SHORE_FADE_M) }
}

function legWaterY(s: number): number {
  const { scape, past } = locate(s)
  return scape ? lakeAt(scape, past)?.y ?? -Infinity : -Infinity
}

function shoreProfile(y: number, waterY: number, wx: number, wz: number): number {
  let d = y - waterY
  if (d > 2.5 || d < -6) return y
  d += shoreNoise(wx, wz) * 0.6 * Math.max(0, 1 - (d / 1.2) ** 2)
  if (d >= 0) return waterY + (d < 1 ? d * 0.5 : 0.5 + (d - 1) * (4 / 3))
  return waterY - (d > -3 ? -d * 0.35 : 1.05 + (-d - 3) * 1.65)
}

function legScapeCover(s: number, lateralM: number): { forest: number; built: number; lake: boolean; steep?: true; crops?: true } | null {
  const { scape: c, past } = locate(s)
  if (!c || shareAt(hit, Math.abs(lateralM)) < 0.5) return null
  const n = c.offsets.length, [k, u] = column(c, Math.abs(lateralM))
  const r = Math.min(c.rows - 1, (past - c.startM) / c.stepM), i = Math.floor(r), t = r - i
  const side = lateralM > 0 ? n : 0
  let forest = 0, built = 0, lake = 0
  for (const [row, col, w] of [[i, k, (1 - t) * (1 - u)], [i, k + 1, (1 - t) * u], [i + 1, k, t * (1 - u)], [i + 1, k + 1, t * u]] as const) {
    const code = c.cover[Math.min(c.rows - 1, row) * 2 * n + side + col]
    forest += ((code & 7) / 7) * w
    built += (((code >> 3) & 3) / 3) * w
    if (code & LAKE_COVER) lake += w
  }
  const railY = evaluateElevation(s), water = lakeAt(c, past)
  const overWater = Math.abs(lateralM) < (c.offsets[0] ?? 16) + BED_FADE_M && openWaterBridgeShare(c, past, railY, water) > 0.4
  const measuredCoast = c.l.line.ground?.windows && c.ground && water && tracksideShare(c.ground, past, lateralM) > 0
  const lakeCover = measuredCoast ? landOfLeg(railY - 0.6, s, lateralM, railY, 0, 0, 0) < water.y : lake > 0.5
  return { forest, built, lake: overWater || lakeCover || (riverSpot(s, lateralM)?.out ?? Infinity) < RIVER_BARE_M, steep: c.l.line.steepForest, crops: c.l.line.alpine }
}

function legLakeOverStop(s: number): number | null | undefined {
  const { scape, past } = locate(s)
  if (!scape) return undefined
  return scape.lakes.find(([a, b]) => past > a && past < b)?.[2] ?? null
}

function legLineAt(s: number, leadM: number): { line: MeasuredLine; past: number; toGame: (surveyPastM: number) => number } | null {
  let best: ReturnType<typeof legLineAt> = null, near = leadM
  for (const c of allScapes()) {
    const past = (((s - c.baseS) % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M
    const land = surveyPast(c.l, past), away = Math.max(c.startM - land, land - c.startM - (c.rows - 1) * c.stepM)
    if (away >= near) continue
    near = away
    best = { line: c.l.line, past, toGame: (m) => gamePast(c.l, m) }
  }
  return best
}

function legScapePast(s: number, leadM: number): number | null {
  return legLineAt(s, leadM)?.past ?? null
}

function legScapeStopS(s: number): number {
  return locate(s).scape?.stopS ?? s
}

async function load(): Promise<void> {
  let loadedProfile = false
  await Promise.all(MEASURED_LINES.map(async (line) => {
    await Promise.all([
      line.loadProfile && !line.profile
        ? line.loadProfile().then((p) => { line.profile ??= p; loadedProfile = true })
        : undefined,
      line.loadBends && !line.bends
        ? line.loadBends().then((b) => { line.bends ??= b })
        : undefined,
      line.loadScape && !line.scape
        ? line.loadScape().then((s) => { line.scape ??= s })
        : undefined,
      line.loadGround && !line.ground
        ? line.loadGround().then((g) => { line.ground ??= g })
        : undefined,
      line.loadRivers && !line.rivers
        ? line.loadRivers().catch(() => []).then((r) => { line.rivers ??= r })
        : undefined,
      line.loadCrossings && !line.crossings
        ? line.loadCrossings().then((c) => { line.crossings ??= c })
        : undefined
    ])
  }))
  if (loadedProfile) {
    resetRailProfiles()
    resetSurveyedLines()
  }
  scapes = null
  lineWindows = surveyedLines().flatMap((l) => {
    const base = l.stopS + (l.reversal ? TERMINUS_BUFFER_AHEAD_M : 0)
    return (l.line.preferLine ?? []).map(([from, to, left, right, blend]) => ({
      from: base + gamePast(l, from), to: base + gamePast(l, to), left, right, blend
    }))
  })
  freeCovers.clear()
  resetCrossings()
  setSurveyedViaductProvider((s, fromId) => (GREENLAND_LEG_STARTS.has(fromId) ? greenlandViaductFactor(s) : 0))
}

export interface LegScapeRuntime {
  load: typeof load
  isGl: (id: string | null | undefined) => boolean
  glV: typeof greenlandViaductFactor
  blend: typeof blendStationTerrain
  share: typeof legScapeShare
  apply: typeof applyLegScape
  free: typeof isFreeCover
  earth: typeof isEarthCover
  waterY: typeof legWaterY
  cover: typeof legScapeCover
  lake: typeof legLakeOverStop
  lineAt: typeof legLineAt
  past: typeof legScapePast
  stopS: typeof legScapeStopS
}

export const rt: LegScapeRuntime = {
  load,
  isGl: (id) => Boolean(id && GREENLAND_LINE_IDS.has(id)),
  glV: greenlandViaductFactor,
  blend: blendStationTerrain,
  share: legScapeShare,
  apply: applyLegScape,
  free: isFreeCover,
  earth: isEarthCover,
  waterY: legWaterY,
  cover: legScapeCover,
  lake: legLakeOverStop,
  lineAt: legLineAt,
  past: legScapePast,
  stopS: legScapeStopS
}
