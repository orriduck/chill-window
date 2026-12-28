import { cabinLayout } from '../rolling-stock/playerFleet'
import type { FleetModelId } from '../rolling-stock/TrainModelSpec'
import { LOUNGE_SEATS } from './loungeSeats'
import type { CarriageId } from '../store/trainStore'
import type { ModelKey } from '../core/Assets'
import type { InteractiveCabinKind } from '../train/CabinInteraction'

/**
 * 7-category diegetic interior interactable capability flags per carriage:
 * 1. lights          — Cabin / reading / table lamps (intensity/emissive only, 0 shader recompiles)
 * 2. seats           — Direct 3D clickable seats, berths, armchairs, pods & corridors
 * 3. coffee          — Clickable coffee / tea service with steam burst + porcelain foley
 * 4. journal         — Writable station/IANA-time/weather-stamped Travel Journal modal
 * 5. windowBlind     — Animated pull-down roller blinds per window bay
 * 6. berthCurtain    — Animated sliding berth privacy curtain (sleeper and deluxe)
 * 7. compartmentDoor — Animated corridor compartment sliding door (sleeper and deluxe)
 */
export interface InteriorInteractableCapabilities {
  readonly lights: boolean
  readonly seats: boolean
  readonly coffee: boolean
  readonly journal: boolean
  readonly windowBlind: boolean
  readonly berthCurtain: boolean
  readonly compartmentDoor: boolean
}

export interface CarInteriorSpec {
  readonly id: CarriageId
  readonly carNumber: number
  readonly consistIndex: number
  readonly title: string
  readonly subtitle: string
  readonly imagined?: boolean
  readonly shellModelKey: Extract<ModelKey, 'coach-lounge' | 'coach-sleeper' | 'coach-deluxe' | 'coach-cafe' | 'jr285-coach' | 'crh2e-coach'>
  readonly seatCount: number
  readonly windowBayPitchM: number
  readonly hasGlassVestibulePartition: boolean
  readonly hasOverheadLuggageRacks: boolean
  readonly hasPierCoatHooks: boolean
  readonly floorZoning:
    | 'saloon-carpet-vestibule-terrazzo'
    | 'corridor-carpet-vestibule-terrazzo'
    | 'suite-carpet-corridor-terrazzo'
    | 'dining-saloon-vestibule-terrazzo'
  readonly capabilities: InteriorInteractableCapabilities
  readonly interactiveFixtures: readonly InteractiveCabinKind[]
}

/**
 * Layer 3B Interior Registry — the 8 coaches of the consist that a rider can enter.
 */
const original: Record<'lounge' | 'sleeper' | 'deluxe' | 'bistro', CarInteriorSpec> = {
  lounge: {
    id: 'lounge',
    carNumber: 6,
    consistIndex: 6,
    title: 'Car 06 · 1st Class Saloon',
    subtitle: 'SBB Giruno 2+1 Panorama Lounge with Overhead Frosted Luggage Racks',
    shellModelKey: 'coach-lounge',
    seatCount: LOUNGE_SEATS.length,
    windowBayPitchM: 2.2,
    hasGlassVestibulePartition: true,
    hasOverheadLuggageRacks: true,
    hasPierCoatHooks: true,
    floorZoning: 'saloon-carpet-vestibule-terrazzo',
    capabilities: {
      lights: true,
      seats: true,
      coffee: true,
      journal: true,
      windowBlind: true,
      berthCurtain: false,
      compartmentDoor: false
    },
    interactiveFixtures: ['lamp', 'stove', 'curtain', 'tea', 'journal', 'prop']
  },
  sleeper: {
    id: 'sleeper',
    carNumber: 2,
    consistIndex: 2,
    title: 'Car 02 · Private Sleeper',
    subtitle: 'Private Abteil Compartments & Two-Tier Stacked Solo Mini Cabins',
    shellModelKey: 'coach-sleeper',
    seatCount: 4,
    windowBayPitchM: 2.2,
    hasGlassVestibulePartition: true,
    hasOverheadLuggageRacks: false,
    hasPierCoatHooks: true,
    floorZoning: 'corridor-carpet-vestibule-terrazzo',
    capabilities: {
      lights: true,
      seats: true,
      coffee: true,
      journal: true,
      windowBlind: true,
      berthCurtain: true,
      compartmentDoor: true
    },
    interactiveFixtures: ['lamp', 'stove', 'curtain', 'berthCurtain', 'compartmentDoor', 'tea', 'journal', 'prop']
  },
  deluxe: {
    id: 'deluxe',
    carNumber: 1,
    consistIndex: 1,
    title: 'Car 01 · Deluxe Suite',
    subtitle: 'Private En-Suite Soft Sleeper with Panoramic Lounge & Frosted Alcove',
    shellModelKey: 'coach-deluxe',
    seatCount: 3,
    windowBayPitchM: 5.0,
    hasGlassVestibulePartition: true,
    hasOverheadLuggageRacks: false,
    hasPierCoatHooks: true,
    floorZoning: 'suite-carpet-corridor-terrazzo',
    capabilities: {
      lights: true,
      seats: true,
      coffee: true,
      journal: true,
      windowBlind: true,
      berthCurtain: true,
      compartmentDoor: true
    },
    interactiveFixtures: ['lamp', 'stove', 'curtain', 'berthCurtain', 'compartmentDoor', 'tea', 'journal', 'prop']
  },
  bistro: {
    id: 'bistro',
    carNumber: 5,
    consistIndex: 5,
    title: 'Car 05 · SBB Restaurant',
    subtitle: 'Speisewagen 2+1 Dining Saloon & Granite Espresso Galley',
    shellModelKey: 'coach-cafe',
    seatCount: 2,
    windowBayPitchM: 2.2,
    hasGlassVestibulePartition: true,
    hasOverheadLuggageRacks: true,
    hasPierCoatHooks: true,
    floorZoning: 'dining-saloon-vestibule-terrazzo',
    capabilities: {
      lights: true,
      seats: true,
      coffee: true,
      journal: true,
      windowBlind: true,
      berthCurtain: false,
      compartmentDoor: false
    },
    interactiveFixtures: ['lamp', 'stove', 'curtain', 'tea', 'journal', 'prop']
  }
}

