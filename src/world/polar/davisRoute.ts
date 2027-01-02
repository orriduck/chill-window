import { GLOBAL_LEGS, GLOBAL_LOOP_LENGTH_M } from '../GlobalRailNetwork'
import { ease } from './davisDesign'

const crossing = GLOBAL_LEGS.find(leg => leg.fromStationId === 'qikiqtarjuaq')!
const tundraStart = GLOBAL_LEGS.find(leg => leg.fromStationId === 'kangirsuk')!.startS - crossing.startS
export const lengthM = crossing.lengthM
export const borderM = (crossing.tunnelRangeInLeg![0] + crossing.tunnelRangeInLeg![1]) / 2

/** Include the two yards when entering from either neighbouring leg, on any lap. */
export function davisMetres(s: number): number {
  const d = s - crossing.startS
  return d - Math.round(d / GLOBAL_LOOP_LENGTH_M) * GLOBAL_LOOP_LENGTH_M
}

/** Persistent tundra from Kangirsuk to Sisimiut, fading beyond the outer station envelopes. */
export function davisTundra(s: number): number {
  const m = davisMetres(s)
  return 1 - ease(10_000, 14_000, Math.max(tundraStart - m, m - lengthM))
}

export function davisGround(s: number, lateral: number, general: number): number {
  const m = davisMetres(s)
  if (m < -800 || m > lengthM + 800) return general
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
