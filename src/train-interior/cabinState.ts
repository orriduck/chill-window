import { rideStorage } from '../debug/localDebugSession'
import type { CarriageId } from '../store/trainStore'
import { CAR_INTERIOR_REGISTRY } from './CarInteriorSpec'

const defaults = {
  activeSeatIndex: 0,
  cabinLampsOn: true,
  stoveLit: true,
  curtainsClosed: false,
  berthCurtainsClosed: false,
  compartmentDoorOpen: false
}

type Cabin = typeof defaults
type Cabins = Record<CarriageId, Cabin & { layoutSize?: number }>
const key = 'chill-window:car-interiors:v1'

// The in-memory copy also works with storage disabled. Never import a legacy object's visibility mask.
export function cabinMemory(storage?: Pick<Storage, 'getItem' | 'setItem'>) {
  let saved: Partial<Cabins> = {}
  try {
    saved = JSON.parse((storage ?? rideStorage())?.getItem(key) ?? '{}')
  } catch { /* Missing or private storage. */ }
  const cabins = {} as Cabins
  for (const id of Object.keys(CAR_INTERIOR_REGISTRY) as CarriageId[]) {
    const record = saved?.[id]
    const cabin: Cabins[CarriageId] = { ...defaults }
    if (record) {
      const index = record.activeSeatIndex
      // Earlier saves only knew about the shortcuts. The built layout validates
      // the selected index again on boarding or switching trains.
      const size = record.layoutSize ?? CAR_INTERIOR_REGISTRY[id].seatCount
      if (Number.isSafeInteger(index) && index >= 0 && Number.isSafeInteger(size) && index < size) {
        cabin.layoutSize = size
        cabin.activeSeatIndex = index
      }
      for (const field of Object.keys(defaults) as (keyof Cabin)[]) {
        if (field !== 'activeSeatIndex' && typeof record[field] === 'boolean') cabin[field] = record[field]
      }
    }
    cabins[id] = cabin
  }
  return {
    read: (id: CarriageId) => cabins[id],
    write(id: CarriageId, patch: Partial<Cabin>, layoutSize?: number) {
      const next = { ...cabins[id], ...patch }
      if (layoutSize !== undefined) next.layoutSize = layoutSize
      cabins[id] = next
      try {
        (storage ?? rideStorage())?.setItem(key, JSON.stringify(cabins))
      } catch { /* Quota or private mode. */ }
      return patch
    }
  }
}