export const CAR_INTERIOR_REGISTRY: Readonly<Record<CarriageId, CarInteriorSpec>> = {
  ...original,
  couchette: {
    ...original.sleeper, id: 'couchette', consistIndex: 3, carNumber: 3,
    title: 'Car 03 · Couchette', subtitle: 'Six berths per compartment and a side corridor'
  },
  quiet: {
    ...original.lounge, id: 'quiet', consistIndex: 4, carNumber: 4,
    title: 'Car 04 · Quiet Saloon', subtitle: 'High-backed seats with felt privacy wings'
  },
  second: {
    ...original.lounge, id: 'second', consistIndex: 7, carNumber: 7,
    title: 'Car 07 · 2nd Class', subtitle: 'Facing seats on each side of the aisle'
  },
  family: {
    ...original.lounge, id: 'family', consistIndex: 8, carNumber: 8,
    title: 'Car 08 · Family Saloon', subtitle: 'Facing family seating with shared tables'
  }
}

export const SELECTABLE_CAR_INTERIOR_SPECS = Object.values(CAR_INTERIOR_REGISTRY)
  .sort((a, b) => a.consistIndex - b.consistIndex)

const titles: Partial<Record<FleetModelId, Partial<Record<CarriageId, string>>>> = {
  'amtrak-avelia-liberty': {
    lounge: 'First Class', second: 'Business Class', bistro: 'Café Acela'
  },
  'sncf-tgv-m': {
    lounge: '1re · Upper deck', quiet: '1re · Lower deck',
    second: '2de · Lower deck', bistro: 'Le Bistro · Upper deck'
  },
  'amtrak-acela': {
    lounge: 'First Class', second: 'Business Class', quiet: 'Quiet Car', bistro: 'Café Acela'
  },
  'tgv-lyria': {
    lounge: '1re · Upper deck', quiet: '1re · Lower deck',
    second: '2de · Lower deck', bistro: 'Le Bar · Upper deck'
  },
  'cr220j-fuxing': {
    lounge: '一等座', second: '二等座', bistro: '餐吧车', sleeper: '一等卧 · 4 berths',
    couchette: '二等卧 · 6 berths', family: '家庭房', quiet: '静音车厢'
  }
}

export function getCarInteriorSpec(id: CarriageId, train?: FleetModelId): CarInteriorSpec {
  const spec = CAR_INTERIOR_REGISTRY[id]
  const name = train && titles[train]?.[id]
  if (!train) return spec
  const japan = train === 'jr285-sunrise'
  if (japan || train === 'crh2e-longitudinal') {
    const room = japan ? 'シングル' : '纵向软卧'
    return {
      ...spec,
      title: 'Car ' + String(spec.carNumber).padStart(2, '0') + ' · ' + room,
      subtitle: japan ? 'Sunrise Single · Private rooms on two decks' : 'Longitudinal upper and lower berths with privacy curtains',
      shellModelKey: japan ? 'jr285-coach' : 'crh2e-coach',
      seatCount: 4, windowBayPitchM: 2.2, hasGlassVestibulePartition: false, hasOverheadLuggageRacks: false,
      hasPierCoatHooks: false, floorZoning: 'corridor-carpet-vestibule-terrazzo',
      capabilities: { ...spec.capabilities, compartmentDoor: japan, berthCurtain: !japan },
      interactiveFixtures: ['lamp', 'stove', 'curtain', japan ? 'compartmentDoor' : 'berthCurtain', 'tea', 'journal', 'prop']
    }
  }
  const imagined = id === 'deluxe' || (train === 'cr220j-fuxing'
    ? id === 'family'
    : id === 'sleeper' || id === 'couchette')
  const base = name ? 'Car ' + String(spec.carNumber).padStart(2, '0') + ' · ' + name : spec.title
  const title = imagined ? base + '*' : base
  const berths = cabinLayout(train) === 'chinese'
  if (berths && id === 'couchette') {
    return {
      ...spec, title, imagined, subtitle: 'Open six-berth bays with corridor seats',
      capabilities: { ...spec.capabilities, compartmentDoor: false, berthCurtain: false },
      interactiveFixtures: spec.interactiveFixtures.filter(kind => kind !== 'compartmentDoor' && kind !== 'berthCurtain')
    }
  }
  if (berths && id === 'sleeper') {
    return { ...spec, title, imagined, subtitle: 'Four-berth compartments with sliding doors and a side corridor' }
  }
  return { ...spec, title, imagined, subtitle: name ?? spec.subtitle }
}
