import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { decodeStationKitTerrain } from '../../world/stations/stationKits'
import {
  THURSO_LOCKED_ANCHOR,
  THURSO_OSM_REFS,
  THURSO_STATION_PROFILE,
  THURSO_STREET_APPROACH,
  UK_SUBSEA_LINKS
} from '../../world/uk/ukFirstLanding'

const osm = JSON.parse(readFileSync('docs/landscape/stations/osm/thurso.json', 'utf8'))
const streets = JSON.parse(readFileSync('docs/landscape/stations/streets/thurso.json', 'utf8'))
const kit = JSON.parse(readFileSync('docs/landscape/stations/provisional/thurso.json', 'utf8'))
const terrain = JSON.parse(readFileSync('docs/landscape/stations/provisional/thurso.terrain.json', 'utf8'))

describe('Thurso first ground-level UK railway station', () => {
  it('locks onto the real OSM Thurso Far North Line terminus (CRS THS)', () => {
    expect(THURSO_LOCKED_ANCHOR.stationForm).toBe('ground-level-terminus')
    expect(THURSO_OSM_REFS.crs).toBe('THS')
    expect(THURSO_OSM_REFS.stopPositionNode).toBe('node/8404450508')
    expect(THURSO_OSM_REFS.stationNode).toBe('node/25254573')
    expect(THURSO_OSM_REFS.platformLengthM).toBeGreaterThan(150)
    expect(osm.frame.origin).toEqual([THURSO_LOCKED_ANCHOR.lat, THURSO_LOCKED_ANCHOR.lon])
    expect(osm.frame.travelBearingDeg).toBe(THURSO_LOCKED_ANCHOR.travelBearingDeg)
    expect(osm.resolved.osm).toBe(THURSO_OSM_REFS.stopPositionNode)
    expect(kit.rails.length).toBeGreaterThanOrEqual(4)
  })

  it('uses a ground-level Scottish stone profile distinct from Greenland elevated viaducts', () => {
    expect(THURSO_STATION_PROFILE.usesElevatedGreenlandViaduct).toBe(false)
    expect(THURSO_STATION_PROFILE.groundOffsetBelowRailM).toBeLessThan(1.5)
    expect(THURSO_LOCKED_ANCHOR.railElevationM - THURSO_LOCKED_ANCHOR.padElevationM).toBeLessThan(1.0)
    expect(THURSO_STATION_PROFILE.architecture).toBe('caithness-flagstone-victorian')
    expect(THURSO_STATION_PROFILE.denseForestAllowed).toBe(false)
    expect(UK_SUBSEA_LINKS.pentlandFirth.isInternationalBorder).toBe(false)
    expect(UK_SUBSEA_LINKS.pentlandFirth.tunnelLengthM).toBe(10_000)
  })

  it('connects Station Square drive through real Lovers Lane -> B874 -> A9 streets', () => {
    const drive = streets.ways.find((w: { id: string }) => w.id === THURSO_STREET_APPROACH.forecourtDriveWay)
    const lovers = streets.ways.find((w: { id: string }) => w.id === THURSO_STREET_APPROACH.localStreetWay)
    const b874 = streets.ways.find((w: { id: string }) => w.id === THURSO_STREET_APPROACH.secondaryRoadWay)
    const a9 = streets.ways.find((w: { id: string }) => w.id === THURSO_STREET_APPROACH.trunkRoadWay)
    expect(drive).toBeDefined()
    expect(lovers?.name).toBe('Lovers Lane')
    expect(b874?.ref).toBe('B874')
    expect(a9?.ref).toBe('A9')
  })

  it('decodes the Thurso Terrarium DEM grid with zero voids', () => {
    expect(terrain.n).toBe(121)
    expect(terrain.cellM).toBe(150)
    expect(terrain.voidsFixed).toBe(0)
    const decoded = decodeStationKitTerrain(terrain)
    expect(decoded.h.length).toBe(121 * 121)
    expect(decoded.h[60 * 121 + 60]).toBe(0)
  })
})
