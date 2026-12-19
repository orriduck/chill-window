import { getNearestStationAtDistance } from '../GlobalRailNetwork'
import { signalFamilyForCountry, type SignalFamily } from './signalStyles'

export type SleeperKind = 'concrete' | 'timber'

/** Main-line sleeper per country (docs/research/trackside-by-country.md): creosoted timber ties in North America, concrete elsewhere. */
export function sleeperKindForFamily(family: SignalFamily): SleeperKind {
  return family === 'us' ? 'timber' : 'concrete'
}

/** 1 where the line at `s` uses concrete sleepers. The 3D sleepers and the far bed pattern both read this, so they switch at the same point. */
export function concreteSleeperWeightAtS(s: number): number {
  return sleeperKindForFamily(signalFamilyForCountry(getNearestStationAtDistance(s).station.country)) === 'concrete' ? 1 : 0
}

export const CONCRETE_SLEEPER_TINT = '#aeaeaa'
export const TIMBER_SLEEPER_TINT = '#4e3b2e'
