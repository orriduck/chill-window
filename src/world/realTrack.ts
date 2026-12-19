import { REAL_TRACK_BLEND_END_M, REAL_TRACK_STEP_M, REAL_TRACK_ZONE_M, type RealTrackLine } from '../generated/realTrack'
import { GLOBAL_LOOP_LENGTH_M, getStationIndexById, getStationStopS } from './GlobalRailNetwork'
import { TERMINUS_STUB_M, terminusFoldForStop } from './terminus'

interface RealTrackStop {
  line: RealTrackLine
  stopS: number
  outStartS: number
  outSkipM: number
}

let stops: RealTrackStop[] | null = null
let lines: Readonly<Record<string, RealTrackLine>> | null = null
let loading: Promise<void> | null = null

function undelta(text: string): number[] {
  const out: number[] = []
  let v = 0
  for (const d of text.split(',')) out.push((v += Number(d)))
  return out
}

/**
 * Fetch the curvature tables (a lazy chunk, kept out of the initial bundle). Await it before the first `WorldSpline`
 * is built: the app does so behind the loading screen, tests in their setup file.
 */
export function loadRealTrackLines(): Promise<void> {
  loading ??= import('../generated/realTrackLines').then(({ REAL_TRACK_LINE_DELTAS }) => {
    lines = Object.fromEntries(
      Object.entries(REAL_TRACK_LINE_DELTAS).map(([id, l]) => [id, { terminus: l.terminus, inbound: undelta(l.inbound), outbound: undelta(l.outbound) }])
    )
    stops = null
  })
  return loading
}

export function realTrackLine(id: string): RealTrackLine | null {
  return lines?.[id] ?? null
}

function realTrackStops(): RealTrackStop[] {
  if (stops) return stops
  if (!lines) throw new Error('real-track lines not loaded: await loadRealTrackLines() before building the spline')
  stops = []
  for (const [id, line] of Object.entries(lines)) {
    const idx = getStationIndexById(id)
    if (idx === null || idx === undefined || idx < 1) continue
    const stopS = getStationStopS(idx)
    const fold = line.terminus ? terminusFoldForStop(idx, stopS) : null
    stops.push({ line, stopS, outStartS: fold ? fold.foldS : stopS, outSkipM: fold ? TERMINUS_STUB_M : 0 })
  }
  return stops
}

function sampleKappa(table: readonly number[], d: number): number {
  const u = d / REAL_TRACK_STEP_M
  const i = Math.floor(u)
  if (i >= table.length - 1) return (table[table.length - 1] ?? 0) * 1e-6
  return (table[i] + (table[i + 1] - table[i]) * (u - i)) * 1e-6
}

function blendWeight(d: number): number {
  const t = Math.min(1, Math.max(0, (d - REAL_TRACK_ZONE_M) / (REAL_TRACK_BLEND_END_M - REAL_TRACK_ZONE_M)))
  return 1 - t * t * t * (t * (t * 6 - 15) + 10)
}

const wrap = (x: number): number => ((x % GLOBAL_LOOP_LENGTH_M) + GLOBAL_LOOP_LENGTH_M) % GLOBAL_LOOP_LENGTH_M

/**
 * Curvature that keeps the drawn path on the real railway near a kit station (OSM main line, see
 * `npm run refs:stations -- track`): `w` is 1 out to 9.6 km from the stop and fades to 0 at 10 km. A terminus keeps its
 * stub (the return retraces the platform track and crosses over) and joins the real outbound line at the throat.
 */
export function realTrackCurvatureAt(s: number): { k: number; w: number } | null {
  if (!Number.isFinite(s)) return null
  for (const st of realTrackStops()) {
    const dIn = wrap(st.stopS - s)
    if (dIn < REAL_TRACK_BLEND_END_M) return { k: -sampleKappa(st.line.inbound, dIn), w: blendWeight(dIn) }
    const dOut = wrap(s - st.outStartS)
    if (dOut >= st.outSkipM && dOut < REAL_TRACK_BLEND_END_M) return { k: sampleKappa(st.line.outbound, dOut), w: blendWeight(dOut) }
  }
  return null
}
