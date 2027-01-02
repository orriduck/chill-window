import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decodeStationKitTerrain } from '../../world/stations/stationKits'
import {
  LERWICK_BORDER_CROSSING,
  LERWICK_CLEARANCES_M,
  LERWICK_CUSTOMS_KIT,
  LERWICK_LOCKED_ANCHOR,
  SHETLAND_MOORLAND_CLIMATE,
  UK_SUBSEA_LINKS
} from '../../world/uk/ukFirstLanding'

const osm = JSON.parse(readFileSync('docs/landscape/stations/osm/lerwick.json', 'utf8'))
const kit = JSON.parse(readFileSync('docs/landscape/stations/provisional/lerwick.json', 'utf8'))
const terrain = JSON.parse(readFileSync('docs/landscape/stations/provisional/lerwick.terrain.json', 'utf8'))

describe('Lerwick UK Border Customs checkpoint, assets and Shetland climate', () => {
  it('reuses the merged polar crossing GLBs read-only with unchanged SHA-256 hashes', () => {
    expect(LERWICK_CUSTOMS_KIT.mutatesSharedGlbs).toBe(false)
    for (const asset of Object.values(LERWICK_CUSTOMS_KIT.readOnlyAssets)) {
      const bytes = readFileSync('public' + asset.url.split('?')[0])
      const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8)
      expect(hash, asset.url).toBe(asset.sha256Prefix)
    }
    const borderRef = LERWICK_CUSTOMS_KIT.borderSeamReference
    const borderBytes = readFileSync('public' + borderRef.url.split('?')[0])
    expect(createHash('sha256').update(borderBytes).digest('hex').slice(0, 8)).toBe(borderRef.sha256Prefix)
    expect(borderRef.requiresLocalization).toBe(true)
  })

  it('defines FO ↔ UK maritime border changeover and signage with zero UI popups', () => {
    expect(LERWICK_BORDER_CROSSING.fromCountry).toBe('Faroe Islands')
    expect(LERWICK_BORDER_CROSSING.toCountry).toBe('Scotland, UK')
    expect(LERWICK_BORDER_CROSSING.authorityLabel).toContain('UK Border Force')
    expect(LERWICK_BORDER_CROSSING.style).toBe('subsea-tunnel')
    expect(LERWICK_BORDER_CROSSING.tunnelLengthM).toBe(UK_SUBSEA_LINKS.wyvilleThomsonRidge.tunnelLengthM)
    expect(LERWICK_BORDER_CROSSING.neutralSection).toBe(true)
    expect(LERWICK_BORDER_CROSSING.targetSpeedKmh).toBeGreaterThanOrEqual(40)
    expect(LERWICK_BORDER_CROSSING.targetSpeedKmh).toBeLessThanOrEqual(50)
    expect(LERWICK_BORDER_CROSSING.uiPopup).toBe(false)
    expect(LERWICK_BORDER_CROSSING.signalChangeover.drivingSide).toBe('left')
    expect(LERWICK_BORDER_CROSSING.signage.languages).toEqual(['en', 'fo', 'da'])
    const combinedSignage = Object.values(LERWICK_BORDER_CROSSING.signage).join(' ')
    expect(combinedSignage).not.toMatch(/Canada|Greenland|français|Douanes/i)
  })

  it('enforces treeless Shetland coastal moorland climate with no dense forest', () => {
    expect(SHETLAND_MOORLAND_CLIMATE.treeDensityScale).toBe(0)
    expect(SHETLAND_MOORLAND_CLIMATE.denseForestAllowed).toBe(false)
    expect(SHETLAND_MOORLAND_CLIMATE.broadleafForestAllowed).toBe(false)
    expect(kit.trees).toEqual([])
    expect(kit.green).toEqual([])
    expect(osm.summary.treeCount).toBe(0)
    expect(osm.summary.greenPolygonCount).toBe(0)
    expect(LERWICK_LOCKED_ANCHOR.region).toBe('britain')
    expect(LERWICK_LOCKED_ANCHOR.profile).toBe('scotland-uk')
  })

  it('keeps the Lerwick dual-track customs pad clear of town hazards and decodes terrain cleanly', () => {
    expect(LERWICK_CLEARANCES_M.nearestBuildingWay153703450).toBeGreaterThanOrEqual(45)
    expect(LERWICK_CLEARANCES_M.nearestRoadLadiesDriveWay1124870808).toBeGreaterThanOrEqual(30)
    expect(LERWICK_CLEARANCES_M.nearestInlandWaterWay822833351).toBeGreaterThanOrEqual(50)
    expect(LERWICK_CLEARANCES_M.coastlineWay10219195).toBeGreaterThanOrEqual(200)
    expect(LERWICK_CLEARANCES_M.gilbertBainHelipadWay333575809).toBeGreaterThanOrEqual(500)
    expect(osm.frame.origin).toEqual([LERWICK_LOCKED_ANCHOR.lat, LERWICK_LOCKED_ANCHOR.lon])
    expect(osm.frame.travelBearingDeg).toBe(LERWICK_LOCKED_ANCHOR.travelBearingDeg)
    expect(terrain.n).toBe(121)
    expect(terrain.cellM).toBe(150)
    expect(terrain.voidsFixed).toBe(0)
    const decoded = decodeStationKitTerrain(terrain)
    expect(decoded.h.length).toBe(121 * 121)
    expect(decoded.h[60 * 121 + 60]).toBe(0)
  })
})
