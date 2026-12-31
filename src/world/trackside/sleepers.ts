import { countryAtS } from '../GlobalRailNetwork'
import { hasOverheadLine } from '../electrification'
import { signalFamilyForCountry, type SignalFamily } from './signalStyles'

export type SleeperKind = 'concrete' | 'timber'

/** Main-line sleeper per country (docs/research/trackside-by-country.md): creosoted timber ties in North America, concrete elsewhere. */
export function sleeperKindForFamily(family: SignalFamily): SleeperKind {
  return family === 'us' || family === 'ca' ? 'timber' : 'concrete'
}

/** 1 where the line at `s` uses concrete sleepers: outside North America, and on the Northeast Corridor. The 3D sleepers and the far bed pattern both read this, so they switch at the same point. */
export function concreteSleeperWeightAtS(s: number): number {
  return sleeperKindAtS(s) === 'concrete' ? 1 : 0
}

export function sleeperKindAtS(s: number): SleeperKind {
  return hasOverheadLine(s) ? 'concrete' : sleeperKindForFamily(signalFamilyForCountry(countryAtS(s)))
}
