import { BASE_GROUND_PALETTE, REGION_IDS, type RegionId, type RegionSpec, type RegionWave } from './RegionSpec'

function currentLook(id: RegionId, name: string, wave: RegionWave): RegionSpec {
  return {
    id,
    name,
    wave,
    art: false,
    landformBias: {},
    plainFlatten: 0,
    treeDensityScale: 1,
    rockDensityScale: 1,
    groundPalette: { ...BASE_GROUND_PALETTE },
    fieldPattern: 'none',
    treeMix: null,
    buildingKit: null,
    bridgeKit: null,
    catenaryStyle: 'euro-lattice',
    crossingKit: 'nordic',
    skylineCards: [],
    weatherBias: {}
  }
}

/** Pilot art region. Colours and shapes come from docs/landscape/jiangnan/ (palette.json, photos.json). */
const JIANGNAN: RegionSpec = {
  ...currentLook('jiangnan', 'Jiangnan', 1),
  art: true,
  landformBias: { marsh: 0.55, riverForest: 0.2, woodland: -0.6, mountain: -0.6, steppe: -0.6, coast: -0.2 },
  plainFlatten: 0.92,
  treeDensityScale: 0.42,
  rockDensityScale: 0,
  fieldPattern: 'paddy-grid',
  groundPalette: { grass: '#4c5b1a', soil: '#432e00', rock: '#66605b', foliage: '#4b6a26' },
  treeMix: [['weeping-willow', 1]],
  bridgeKit: 'box-girder'
}

const SPECS: readonly RegionSpec[] = [
  currentLook('alps', 'Alps', 'baseline'),
  currentLook('danube', 'Danube', 5),
  currentLook('balkans', 'Balkans', 5),
  currentLook('anatolia', 'Anatolia', 5),
  currentLook('caucasus', 'Caucasus', 5),
  currentLook('kazakh-steppe', 'Kazakh Steppe', 4),
  currentLook('hexi-desert', 'Hexi Corridor & Xinjiang', 4),
  currentLook('central-china', 'Central China', 2),
  JIANGNAN,
  currentLook('north-china-plain', 'North China Plain', 2),
  currentLook('manchuria', 'Manchuria', 4),
  currentLook('russian-far-east', 'Russian Far East', 4),
  currentLook('hokkaido', 'Hokkaido', 2),
  currentLook('subarctic-wild', 'Subarctic Wilderness', 4),
  currentLook('canadian-rockies', 'Canadian Rockies', 3),
  currentLook('pacific-northwest', 'Pacific Northwest', 3),
  currentLook('california-sierra', 'California & Sierra', 4),
  currentLook('great-basin-rockies', 'Great Basin & Rockies', 4),
  currentLook('great-plains', 'Great Plains', 4),
  currentLook('great-lakes', 'Great Lakes', 3),
  currentLook('us-northeast', 'US Northeast', 3),
  currentLook('maritimes', 'Maritimes', 4),
  currentLook('north-atlantic', 'North Atlantic', 4),
  currentLook('britain', 'Britain', 5),
  currentLook('france', 'France', 5)
]

export const REGION_REGISTRY: Readonly<Record<RegionId, RegionSpec>> = Object.fromEntries(
  SPECS.map((s) => [s.id, s])
) as Record<RegionId, RegionSpec>

export const REGION_SPECS: readonly RegionSpec[] = REGION_IDS.map((id) => REGION_REGISTRY[id])

export const PILOT_REGION_ID: RegionId = 'jiangnan'

export function getRegionSpec(id: RegionId): RegionSpec {
  return REGION_REGISTRY[id]
}

export function isRegionId(value: string): value is RegionId {
  return (REGION_IDS as readonly string[]).includes(value)
}
