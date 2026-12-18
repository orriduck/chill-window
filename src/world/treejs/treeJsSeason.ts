/** Northern temperate phenology as [day of year, tree.js Season]: leaf-out mid-April, colour mid-October, bare from early November, and deep in winter by December so trees with a late Season shift are bare too. */
const TREEJS_SEASON_KEYS: readonly (readonly [number, number])[] = [
  [0, 0.93],
  [105, 1],
  [105, 0],
  [135, 0.1],
  [268, 0.52],
  [290, 0.62],
  [310, 0.78],
  [335, 0.9],
  [365, 0.93]
]

/** tree.js Season (its year: leaf-out from 0, full leaf by 0.1, autumn colour 0.52–0.7, bare from 0.78) for a day of year and latitude. */
export function treeJsSeason(dayOfYear: number, latDeg: number): number {
  const doy = (((dayOfYear + (latDeg < 0 ? 182 : 0)) % 365) + 365) % 365
  const k = TREEJS_SEASON_KEYS
  for (let i = 0; i < k.length - 1; i++) {
    const [d0, t0] = k[i]
    const [d1, t1] = k[i + 1]
    if (doy >= d0 && doy < d1) {
      const season = t0 + ((t1 - t0) * (doy - d0)) / (d1 - d0)
      return season - Math.floor(season)
    }
  }
  return k[k.length - 1][1]
}
