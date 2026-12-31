import { GLOBAL_STATIONS } from '../world/GlobalRailNetwork'
import { countryPlate } from './PlacePanel'

export interface AdminPlace {
  locality?: string
  subdivision?: string
  country?: string
}

/**
 * Verified administrative units (county/city + state/province) for currently open stations.
 * Closed stations or unmatched mid-leg points fall back to the corridor's real region name + country.
 */
export const STATION_ADMIN_BY_ID: Readonly<Record<string, { locality: string; subdivision: string }>> = {
  'zurich-hb': { locality: 'Zürich', subdivision: 'Zürich' },
  sargans: { locality: 'Sargans', subdivision: 'St. Gallen' },
  'innsbruck-hbf': { locality: 'Innsbruck', subdivision: 'Tyrol' },
  'salzburg-hbf': { locality: 'Salzburg', subdivision: 'Salzburg' },
  'denver-union': { locality: 'Denver', subdivision: 'Colorado' },
  'fort-morgan': { locality: 'Morgan County', subdivision: 'Colorado' },
  mccook: { locality: 'Red Willow County', subdivision: 'Nebraska' },
  'hastings-ne': { locality: 'Adams County', subdivision: 'Nebraska' },
  'lincoln-ne': { locality: 'Lincoln', subdivision: 'Nebraska' },
  omaha: { locality: 'Omaha', subdivision: 'Nebraska' },
  osceola: { locality: 'Clarke County', subdivision: 'Iowa' },
  galesburg: { locality: 'Knox County', subdivision: 'Illinois' },
  'chicago-union': { locality: 'Chicago', subdivision: 'Illinois' },
  'south-bend': { locality: 'South Bend', subdivision: 'Indiana' },
  toledo: { locality: 'Toledo', subdivision: 'Ohio' },
  cleveland: { locality: 'Cleveland', subdivision: 'Ohio' },
  erie: { locality: 'Erie', subdivision: 'Pennsylvania' },
  'buffalo-depew': { locality: 'Erie County', subdivision: 'New York' },
  rochester: { locality: 'Rochester', subdivision: 'New York' },
  syracuse: { locality: 'Syracuse', subdivision: 'New York' },
  'albany-rensselaer': { locality: 'Rensselaer County', subdivision: 'New York' },
  poughkeepsie: { locality: 'Poughkeepsie', subdivision: 'New York' },
  'new-york-penn': { locality: 'Manhattan', subdivision: 'New York' },
  'new-haven-union': { locality: 'New Haven', subdivision: 'Connecticut' },
  providence: { locality: 'Providence', subdivision: 'Rhode Island' },
  'boston-south': { locality: 'Boston', subdivision: 'Massachusetts' },
  'portland-me': { locality: 'Portland', subdivision: 'Maine' },
  freeport: { locality: 'Cumberland County', subdivision: 'Maine' },
  brunswick: { locality: 'Cumberland County', subdivision: 'Maine' },
  'waterville-me': { locality: 'Kennebec County', subdivision: 'Maine' },
  'jackman-me': { locality: 'Somerset County', subdivision: 'Maine' },
  'saint-georges-qc': { locality: 'Beauce-Sartigan', subdivision: 'Quebec' },
  'quebec-city': { locality: 'Québec City', subdivision: 'Quebec' }
}

const stationByName = new Map(GLOBAL_STATIONS.map((s) => [s.name, s]))

function dedupeParts(raw: readonly (string | undefined)[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const value of raw) {
    const trimmed = value?.trim() ?? ''
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(trimmed)
  }
  return out
}

/** Joins only non-empty, deduplicated administrative parts with ` / `. */
export function formatAdminParts(parts: AdminPlace): string {
  return dedupeParts([parts.locality, parts.subdivision, parts.country]).join(' / ')
}

/**
 * Resolves the real display parts (`county/city`, `state/province`, `country`) for the carousel's
 * current-region face, falling back to `region / country` when no admin metadata exists.
 */
export function resolveRegionParts(params: {
  station: string
  region: string
  country: string
  atStation?: boolean
}): string[] {
  const nation = countryPlate(params.country).name
  const st = stationByName.get(params.station)
  const admin = st ? STATION_ADMIN_BY_ID[st.id] : undefined
  const sameCountry = st ? countryPlate(st.country).name === nation : false
  if (admin && (sameCountry || params.atStation)) {
    return dedupeParts([admin.locality, admin.subdivision, nation])
  }
  return dedupeParts([params.region, nation])
}

export function formatRegionLabel(params: {
  station: string
  region: string
  country: string
  atStation?: boolean
}): string {
  return resolveRegionParts(params).join(' / ')
}
