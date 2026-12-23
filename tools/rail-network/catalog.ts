import { GLOBAL_STATIONS, GLOBAL_LEGS, getStationPlatformSide, getStationStopS } from '../../src/world/GlobalRailNetwork'
import { WORLD_RENDERED_LEGS } from '../../src/ui/worldMapData'
import { terminusEndAlong } from '../../src/world/terminus'
import { computeStationYardLayout } from '../../src/stations/StationYardArchitect'
import { yardTrackGraphFor } from '../../src/stations/yardTrackGeometry'

const stations = GLOBAL_STATIONS.map((station) => {
  const stopS = getStationStopS(station.stationNumber)
  const layout = computeStationYardLayout(station.stationTier, getStationPlatformSide(station.stationNumber))
  const bufferZ = terminusEndAlong(stopS)
  if (Number.isFinite(bufferZ)) layout.terminusEndZ = bufferZ
  const graph = yardTrackGraphFor(layout)
  return {
    id: station.id, number: station.stationNumber, name: station.name, localName: station.localName,
    country: station.country, gameAnchor: [station.lonDeg, station.latDeg], stopS,
    reversal: station.reversal,
    template: {
      platformCount: layout.totalPlatformCount,
      trackCount: 2 + graph.sidings.length,
      trackOffsetsM: layout.trackLocalXs,
      platformSide: layout.platformSide,
      bufferZ: layout.terminusEndZ ?? null,
      extraPlatforms: layout.extraPlatforms,
      sidings: graph.sidings,
      turnouts: graph.turnouts.map((turnout) => ({
        parentTrack: turnout.parent < 0 ? 2 : turnout.parent + 3,
        childTrack: turnout.child + 3,
        fromAlongM: turnout.zParent,
        toAlongM: turnout.zChild
      }))
    }
  }
})
const legs = GLOBAL_LEGS.map((leg) => ({
  from: leg.fromStationId, to: leg.toStationId, index: leg.index,
  gameLengthM: leg.lengthM, gameLabel: leg.legKind, gameSpecialLink: leg.specialLinkLabel,
  gameAtlas: WORLD_RENDERED_LEGS[leg.index].segments
}))
process.stdout.write(JSON.stringify({ stations, legs }))
