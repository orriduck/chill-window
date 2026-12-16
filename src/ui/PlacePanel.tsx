import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { RegionId } from '../world/regions/RegionSpec'
import { getRegionSpec } from '../world/regions/RegionRegistry'
import {
  IconTerrainCoast,
  IconTerrainDesert,
  IconTerrainForest,
  IconTerrainHills,
  IconTerrainMountain,
  IconTerrainPlain,
  IconTerrainWater,
  type HudIconProps
} from './HudIcons'

const PLACE_SWAP_MS = 1000

type Terrain = 'mountain' | 'hills' | 'plain' | 'desert' | 'water' | 'forest' | 'coast'

const TERRAIN_ICONS: Record<Terrain, React.FC<HudIconProps>> = {
  mountain: IconTerrainMountain,
  hills: IconTerrainHills,
  plain: IconTerrainPlain,
  desert: IconTerrainDesert,
  water: IconTerrainWater,
  forest: IconTerrainForest,
  coast: IconTerrainCoast
}

export const REGION_TERRAIN: Record<RegionId, Terrain> = {
  alps: 'mountain',
  danube: 'water',
  balkans: 'hills',
  anatolia: 'mountain',
  caucasus: 'mountain',
  'kazakh-steppe': 'plain',
  'hexi-desert': 'desert',
  'central-china': 'water',
  jiangnan: 'water',
  'north-china-plain': 'plain',
  manchuria: 'forest',
  'russian-far-east': 'forest',
  hokkaido: 'mountain',
  'subarctic-wild': 'forest',
  'canadian-rockies': 'mountain',
  'pacific-northwest': 'forest',
  'california-sierra': 'coast',
  'great-basin-rockies': 'mountain',
  'great-plains': 'plain',
  'great-lakes': 'water',
  'us-northeast': 'hills',
  maritimes: 'coast',
  'north-atlantic': 'coast',
  britain: 'hills',
  france: 'hills'
}

export const COUNTRY_PLATES: Record<string, { code: string; name: string }> = {
  Switzerland: { code: 'CH', name: 'Switzerland' },
  Austria: { code: 'AT', name: 'Austria' },
  Hungary: { code: 'HU', name: 'Hungary' },
  Serbia: { code: 'RS', name: 'Serbia' },
  Bulgaria: { code: 'BG', name: 'Bulgaria' },
  'Türkiye': { code: 'TR', name: 'Türkiye' },
  Georgia: { code: 'GE', name: 'Georgia' },
  Azerbaijan: { code: 'AZ', name: 'Azerbaijan' },
  Kazakhstan: { code: 'KZ', name: 'Kazakhstan' },
  China: { code: 'CN', name: 'China' },
  Russia: { code: 'RU', name: 'Russia' },
  Japan: { code: 'JP', name: 'Japan' },
  Canada: { code: 'CA', name: 'Canada' },
  USA: { code: 'US', name: 'United States' },
  Greenland: { code: 'GL', name: 'Greenland' },
  Iceland: { code: 'IS', name: 'Iceland' },
  'Faroe Islands': { code: 'FO', name: 'Faroe Islands' },
  'Scotland, UK': { code: 'GB', name: 'Scotland' },
  UK: { code: 'GB', name: 'United Kingdom' },
  France: { code: 'FR', name: 'France' }
}

export function countryPlate(country: string): { code: string; name: string } {
  return COUNTRY_PLATES[country] ?? { code: country.slice(0, 2).toUpperCase(), name: country }
}

/** Cross-fades between the old and new content whenever `swapKey` changes. */
const PlaceSwap: React.FC<{ swapKey: string; className: string; children: React.ReactNode }> = ({
  swapKey,
  className,
  children
}) => {
  const last = useRef({ key: swapKey, node: children })
  const [leaving, setLeaving] = useState<{ key: string; node: React.ReactNode } | null>(null)

  useLayoutEffect(() => {
    const prev = last.current
    last.current = { key: swapKey, node: children }
    if (prev.key !== swapKey) setLeaving(prev)
  })

  useEffect(() => {
    if (!leaving) return
    const timer = window.setTimeout(() => setLeaving(null), PLACE_SWAP_MS)
    return () => window.clearTimeout(timer)
  }, [leaving])

  return (
    <span className={`place-swap ${className}`}>
      {leaving && (
        <span key={`out-${leaving.key}`} className="place-swap-item is-leaving" aria-hidden="true">
          {leaving.node}
        </span>
      )}
      <span key={`in-${swapKey}`} className={`place-swap-item ${leaving ? 'is-entering' : ''}`}>
        {children}
      </span>
    </span>
  )
}

function describePlace(country: string, regionId: RegionId) {
  return {
    plate: countryPlate(country),
    regionName: getRegionSpec(regionId)?.name ?? regionId,
    TerrainIcon: TERRAIN_ICONS[REGION_TERRAIN[regionId] ?? 'hills']
  }
}

export const PlacePanel: React.FC<{
  country: string
  regionId: RegionId
  illuminated: boolean
}> = ({ country, regionId, illuminated }) => {
  const { plate, regionName, TerrainIcon } = describePlace(country, regionId)

  return (
    <div
      className={`place-whisper ${illuminated ? 'illuminated' : ''}`}
      aria-label={`${plate.name}, ${regionName}`}
      data-testid="place-panel"
    >
      <PlaceSwap swapKey={plate.code + plate.name} className="place-country">
        <span className="place-plate" aria-hidden="true">{plate.code}</span>
        <span className="place-title">{plate.name}</span>
      </PlaceSwap>
      <PlaceSwap swapKey={regionId} className="place-region">
        <span className="place-region-glyph" aria-hidden="true">
          <TerrainIcon size={15} />
        </span>
        <span className="place-eyebrow">{regionName}</span>
      </PlaceSwap>
    </div>
  )
}

export const PlaceLine: React.FC<{ country: string; regionId: RegionId }> = ({ country, regionId }) => {
  const { plate, regionName, TerrainIcon } = describePlace(country, regionId)
  return (
    <span className="place-line">
      <span className="place-plate" aria-hidden="true">{plate.code}</span>
      <span className="place-line-name">{plate.name}</span>
      <span className="place-line-glyph" aria-hidden="true">
        <TerrainIcon size={14} />
      </span>
      <span className="place-line-region">{regionName}</span>
    </span>
  )
}
