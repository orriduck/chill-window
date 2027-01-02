import { MEASURED_LINES } from '../../generated/lines'
import { GLOBAL_LEGS, GLOBAL_LOOP_LENGTH_M } from '../GlobalRailNetwork'
import { ease, STATION_CENTRE } from './davisDesign'

const crossing = GLOBAL_LEGS.find(leg => leg.fromStationId === 'qikiqtarjuaq')!
const tundraEnd = GLOBAL_LEGS.find(leg => leg.fromStationId === 'tasiilaq')!.startS - crossing.startS
const tundraStart = GLOBAL_LEGS.find(leg => leg.fromStationId === 'kangirsuk')!.startS - crossing.startS
export const lengthM = crossing.lengthM
export const borderM = (crossing.tunnelRangeInLeg![0] + crossing.tunnelRangeInLeg![1]) / 2

/** Include the two yards when entering from either neighbouring leg, on any lap. */
export function davisMetres(s: number): number {
  const d = s - crossing.startS
  return d - Math.round(d / GLOBAL_LOOP_LENGTH_M) * GLOBAL_LOOP_LENGTH_M
}

/** Persistent tundra from Kangirsuk to Tasiilaq, fading beyond the outer station envelopes. */
export function davisTundra(s: number): number {
  const m = davisMetres(s)
  return 1 - ease(10_000, 14_000, Math.max(tundraStart - m, m - tundraEnd))
}

// Position relative to Davis Strait, with the same stop datum as the
// surveyed rail. The town-side exit of a rotated forecourt is on the right.
const enamel: Record<string, number> = {
  kangerlussuaq: 0x287f99, maniitsoq: 0x245eaa, 'nuuk-greenland': 0xb9382d,
  paamiut: 0x50816b, qaqortoq: 0x245eaa, 'prins-christian-sund': 0xe89d1c,
  'skjoldungen-halt': 0xb9382d, tasiilaq: 0x287f99
}
const stops = GLOBAL_LEGS.filter(l => enamel[l.fromStationId]).map(l => ({
  m: l.startS - crossing.startS,
  id: l.fromStationId,
  colour: enamel[l.fromStationId],
  rotated: ['kangerlussuaq', 'nuuk-greenland', 'paamiut', 'qaqortoq', 'prins-christian-sund'].includes(l.fromStationId),
  rail: MEASURED_LINES.find(line => line.to === l.fromStationId)!.arrive!.railLevelM!
}))

export function greenlandStop(m: number, reach: number) {
  if (m < stops[0].m - reach || m > tundraEnd + reach) return undefined
  return stops.find(stop => Math.abs(stop.m - m) <= reach)
}

export function davisGround(s: number, lateral: number, general: number): number {
  const m = davisMetres(s)
  if (m > lengthM + 800) {
    const stop = greenlandStop(m, 800)
    if (!stop) return general
    // Carry the ground under the hall and approach spans ten metres
    // below the rail. Blend back into the embankment at the deck ends.
    const along = Math.abs(m - stop.m - STATION_CENTRE)
    const pad = (1 - ease(385, 420, along)) * (1 - ease(42, 100, Math.abs(lateral)))
    return general + (stop.rail - 10 - general) * pad
  }
  if (m < -800) return general
  // Graded station pads give way to open water. Keep even the deepest tube clear of the bed.
  const west = m < lengthM / 2
  const d = west ? m : lengthM - m
  const pad = west ? 11.45 : 16
  const inland = 1 - ease(west ? 68 : 490, west ? 280 : 720, d)
  const off = ease(55, 450, Math.abs(lateral))
  const bank = pad - (pad + 5) * (1 - inland)
  const bed = bank - (bank + 120) * ease(800, 2800, d)
  const shore = bed + (general - bed) * off * (1 - ease(500, 1800, d))
  // Meet the end of the outbound twin-pier deck with a narrow, banked abutment.
  const fill = west ? 0 : 9.45 * ease(272, 302, -d) * (1 - ease(6, 24, Math.abs(lateral - 2.1)))
  return shore + fill + (general - shore - fill) * ease(302, 800, -d)
}
