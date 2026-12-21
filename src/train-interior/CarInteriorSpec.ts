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
 * 6. berthCurtain    — Animated sliding berth privacy curtain (Car 04 & Car 05)
 * 7. compartmentDoor — Animated corridor compartment sliding door (Car 04 & Car 05)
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
  readonly shellModelKey: Extract<ModelKey, 'coach-lounge' | 'coach-sleeper' | 'coach-deluxe' | 'coach-cafe'>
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
 * Layer 3B Interior Registry — 4 selectable living carriages inside the 16-car consist:
 *   - Car 02 (`lounge`):  SBB Giruno 1st Class Saloon
 *   - Car 04 (`sleeper`): ÖBB / SBB Nightjet Sleeper & Mini Cabins
 *   - Car 05 (`deluxe`):  Deluxe Suite (Private En-Suite Soft Sleeper)
 *   - Car 07 (`bistro`):  SBB Giruno Restaurant / Speisewagen
 */
export const CAR_INTERIOR_REGISTRY: Readonly<Record<CarriageId, CarInteriorSpec>> = {
  lounge: {
    id: 'lounge',
    carNumber: 2,
    consistIndex: 1,
    title: 'Car 02 · 1st Class Saloon',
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
    carNumber: 4,
    consistIndex: 3,
    title: 'Car 04 · Nightjet Sleeper',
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
    carNumber: 5,
    consistIndex: 4,
    title: 'Car 05 · Deluxe Suite',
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
    carNumber: 7,
    consistIndex: 6,
    title: 'Car 07 · SBB Restaurant',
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

export const SELECTABLE_CAR_INTERIOR_SPECS: readonly CarInteriorSpec[] = [
  CAR_INTERIOR_REGISTRY.lounge,
  CAR_INTERIOR_REGISTRY.sleeper,
  CAR_INTERIOR_REGISTRY.deluxe,
  CAR_INTERIOR_REGISTRY.bistro
]

export function getCarInteriorSpec(id: CarriageId): CarInteriorSpec {
  return CAR_INTERIOR_REGISTRY[id]
}
