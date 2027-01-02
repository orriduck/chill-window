import type { MeasuredLine } from './measuredLine'
import type { LegScapeRuntime } from './legScapeRuntime'

/** Nothing grows or stands closer to the water of a river than this. */
export const RIVER_BARE_M = 2.5
/** Beside houses the line has a wire fence, beside fields a wooden one. */
export const FENCE_MIN_BUILT = 0.3
/** Bare stones or sand up to this height over the water. */
export const BEACH_M = 0.5

/** Samples of the drawn line at even steps, as the terrain projection keeps them. */
export interface LineSamples {
  count: number
  sArr: ArrayLike<number>
  wxArr: ArrayLike<number>
  wzArr: ArrayLike<number>
  rxArr: ArrayLike<number>
  rzArr: ArrayLike<number>
  elevArr: ArrayLike<number>
}

let runtime: LegScapeRuntime | null = null

/** Loads the land that is not part of the first script. Call it before the first terrain is built. */
export async function loadScapes(): Promise<void> {
  runtime ??= (await import('./legScapeRuntime')).rt
  await runtime.load()
}

export function isGreenlandMeasuredLineId(id: string | null | undefined): boolean {
  return runtime ? runtime.isGl(id) : false
}

export function greenlandViaductFactor(s: number): number {
  return runtime ? runtime.glV(s) : 0
}

export function blendStationTerrain(station: number, line: number, s: number, lateralM: number): number {
  return runtime ? runtime.blend(station, line, s, lateralM) : station
}

export function legScapeShare(s: number): number {
  return runtime ? runtime.share(s) : 0
}

export function applyLegScape(y: number, s: number, lateralM: number, trackElev: number, wx: number, wz: number, tunnel: number, line?: LineSamples | null): number {
  return runtime ? runtime.apply(y, s, lateralM, trackElev, wx, wz, tunnel, line) : y
}

export function isFreeCover(s: number): boolean {
  return runtime ? runtime.free(s) : false
}

export function isEarthCover(s: number): boolean {
  return runtime ? runtime.earth(s) : false
}

export function legWaterY(s: number): number {
  return runtime ? runtime.waterY(s) : -Infinity
}

export function legScapeCover(s: number, lateralM: number): { forest: number; built: number; lake: boolean; steep?: true; crops?: true } | null {
  return runtime ? runtime.cover(s, lateralM) : null
}

export function legLakeOverStop(s: number): number | null | undefined {
  return runtime ? runtime.lake(s) : undefined
}

export function legLineAt(s: number, leadM: number): { line: MeasuredLine; past: number; toGame: (surveyPastM: number) => number } | null {
  return runtime ? runtime.lineAt(s, leadM) : null
}

export function legScapePast(s: number, leadM: number): number | null {
  return runtime ? runtime.past(s, leadM) : null
}

export function legScapeStopS(s: number): number {
  return runtime ? runtime.stopS(s) : s
}

/**
 * Rounded granite-armoured coastal breakwater mole elevation over Hudson Strait's descending subsea
 * concrete vault. Shared by UnifiedWorldSurface (terrain mesh) and WorldStructures (boulder riprap)
 * so every placed granite armour boulder embeds seamlessly into the exact slope.
 */
export function hudsonMoleHeight(trackElev: number, lateralM: number, wx: number, wz: number): number {
  const latC = Math.abs(lateralM - 2.1)
  const crownClear = trackElev + 9.4
  const archT = Math.min(latC, 11.0)
  const archDrop = 0.0082 * archT * archT
  const sh = Math.max(0, latC - 6.4)
  const smoothSlope = Math.sqrt(sh * sh + 22.0) - Math.sqrt(22.0)
  const roughW = Math.min(1, Math.max(0, (latC - 3.2) / 10.5))
  const armourRough =
    (Math.sin(wx * 0.078 + wz * 0.064) * 0.56 +
      Math.cos(wx * 0.165 - wz * 0.138) * 0.36 +
      Math.sin(wx * 0.34 + wz * 0.28) * 0.22) *
    roughW
  return crownClear - archDrop - smoothSlope * 0.39 + armourRough
}
