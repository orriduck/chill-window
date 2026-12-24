import type { TrainModelId } from './TrainModelSpec'

/** Only these four have a passenger interior. Keep the entry screen independent of the 3D loader. */
export const PLAYER_TRAINS = [
  { id: 'sbb-giruno-rabe501', name: 'SBB Giruno', badge: '501', operator: 'Switzerland · SBB CFF FFS', stripe: '#ed3042' },
  { id: 'amtrak-avelia-liberty', name: 'Avelia Liberty', badge: 'AC', operator: 'USA · Amtrak NextGen Acela', stripe: '#4099dc' },
  { id: 'sncf-tgv-m', name: 'TGV inOUI', badge: 'M', operator: 'France · SNCF Voyageurs', stripe: '#bc4972' },
  { id: 'cr220j-fuxing', name: '复兴号 CR220J', badge: 'CR', operator: 'China · China Railway', stripe: '#0bbce3' }
] as const satisfies readonly { id: TrainModelId; name: string; badge: string; operator: string; stripe: string }[]

export type PlayerTrainId = typeof PLAYER_TRAINS[number]['id']
export const DEFAULT_PLAYER_TRAIN_ID = PLAYER_TRAINS[0].id
const northeast = new Set(['new-york-penn', 'new-haven-union', 'providence', 'boston-south'])

export function stationTrain(station?: { country: string; id: string } | null): PlayerTrainId {
  if (station?.country === 'China') return 'cr220j-fuxing'
  if (station?.country === 'France') return 'sncf-tgv-m'
  if (station && northeast.has(station.id)) return 'amtrak-avelia-liberty'
  return DEFAULT_PLAYER_TRAIN_ID
}
