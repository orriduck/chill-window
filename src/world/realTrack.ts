import { REAL_TRACK_BLEND_END_M, REAL_TRACK_STEP_M, REAL_TRACK_ZONE_M, type RealTrackLine } from '../generated/realTrack'
import { GLOBAL_LOOP_LENGTH_M, getStationIndexById, getStationStopS } from './GlobalRailNetwork'
import { TERMINUS_STUB_M, terminusFoldForStop } from './terminus'

interface RealTrackStop {
  id: string
  line: RealTrackLine
  stopS: number
  outStartS: number
  outSkipM: number
  /** False when a reversing station's `line.json` still holds an unreversed (`terminus: false`) outbound trace. */
  hasOutbound: boolean
}

let stops: RealTrackStop[] | null = null
const lines: Record<string, RealTrackLine> = {}
let trackVersion = 0
let lastChangedTrackId: string | null = null

/** Decodes `track.bin` (little-endian Int16 curvature in 1e-6/m, inbound then outbound) from a station pack. */
export function decodeRealTrackBin(
  buf: ArrayBuffer | ArrayBufferView,
  meta: { terminus: boolean; inbound: number; outbound: number }
): RealTrackLine {
  const view = ArrayBuffer.isView(buf)
    ? new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
    : new DataView(buf)
  const expected = (meta.inbound + meta.outbound) * 2
  if (view.byteLength !== expected) {
    throw new Error(`track.bin is ${view.byteLength} bytes, expected ${expected}`)
  }
  const inbound = new Int16Array(meta.inbound)
  for (let i = 0; i < meta.inbound; i++) inbound[i] = view.getInt16(i * 2, true)
  const outbound = new Int16Array(meta.outbound)
  const off = meta.inbound * 2
  for (let i = 0; i < meta.outbound; i++) outbound[i] = view.getInt16(off + i * 2, true)
  return { terminus: Boolean(meta.terminus), inbound, outbound }
}

/** Registers or evicts a station's streamed real-track curvature table (`track.bin` from its station pack). */
export function setRealTrackLine(id: string, line: RealTrackLine | null): void {
  const prev = lines[id] ?? null
  if (line === null) {
    if (!prev) return
    delete lines[id]
  } else {
    if (prev === line) return
    lines[id] = line
  }
  stops = null
  trackVersion++
  lastChangedTrackId = id
}

export function hasRealTrackLine(id: string): boolean {
  return id in lines
}

export function clearRealTrackLines(): void {
  let changed = false
  for (const id of Object.keys(lines)) {
    delete lines[id]
    changed = true
  }
  if (!changed) return
  stops = null
  trackVersion++
  lastChangedTrackId = null
}

/** Monotonic counter bumped whenever a streamed real-track line is registered or evicted. */
export function realTrackVersion(): number {
  return trackVersion
}

/** Station id whose real-track line was most recently added or removed. */
export function lastChangedRealTrackId(): string | null {
  return lastChangedTrackId
}

export function realTrackLine(id: string): RealTrackLine | null {
  return lines[id] ?? null
}

function realTrackStops(): RealTrackStop[] {
  if (stops) return stops
  stops = []
  for (const [id, line] of Object.entries(lines)) {
    const idx = getStationIndexById(id)
    if (idx === null || idx === undefined || idx < 1) continue
    const stopS = getStationStopS(idx)
    const fold = terminusFoldForStop(idx, stopS)
    const reversedLine = Boolean(line.terminus && fold)
    stops.push({
      id,
      line,
      stopS,
      outStartS: reversedLine ? fold!.foldS : stopS,
      outSkipM: reversedLine ? TERMINUS_STUB_M : 0,
      hasOutbound: !fold || reversedLine
    })
  }
  return stops
}

function sampleKappa(table: readonly number[] | Int16Array, d: number): number {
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
 * `npm run refs:stations -- track`): `w` is 1 out to 9.6 km from the stop and fades to 0 at 10 km. Reversing stations
 * (`'terminus'` or `'through-reverse'`) keep their stub (the return retraces the platform track and crosses over) and
 * join the real outbound line at the throat once their reversed outbound line (`line.terminus === true`) is traced.
 */
export function realTrackCurvatureAt(s: number): { k: number; w: number } | null {
  if (!Number.isFinite(s)) return null
  for (const st of realTrackStops()) {
    const dIn = wrap(st.stopS - s)
    if (dIn < REAL_TRACK_BLEND_END_M) return { k: -sampleKappa(st.line.inbound, dIn), w: blendWeight(dIn) }
    if (!st.hasOutbound) continue
    const dOut = wrap(s - st.outStartS)
    if (dOut >= st.outSkipM && dOut < REAL_TRACK_BLEND_END_M) return { k: sampleKappa(st.line.outbound, dOut), w: blendWeight(dOut) }
  }
  return null
}
