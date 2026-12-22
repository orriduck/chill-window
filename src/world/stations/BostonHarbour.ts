import { newAcc, SURF_GLASS, type Acc, type KitPlacer, type StationKitData } from './StationKitGeometry'
import { STATION_KIT_GROUND_BELOW_RAIL_M } from './stationKits'

/** Offline constrained triangles in [along, left, water level relative to stop ground] decimetres. */
export interface BostonHarbour {
  vertices: number[]
  indices: number[]
  lc: NonNullable<StationKitData['lc']>
}

/** One water mesh, using the existing station water material and the same 2 cm separation as buildWater.
 * The rail and terrain remain in place. The banks and the protected rail corridor occlude the sheet. */
export function* buildBostonHarbour(data: BostonHarbour, placer: KitPlacer): Generator<void, Acc, void> {
  const acc = newAcc()
  const v = data.vertices
  for (let i = 0; i < v.length; i += 3) {
    const a = v[i] / 10, l = v[i + 1] / 10
    const y = v[i + 2] / 10 - STATION_KIT_GROUND_BELOW_RAIL_M + 0.02
    acc.pos.push(placer.fx * a + placer.lx * l, y, placer.fz * a + placer.lz * l)
    acc.nrm.push(0, 1, 0)
    acc.tint.push(0, 0, 0, SURF_GLASS / 255)
    acc.span.push(0, 0)
    if (i % (512 * 3) === 0) yield
  }
  acc.idx = data.indices
  return acc
}
