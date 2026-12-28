import type { FleetModelId } from './TrainModelSpec'

/** Keep the entry screen independent of the 3D loader. */
export const PLAYER_TRAINS = [
  { id: 'sbb-giruno-rabe501', name: 'SBB Giruno', badge: '501', operator: 'Switzerland · SBB CFF FFS', stripe: '#ed3042' },
  { id: 'amtrak-avelia-liberty', name: 'Avelia Liberty', badge: 'AC', operator: 'USA · Amtrak NextGen Acela', stripe: '#4099dc' },
  { id: 'sncf-tgv-m', name: 'TGV inOUI', badge: 'M', operator: 'France · SNCF Voyageurs', stripe: '#bc4972' },
  { id: 'cr220j-fuxing', name: '复兴号 CR220J', badge: 'CR', operator: 'China · China Railway', stripe: '#0bbce3' },
  { id: 'crh2e-longitudinal', name: 'CRH2E 纵向动卧', badge: 'CR', operator: 'China · 中国铁路 和谐号', stripe: '#1567aa' },
  { id: 'jr285-sunrise', name: 'JR 285 Sunrise', badge: 'JR', operator: 'Japan · サンライズ出雲・瀬戸', stripe: '#a12542' },
  { id: 'tgv-lyria', name: 'TGV Lyria', badge: 'LY', operator: 'France & Switzerland · SNCF / SBB', stripe: '#e3374b' },
  { id: 'amtrak-acela', name: 'Acela (2000)', badge: 'A1', operator: 'USA · Amtrak Acela Express', stripe: '#3ba6cf' }
] as const satisfies readonly { id: FleetModelId; name: string; badge: string; operator: string; stripe: string }[]

export type PlayerTrainId = typeof PLAYER_TRAINS[number]['id']
export const DEFAULT_PLAYER_TRAIN_ID = PLAYER_TRAINS[0].id
const northeast = new Set(['mccook', 'hastings-ne', 'lincoln-ne', 'omaha', 'osceola', 'galesburg', 'chicago-union', 'south-bend', 'toledo', 'cleveland', 'erie', 'buffalo-depew', 'rochester', 'syracuse', 'albany-rensselaer', 'poughkeepsie', 'new-york-penn', 'new-haven-union', 'providence', 'boston-south'])

export type CabinLayout = 'saloon' | 'duplex' | 'chinese' | 'sunrise' | 'longitudinal'
const layouts: Partial<Record<FleetModelId, CabinLayout>> = {
  'sncf-tgv-m': 'duplex', 'tgv-lyria': 'duplex', 'cr220j-fuxing': 'chinese',
  'crh2e-longitudinal': 'longitudinal', 'jr285-sunrise': 'sunrise'
}

/** Shared for every car of the two all-sleeper types. */
export function cabinLayout(id: FleetModelId): CabinLayout {
  return layouts[id] ?? 'saloon'
}

export function stationTrain(station?: { country: string; id: string } | null): PlayerTrainId {
  if (station?.country === 'China') return 'cr220j-fuxing'
  if (station?.country === 'Japan') return 'jr285-sunrise'
  if (station?.country === 'France') return 'sncf-tgv-m'
  if (station && northeast.has(station.id)) return 'amtrak-avelia-liberty'
  return DEFAULT_PLAYER_TRAIN_ID
}
