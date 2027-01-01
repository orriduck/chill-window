import * as THREE from 'three/webgpu'
import {
  abs, cameraPosition, float, floor, Fn, mix, mod, modelWorldMatrixInverse, normalWorld,
  positionLocal, positionWorld, pow, reflect, round, sign, smoothstep, uniform, vec2, vec3
} from 'three/tsl'
import type { TrainSharedUniforms } from './TrainMaterials'

export const SEAT_BAY_PITCH_M = 2.2
/** Seat centre to bay centre: across a table, and in rows that all face the middle of the car. */
export const SEAT_AT_TABLE_M = 0.82
export const SEAT_IN_ROW_M = 0.54
const BACK_TO_BACK_M = SEAT_BAY_PITCH_M / 2 - SEAT_AT_TABLE_M
const ROW_PITCH_M = SEAT_BAY_PITCH_M / 2
const ROWS_FROM_M = SEAT_BAY_PITCH_M * 1.5
const LAST_SEAT_M = SEAT_BAY_PITCH_M * 3.5

/** The window seats of a saloon, in the frame of its side windows. */
export interface WindowSeats {
  x: number
  halfWidth: number
  floorY: number
  /** Height between two decks. A car with one deck has a gap that no window reaches. */
  deckGap: number
  rows: boolean
  upholsteryHex: string
  headrestHex: string
}

type Num = THREE.Node<'float'>

/**
 * The seats beside the window, mirrored in the glass: light to add, without a render pass.
 * Each part of a seat is a box. The reflected ray carries its outline onto the middle plane
 * of the seat, so the shape turns with the camera as a real mirror image does.
 */
export function windowSeatReflection(shared: TrainSharedUniforms, seats: WindowSeats) {
  const seatX = uniform(seats.x), halfWidth = uniform(seats.halfWidth), floorY = uniform(seats.floorY)
  const deckGap = uniform(seats.deckGap), inRows = uniform(seats.rows ? 1 : 0)
  const upholstery = uniform(new THREE.Color(seats.upholsteryHex))
  const headrest = uniform(new THREE.Color(seats.headrestHex))

  return Fn(() => {
    const view = cameraPosition.sub(positionWorld).normalize().toVar()
    const facing = abs(normalWorld.dot(view)).clamp(0, 1).toVar()
    // Glazing vertices are carriage-local metres, with +X towards the glass on both sides.
    const ray = reflect(view.negate(), normalWorld).transformDirection(modelWorldMatrixInverse).toVar()
    const slope = ray.yz.div(ray.x.negate().max(0.08)).add(1e-3).toVar()
    const steep = abs(slope).toVar(), steepLength = slope.length().toVar()
    const at = vec2(mod(positionLocal.y.sub(floorY), deckGap), positionLocal.z)
      .add(slope.mul(positionLocal.x.sub(seatX))).toVar()
    const z = at.y

    const outline = (p: THREE.Node<'vec2'>, halfY: number, halfZ: number, wide: number): Num => {
      const half = vec2(halfY, halfZ)
      const flat = abs(p).sub(half).sub(steep.mul(halfWidth.mul(wide)))
      const skew = abs(p.x.mul(slope.y).sub(p.y.mul(slope.x))).sub(half.x.mul(steep.y).add(half.y.mul(steep.x))).div(steepLength)
      const outside = vec3(flat, skew).add(0.09).max(0).length()
      return float(1).sub(smoothstep(0.045, 0.125, outside))
    }
    const seat = (centre: Num) => {
      const s = centre.toVar()
      const row = inRows.mul(abs(s).greaterThan(ROWS_FROM_M).select(1, 0))
      const faces = sign(mix(round(s.div(SEAT_BAY_PITCH_M)).mul(SEAT_BAY_PITCH_M), float(0), row).sub(s)).toVar()
      const along = z.sub(s).mul(faces).add(at.x.sub(0.8).mul(0.15)).toVar()
      // The slope of the ray in the frame of the box has the sign of the seat.
      const part = (y: number, back: number, halfY: number, halfZ: number, wide: number) =>
        outline(vec2(at.x.sub(y), along.sub(back).mul(faces)), halfY, halfZ, wide)
      const back = part(0.80, -0.18, 0.38, 0.08, 1)
      const cushion = part(0.42, 0.05, 0.09, 0.24, 1)
      const head = part(1.07, -0.15, 0.10, 0.07, 0.8).mul(smoothstep(-0.9, 0.1, slope.y.mul(faces).negate()))
      const shown = abs(s).lessThan(LAST_SEAT_M).select(float(1), float(0))
      return vec2(back.max(cushion), head).mul(shown)
    }

    // The two seats on either side of the ray where it comes in from the glass.
    const entry = z.sub(slope.y.mul(halfWidth)).toVar()
    const pier = floor(entry.div(SEAT_BAY_PITCH_M)).add(0.5).mul(SEAT_BAY_PITCH_M).toVar()
    const fromPier = entry.sub(pier).toVar()
    const gap = SEAT_BAY_PITCH_M - BACK_TO_BACK_M
    const past = fromPier.greaterThan(BACK_TO_BACK_M), between = fromPier.greaterThan(-BACK_TO_BACK_M)
    const atTable = vec2(
      past.select(float(BACK_TO_BACK_M), between.select(float(-BACK_TO_BACK_M), float(-gap))),
      past.select(float(gap), between.select(float(BACK_TO_BACK_M), float(-BACK_TO_BACK_M)))
    ).add(pier)
    const firstRow = floor(entry.div(ROW_PITCH_M).sub(0.5)).add(0.5).mul(ROW_PITCH_M)
    const pair = mix(atTable, vec2(firstRow, firstRow.add(ROW_PITCH_M)), inRows.mul(abs(entry).greaterThan(ROWS_FROM_M).select(1, 0))).toVar()
    const a = seat(pair.x), b = seat(pair.y)
    const shape = a.max(b).toVar()

    const light = mix(upholstery, headrest, shape.y).mul(shape.x.max(shape.y)).mul(0.75)
    // Two glass-air faces (n ~= 1.5), capped to keep the view clear.
    const face = pow(float(1).sub(facing), 5).mul(0.96).add(0.04).toVar()
    const strength = mix(shared.uInteriorGlow.mul(0.65), float(0.12), shared.uDaylight.clamp(0, 1))
    return light.mul(face.mul(2).div(face.add(1)).min(0.14)).mul(strength).mul(shared.uIsInteriorView)
  })()
}
