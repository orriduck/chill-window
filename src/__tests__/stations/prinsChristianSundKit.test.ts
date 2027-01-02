import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decodeStationKitTerrain } from '../../world/stations/stationKits'
import {
  GREENLAND_ARCTIC_CLIMATE,
  GREENLAND_CLAPBOARD_PALETTE,
  PRINS_CHRISTIAN_SUND_STATION_KIT
} from '../../world/greenland/prinsChristianSundSkjoldungen'

const osm = JSON.parse(readFileSync('docs/landscape/stations/osm/prins-christian-sund.json', 'utf8'))
const terrain = JSON.parse(readFileSync('docs/landscape/stations/provisional/prins-christian-sund.terrain.json', 'utf8'))

describe('Prins Christian Sund elevated station kit, climate and house palette', () => {
  it('reuses the unmodified greenland_station_kit.glb read-only', () => {
    const bytes = readFileSync('public' + PRINS_CHRISTIAN_SUND_STATION_KIT.modelUrl.split('?')[0])
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8)
    expect(hash).toBe(PRINS_CHRISTIAN_SUND_STATION_KIT.expectedSha256Prefix)
    expect(PRINS_CHRISTIAN_SUND_STATION_KIT.enamelMaterialName).toBe('CoastalEnamel')
    expect(PRINS_CHRISTIAN_SUND_STATION_KIT.stationOffsetAlongM).toBe(-94)
    expect(PRINS_CHRISTIAN_SUND_STATION_KIT.groundOffsetBelowRailM).toBe(10.0)
  })

  it('enforces high-Arctic climate with zero broadleaf trees or lush lawns', () => {
    expect(GREENLAND_ARCTIC_CLIMATE.profile).toBe('greenland-arctic')
    expect(GREENLAND_ARCTIC_CLIMATE.treeDensity).toBe(0)
    expect(GREENLAND_ARCTIC_CLIMATE.woodlandAffinity).toBe(0)
    expect(GREENLAND_ARCTIC_CLIMATE.broadleafTreesAllowed).toBe(false)
    expect(GREENLAND_ARCTIC_CLIMATE.lushLawnAllowed).toBe(false)
    expect(osm.trees).toHaveLength(0)
    expect(osm.green).toHaveLength(0)
  })

  it('applies Nordic clapboard hues to mapped Greenland houses and decodes terrain cleanly', () => {
    expect(osm.buildings.length).toBe(16)
    const allowed = new Set<string>(GREENLAND_CLAPBOARD_PALETTE)
    for (const b of osm.buildings) {
      expect(allowed.has(b.colour)).toBe(true)
    }

    const decoded = decodeStationKitTerrain(terrain)
    expect(decoded.n).toBe(121)
    expect(decoded.cellM).toBe(150)
    expect(decoded.h.length).toBe(121 * 121)
    // Center cell (60, 60) sits at pad height (-10.0 m below rail datum baseM)
    expect(decoded.h[60 * 121 + 60] / 10).toBeCloseTo(-10.0, 1)
  })
})
