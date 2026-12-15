import type React from 'react'
import type { GlobalStationSpec } from '../world/GlobalRailNetwork'
import type { StationMotionSnapshot } from '../stations/StationMotion'

export interface MapLayerDescriptor {
  readonly layerNumber: 7
  readonly id: 'map'
  readonly name: 'Global Rail Network, Stations & Read-Only Atlas'
  readonly atlasPolicy: 'strictly-read-only-lazy-loaded'
}

export const MAP_LAYER_META: MapLayerDescriptor = {
  layerNumber: 7,
  id: 'map',
  name: 'Global Rail Network, Stations & Read-Only Atlas',
  atlasPolicy: 'strictly-read-only-lazy-loaded'
}

export type RouteAtlasModalComponent = React.FC<{ onClose: () => void }>
export type RouteAtlasModalLoader = () => Promise<{ default: RouteAtlasModalComponent }>

export interface MapLayerContract {
  readonly stations: readonly GlobalStationSpec[]
  readonly loopLengthM: number
  getMotionSnapshot(): StationMotionSnapshot
  loadRouteAtlasModal: RouteAtlasModalLoader
}

/**
 * Strictly lazy-loaded Global Rail Atlas modal loader (keeps Natural Earth vector map
 * isolated in its own code-split chunk so initial boot JS stays under CI gzip budgets).
 */
export function createLazyRouteAtlasLoader(): RouteAtlasModalLoader {
  return () => import('../ui/RouteAtlasModal').then((m) => ({ default: m.RouteAtlasModal }))
}
