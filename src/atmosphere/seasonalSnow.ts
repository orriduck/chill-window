export const SNOW_LAPSE_C_PER_M = 0.0065
export const LYING_SNOW_MEAN_C = -1.0
export const SNOW_BAND_BELOW_M = 120
export const SNOW_BAND_ABOVE_M = 260

export interface SnowNormals {
  janMeanC: number
  julMeanC: number
  normalsElevM: number
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export function seasonalMeanTempC(n: SnowNormals, dayOfYear: number, elevM = n.normalsElevM): number {
  const mid = (n.janMeanC + n.julMeanC) * 0.5
  const half = (n.julMeanC - n.janMeanC) * 0.5
  const seasonal = mid - half * Math.cos((2 * Math.PI * (dayOfYear - 16)) / 365.25)
  return seasonal - (elevM - n.normalsElevM) * SNOW_LAPSE_C_PER_M
}

export function seasonalSnowLineM(n: SnowNormals, dayOfYear: number): number {
  return n.normalsElevM + (seasonalMeanTempC(n, dayOfYear) - LYING_SNOW_MEAN_C) / SNOW_LAPSE_C_PER_M
}

export function lyingSnowFraction(realElevM: number, snowLineM: number): number {
  return smoothstep(snowLineM - SNOW_BAND_BELOW_M, snowLineM + SNOW_BAND_ABOVE_M, realElevM)
}
