import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { JourneyCarousel } from '../../ui/JourneyCarousel'
import { formatAdminParts, formatRegionLabel, resolveRegionParts, STATION_ADMIN_BY_ID } from '../../ui/regionLabel'
import { OPEN_SECTIONS } from '../../world/openStations'
import { GLOBAL_STATIONS } from '../../world/GlobalRailNetwork'

describe('regionLabel formatting', () => {
  it('joins only non-empty, deduplicated administrative parts with " / "', () => {
    expect(formatAdminParts({
      locality: 'Morgan County',
      subdivision: 'Colorado',
      country: 'United States'
    })).toBe('Morgan County / Colorado / United States')

    expect(formatAdminParts({
      locality: '  ',
      subdivision: 'Colorado',
      country: 'United States'
    })).toBe('Colorado / United States')

    expect(formatAdminParts({
      locality: undefined,
      subdivision: '',
      country: 'United States'
    })).toBe('United States')

    expect(formatAdminParts({
      locality: 'Salzburg',
      subdivision: 'salzburg',
      country: 'Austria'
    })).toBe('Salzburg / Austria')

    expect(formatAdminParts({
      locality: '',
      subdivision: '',
      country: ''
    })).toBe('')
  })

  it('has verified county/city + state/province metadata for every open station', () => {
    const openIds = OPEN_SECTIONS.flat()
    const missing = openIds.filter((id) => !STATION_ADMIN_BY_ID[id])
    expect(missing).toEqual([])
    for (const id of openIds) {
      const st = GLOBAL_STATIONS.find((s) => s.id === id)
      expect(st).toBeDefined()
      const label = formatRegionLabel({
        station: st!.name,
        region: st!.regionName,
        country: st!.country,
        atStation: true
      })
      expect(label).not.toMatch(/\/\s*\//)
      expect(label).not.toMatch(/,\s*$/)
      expect(label).not.toMatch(/^\s*\/|\/\s*$/)
    }
  })

  it('formats Fort Morgan, Denver, Boston, Zürich, and Québec City cleanly', () => {
    expect(formatRegionLabel({
      station: 'Fort Morgan',
      region: 'Great Plains',
      country: 'USA',
      atStation: false
    })).toBe('Morgan County / Colorado / United States')

    expect(formatRegionLabel({
      station: 'Denver Union',
      region: 'Great Basin & Rockies',
      country: 'USA',
      atStation: true
    })).toBe('Denver / Colorado / United States')

    expect(formatRegionLabel({
      station: 'Boston South Station',
      region: 'US Northeast',
      country: 'USA',
      atStation: true
    })).toBe('Boston / Massachusetts / United States')

    expect(formatRegionLabel({
      station: 'Zürich HB',
      region: 'Alps',
      country: 'Switzerland',
      atStation: true
    })).toBe('Zürich / Switzerland')

    expect(formatRegionLabel({
      station: 'Québec City',
      region: 'Maritimes',
      country: 'Canada',
      atStation: true
    })).toBe('Québec City / Quebec / Canada')
  })

  it('falls back to region / country when cruising across a country border or for unlisted stations', () => {
    // Cruising into Canada while currentCountry is still USA
    expect(resolveRegionParts({
      station: 'Saint-Georges',
      region: 'Maritimes',
      country: 'USA',
      atStation: false
    })).toEqual(['Maritimes', 'United States'])

    // Unknown station with empty region
    expect(resolveRegionParts({
      station: 'Unlisted Halt',
      region: '',
      country: 'USA',
      atStation: false
    })).toEqual(['United States'])
  })

  it('renders JourneyCarousel station face without a trailing comma', () => {
    const html = renderToStaticMarkup(
      createElement(JourneyCarousel, {
        station: 'Fort Morgan',
        atStation: false,
        region: 'Great Plains',
        country: 'USA'
      })
    )
    const faceMatch = html.match(/<span class="solari-text-face">([\s\S]*?)<\/span><\/span><\/span>/)
    expect(faceMatch).not.toBeNull()
    expect(faceMatch![1]).toContain('Fort Morgan')
    expect(faceMatch![1]).toContain('United States')
    expect(faceMatch![1]).not.toContain('Fort Morgan,')
    expect(html).toContain('class="journey-carousel"')
  })
})
