import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { uniform } from 'three/tsl'
import { getStationIndexById, getStationStopS } from '../../world/GlobalRailNetwork'
import { createAuditRig, settleAuditRig, type AuditRig } from '../../world/regions/RegionWorldAudit'
import { terminusFoldForStop } from '../../world/terminus'
import type { KitPlacement } from '../../world/stations/StationKitGeometry'
import { StationSurroundingsSystem } from '../../world/stations/StationSurroundings'
import { STATION_KIT_IDS } from '../../world/stations/stationKits'

/** Half the car body plus 0.5 m, and the height a hall span must clear above the rails. */
export const TRAIN_HALF_WIDTH_M = 2.0
export const TRAIN_CLEAR_HEIGHT_M = 6

const CELL_M = 50
const CELL_BIAS = 1 << 19
const CELL_STRIDE = 1 << 20

export const STATION_RING_PATH_SHARD_COUNT = 4

interface IndexedFootprint {
  p: Pick<KitPlacement, 'ring' | 'index' | 'local'>
  a0: number
  a1: number
  l0: number
  l1: number
}

function cellKey(ca: number, cl: number): number {
  return (ca + CELL_BIAS) * CELL_STRIDE + (cl + CELL_BIAS)
}

function inside(q: IndexedFootprint, a: number, l: number): boolean {
  if (a < q.a0 || a > q.a1 || l < q.l0 || l > q.l1) return false
  let c = false
  const r = q.p.local
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if (r[i][1] > l !== r[j][1] > l && a < ((r[j][0] - r[i][0]) * (l - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c
  }
  return c
}

export async function kitPathHits(rig: AuditRig, id: string, stop: number): Promise<string[]> {
  settleAuditRig(rig, stop - 200)
  const sys = new StationSurroundingsSystem(rig.spline, rig.surface, { uDaylight: uniform(1), uWetness: uniform(0), uSnowCover: uniform(0) }, null, async (kitId) =>
    readFileSync(resolve('public/stations', `${kitId}.json`), 'utf8')
  )
  sys.update(stop - 200, 0.02)
  await Promise.resolve()
  await new Promise((r) => setTimeout(r, 0))
  for (let f = 0; f < 8000 && sys.getDiagnostics().stations[0]?.state !== 'ready'; f++) sys.update(stop - 200, 1 / 45)
  const layout = sys.getLayout(id)!
  const o = rig.spline.sampleLocal(stop)
  const fl = Math.hypot(o.tangent.x, o.tangent.z)
  const fx = o.tangent.x / fl
  const fz = o.tangent.z / fl
  const toLocal = (x: number, z: number): [number, number] => {
    const dx = x - o.worldPos.x
    const dz = z - o.worldPos.z
    return [dx * fx + dz * fz, dx * o.flatLeft.x + dz * o.flatLeft.z]
  }

  const grid = new Map<number, IndexedFootprint[]>()
  for (const p of layout.placements) {
    if (p.clearM && p.clearM > TRAIN_CLEAR_HEIGHT_M) continue
    let a0 = Infinity
    let a1 = -Infinity
    let l0 = Infinity
    let l1 = -Infinity
    for (let i = 0; i < p.local.length; i++) {
      const a = p.local[i][0]
      const l = p.local[i][1]
      if (a < a0) a0 = a
      if (a > a1) a1 = a
      if (l < l0) l0 = l
      if (l > l1) l1 = l
    }
    if (a0 > a1 || l0 > l1) continue
    const fp: IndexedFootprint = { p, a0, a1, l0, l1 }
    const ca0 = Math.floor(a0 / CELL_M)
    const ca1 = Math.floor(a1 / CELL_M)
    const cl0 = Math.floor(l0 / CELL_M)
    const cl1 = Math.floor(l1 / CELL_M)
    for (let ca = ca0; ca <= ca1; ca++) {
      for (let cl = cl0; cl <= cl1; cl++) {
        const key = cellKey(ca, cl)
        let bucket = grid.get(key)
        if (!bucket) {
          bucket = []
          grid.set(key, bucket)
        }
        bucket.push(fp)
      }
    }
  }

  const fold = terminusFoldForStop(getStationIndexById(id), stop)
  const hits = new Set<string>()
  for (let s = stop - 10_500; s <= (fold ? fold.foldS : stop) + 10_500; s += 2) {
    const smp = rig.spline.sampleLocal(s)
    for (const off of [-TRAIN_HALF_WIDTH_M, 0, TRAIN_HALF_WIDTH_M]) {
      const [a, l] = toLocal(smp.worldPos.x + smp.flatLeft.x * off, smp.worldPos.z + smp.flatLeft.z * off)
      const bucket = grid.get(cellKey(Math.floor(a / CELL_M), Math.floor(l / CELL_M)))
      if (!bucket) continue
      for (let i = 0; i < bucket.length; i++) {
        const q = bucket[i]
        if (inside(q, a, l)) hits.add(`${q.p.ring}#${q.p.index} at ${Math.round(s - stop)} m`)
      }
    }
  }
  sys.dispose()
  return [...hits]
}

export function stationPathIdsForShard(shard: number): readonly string[] {
  return STATION_KIT_IDS.slice(1).filter((_, index) => index % STATION_RING_PATH_SHARD_COUNT === shard)
}

export function defineStationRingsPathShard(shard: number): void {
  const ids = stationPathIdsForShard(shard)
  describe(`station kit path shard ${shard}`, () => {
    const rig = createAuditRig()
    afterAll(() => rig.dispose())

    describe.each(ids)('station kit %s path', (id) => {
      it('keeps every kit building off the whole game path through the station', async () => {
        expect(await kitPathHits(rig, id, getStationStopS(getStationIndexById(id)))).toEqual([])
      }, 120_000)
    })
  })
}
