import type { TrainModelId } from './TrainModelSpec'

/** Keep the entry screen independent of the 3D loader. */
export const PLAYER_TRAINS = [
  { id: 'sbb-giruno-rabe501', name: 'SBB Giruno', badge: '501', operator: 'Switzerland · SBB CFF FFS', stripe: '#ed3042' },
  { id: 'amtrak-avelia-liberty', name: 'Avelia Liberty', badge: 'AC', operator: 'USA · Amtrak NextGen Acela', stripe: '#4099dc' },
  { id: 'sncf-tgv-m', name: 'TGV inOUI', badge: 'M', operator: 'France · SNCF Voyageurs', stripe: '#bc4972' },
  { id: 'cr220j-fuxing', name: '复兴号 CR220J', badge: 'CR', operator: 'China · China Railway', stripe: '#0bbce3' },
  { id: 'cr400bf-fuxing', name: '复兴号 CR400BF', badge: 'CR', operator: 'China · China Railway', stripe: '#d3a04c' },
  { id: 'e5-shinkansen', name: 'Shinkansen E5', badge: 'E5', operator: 'Japan · JR East', stripe: '#19a58c' },
  { id: 'tgv-lyria', name: 'TGV Lyria', badge: 'LY', operator: 'France & Switzerland · SNCF / SBB', stripe: '#e3374b' },
  { id: 'amtrak-acela', name: 'Acela (2000)', badge: 'A1', operator: 'USA · Amtrak Acela Express', stripe: '#3ba6cf' }
] as const satisfies readonly { id: TrainModelId; name: string; badge: string; operator: string; stripe: string }[]

export type PlayerTrainId = typeof PLAYER_TRAINS[number]['id']
export const DEFAULT_PLAYER_TRAIN_ID = PLAYER_TRAINS[0].id
const northeast = new Set(['mccook', 'hastings-ne', 'lincoln-ne', 'omaha', 'osceola', 'galesburg', 'chicago-union', 'south-bend', 'toledo', 'cleveland', 'erie', 'buffalo-depew', 'rochester', 'syracuse', 'albany-rensselaer', 'poughkeepsie', 'new-york-penn', 'new-haven-union', 'providence', 'boston-south'])

export type CabinLayout = 'saloon' | 'duplex' | 'chinese'
const layouts: Partial<Record<TrainModelId, CabinLayout>> = {
  'sncf-tgv-m': 'duplex', 'tgv-lyria': 'duplex', 'cr220j-fuxing': 'chinese', 'cr400bf-fuxing': 'chinese'
}

/** Two decks, the Chinese seat rows and berths, or a single saloon. */
export function cabinLayout(id: TrainModelId): CabinLayout {
  return layouts[id] ?? 'saloon'
}

export function stationTrain(station?: { country: string; id: string } | null): PlayerTrainId {
  if (station?.country === 'China') return 'cr220j-fuxing'
  if (station?.country === 'Japan') return 'e5-shinkansen'
  if (station?.country === 'France') return 'sncf-tgv-m'
  if (station && northeast.has(station.id)) return 'amtrak-avelia-liberty'
  return DEFAULT_PLAYER_TRAIN_ID
}
