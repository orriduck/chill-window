/** Zürich HB, in station metres. Trimmed ends of OSM 31261713 and 4592591
 * and both mouths of the covered way 4592588. The depth is modelled:
 * 4.8 m of headroom plus the railway slab, not a surveyed elevation. */
export const LANGSTRASSE = [
  [-878, -90.7, -0.29], [-874.2, -36.2, -6],
  [-869.9, 57.2, -6], [-866.4, 104.4, -0.26]
] as const
export const LANGSTRASSE_ROOF = -0.46

export function onLangstrasseRoof(along: number, left: number): boolean {
  return left >= LANGSTRASSE[1][1] && left <= LANGSTRASSE[2][1] && belowLangstrasse(along, left)
}

/** Leave room below the station mesh for both ramps. Only the displayed
 * terrain moves: the rails, buildings and their foundations stay at grade. */
export function belowLangstrasse(along: number, left: number): boolean {
  if (left < -106 || left > 124 || along < -892 || along > -852) return false
  const i = left < LANGSTRASSE[1][1] ? 0 : left < LANGSTRASSE[2][1] ? 1 : 2
  const [a, l] = LANGSTRASSE[i], [b, r] = LANGSTRASSE[i + 1]
  // Include the enclosing terrain cell (6 m between rows).
  return Math.abs(along - a - (left - l) * (b - a) / (r - l)) < 13
}
